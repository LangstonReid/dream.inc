import { displayScore } from '@/lib/display-score';
import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowDownToLine,
  Check,
  ChevronDown,
  Clock3,
  ImagePlus,
  LockKeyhole,
  Mail,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { DreamEvent, Match, Person } from '@/data/types';
import { useToast } from '@/hooks/use-toast';
import {
  BRAND_DEMO_ORGANIZATION_ID,
  cleanBrandSlug,
  contrastRatio,
  mixHex,
  resolveBranding,
  type BrandFeatureKey,
  type BrandingProfile,
  type BrandingScope,
  type BrandingVersion,
  type EventBrandOverrides,
  type OrganizationBrandDefaults,
} from '@/lib/branding';
import { getBaseEvent, getEvents, getMatches, getPerson } from '@/lib/selectors';
import { useStore } from '@/lib/store';
import { liveEnabled } from '@/lib/live/client';
import { savedEventLogo } from '@/lib/live/event-branding';
import { colivingDemo } from '@/lib/runtime-mode';

type FieldKey = keyof BrandingProfile;
type PlainTextFieldKey =
  | 'eventDisplayName'
  | 'organizerDisplayName'
  | 'welcomeHeadline'
  | 'givesIntroCopy'
  | 'labelDreams'
  | 'labelGives'
  | 'emailSenderName'
  | 'emailReplyTo'
  | 'emailFooter';
const ORG_KEYS: (keyof OrganizationBrandDefaults)[] = [
  'primaryLogo',
  'squareMark',
  'primaryColor',
  'accentColor',
  'theme',
  'welcomeHeadline',
  'valueBullets',
  'givesIntroCopy',
  'labelDreams',
  'labelGives',
  'emailSenderName',
  'emailReplyTo',
  'emailFooter',
];
const BULLET_LIMIT = 72;
const HEX_PATTERN = /^#[\da-f]{6}$/i;
const MAX_FILE_BYTES = 2 * 1024 * 1024;

const COMING_SOON: { key: BrandFeatureKey; title: string; description: string; pro?: boolean }[] = [
  { key: 'custom-domain', title: 'Custom domain', description: 'Run the attendee experience on your own domain, like connect.yourorg.com.' },
  { key: 'custom-fonts', title: 'Custom fonts', description: 'Upload or pick a brand font for headings and body text.' },
  { key: 'custom-email-domain', title: 'Custom email domain', description: 'Send attendee emails from your own address, like hello@yourorg.com.' },
  { key: 'welcome-video', title: 'Welcome video', description: 'Add a short video from your team to the welcome screen.' },
  { key: 'custom-onboarding-questions', title: 'Custom onboarding questions', description: 'Ask up to three questions that help your community find its people.' },
  { key: 'match-explanation-tone', title: 'Match explanation tone', description: 'Choose a voice that sounds like your community.' },
  { key: 'branded-assets', title: 'Branded PDF and share assets', description: 'Download event recaps and social assets in your brand.' },
  { key: 'multi-language', title: 'Multi-language', description: 'Offer attendee onboarding in additional languages.' },
  { key: 'remove-powered-by', title: 'Remove “Powered by”', description: 'Hide the small platform credit on attendee screens.', pro: true },
];

function safePlainText(value: string, limit: number) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, limit);
}

function cleanSvg(source: string): string | null {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  const svg = doc.documentElement;
  if (svg.tagName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return null;
  doc.querySelectorAll('script, foreignObject, iframe, object, embed, audio, video, metadata, style').forEach((node) => node.remove());
  doc.querySelectorAll('*').forEach((node) => {
    [...node.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      if (
        name.startsWith('on')
        || (name === 'style' && /url\s*\(|expression|@import/i.test(value))
        || ((name === 'href' || name.endsWith(':href')) && !value.startsWith('#') && !value.startsWith('data:image/'))
      ) {
        node.removeAttribute(attribute.name);
      }
    });
  });
  return new XMLSerializer().serializeToString(svg);
}

function rasterizeImage(data: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('Image canvas unavailable'));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('Image could not be decoded'));
    image.src = data;
  });
}

function useQr(url: string) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, { width: 280, margin: 1, color: { dark: '#28251F', light: '#FFFFFF' } })
      .then((result) => { if (active) setQr(result); })
      .catch(() => { if (active) setQr(''); });
    return () => { active = false; };
  }, [url]);
  return qr;
}

function getShareUrl(slug: string) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${window.location.origin}${base}/i/${slug}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function BrandingSettings({ event }: { event: DreamEvent }) {
  const { state, update, commit } = useStore();
  const { toast } = useToast();
  const baseEvent = getBaseEvent(state, event.id) ?? event;
  const [scope, setScope] = useState<BrandingScope>('event');
  const eventEnabled = state.eventBrandingEnabled[event.id] ?? false;
  const orgDefaults = state.organizationBrandDefaults;
  const eventOverrides = state.eventBrandOverrides[event.id] ?? {};
  const [draft, setDraft] = useState<BrandingProfile>(() => resolveBranding(baseEvent, orgDefaults, eventEnabled ? eventOverrides : {}));
  const [customize, setCustomize] = useState(eventEnabled);
  const [savedDraft, setSavedDraft] = useState<BrandingProfile>(() => resolveBranding(baseEvent, orgDefaults, eventEnabled ? eventOverrides : {}));
  const [savedCustomize, setSavedCustomize] = useState(eventEnabled);
  const [overrideKeys, setOverrideKeys] = useState<Set<FieldKey>>(() => new Set(Object.keys(eventOverrides) as FieldKey[]));
  const [previewTab, setPreviewTab] = useState<'welcome' | 'matches'>('welcome');
  const [hexInputs, setHexInputs] = useState({ primary: draft.primaryColor, accent: draft.accentColor });
  const logoInput = useRef<HTMLInputElement>(null);
  const markInput = useRef<HTMLInputElement>(null);

  const effectiveKeys = useMemo(() => {
    const keys: FieldKey[] = scope === 'organization'
      ? [...ORG_KEYS]
      : ['primaryLogo', 'squareMark', 'primaryColor', 'accentColor', 'theme', 'eventDisplayName', 'organizerDisplayName', 'welcomeHeadline', 'valueBullets', 'givesIntroCopy', 'labelDreams', 'labelGives', 'emailSenderName', 'emailReplyTo', 'emailFooter', 'slug'];
    return keys;
  }, [scope]);
  const historyKey = scope === 'organization' ? 'organization' : event.id;
  const history = state.brandHistory[historyKey] ?? [];
  const savedOverrideKeys = Object.keys(eventOverrides).sort().join('|');
  const draftOverrideKeys = [...overrideKeys].sort().join('|');
  const dirty = scope === 'organization'
    ? ORG_KEYS.some((key) => JSON.stringify(draft[key as FieldKey]) !== JSON.stringify(savedDraft[key as FieldKey]))
    : customize !== savedCustomize || draftOverrideKeys !== savedOverrideKeys || effectiveKeys.some((key) => JSON.stringify(draft[key]) !== JSON.stringify(savedDraft[key]));
  const shareUrl = getShareUrl(liveEnabled ? event.token : draft.slug || event.token);
  const qrData = useQr(shareUrl);
  const contrast = contrastRatio(draft.primaryColor, '#FFFFFF');
  const lowContrast = contrast !== null && contrast < 4.5;
  const validSlug = liveEnabled || (!!draft.slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug) && draft.slug.length <= 48);
  const previewMatches = useMemo(() => getMatches(state)
    .filter((match) => match.eventId === event.id && match.status !== 'skipped' && match.status !== 'archived')
    .slice(0, 2)
    .map((match) => ({ match, a: getPerson(state, match.aId), b: getPerson(state, match.bId) }))
    .filter((row): row is { match: Match; a: Person; b: Person } => !!row.a && !!row.b),
  [state, event.id]);
  const slugTaken = useMemo(() => !liveEnabled&&getEvents(state).some((item) => {
    if (item.id === event.id) return false;
    const otherSlug = (state.eventBrandingEnabled[item.id] ? state.eventBrandOverrides[item.id]?.slug : undefined) ?? item.token;
    return otherSlug === draft.slug;
  }), [state, event.id, draft.slug]);
  const emailValid = !draft.emailReplyTo || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.emailReplyTo);

  useEffect(() => {
    const nextEventEnabled = state.eventBrandingEnabled[event.id] ?? false;
    const next = resolveBranding(baseEvent, state.organizationBrandDefaults, nextEventEnabled ? state.eventBrandOverrides[event.id] ?? {} : {});
    setDraft(next);
    setSavedDraft(next);
    setCustomize(nextEventEnabled);
    setSavedCustomize(nextEventEnabled);
    setOverrideKeys(new Set(Object.keys(state.eventBrandOverrides[event.id] ?? {}) as FieldKey[]));
    setHexInputs({ primary: next.primaryColor, accent: next.accentColor });
  }, [event.id]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    const onInternalNavigation = (e: MouseEvent) => {
      if (!dirty || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!(e.target instanceof Element)) return;
      const link = e.target.closest('a[href]');
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank' || link.hasAttribute('download')) return;
      const destination = new URL(link.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.href === window.location.href) return;
      if (!window.confirm('You have unsaved branding changes. Leave this page and discard them?')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onInternalNavigation, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onInternalNavigation, true);
    };
  }, [dirty]);

  const updateField = <K extends FieldKey>(key: K, value: BrandingProfile[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (scope === 'event' && customize) setOverrideKeys((current) => new Set(current).add(key));
  };

  const inherited = (key: FieldKey) => scope === 'event' && !overrideKeys.has(key);
  const overridden = (key: FieldKey) => scope === 'event' && customize && overrideKeys.has(key);
  const setColor = (key: 'primaryColor' | 'accentColor', value: string) => {
    updateField(key, value);
    setHexInputs((current) => ({ ...current, [key === 'primaryColor' ? 'primary' : 'accent']: value }));
  };
  const resetField = (key: FieldKey) => {
    if (scope !== 'event') return;
    const next = { ...eventOverrides };
    delete next[key];
    const fresh = resolveBranding(baseEvent, state.organizationBrandDefaults, next);
    setOverrideKeys((current) => {
      const updated = new Set(current);
      updated.delete(key);
      return updated;
    });
    setDraft((current) => ({ ...current, [key]: fresh[key] }));
    toast({ title: 'Field reset in this draft' });
  };
  const fieldMeta = (key: FieldKey) => (
    <span className="ml-2 inline-flex items-center gap-2">
      {inherited(key) && <span className="badge px-2 py-0.5 text-[10px]">Inherited</span>}
      {overridden(key) && (
        <button type="button" className="text-[12px] text-ink-muted underline underline-offset-2 hover:text-ink" onClick={() => resetField(key)} data-testid={`button-reset-${key}`}>
          Reset to default
        </button>
      )}
    </span>
  );

  const handleImage = (kind: 'primaryLogo' | 'squareMark', file?: File) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast({ title: 'Image is too large', description: 'Choose a PNG, SVG or JPG under 2 MB.', variant: 'destructive' });
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/svg+xml'].includes(file.type)) {
      toast({ title: 'Unsupported image', description: 'Use a PNG, SVG or JPG file.', variant: 'destructive' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      void (async () => {
      let data = String(reader.result ?? '');
      if (file.type === 'image/svg+xml') {
        const cleaned = cleanSvg(data);
        if (!cleaned) {
          toast({ title: 'Could not read this SVG', description: 'Try exporting it again as a clean SVG or PNG.', variant: 'destructive' });
          return;
        }
        data = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned)}`;
      } else {
        try {
          data = await rasterizeImage(data);
        } catch {
          toast({ title: 'Image could not be decoded', description: 'Try exporting it again as a PNG or JPG.', variant: 'destructive' });
          return;
        }
      }
      updateField(kind, data);
      toast({ title: kind === 'primaryLogo' ? 'Logo preview updated' : 'Square mark preview updated', description: 'Save changes to keep this image.' });
      })();
    };
    reader.onerror = () => toast({ title: 'Image could not be read', variant: 'destructive' });
    if (file.type === 'image/svg+xml') reader.readAsText(file);
    else reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!draft.eventDisplayName.trim() || !draft.organizerDisplayName.trim() || !draft.labelDreams.trim() || !draft.labelGives.trim()) {
      toast({ title: 'A few fields need attention', description: 'Event, organizer and vocabulary labels cannot be empty.', variant: 'destructive' });
      return;
    }
    if (!emailValid) {
      toast({ title: 'Check the reply-to address', description: 'Enter a valid email address or leave it blank.', variant: 'destructive' });
      return;
    }
    if (!HEX_PATTERN.test(hexInputs.primary) || !HEX_PATTERN.test(hexInputs.accent)) {
      toast({ title: 'Check the color values', description: 'Use six-digit hex colors before saving.', variant: 'destructive' });
      return;
    }
    if (scope === 'event' && customize && (!validSlug || slugTaken)) {
      toast({ title: 'Choose an available event link', description: 'The slug must be clean and unique.', variant: 'destructive' });
      return;
    }
    const timestamp = new Date().toISOString();
    const snapshot: OrganizationBrandDefaults | EventBrandOverrides = scope === 'organization'
      ? Object.fromEntries(ORG_KEYS.map((key) => [key, draft[key as FieldKey]])) as OrganizationBrandDefaults
      : Object.fromEntries([...overrideKeys].map((key) => [key, draft[key]])) as EventBrandOverrides;
    const version: BrandingVersion = { scope, savedAt: timestamp, snapshot };
    const saveChanges = liveEnabled ? commit : async (fn: Parameters<typeof update>[0]) => update(fn);
    try {
    await saveChanges((current) => {
      const nextHistory = [...(current.brandHistory[historyKey] ?? []), version].slice(-10);
      if (scope === 'organization') {
        return { ...current, organizationBrandDefaults: snapshot as OrganizationBrandDefaults, brandHistory: { ...current.brandHistory, [historyKey]: nextHistory } };
      }
      return {
        ...current,
        eventBrandingEnabled: { ...current.eventBrandingEnabled, [event.id]: customize },
        eventBrandOverrides: { ...current.eventBrandOverrides, [event.id]: snapshot as EventBrandOverrides },
        brandHistory: { ...current.brandHistory, [historyKey]: nextHistory },
      };
    });
    } catch (error) {
      toast({ title: 'Branding not saved', description: error instanceof Error ? error.message : 'Please retry.', variant: 'destructive' });
      return;
    }
    setSavedDraft(draft);
    setSavedCustomize(customize);
    setOverrideKeys(new Set(Object.keys(snapshot) as FieldKey[]));
    toast({ title: 'Branding saved', description: 'Your attendee preview now reflects the saved version.' });
  };

  const discard = () => {
    setDraft(savedDraft);
    setCustomize(savedCustomize);
    setOverrideKeys(new Set(Object.keys(state.eventBrandOverrides[event.id] ?? {}) as FieldKey[]));
    setHexInputs({ primary: savedDraft.primaryColor, accent: savedDraft.accentColor });
  };

  const restoreVersion = (version: BrandingVersion) => {
    if (!window.confirm('Restore this saved brand snapshot? Your current unsaved edits will be replaced.')) return;
    if (version.scope === 'organization') {
      const restored = resolveBranding(baseEvent, version.snapshot as OrganizationBrandDefaults, eventOverrides);
      update((current) => ({ ...current, organizationBrandDefaults: version.snapshot as OrganizationBrandDefaults }));
      setDraft(restored);
      setSavedDraft(restored);
    } else {
      const overrides = version.snapshot as EventBrandOverrides;
      const restored = resolveBranding(baseEvent, orgDefaults, overrides);
      update((current) => ({ ...current, eventBrandOverrides: { ...current.eventBrandOverrides, [event.id]: overrides }, eventBrandingEnabled: { ...current.eventBrandingEnabled, [event.id]: true } }));
      setDraft(restored);
      setSavedDraft(restored);
      setCustomize(true);
      setSavedCustomize(true);
      setOverrideKeys(new Set(Object.keys(overrides) as FieldKey[]));
    }
    setHexInputs({ primary: (version.snapshot.primaryColor as string) ?? draft.primaryColor, accent: (version.snapshot.accentColor as string) ?? draft.accentColor });
    toast({ title: 'Snapshot restored' });
  };

  const notifyFeature = (featureKey: BrandFeatureKey) => {
    update((current) => {
      if (current.brandFeatureInterests.some((interest) => interest.organizationId === BRAND_DEMO_ORGANIZATION_ID && interest.featureKey === featureKey)) return current;
      return {
        ...current,
        brandFeatureInterests: [...current.brandFeatureInterests, { organizationId: BRAND_DEMO_ORGANIZATION_ID, featureKey, createdAt: new Date().toISOString() }],
      };
    });
    toast({ title: 'Interest noted', description: 'This is a local demo capture. No notification will be sent.' });
  };

  const downloadQr = () => {
    if (!qrData) return;
    const anchor = document.createElement('a');
    anchor.href = qrData;
    anchor.download = `${draft.slug || 'event'}-qr.png`;
    anchor.click();
  };

  const inputControl = (key: PlainTextFieldKey, label: string, value: string, limit: number, placeholder = '', multiline = false) => {
    const editableForOrg = ORG_KEYS.includes(key as keyof OrganizationBrandDefaults);
    const disabled = scope === 'event' ? !customize : !editableForOrg;
    const eventOnly = scope === 'organization' && !editableForOrg;
    return (
      <div>
      <label className="label" htmlFor={`brand-${key}`}>
        {label}{fieldMeta(key)}
      </label>
      {multiline ? (
        <textarea id={`brand-${key}`} rows={3} className="field" maxLength={limit} value={value} placeholder={placeholder} disabled={disabled} onChange={(e) => updateField(key, safePlainText(e.target.value, limit))} data-testid={`input-brand-${key}`} />
      ) : (
        <input id={`brand-${key}`} className="field" maxLength={limit} value={value} placeholder={placeholder} disabled={disabled} onChange={(e) => updateField(key, safePlainText(e.target.value, limit))} data-testid={`input-brand-${key}`} />
      )}
      <div className="mt-1 flex justify-between gap-3">
        <p className="caption">{eventOnly ? 'Set this for an individual event.' : key === 'emailReplyTo' ? 'Replies go to this organizer address.' : 'Plain text only.'}</p>
        <span className="caption shrink-0 tabular-nums" data-testid={`text-count-${key}`}>{value.length}/{limit}</span>
      </div>
      {key === 'emailReplyTo' && value && !emailValid && <p className="mt-1 text-[12px] text-[#9b493a]" data-testid="error-reply-to">Enter a valid email address.</p>}
      </div>
    );
  };

  const orgScope = scope === 'organization';
  const profileBackground = draft.theme === 'dark' ? '#24211D' : '#FBF9F6';
  const profileText = draft.theme === 'dark' ? '#F6F1E8' : '#28251F';
  const buttonText = contrastRatio(draft.primaryColor, '#FFFFFF') ?? 1;
  const switchScope = (nextScope: BrandingScope) => {
    if (scope === nextScope) return;
    if (dirty && !window.confirm('Discard unsaved changes before switching scope?')) return;
    const enabled = state.eventBrandingEnabled[event.id] ?? false;
    const next = resolveBranding(baseEvent, state.organizationBrandDefaults, nextScope === 'event' && enabled ? state.eventBrandOverrides[event.id] ?? {} : {});
    setDraft(next);
    setSavedDraft(next);
    setCustomize(enabled);
    setSavedCustomize(enabled);
    setOverrideKeys(new Set(Object.keys(state.eventBrandOverrides[event.id] ?? {}) as FieldKey[]));
    setHexInputs({ primary: next.primaryColor, accent: next.accentColor });
    setScope(nextScope);
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] pb-16">
      <header className="mb-7 flex flex-col gap-5 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Organizer settings / identity</p>
          <h2 className="h2 mt-2">Branding</h2>
          <p className="mt-3 max-w-[58ch] text-[15px] text-ink-muted">Make every invitation, welcome and introduction feel at home in your community.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn btn-outline" disabled={!dirty} onClick={discard} data-testid="button-discard-branding">Discard</button>
          <button type="button" className="btn btn-ink" disabled={!dirty} onClick={handleSave} data-testid="button-save-branding">
            <Check size={16} /> Save changes
          </button>
        </div>
      </header>

      {dirty && <p className="mb-5 rounded-xl border border-[#d9b66d] bg-[#fbf4df] px-4 py-3 text-[13px] text-[#6d5525]" role="status" data-testid="status-unsaved">You have unsaved changes. Leaving this page will ask you to confirm.</p>}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <main className="flex min-w-0 flex-col gap-5">
          <section className="card p-5 sm:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="eyebrow">Brand scope</p>
                <h2 className="h3 mt-2">{colivingDemo?'A familiar welcome, in every house':'One community, event by event'}</h2>
                <p className="mt-2 max-w-[60ch] text-[14px] text-ink-muted">{colivingDemo?'Organization defaults carry across your communities. Customise a community when it needs a different welcome.':'Organization defaults carry across your events. Turn on event customization to override only what this gathering needs.'}</p>
              </div>
              <div className="flex rounded-full border border-line bg-paper-2 p-1" role="tablist" aria-label="Branding scope">
                <button type="button" role="tab" aria-selected={orgScope} className={`min-h-10 rounded-full px-4 text-[13px] ${orgScope ? 'bg-ink text-paper' : 'text-ink-muted'}`} onClick={() => switchScope('organization')} data-testid="tab-organization-brand">Organization</button>
                <button type="button" role="tab" aria-selected={!orgScope} className={`min-h-10 rounded-full px-4 text-[13px] ${!orgScope ? 'bg-ink text-paper' : 'text-ink-muted'}`} onClick={() => switchScope('event')} data-testid="tab-event-brand">This {colivingDemo?'community':'event'}</button>
              </div>
            </div>
            {!orgScope && (
              <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-paper-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[14px] font-medium text-ink">Customize for this {colivingDemo?'community':'event'}</p>
                  <p className="caption mt-1">{customize ? `Overrides are saved only for this ${colivingDemo?'community':'event'}.` : `This ${colivingDemo?'community':'event'} is using organization defaults.`}</p>
                </div>
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-[13px] font-medium text-ink">
                  <span>{customize ? 'On' : 'Off'}</span>
                  <input type="checkbox" checked={customize} onChange={(e) => {
                    const enabled = e.target.checked;
                    setCustomize(enabled);
                    const next = resolveBranding(baseEvent, state.organizationBrandDefaults, enabled ? state.eventBrandOverrides[event.id] ?? {} : {});
                    setDraft(next);
                    setOverrideKeys(new Set(Object.keys(enabled ? state.eventBrandOverrides[event.id] ?? {} : {}) as FieldKey[]));
                    setHexInputs({ primary: next.primaryColor, accent: next.accentColor });
                  }} className="peer sr-only" data-testid="toggle-event-customize" />
                  <span className="relative h-6 w-11 rounded-full bg-[#d8d2c7] transition-colors peer-checked:bg-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform after:content-[''] peer-checked:after:translate-x-5" />
                </label>
              </div>
            )}
          </section>

          {!liveEnabled&&<section className="card p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">01 / Visual identity</p>
                <h2 className="h3 mt-2">A mark people recognize</h2>
                <p className="caption mt-2 max-w-[52ch]">Preview a logo or square mark.</p>
              </div>
              <ImagePlus className="mt-1 text-ink-muted" size={20} />
            </div>
            <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_250px]">
              <div className="space-y-4">
                {(['primaryLogo', 'squareMark'] as const).map((key) => (
                  <div key={key} className="rounded-2xl border border-line p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[14px] font-medium text-ink">{key === 'primaryLogo' ? 'Primary logo' : 'Square mark'}{fieldMeta(key)}</p>
                        <p className="caption mt-1">{key === 'primaryLogo' ? 'Welcome, portal header and email.' : 'Small UI spots. If empty, the logo is used.'}</p>
                      </div>
                      <div className="flex gap-2">
                        <input ref={key === 'primaryLogo' ? logoInput : markInput} type="file" accept="image/png,image/jpeg,image/svg+xml" className="sr-only" onChange={(e) => { handleImage(key, e.target.files?.[0]); e.currentTarget.value = ''; }} data-testid={`input-upload-${key}`} />
                        {!liveEnabled && <button type="button" className="btn btn-outline btn-sm" onClick={() => (key === 'primaryLogo' ? logoInput : markInput).current?.click()} disabled={!orgScope && !customize} data-testid={`button-upload-${key}`}><Upload size={15} /> Upload</button>}
                        {draft[key] && <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateField(key, null)} disabled={!orgScope && !customize} data-testid={`button-remove-${key}`}>Remove</button>}
                      </div>
                    </div>
                    <div className="mt-4 flex min-h-[78px] items-center justify-center rounded-xl border border-dashed border-line bg-paper-2 p-4">
                      {draft[key] ? <img src={draft[key] ?? ''} alt={key === 'primaryLogo' ? 'Primary logo preview' : 'Square mark preview'} className={`max-h-14 max-w-full object-contain ${key === 'squareMark' ? 'aspect-square' : ''}`} data-testid={`img-preview-${key}`} /> : <span className="text-[13px] text-ink-muted">{key === 'primaryLogo' ? 'No logo uploaded' : 'Using the primary logo'}</span>}
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl bg-paper-2 p-4">
                <p className="label mb-3">Background check</p>
                <div className="space-y-3">
                  {[['Light', '#F7F4EF'], ['Dark', '#26231F']].map(([label, color]) => (
                    <div key={label} className="flex h-[92px] items-center justify-center rounded-xl px-4" style={{ backgroundColor: color }}>
                      {draft.primaryLogo ? <img src={draft.primaryLogo} alt="" className="max-h-12 max-w-full object-contain" /> : <span className="font-serif text-[19px]" style={{ color: label === 'Light' ? '#28251F' : '#F6F1E8' }}>{draft.organizerDisplayName || 'Your community'}</span>}
                    </div>
                  ))}
                </div>
                <p className="caption mt-3">Check legibility on both light and dark surfaces.</p>
              </div>
            </div>
          </section>}

          <section className="card p-5 sm:p-7">
            <p className="eyebrow">02 / Color</p>
            <h2 className="h3 mt-2">A considered palette</h2>
            <p className="caption mt-2">Hover and disabled button states are derived automatically from your primary color.</p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              {(['primaryColor', 'accentColor'] as const).map((key) => {
                const name = key === 'primaryColor' ? 'Primary color' : 'Accent color';
                const inputKey = key === 'primaryColor' ? 'primary' : 'accent';
                return (
                  <div key={key}>
                    <label className="label" htmlFor={`picker-${key}`}>{name}{fieldMeta(key)}</label>
                    <div className="flex items-center gap-3">
                      <input id={`picker-${key}`} type="color" value={HEX_PATTERN.test(draft[key]) ? draft[key] : '#2D2926'} className="h-12 w-14 cursor-pointer rounded-xl border border-line bg-paper-2 p-1" onChange={(e) => setColor(key, e.target.value.toUpperCase())} disabled={!orgScope && !customize} data-testid={`input-picker-${key}`} />
                      <input aria-label={`${name} hex value`} className="field font-mono uppercase" value={hexInputs[inputKey]} onChange={(e) => setHexInputs((current) => ({ ...current, [inputKey]: e.target.value.slice(0, 7) }))} onBlur={() => { const candidate = hexInputs[inputKey]; if (HEX_PATTERN.test(candidate)) setColor(key, candidate.toUpperCase()); }} disabled={!orgScope && !customize} data-testid={`input-hex-${key}`} />
                    </div>
                    {!HEX_PATTERN.test(hexInputs[inputKey]) && <p className="mt-1 text-[12px] text-[#9b493a]" data-testid={`error-${key}`}>Use a six-digit hex value, such as #2D2926.</p>}
                  </div>
                );
              })}
              <div className="sm:col-span-2">
                <p className="label">Attendee background{fieldMeta('theme')}</p>
                <div className="inline-flex rounded-full border border-line bg-paper-2 p-1">
                  {(['light', 'dark'] as const).map((theme) => (
                    <button key={theme} type="button" className={`min-h-10 rounded-full px-5 text-[13px] capitalize ${draft.theme === theme ? 'bg-ink text-paper' : 'text-ink-muted'}`} onClick={() => updateField('theme', theme)} disabled={!orgScope && !customize} aria-pressed={draft.theme === theme} data-testid={`button-theme-${theme}`}>{theme}</button>
                  ))}
                </div>
              </div>
            </div>
            {lowContrast && <p className="mt-4 flex gap-2 rounded-xl border border-[#d9b66d] bg-[#fbf4df] px-4 py-3 text-[13px] text-[#6d5525]" data-testid="warning-color-contrast"><AlertTriangle size={17} className="mt-0.5 shrink-0" />Button text contrast is {contrast?.toFixed(2)}:1. WCAG AA recommends at least 4.5:1. This is a warning, not a blocker.</p>}
            <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-paper-2 p-4">
              <div className="flex min-h-11 items-center rounded-full px-5 text-[13px] font-medium text-white" style={{ backgroundColor: draft.primaryColor }} data-testid="preview-brand-button">Primary</div>
              <div className="flex min-h-11 items-center rounded-full px-5 text-[13px] font-medium text-white" style={{ backgroundColor: mixHex(draft.primaryColor, '#000000', 0.12) }} data-testid="preview-brand-hover">Hover state</div>
              <div className="flex min-h-11 items-center rounded-full px-5 text-[13px] font-medium text-white opacity-60" style={{ backgroundColor: mixHex(draft.primaryColor, '#FFFFFF', 0.5) }} data-testid="preview-brand-disabled">Disabled</div>
              <span className="ml-auto rounded-full px-3 py-1 text-[12px] font-medium" style={{ color: draft.accentColor, background: `${draft.accentColor}18` }}>Strong match</span>
            </div>
            <p className="sr-only" data-testid="text-button-contrast">Button text contrast {buttonText.toFixed(2)} to 1</p>
          </section>

          <section className="card p-5 sm:p-7">
            <p className="eyebrow">03 / {colivingDemo?'Community':'Event'} identity</p>
            <h2 className="h3 mt-2">The first impression</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {!liveEnabled&&inputControl('eventDisplayName', colivingDemo?'Community display name':'Event display name', draft.eventDisplayName, 80)}
              {!liveEnabled&&inputControl('organizerDisplayName', 'Organizer display name', draft.organizerDisplayName, 80)}
              <div className="sm:col-span-2">{inputControl('welcomeHeadline', 'Welcome headline', draft.welcomeHeadline, 90, 'A room full of possibility', true)}</div>
              <div className="sm:col-span-2">
                <p className="label mb-3">Three value bullets{fieldMeta('valueBullets')}</p>
                <div className="grid gap-3">
                  {draft.valueBullets.map((bullet, index) => (
                    <div key={index}>
                      <input className="field" maxLength={BULLET_LIMIT} value={bullet} placeholder={`Value ${index + 1}`} disabled={!orgScope && !customize} onChange={(e) => {
                        setDraft((current) => ({ ...current, valueBullets: current.valueBullets.map((value, i) => i === index ? safePlainText(e.target.value, BULLET_LIMIT) : value) as [string, string, string] }));
                        if (scope === 'event' && customize) setOverrideKeys((current) => new Set(current).add('valueBullets'));
                      }} data-testid={`input-brand-bullet-${index}`} />
                      <div className="mt-1 text-right caption tabular-nums" data-testid={`text-count-bullet-${index}`}>{bullet.length}/{BULLET_LIMIT}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="sm:col-span-2">{inputControl('givesIntroCopy', '“What can you offer?” body copy', draft.givesIntroCopy, 320, '', true)}</div>
            </div>
          </section>

          <section className="card p-5 sm:p-7">
            <p className="eyebrow">04 / Vocabulary</p>
            <h2 className="h3 mt-2">Use your community’s language</h2>
            <p className="caption mt-2">These labels appear throughout attendee onboarding, the portal and emails.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {inputControl('labelDreams', 'What to call dreams', draft.labelDreams, 24, 'Goals')}
              {inputControl('labelGives', 'What to call gives', draft.labelGives, 24, 'Offers')}
            </div>
          </section>

          <section className="card p-5 sm:p-7">
            <div className="flex items-start gap-3">
              <Mail size={19} className="mt-1 text-ink-muted" />
              <div><p className="eyebrow">05 / Email identity</p><h2 className="h3 mt-2">A familiar sender</h2><p className="caption mt-2">Brand colors and logo are reflected in attendee email previews. Nothing is sent from this settings demo.</p></div>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {inputControl('emailSenderName', 'Sender display name', draft.emailSenderName, 80)}
              <div>
                <label className="label" htmlFor="brand-sender-address">Sender address</label>
                <input id="brand-sender-address" className="field bg-paper-2 text-ink-muted" readOnly value="noreply@dream.inc" data-testid="input-sender-address" />
                <p className="caption mt-1">Platform-managed address in this release.</p>
              </div>
              {inputControl('emailReplyTo', 'Reply-to address', draft.emailReplyTo, 120)}
              <div>{inputControl('emailFooter', 'Optional footer line', draft.emailFooter, 140, 'Need help? Write to our community team.', true)}</div>
            </div>
            <div className="mt-5 rounded-2xl border border-line bg-paper-2 p-4">
              <p className="eyebrow">Email preview</p>
              <div className="mt-3 overflow-hidden rounded-xl border border-line bg-[#fffdf9]">
                <div className="h-2" style={{ background: draft.primaryColor }} />
                <div className="p-4">
                  {draft.primaryLogo && <img src={draft.primaryLogo} alt="" className="mb-3 max-h-8 max-w-[130px] object-contain" />}
                  <p className="text-[13px] font-medium text-ink">{draft.emailSenderName || 'Your community'}</p>
                  <p className="mt-2 text-[13px] text-ink-muted">A note about {liveEnabled?event.name:draft.eventDisplayName || event.name}</p>
                  {draft.emailFooter && <p className="mt-4 border-t border-line pt-3 text-[11px] text-ink-muted">{draft.emailFooter}</p>}
                </div>
              </div>
              <p className="caption mt-2">Preview only. No email will be sent.</p>
            </div>
          </section>

          <section className="card p-5 sm:p-7">
            <p className="eyebrow">06 / {colivingDemo?'Community':'Event'} link</p>
            <h2 className="h3 mt-2">A link worth sharing</h2>
            <p className="caption mt-2">{colivingDemo?'Residents open this community’s welcome screen from the same Dream link.':'Attendees open this event’s branded welcome screen from the same Dream route.'}</p>
            <div className="mt-5">
              <label className="label" htmlFor="brand-slug">{colivingDemo?'Community':'Event'} slug{fieldMeta('slug')}</label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <span className="font-mono text-[13px] text-ink-muted">/i/</span>
                <input id="brand-slug" className="field font-mono" maxLength={48} value={liveEnabled?event.token:draft.slug} disabled={liveEnabled || orgScope || !customize} onChange={(e) => updateField('slug', cleanBrandSlug(e.target.value))} data-testid="input-brand-slug" />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="caption break-all" data-testid="text-share-url">{shareUrl}</p>
                <span className="caption font-mono">{draft.slug.length}/48</span>
              </div>
              {!validSlug && <p className="mt-1 text-[12px] text-[#9b493a]" data-testid="error-slug">Use lowercase letters, numbers and hyphens.</p>}
              {slugTaken && <p className="mt-1 text-[12px] text-[#9b493a]" data-testid="error-slug-taken">This link is already used by another event.</p>}
            </div>
            <div className="mt-5 flex flex-col gap-5 rounded-2xl bg-paper-2 p-4 sm:flex-row sm:items-center">
              <div className="flex h-[148px] w-[148px] shrink-0 items-center justify-center rounded-xl bg-white p-3">
                {qrData ? <img src={qrData} alt={`QR code for ${shareUrl}`} className="h-full w-full" data-testid="img-event-qr" /> : <span className="caption">Preparing QR code…</span>}
              </div>
              <div>
                <p className="text-[14px] font-medium text-ink">Scan to join the {colivingDemo?'community':'event'}</p>
                <p className="caption mt-1 max-w-[36ch]">A real QR code that opens the share link above. Download it for your {colivingDemo?'house noticeboard':'event signage'}.</p>
                <button type="button" className="btn btn-outline btn-sm mt-3" disabled={!qrData || !validSlug || slugTaken} onClick={downloadQr} data-testid="button-download-qr"><ArrowDownToLine size={15} /> Download PNG</button>
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <div><p className="eyebrow">07 / Saved snapshots</p><h2 className="h3 mt-2">A small undo trail</h2></div>
              <Clock3 size={19} className="text-ink-muted" />
            </div>
            <p className="caption mt-2">The last 10 saves for this {orgScope ? 'organization' : colivingDemo?'community':'event'} are kept in this browser.</p>
            {history.length ? (
              <div className="mt-4 divide-y divide-line">
                {[...history].reverse().map((version, index) => (
                  <div key={`${version.savedAt}-${index}`} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between" data-testid={`row-brand-history-${index}`}>
                    <div><p className="text-[13px] font-medium text-ink">{formatDate(version.savedAt)}</p><p className="caption">{version.scope === 'organization' ? 'Organization defaults' : 'Event overrides'}</p></div>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => restoreVersion(version)} data-testid={`button-restore-brand-${index}`}><RotateCcw size={14} /> Restore</button>
                  </div>
                ))}
              </div>
            ) : <div className="mt-4 rounded-xl border border-dashed border-line px-4 py-6 text-center"><p className="text-[14px] text-ink-muted">No saved snapshots yet.</p><p className="caption mt-1">Your first save will appear here.</p></div>}
          </section>

          <section className="card p-5 sm:p-7">
            <div className="flex items-start gap-3">
              <Sparkles size={19} className="mt-1 text-ink-muted" />
              <div><p className="eyebrow">On the horizon</p><h2 className="h3 mt-2">More room to make it yours</h2><p className="caption mt-2">Locked previews only. Notify me records local demo interest; it does not send a notification.</p></div>
            </div>
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {COMING_SOON.map((feature) => {
                const isNotified = state.brandFeatureInterests.some((item) => item.organizationId === BRAND_DEMO_ORGANIZATION_ID && item.featureKey === feature.key);
                return (
                  <article key={feature.key} className="rounded-2xl border border-line bg-paper-2 p-4" data-testid={`card-feature-${feature.key}`}>
                    <div className="flex items-center gap-2"><LockKeyhole size={15} className="text-ink-muted" /><h3 className="text-[14px] font-medium text-ink">{feature.title}</h3></div>
                    <p className="mt-2 min-h-[42px] text-[13px] leading-5 text-ink-muted">{colivingDemo?feature.description.replace(/\bevent\b/g,'community'):feature.description}</p>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="badge">{feature.pro ? 'Included in Pro' : 'Coming soon'}</span>
                      <button type="button" className="btn btn-outline btn-sm" disabled={isNotified} onClick={() => notifyFeature(feature.key)} data-testid={`button-notify-${feature.key}`}>{isNotified ? <><Check size={14} /> Noted</> : 'Notify me'}</button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-2xl border border-line bg-[rgba(251,249,246,0.94)] p-3 shadow-lg backdrop-blur sm:static sm:justify-end sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
            {dirty && <span className="caption">Unsaved changes</span>}
            <div className="flex gap-2">
              <button type="button" className="btn btn-outline" disabled={!dirty} onClick={discard} data-testid="button-discard-branding-bottom">Discard</button>
              <button type="button" className="btn btn-ink" disabled={!dirty} onClick={handleSave} data-testid="button-save-branding-bottom">Save changes</button>
            </div>
          </div>
        </main>

        <aside className="xl:sticky xl:top-5">
          <div className="card overflow-hidden">
            <div className="flex items-start justify-between gap-3 p-5 pb-3">
              <div><p className="eyebrow">Live attendee preview</p><h2 className="h3 mt-2">On their phone</h2></div>
              <ChevronDown size={18} className="mt-1 text-ink-muted" />
            </div>
            <div className="px-5">
              <div className="flex rounded-full border border-line bg-paper-2 p-1">
                {(['welcome', 'matches'] as const).map((view) => (
                  <button key={view} type="button" className={`min-h-10 flex-1 rounded-full px-3 text-[12px] capitalize ${previewTab === view ? 'bg-ink text-paper' : 'text-ink-muted'}`} onClick={() => setPreviewTab(view)} aria-pressed={previewTab === view} data-testid={`button-preview-${view}`}>{view}</button>
                ))}
              </div>
            </div>
            <div className="mx-auto my-5 w-[min(100%-40px,290px)] rounded-[34px] border-[7px] border-[#2b2925] bg-[#2b2925] p-1.5 shadow-[0_18px_44px_-22px_rgba(30,25,18,0.55)]">
              <div className="overflow-hidden rounded-[25px]" style={{ background: profileBackground, color: profileText }}>
                <div className="mx-auto mt-1 h-4 w-20 rounded-full bg-[#2b2925]" />
                <div className="min-h-[440px] px-4 pb-5 pt-3">
                  <div className="flex items-center justify-between border-b border-current/10 pb-3">
                    {draft.primaryLogo ? <img src={draft.primaryLogo} alt="" className="max-h-7 max-w-[124px] object-contain" /> : <span className="text-[13px] font-semibold tracking-tight">{draft.organizerDisplayName || 'Your community'}</span>}
                    <span className="text-[10px] opacity-60">Menu</span>
                  </div>
                  {previewTab === 'welcome' ? (
                    <div className="pt-7">
                      {(liveEnabled?savedEventLogo(event.eventLogoPath):draft.squareMark||draft.primaryLogo) ? <img src={liveEnabled?savedEventLogo(event.eventLogoPath):draft.squareMark||draft.primaryLogo||''} alt="" className="mb-5 h-11 w-11 rounded-xl object-contain" /> : <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl text-[13px] font-semibold text-white" style={{ background: draft.primaryColor }}>{event.logoText.slice(0, 2)}</div>}
                      <p className="text-[9px] uppercase tracking-[0.15em] opacity-60">{draft.organizerDisplayName}</p>
                      <h3 className="mt-2 font-serif text-[26px] leading-[1.1] tracking-tight">{draft.eventDisplayName || event.name}</h3>
                      <p className="mt-2 text-[10px] opacity-60">{event.dateLabel} · {event.location}</p>
                      <p className="mt-6 font-serif text-[17px] leading-[1.35]">{draft.welcomeHeadline}</p>
                      <div className="mt-5 space-y-3">
                        {draft.valueBullets.map((bullet, index) => <p key={index} className="flex gap-2 text-[10px] leading-4"><span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] text-white" style={{ background: draft.accentColor }}>{index + 1}</span>{bullet}</p>)}
                      </div>
                      <div className="mt-6 flex min-h-10 w-full items-center justify-center rounded-full px-3 text-[11px] font-medium text-white" style={{ background: draft.primaryColor }} data-testid="preview-welcome-cta">{`Continue to ${draft.labelDreams}`}</div>
                      <p className="mt-4 text-center text-[8px] opacity-40">Powered by Dream</p>
                    </div>
                  ) : (
                    <div className="pt-6">
                      <p className="text-[9px] uppercase tracking-[0.15em] opacity-60">{draft.eventDisplayName || event.name}</p>
                      <h3 className="mt-2 font-serif text-[24px] leading-tight">Your {draft.labelDreams.toLowerCase()} are finding their people.</h3>
                      <div className="mt-5 flex gap-2 border-b border-current/10 pb-3 text-[10px]">
                        <span className="border-b-2 pb-2 font-medium" style={{ borderColor: draft.primaryColor, color: draft.primaryColor }}>Matches</span><span className="opacity-50">Messages</span><span className="opacity-50">Profile</span>
                      </div>
                      {previewMatches.length ? previewMatches.map(({ match, a, b }) => (
                        <div key={match.id} className="mt-3 rounded-xl border border-current/10 p-3">
                          <div className="flex items-center gap-2">
                            {[a, b].map((person) => (
                              <span key={person.id} className="flex h-8 w-8 items-center justify-center rounded-full text-[9px] font-medium" style={{ background: `${draft.accentColor}20`, color: draft.accentColor }}>
                                {person.name.split(' ').map((name) => name[0]).slice(0, 2).join('').toUpperCase()}
                              </span>
                            ))}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[10px] font-medium">{a.name} ↔ {b.name}</p>
                              <p className="text-[9px] opacity-60">{match.score >= 80 ? 'Strong' : 'Good'} match · {displayScore(match.score)}</p>
                            </div>
                          </div>
                          <p className="mt-3 text-[9px] leading-4 opacity-75">{match.reason}</p>
                          <p className="mt-2 text-[9px]"><span className="font-medium">{draft.labelGives}:</span> {b.give}</p>
                        </div>
                      )) : (
                        <div className="mt-5 rounded-xl border border-dashed border-current/20 px-3 py-5 text-center">
                          <p className="text-[10px] font-medium">No matches in this {colivingDemo?'community':'event'} yet</p>
                          <p className="mt-1 text-[9px] opacity-60">Live attendee data will appear here when a match is available.</p>
                        </div>
                      )}
                      <div className="mt-4 flex min-h-9 w-full items-center justify-center rounded-full border border-current/20 text-[10px]" data-testid="preview-matches-see-all">See all matches</div>
                    </div>
                  )}
                  <p className="mt-3 text-center text-[8px] opacity-35">{draft.organizerDisplayName} · attendee view</p>
                </div>
              </div>
            </div>
            <div className="border-t border-line bg-paper-2 px-5 py-4">
              <p className="text-[12px] font-medium text-ink">Preview uses your current edits</p>
              <p className="caption mt-1">Only saved changes reach the attendee experience.</p>
            </div>
          </div>
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-paper-2 px-4 py-3">
            <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full" style={{ background: draft.primaryColor }} />
            <p className="caption">The organizer portal keeps Dream’s own branding. This identity is for attendees.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default BrandingSettings;
