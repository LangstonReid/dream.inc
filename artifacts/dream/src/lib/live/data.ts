import type { User } from '@supabase/supabase-js';
import type { StoreState } from '../store';
import type { LocalAccount, Membership } from '../attendee/types';
import type { DreamEvent, Person } from '@/data/types';
import { getEvents } from '../selectors';
import { requireSupabase } from './client';

export interface CaptureData {
  userId: string | null;
  ownedEventIds: string[];
  people: Person[];
  records?: { userId: string; membership: Membership }[];
}

export function check<T extends { error: { message: string } | null }>(result: T): T {
  if (result.error) throw new Error(result.error.message);
  return result;
}
function restoreMembership(data: Membership): Membership {
  return { ...data, profile: { ...data.profile, resume: null, raw: { mode: data.mode } } };
}
export async function loadCapture(user: User | null, base: StoreState): Promise<StoreState> {
  const db = requireSupabase();
  if (!user) return base;
  const [eventsResult, membersResult, profileResult, prefsResult] = await Promise.all([
    db.from('dream_events').select('id,owner_id,data,active,token'),
    db.from('dream_memberships').select('user_id,event_id,data,first_name,last_name,email'),
    db.from('dream_profiles').select('data').eq('id', user.id).maybeSingle(),
    db.from('dream_preferences').select('data').eq('user_id', user.id).maybeSingle(),
  ]);
  [eventsResult, membersResult, profileResult, prefsResult].forEach(check);
  const rows = membersResult.data ?? [];
  const profile = profileResult.data?.data ?? {};
  const account: LocalAccount = {
    id: user.id, email: user.email ?? '', firstName: profile.firstName ?? user.user_metadata.firstName ?? '',
    lastName: profile.lastName ?? user.user_metadata.lastName ?? '', method: 'email', googleConnected: false,
    createdAt: user.created_at, notify: profile.notify ?? { newMatch: true, newMessage: true },
    memberships: rows.filter(r => r.user_id === user.id).map(r => restoreMembership(r.data)),
    activeEventId: profile.activeEventId ?? rows.find(r => r.user_id === user.id)?.event_id ?? '', threadIds: [],
  };
  const people: Person[] = rows.map(r => {
    const p = r.data.profile;
    const dream = (p.dreams ?? []).map((d: { text: string }) => d.text).join(' · ');
    const give = (p.gives ?? []).map((g: { text: string }) => g.text).join(' · ');
    return { id: r.user_id, name: `${r.first_name} ${r.last_name}`, bio: p.northStar ?? '',
      trying: dream, help: '', dream, dreamShort: dream, theme: p.dreams?.[0]?.category ?? 'general',
      give, giveShort: give, giveCategory: 'Skills', eventIds: [r.event_id], status: 'network', joinedAt: r.data.completedAt };
  });
  return {
    ...base,
    organizationBrandDefaults: prefsResult.data?.data.organizationBrandDefaults ?? {},
    eventBrandingEnabled: prefsResult.data?.data.eventBrandingEnabled ?? {},
    eventBrandOverrides: prefsResult.data?.data.eventBrandOverrides ?? {},
    brandHistory: prefsResult.data?.data.brandHistory ?? {},
    brandFeatureInterests: prefsResult.data?.data.brandFeatureInterests ?? [],
    role: (eventsResult.data ?? []).some(e => e.owner_id === user.id) ? 'organizer' : 'attendee',
    createdEvents: (eventsResult.data ?? []).map(e => ({ ...e.data, id: e.id, active: e.active, token: e.token })),
    attendee: { sessionId: user.id, accounts: { [user.id]: account } },
    capture: { userId: user.id, ownedEventIds: (eventsResult.data ?? []).filter(e => e.owner_id === user.id).map(e => e.id), people,
      records: rows.map(r => ({ userId: r.user_id, membership: restoreMembership(r.data) })) },
  };
}
function accountData(a: LocalAccount) {
  return { firstName: a.firstName.trim(), lastName: a.lastName.trim(), notify: a.notify, activeEventId: a.activeEventId };
}
function memberData(m: Membership) {
  const { raw: _raw, resume: _resume, ...profile } = m.profile;
  return { eventId: m.eventId, completedAt: m.completedAt, mode: m.mode, profile: {
    ...profile, dreams: profile.dreams.filter(d => d.text.trim()), gives: profile.gives.filter(g => g.text.trim()),
  } };
}
export async function saveCapture(previous: StoreState, next: StoreState, userId: string) {
  const db = requireSupabase();
  const a = next.attendee.accounts[userId];
  const before = previous.attendee.accounts[userId];
  const membershipChanged = JSON.stringify(a?.memberships) !== JSON.stringify(before?.memberships);
  if (a && (membershipChanged || JSON.stringify(accountData(a)) !== JSON.stringify(before ? accountData(before) : null))) {
    check(await db.from('dream_profiles').upsert({ id: userId, data: accountData(a), updated_at: new Date().toISOString() }));
  }
  const preferences = (s: StoreState) => ({
    organizationBrandDefaults: s.organizationBrandDefaults,
    eventBrandingEnabled: s.eventBrandingEnabled, eventBrandOverrides: s.eventBrandOverrides,
    brandHistory: s.brandHistory, brandFeatureInterests: s.brandFeatureInterests,
  });
  if (JSON.stringify(preferences(previous)) !== JSON.stringify(preferences(next))) {
    assertNoEmbeddedFiles(preferences(next));
    check(await db.from('dream_preferences').upsert({ user_id: userId, data: preferences(next), updated_at: new Date().toISOString() }));
  }
  const oldEvents = getEvents(previous);
  for (const ev of getEvents(next)) {
    const prior = oldEvents.find(e => e.id === ev.id);
    if (prior && !previous.capture?.ownedEventIds.includes(ev.id)) continue;
    if (JSON.stringify(prior) === JSON.stringify(ev)) continue;
    assertNoEmbeddedFiles(ev);
    check(await db.from('dream_events').upsert({ id: ev.id, owner_id: userId, token: ev.token, active: ev.active, data: ev, updated_at: new Date().toISOString() }));
  }
  for (const m of a?.memberships ?? []) {
    const prior = before?.memberships.find(p => p.eventId === m.eventId);
    if (JSON.stringify(prior && memberData(prior)) === JSON.stringify(memberData(m)) && a?.firstName === before?.firstName && a?.lastName === before?.lastName) continue;
    check(await db.rpc('dream_save_membership', { event_key: m.eventId, member_data: memberData(m) }));
  }
}
function assertNoEmbeddedFiles(value: unknown) {
  if (JSON.stringify(value).includes('data:')) throw new Error('Embedded image uploads are not enabled in live capture. Remove the image or use a hosted image URL.');
}
export async function fetchInvite(key: string): Promise<DreamEvent | null> {
  const result = check(await requireSupabase().rpc('dream_invite', { invite_key: key }));
  return result.data;
}
