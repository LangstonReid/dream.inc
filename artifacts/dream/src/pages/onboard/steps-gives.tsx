import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, Globe, Instagram, Lock, Upload, X, Youtube } from 'lucide-react';
import { OnboardFrame, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { Dots } from '@/components/dream';
import { welcomeCopy } from '@/lib/attendee/copy';
import { MIN_SOURCE_CHARS } from '@/lib/attendee/contributions';
import { extractResumeText } from '@/lib/attendee/extract';
import { deleteFile, getFile, putFile } from '@/lib/attendee/files';
import { uid } from '@/lib/attendee/text';
import { fileError, fmtBytes, isLinkedIn, linkError, normalizeUrl, type LinkKind } from '@/lib/attendee/validate';
import { cn } from '@/lib/utils';
import type { StepProps } from './types';

export function BackgroundStep({ draft, set, go, frame, ev }: StepProps) {
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [drag, setDrag] = useState(false);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const liValid = isLinkedIn(draft.linkedin);
  const liErr = touched && draft.linkedin.trim() && !liValid ? 'Use a profile link like linkedin.com/in/yourname' : null;
  const resumeId = draft.resume?.fileId;
  const text = draft.sourceText ?? '';
  const ex = draft.extraction && draft.extraction.fileId === resumeId ? draft.extraction : null;
  const enough = text.trim().length >= MIN_SOURCE_CHARS;
  const blocked = !enough || !!(draft.linkedin.trim() && !liValid) || busy;

  useEffect(() => {
    let alive = true;
    if (resumeId) getFile(resumeId).then((b) => alive && setMissing(!b));
    else setMissing(false);
    return () => {
      alive = false;
    };
  }, [resumeId]);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    const err = fileError(f);
    setFileErr(err);
    if (err) return;
    const fileId = uid('file');
    const ok = await putFile(fileId, f);
    if (!ok) {
      setFileErr('This browser could not keep the file. Paste your resume or LinkedIn text below instead.');
      return;
    }
    if (draft.resume) await deleteFile(draft.resume.fileId);
    setMissing(false);
    set((d) => ({ ...d, resume: { fileId, name: f.name, size: f.size, type: f.type }, extraction: null }));
    setBusy(true);
    const out = await extractResumeText(f, f.name);
    setBusy(false);
    if (out.ok) {
      set((d) => {
        const prev = (d.sourceText ?? '').trim();
        return {
          ...d,
          sourceText: prev ? `${prev}\n\n${out.text}` : out.text,
          extraction: { fileId, status: 'ok', message: `Read ${out.text.length.toLocaleString()} characters from ${f.name}${prev ? ', added below your pasted text' : ''}. Check and edit them below.`, chars: out.text.length },
        };
      });
    } else {
      set((d) => ({ ...d, extraction: { fileId, status: out.reason, message: out.message, chars: 0 } }));
    }
    if (input.current) input.current.value = '';
  };

  const remove = async () => {
    if (draft.resume) await deleteFile(draft.resume.fileId);
    set((d) => ({ ...d, resume: null, extraction: null }));
    setMissing(false);
    if (input.current) input.current.value = '';
  };

  return (
    <OnboardFrame
      {...frame}
      footer={
        <PrimaryBar
          label={busy ? 'Reading your file' : 'Continue'}
          onClick={() => go('links')}
          disabled={blocked}
          note={!enough ? `Paste or extract your resume or LinkedIn text to continue. ${Math.max(0, MIN_SOURCE_CHARS - text.trim().length)} more characters.` : undefined}
        />
      }
    >
      <StepHead title="Now, what can you offer?" sub={welcomeCopy(ev).givesIntro} />
      <div className="flex flex-col gap-6">
        <div>
          <label htmlFor="li" className="label">Your LinkedIn URL <span className="font-normal text-ink-muted">optional</span></label>
          <div className="relative">
            <input
              id="li"
              inputMode="url"
              autoComplete="url"
              className="field pr-11"
              placeholder="linkedin.com/in/yourname"
              value={draft.linkedin}
              onChange={(e) => set((d) => ({ ...d, linkedin: e.target.value }))}
              onBlur={() => {
                setTouched(true);
                if (draft.linkedin.trim()) set((d) => ({ ...d, linkedin: normalizeUrl(d.linkedin) }));
              }}
              aria-invalid={!!liErr}
              aria-describedby="li-err li-note"
              data-testid="input-linkedin"
            />
            {liValid && <CheckCircle2 size={20} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-success" aria-label="Valid LinkedIn link" />}
          </div>
          <p id="li-note" className="mt-1.5 text-[12px] text-ink-muted">We save the link but cannot open it from here. To use your LinkedIn, copy the text of your profile (About, Experience, Skills) and paste it below.</p>
          {liErr && <p id="li-err" className="mt-1 text-[13px] text-[#9a2a20]" role="alert">{liErr}</p>}
        </div>

        <div>
          <span className="label" id="resume-label">Upload your resume <span className="font-normal text-ink-muted">optional, read on this device</span></span>
          {draft.resume && !missing ? (
            <div className="card-flat flex items-center gap-3 p-4" data-testid="text-resume-file">
              <FileText size={20} className="shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] text-ink">{draft.resume.name}</p>
                <p className="text-[12px] text-ink-muted">{fmtBytes(draft.resume.size)} · kept on this device</p>
              </div>
              <button type="button" className="icon-btn" onClick={remove} disabled={busy} aria-label={`Remove ${draft.resume.name}`} data-testid="button-remove-resume"><X size={16} /></button>
            </div>
          ) : (
            <button
              type="button"
              aria-labelledby="resume-label"
              disabled={busy}
              onClick={() => input.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files[0]); }}
              className={cn('flex min-h-[120px] w-full flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed px-4 text-center transition-colors focus-visible:outline-2 focus-visible:outline-accent', drag ? 'border-accent bg-accent-soft' : 'border-line-strong hover:bg-paper-2')}
              data-testid="button-upload-resume"
            >
              <Upload size={20} className="text-ink-muted" />
              <span className="text-[15px] text-ink">Tap to choose a file</span>
              <span className="text-[12px] text-ink-muted">PDF or DOCX, up to 10 MB. Older .doc files need pasting.</span>
            </button>
          )}
          {busy && (
            <div className="mt-3 flex items-center gap-3 rounded-xl bg-paper-2 px-4 py-3 text-[13px] text-ink-2" role="status" data-testid="status-extracting">
              <Dots label="Reading text from your file" className="text-accent" /> Reading the text in your file on this device
            </div>
          )}
          {!busy && ex && (
            <p className={cn('mt-2 flex gap-2 text-[13px]', ex.status === 'ok' ? 'text-success' : 'text-[#9a2a20]')} role={ex.status === 'ok' ? 'status' : 'alert'} data-testid="text-extraction-status">
              {ex.status === 'ok' ? <CheckCircle2 size={15} className="mt-0.5 shrink-0" /> : <AlertCircle size={15} className="mt-0.5 shrink-0" />}
              <span>{ex.message}</span>
            </p>
          )}
          {missing && draft.resume && (
            <p className="mt-2 text-[13px] text-ink-2" role="alert">
              {draft.resume.name} is no longer stored in this browser. Any text read from it is still below. Choose it again, or paste your text.{' '}
              <button className="tlink" onClick={remove}>Clear the file</button>
            </p>
          )}
          <input ref={input} type="file" className="sr-only" tabIndex={-1} accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => void pick(e.target.files?.[0])} data-testid="input-resume-file" />
          {fileErr && <p className="mt-1.5 text-[13px] text-[#9a2a20]" role="alert">{fileErr}</p>}
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="src-text" className="label">Your resume or LinkedIn profile text</label>
            {text.trim() && <button type="button" className="tlink text-[13px]" onClick={() => set((d) => ({ ...d, sourceText: '' }))} data-testid="button-clear-source">Clear text</button>}
          </div>
          <textarea
            id="src-text"
            rows={9}
            className="field min-h-[200px] font-mono text-[13px]"
            placeholder={'Paste your experience here, for example:\nProduct Designer at Halden Health, 2019 to 2023\nLed redesign of the patient intake flow used by 40 clinics\nSkills: user research, Figma, design systems'}
            value={text}
            onChange={(e) => set((d) => ({ ...d, sourceText: e.target.value }))}
            data-testid="input-source-text"
          />
          <p className="mt-1.5 flex justify-between gap-3 text-[12px] text-ink-muted">
            <span>This is what we read. Edit anything that is wrong or private.</span>
            <span className="font-mono tabular-nums">{text.trim().length.toLocaleString()} chars</span>
          </p>
        </div>

        <p className="flex gap-2.5 rounded-xl bg-paper-2 px-4 py-3 text-[13px] leading-[1.5] text-ink-2">
          <Lock size={15} className="mt-0.5 shrink-0 text-ink-muted" />
          <span>We use this text to suggest what you can offer. It is never shown publicly. In this preview, your file is read in this browser only: nothing is uploaded, no AI service is used, and your LinkedIn page is not fetched.</span>
        </p>
      </div>
    </OnboardFrame>
  );
}

const LINKS: { key: LinkKind; label: string; placeholder: string; Icon: typeof Globe }[] = [
  { key: 'instagram', label: 'Instagram', placeholder: 'instagram.com/yourhandle', Icon: Instagram },
  { key: 'website', label: 'Personal website', placeholder: 'yoursite.com', Icon: Globe },
  { key: 'youtube', label: 'YouTube', placeholder: 'youtube.com/@yourchannel', Icon: Youtube },
];

export function LinksStep({ draft, set, go, frame }: StepProps) {
  const errs = Object.fromEntries(LINKS.map((l) => [l.key, linkError(l.key, draft.links[l.key])])) as Record<LinkKind, string | null>;
  const anyErr = Object.values(errs).some(Boolean);
  return (
    <OnboardFrame
      {...frame}
      footer={
        <PrimaryBar
          label="Continue"
          onClick={() => go('contributions')}
          disabled={anyErr}
          secondary={<button type="button" className="btn btn-ghost w-full" onClick={() => go('contributions')} data-testid="button-skip-links">Skip for now</button>}
        />
      }
    >
      <StepHead title="Anything else we should know about you?" sub="Optional. Saved to your profile for matches you choose to show them to. We do not open or read these links." />
      <div className="flex flex-col gap-5">
        {LINKS.map(({ key, label, placeholder, Icon }) => (
          <div key={key}>
            <label htmlFor={`link-${key}`} className="label">{label}</label>
            <div className="relative">
              <Icon size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                id={`link-${key}`}
                inputMode="url"
                className="field pl-11"
                placeholder={placeholder}
                value={draft.links[key]}
                onChange={(e) => set((d) => ({ ...d, links: { ...d.links, [key]: e.target.value } }))}
                onBlur={() => draft.links[key].trim() && set((d) => ({ ...d, links: { ...d.links, [key]: normalizeUrl(d.links[key]) } }))}
                aria-invalid={!!errs[key]}
                data-testid={`input-link-${key}`}
              />
            </div>
            {errs[key] && <p className="mt-1.5 text-[13px] text-[#9a2a20]" role="alert">{errs[key]}</p>}
          </div>
        ))}
      </div>
    </OnboardFrame>
  );
}
