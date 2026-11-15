import { useState } from 'react';
import { Check } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Page } from '@/components/dream';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useStore } from '@/lib/store';
import { invoices, organization, plans } from '@/data/content';
import type { PlanId } from '@/data/types';
import { cn } from '@/lib/utils';

const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });

export default function Billing() {
  const { state, update } = useStore();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<PlanId>(state.plan);
  const plan = plans.find((p) => p.id === state.plan)!;
  const next = new Date();
  next.setMonth(next.getMonth() + 1, 1);

  return (
    <AppShell>
      <Page>
        <p className="eyebrow">Billing</p>
        <h1 className="h2 mt-3">
          What you pay, <em>and for what.</em>
        </h1>

        <div className="mt-10 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <section className="card card-lg p-6 sm:p-8" data-testid="card-current-plan">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Current plan</p>
              <span className="badge badge-success">Active</span>
            </div>
            <h2 className="h3 mt-4 text-[30px]">{plan.name}</h2>
            <p className="mt-2 flex items-baseline gap-2">
              <span className="text-[28px] font-medium tabular-nums text-ink">{plan.price}</span>
              <span className="text-[15px] text-ink-muted">{plan.cadence}</span>
            </p>
            <p className="mt-3 max-w-[44ch] text-[15px] text-ink-2">{plan.line}</p>
            <ul className="mt-5 grid gap-2 text-[14px] sm:grid-cols-2">
              {plan.features.map((f) => (
                <li key={f} className="flex items-center gap-2"><Check size={15} className="text-success" />{f}</li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6">
              <button className="btn btn-ink" onClick={() => { setPick(state.plan); setOpen(true); }} data-testid="button-change-plan">Change plan</button>
              <p className="caption">{state.plan === 'community' ? `Next charge ${next.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}` : 'Paid once per event'}</p>
            </div>
            {state.planChangedAt && <p className="caption mt-3">Changed {new Date(state.planChangedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} in demo mode. No card was charged.</p>}
          </section>
          <section className="card p-6 sm:p-8">
            <p className="eyebrow">Billed to</p>
            <p className="mt-3 text-[16px] font-medium text-ink">{organization.name}</p>
            <p className="text-[14px] text-ink-muted">{organization.email}</p>
            <p className="eyebrow mt-6">Payment method</p>
            <p className="mt-2 text-[15px] text-ink">{invoices[0].card}</p>
            <p className="text-[13px] text-ink-muted">Expires 09/28</p>
            <button className="btn btn-outline btn-sm mt-5" disabled title="Card updates are off in this demo">Update card</button>
          </section>
        </div>

        <section className="mt-12">
          <h2 className="h3">Invoices</h2>
          <div className="card mt-4 overflow-hidden">
            <ul className="divide-y divide-line">
              {invoices.map((inv) => (
                <li key={inv.id} className="row-hover grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-5 py-4 sm:grid-cols-[120px_1fr_120px_90px] sm:items-center" data-testid={`row-invoice-${inv.id}`}>
                  <span className="font-mono text-[13px] text-ink-muted">{new Date(inv.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                  <span className="order-3 col-span-2 text-[14px] text-ink sm:order-none sm:col-span-1">{inv.description}<span className="ml-2 font-mono text-[12px] text-ink-muted">{inv.id}</span></span>
                  <span className="text-right text-[14px] font-medium tabular-nums text-ink sm:text-left">{money(inv.amount)}</span>
                  <span className={cn('badge order-4 justify-self-start sm:order-none sm:justify-self-end', inv.status === 'Paid' && 'badge-success')}>{inv.status}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-[600px] rounded-[20px] border-line bg-paper p-6 sm:p-8">
            <DialogTitle className="h3">Change plan</DialogTitle>
            <DialogDescription className="text-[14px] text-ink-muted">Demo only. Switching here updates this preview and does not charge anything.</DialogDescription>
            <div className="mt-2 grid gap-3 sm:grid-cols-2" role="radiogroup">
              {plans.map((p) => (
                <button key={p.id} role="radio" aria-checked={pick === p.id} onClick={() => setPick(p.id)} className={cn('rounded-2xl border p-5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent', pick === p.id ? 'border-ink bg-paper-2' : 'border-line hover:border-line-strong hover:bg-paper-2')} data-testid={`radio-plan-${p.id}`}>
                  <span className="eyebrow block">{p.name}</span>
                  <span className="mt-2 block text-[24px] font-medium text-ink">{p.price} <span className="text-[14px] font-normal text-ink-muted">{p.cadence}</span></span>
                  <span className="mt-2 block text-[13px] text-ink-muted">{p.line}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <button className="btn btn-outline" onClick={() => setOpen(false)}>Cancel</button>
              <button
                className="btn btn-ink"
                disabled={pick === state.plan}
                onClick={() => {
                  update((s) => ({ ...s, plan: pick, planChangedAt: new Date().toISOString() }));
                  setOpen(false);
                  toast({ title: `Switched to ${plans.find((p) => p.id === pick)?.name}`, description: 'Demo mode. No charge was made.' });
                }}
                data-testid="button-confirm-plan"
              >
                Switch plan
              </button>
            </div>
          </DialogContent>
        </Dialog>
      </Page>
    </AppShell>
  );
}
