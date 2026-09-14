'use client';

import { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { AccountsPanel } from '@/components/finance/AccountsPanel';
import { TransactionsPanel } from '@/components/finance/TransactionsPanel';
import { TransferForm } from '@/components/finance/TransferForm';
import { StatementImporter } from '@/components/finance/StatementImporter';
import { IncomeDonut } from '@/components/charts/IncomeDonut';
import { ExpensesDonut } from '@/components/charts/ExpensesDonut';
import { IncomeExpenseBalanceDonut } from '@/components/charts/IncomeExpenseBalanceDonut';
import { MonthlyBars } from '@/components/charts/MonthlyBars';
import { BalanceLine } from '@/components/charts/BalanceLine';
import { useAccounts } from '@/lib/hooks/useAccounts';
import { useTransactions } from '@/lib/hooks/useTransactions';
import { useCategories } from '@/lib/hooks/useCategories';

const OVERVIEW = '__overview__';

export default function FinancePage() {
  const { accounts, refresh: refreshAccounts } = useAccounts();
  const { transactions, refresh: refreshTransactions } = useTransactions();
  const { categories, refresh: refreshCategories } = useCategories();
  const [selectedAccountId, setSelectedAccountId] = useState(OVERVIEW);

  const refreshAll = () => {
    refreshAccounts();
    refreshTransactions();
  };

  const isOverview = selectedAccountId === OVERVIEW;
  const scopedAccounts = isOverview ? accounts : accounts.filter((a) => a.id === selectedAccountId);
  const scopedTransactions = isOverview
    ? transactions
    : transactions.filter((t) => t.account_id === selectedAccountId);
  const startingBalance = scopedAccounts.reduce((sum, a) => sum + Number(a.opening_balance), 0);

  return (
    <AppShell>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-xl font-semibold">Finanza</h1>
        <div className="flex items-center gap-2 text-sm">
          <label htmlFor="account-scope" className="opacity-60">
            Visualizza:
          </label>
          <select
            id="account-scope"
            className="input w-auto"
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
          >
            <option value={OVERVIEW}>Vista generale (tutti i conti)</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="card">
          <h2 className="font-semibold text-sm mb-2">Entrate per categoria</h2>
          <IncomeDonut transactions={scopedTransactions} accounts={scopedAccounts} />
        </div>
        <div className="card">
          <h2 className="font-semibold text-sm mb-2">Uscite per categoria</h2>
          <ExpensesDonut transactions={scopedTransactions} accounts={scopedAccounts} />
        </div>
        <div className="card">
          <h2 className="font-semibold text-sm mb-2">Entrate vs Uscite</h2>
          <IncomeExpenseBalanceDonut transactions={scopedTransactions} accounts={scopedAccounts} />
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card">
          <h2 className="font-semibold text-sm mb-2">Entrate/Uscite mensili</h2>
          <MonthlyBars transactions={scopedTransactions} />
        </div>
        <div className="card">
          <h2 className="font-semibold text-sm mb-2">Andamento saldo</h2>
          <BalanceLine transactions={scopedTransactions} startingBalance={startingBalance} />
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="md:col-span-1 space-y-4">
          <AccountsPanel accounts={accounts} onChanged={refreshAll} />
          <TransferForm accounts={accounts} onChanged={refreshAll} />
        </div>
        <div className="md:col-span-2">
          <TransactionsPanel
            transactions={scopedTransactions}
            accounts={accounts}
            categories={categories}
            defaultAccountId={isOverview ? undefined : selectedAccountId}
            onChanged={refreshAll}
            onCategoriesChanged={refreshCategories}
          />
        </div>
      </div>

      <StatementImporter
        accounts={accounts}
        categories={categories}
        onImported={refreshAll}
        onCategoriesChanged={refreshCategories}
      />
    </AppShell>
  );
}
