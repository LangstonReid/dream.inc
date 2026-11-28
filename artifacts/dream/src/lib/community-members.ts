import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DreamEvent, Person } from '@/data/types';
import { useStore } from './store';
import { getMatches, getThreads } from './selectors';
import { colivingStories } from '@/data/coliving';
import { demoMode } from './runtime-mode';
import { captureRequest } from './live/data';

export interface MemberProfile {
  person: Person;
  role: string;
  joinedAt: string | null;
  invitedAt: string | null;
  lastActiveAt: string | null;
  matches: number;
  dreamsHelped: number | null;
  helpedOthers: number | null;
  links: Record<string, string>;
  photoUrl?: string;
  canRemove: boolean;
  canReinvite: boolean;
  invitationId?: string;
}
export type MemberOperation =
  | { operation: 'remove' | 'reinvite'; personId: string }
  | { operation: 'invite'; email: string; name: string };

export function useCommunityMembers(event: DreamEvent, fallback: Person[]) {
  const { state, update, refresh } = useStore();
  const cache = useQueryClient();
  const key = ['community-members', state.capture?.userId, event.id];
  const query = useQuery({
    queryKey: key,
    queryFn: () => captureRequest<MemberProfile[]>('organizer-members', { operation: 'list', eventId: event.id }, state.capture?.userId ?? undefined),
    enabled: !demoMode && !!state.capture?.userId,
    staleTime: 15_000,
  });
  const demoProfiles: MemberProfile[] = fallback.map(person => {
    const matches = getMatches(state).filter(m => m.eventId === event.id && m.status === 'accepted' && [m.aId, m.bId].includes(person.id));
    const times = getThreads(state).filter(t => matches.some(m => m.id === t.matchId)).flatMap(t => t.messages.map(m => m.at));
    const email = person.email?.replace(/@.*\.example\.invalid$/, '@example.com');
    return {
      person: { ...person, email },
      role: 'attendee',
      joinedAt: person.status === 'invited' ? null : person.joinedAt,
      invitedAt: person.status === 'invited' ? person.joinedAt : null,
      lastActiveAt: person.status === 'invited' ? null : [...times, person.joinedAt].sort().at(-1) ?? null,
      matches: matches.length,
      dreamsHelped: matches.filter(m => m.aId === person.id && colivingStories[m.id]?.helped).length,
      helpedOthers: matches.filter(m => m.bId === person.id && colivingStories[m.id]?.helped).length,
      links: {},
      canRemove: true,
      canReinvite: person.status === 'invited',
    };
  });
  const mutation = useMutation({
    mutationFn: async (operation: MemberOperation) => {
      if (!demoMode) return captureRequest('organizer-members', { ...operation, eventId: event.id }, state.capture?.userId ?? undefined);
      if (operation.operation === 'remove') {
        update(s => ({ ...s, demoRemovedMembers: { ...s.demoRemovedMembers, [event.id]: [...(s.demoRemovedMembers?.[event.id] ?? []), operation.personId] } }));
      } else if (operation.operation === 'invite') {
        const person: Person = { id: `demo-invite-${crypto.randomUUID()}`, name: operation.name.trim() || operation.email,
          email: operation.email, eventIds: [event.id], status: 'invited', joinedAt: new Date().toISOString(),
          bio: '', trying: '', help: '', dream: '', dreamShort: '', theme: 'general', give: '', giveShort: '', giveCategory: 'Skills' };
        update(s => ({ ...s, demoInvitedPeople: [...(s.demoInvitedPeople ?? []), person] }));
      } else {
        const person = fallback.find(p => p.id === operation.personId);
        if (!person || person.status !== 'invited') throw Error('Only pending invitations can be resent.');
        const id = `${event.id}:${person.id}`;
        if (Date.now() - Date.parse(state.demoInvitationSentAt?.[id] ?? '') < 60_000) throw Error('Please wait a minute before sending another invitation.');
        update(s => ({ ...s, demoInvitationSentAt: { ...s.demoInvitationSentAt, [id]: new Date().toISOString() } }));
      }
      return { sent: false, demo: true };
    },
    onSuccess: (_result, operation) => {
      if (demoMode) return;
      if (operation.operation === 'remove') {
        cache.setQueryData<MemberProfile[]>(key, old => old?.filter(m => m.person.id !== operation.personId));
        update(s => s.capture ? { ...s, capture: { ...s.capture, people: s.capture.people.filter(p => p.id !== operation.personId || !p.eventIds.includes(event.id)) } } : s);
      }
      void cache.invalidateQueries({ queryKey: key });
      void refresh().catch(() => undefined);
    },
  });
  return {
    profiles: demoMode ? demoProfiles : query.data ?? [],
    loading: !demoMode && query.isPending,
    error: !demoMode ? query.error : null,
    retry: query.refetch,
    act: mutation.mutateAsync,
    busy: mutation.isPending,
  };
}
