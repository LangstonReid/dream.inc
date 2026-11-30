import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Outlet, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { NoProfile, PortalShell, usePortal } from '@/components/attendee/portal-shell';
import { MessagesInbox } from '@/components/attendee/messages-inbox';
import { LiveThreadView } from '@/components/attendee/live-thread-view';
import { accountThreads, patchAccount } from '@/lib/attendee/account';
import { introductionForThread } from '@/lib/attendee/portfolio';
import type { LocalAccount } from '@/lib/attendee/types';
import { useStore } from '@/lib/store';
import { demoIntroductionState, firstName, getEvent, getEvents, getMatches, getMe, getPerson, getThreads, timeAgo } from '@/lib/selectors';
import { openingLine } from '@/data/threads';
import { relevance } from '@/data/matches';
import { colivingStories } from '@/data/coliving';
import type { Thread } from '@/data/types';
import { liveEnabled } from '@/lib/live/client';
import { LiveMessages, LiveMessagesThread } from '@/components/live-messages';
import type { LiveThread } from '@/lib/live/communications';
import { colivingDemo } from '@/lib/runtime-mode';
import { defaultInboxThread, messagesGuidanceActive, useMessagesGuidance, useDesktopInbox, useFocusedRead, type InboxDrafts, type InboxRouteContext } from '@/lib/messages-inbox-state';

interface DemoInboxContext extends InboxRouteContext {
  threads: Thread[];
  account: LocalAccount | null;
  drafts: InboxDrafts;
}

function DemoMessages() {
  const { id } = useParams(), nav = useNavigate();
  const { state, update } = useStore(), { account, event } = usePortal();
  const drafts = useRef<InboxDrafts>(new Map());
  const threads = colivingDemo ? getThreads(state).filter(t => {
    const match = getMatches(state).find(m => m.id === t.matchId);
    return match && (match.aId === 'p000' || match.bId === 'p000') && demoIntroductionState(state, match).unlocked;
  }) : account ? accountThreads(state, account) : getThreads(state);
  const shellEvent = event ?? getEvent(state, 'e1') ?? getEvents(state)[0];
  if (!shellEvent) return <NoProfile />;
  const context: DemoInboxContext = {
    threads, account, drafts: drafts.current,
    defaultId: defaultInboxThread(threads, t => t.messages.at(-1)?.at),
  };
  return <PortalShell event={shellEvent} bare inbox hideMobileTabs={!!id}>
    <MessagesInbox activeId={id} mobileThread={!!id}
      rows={threads.flatMap(t => {
        const person = getPerson(state, t.personId), last = t.messages.at(-1);
        return person ? [{ id: t.id, name: person.name, unread: t.unread,
          preview: last ? `${last.from === 'me' ? 'You: ' : ''}${last.text}` : 'Your introduction is ready.',
          time: last ? timeAgo(last.at) : 'New' }] : [];
      })}
      onSelect={(threadId, userClick) => {
        if (userClick || !messagesGuidanceActive()) update(s => ({ ...s, readThreads: [...new Set([...s.readThreads, threadId])] }));
        nav(`/messages/${threadId}`);
      }}>
      <Outlet context={context} />
    </MessagesInbox>
  </PortalShell>;
}

function DemoConversation({ thread, account, drafts }: { thread: Thread; account: LocalAccount | null; drafts: InboxDrafts }) {
  const { state, update } = useStore(), nav = useNavigate();
  const person = getPerson(state, thread.personId), match = getMatches(state).find(m => m.id === thread.matchId);
  const community = match ? getEvent(state, match.eventId) : undefined;
  const key = `${account?.id ?? 'preview'}:${thread.id}`;
  const [text, setText] = useState(() => drafts.get(key) ?? (
    !thread.messages.some(m => m.from === 'me') && person
      ? account ? introductionForThread(account, thread.id, person, match?.eventId)
        : openingLine(firstName(person.name), person.giveShort, getMe(state).dreamShort)
      : ''));
  const [notice, setNotice] = useState('');
  const write = (value: string) => { drafts.set(key, value); setText(value); };
  useEffect(() => { if (!drafts.has(key)) drafts.set(key, text); }, [drafts, key, text]);
  const markRead = useCallback(() => {
    update(s => s.readThreads.includes(thread.id) ? s : { ...s, readThreads: [...s.readThreads, thread.id] });
  }, [thread.id, update]);
  useFocusedRead(thread.id, !!thread.unread, markRead);
  if (!person) return <p className="p-6">This conversation is not available.</p>;
  const story = match && colivingDemo ? colivingStories[match.id] : undefined;
  const a = match ? getPerson(state, match.aId) : undefined;
  const b = match ? getPerson(state, match.bId) : undefined;
  // Default demo scores can choose either direction; coliving stores it in a/b.
  const reverse = !colivingDemo && a && b && relevance(a, b).direction === 'ba';
  const dreamer = reverse ? b : a;
  const giver = reverse ? a : b;
  const view: LiveThread = { id: thread.id, personId: person.id, name: person.name,
    eventId: community?.id ?? '', eventName: community?.name ?? 'your community', reason: match?.reason ?? '',
    accepted: true, unlocked: true, blocked: false, declined: false, messages: thread.messages,
    notifications: [],
    dream: dreamer?.dreamEntries?.[story?.dreamIndex ?? 0] ?? dreamer?.dream,
    give: giver?.giveEntries?.[story?.giveIndex ?? 0] ?? giver?.give,
    direction: giver ? giver.id === person.id ? 'help-you' : 'help-other' : undefined };
  const send = () => {
    if (!text.trim()) return;
    const message = { id: crypto.randomUUID(), from: 'me' as const, text: text.trim(), at: new Date().toISOString() };
    update(s => ({ ...s, sent: { ...s.sent, [thread.id]: [...(s.sent[thread.id] ?? []), message] } }));
    write('');
  };
  return <LiveThreadView thread={view} messages={thread.messages} cursor={null} historyLoading={false}
    initialLoading={false} error="" retryLoading={() => {}} older={() => {}} busy={false} sending={false}
    text={text} onText={write} onSend={send} suggested={!thread.messages.length}
    alerts={account?.notify.newMessage ?? false} alertConfirmation={notice}
    onAlerts={on => {
      if (account) update(s => patchAccount(s, account.id, a => ({ ...a, notify: { ...a.notify, newMessage: on } })));
      setNotice('Demo only. No email is sent.');
    }} accept={() => {}} onBack={() => nav('/messages')}
    options={<p className="text-sm">This fictional conversation stays in this browser. No email is sent.</p>} />;
}

function DemoMessagesThread() {
  const { id } = useParams(), context = useOutletContext<DemoInboxContext>();
  const thread = context.threads.find(t => t.id === id);
  return thread ? <DemoConversation key={`${context.account?.id}:${thread.id}`} thread={thread} account={context.account} drafts={context.drafts} />
    : <p className="p-6" role="status">This conversation is not available.</p>;
}

export function MessagesIndex() {
  const { defaultId, loading } = useOutletContext<InboxRouteContext>(), desktop = useDesktopInbox();
  const guided = useMessagesGuidance();
  if ((desktop || guided) && !loading && defaultId) return <Navigate to={defaultId} replace />;
  return <div className="flex h-full items-center justify-center p-6 text-ink-2">
    {loading ? <p role="status">Loading conversations…</p> : !defaultId ? <p>Pick a conversation</p> : null}
  </div>;
}

export function MessagesThread() {
  return liveEnabled ? <LiveMessagesThread /> : <DemoMessagesThread />;
}

export default function Messages() {
  return liveEnabled ? <LiveMessages /> : <DemoMessages />;
}
