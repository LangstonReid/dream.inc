import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { OnboardFrame, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { useStore } from '@/lib/store';
import { requireSupabase } from '@/lib/live/client';
import { membershipFromDraft } from '@/lib/attendee/account';
import { clearDraft, persistDraftForAuth } from '@/lib/attendee/draft';
import { ConfirmationPanel } from '@/components/confirmation-panel';
import { authCallbackUrl, AuthFlowError, authMessage, normalizedEmail, rememberAuthIntent } from '@/lib/live/auth-flow';
import { signupWithEmail, type EmailVerificationType } from '@/lib/live/auth-email';
import { useAuthEmailCooldown } from '@/lib/live/use-auth-email-cooldown';
import type { StepProps } from './types';

export function LiveAccountStep({ ev, draft, set, frame }: StepProps) {
  const { state, commit, refresh } = useStore();
  const userId = state.capture?.userId;
  const account = userId ? state.attendee.accounts[userId] : null;
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verify, setVerify] = useState(false);
  const [verificationType,setVerificationType]=useState<EmailVerificationType>('signup');
  const cooldown=useAuthEmailCooldown();
  const nav = useNavigate();
  const next = `/onboard?e=${encodeURIComponent(ev.id)}&resume=1`;
  const signin = `/signin?next=${encodeURIComponent(next)}`;
  const mismatch=!!account&&!!draft.account.email.trim()&&normalizedEmail(account.email)!==normalizedEmail(draft.account.email);
  const submit = async () => {
    if(busy)return;
    setError(''); setBusy(true);
    try {
      const a = draft.account;
      if (!a.firstName.trim() || !a.lastName.trim()) throw new Error('Add your first and last name.');
      if (!account) {
        if(cooldown.blocked())return;
        const address=normalizedEmail(a.email);
        if (!/^\S+@\S+\.\S+$/.test(address)) throw new Error('Enter a valid email.');
        if (password.length < 8) throw new Error('Use at least 8 characters for your password.');
        if(!persistDraftForAuth(draft))throw new Error('Your browser could not keep a copy of your answers. Enable site storage before creating your account. Keep this tab open so your answers are not lost.');
        rememberAuthIntent(address,next);
        const outcome = await signupWithEmail(requireSupabase().auth, {
          email:address,password,firstName:a.firstName,lastName:a.lastName,
          redirectTo:authCallbackUrl(window.location.origin,import.meta.env.BASE_URL,next),
        });
        setPassword('');
        setVerificationType(outcome.verificationType);
        if(outcome.session){
          if(!outcome.session.user.email_confirmed_at)throw new AuthFlowError('confirmation_missing');
          await refresh();setVerify(false);
        }else{cooldown.requested();setVerify(true);}
        return;
      }
      if(mismatch)throw new Error('Choose which account to use before saving this profile.');
      const fresh = membershipFromDraft(draft);
      await commit(s => {
        if(s.capture?.userId!==account.id)throw new AuthFlowError('account_loading');
        return { ...s, role: 'attendee', attendee: { sessionId: account.id, accounts: {
        [account.id]: { ...account, firstName: a.firstName.trim(), lastName: a.lastName.trim(),
          activeEventId: ev.id, memberships: [...account.memberships.filter(m => m.eventId !== ev.id), fresh] },
      } } };
      });
      const saved=await refresh();
      if(saved?.capture?.userId!==account.id||!saved.attendee.accounts[account.id]?.memberships.some(m=>m.eventId===ev.id))throw new AuthFlowError('account_loading');
      clearDraft(ev.id);
      nav('/profile', { replace: true });
    } catch (e) { setError(e&&typeof e==='object'&&'code' in e?authMessage(e):e instanceof Error ? e.message : 'We could not save your profile. Your answers are still on this device.'); }
    finally { setBusy(false); }
  };
  return <OnboardFrame {...frame} footer={<PrimaryBar label={verify&&!account?'Check your email':busy ? 'Saving…' : account ? 'Save my profile' : cooldown.remaining?`Try again in ${cooldown.remaining}s`:'Create account'} onClick={() => void submit()} disabled={busy || (!account&&(verify||cooldown.remaining>0)) || mismatch} />}>
    <StepHead title="Save your profile" sub={account ? `Signed in as ${account.email}. Your approved dreams and gives will be saved securely for ${ev.name}.` : 'Create your account so you can return to your profile on any device.'} />
    {account?.memberships.some(m => m.eventId === ev.id) && <p className="mb-5 rounded-xl bg-paper-2 p-3 text-[14px]">You already have a profile for this event. Saving replaces its dreams, gives, and profile links with the version you just approved.</p>}
    {mismatch&&<section className="card-flat mb-5 p-4" aria-label="Choose your account"><p>Your profile was started for <strong className="break-all">{draft.account.email}</strong>, but you are signed in as <strong className="break-all">{account.email}</strong>. Your answers have not been changed.</p>
      <div className="mt-4 flex flex-col gap-3"><button className="btn btn-outline" type="button" onClick={()=>set(d=>({...d,account:{...d.account,email:account.email,firstName:account.firstName,lastName:account.lastName}}))}>Use the signed-in account</button>
        <button className="tlink" type="button" disabled={busy} onClick={()=>void(async()=>{
          setBusy(true);
          try{if(!persistDraftForAuth(draft))throw new Error('Enable site storage before switching accounts so your answers are not lost.');const result=await requireSupabase().auth.signOut();if(result.error)throw result.error;nav(signin);}
          catch(error){setError(error instanceof Error?error.message:'Could not switch accounts.');}
          finally{setBusy(false);}
        })()}>Sign in with a different account</button></div></section>}
    {verify&&!account ? <ConfirmationPanel email={draft.account.email} next={next} verificationType={verificationType} onVerificationTypeChange={setVerificationType} onChangeEmail={()=>setVerify(false)} /> :
    <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <div className="grid grid-cols-2 gap-3">{(['firstName','lastName'] as const).map(k => <label key={k} className="label" htmlFor={`acc-${k}`}>{k === 'firstName' ? 'First name' : 'Last name'}<input id={`acc-${k}`} className="field mt-1" autoComplete={k === 'firstName' ? 'given-name' : 'family-name'} value={draft.account[k]} onChange={e => set(d => ({ ...d, account: { ...d.account, [k]: e.target.value } }))} /></label>)}</div>
      {!account && <><label className="label" htmlFor="acc-email">Email<input id="acc-email" type="email" autoComplete="email" className="field mt-1" value={draft.account.email} onChange={e => set(d => ({ ...d, account: { ...d.account, email: e.target.value } }))} /></label>
      <label className="label" htmlFor="acc-pw">Password<input id="acc-pw" type="password" autoComplete="new-password" minLength={8} className="field mt-1" value={password} onChange={e => setPassword(e.target.value)} /><span className="caption mt-1 block">At least 8 characters.</span></label>
      <Link to={signin} className="tlink text-[14px]">Already have an account? Sign in to finish</Link></>}
      <button type="submit" className="sr-only" disabled={busy}>Continue</button>
    </form>}
    {error && <p role="alert" className="mt-4 text-[14px] text-red-800">{error}</p>}
    <p className="caption mt-6">Only your approved profile, dreams, gives, and selected links are saved. Original background text and résumé files stay on this device.</p>
  </OnboardFrame>;
}
