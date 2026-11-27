import { CURSOR_H, CURSOR_W, HOTSPOT, rectOf, type Point, type Rect, type Viewport } from './walkthrough-geometry';
import { markRects } from './walkthrough-highlight';

const area = (a: Rect, b: Rect) => Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left))
  * Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));

/** Read painted text and controls across the page, including neighbours of the marked entry. */
function obstacles(vp: Viewport): Rect[] {
  const out: Rect[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode, p = n.parentElement;
    if (!p || !n.textContent?.trim() || p.closest('.wt-layer,script,style,.sr-only,[hidden],[aria-hidden="true"]')) continue;
    const b = p.getBoundingClientRect(), cs = getComputedStyle(p);
    if (!b.width || !b.height || b.bottom < vp.topInset || b.top > vp.height || cs.visibility === 'hidden' || cs.display === 'none') continue;
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      const left = Math.max(b.left, r.left), top = Math.max(b.top, r.top);
      const right = Math.min(b.right, r.right), bottom = Math.min(b.bottom, r.bottom);
      if (right > left && bottom > top) out.push({ left: left - 3, top: top - 3, width: right - left + 6, height: bottom - top + 6 });
    }
  }
  document.querySelectorAll<HTMLElement>('button,a,input,textarea,select,[role="button"],.wt-widget').forEach(el => {
    if (el.closest('.wt-layer') && !el.matches('.wt-widget')) return;
    const r = el.getBoundingClientRect();
    if (r.width && r.height && r.bottom >= vp.topInset && r.top <= vp.height) out.push({ left: r.left - 3, top: r.top - 3, width: r.width + 6, height: r.height + 6 });
  });
  return out;
}

/** Nearest empty resting place. The tip stays at the section edge; the body may hang into its gutter. */
export function clearRestPoint(target: HTMLElement, section: HTMLElement, vp: Viewport, match?: string): Point {
  const s = rectOf(section), t = rectOf(target);
  const lines = markRects(target, match, 0);
  const last = lines.at(-1);
  const near = last ? { x: last.left + last.width, y: last.top + last.height } : { x: t.left + t.width, y: t.top + t.height };
  const left = Math.max(8, s.left - 6), right = Math.min(vp.width - CURSOR_W - 8, s.left + s.width + 6);
  const top = Math.max(vp.topInset + 8, s.top - 6), bottom = Math.min(vp.height - vp.bottomInset - CURSOR_H - 8, s.top + s.height + 6);
  const blocked = obstacles(vp);
  let best: Point = { x: Math.max(left, right), y: Math.max(top, Math.min(bottom, near.y)) }, score = Infinity;
  const candidate = (x: number, y: number) => {
    if (x < left || x > right || y < top || y > bottom) return;
    const box = { left: x - HOTSPOT.x - 3, top: y - HOTSPOT.y - 3, width: CURSOR_W + 6, height: CURSOR_H + 6 };
    const covered = blocked.reduce((n, r) => n + area(box, r), 0);
    const cost = covered * 1e7 + Math.hypot(x - near.x, y - near.y);
    if (cost < score) { score = cost; best = { x, y }; }
  };
  for (const line of lines) {
    for (const y of [line.top, line.top + line.height, line.top - CURSOR_H - 8]) {
      candidate(line.left + line.width + 8, y);
      candidate(line.left - CURSOR_W - 10, y);
      candidate(right, y); candidate(left, y);
    }
  }
  for (let y = top; y <= bottom; y += 8) { candidate(left, y); candidate(right, y); }
  for (let x = left; x <= right; x += 8) { candidate(x, top); candidate(x, bottom); }
  // Interior whitespace is useful for tall cards; edges alone are not always clear.
  for (let y = top; y <= bottom; y += 24) for (let x = left; x <= right; x += 24) candidate(x, y);
  return best;
}
