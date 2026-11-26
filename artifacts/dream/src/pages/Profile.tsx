import { useEffect, useRef, useState } from 'react';
import { InlineDemoInfo } from '@/components/demo/inline-info';
import { colivingDemo } from '@/lib/runtime-mode';
import { Eye, EyeOff, Plus, FileText, Globe, Instagram, Linkedin, Lock, Star, Upload, X, Youtube } from 'lucide-react';
import { EventMark, Page } from '@/components/dream';
import { ProfileProgress } from '@/components/attendee/profile-progress';
import { ItemCard } from '@/components/attendee/item-card';
import { NoProfile, PortalShell, usePortal } from '@/components/attendee/portal-shell';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { patchMembership } from '@/lib/attendee/account';
import { deleteFile, getFile, putFile } from '@/lib/attendee/files';
import { topicOf, uid } from '@/lib/attendee/text';
import { fileError, fmtBytes, isLinkedIn, linkError, normalizeUrl } from '@/lib/attendee/validate';
import type { AttendeeProfile, Item, LinkKey } from '@/lib/attendee/types';
import { cn } from '@/lib/utils';
import { liveEnabled } from '@/lib/live/client';

function useProfileEditor() {
  const { update } = useStore();
  const { account, membership } = usePortal();
  const { toast } = useToast();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const edit = (fn: (p: AttendeeProfile) => AttendeeProfile, rematch = true) => {
    if (!account || !membership) return;
    update((s) => patchMembership(s, account.id, membership.eventId, (m) => ({ ...m, profile: { ...fn(m.profile), updatedAt: rematch ? new Date().toISOString() : m.profile.updatedAt } })));
    if (rematch && !liveEnabled) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => toast({ title: 'Matches refreshed', description: 'Preview: recalculated on this device. Nothing was sent.' }), 900);
    }
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return edit;
}

function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn('flex min-h-[44px] items-center gap-2 rounded-full px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50', on ? 'bg-accent-soft text-ink' : 'text-ink-muted hover:bg-paper-3')}
      data-testid={`toggle-${label.toLowerCase().replace(/\s+/g, '-')}`}
    >
      {on ? <Eye size={15} /> : <EyeOff size={15} />}
      {on ? 'Visible to matches' : 'Hidden'}
    </button>
  );
}

function NorthStar({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setV(value), [value]);
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const fit = () => {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [v]);
  return (
    <section className="rounded-[20px] bg-accent p-5 text-accent-foreground sm:p-6" data-tour={colivingDemo?'guide-main-goal':undefined}>
      <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] opacity-85"><Star size={13} /> North Star</p>
      <p id="p-ns-sub" className="mt-1.5 max-w-[56ch] text-[14px] leading-[1.5] opacity-90">What's your overarching goal for this stage of life? Let it guide your dreams.</p>
      <label htmlFor="p-ns" className="sr-only">North Star</label>
      <textarea ref={input} id="p-ns" aria-describedby="p-ns-sub" rows={2} className="mt-2 w-full resize-none overflow-hidden rounded-xl border border-white/25 bg-white/10 px-3 py-2 font-display text-[22px] leading-[1.3] focus:outline-none focus:ring-2 focus:ring-white/70" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v.trim() && v.trim() !== value && onSave(v.trim())} data-testid="input-profile-north-star" />
      {!v.trim() && <p className="text-[12px]">Your North Star cannot be empty.</p>}
    </section>
  );
}

function ItemsSection({ title, items, onChange, placeholder, kind, removable }: { title: string; items: Item[]; onChange: (items: Item[]) => void; placeholder: string; kind: string; removable?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((it, i) => (
        <ItemCard
          key={it.id}
          label={kind}
          index={i}
          text={it.text}
          placeholder={placeholder}
          onSave={(t) => onChange(items.map((x) => (x.id === it.id ? { ...x, text: t.trim() ? t : x.text, category: topicOf(t), source: x.source === 'user_added' ? 'user_added' : 'user_edited' } : x)))}
          onRemove={removable ? () => onChange(items.filter((x) => x.id !== it.id)) : undefined}
          testId={`card-${kind}-${i}`}
        />
      ))}
      <span className="sr-only">{title}</span>
    </div>
  );
}

const LINK_META: { key: Exclude<LinkKey, 'linkedin'>; label: string; Icon: typeof Globe; placeholder: string }[] = [
  { key: 'instagram', label: 'Instagram', Icon: Instagram, placeholder: 'instagram.com/yourhandle' },
  { key: 'website', label: 'Website', Icon: Globe, placeholder: 'yoursite.com' },
  { key: 'youtube', label: 'YouTube', Icon: Youtube, placeholder: 'youtube.com/@yourchannel' },
];

function LinkRow({ label, Icon, value, placeholder, validate, visible, onSave, onVisible }: { label: string; Icon: typeof Globe; value: string; placeholder: string; validate: (v: string) => string | null; visible: boolean; onSave: (v: string) => void; onVisible: (v: boolean) => void }) {
  const [v, setV] = useState(value);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setV(value), [value]);
  const id = `link-${label.toLowerCase()}`;
  return (
    <li className="py-4">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="flex items-center gap-2 text-[14px] font-medium text-ink"><Icon size={16} className="text-ink-muted" /> {label}</label>
        <Toggle on={visible && !!value} disabled={!value} onChange={onVisible} label={`${label} visibility`} />
      </div>
      <div className="mt-2 flex gap-2">
        <input
          id={id}
          className="field"
          inputMode="url"
          value={v}
          placeholder={placeholder}
          onChange={(e) => setV(e.target.value)}
          onBlur={() => {
            const e = validate(v);
            setErr(e);
            if (!e && v.trim() !== value) onSave(v.trim() ? normalizeUrl(v) : '');
          }}
          aria-invalid={!!err}
          data-testid={`input-profile-${label.toLowerCase()}`}
        />
        {value && <button type="button" className="icon-btn" aria-label={`Remove ${label}`} onClick={() => { setV(''); setErr(null); onSave(''); }}><X size={16} /></button>}
      </div>
      {err && <p className="mt-1.5 text-[13px] text-[#9a2a20]" role="alert">{err}</p>}
    </li>
  );
}

function Resume({ profile, onChange }: { profile: AttendeeProfile; onChange: (r: AttendeeProfile['resume']) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const r = profile.resume;
  useEffect(() => {
    let alive = true;
    if (r) getFile(r.fileId).then((b) => alive && setMissing(!b));
    return () => { alive = false; };
  }, [r]);
  const open = async () => {
    if (!r) return;
    const b = await getFile(r.fileId);
    if (!b) return setMissing(true);
    const url = URL.createObjectURL(b);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60e3);
  };
  const pick = async (f?: File) => {
    if (!f) return;
    const e = fileError(f);
    setErr(e);
    if (e) return;
    const fileId = uid('file');
    if (!(await putFile(fileId, f))) return setErr('This browser could not keep the file.');
    if (r) await deleteFile(r.fileId);
    setMissing(false);
    onChange({ fileId, name: f.name, size: f.size, type: f.type });
  };
  return (
    <li className="py-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[14px] font-medium text-ink"><FileText size={16} className="text-ink-muted" /> Resume</span>
        <span className="flex items-center gap-1.5 px-3 text-[13px] text-ink-muted"><Lock size={14} /> Never visible to matches</span>
      </div>
      {r ? (
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-paper-2 px-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] text-ink">{r.name}</p>
            <p className="text-[12px] text-ink-muted">{missing ? 'No longer stored in this browser' : `${fmtBytes(r.size)} · on this device only`}</p>
          </div>
          {!missing && <button className="btn btn-ghost btn-sm" onClick={open}>Open</button>}
          <button className="icon-btn" aria-label="Remove resume" onClick={async () => { await deleteFile(r.fileId); onChange(null); }} data-testid="button-profile-remove-resume"><X size={16} /></button>
        </div>
      ) : (
        <button className="btn btn-outline mt-2" onClick={() => input.current?.click()} data-testid="button-profile-upload"><Upload size={15} /> Choose a file</button>
      )}
      <input ref={input} type="file" className="sr-only" tabIndex={-1} accept=".pdf,.doc,.docx" onChange={(e) => void pick(e.target.files?.[0])} />
      {err && <p className="mt-1.5 text-[13px] text-[#9a2a20]" role="alert">{err}</p>}
    </li>
  );
}

export default function Profile() {
  const { account, membership, event } = usePortal();
  const edit = useProfileEditor();
  if (!account || !membership || !event) return <NoProfile />;
  const p = membership.profile;
  const dreamsLabel = event.labelDreams || 'Dreams';
  const givesLabel = event.labelGives || 'Gives';
  const filled = p.gives.filter((g) => g.text.trim()).length;
  const addGive = () => edit((x) => ({ ...x, gives: [...x.gives, { id: uid('g'), text: '', category: 'general', source: 'user_added' }] }), false);

  return (
    <PortalShell event={event}>
      <Page className="mx-auto max-w-[720px]">
        <p className="eyebrow">My profile</p>
        <h1 className="h2 mt-2">{account.firstName} {account.lastName}</h1>
        <p className="mt-2 flex items-center gap-2 text-[14px] text-ink-muted"><Lock size={14} /> Private. Matches only see the links you mark visible.</p>

        <ProfileProgress account={account} />

        <div className="mt-10 flex items-center gap-3 rounded-2xl border border-line bg-paper-2 p-3" data-testid="panel-editing-context">
          <EventMark event={event} size={32} />
          <div className="min-w-0 flex-1">
            <p className="text-[12px] text-ink-muted">Editing your profile for</p>
            <p className="truncate text-[15px] font-medium text-ink" data-testid="text-editing-event">{event.name}</p>
          </div>
          {account.memberships.length > 1 && <p className="hidden max-w-[22ch] text-right text-[12px] text-ink-muted sm:block">Switch community under Your communities in the menu.</p>}
        </div>

        <div className="mt-4"><NorthStar value={p.northStar} onSave={(v) => edit((x) => ({ ...x, northStar: v }))} /></div>

        <section className="mt-10" aria-labelledby="h-dreams" data-guide-protect={colivingDemo?'true':undefined}>
          <h2 id="h-dreams" className="h3" data-tour={colivingDemo?'guide-profile-dreams':undefined}>My {dreamsLabel.toLowerCase()} <InlineDemoInfo topic="Dreams"/></h2>
          <p className="mt-1 text-[14px] text-ink-muted">{colivingDemo?'Try editing a Dream here. Your practice stays in this browser; the sample introductions stay the same.':liveEnabled ? 'Your approved edits are saved to your account. Pick your 3 Dreams and pick your 3 Gives.' : 'Edits re-rank your matches right away.'}</p>
          <div className="mt-4"><ItemsSection title={dreamsLabel} kind="dream" items={p.dreams} placeholder={`One specific thing someone could help with for your ${dreamsLabel.toLowerCase()}`} onChange={(dreams) => edit((x) => ({ ...x, dreams }))} /></div>
        </section>

        <section className="mt-10" aria-labelledby="h-gives" data-guide-protect={colivingDemo?'true':undefined}>
          <h2 id="h-gives" className="h3" data-tour={colivingDemo?'guide-profile-gives':undefined}>My {givesLabel.toLowerCase()} <InlineDemoInfo topic="Gives"/></h2>
          {filled === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line-strong p-4" data-testid="panel-gives-empty">
              <p className="text-[15px] font-medium text-ink">Add what you can offer others.</p>
              <p className="mt-1 text-[13px] text-ink-muted">Pick your 3 Gives</p>
            </div>
          ) : (
            <p className="mt-1 text-[14px] text-ink-muted">What you bring to people here.</p>
          )}
          <div className="mt-4">
            <ItemsSection
              title={givesLabel}
              kind="give"
              items={p.gives}
              placeholder={colivingDemo?'For example, show a new arrival around my neighbourhood':'e.g. Can walk early founders through their first enterprise sale'}
              removable={p.gives.length > 3}
              onChange={(gives) => edit((x) => ({ ...x, gives, givesStatus: gives.some((g) => g.text.trim()) ? 'ready' : 'pending' }))}
            />
            <button type="button" className="btn btn-outline mt-3" onClick={addGive} disabled={p.gives.length >= 3} data-testid="button-add-give"><Plus size={15} /> Add an offer</button>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="h-bg">
          <h2 id="h-bg" className="h3">Background</h2>
          <p className="mt-1 text-[14px] text-ink-muted">{liveEnabled ? 'Your profile links are saved with your account. Original résumé files and pasted background text stay in this browser and are not uploaded.' : 'Stored on this device. Nothing here is uploaded or fetched, and your resume text is never shown to matches.'}</p>
          <ul className="card-flat mt-4 divide-y divide-line px-4 sm:px-5">
            <LinkRow
              label="LinkedIn"
              Icon={Linkedin}
              value={p.linkedin}
              placeholder="linkedin.com/in/yourname"
              validate={(v) => (!v.trim() || isLinkedIn(v) ? null : 'Use a profile link like linkedin.com/in/yourname')}
              visible={p.visibility.linkedin}
              onSave={(v) => edit((x) => ({ ...x, linkedin: v, visibility: { ...x.visibility, linkedin: v ? x.visibility.linkedin : false } }), false)}
              onVisible={(v) => edit((x) => ({ ...x, visibility: { ...x.visibility, linkedin: v } }), false)}
            />
            {!liveEnabled && <Resume profile={p} onChange={(resume) => edit((x) => ({ ...x, resume }), false)} />}
            {LINK_META.map((l) => (
              <LinkRow
                key={l.key}
                label={l.label}
                Icon={l.Icon}
                value={p.links[l.key]}
                placeholder={l.placeholder}
                validate={(v) => linkError(l.key, v)}
                visible={p.visibility[l.key]}
                onSave={(v) => edit((x) => ({ ...x, links: { ...x.links, [l.key]: v }, visibility: { ...x.visibility, [l.key]: v ? x.visibility[l.key] : false } }), false)}
                onVisible={(v) => edit((x) => ({ ...x, visibility: { ...x.visibility, [l.key]: v } }), false)}
              />
            ))}
          </ul>
        </section>
      </Page>
    </PortalShell>
  );
}
