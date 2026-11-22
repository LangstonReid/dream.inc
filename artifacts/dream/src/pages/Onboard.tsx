import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { eventStyle } from '@/components/dream';
import { useStore } from '@/lib/store';
import { getEvent } from '@/lib/selectors';
import { STEP_SECTION, loadDraft, newDraft, saveDraft } from '@/lib/attendee/draft';
import { gateStep } from '@/lib/attendee/selection';
import { logFunnel } from '@/lib/attendee/funnel';
import type { Draft, Step } from '@/lib/attendee/types';
import { AttendeeError } from '@/components/attendee/attendee-error';
import { EndedInvite } from './Invite';
import type { FrameProps, StepProps } from './onboard/types';
import { ModeStep, TypedStep, FollowupsStep } from './onboard/steps-typed';
import { CoachStep } from './onboard/steps-coach';
import { DraftingStep, ReviewStep } from './onboard/steps-review';
import { BackgroundStep, LinksStep } from './onboard/steps-gives';
import { StructureStep } from './onboard/steps-structure';
import { ContributionsStep } from './onboard/steps-contributions';
import { HowStep } from './onboard/step-how';
import { AccountStep } from './onboard/step-account';

function Flow({ eventId, resumed }: { eventId: string; resumed: boolean }) {
  const { state } = useStore();
  const nav = useNavigate();
  const ev = getEvent(state, eventId)!;
  const [draft, setDraft] = useState<Draft>(() => loadDraft(eventId) ?? saveDraft(newDraft(eventId)));
  const [banner, setBanner] = useState<string | null>(resumed ? 'Welcome back, picking up where you left off.' : null);

  const set = useCallback((fn: (d: Draft) => Draft) => setDraft((d) => saveDraft(fn(d))), []);
  const go = useCallback(
    (step: Step, opts?: { replace?: boolean }) => {
      set((d) => ({ ...d, step, history: opts?.replace ? d.history : [...d.history, d.step] }));
      window.scrollTo(0, 0);
    },
    [set],
  );
  const back = useCallback(() => {
    if (draft.history.length === 0) {
      nav(`/i/${ev.token}?welcome=1`);
      return;
    }
    set((d) => ({ ...d, step: d.history[d.history.length - 1], history: d.history.slice(0, -1) }));
    window.scrollTo(0, 0);
  }, [draft.history.length, ev.token, nav, set]);

  // A resumed or back-navigated draft can never sit past a step that still needs the attendee.
  const gate = gateStep(draft);
  useEffect(() => {
    if (!gate) return;
    set((d) => {
      const at = d.history.lastIndexOf(gate);
      return { ...d, step: gate, history: at >= 0 ? d.history.slice(0, at) : d.history.filter((s) => s !== d.step) };
    });
    setBanner('Please check this step before going on.');
  }, [gate, set]);

  useEffect(() => {
    if (draft.step !== 'drafting') logFunnel({ eventId, session: draft.id, type: 'view', screen: draft.step });
  }, [draft.step, draft.id, eventId]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 7000);
    return () => clearTimeout(t);
  }, [banner]);

  const frame: FrameProps = useMemo(
    () => ({ event: ev, section: STEP_SECTION[draft.step], onBack: back, banner, onDismissBanner: () => setBanner(null) }),
    [ev, draft.step, back, banner],
  );
  const p: StepProps = { ev, draft, set, go, back, frame };

  const body = (() => {
    switch (draft.step) {
      case 'mode': return <ModeStep {...p} />;
      case 'typed': return <TypedStep {...p} />;
      case 'followups': return <FollowupsStep {...p} />;
      case 'coach-1': return <CoachStep {...p} index={0} />;
      case 'coach-2': return <CoachStep {...p} index={1} />;
      case 'coach-3': return <CoachStep {...p} index={2} />;
      case 'coach-4': return <CoachStep {...p} index={3} />;
      case 'drafting': return <DraftingStep {...p} />;
      case 'review': return <ReviewStep {...p} />;
      case 'background': return <BackgroundStep {...p} />;
      case 'structure': return <StructureStep {...p} />;
      case 'links': return <LinksStep {...p} />;
      case 'contributions': return <ContributionsStep {...p} />;
      case 'how': return <HowStep {...p} />;
      case 'account': return <AccountStep {...p} />;
      default: return <ModeStep {...p} />;
    }
  })();

  return <div style={eventStyle(ev.accent, ev.brandTheme, ev.brandAccentColor)}>{body}</div>;
}

export default function Onboard() {
  const [params] = useSearchParams();
  const { state } = useStore();
  const nav=useNavigate();
  const [restart,setRestart]=useState<string|null>(null);
  const eventId = params.get('e') ?? state.inviteEventId ?? '';
  const ev = getEvent(state, eventId);
  if (!eventId) return <Navigate to="/matches" replace />;
  if (!ev) return <AttendeeError title="This link is not working" body="The event could not be found. Ask your host for a fresh link." />;
  if (ev.archivedAt) return <EndedInvite />;
  if (!ev.active || ev.registrationClosed) return <AttendeeError title={`${ev.name} is closed to new guests`} body="Your host has paused sign-ups for now." event={ev} />;
  if(params.get('resume')==='1'&&!loadDraft(eventId)&&restart!==eventId){
    const account=state.attendee.sessionId?state.attendee.accounts[state.attendee.sessionId]:null;
    if(account?.memberships.some(m=>m.eventId===eventId))return <AttendeeError event={ev} title="Your profile is already saved" body="You have already joined this community. Open your profile to review or update your information." action={{label:'Open my profile',onClick:()=>nav('/profile')}} />;
    return <AttendeeError event={ev} title="Your earlier answers are on another browser" body="We could not find an active draft in this browser. Your account can still be used here, but private onboarding answers do not transfer between browsers or devices. Return to the browser where you started, or begin again here." action={{label:'Start again here',onClick:()=>setRestart(eventId)}} />;
  }
  return <Flow key={ev.id} eventId={ev.id} resumed={params.get('resume') === '1'&&restart!==eventId} />;
}
