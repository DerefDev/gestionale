'use client';

import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { IncomeDonut } from '@/components/charts/IncomeDonut';
import { ExpensesDonut } from '@/components/charts/ExpensesDonut';
import { IncomeExpenseBalanceDonut } from '@/components/charts/IncomeExpenseBalanceDonut';
import { MonthlyBars } from '@/components/charts/MonthlyBars';
import { BalanceLine } from '@/components/charts/BalanceLine';
import { useAccounts } from '@/lib/hooks/useAccounts';
import { useTransactions } from '@/lib/hooks/useTransactions';
import { useSubscriptions } from '@/lib/hooks/useSubscriptions';
import { usePayslips } from '@/lib/hooks/usePayslips';
import { formatCurrency, formatDate } from '@/lib/format';

export default function DashboardPage() {
  const { accounts } = useAccounts();
  const { transactions } = useTransactions();
  const { subscriptions } = useSubscriptions();
  const { leaveBalance } = usePayslips();

  const totalBalance = accounts.reduce((sum, a) => sum + Number(a.current_balance), 0);
  const startingBalance = accounts.reduce((sum, a) => sum + Number(a.opening_balance), 0);
  const activeSubs = subscriptions.filter((s) => s.is_active);
  const monthlySubsCost = activeSubs.reduce((sum, s) => sum + Number(s.amount), 0);
  const recentTransactions = transactions.slice(0, 6);
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));

  return (
    <AppShell>
      <h1 className="text-xl font-semibold">Dashboard</h1>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard label="Saldo totale" value={formatCurrency(totalBalance)} href="/finance" />
        <SummaryCard
          label="Abbonamenti attivi"
          value={`${activeSubs.length} · ${formatCurrency(monthlySubsCost)}/mese`}
          href="/subscriptions"
        />
        <SummaryCard
          label="Ferie residue"
          value={`${Number(leaveBalance?.ferie_balance ?? 0).toFixed(2)} gg`}
          href="/payslips"
        />
        <SummaryCard
          label="ROL residui"
          value={`${Number(leaveBalance?.rol_balance ?? 0).toFixed(2)} h`}
          href="/payslips"
        />
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="card">
          <h2 className="font-semibold text-sm mb-2">Entrate per categoria</h2>
          <IncomeDonut transactions={transactions} accounts={accounts} />
        </div>
        <div className="card">
          <h2 className="font-semibold text-sm mb-2">Uscite per categoria</h2>
          <ExpensesDonut transactions={transactions} accounts={accounts} />
        </div>
        <div className="card">
          <h2 className="font-semibold text-sm mb-2">Entrate vs Uscite</h2>
          <IncomeExpenseBalanceDonut transactions={transactions} accounts={accounts} />
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card">
          <h2 className="font-semibold text-sm mb-2">
            Entrate/Uscite mensili <span className="font-normal opacity-50">(scorri/zoom)</span>
          </h2>
          <MonthlyBars transactions={transactions} zoomable />
        </div>
        <div className="card">
          <h2 className="font-semibold text-sm mb-2">
            Andamento saldo <span className="font-normal opacity-50">(scorri/zoom)</span>
          </h2>
          <BalanceLine transactions={transactions} startingBalance={startingBalance} zoomable />
        </div>
      </div>

      <div className="card">
        <h2 className="font-semibold text-sm mb-3">Transazioni recenti</h2>
        <ul className="divide-y divide-black/5 dark:divide-white/5">
          {recentTransactions.map((t) => (
            <li key={t.id} className="flex items-center justify-between py-2 text-sm">
              <div>
                <p className="capitalize">{t.category}</p>
                <p className="text-xs opacity-50">
                  {formatDate(t.occurred_on)} · {accountName.get(t.account_id) ?? 'Conto sconosciuto'}
                </p>
              </div>
              <span className={t.type === 'income' ? 'text-positive' : 'text-negative'}>
                {t.type === 'income' ? '+' : '-'}
                {formatCurrency(Number(t.amount))}
              </span>
            </li>
          ))}
          {recentTransactions.length === 0 && (
            <p className="text-sm opacity-50 py-4 text-center">Nessuna transazione ancora registrata.</p>
          )}
        </ul>
      </div>
    </AppShell>
  );
}

function SummaryCard({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link href={href} className="card block hover:ring-2 hover:ring-brand transition-shadow">
      <p className="text-xs opacity-60">{label}</p>
      <p className="text-lg font-semibold mt-1">{value}</p>
    </Link>
  );
}
