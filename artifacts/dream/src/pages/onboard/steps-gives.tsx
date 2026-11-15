import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileText, Globe, Instagram, Lock, Upload, X, Youtube } from 'lucide-react';
import { OnboardFrame, PrimaryBar, StepHead } from '@/components/attendee/onboard-frame';
import { welcomeCopy } from '@/lib/attendee/copy';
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
  const input = useRef<HTMLInputElement>(null);
  const liValid = isLinkedIn(draft.linkedin);
  const liErr = touched && draft.linkedin.trim() && !liValid ? 'Use a profile link like linkedin.com/in/yourname' : null;
  const hasResume = !!draft.resume && !missing;
  const resumeId = draft.resume?.fileId;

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
      setFileErr('This browser could not keep the file. Try the LinkedIn link instead.');
      return;
    }
    if (draft.resume) await deleteFile(draft.resume.fileId);
    setMissing(false);
    set((d) => ({ ...d, resume: { fileId, name: f.name, size: f.size, type: f.type } }));
  };

  const remove = async () => {
    if (draft.resume) await deleteFile(draft.resume.fileId);
    set((d) => ({ ...d, resume: null }));
    setMissing(false);
    if (input.current) input.current.value = '';
  };

  return (
    <OnboardFrame {...frame} footer={<PrimaryBar label="Continue" onClick={() => go('links')} disabled={!(liValid || hasResume)} note={!(liValid || hasResume) ? 'Add a LinkedIn link or a resume to continue.' : undefined} />}>
      <StepHead title="Now, what can you offer?" sub={welcomeCopy(ev).givesIntro} />
      <div className="flex flex-col gap-6">
        <div>
          <label htmlFor="li" className="label">Paste your LinkedIn URL</label>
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
              aria-describedby="li-err"
              data-testid="input-linkedin"
            />
            {liValid && <CheckCircle2 size={20} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-success" aria-label="Valid LinkedIn link" />}
          </div>
          <p id="li-err" className="mt-1.5 text-[13px] text-[#9a2a20]" role={liErr ? 'alert' : undefined}>{liErr}</p>
        </div>

        <div>
          <span className="label" id="resume-label">Or upload your resume</span>
          {draft.resume && !missing ? (
            <div className="card-flat flex items-center gap-3 p-4" data-testid="text-resume-file">
              <FileText size={20} className="shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] text-ink">{draft.resume.name}</p>
                <p className="text-[12px] text-ink-muted">{fmtBytes(draft.resume.size)} · kept on this device</p>
              </div>
              <button type="button" className="icon-btn" onClick={remove} aria-label={`Remove ${draft.resume.name}`} data-testid="button-remove-resume"><X size={16} /></button>
            </div>
          ) : (
            <button
              type="button"
              aria-labelledby="resume-label"
              onClick={() => input.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files[0]); }}
              className={cn('flex min-h-[120px] w-full flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed px-4 text-center transition-colors focus-visible:outline-2 focus-visible:outline-accent', drag ? 'border-accent bg-accent-soft' : 'border-line-strong hover:bg-paper-2')}
              data-testid="button-upload-resume"
            >
              <Upload size={20} className="text-ink-muted" />
              <span className="text-[15px] text-ink">Tap to choose a file</span>
              <span className="text-[12px] text-ink-muted">PDF, DOC, or DOCX, up to 10 MB</span>
            </button>
          )}
          {missing && draft.resume && (
            <p className="mt-2 text-[13px] text-ink-2" role="alert">
              {draft.resume.name} is no longer stored in this browser. Choose it again, or use LinkedIn.{' '}
              <button className="tlink" onClick={remove}>Clear it</button>
            </p>
          )}
          <input ref={input} type="file" className="sr-only" tabIndex={-1} accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => void pick(e.target.files?.[0])} data-testid="input-resume-file" />
          {fileErr && <p className="mt-1.5 text-[13px] text-[#9a2a20]" role="alert">{fileErr}</p>}
        </div>

        <p className="flex gap-2.5 rounded-xl bg-paper-2 px-4 py-3 text-[13px] leading-[1.5] text-ink-2">
          <Lock size={15} className="mt-0.5 shrink-0 text-ink-muted" />
          <span>We use this to understand what you can offer. It&rsquo;s not shown publicly. In this preview your file stays on this device: it is not uploaded and not read, and your LinkedIn page is not fetched.</span>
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
          onClick={() => go('how')}
          disabled={anyErr}
          secondary={<button type="button" className="btn btn-ghost w-full" onClick={() => go('how')} data-testid="button-skip-links">Skip for now</button>}
        />
      }
    >
      <StepHead title="Anything else we should know about you?" sub="Optional. Helps us understand what you bring." />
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
