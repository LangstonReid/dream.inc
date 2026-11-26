export type Rect = { top: number; left: number; width: number; height: number };
export type Placement = 'right' | 'left' | 'bottom' | 'top';
export type Point = { x: number; y: number };

export type Viewport = { width: number; height: number; offsetTop: number; offsetLeft: number; topInset: number; bottomInset: number };

export const ARROW = 24;
const GAP = 12;
const MARGIN = 8;
const TARGET_PAD = 6;

/** Reads the usable band between the fixed role bar and any fixed bottom navigation. */
export function readViewport(): Viewport {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  const width = vv?.width ?? window.innerWidth;
  const height = vv?.height ?? window.innerHeight;
  const bar = document.querySelector<HTMLElement>('.demo-bar');
  let topInset = bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
  if (!bar) topInset = width < 768 ? 0 : 0;
  let bottomInset = 0;
  const navs = document.querySelectorAll<HTMLElement>('[data-bottom-nav], nav, footer, [role="navigation"]');
  navs.forEach((n) => {
    if (n.closest('.gp-layer')) return;
    const cs = getComputedStyle(n);
    if (cs.position !== 'fixed' && cs.position !== 'sticky') return;
    const r = n.getBoundingClientRect();
    if (!r.height || r.top < height / 2 || r.bottom < height - 4) return;
    bottomInset = Math.max(bottomInset, height - r.top);
  });
  return { width, height, offsetTop: vv?.offsetTop ?? 0, offsetLeft: vv?.offsetLeft ?? 0, topInset, bottomInset: Math.min(bottomInset, height / 3) };
}

export type Layout = { placement: Placement; arrow: Point; arrowAngle: number; bubble: Point; tail: number; clean: boolean };

export function overlapArea(a: Rect, b: Rect) {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}
const clamp = (v: number, lo: number, hi: number) => (hi < lo ? lo : Math.max(lo, Math.min(hi, v)));
const grow = (r: Rect, p: number): Rect => ({ left: r.left - p, top: r.top - p, width: r.width + p * 2, height: r.height + p * 2 });

/** The part of an element that is actually visible inside the usable band. */
export function clipRect(r: Rect, vp: Viewport): Rect {
  const top = Math.max(r.top, vp.topInset), bottom = Math.min(r.top + r.height, vp.height - vp.bottomInset);
  const left = Math.max(r.left, 0), right = Math.min(r.left + r.width, vp.width);
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** Large sections anchor on their first heading so the whole card never has to fit. */
export function anchorElement(el: HTMLElement, vp: Viewport): HTMLElement {
  const r = el.getBoundingClientRect();
  const band = vp.height - vp.topInset - vp.bottomInset;
  if (r.height <= band * 0.55 && r.width <= vp.width - 16) return el;
  const h = el.querySelector<HTMLElement>('[data-guide-anchor], h1, h2, h3, h4, legend, label');
  return h && h.getClientRects().length ? h : el;
}

export function bandRect(vp: Viewport): Rect {
  return { left: 0, top: vp.topInset, width: vp.width, height: vp.height - vp.topInset - vp.bottomInset };
}

/** Places bubble above/below first, then sides, never over target or protected controls when any clean slot exists. Always inside the viewport. */
export function computeLayout(t: Rect, bw: number, bh: number, vp: Viewport, protect: Rect[] = []): Layout {
  const minY = vp.topInset + MARGIN, maxY = vp.height - vp.bottomInset - MARGIN, maxX = vp.width - MARGIN;
  const cx = t.left + t.width / 2, cy = t.top + t.height / 2;
  const blockers = [grow(t, TARGET_PAD), ...protect.map((p) => grow(p, 4))];
  type Cand = { layout: Layout; cost: number; inside: boolean };
  const cands: Cand[] = [];
  const order: Placement[] = ['bottom', 'top', 'right', 'left'];
  order.forEach((p, pi) => {
    const horiz = p === 'left' || p === 'right';
    let ax: number, ay: number, ang: number;
    if (p === 'bottom') { ax = cx - ARROW / 2; ay = t.top + t.height + 4; ang = 90; }
    else if (p === 'top') { ax = cx - ARROW / 2; ay = t.top - 4 - ARROW; ang = 270; }
    else if (p === 'right') { ax = t.left + t.width + 4; ay = cy - ARROW / 2; ang = 0; }
    else { ax = t.left - 4 - ARROW; ay = cy - ARROW / 2; ang = 180; }
    ax = clamp(ax, 2, vp.width - ARROW - 2); ay = clamp(ay, vp.topInset + 2, vp.height - vp.bottomInset - ARROW - 2);
    const main = p === 'bottom' ? ay + ARROW + GAP - 8 : p === 'top' ? ay - GAP + 8 - bh : p === 'right' ? ax + ARROW + GAP - 8 : ax - GAP + 8 - bw;
    const cross = horiz ? [cy - bh / 2, t.top - 10, t.top + t.height - bh + 10, minY, maxY - bh] : [cx - bw / 2, t.left - 10, t.left + t.width - bw + 10, MARGIN, maxX - bw];
    cross.forEach((c, ci) => {
      let bx = horiz ? main : clamp(c, MARGIN, maxX - bw);
      let by = horiz ? clamp(c, minY, maxY - bh) : main;
      const inside = bx >= MARGIN - 0.5 && bx + bw <= maxX + 0.5 && by >= minY - 0.5 && by + bh <= maxY + 0.5;
      if (!inside) { bx = clamp(bx, MARGIN, maxX - bw); by = clamp(by, minY, maxY - bh); }
      const b = { left: bx, top: by, width: bw, height: bh };
      const attached=horiz?cy>=by+8&&cy<=by+bh-8:cx>=bx+8&&cx<=bx+bw-8;
      const arrowBox = { left: ax, top: ay, width: ARROW, height: ARROW };
      const hit = blockers.reduce((s, r) => s + overlapArea(b, r), 0) + overlapArea(b, arrowBox) * 0.5;
      const tail = horiz ? clamp(cy - by, 14, bh - 14) : clamp(cx - bx, 14, bw - 14);
      cands.push({ inside, cost: hit * 10 + (inside ? 0 : 1e5) + (attached?0:1e6) + pi * 3 + ci, layout: { placement: p, arrow: { x: ax, y: ay }, arrowAngle: ang, bubble: { x: bx, y: by }, tail, clean: inside && hit === 0&&attached } });
    });
  });
  cands.sort((a, b) => a.cost - b.cost);
  return cands[0].layout;
}

/** Point just beyond the nearest viewport edge. */
export function edgePoint(p: Point, vp: Viewport): Point {
  const d = [p.x, vp.width - p.x, p.y, vp.height - p.y];
  const i = d.indexOf(Math.min(...d));
  const off = ARROW + 16;
  return i === 0 ? { x: -off, y: p.y } : i === 1 ? { x: vp.width + off, y: p.y } : i === 2 ? { x: p.x, y: -off } : { x: p.x, y: vp.height + off };
}

/** Quadratic bezier with a sideways bow. */
export function curvePoint(from: Point, to: Point, t: number): Point {
  const dx = to.x - from.x, dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.min(120, len * 0.28);
  const c = { x: (from.x + to.x) / 2 - (dy / len) * bow, y: (from.y + to.y) / 2 + (dx / len) * bow };
  const u = 1 - t;
  return { x: u * u * from.x + 2 * u * t * c.x + t * t * to.x, y: u * u * from.y + 2 * u * t * c.y + t * t * to.y };
}

export function easeOut(t: number): number { return 1 - Math.pow(1 - t, 3); }
export function easeIn(t: number): number { return t * t * t; }

export function rectOf(el: Element): Rect {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

/** True when the rect sits fully inside the usable band. */
export function inView(r: Rect, vp: Viewport, extraBottom = 0) {
  return r.top >= vp.topInset && r.top + r.height <= vp.height - vp.bottomInset - extraBottom && r.left >= 0 && r.left + r.width <= vp.width;
}

const INTERACTIVE = 'button, a[href], input, textarea, select, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"])';

/** Rects of interactive siblings inside the closest [data-guide-protect] group. */
export function protectedRects(el: HTMLElement): Rect[] {
  const group = el.closest<HTMLElement>('[data-guide-protect]')??el.closest<HTMLElement>('.card,section,form,fieldset');
  if (!group) return [];
  const out: Rect[] = [];
  group.querySelectorAll<HTMLElement>(INTERACTIVE).forEach((n) => {
    if (n === el || el.contains(n) || n.contains(el) || !n.getClientRects().length) return;
    out.push(rectOf(n));
  });
  return out;
}
