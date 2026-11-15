import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Dots, Page, Wordmark } from '@/components/dream';
import { useStore, type Role } from '@/lib/store';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const nav = useNavigate();
  const { update } = useStore();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('That email looks off. Check it and try again.');
      return;
    }
    setError('');
    setSent(true);
  };

  const enter = (role: Role, to: string) => {
    update((s) => ({ ...s, role }));
    nav(to);
  };

  return (
    <div className="dot-grid flex min-h-[100dvh] flex-col bg-paper">
      <header className="wrap flex h-[68px] items-center">
        <Wordmark />
      </header>
      <main className="flex flex-1 items-center justify-center px-6 pb-24">
        <Page className="w-full max-w-[440px]">
          <div className="card card-lg p-7 sm:p-10">
            {!sent ? (
              <form onSubmit={submit} noValidate>
                <p className="eyebrow">Sign in</p>
                <h1 className="h3 mt-3 text-[32px]">
                  Welcome <em>back.</em>
                </h1>
                <label htmlFor="email" className="label mt-8">Email</label>
                <input id="email" type="email" autoComplete="email" className="field" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} data-testid="input-email" />
                {error && <p className="mt-2 text-[13px] text-ink" role="alert">{error}</p>}
                <button type="submit" className="btn btn-ink mt-5 w-full" data-testid="button-continue">Continue</button>
                <p className="caption mt-5 text-center">We'll email you a link. No password to remember.</p>
              </form>
            ) : (
              <div className="text-center" aria-live="polite">
                <div className="flex justify-center py-2">
                  <Dots className="text-ink" label="Waiting for the link" />
                </div>
                <h1 className="h3 mt-6 text-[32px]">
                  Check your <em>inbox.</em>
                </h1>
                <p className="mt-3 text-[15px] text-ink-muted">
                  In the live product, a sign-in link goes to <span className="font-medium text-ink">{email}</span>.
                </p>
                <div className="mt-6 rounded-2xl border border-dashed border-line-strong bg-paper-2 px-4 py-3 text-left">
                  <p className="eyebrow">Demo mode</p>
                  <p className="mt-1 text-[14px] text-ink-2">No email was sent. This is a clickable preview, so pick where to go next.</p>
                </div>
                <div className="mt-6 flex flex-col gap-2">
                  <button className="btn btn-ink w-full" onClick={() => enter('attendee', '/home')} data-testid="button-demo-attendee">Open as an attendee</button>
                  <button className="btn btn-outline w-full" onClick={() => enter('organizer', '/org')} data-testid="button-demo-organizer">Open as an organizer</button>
                </div>
                <button className="tlink mt-6 text-[14px]" onClick={() => setSent(false)} data-testid="button-use-other-email">Use a different email</button>
              </div>
            )}
          </div>
          <p className="caption mt-6 text-center">
            New here? <Link to="/i/long-table" className="tlink">Open an invite</Link> or <Link to="/org/events/new" className="tlink">host an event</Link>.
          </p>
        </Page>
      </main>
    </div>
  );
}
