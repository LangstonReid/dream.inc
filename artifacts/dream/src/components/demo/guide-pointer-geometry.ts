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

export type Layout = { placement: Placement; arrow: Point; arrowAngle: number; bubble: Point; tail: number; clean: boolean; detached?: boolean; cardClear?: boolean; connector?: Connector | null };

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

export type Occupancy = { text: Rect[]; controls: Rect[]; card: Rect | null; main: Rect | null };
export type Connector = { from: Point; to: Point; ctrl: Point };

const CARD_SEL = '.card, .card-flat, section, form, fieldset, article';
const CONTROL_SEL = 'button, a[href], input, textarea, select, [role="button"], [role="link"], [role="tab"], [role="checkbox"], [tabindex]:not([tabindex="-1"])';

/** Nearest explanatory card for the target: explicit override first, then common containers. */
export function cardOf(el: HTMLElement): HTMLElement | null {
  return el.closest<HTMLElement>('[data-guide-card]') ?? el.parentElement?.closest<HTMLElement>(CARD_SEL) ?? null;
}

/** Visible text line boxes and interactive rects inside the viewport, excluding guide layers. Not cheap: call on settle, scroll and resize, not per frame. */
export function collectOccupancy(el: HTMLElement | null, vp: Viewport): Occupancy {
  const view: Rect = { left: 0, top: vp.topInset, width: vp.width, height: vp.height - vp.topInset - vp.bottomInset };
  const visible = (r: Rect) => r.width > 1 && r.height > 1 && overlapArea(r, view) > 0;
  const skip = (n: Element | null) => !!n?.closest('.gp-layer, .demo-bar, [aria-hidden="true"]');
  const text: Rect[] = [];
  const controls: Rect[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (!n.nodeValue || !n.nodeValue.trim() || skip(n.parentElement) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const range = document.createRange();
  let count = 0;
  for (let n = walker.nextNode(); n && count < 1800; n = walker.nextNode(), count++) {
    const pr = n.parentElement?.getBoundingClientRect();
    if (!pr || pr.bottom < view.top || pr.top > view.top + view.height) continue;
    range.selectNodeContents(n);
    for (const r of Array.from(range.getClientRects())) {
      const rr = { left: r.left, top: r.top, width: r.width, height: r.height };
      if (visible(rr)) text.push(rr);
    }
  }
  document.querySelectorAll<HTMLElement>(CONTROL_SEL).forEach((c) => {
    if (skip(c)) return;
    const r = rectOf(c);
    if (visible(r)) controls.push(r);
  });
  const card = el ? cardOf(el) : null;
  const main = el?.closest<HTMLElement>('main') ?? document.querySelector<HTMLElement>('main');
  return { text, controls, card: card ? rectOf(card) : null, main: main ? rectOf(main) : null };
}

function arrowFor(t: Rect, side: Placement, vp: Viewport) {
  const cx = t.left + t.width / 2, cy = t.top + t.height / 2;
  let ax: number, ay: number, ang: number;
  if (side === 'bottom') { ax = cx - ARROW / 2; ay = t.top + t.height + 3; ang = 90; }
  else if (side === 'top') { ax = cx - ARROW / 2; ay = t.top - 3 - ARROW; ang = 270; }
  else if (side === 'right') { ax = t.left + t.width + 3; ay = cy - ARROW / 2; ang = 0; }
  else { ax = t.left - 3 - ARROW; ay = cy - ARROW / 2; ang = 180; }
  ax = clamp(ax, 2, vp.width - ARROW - 2); ay = clamp(ay, vp.topInset + 2, vp.height - vp.bottomInset - ARROW - 2);
  const tail: Point = side === 'right' ? { x: ax + ARROW, y: ay + ARROW / 2 } : side === 'left' ? { x: ax, y: ay + ARROW / 2 } : side === 'bottom' ? { x: ax + ARROW / 2, y: ay + ARROW } : { x: ax + ARROW / 2, y: ay };
  return { arrow: { x: ax, y: ay }, ang, tail };
}

function sideToward(t: Rect, b: Rect): Placement {
  const dx = (b.left + b.width / 2) - (t.left + t.width / 2), dy = (b.top + b.height / 2) - (t.top + t.height / 2);
  if (b.top >= t.top + t.height - 2) return 'bottom';
  if (b.top + b.height <= t.top + 2) return 'top';
  if (b.left >= t.left + t.width - 2) return 'right';
  if (b.left + b.width <= t.left + 2) return 'left';
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'bottom' : 'top';
}

/** Conservative curve subdivision: a rejected bounding box may be clear, but a crossing is never accepted. */
export function connectorHits(c:Connector,controls:Rect[],depth=0):boolean {
  const bounds={left:Math.min(c.from.x,c.ctrl.x,c.to.x)-2,top:Math.min(c.from.y,c.ctrl.y,c.to.y)-2,
    width:Math.max(c.from.x,c.ctrl.x,c.to.x)-Math.min(c.from.x,c.ctrl.x,c.to.x)+4,height:Math.max(c.from.y,c.ctrl.y,c.to.y)-Math.min(c.from.y,c.ctrl.y,c.to.y)+4};
  const nearby=controls.filter(r=>overlapArea(bounds,r)>0);
  if(!nearby.length)return false;
  if(depth>=9)return true;
  const a={x:(c.from.x+c.ctrl.x)/2,y:(c.from.y+c.ctrl.y)/2},b={x:(c.ctrl.x+c.to.x)/2,y:(c.ctrl.y+c.to.y)/2};
  const middle={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  return connectorHits({from:c.from,ctrl:a,to:middle},nearby,depth+1)||connectorHits({from:middle,ctrl:b,to:c.to},nearby,depth+1);
}

/**
 * Protect the target and controls, then favour text-free positions within 220px.
 * Empty space inside a card is preferable to a distant gutter with a crossing connector.
 */
export function computeLayout(t: Rect, bw: number, bh: number, vp: Viewport, protect: Rect[] = [], occ?: Occupancy): Layout {
  const minY = vp.topInset + MARGIN, maxY = vp.height - vp.bottomInset - MARGIN, maxX = vp.width - MARGIN;
  const cx = t.left + t.width / 2, cy = t.top + t.height / 2;
  const tPad = grow(t, TARGET_PAD);
  const card = occ?.card??null;
  const area = occ?.main ?? card;
  const xs = new Set<number>(), ys = new Set<number>();
  const pos: { bx: number; by: number; kind: string }[] = [];
  const push = (bx: number, by: number, kind: string) => pos.push({ bx: clamp(bx, MARGIN, maxX - bw), by: clamp(by, minY, maxY - bh), kind });
  // Attached around the target.
  const crossX = [cx - bw / 2, t.left - 10, t.left + t.width - bw + 10];
  const crossY = [cy - bh / 2, t.top - 10, t.top + t.height - bh + 10];
  crossX.forEach((x) => { push(x, t.top + t.height + ARROW + GAP, 'attached'); push(x, t.top - ARROW - GAP - bh, 'attached'); });
  crossY.forEach((y) => { push(t.left + t.width + ARROW + GAP, y, 'attached'); push(t.left - ARROW - GAP - bw, y, 'attached'); });
  // Outside the own card and inside page gutters.
  const heights = [cy - bh / 2, t.top, t.top + t.height - bh, minY, (minY + maxY - bh) / 2, maxY - bh];
  [card, area].forEach((c) => {
    if (!c) return;
    xs.add(c.left - 20 - bw); xs.add(c.left + c.width + 20);
    ys.add(c.top - 16 - bh); ys.add(c.top + c.height + 16);
  });
  xs.add(MARGIN); xs.add(maxX - bw);
  xs.forEach((x) => heights.forEach((y) => push(x, y, 'gutter')));
  ys.forEach((y) => crossX.concat([MARGIN, maxX - bw]).forEach((x) => push(x, y, 'gutter')));
  // Search nearby whitespace as well as the old attached/card/gutter anchors.
  for(let dx=-216;dx<=216;dx+=54)for(let dy=-216;dy<=216;dy+=54){
    push(cx-bw/2+dx,cy-bh/2+dy,'nearby');
  }

  let best: { score: number[]; layout: Layout } | null = null;
  for (const p of pos) {
    const b: Rect = { left: p.bx, top: p.by, width: bw, height: bh };
    const tHit = overlapArea(b, tPad);
    const side = sideToward(t, b);
    const a = arrowFor(t, side, vp);
    const aHit = overlapArea(b, { left: a.arrow.x, top: a.arrow.y, width: ARROW, height: ARROW });
    const cardHit = card ? overlapArea(b, card) : 0;
    let textHit = 0, ctlHit = 0, protHit = 0;
    occ?.text.forEach((r) => { textHit += overlapArea(b, r); });
    occ?.controls.forEach((r) => { ctlHit += overlapArea(b, r); });
    protect.forEach((r) => { protHit += overlapArea(b, grow(r, 4)); });
    const near: Point = { x: clamp(a.tail.x, b.left, b.left + bw), y: clamp(a.tail.y, b.top, b.top + bh) };
    const dist = Math.hypot(near.x - a.tail.x, near.y - a.tail.y);
    const detached=dist>GAP+6;
    const straight={x:(a.tail.x+near.x)/2,y:(a.tail.y+near.y)/2};
    const curves=[straight,{x:a.tail.x,y:near.y},{x:near.x,y:a.tail.y}].map(ctrl=>({from:a.tail,to:near,ctrl}));
    const connector=detached?curves.find(c=>!connectorHits(c,occ?.controls??protect))??null:null;
    const score=[tHit>0?1:0,tHit,ctlHit>0||protHit>0?1:0,ctlHit+protHit,aHit,detached&&!connector?1:0,
      textHit>0?1:0,dist>220?1:0,textHit,cardHit>0?1:0,dist,p.kind==='attached'?0:1];
    if(best){
      const difference=score.findIndex((value,index)=>Math.abs(value-best!.score[index])>0.1);
      if(difference<0||score[difference]>=best.score[difference])continue;
    }
    const horiz = side === 'left' || side === 'right';
    const tail = horiz ? clamp(cy - b.top, 14, bh - 14) : clamp(cx - b.left, 14, bw - 14);
    best = { score, layout: {
      placement: side, arrow: a.arrow, arrowAngle: a.ang, bubble: { x: b.left, y: b.top }, tail,
      clean: tHit === 0, detached, cardClear: cardHit === 0, connector,
    } };
  }
  return best!.layout;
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
