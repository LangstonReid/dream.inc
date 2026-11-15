import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MarketingShell } from '@/components/marketing-shell';
import { Eyebrow } from '@/components/dream';
import { invitePath } from '@/lib/attendee/invite-link';

export default function Join() {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const path = invitePath(value);
    if (!path) {
      setError('Paste the full invite link your host sent, or enter its invite code.');
      return;
    }
    navigate(path);
  }

  return (
    <MarketingShell>
      <section className="wrap py-16 md:py-24">
        <div className="mx-auto max-w-lg">
          <Eyebrow>Your community is waiting</Eyebrow>
          <h1 className="h2 mt-4">Join with a link</h1>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-2">
            Paste the invitation your host shared with you. We’ll open the right community so you can take your seat.
          </p>
          <form className="card mt-8 p-6 sm:p-8" onSubmit={submit}>
            <label className="label" htmlFor="invite-link">Invite link or code</label>
            <p className="caption mb-3 mt-2" id="invite-help">You’ll usually find it in an email or message from your organizer.</p>
            <input
              className="field"
              id="invite-link"
              name="invite"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={2048}
              placeholder="Paste your invite link or code"
              value={value}
              onChange={event => { setValue(event.target.value); setError(''); }}
              aria-describedby={`invite-help${error ? ' invite-error' : ''}`}
              aria-invalid={!!error}
              data-testid="input-invite-link"
            />
            {error && <p className="mt-3 text-sm text-ink" id="invite-error" role="alert">{error}</p>}
            <button className="btn btn-ink mt-5 w-full" type="submit" data-testid="button-open-invite">Open my invite</button>
          </form>
          <p className="caption mt-5">Don’t have an invitation yet? Ask your organizer for their Dream join link.</p>
          <p className="mt-5 text-sm text-ink-2">Already joined? <Link to="/signin" className="tlink">Sign in to your account</Link>.</p>
        </div>
      </section>
    </MarketingShell>
  );
}
