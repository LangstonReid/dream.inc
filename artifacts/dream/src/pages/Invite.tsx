import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { EventMark, eventStyle } from '@/components/dream';
import { AttendeeError } from '@/components/attendee/attendee-error';
import { useStore } from '@/lib/store';
import { getEvents } from '@/lib/selectors';
import { welcomeCopy } from '@/lib/attendee/copy';
import { loadDraft, newDraft, saveDraft } from '@/lib/attendee/draft';
import { logFunnel } from '@/lib/attendee/funnel';
import { currentAccount } from '@/lib/attendee/account';
import type { Draft } from '@/lib/attendee/types';
import { liveEnabled } from '@/lib/live/client';
import { captureRequest } from '@/lib/live/data';
import { demoMode } from '@/lib/runtime-mode';

export default function Invite() {
  const { token } = useParams();
  const [params] = useSearchParams();
  const { state, update } = useStore();
  const nav = useNavigate();
  const event = getEvents(state).find((e) => e.token === token);
  const [draft] = useState<Draft | null>(() => (event?.active ? loadDraft(event.id) ?? saveDraft(newDraft(event.id)) : null));
  const inProgress = !!draft && (draft.history.length > 0 || draft.step !== 'mode');
  const forceWelcome = params.get('welcome') === '1';
  const [preview,setPreview]=useState<{summary:string;prescore:number}[]>([]);
  const [previewError,setPreviewError]=useState('');
  useEffect(()=>{
    setPreview([]);setPreviewError('');
    if(!liveEnabled||!event?.active)return;
    let cancelled=false;
    captureRequest<{summary:string;prescore:number}[]>('preview',{eventId:event.id})
      .then(rows=>{if(!cancelled)setPreview(rows);})
      .catch(e=>{if(!cancelled)setPreviewError(e.message);});
    return()=>{cancelled=true;};
  },[event?.id,event?.active]);

  useEffect(() => {
    if (!event?.active || (inProgress && !forceWelcome)) return;
    if (draft) logFunnel({ eventId: event.id, session: draft.id, type: 'view', screen: 'welcome' });
  }, [event?.id, event?.active, inProgress, forceWelcome, draft]);

  if (!event) return <AttendeeError title="This link is not working" body="It may have expired or been mistyped. Ask your host for a fresh link." action={{label:'Enter another invite',onClick:()=>nav('/join')}} />;
  if (!event.active) return <AttendeeError event={event} title={`${event.name} is closed to new guests`} body="Your host has paused sign-ups for now." />;
  if (inProgress && !forceWelcome) return <Navigate to={`/onboard?e=${event.id}&resume=1`} replace />;

  const copy = welcomeCopy(event);
  const nextSteps = [
    `Share your ${(event.labelDreams || 'Dreams').toLowerCase()} (about 2 minutes)`,
    `Share what you can ${(event.labelGives || 'Gives').toLowerCase().replace(/s$/, '')} (about 1 minute)`,
    'Create your account',
    liveEnabled ? 'Save your profile for future opportunities' : 'Get matched and start talking',
  ];
  const acct = currentAccount(state);
  const already = acct?.memberships.some((m) => m.eventId === event.id);

  return (
    <div style={eventStyle(event.accent, event.brandTheme, event.brandAccentColor)} className="flex min-h-[100dvh] flex-col bg-paper">
      <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col px-5 pb-[calc(130px+env(safe-area-inset-bottom))] pt-6 sm:pt-10">
        <div className="flex items-center gap-3">
          <EventMark event={event} size={40} />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-medium text-ink" data-testid="text-event-name">{event.name}</p>
            <p className="truncate text-[12px] text-ink-muted">Hosted by {event.host}</p>
          </div>
        </div>
        {demoMode&&<p className="mt-5 rounded-xl border border-line bg-paper-2 p-3 text-[14px]" role="note">Demo invitation: this community is fictional. Joining here will not create a real account or send a confirmation email. For a real signup, use the live invite from your organizer.</p>}
        <h1 className="mt-6 font-display text-[29px] leading-[1.12] tracking-[-0.02em] text-ink sm:text-[36px]" data-testid="text-welcome-headline">{copy.headline}</h1>
        <ul className="mt-5 flex flex-col gap-2.5">
          {copy.bullets.map((b) => (
            <li key={b} className="flex gap-3 text-[15px] leading-[1.45] text-ink-2">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"><Check size={12} strokeWidth={3} /></span>
              {b}
            </li>
          ))}
        </ul>
        {previewError&&<p role="status" className="mt-4 text-[13px] text-ink-muted">{previewError}</p>}
        {preview.length>0&&<section className="mt-6" aria-label="Room preview">
          <h2 className="eyebrow">What people here could offer</h2>
          <ul className="mt-3 flex flex-col gap-3">{preview.slice(0,3).map(row=><li key={row.summary} className="card-flat p-4 text-[14px] text-ink-2">{row.summary}</li>)}</ul>
        </section>}
        <section className="mt-6 rounded-[20px] border border-line bg-paper-2 p-4" aria-labelledby="next-h">
          <h2 id="next-h" className="eyebrow">What happens next</h2>
          <ol className="mt-2.5 flex flex-col">
            {nextSteps.map((n, i) => (
              <li key={n} className="flex items-baseline gap-3 border-t border-dashed border-line py-2 text-[14px] text-ink first:border-t-0">
                <span className="w-5 font-mono text-[12px] text-accent">{String(i + 1).padStart(2, '0')}</span>
                {n}
              </li>
            ))}
          </ol>
        </section>
        {already && (
          <p className="mt-4 text-[14px] text-ink-2">
            You already have a profile here. <Link to="/matches" className="tlink">Go to your matches</Link>
          </p>
        )}
      </main>
      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-paper/95 backdrop-blur" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto max-w-[560px] px-5 pt-3">
          <button
            className="btn btn-accent h-[52px] w-full text-[15px]"
            onClick={() => {
              update((s) => ({ ...s, inviteEventId: event.id }));
              nav(`/onboard?e=${event.id}`);
            }}
            data-testid="button-continue"
          >
            Continue
          </button>
          <p className="mt-2 text-center text-[12px] text-ink-muted">Takes about 4 minutes.</p>
        </div>
      </div>
    </div>
  );
}
