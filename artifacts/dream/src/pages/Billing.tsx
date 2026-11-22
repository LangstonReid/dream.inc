import { AppShell } from '@/components/app-shell';
import { Page } from '@/components/dream';

export default function Billing() {
  return (
    <AppShell>
      <Page>
        <h1 className="h2">Billing</h1>
        <p className="card mt-8 p-6 text-[15px] text-ink-2">Billing is not set up yet. Your pilot is free.</p>
      </Page>
    </AppShell>
  );
}
