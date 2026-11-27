import type { Point } from './walkthrough-geometry';
import { queryVisible } from './walkthrough-geometry';
import type { Highlight } from './walkthrough-data';

/** One marker rectangle per text line, in viewport pixels. `dur` and `delay` stage the growing drag. */
export type MarkRect = { left: number; top: number; width: number; height: number; dur: number; delay: number };
/** A highlight resolved against the live page. `match` undefined means the whole element (chart rows). */
export type ResolvedMark = { el: HTMLElement; phrase: string; match?: string };

/** Find `match` inside the element's text (case-insensitive). Returns null when the text is not there. */
function rangeFor(el: HTMLElement, match?: string): Range | null {
  const range = document.createRange();
  if (match === undefined) { range.selectNodeContents(el); return range; }
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes: { node: Text; start: number }[] = [];
  let text = '';
  for (let n = walker.nextNode(); n; n = walker.nextNode()) { nodes.push({ node: n as Text, start: text.length }); text += n.textContent ?? ''; }
  const at = text.toLowerCase().indexOf(match.toLowerCase());
  if (at < 0 || !match) return null;
  const end = at + match.length;
  const a = [...nodes].reverse().find((x) => x.start <= at);
  const b = [...nodes].reverse().find((x) => x.start < end);
  if (!a || !b) return null;
  range.setStart(a.node, at - a.start); range.setEnd(b.node, end - b.start);
  return range;
}

/**
 * Resolve a highlight from the live DOM. A fixed phrase must exist in the target text; a `pick`
 * regex takes its phrase from the target text or attribute. Nothing found means no marker at all.
 */
export function resolveMark(h: Highlight): ResolvedMark | null {
  const el = queryVisible(h.target);
  if (!el) return null;
  const source = (h.attr ? el.getAttribute(h.attr) : el.textContent) ?? '';
  let phrase = h.phrase ?? '';
  if (h.pick) {
    try { const m = new RegExp(h.pick).exec(source); phrase = (m?.[1] ?? m?.[0] ?? '').trim(); } catch { phrase = ''; }
  }
  if (!phrase || !source.toLowerCase().includes(phrase.toLowerCase())) return null;
  if (h.whole) return { el, phrase };
  const range = rangeFor(el, phrase);
  if (!range) return null;
  // Follow the actual text block, not a heading or a different card in a large container.
  const common = range.commonAncestorContainer;
  const block = common instanceof HTMLElement ? common : common.parentElement;
  return { el: block ?? el, phrase, match: phrase };
}

/** Fill `{mark}` in widget copy with the resolved phrase, or the highlight's fallback words. */
export function fillMark(body: string, h: Highlight | undefined, r: ResolvedMark | null): string {
  if (!body.includes('{mark}')) return body;
  return body.replace('{mark}', r?.phrase ?? h?.alt ?? 'this');
}

/** Marker rects that sit behind the real text. Rects on one line merge into one grouped marker. */
export function markRects(el: HTMLElement, match: string | undefined, dragMs: number): MarkRect[] {
  const range = rangeFor(el, match);
  if (!range) return [];
  const raw = Array.from(range.getClientRects()).filter((r) => r.width > 1 && r.height > 1);
  const src = raw.length ? raw : match === undefined ? [el.getBoundingClientRect()] : [];
  const lines: { left: number; top: number; right: number; bottom: number }[] = [];
  for (const r of src) {
    const line = lines.find((l) => r.top < l.bottom - 2 && r.bottom > l.top + 2);
    if (line) { line.left = Math.min(line.left, r.left); line.right = Math.max(line.right, r.right); line.top = Math.min(line.top, r.top); line.bottom = Math.max(line.bottom, r.bottom); }
    else lines.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  }
  lines.sort((a, b) => a.top - b.top);
  const total = lines.reduce((n, l) => n + (l.right - l.left), 0) || 1;
  let delay = 0;
  return lines.map((l) => {
    const width = l.right - l.left + 6, dur = (dragMs * (l.right - l.left)) / total;
    const out = { left: l.left - 3, top: l.top - 1, width, height: l.bottom - l.top + 2, dur, delay };
    delay += dur;
    return out;
  });
}

/**
 * Where the cursor tip sits during the drag at progress t (0 to 1), sweeping each line left to right
 * along its lower edge. At t = 1 it rests just inside the end of the last marker, never covering the text.
 */
export function dragPoint(rects: MarkRect[], t: number): Point {
  const total = rects.reduce((n, r) => n + r.width, 0) || 1;
  const low = (r: MarkRect) => r.top + r.height - 2;
  let left = t * total;
  for (const r of rects) {
    if (left <= r.width) return { x: r.left + Math.max(2, Math.min(r.width - 3, left)), y: low(r) };
    left -= r.width;
  }
  const last = rects[rects.length - 1];
  return { x: last.left + last.width - 3, y: low(last) };
}

/** Split widget copy so the highlighted phrase is marked inside the sentence. */
export function splitPhrase(body: string, phrase?: string): [string, string, string] | null {
  if (!phrase) return null;
  const at = body.toLowerCase().indexOf(phrase.toLowerCase());
  return at < 0 ? null : [body.slice(0, at), body.slice(at, at + phrase.length), body.slice(at + phrase.length)];
}
