export type Rect = { top: number; left: number; width: number; height: number };
export type Placement = 'right' | 'left' | 'bottom' | 'top';
export type Point = { x: number; y: number };

export type Viewport = { width: number; height: number; offsetTop: number; offsetLeft: number; topInset: number };

export function readViewport(): Viewport {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  const width = vv?.width ?? window.innerWidth;
  const height = vv?.height ?? window.innerHeight;
  const bar = document.querySelector<HTMLElement>('.demo-bar');
  const topInset = bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
  return { width, height, offsetTop: vv?.offsetTop ?? 0, offsetLeft: vv?.offsetLeft ?? 0, topInset };
}

const GAP = 14;
const ARROW = 18;
const MARGIN = 8;

export type Layout = { placement: Placement; arrow: Point; arrowAngle: number; bubble: Point; tail: number };

function overlaps(a: Rect, b: Rect) {
  return a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top;
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.max(lo, v) === v ? v : lo));

/** Picks a placement where the arrow and bubble fit in view and never cover the target. */
export function computeLayout(t: Rect, bw: number, bh: number, vp: Viewport): Layout {
  const minY = vp.topInset + MARGIN, maxY = vp.height - MARGIN, maxX = vp.width - MARGIN;
  const cx = t.left + t.width / 2, cy = t.top + t.height / 2;
  const order: Placement[] = ['right', 'left', 'bottom', 'top'];
  const candidates = order.map((p) => {
    let ax = 0, ay = 0, ang = 0, bx = 0, by = 0;
    if (p === 'right') { ax = t.left + t.width + 4; ay = cy - ARROW / 2; ang = 0; bx = ax + ARROW + GAP - 6; by = cy - bh / 2; }
    if (p === 'left') { ax = t.left - 4 - ARROW; ay = cy - ARROW / 2; ang = 180; bx = ax - GAP + 6 - bw; by = cy - bh / 2; }
    if (p === 'bottom') { ax = cx - ARROW / 2; ay = t.top + t.height + 4; ang = 90; by = ay + ARROW + GAP - 6; bx = cx - bw / 2; }
    if (p === 'top') { ax = cx - ARROW / 2; ay = t.top - 4 - ARROW; ang = 270; by = ay - GAP + 6 - bh; bx = cx - bw / 2; }
    const horiz = p === 'left' || p === 'right';
    const fits = horiz ? bx >= MARGIN && bx + bw <= maxX : by >= minY && by + bh <= maxY;
    if (horiz) by = clamp(by, minY, Math.max(minY, maxY - bh)); else bx = clamp(bx, MARGIN, Math.max(MARGIN, maxX - bw));
    const covers = overlaps({ left: bx, top: by, width: bw, height: bh }, t);
    const tail = horiz ? clamp(cy - by, 14, bh - 14) : clamp(cx - bx, 14, bw - 14);
    return { p, fits: fits && !covers, layout: { placement: p, arrow: { x: ax, y: ay }, arrowAngle: ang, bubble: { x: bx, y: by }, tail } };
  });
  return (candidates.find((c) => c.fits) ?? candidates.find((c) => c.p === 'bottom')!).layout;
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

export function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function rectOf(el: Element): Rect {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

export function inView(r: Rect, vp: Viewport) {
  return r.top >= vp.topInset && r.top + r.height <= vp.height && r.left >= 0 && r.left + r.width <= vp.width;
}
