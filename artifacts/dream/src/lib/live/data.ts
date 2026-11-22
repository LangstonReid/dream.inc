import type { User } from '@supabase/supabase-js';
import type { StoreState } from '../store';
import type { LocalAccount, Membership } from '../attendee/types';
import type { DreamEvent, Person } from '@/data/types';
import { getEvents } from '../selectors';
import { requireSupabase } from './client';
import type { CaptureInput } from '@workspace/api-client-react';

export interface CaptureData {
  userId: string | null;
  ownedEventIds: string[];
  managedEventIds?: string[];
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
interface Snapshot {
  events: {id:string;owner_id:string;can_manage?:boolean;data:DreamEvent;active:boolean;token:string}[];
  members: {user_id:string | null;event_id:string;data:Membership;first_name:string;last_name:string;email:string}[];
  profile: Partial<LocalAccount>;
  preferences: Pick<StoreState,'organizationBrandDefaults'|'eventBrandingEnabled'|'eventBrandOverrides'|'brandHistory'|'brandFeatureInterests'>;
}
export async function captureRequest<T>(action:CaptureInput['action'],payload?:unknown,expectedUserId?:string):Promise<T>{
  const session=await requireSupabase().auth.getSession();
  if(session.error)throw new Error(session.error.message);
  if(expectedUserId&&session.data.session?.user.id!==expectedUserId)throw new Error('Your sign-in changed before saving. Sign in again; your answers have not been cleared.');
  const response=await fetch(`${import.meta.env.BASE_URL.replace(/\/$/,'')}/api/capture`,{
    method:'POST',headers:{'Content-Type':'application/json',...(session.data.session?{Authorization:`Bearer ${session.data.session.access_token}`}:{})},
    body:JSON.stringify({action,payload}),
  });
  const result=await response.json().catch(()=>null);
  if(expectedUserId){
    const current=await requireSupabase().auth.getSession();
    if(current.error||current.data.session?.user.id!==expectedUserId)throw new Error('Your sign-in changed while loading or saving. Sign in again to check your saved information.');
  }
  if(!response.ok||!result||!('data' in result))throw new Error(result?.error??'Could not connect. Your changes have not been saved.');
  return result.data as T;
}
export async function loadCapture(user: User | null, base: StoreState): Promise<StoreState> {
  if (!user) return base;
  const snapshot=await captureRequest<Snapshot>('load',undefined,user.id);
  const eventsResult={data:snapshot.events};
  const rows = snapshot.members;
  const profile = snapshot.profile??{};
  const prefsResult={data:{data:snapshot.preferences}};
  const account: LocalAccount = {
    id: user.id, email: user.email ?? '', firstName: profile.firstName ?? user.user_metadata.firstName ?? '',
    lastName: profile.lastName ?? user.user_metadata.lastName ?? '', method: 'email', googleConnected: false,
    createdAt: user.created_at, notify: profile.notify ?? { newMatch: false, newMessage: false },
    memberships: rows.filter(r => r.user_id === user.id).map(r => restoreMembership(r.data)),
    activeEventId: profile.activeEventId ?? rows.find(r => r.user_id === user.id)?.event_id ?? '', threadIds: [],
  };
  const listId = (r: Snapshot['members'][number]) => r.user_id ?? `captured:${r.event_id}:${r.email}`;
  const people: Person[] = rows.map(r => {
    const p = r.data.profile;
    const dreamEntries = (p.dreams ?? []).map(d => d.text);
    const giveEntries = (p.gives ?? []).map(g => g.text);
    const dream = dreamEntries.join(' · ');
    const give = giveEntries.join(' · ');
    return { id: listId(r), name: `${r.first_name} ${r.last_name}`, bio: p.northStar ?? '',
      trying: dream, help: '', dream, dreamShort: dream, theme: p.dreams?.[0]?.category ?? 'general',
      give, giveShort: give, dreamEntries, giveEntries, giveCategory: 'Skills', eventIds: [r.event_id], status: 'network', joinedAt: r.data.completedAt };
  });
  return {
    ...base,
    organizationBrandDefaults: prefsResult.data?.data.organizationBrandDefaults ?? {},
    eventBrandingEnabled: prefsResult.data?.data.eventBrandingEnabled ?? {},
    eventBrandOverrides: prefsResult.data?.data.eventBrandOverrides ?? {},
    brandHistory: prefsResult.data?.data.brandHistory ?? {},
    brandFeatureInterests: prefsResult.data?.data.brandFeatureInterests ?? [],
    role: (eventsResult.data ?? []).some(e => e.owner_id === user.id || e.can_manage) ? 'organizer' : 'attendee',
    createdEvents: (eventsResult.data ?? []).map(e => ({ ...e.data, id: e.id, active: e.active, token: e.token })),
    attendee: { sessionId: user.id, accounts: { [user.id]: account } },
    capture: { userId: user.id, ownedEventIds: (eventsResult.data ?? []).filter(e => e.owner_id === user.id).map(e => e.id),
      managedEventIds: (eventsResult.data ?? []).filter(e => e.can_manage).map(e => e.id), people,
      records: rows.map(r => ({ userId: listId(r), membership: restoreMembership(r.data) })) },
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
  const a = next.attendee.accounts[userId];
  const before = previous.attendee.accounts[userId];
  const membershipChanged = JSON.stringify(a?.memberships) !== JSON.stringify(before?.memberships);
  if (a && (membershipChanged || JSON.stringify(accountData(a)) !== JSON.stringify(before ? accountData(before) : null))) {
    await captureRequest('profile',accountData(a),userId);
  }
  const preferences = (s: StoreState) => ({
    organizationBrandDefaults: s.organizationBrandDefaults,
    eventBrandingEnabled: s.eventBrandingEnabled, eventBrandOverrides: s.eventBrandOverrides,
    brandHistory: s.brandHistory, brandFeatureInterests: s.brandFeatureInterests,
  });
  if (JSON.stringify(preferences(previous)) !== JSON.stringify(preferences(next))) {
    assertNoEmbeddedFiles(preferences(next));
    await captureRequest('preferences',preferences(next),userId);
  }
  const oldEvents = getEvents(previous);
  for (const ev of getEvents(next)) {
    const prior = oldEvents.find(e => e.id === ev.id);
    if (prior && !previous.capture?.ownedEventIds.includes(ev.id)) continue;
    if (JSON.stringify(prior) === JSON.stringify(ev)) continue;
    assertNoEmbeddedFiles(ev);
    await captureRequest('event',ev,userId);
  }
  for (const m of a?.memberships ?? []) {
    const prior = before?.memberships.find(p => p.eventId === m.eventId);
    if (JSON.stringify(prior && memberData(prior)) === JSON.stringify(memberData(m)) && a?.firstName === before?.firstName && a?.lastName === before?.lastName) continue;
    const old=prior&&memberData(prior),next=memberData(m);
    const metadata=(value:typeof next)=>({...value,profile:{...value.profile,dreams:[],gives:[],updatedAt:''}});
    if(old&&JSON.stringify(metadata(old))===JSON.stringify(metadata(next))&&a?.firstName===before?.firstName&&a?.lastName===before?.lastName
      &&prior?.profile.dreams.length===3&&prior.profile.gives.length===3&&m.profile.dreams.length===3&&m.profile.gives.length===3){
      for(const side of ['dream','give'] as const){
        const key=side==='dream'?'dreams':'gives';
        for(let i=0;i<3;i++){
          const item=m.profile[key][i],was=prior.profile[key][i];
          if(item.text!==was.text||item.category!==was.category)await captureRequest('entry',{eventId:m.eventId,side,position:i+1,text:item.text,category:item.category},userId);
        }
      }
      continue;
    }
    await captureRequest('membership',memberData(m),userId);
  }
}
function assertNoEmbeddedFiles(value: unknown) {
  if (JSON.stringify(value).includes('data:')) throw new Error('Embedded image uploads are not enabled in live capture. Remove the image or use a hosted image URL.');
}
export async function fetchInvite(key: string): Promise<DreamEvent | null> {
  return captureRequest<DreamEvent|null>('invite',key);
}
