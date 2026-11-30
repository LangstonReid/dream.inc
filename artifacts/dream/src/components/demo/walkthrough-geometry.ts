import { readViewport, rectOf, type Point, type Rect, type Viewport } from './guide-pointer-geometry';
import { stableTourContainer } from './walkthrough-readiness';

export { readViewport, rectOf };
export type { Point, Rect, Viewport };

/** Rendered cursor size and arrow tip hotspot, scaled together from the original 34px guide. */
export const CURSOR_SCALE = 0.75;
export const CURSOR_W = 34 * CURSOR_SCALE;
export const CURSOR_H = Math.round((CURSOR_W * 321 / 199) * 100) / 100;
export const HOTSPOT: Point = { x: 1.5 * CURSOR_SCALE, y: 0.2 * CURSOR_SCALE };
export const OVERSHOOT_PX = 4;
export const TRAVEL_MS = 1100;
const EDGE = 16;
const SECTION_SEL = '[data-guide-section], [data-guide-card], section, form, fieldset, article, .card, li, tr, table';

export const visible = (el: Element | null): el is HTMLElement => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  return r.width > 1 && r.height > 1 && style.visibility !== 'hidden' && style.visibility !== 'collapse'
    && !el.closest('.sr-only,[hidden],[aria-hidden="true"]');
};

export function queryVisible(sel: string, root: ParentNode = document): HTMLElement | null {
  if (!sel) return null;
  // A selector list is a priority list, not document order. Respect commas inside :is() and attributes.
  const parts: string[] = [];
  let depth = 0, quote = '', start = 0;
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (quote) { if (c === quote && sel[i - 1] !== '\\') quote = ''; continue; }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) { parts.push(sel.slice(start, i)); start = i + 1; }
  }
  parts.push(sel.slice(start));
  for (const part of parts) {
    try { const found = Array.from(root.querySelectorAll<HTMLElement>(part.trim())).find(visible); if (found) return found; } catch { /* Try the next priority. */ }
  }
  return null;
}

/** A question can name a whole section; the cursor still points at a meaningful element inside it. */
export function focusTarget(el: HTMLElement): HTMLElement {
  if (el.matches('button, a, input, textarea, select, label, [role="button"]') || el.getBoundingClientRect().height < 160) return el;
  return queryVisible('[data-guide-anchor], h2, h3, h4, legend, label, input, textarea, p, button', el) ?? el;
}

export function band(vp: Viewport): Rect {
  return { left: 0, top: vp.topInset, width: vp.width, height: vp.height - vp.topInset - vp.bottomInset };
}

/**
 * The highlighted section. Explicit selectors win ("^sel" = closest ancestor of the target).
 * Otherwise walk up from the target and keep the largest meaningful container that still fits
 * comfortably in the usable band, so a huge page never highlights as one block.
 */
export function resolveSection(target: HTMLElement, spec: string | undefined, vp: Viewport, widgetH = 260): HTMLElement {
  const b = band(vp);
  const limitW = vp.width - EDGE;
  const fits = (n: Element) => {
    const r = n.getBoundingClientRect();
    const beside = vp.width >= 768 && (r.left >= 392 || vp.width - r.right >= 392);
    const limitH = beside ? b.height - 40 : b.height - widgetH - 52;
    return r.height <= limitH && r.width <= limitW;
  };
  let stop: HTMLElement | null = null;
  if (spec) {
    let found: HTMLElement | null = null;
    try { found = spec.startsWith('^') ? target.closest<HTMLElement>(spec.slice(1)) : queryVisible(spec); } catch { found = null; }
    if (visible(found) && found.contains(target) && !isPageRoot(found)) {
      if (stableTourContainer(found)) return found;
      if (fits(found)) return found;
      if (found.contains(target)) stop = found; // too tall: choose a logical subsection inside it
    }
  }
  const inside = (n: HTMLElement) => !isPageRoot(n) && (!stop || n !== stop);
  let best: HTMLElement | null = target.matches(SECTION_SEL) && fits(target) ? target : null;
  for (let n = target.parentElement; n && inside(n); n = n.parentElement) if (n.matches(SECTION_SEL) && fits(n)) best = n;
  if (best) return best;
  // No semantic container fits: take the largest plain ancestor group that still fits.
  let any: HTMLElement | null = null;
  for (let n = target.parentElement; n && inside(n); n = n.parentElement) if (fits(n)) any = n; else break;
  return any ?? (fits(target) ? target : focusTarget(target));
}
const isPageRoot = (n: Element) => n === document.body || n === document.documentElement || n.matches('main, [data-tour="page"], #root');

export function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 2) return n;
  }
  return null;
}

export type Safe = { top: number; bottom: number };

/** Usable area for the section once the widget has docked. Mobile and narrow layouts reserve the bottom. */
export function safeArea(vp: Viewport, reserveBottom: number): Safe {
  const gap = vp.width < 768 ? 8 : EDGE;
  // The bottom sheet covers the mobile navigation. Reserve their union, not both heights.
  return { top: vp.topInset + gap, bottom: vp.height - Math.max(vp.bottomInset, reserveBottom) - gap };
}

/** How far to scroll so the section sits inside the safe area, falling back to keeping the target in view. */
export function scrollDelta(section: Rect, target: Rect, safe: Safe): number {
  const h = safe.bottom - safe.top;
  if (section.height <= h) {
    if (section.top >= safe.top && section.top + section.height <= safe.bottom) return 0;
    const slack = h - section.height;
    return section.top - (safe.top + Math.min(24, slack * 0.3));
  }
  const want = target.top + target.height / 2 - (safe.top + h * 0.42);
  const minDelta = section.top - safe.top; // do not push the section top below the safe top
  const tInView = target.top >= safe.top && target.top + target.height <= safe.bottom;
  if (tInView && section.top <= safe.top) return 0;
  return Math.max(want, Math.min(minDelta, want));
}

export function needsBottomReserve(section: Rect, vp: Viewport, widget: { w: number; h: number }, mobile: boolean): boolean {
  if (mobile) return true;
  const roomRight = vp.width - (section.left + section.width), roomLeft = section.left;
  return roomRight < widget.w + EDGE * 2 && roomLeft < widget.w + EDGE * 2;
}

export type Dock = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'sheet';
const overlap = (a: Rect, b: Rect) => {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
};
const grow = (r: Rect, p: number): Rect => ({ left: r.left - p, top: r.top - p, width: r.width + p * 2, height: r.height + p * 2 });

export function dockRect(d: Dock, vp: Viewport, w: number, h: number): Rect {
  // Bottom left sits above the Show me pill so questions stay reachable.
  const bottom = vp.height - vp.bottomInset - EDGE - h - (d === 'bottom-left' ? 60 : 0), top = vp.topInset + EDGE;
  if (d === 'sheet') return { left: 0, top: vp.height - vp.bottomInset - h, width: vp.width, height: h };
  return { left: d.endsWith('right') ? vp.width - EDGE - w : EDGE, top: d.startsWith('bottom') ? bottom : top, width: w, height: h };
}

/** Bottom right first; bottom left when it collides. Never cover the target or cursor; prefer not covering the section. */
export function chooseDock(vp: Viewport, w: number, h: number, section: Rect | null, target: Rect | null, cursor: Point | null, mobile: boolean): Dock {
  if (mobile) return 'sheet';
  const order: Dock[] = ['bottom-right', 'bottom-left', 'top-right', 'top-left'];
  const cur = cursor ? { left: cursor.x - 4, top: cursor.y - 4, width: CURSOR_W + 8, height: CURSOR_H + 8 } : null;
  let best: Dock = 'bottom-right', bestScore = Infinity;
  for (const d of order) {
    const r = dockRect(d, vp, w, h);
    const hard = (target ? overlap(r, grow(target, 10)) : 0) + (cur ? overlap(r, cur) : 0);
    const soft = section ? overlap(r, grow(section, 8)) : 0;
    const score = hard * 1000 + soft;
    if (score === 0) return d;
    if (score < bestScore - 0.5) { bestScore = score; best = d; }
  }
  return best;
}

/** Keep the arrow body below the label; buttons use their lower right corner. */
export function aimPoint(target: Rect, el: Element | null): Point {
  const button = !!el && el.matches('button, [role="button"], a');
  const left = target.left + Math.min(2, target.width / 2);
  const wanted = button ? target.left + target.width - Math.min(2, target.width / 2) : left;
  const room = typeof window === 'undefined' ? Infinity : window.innerWidth - CURSOR_W - 8;
  const x = Math.max(left, Math.min(wanted, room));
  const y = target.top + target.height - Math.min(1, target.height / 2);
  return { x, y };
}

/** Gentle bowed path with ease-in-out timing. It starts and ends softly and never overshoots the target. */
export function travelPoint(from: Point, to: Point, t: number): Point {
  const dx = to.x - from.x, dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.min(60, len * 0.12);
  const c = { x: (from.x + to.x) / 2 - (dy / len) * bow, y: (from.y + to.y) / 2 + (dx / len) * bow };
  const p = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const u = 1 - p;
  return { x: u * u * from.x + 2 * u * p * c.x + p * p * to.x, y: u * u * from.y + 2 * u * p * c.y + p * p * to.y };
}

export function waitStable(read: () => Rect, done: () => void, reduce: boolean, frame: (fn: () => void) => void) {
  let prev = read(), stable = 0;
  const started = performance.now();
  const tick = () => {
    const cur = read();
    stable = Math.abs(cur.top - prev.top) + Math.abs(cur.left - prev.left)
      + Math.abs(cur.width - prev.width) + Math.abs(cur.height - prev.height) < 0.5 ? stable + 1 : 0;
    prev = cur;
    // Smooth scrolling may start a frame after scrollIntoView. Do not mistake that
    // initial still frame, or a loading layout resize, for its settled destination.
    if ((stable >= 4 && performance.now() - started >= (reduce ? 16 : 140)) || performance.now() - started > 2400) done(); else frame(tick);
  };
  frame(tick);
}
