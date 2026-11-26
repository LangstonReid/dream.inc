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
import { colivingDemo } from '@/lib/runtime-mode';
import { activeMembership, currentAccount } from '@/lib/attendee/account';
import type { AttendeeProfile } from '@/lib/attendee/types';
import {sourceKeyOf} from '@/lib/attendee/contributions';
import {structuredText} from '@/lib/attendee/structure';

/** Coliving walkthrough only: ?tour=dreams|gives seeds a browser-local draft from the persona's saved profile. No account is created. */
type Prep = 'dreams' | 'review' | 'gives';
function prepDraft(eventId: string, prep: Prep, profile?: AttendeeProfile): Draft {
  const dreams = (profile?.dreams ?? []).slice(0, 3);
  const typed = [0, 1, 2].map((i) => dreams[i]?.text ?? '') as [string, string, string];
  // Guided mode with answers that fit a new Brussels resident, so the visitor can step through the real guided questions.
  const coaching = { situation: ['new-city'], hardest: ['shared-interests'], progress: ['real-friends'], people: ['local-guide'], other: '' };
  const base = { ...newDraft(eventId), mode: 'coaching' as const, coaching, typed };
  if (prep === 'dreams') return saveDraft({ ...base, step: 'coach-1', history: ['mode'] });
  const atReview = prep === 'review';
  const gives=(profile?.gives??[]).slice(0,3).map(g=>({...g,text:g.text.replace(/\.{2,}/g,'.').trim()}));
  const sourceText=gives.map(g=>g.text).join('\n');
  const sections=[{id:'walkthrough-offers',title:'What I can offer',items:gives.map(g=>({id:g.id,text:g.text}))}];
  const approvedText=structuredText(sections).trim();
  return saveDraft({
    ...base, step: atReview ? 'review' : 'contributions', history: atReview ? ['mode', 'coach-1', 'coach-2', 'coach-3', 'coach-4'] : ['mode', 'coach-1', 'coach-2', 'coach-3', 'coach-4', 'review'], sourceText,
    structure:{sourceKey:sourceKeyOf(sourceText),sections,approved:true,edited:false},
    contributions:{sourceKey:sourceKeyOf(approvedText),items:gives.map(g=>({id:g.id,text:g.text,evidence:'',selected:true,source:'user_added'})),replaced:false,stats:{chars:approvedText.length,lines:gives.length,roleLines:0,experienceLines:0,skillLines:0}},
    review: { northStar: (profile?.northStar || 'Feel at home in Brussels and help my neighbours feel at home too.').replace(/\bneighbors\b/g,'neighbours'), dreams: dreams.map((d, i) => ({ ...d, selected: true, dreamIndex: i })), regenerations: 0, sourceKey: '', fallback: true, selectionPolicy: 2 },
  });
}

function Flow({ eventId, resumed, prep }: { eventId: string; resumed: boolean; prep?: Prep }) {
  const { state } = useStore();
  const nav = useNavigate();
  const ev = getEvent(state, eventId)!;
  const [draft, setDraft] = useState<Draft>(() => prep ? prepDraft(eventId, prep, activeMembership(currentAccount(state))?.profile) : loadDraft(eventId) ?? saveDraft(newDraft(eventId)));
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

  if (prep && draft.step === 'account') return <AttendeeError event={ev} title="This is where a new resident saves their profile" body="In the walkthrough this profile is already saved, so nothing new is created. Your practice answers stay in this browser only." action={{ label: 'Open her profile', onClick: () => nav('/profile') }} />;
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
  const tourPrep = params.get('tour');
  const prep: Prep | undefined = colivingDemo && (tourPrep === 'dreams' || tourPrep === 'review' || tourPrep === 'gives') ? tourPrep : undefined;
  return <Flow key={`${ev.id}:${prep ?? ''}`} eventId={ev.id} prep={prep} resumed={!prep && params.get('resume') === '1'&&restart!==eventId} />;
}
