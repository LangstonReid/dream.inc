export type Rect = { top: number; left: number; width: number; height: number };
export type Placement = 'right' | 'left' | 'bottom' | 'top';
export type Point = { x: number; y: number };

export type Viewport = { width: number; height: number; offsetTop: number; offsetLeft: number; topInset: number; bottomInset: number };

export const ARROW = 24;
const GAP = 18;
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
  // Mobile app headers sit immediately below the demo bar and also obscure page content.
  document.querySelectorAll<HTMLElement>('.demo-shell header').forEach((header) => {
    const r = header.getBoundingClientRect(), position = getComputedStyle(header).position;
    if (r.height > 0 && (position === 'sticky' || position === 'fixed') && r.top <= topInset + 8) {
      topInset = Math.max(topInset, r.bottom);
    }
  });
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

export type Layout = { placement: Placement; arrow: Point; arrowAngle: number; bubble: Point; tail: number; clean: boolean; cardClear: boolean; tip:Point };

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

/** Attachment is a constraint, never a score. Move along target edges and flip sides to reduce covered content. */
export function computeLayout(t: Rect, bw: number, bh: number, vp: Viewport, protect: Rect[] = [], occ?: Occupancy): Layout {
  const minY=vp.topInset+MARGIN,maxY=vp.height-vp.bottomInset-MARGIN,maxX=vp.width-MARGIN;
  const visible=clipRect(t,vp),target=grow(t,TARGET_PAD);
  // The guide itself can scroll on short screens. Page content is never padded, hidden or collapsed.
  bw=Math.min(bw,vp.width-MARGIN*2);bh=Math.min(bh,Math.max(64,(maxY-minY)/2-40));
  const candidates:{score:number[];layout:Layout}[]=[];
  const consider=(tip:Point,side:Placement,cross:number,inward:boolean)=>{
    const vertical=side==='top'||side==='bottom';
    const b:Rect={
      left:vertical?clamp(tip.x-cross,MARGIN,maxX-bw):side==='right'?tip.x+GAP:tip.x-GAP-bw,
      top:vertical?(side==='bottom'?tip.y+GAP:tip.y-GAP-bh):clamp(tip.y-cross,minY,maxY-bh),
      width:bw,height:bh,
    };
    if(b.left<MARGIN-0.1||b.top<minY-0.1||b.left+bw>maxX+0.1||b.top+bh>maxY+0.1)return;
    const tipOffset=ARROW*2/18;
    const offset:Point=side==='bottom'?{x:12,y:tipOffset}:side==='top'?{x:12,y:ARROW-tipOffset}:side==='right'?{x:tipOffset,y:12}:{x:ARROW-tipOffset,y:12};
    const arrow={x:tip.x-offset.x,y:tip.y-offset.y};
    if(arrow.x<0||arrow.y<vp.topInset||arrow.x+ARROW>vp.width||arrow.y+ARROW>vp.height-vp.bottomInset)return;
    const targetHit=overlapArea(b,target),cardHit=occ?.card?overlapArea(b,occ.card):0;
    const textHit=occ?.text.reduce((sum,r)=>sum+overlapArea(b,r),0)??0;
    const controls=occ?.controls.reduce((sum,r)=>sum+overlapArea(b,r),0)??0;
    const protectedHit=protect.reduce((sum,r)=>sum+overlapArea(b,grow(r,3)),0);
    candidates.push({
      score:[targetHit>0?1:0,targetHit,protectedHit>0?1:0,protectedHit,controls>0?1:0,controls,textHit,cardHit,inward?1:0,
        Math.hypot(tip.x-(t.left+t.width/2),tip.y-(t.top+t.height/2))],
      layout:{placement:side,arrow,arrowAngle:side==='bottom'?90:side==='top'?270:side==='right'?0:180,
        bubble:{x:b.left,y:b.top},tail:vertical?clamp(tip.x-b.left,12,bw-12):clamp(tip.y-b.top,12,bh-12),
        tip,clean:targetHit===0,cardClear:cardHit===0},
    });
  };
  const fractions=[0,0.15,0.3,0.5,0.7,0.85,1];
  for(const fraction of fractions){
    const x=clamp(visible.left+visible.width*fraction,24,vp.width-24);
    const y=clamp(visible.top+visible.height*fraction,vp.topInset+24,vp.height-vp.bottomInset-24);
    for(const cross of [12,bw/2,bw-12]){
      consider({x,y:visible.top-6},'top',cross,false);
      consider({x,y:visible.top+6},'bottom',cross,true);
      consider({x,y:visible.top+visible.height+6},'bottom',cross,false);
      consider({x,y:visible.top+visible.height-6},'top',cross,true);
    }
    for(const cross of [12,bh/2,bh-12]){
      consider({x:visible.left-6,y},'left',cross,false);
      consider({x:visible.left+6,y},'right',cross,true);
      consider({x:visible.left+visible.width+6,y},'right',cross,false);
      consider({x:visible.left+visible.width-6,y},'left',cross,true);
    }
  }
  candidates.sort((a,b)=>{
    for(let i=0;i<a.score.length;i++)if(Math.abs(a.score[i]-b.score[i])>0.1)return a.score[i]-b.score[i];
    return 0;
  });
  if(!candidates.length)throw new Error('No attached guide placement fits the usable viewport.');
  return candidates[0].layout;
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
