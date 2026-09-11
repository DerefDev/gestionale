'use client';

import { Navbar } from '@/components/Navbar';
import { AccountsPanel } from '@/components/finance/AccountsPanel';
import { TransactionsPanel } from '@/components/finance/TransactionsPanel';
import { IncomeDonut } from '@/components/charts/IncomeDonut';
import { ExpensesDonut } from '@/components/charts/ExpensesDonut';
import { IncomeExpenseBalanceDonut } from '@/components/charts/IncomeExpenseBalanceDonut';
import { MonthlyBars } from '@/components/charts/MonthlyBars';
import { BalanceLine } from '@/components/charts/BalanceLine';
import { useAccounts } from '@/lib/hooks/useAccounts';
import { useTransactions } from '@/lib/hooks/useTransactions';

export default function FinancePage() {
  const { accounts, refresh: refreshAccounts } = useAccounts();
  const { transactions, refresh: refreshTransactions } = useTransactions();

  const refreshAll = () => {
    refreshAccounts();
    refreshTransactions();
  };

  const startingBalance = accounts.reduce((sum, a) => sum + Number(a.opening_balance), 0);

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-6 space-y-6">
        <h1 className="text-xl font-semibold">Finanza</h1>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="card">
            <h2 className="font-semibold text-sm mb-2">Entrate per categoria</h2>
            <IncomeDonut transactions={transactions} />
          </div>
          <div className="card">
            <h2 className="font-semibold text-sm mb-2">Uscite per categoria</h2>
            <ExpensesDonut transactions={transactions} />
          </div>
          <div className="card">
            <h2 className="font-semibold text-sm mb-2">Entrate vs Uscite</h2>
            <IncomeExpenseBalanceDonut transactions={transactions} />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="card">
            <h2 className="font-semibold text-sm mb-2">Entrate/Uscite mensili</h2>
            <MonthlyBars transactions={transactions} />
          </div>
          <div className="card">
            <h2 className="font-semibold text-sm mb-2">Andamento saldo</h2>
            <BalanceLine transactions={transactions} startingBalance={startingBalance} />
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-1">
            <AccountsPanel accounts={accounts} onChanged={refreshAll} />
          </div>
          <div className="md:col-span-2">
            <TransactionsPanel transactions={transactions} accounts={accounts} onChanged={refreshAll} />
          </div>
        </div>
      </main>
    </div>
  );
}
