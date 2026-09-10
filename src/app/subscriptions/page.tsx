'use client';

import { Navbar } from '@/components/Navbar';
import { SubscriptionsPanel } from '@/components/finance/SubscriptionsPanel';
import { useAccounts } from '@/lib/hooks/useAccounts';
import { useSubscriptions } from '@/lib/hooks/useSubscriptions';
import { useSimulatedDate } from '@/context/SimulatedDateProvider';

export default function SubscriptionsPage() {
  const { accounts } = useAccounts();
  const { subscriptions, refresh } = useSubscriptions();
  const { now } = useSimulatedDate();

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-6 space-y-6">
        <h1 className="text-xl font-semibold">Abbonamenti</h1>
        <p className="text-sm opacity-60 -mt-4">
          Ogni notte l&apos;app controlla automaticamente gli abbonamenti attivi e registra
          l&apos;addebito per quelli in scadenza, senza bisogno di fare nulla manualmente. Se
          disattivi un abbonamento invece di eliminarlo, resta comunque visibile nello storico per
          i tuoi grafici e statistiche.
        </p>
        <SubscriptionsPanel subscriptions={subscriptions} accounts={accounts} now={now} onChanged={refresh} />
      </main>
    </div>
  );
}
