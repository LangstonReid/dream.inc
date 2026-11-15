import { useState } from 'react';
import type { CommunityMetrics } from '@/lib/community-analytics';
import { cn } from '@/lib/utils';

/** Up to 4 integer gridlines from 0..max. */
export function ticks(max: number) {
  if (max <= 0) return [0];
  const step = Math.max(1, Math.ceil(max / 3));
  const out: number[] = [];
  for (let v = 0; v <= max + step - 1 && out.length < 4; v += step) out.push(v);
  return out;
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

export function Funnel({ stages, primary, openKey, onOpen }: { stages: CommunityMetrics['stages']; primary: string; openKey: string | null; onOpen?: (key: string) => void }) {
  const first = stages[0]?.count ?? 0;
  const main = stages.slice(0, 5);
  const extra = stages[5];
  const row = (s: CommunityMetrics['stages'][number], i: number, isExtra = false) => (
    <li key={s.key}>
      <button
        type="button"
        disabled={!onOpen}
        onClick={() => onOpen?.(s.key)}
        aria-expanded={openKey === s.key}
        className={cn('group grid w-full grid-cols-1 gap-1.5 rounded-xl px-2 py-2 text-left transition-colors sm:grid-cols-[200px_1fr] sm:items-center sm:gap-4', onOpen && 'hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-accent', openKey === s.key && 'bg-paper-2')}
        data-testid={`bar-stage-${s.key}`}
      >
        <span className="flex items-baseline justify-between gap-2 text-[14px] text-ink-2 sm:block">
          <span>{s.label}</span>
          <span className="font-mono text-[12px] text-ink-muted sm:hidden">{s.count} · {pct(s.count, first)}%</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="relative h-7 flex-1 overflow-hidden rounded-md bg-paper-3">
            <span className="absolute inset-y-0 left-0 origin-left rounded-md transition-transform duration-500" style={{ width: `${Math.max(first ? (s.count / first) * 100 : 0, s.count ? 2 : 0)}%`, background: primary, opacity: isExtra ? 0.9 : 1 - i * 0.15 }} />
          </span>
          <span className="hidden w-[92px] shrink-0 text-right font-mono text-[13px] tabular-nums text-ink sm:block">{s.count} <span className="text-ink-muted">· {pct(s.count, first)}%</span></span>
        </span>
      </button>
    </li>
  );
  return (
    <div>
      <ol className="flex flex-col gap-0.5" aria-label="Steps people took">{main.map((s, i) => row(s, i))}</ol>
      {extra && <><hr className="my-2 border-line" /><ol>{row(extra, 0, true)}</ol></>}
      {onOpen && <p className="caption mt-2 px-2">Select a step to see who is there. Percentages are out of everyone who joined.</p>}
    </div>
  );
}

export function StatusStrip({ items, primary }: { items: { label: string; count: number }[]; primary: string }) {
  const total = items.reduce((n, i) => n + i.count, 0);
  if (!total) return <p className="text-[14px] text-ink-muted">No dreams have been shared in this period yet.</p>;
  const ops = [0.25, 0.6, 1];
  return (
    <div>
      <div className="flex h-4 overflow-hidden rounded-full bg-paper-3" role="img" aria-label={items.map((i) => `${i.label}: ${i.count}`).join(', ')}>
        {items.map((i, k) => i.count ? <span key={i.label} style={{ flexGrow: i.count, background: primary, opacity: ops[k] }} className="border-r-2 border-card-surface last:border-0" /> : null)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-2">
        {items.map((i, k) => <li key={i.label} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: primary, opacity: ops[k] }} />{i.label} <span className="font-mono">{i.count}</span></li>)}
      </ul>
    </div>
  );
}

export function PairedBars({ rows, primary, accent }: { rows: CommunityMetrics['categories']; primary: string; accent: string }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.wanted, r.offered]));
  return (
    <div>
      <div className="mb-2 grid grid-cols-[1fr_auto_1fr] gap-3 text-[12px] text-ink-muted">
        <span className="flex items-center justify-end gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: accent }} />Wanted</span>
        <span className="w-[120px] sm:w-[200px]" />
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: primary }} />Offered</span>
      </div>
      <ul className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3" aria-label={`${r.label}: ${r.wanted} wanted, ${r.offered} offered`}>
            <span className="flex items-center justify-end gap-2">
              <span className="font-mono text-[12px] tabular-nums text-ink-muted">{r.wanted}</span>
              <span className="h-5 rounded-l-md" style={{ width: `${(r.wanted / max) * 100}%`, background: accent, opacity: 0.85 }} />
            </span>
            <span className="w-[120px] text-center text-[12px] leading-tight text-ink-2 sm:w-[200px] sm:text-[13px]">{r.label}</span>
            <span className="flex items-center gap-2">
              <span className="h-5 rounded-r-md" style={{ width: `${(r.offered / max) * 100}%`, background: primary }} />
              <span className="font-mono text-[12px] tabular-nums text-ink-muted">{r.offered}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ThemeBars({ themes, color, limit, quote }: { themes: CommunityMetrics['dreamThemes']; color: string; limit: number; quote: boolean }) {
  const max = Math.max(1, ...themes.map((t) => t.count));
  return (
    <ol className="flex flex-col gap-4">
      {themes.slice(0, limit).map((t, i) => (
        <li key={t.label}>
          <div className="flex items-baseline gap-3">
            <span className="w-5 font-mono text-[12px] text-ink-muted">{i + 1}</span>
            <span className="flex-1 text-[15px] text-ink">{t.label}</span>
            <span className="font-mono text-[13px] tabular-nums text-ink-2">{t.count}</span>
          </div>
          <div className="ml-8 mt-1.5 h-1.5 rounded-full bg-paper-3"><div className="h-full rounded-full" style={{ width: `${(t.count / max) * 100}%`, background: color }} /></div>
          {quote && t.examples[0] && <p className="ml-8 mt-2 font-serif text-[15px] italic leading-snug text-ink-2">"{t.examples[0].text}" <span className="not-italic font-sans text-[12px] text-ink-muted">{t.examples[0].name}</span></p>}
        </li>
      ))}
    </ol>
  );
}

export function ActivityChart({ rows, night, anchor, primary, accent, markers = [] }: { rows: CommunityMetrics['activity']; night: boolean; anchor?: string; primary: string; accent: string; markers?: { at: string; label: string }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 200, L = 28, B = 24, T = 8;
  const a = night ? rows.map((r) => r.people) : rows.map((r) => r.matches);
  const b = night ? rows.map((r) => r.matches) : rows.map((r) => r.messages);
  const max = Math.max(1, ...a, ...b);
  const tk = ticks(max);
  const top = tk.at(-1)! || 1;
  const n = rows.length;
  const x = (i: number) => L + (n <= 1 ? 0 : (i / (n - 1)) * (W - L - 8));
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const area = (vals: number[]) => `M${x(0)},${y(0)} ` + vals.map((v, i) => `L${x(i)},${y(v)}`).join(' ') + ` L${x(n - 1)},${y(0)} Z`;
  const anchorT = anchor ? Date.parse(anchor) : NaN;
  const t0 = Date.parse(rows[0]?.at ?? ''), tN = Date.parse(rows.at(-1)?.at ?? '');
  const span = n > 1 ? (tN - t0) / (n - 1) : 1;
  const markerIdx = Number.isFinite(anchorT) && anchorT >= t0 && anchorT <= tN + span ? (anchorT - t0) / span : null;
  const labelEvery = Math.ceil(n / 7);
  const names = night ? ['New people', 'New matches'] : ['New matches', 'Messages sent'];
  const colors = night ? [accent, primary] : [accent, primary];
  const bw = (W - L - 8) / n * 0.36;
  return (
    <figure>
      <div className="mb-3 flex gap-5 text-[12px] text-ink-muted">
        {names.map((nm, i) => <span key={nm} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: colors[i], opacity: 0.6 }} />{nm}</span>)}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${names[0]} and ${names[1]} over time`} onMouseLeave={() => setHover(null)}>
        {tk.map((v) => <g key={v}><line x1={L} x2={W - 4} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="var(--ink-muted)" fontFamily="IBM Plex Mono">{v}</text></g>)}
        {night ? rows.map((_, i) => {
          const cx = L + ((i + 0.5) / n) * (W - L - 8);
          return <g key={i}><rect x={cx - bw} y={y(a[i])} width={bw} height={y(0) - y(a[i])} fill={colors[0]} opacity={0.6} /><rect x={cx} y={y(b[i])} width={bw} height={y(0) - y(b[i])} fill={colors[1]} opacity={0.6} /></g>;
        }) : <>
          <path d={area(a)} fill={colors[0]} opacity={0.6} />
          <path d={area(b)} fill={colors[1]} opacity={0.6} />
        </>}
        {!night && markerIdx !== null && <g><line x1={L + (markerIdx / Math.max(1, n - 1)) * (W - L - 8)} x2={L + (markerIdx / Math.max(1, n - 1)) * (W - L - 8)} y1={T} y2={y(0)} stroke="var(--ink)" strokeDasharray="3 3" /><text x={L + (markerIdx / Math.max(1, n - 1)) * (W - L - 8) + 4} y={T + 10} fontSize="11" fill="var(--ink)">Event</text></g>}
        {!night && markers.map((marker, index) => {
          const time = Date.parse(marker.at);
          if (time < t0 || time > tN + span) return null;
          const position = Math.min(W - 8, L + (time - t0) / Math.max(1, tN - t0) * (W - L - 8));
          return <g key={marker.at + marker.label}><title>{marker.label}</title><line x1={position} x2={position} y1={T} y2={y(0)} stroke="var(--ink-muted)" strokeDasharray="3 3" /><text x={position + 3} y={T + 10 + index % 3 * 13} fontSize="9" fill="var(--ink-muted)">{marker.label.slice(0, 20)}</text></g>;
        })}
        {rows.map((r, i) => {
          const cx = night ? L + ((i + 0.5) / n) * (W - L - 8) : x(i);
          return <g key={r.at}>
            {i % labelEvery === 0 && <text x={cx} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--ink-muted)">{r.label}</text>}
            <rect x={cx - (W - L) / n / 2} y={T} width={(W - L) / n} height={H - T - B} fill="transparent" tabIndex={0} role="button" aria-label={`${r.label}: ${a[i]} ${names[0]}, ${b[i]} ${names[1]}`} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setHover(i); } }} />
          </g>;
        })}
      </svg>
      <p className="caption mt-1 min-h-[20px]" aria-live="polite">{hover !== null ? `${rows[hover].label}: ${a[hover]} ${names[0].toLowerCase()}, ${b[hover]} ${names[1].toLowerCase()}` : 'Hover or tap the chart to read a period.'}</p>
    </figure>
  );
}
