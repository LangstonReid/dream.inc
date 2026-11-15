import { Link } from 'react-router-dom';
import { Check, Minus } from 'lucide-react';
import { MarketingShell } from '@/components/marketing-shell';
import { Eyebrow, Page, SectionHead } from '@/components/dream';
import { comparison, plans } from '@/data/content';
import { FaqList } from './Landing';

function Cell({ v }: { v: string | boolean }) {
  if (v === true) return <Check size={18} className="text-success" aria-label="Included" />;
  if (v === false) return <Minus size={18} className="text-ink-muted" aria-label="Not included" />;
  return <span>{v}</span>;
}

export default function Pricing() {
  return (
    <MarketingShell>
      <Page>
        <section className="dot-grid border-b border-line">
          <div className="wrap section">
            <Eyebrow>Pricing</Eyebrow>
            <h1 className="h1 mt-5 max-w-[16ch]">
              One price for the whole room. <em>No seat math.</em>
            </h1>
            <p className="mt-6 max-w-[52ch] text-[18px] text-ink-2">Pay once for a single event, or monthly for a community that keeps meeting. Guests never pay and never see a paywall.</p>
            <div className="mt-12 grid gap-4 md:grid-cols-2">
              {plans.map((p, i) => (
                <div key={p.id} className="card card-lg flex flex-col p-7 lg:p-10">
                  <div className="flex items-center justify-between">
                    <p className="eyebrow">{p.name}</p>
                    {i === 1 && <span className="badge">Most hosts pick this</span>}
                  </div>
                  <p className="mt-5 flex items-baseline gap-2">
                    <span className="font-display text-[56px] leading-none tracking-[-0.03em] text-ink">{p.price}</span>
                    <span className="text-[15px] text-ink-muted">{p.cadence}</span>
                  </p>
                  <p className="mt-5 text-[16px] text-ink-2">{p.line}</p>
                  <ul className="mt-6 flex flex-col gap-2.5 text-[15px]">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-center gap-3">
                        <Check size={16} className="text-success" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-10">
                    <Link to="/org/events/new" className={i === 0 ? 'btn btn-accent' : 'btn btn-ink'} data-testid={`button-plan-${p.id}`}>
                      {p.cta}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-paper">
          <div className="wrap section">
            <SectionHead eyebrow="Side by side" title={<>What you get, <em>line by line.</em></>} />
            <div className="card mt-10 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-[14px]">
                  <thead className="bg-paper-2">
                    <tr>
                      <th className="eyebrow px-5 py-4 font-normal">Feature</th>
                      <th className="eyebrow px-5 py-4 font-normal">One event</th>
                      <th className="eyebrow px-5 py-4 font-normal">Community</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.map((r) => (
                      <tr key={r.label} className="row-hover border-t border-line">
                        <td className="px-5 py-4 font-medium text-ink">{r.label}</td>
                        <td className="px-5 py-4 text-ink-2"><Cell v={r.event} /></td>
                        <td className="px-5 py-4 text-ink-2"><Cell v={r.community} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="caption mt-4">Prices in US dollars. Running a series of events? Write to hello@dream.inc and we will price the series.</p>
          </div>
        </section>

        <section className="border-t border-line bg-paper-2">
          <div className="wrap section grid gap-12 lg:grid-cols-[1fr_1.5fr]">
            <SectionHead eyebrow="Questions" title={<>Before you <em>decide.</em></>} />
            <FaqList />
          </div>
        </section>
      </Page>
    </MarketingShell>
  );
}
