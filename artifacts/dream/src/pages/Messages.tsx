import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Send } from 'lucide-react';
import { NoProfile, PortalShell, usePortal } from '@/components/attendee/portal-shell';
import { accountThreads } from '@/lib/attendee/account';
import { introductionForThread } from '@/lib/attendee/portfolio';
import type { LocalAccount } from '@/lib/attendee/types';
import { Avatar, EmptyState, Page } from '@/components/dream';
import { useStore } from '@/lib/store';
import { firstName, getEvent, getEvents, getMatches, getMe, getPerson, getThreads, timeAgo } from '@/lib/selectors';
import { openingLine } from '@/data/threads';
import { cn } from '@/lib/utils';
import type { Thread } from '@/data/types';
import {liveEnabled} from '@/lib/live/client';
import {LiveMessages} from '@/components/live-messages';
import { colivingDemo, demoMode } from '@/lib/runtime-mode';
import { ColivingMessages } from '@/components/demo/coliving-resident';

function ThreadList({ threads, activeId }: { threads: Thread[]; activeId?: string }) {
  const { state } = useStore();
  if (threads.length === 0) return <div className="p-6"><EmptyState sentence="No conversations yet. Say hello to a match." action={{ label: 'See my matches', to: '/matches' }} /></div>;
  return (
    <ul className="divide-y divide-line">
      {threads.map((t) => {
        const p = getPerson(state, t.personId);
        if (!p) return null;
        const last = t.messages[t.messages.length - 1];
        return (
          <li key={t.id}>
            <Link to={`/messages/${t.id}`} className={cn('row-hover flex min-h-[80px] gap-3 px-5 py-4 lg:px-6', activeId === t.id && 'bg-paper-2')} data-testid={`link-thread-${t.id}`}>
              <Avatar name={p.name} size={44} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className={cn('person-name truncate text-[18px]')}>{p.name}</p>
                  <span className="shrink-0 font-mono text-[11px] text-ink-muted">{last ? timeAgo(last.at) : 'New'}</span>
                </div>
                <p className={cn('mt-0.5 line-clamp-2 text-[14px]', t.unread ? 'font-medium text-ink' : 'text-ink-muted')}>
                  {last ? `${last.from === 'me' ? 'You: ' : ''}${last.text}` : 'Start the conversation. Your intro is ready.'}
                </p>
              </div>
              {t.unread && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-ink" aria-label="Unread" />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ThreadView({ thread, account }: { thread: Thread; account?: LocalAccount | null }) {
  const { state, update } = useStore();
  const me = getMe(state);
  const p = getPerson(state, thread.personId);
  const m = getMatches(state).find((x) => x.id === thread.matchId);
  const ev = m ? getEvent(state, m.eventId) : undefined;
  const hasMine = thread.messages.some((x) => x.from === 'me');
  const [text, setText] = useState(() => (!hasMine && p
    ? account ? introductionForThread(account, thread.id, p, m?.eventId) : openingLine(firstName(p.name), p.giveShort, me.dreamShort)
    : ''));
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [thread.messages.length]);

  useEffect(() => {
    if (thread.unread) update((s) => ({ ...s, readThreads: [...s.readThreads, thread.id] }));
  }, [thread.id, thread.unread, update]);

  if (!p) return null;

  const send = () => {
    const body = text.trim();
    if (!body) return;
    update((s) => ({ ...s, sent: { ...s.sent, [thread.id]: [...(s.sent[thread.id] ?? []), { id: `s-${Date.now()}`, from: 'me', text: body, at: new Date().toISOString() }] } }));
    setText('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3 lg:px-6 lg:py-4">
        <Link to="/messages" className="icon-btn border-transparent lg:hidden" aria-label="Back to conversations" data-testid="button-back-threads">
          <ArrowLeft size={18} />
        </Link>
        <Avatar name={p.name} size={40} />
        <div className="min-w-0 flex-1">
          <p className="person-name truncate" data-tour={demoMode?'guide-native-thread-name':undefined}>{p.name}</p>
          <p className="truncate text-[13px] text-ink-muted">{ev ? `Matched at ${ev.name}` : p.bio}</p>
        </div>
        {m && <Link to={`/matches/${m.id}?event=${encodeURIComponent(m.eventId)}`} className="btn btn-ghost btn-sm hidden sm:inline-flex" data-testid="link-view-match">View match</Link>}
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-6 lg:px-6">
        {m && (
          <div className="mx-auto mb-6 max-w-[420px] rounded-2xl border border-dashed border-line-strong px-4 py-3 text-center">
            <p className="eyebrow">Why you matched</p>
            <p className="mt-1 text-[14px] text-ink-2">{m.reason}.</p>
          </div>
        )}
        <div className="flex flex-col gap-3">
          {thread.messages.map((msg) => (
            <div key={msg.id} className={cn('flex flex-col', msg.from === 'me' ? 'items-end' : 'items-start')}>
              <div className={cn('max-w-[85%] rounded-[18px] border px-4 py-3 text-[15px] leading-[1.55] shadow-paper', msg.from === 'me' ? 'rounded-br-md border-transparent bg-accent-soft text-ink' : 'rounded-bl-md border-line bg-paper-2 text-ink-2')}>
                {msg.text}
              </div>
              <span className="mt-1 px-1 font-mono text-[11px] text-ink-muted">{timeAgo(msg.at)}</span>
            </div>
          ))}
          {thread.messages.length === 0 && <p className="caption py-6 text-center">Your intro is written below. Send it as is, or make it yours.</p>}
          <div ref={end} />
        </div>
      </div>
      <form
        className="border-t border-line bg-paper px-4 py-3 lg:px-6"
        style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="flex items-end gap-2">
          <label htmlFor="composer" className="sr-only">Message {firstName(p.name)}</label>
          <textarea
            id="composer"
            rows={text.length > 90 ? 3 : 1}
            className="field min-h-[48px] flex-1 resize-none"
            placeholder={`Message ${firstName(p.name)}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            data-testid="input-composer"
          />
          <button type="submit" className="btn btn-ink h-12 px-4" disabled={!text.trim()} aria-label="Send" data-testid="button-send">
            <Send size={16} />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function DemoMessages() {
  const { id } = useParams();
  const { state } = useStore();
  const { account, event } = usePortal();
  const sample = !account;
  const threads = account ? accountThreads(state, account) : getThreads(state);
  const active = threads.find((t) => t.id === id);
  const shellEvent = event ?? getEvent(state, 'e1') ?? getEvents(state)[0];
  if (!shellEvent) return <NoProfile />;

  return (
    <PortalShell event={shellEvent} bare hideMobileTabs={!!id&&!demoMode}>
      <Page className="lg:grid lg:h-[100dvh] lg:grid-cols-[45%_55%]">
        <section className={cn('border-line lg:flex lg:min-h-0 lg:flex-col lg:border-r', id ? 'hidden lg:flex' : 'pb-24 lg:pb-0')}>
          <div className="px-6 pb-4 pt-8 lg:pt-12">
            <p className="eyebrow">Messages</p>
            <h1 className="h2 mt-3">
              Your <em>introductions.</em>
            </h1>
            {sample && <p className="mt-3 rounded-xl bg-paper-2 px-3 py-2 text-[13px] text-ink-muted" data-testid="text-sample-threads">Sample conversations for this preview. Create a profile from your event link to start your own.</p>}
          </div>
          <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <ThreadList threads={threads} activeId={id} />
          </div>
        </section>
        <section className={cn('min-h-0', id ? 'flex h-[calc(100dvh-56px)] flex-col lg:h-[100dvh]' : 'hidden lg:flex lg:flex-col')}>
          {active ? (
            <ThreadView key={active.id} thread={active} account={account} />
          ) : id ? (
            <div className="p-6"><EmptyState sentence="This conversation could not be found." action={{ label: 'Back to messages', to: '/messages' }} /></div>
          ) : (
            <div className="flex flex-1 items-center justify-center bg-paper-2 p-10">
              <p className="display max-w-[22ch] text-center text-[26px] leading-[1.25] text-ink-muted">Pick a conversation. Every one started with a reason.</p>
            </div>
          )}
        </section>
      </Page>
    </PortalShell>
  );
}

export default function Messages() {
  return colivingDemo?<ColivingMessages/>:liveEnabled?<LiveMessages/>:<DemoMessages/>;
}
