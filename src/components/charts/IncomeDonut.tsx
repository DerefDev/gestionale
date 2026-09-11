'use client';

import { CategoryDonut } from './CategoryDonut';
import type { Account, Transaction } from '@/types/database.types';

export function IncomeDonut({ transactions, accounts }: { transactions: Transaction[]; accounts: Account[] }) {
  return (
    <CategoryDonut
      transactions={transactions}
      accounts={accounts}
      type="income"
      emptyText="Nessuna entrata registrata"
    />
  );
}
