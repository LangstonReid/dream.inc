import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { OnboardFrame, PreviewNote, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { EventMark } from '@/components/dream';
import { saveState, useStore } from '@/lib/store';
import { finalizeDraft, findByEmail } from '@/lib/attendee/account';
import { clearDraft } from '@/lib/attendee/draft';
import { logFunnel } from '@/lib/attendee/funnel';
import { isEmail } from '@/lib/attendee/validate';
import type { LocalAccount } from '@/lib/attendee/types';
import type { StepProps } from './types';
import { liveEnabled } from '@/lib/live/client';
import { LiveAccountStep } from './live-account';

type Errors = Partial<Record<'email' | 'password' | 'firstName' | 'lastName', string>>;

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function AccountStep(props: StepProps) {
  return liveEnabled ? <LiveAccountStep {...props} /> : <DemoAccountStep {...props} />;
}

function DemoAccountStep({ ev, draft, set, frame }: StepProps) {
  const { state, update } = useStore();
  const nav = useNavigate();
  const a = draft.account;
  const google = a.method === 'google-preview';
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [gOpen, setGOpen] = useState(false);
  const [g, setG] = useState({ firstName: a.firstName, lastName: a.lastName, email: a.email });
  const [gErr, setGErr] = useState<string | null>(null);
  const [existing, setExisting] = useState<LocalAccount | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => nav('/matches', { replace: true }), 1600);
    return () => clearTimeout(t);
  }, [done, nav]);

  const field = (k: 'firstName' | 'lastName' | 'email', v: string) => set((d) => ({ ...d, account: { ...d.account, [k]: v } }));

  const validate = (): Errors => {
    const e: Errors = {};
    if (!a.firstName.trim()) e.firstName = 'Add your first name.';
    if (!a.lastName.trim()) e.lastName = 'Add your last name.';
    if (!isEmail(a.email)) e.email = 'Enter a valid email address.';
    if (!google && password.length < 8) e.password = 'Use at least 8 characters.';
    return e;
  };

  const persist = (opts: { existingId?: string; overwrite: boolean }) => {
    const { next } = finalizeDraft(state, draft, { ...opts, googleConnected: google });
    if (!saveState(next)) {
      setSaveErr('We could not save your profile on this device. Your answers are still here; try again.');
      return;
    }
    update(() => next);
    setPassword('');
    logFunnel({ eventId: ev.id, session: draft.id, type: 'completed', screen: 'account', mode: draft.mode ?? undefined });
    clearDraft(ev.id);
    setDone(true);
  };

  const submit = () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    const found = findByEmail(state, a.email);
    if (found) {
      setExisting(found);
      return;
    }
    persist({ overwrite: true });
  };

  if (done) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 bg-accent px-6 text-center text-accent-foreground" role="status">
        <EventMark event={ev} size={64} className="ring-4 ring-white/30" />
        <h1 className="font-display text-[48px] leading-none">You&rsquo;re in.</h1>
        <p className="text-[15px] opacity-90">Taking you to your matches at {ev.name}.</p>
      </div>
    );
  }

  const hasHere = existing?.memberships.some((m) => m.eventId === ev.id);

  return (
    <OnboardFrame {...frame} footer={<PrimaryBar label="Continue" onClick={submit} />}>
      <StepHead title="Save your demo profile" sub="This is an interactive demo. No real account is created and no confirmation email will be sent." />

      {google ? (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-paper-2 px-4 py-3">
          <GoogleMark />
          <p className="flex-1 text-[14px] text-ink-2">Google preview: {a.email}. Confirm your name below.</p>
          <button className="btn btn-ghost btn-sm" onClick={() => set((d) => ({ ...d, account: { ...d.account, method: 'email' } }))}>Use email</button>
        </div>
      ) : (
        <>
          <button type="button" className="btn btn-outline h-[52px] w-full text-[15px]" onClick={() => setGOpen(true)} data-testid="button-google">
            <GoogleMark /> Continue with Google <span className="text-[12px] font-normal text-ink-muted">(preview)</span>
          </button>
          <div className="my-5 flex items-center gap-3 text-[13px] text-ink-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
        </>
      )}

      <form className="mt-4 flex flex-col gap-4" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {!google && (
          <>
            <div>
              <label htmlFor="acc-email" className="label">Email</label>
              <input id="acc-email" type="email" autoComplete="email" className="field" value={a.email} onChange={(e) => { field('email', e.target.value); setExisting(null); }} aria-invalid={!!errors.email} aria-describedby="acc-email-err" data-testid="input-email" />
              {errors.email && <p id="acc-email-err" className="mt-1.5 text-[13px] text-[#9a2a20]" role="alert">{errors.email}</p>}
            </div>
            <div>
              <label htmlFor="acc-pw" className="label">Password</label>
              <div className="relative">
                <input id="acc-pw" type={show ? 'text' : 'password'} autoComplete="new-password" className="field pr-12" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.password} aria-describedby="acc-pw-help" data-testid="input-password" />
                <button type="button" className="icon-btn absolute right-0.5 top-1/2 -translate-y-1/2 border-transparent" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} data-testid="button-toggle-password">
                  {show ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              <p id="acc-pw-help" className={errors.password ? 'mt-1.5 text-[13px] text-[#9a2a20]' : 'mt-1.5 text-[12px] text-ink-muted'} role={errors.password ? 'alert' : undefined}>
                {errors.password ?? 'At least 8 characters. In this preview it is only checked for length and never saved.'}
              </p>
            </div>
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          {(['firstName', 'lastName'] as const).map((k) => (
            <div key={k}>
              <label htmlFor={`acc-${k}`} className="label">{k === 'firstName' ? 'First name' : 'Last name'}</label>
              <input id={`acc-${k}`} autoComplete={k === 'firstName' ? 'given-name' : 'family-name'} className="field" value={a[k]} onChange={(e) => field(k, e.target.value)} aria-invalid={!!errors[k]} data-testid={`input-${k}`} />
              {errors[k] && <p className="mt-1.5 text-[13px] text-[#9a2a20]" role="alert">{errors[k]}</p>}
            </div>
          ))}
        </div>
        <button type="submit" className="sr-only">Continue</button>
      </form>

      {existing && (
        <div className="mt-5 rounded-2xl border border-line-strong bg-paper-2 p-4" role="alert" data-testid="text-existing-account">
          <p className="text-[15px] font-medium text-ink">Looks like you already have an account</p>
          <p className="mt-1 text-[14px] text-ink-muted">A profile for {existing.email} is saved in this browser{hasHere ? ` for ${ev.name}` : ''}.</p>
          <button className="tlink mt-2 min-h-[44px] text-[14px]" onClick={() => setSignInOpen(true)} data-testid="button-sign-in-existing">Sign in</button>
        </div>
      )}
      {saveErr && <p className="mt-4 text-[14px] text-[#9a2a20]" role="alert">{saveErr}</p>}

      <PreviewNote>Preview: accounts live only in this browser. There is no secure sign-in, Google is not contacted, and no email is sent.</PreviewNote>

      <Dialog open={gOpen} onOpenChange={setGOpen}>
        <DialogContent className="max-w-[440px] rounded-[20px] border-line bg-paper p-6">
          <DialogTitle className="h3">Confirm your details</DialogTitle>
          <DialogDescription className="text-[14px] text-ink-muted">Google preview. This does not connect to Google; type the name and email you would use.</DialogDescription>
          <div className="mt-2 flex flex-col gap-3">
            {(['firstName', 'lastName', 'email'] as const).map((k) => (
              <div key={k}>
                <label htmlFor={`g-${k}`} className="label">{k === 'firstName' ? 'First name' : k === 'lastName' ? 'Last name' : 'Google email'}</label>
                <input id={`g-${k}`} className="field" type={k === 'email' ? 'email' : 'text'} value={g[k]} onChange={(e) => setG((x) => ({ ...x, [k]: e.target.value }))} data-testid={`input-google-${k}`} />
              </div>
            ))}
            {gErr && <p className="text-[13px] text-[#9a2a20]" role="alert">{gErr}</p>}
            <button
              className="btn btn-accent mt-2 w-full"
              onClick={() => {
                if (!g.firstName.trim() || !g.lastName.trim() || !isEmail(g.email)) {
                  setGErr('Add your first name, last name, and a valid email.');
                  return;
                }
                set((d) => ({ ...d, account: { firstName: g.firstName, lastName: g.lastName, email: g.email, method: 'google-preview' } }));
                setGErr(null);
                setErrors({});
                setExisting(null);
                setGOpen(false);
              }}
              data-testid="button-google-confirm"
            >
              Use these details
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={signInOpen} onOpenChange={setSignInOpen}>
        <DialogContent className="max-w-[460px] rounded-[20px] border-line bg-paper p-6">
          <DialogTitle className="h3">Sign in on this device</DialogTitle>
          <DialogDescription className="text-[14px] text-ink-muted">
            Local preview only: there is no password check here. Continuing switches to the profile saved in this browser for {existing?.email}.
          </DialogDescription>
          <div className="mt-3 flex flex-col gap-2">
            {hasHere ? (
              <>
                <button className="btn btn-accent w-full" onClick={() => existing && persist({ existingId: existing.id, overwrite: true })} data-testid="button-overwrite">Replace my dreams and gives with these</button>
                <button className="btn btn-outline w-full" onClick={() => existing && persist({ existingId: existing.id, overwrite: false })} data-testid="button-keep-existing">Keep my existing profile</button>
              </>
            ) : (
              <button className="btn btn-accent w-full" onClick={() => existing && persist({ existingId: existing.id, overwrite: true })} data-testid="button-attach">Add {ev.name} to my profile</button>
            )}
            <button className="btn btn-ghost w-full" onClick={() => setSignInOpen(false)}>Cancel</button>
          </div>
        </DialogContent>
      </Dialog>
    </OnboardFrame>
  );
}
