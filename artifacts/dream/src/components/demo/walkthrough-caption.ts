import { CURSOR_H, CURSOR_W, CURSOR_SCALE, HOTSPOT, type Point, type Rect, type Viewport } from './walkthrough-geometry';

export type CaptionPlan = { tip: Point; tail: Point; angle: number; box: Rect; side: string; clear: boolean };
export const TAIL: Point = { x: 23 * CURSOR_SCALE, y: 51 * CURSOR_SCALE };
export const CAPTION_GAP = 14;
export const intersect = (a: Rect, b: Rect) => Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left))
  * Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));
const rotate = (p: Point, angle: number): Point => {
  const a = angle * Math.PI / 180;
  return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) };
};
const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });

/** Actual text line boxes, not whole paragraphs containing empty space. */
export function readableRects(root: Element): Rect[] {
  const out: Rect[] = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode, p = n.parentElement;
    if (!p || !n.textContent?.trim() || p.closest('.wt-layer,script,style,.sr-only,[hidden],[aria-hidden="true"]')) continue;
    const bound = p.getBoundingClientRect(), style = getComputedStyle(p);
    if (!bound.width || !bound.height || style.visibility === 'hidden') continue;
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      const left = Math.max(r.left, bound.left), top = Math.max(r.top, bound.top);
      const right = Math.min(r.right, bound.right), bottom = Math.min(r.bottom, bound.bottom);
      if (right > left && bottom > top) out.push({ left: left - 1, top: top - 1, width: right - left + 2, height: bottom - top + 2 });
    }
  }
  root.querySelectorAll('button,a,input,textarea,select,[role="button"]').forEach(el => {
    if (el.closest('.wt-layer,[hidden],[aria-hidden="true"]')) return;
    const r = el.getBoundingClientRect();
    if (r.width && r.height) out.push({ left: r.left, top: r.top, width: r.width, height: r.height });
  });
  return out;
}

export function cursorBounds(tip: Point, angle: number): Rect {
  const corners = [[0, 0], [CURSOR_W, 0], [0, CURSOR_H], [CURSOR_W, CURSOR_H]].map(([x, y]) =>
    plus(tip, rotate({ x: x - HOTSPOT.x, y: y - HOTSPOT.y }, angle)));
  const left = Math.min(...corners.map(p => p.x)), top = Math.min(...corners.map(p => p.y));
  return { left, top, width: Math.max(...corners.map(p => p.x)) - left, height: Math.max(...corners.map(p => p.y)) - top };
}

/** Solve the cursor edge, orientation and caption together. Never clamp a detached caption. */
export function captionPlan(target: Rect, section: Rect, vp: Viewport, size: { w: number; h: number }, phrases: Rect[] = [], occupied?: Rect[], cardArea?: Rect): CaptionPlan | null {
  const readable = occupied ?? readableRects(document.body);
  const inside = readable.filter(r => intersect(r, section) > 0);
  const outside = readable.filter(r => !intersect(r, section));
  const viewport = { left: 16, top: vp.topInset + 16, right: vp.width - 16, bottom: vp.height - Math.max(16, vp.bottomInset + 16) };
  const fits = (r: Rect) => r.left >= viewport.left && r.top >= viewport.top && r.left + r.width <= viewport.right && r.top + r.height <= viewport.bottom;
  const points: { tip: Point; side: string; angles: number[] }[] = [];
  const xs = new Set([target.left, target.left + target.width / 2, target.left + target.width]);
  const ys = new Set([target.top, target.top + target.height / 2, target.top + target.height]);
  for (let x = target.left; x <= target.left + target.width; x += 12) xs.add(x);
  for (let y = target.top; y <= target.top + target.height; y += 12) ys.add(y);
  for (const x of xs) {
    points.push({ tip: { x, y: target.top + target.height + 1 }, side: 'bottom', angles: [0, 90] });
    points.push({ tip: { x, y: target.top - 1 }, side: 'top', angles: [270, 180] });
  }
  for (const y of ys) {
    points.push({ tip: { x: target.left + target.width + 1, y }, side: 'right', angles: [0, 270] });
    points.push({ tip: { x: target.left - 1, y }, side: 'left', angles: [90, 180] });
  }
  let best: CaptionPlan | null = null, score = Infinity;
  for (const p of points) for (const angle of p.angles) {
    const vector = rotate(TAIL, angle), len = Math.hypot(vector.x, vector.y);
    const tail = plus(p.tip, vector);
    const corner = plus(tail, { x: CAPTION_GAP * vector.x / len, y: CAPTION_GAP * vector.y / len });
    const box = { left: corner.x - (vector.x < 0 ? size.w : 0), top: corner.y - (vector.y < 0 ? size.h : 0), width: size.w, height: size.h };
    if (cardArea && (box.left < cardArea.left || box.top < cardArea.top || box.left + box.width > cardArea.left + cardArea.width || box.top + box.height > cardArea.top + cardArea.height)) continue;
    const cursor = cursorBounds(p.tip, angle);
    if (!fits(box) || !fits(cursor) || intersect(box, target) > 0.1 || phrases.some(r => intersect(box, r) > 0.1)) continue;
    const protectedOverlap = inside.reduce((n, r) => n + intersect(box, r), 0);
    if (protectedOverlap > 0.1) continue;
    const bodyText = inside.concat(outside).reduce((n, r) => n + intersect(cursor, r), 0);
    const outsideText = outside.reduce((n, r) => n + intersect(box, r), 0);
    const ringOverlap = intersect(box, section);
    const distance = Math.hypot(p.tip.x - (target.left + target.width / 2), p.tip.y - (target.top + target.height / 2));
    const s = bodyText * 10000 + ringOverlap * 10 + outsideText + distance * .05 + (angle === 0 ? 0 : 1);
    if (s < score) { score = s; best = { tip: p.tip, tail, angle, box, side: `${p.side}-${angle}`, clear: bodyText < 1 }; }
  }
  return best;
}
