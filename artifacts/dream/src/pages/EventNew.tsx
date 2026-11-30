import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { InviteCard } from '@/components/invite-card';
import { Chip, Page } from '@/components/dream';
import { Switch } from '@/components/ui/switch';
import { useStore } from '@/lib/store';
import { slugify } from '@/lib/selectors';
import { GIVE_CATEGORIES, type DreamEvent, type EventKind, type GiveCategory } from '@/data/types';
import { cn } from '@/lib/utils';
import { liveEnabled } from '@/lib/live/client';
import { editableEvent,eventDateLabel,eventInitials,fileDataUrl,saveEventBranding } from '@/lib/live/event-branding';
import { EventDetailsFields,EventDetailsPreview,EventLogoField,useLogoPreview } from '@/components/organizer/EventDetailsFields';

import { ACCENT_SWATCHES } from '@/data/content';
import { colivingDemo, demoBase, demoMode } from '@/lib/runtime-mode';

export function joinUrl(token: string) {
  return `${window.location.origin}${demoMode?demoBase:import.meta.env.BASE_URL.replace(/\/$/, '')}/i/${token}`;
}

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <input readOnly value={url} className="field font-mono text-[13px]" onFocus={(e) => e.target.select()} aria-label="Join link" data-testid="input-join-link" />
      <button
        className="btn btn-ink shrink-0"
        onClick={() => {
          navigator.clipboard?.writeText(url).catch(() => undefined);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1800);
        }}
        data-testid="button-copy-link"
      >
        {copied ? <Check size={16} /> : <Copy size={16} />}
        {copied ? 'Copied' : 'Copy link'}
      </button>
    </div>
  );
}

export default function EventNew() {
  const { state, update, commit, refresh } = useStore();
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState(()=>colivingDemo?{...editableEvent(),name:'Juniper House welcome dinner',host:'Lena Hart',hostLine:'Bring three things you would love to do and three small ways you can help a neighbour.',location:'Juniper House · Brussels',dateOverride:'Next Thursday evening'}:editableEvent());
  const [kind, setKind] = useState<EventKind>(colivingDemo?'Residents community':'Dinner');
  const [logo, setLogo] = useState<File | null>(null);
  const [accent, setAccent] = useState(ACCENT_SWATCHES[0]);
  const [cats, setCats] = useState<GiveCategory[]>([...GIVE_CATEGORIES]);
  const [saved, setSaved] = useState<DreamEvent | null>(null);
  const [created, setCreated] = useState<DreamEvent | null>(null);
  const [err, setErr] = useState('');

  const logoPreview = useLogoPreview(logo);
  const {name,host,hostLine,location,eventDate,dateOverride}=details;
  const valid = name.trim().length > 2 && host.trim().length > 2 && hostLine.trim().length > 5 && cats.length > 0;

  const save = async () => {
    setSaving(true); setErr('');
    try {
    if(created){
      if(logo){
        setSaved(await saveEventBranding(created.id,state.capture?.userId,undefined,logo));
        void refresh().catch(()=>undefined);
      }else setSaved(created);
      return;
    }
    const base = (slugify(name)||'event').slice(0,65).replace(/-$/,'');
    let token = base.length<3?`event-${base}`:base;
    const taken = new Set([...state.createdEvents.map((e) => e.token), 'long-table', 'foundry-11', 'halyard']);
    let n = 2;
    while (taken.has(token)) token = `${base}-${n++}`;
    const ev: DreamEvent = {
      id: `ev-${crypto.randomUUID()}`,
      token,
      name: name.trim(),
      kind,
      host: host.trim(),
      hostLine: hostLine.trim(),
      logoText: eventInitials(name),
      logoImage: !liveEnabled&&logo ? await fileDataUrl(logo) : undefined,
      accent,
      eventDate,
      dateOverride: dateOverride.trim(),
      dateLabel: eventDateLabel(eventDate,dateOverride),
      location: location.trim(),
      strictness: 60,
      attendeeLabel: kind === 'Residents community' ? 'residents' : kind === 'Alumni community' ? 'members' : kind === 'Accelerator cohort' ? 'founders' : 'guests',
      giveCategories: cats,
      active: true,
      dreamExamples: [
        { trying: 'meet the one person here who has already solved my problem', help: 'an intro with a clear reason to talk' },
        { trying: 'find my next customer in this room', help: 'someone who buys what I sell' },
        { trying: 'decide on my next move', help: 'an honest hour with someone a few years ahead' },
      ],
      createdAt: new Date().toISOString(),
    };
    const add = (s: typeof state) => ({ ...s, createdEvents: [...s.createdEvents.filter(e => e.id !== ev.id), ev],
      ...(s.capture ? { capture: { ...s.capture, ownedEventIds: [...s.capture.ownedEventIds, ev.id] } } : {}) });
    if (liveEnabled) {
      await commit(add);
      if(logo){
        setCreated(ev);
        try{setSaved(await saveEventBranding(ev.id,state.capture?.userId,undefined,logo));void refresh().catch(()=>undefined);}
        catch{setErr('Your event was saved. The logo was not. Try again or continue without a logo.');}
        return;
      }
    }else update(add);
    setSaved(ev);
    } catch (e) { setErr(created ? 'Your event was saved. The logo was not. Try again or continue without a logo.' : e instanceof Error ? e.message : 'The event could not be saved. Please retry.'); }
    finally { setSaving(false); }
  };

  return (
    <AppShell>
      <Page>
        <p className="eyebrow">{colivingDemo?'New community':'New event'}</p>
        <h1 className="h2 mt-3">
          Set the <em>table.</em>
        </h1>
        <p className="mt-3 max-w-[52ch] text-[15px] text-ink-muted">Everything here shows on the invite your {colivingDemo?'residents':'guests'} open. You can change it later.</p>

        {saved ? (
          <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1fr] lg:items-start">
            <div className="card card-lg p-6 sm:p-8">
              <p className="eyebrow">Saved</p>
              <h2 className="h3 mt-3">{saved.name} is ready for {colivingDemo?'residents':'guests'}.</h2>
              <p className="mt-3 text-[15px] text-ink-muted">Send this link however you already talk to your people: email, text, a group chat. {liveEnabled ? 'Their approved profiles will appear in your People tab.' : 'Matching opens once 20 people finish.'}</p>
              <div className="mt-6">
                <CopyLink url={joinUrl(saved.token)} />
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link to={`/org/events/${saved.id}`} className="btn btn-outline" data-testid="button-open-event">Open {colivingDemo?'community':'event'}</Link>
                <Link to={`/i/${saved.token}`} className="btn btn-ghost" data-testid="button-preview-invite">Preview as a {colivingDemo?'resident':'guest'}</Link>
              </div>
            </div>
            <InviteCard event={saved} compact />
          </div>
        ) : (
          <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
            <form
              className="card card-lg flex flex-col gap-5 p-6 sm:p-8"
              onSubmit={(e) => {
                e.preventDefault();
                if (valid) save();
              }}
            >
              <EventDetailsFields value={details} set={setDetails} locked={saving||!!created} />
              <fieldset disabled={saving||!!created}>
              <div data-tour={demoMode ? 'guide-community-type' : undefined}>
                <span className="label">Type</span>
                <div className="flex flex-wrap gap-2">
                  {(['Dinner', 'Accelerator cohort', 'Alumni community', 'Residents community'] as EventKind[]).map((k) => (
                    <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
                      {k}
                    </Chip>
                  ))}
                </div>
              </div>
              </fieldset>
              <div className="grid gap-5 sm:grid-cols-2">
                <EventLogoField visible={!!logo} onChange={setLogo} onError={setErr} disabled={saving} />
                <fieldset disabled={saving||!!created}>
                  <span className="label">Accent color</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_SWATCHES.map((c) => (
                      <button key={c} type="button" aria-label={`Accent ${c}`} aria-pressed={accent === c} onClick={() => setAccent(c)} className={cn('h-11 w-11 rounded-full border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink', accent === c ? 'border-ink' : 'border-transparent hover:border-line-strong')} style={{ background: c }} />
                    ))}
                    <label className="relative h-11 w-11 cursor-pointer overflow-hidden rounded-full border border-line-strong" title="Custom color">
                      <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="absolute -inset-2 h-16 w-16 cursor-pointer opacity-0" aria-label="Custom accent color" data-testid="input-accent-custom" />
                      <span className="flex h-full w-full items-center justify-center font-mono text-[11px] text-ink-muted">+</span>
                    </label>
                  </div>
                </fieldset>
              </div>
              <fieldset disabled={saving||!!created}>
                <span className="label">Give categories to show</span>
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {GIVE_CATEGORIES.map((c) => (
                    <li key={c} className="flex min-h-[52px] items-center justify-between px-4">
                      <label htmlFor={`cat-${c}`} className="text-[14px] text-ink">{c}</label>
                      <Switch id={`cat-${c}`} checked={cats.includes(c)} onCheckedChange={(v) => setCats((x) => (v ? [...x, c] : x.filter((y) => y !== c)))} data-testid={`switch-cat-${c.toLowerCase()}`} />
                    </li>
                  ))}
                </ul>
              </fieldset>
              <div className="flex items-center justify-between gap-3 border-t border-line pt-5">
                <p className="caption">{valid ? 'Looks good.' : 'Add a name, a host, and your line to save.'}</p>
                <button type="submit" className="btn btn-ink" disabled={!valid || saving} data-testid="button-save-event">
                  {saving ? 'Saving…' : created ? logo?'Retry logo upload':'Continue without a logo' : 'Save and get link'}
                </button>
              </div>
              {err && <p className="text-[13px] text-red-800" role="alert">{err}</p>}
            </form>
            <EventDetailsPreview value={details} accent={accent} image={logoPreview} />
          </div>
        )}
      </Page>
    </AppShell>
  );
}
