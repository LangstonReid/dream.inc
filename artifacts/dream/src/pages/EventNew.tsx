import { useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Upload } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { InviteCard } from '@/components/invite-card';
import { Chip, Page } from '@/components/dream';
import { Switch } from '@/components/ui/switch';
import { useStore } from '@/lib/store';
import { slugify } from '@/lib/selectors';
import { GIVE_CATEGORIES, type DreamEvent, type EventKind, type GiveCategory } from '@/data/types';
import { cn } from '@/lib/utils';
import { liveEnabled } from '@/lib/live/client';

import { ACCENT_SWATCHES } from '@/data/content';
import { demoBase, demoMode } from '@/lib/runtime-mode';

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
  const { state, update, commit } = useStore();
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [host, setHost] = useState('');
  const [line, setLine] = useState('');
  const [kind, setKind] = useState<EventKind>('Dinner');
  const [dateLabel, setDateLabel] = useState('');
  const [location, setLocation] = useState('');
  const [logo, setLogo] = useState<string | undefined>();
  const [accent, setAccent] = useState(ACCENT_SWATCHES[0]);
  const [cats, setCats] = useState<GiveCategory[]>([...GIVE_CATEGORIES]);
  const [saved, setSaved] = useState<DreamEvent | null>(null);
  const [err, setErr] = useState('');

  const logoText = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'D';
  const preview = { name, host, hostLine: line, logoText, logoImage: logo, accent, dateLabel: dateLabel || 'Date to be announced', location };

  const onLogo = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 400_000) {
      setErr('That logo is over 400 KB. Try a smaller PNG or SVG.');
      return;
    }
    setErr('');
    const r = new FileReader();
    r.onload = () => setLogo(String(r.result));
    r.readAsDataURL(file);
  };

  const valid = name.trim().length > 2 && host.trim().length > 2 && line.trim().length > 5 && cats.length > 0;

  const save = async () => {
    setSaving(true); setErr('');
    try {
    let token = slugify(name) || 'event';
    const taken = new Set([...state.createdEvents.map((e) => e.token), 'long-table', 'foundry-11', 'halyard']);
    let n = 2;
    while (taken.has(token)) token = `${slugify(name)}-${n++}`;
    const ev: DreamEvent = {
      id: `ev-${crypto.randomUUID()}`,
      token,
      name: name.trim(),
      kind,
      host: host.trim(),
      hostLine: line.trim(),
      logoText,
      logoImage: logo,
      accent,
      dateLabel: dateLabel.trim() || 'Date to be announced',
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
    if (liveEnabled) await commit(add); else update(add);
    setSaved(ev);
    } catch (e) { setErr(e instanceof Error ? e.message : 'The event could not be saved. Please retry.'); }
    finally { setSaving(false); }
  };

  return (
    <AppShell>
      <Page>
        <p className="eyebrow">New event</p>
        <h1 className="h2 mt-3">
          Set the <em>table.</em>
        </h1>
        <p className="mt-3 max-w-[52ch] text-[15px] text-ink-muted">Everything here shows on the invite your guests open. You can change it later.</p>

        {saved ? (
          <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1fr] lg:items-start">
            <div className="card card-lg p-6 sm:p-8">
              <p className="eyebrow">Saved</p>
              <h2 className="h3 mt-3">{saved.name} is ready for guests.</h2>
              <p className="mt-3 text-[15px] text-ink-muted">Send this link however you already talk to your people: email, text, a group chat. {liveEnabled ? 'Their approved profiles will appear in your People tab.' : 'Matching opens once 20 people finish.'}</p>
              <div className="mt-6">
                <CopyLink url={joinUrl(saved.token)} />
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link to={`/org/events/${saved.id}`} className="btn btn-outline" data-testid="button-open-event">Open event</Link>
                <Link to={`/i/${saved.token}`} className="btn btn-ghost" data-testid="button-preview-invite">Preview as a guest</Link>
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
              <div>
                <label htmlFor="ev-name" className="label">Event name</label>
                <input id="ev-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="The Long Table" data-testid="input-event-name" />
              </div>
              <div>
                <span className="label">Type</span>
                <div className="flex flex-wrap gap-2">
                  {(['Dinner', 'Accelerator cohort', 'Alumni community', 'Residents community'] as EventKind[]).map((k) => (
                    <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
                      {k}
                    </Chip>
                  ))}
                </div>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="ev-host" className="label">Host name</label>
                  <input id="ev-host" className="field" value={host} onChange={(e) => setHost(e.target.value)} placeholder="Celia Marchetti" data-testid="input-host-name" />
                </div>
                <div>
                  <label htmlFor="ev-date" className="label">Date</label>
                  <input id="ev-date" className="field" value={dateLabel} onChange={(e) => setDateLabel(e.target.value)} placeholder="Saturday, July 18" data-testid="input-event-date" />
                </div>
              </div>
              <div>
                <label htmlFor="ev-loc" className="label">Where</label>
                <input id="ev-loc" className="field" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Edgartown, Martha's Vineyard" data-testid="input-event-location" />
              </div>
              <div>
                <label htmlFor="ev-line" className="label">One line from you to guests</label>
                <textarea id="ev-line" rows={2} maxLength={160} className="field" value={line} onChange={(e) => setLine(e.target.value)} placeholder="I invited every one of you because someone else here needs exactly what you know." data-testid="input-host-line" />
                <p className="caption mt-1.5">Write it in first person. {160 - line.length} characters left.</p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <span className="label">Logo</span>
                  <label className="btn btn-outline w-full cursor-pointer" data-testid="button-upload-logo">
                    <Upload size={16} />
                    {logo ? 'Replace logo' : 'Upload logo'}
                    <input type="file" accept="image/*" className="sr-only" onChange={onLogo} disabled={liveEnabled} />
                  </label>
                  {liveEnabled && <p className="caption mt-2">Logo upload is coming soon. Your event shows its initials for now.</p>}
                  {logo && (
                    <button type="button" className="tlink mt-2 text-[13px]" onClick={() => setLogo(undefined)}>Remove</button>
                  )}
                </div>
                <div>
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
                </div>
              </div>
              <div>
                <span className="label">Give categories to show</span>
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {GIVE_CATEGORIES.map((c) => (
                    <li key={c} className="flex min-h-[52px] items-center justify-between px-4">
                      <label htmlFor={`cat-${c}`} className="text-[14px] text-ink">{c}</label>
                      <Switch id={`cat-${c}`} checked={cats.includes(c)} onCheckedChange={(v) => setCats((x) => (v ? [...x, c] : x.filter((y) => y !== c)))} data-testid={`switch-cat-${c.toLowerCase()}`} />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-line pt-5">
                <p className="caption">{valid ? 'Looks good.' : 'Add a name, a host, and your line to save.'}</p>
                <button type="submit" className="btn btn-ink" disabled={!valid || saving} data-testid="button-save-event">{saving ? 'Saving…' : 'Save and get link'}</button>
              </div>
              {err && <p className="text-[13px] text-red-800" role="alert">{err}</p>}
            </form>
            <div className="lg:sticky lg:top-8">
              <p className="eyebrow mb-3">Live preview</p>
              <div className="rounded-[24px] bg-paper-2 p-4 sm:p-6">
                <InviteCard event={preview} compact action={<span className="btn btn-accent pointer-events-none">Take my seat</span>} />
              </div>
            </div>
          </div>
        )}
      </Page>
    </AppShell>
  );
}
