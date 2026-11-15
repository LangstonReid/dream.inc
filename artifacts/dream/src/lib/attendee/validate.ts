export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const OK_EXT = ['pdf', 'doc', 'docx'];
const OK_MIME = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

export function normalizeUrl(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return t.replace(/^http:\/\//i, 'https://');
  return `https://${t.replace(/^\/+/, '')}`;
}

export function parseUrl(raw: string): URL | null {
  const n = normalizeUrl(raw);
  if (!n || /\s/.test(n)) return null;
  try {
    const u = new URL(n);
    if (u.protocol !== 'https:' || !u.hostname.includes('.')) return null;
    return u;
  } catch {
    return null;
  }
}

export function isLinkedIn(raw: string): boolean {
  const u = parseUrl(raw);
  if (!u) return false;
  return /(^|\.)linkedin\.com$/i.test(u.hostname) && /^\/in\/[^/]+/i.test(u.pathname);
}

export type LinkKind = 'instagram' | 'website' | 'youtube';

export function linkError(kind: LinkKind, raw: string): string | null {
  if (!raw.trim()) return null;
  const u = parseUrl(raw);
  if (!u) return 'That does not look like a web address.';
  if (kind === 'instagram' && !/(^|\.)instagram\.com$/i.test(u.hostname)) return 'Use an instagram.com address.';
  if (kind === 'youtube' && !/(^|\.)(youtube\.com|youtu\.be)$/i.test(u.hostname)) return 'Use a youtube.com address.';
  return null;
}

export function fileError(f: File): string | null {
  const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
  if (!OK_EXT.includes(ext) && !OK_MIME.includes(f.type)) return 'Use a PDF, DOC, or DOCX file.';
  if (f.size > MAX_FILE_BYTES) return 'That file is over 10 MB.';
  if (f.size === 0) return 'That file is empty.';
  return null;
}

export function isEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
