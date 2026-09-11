'use client';

import { CategoryDonut } from './CategoryDonut';
import type { Account, Transaction } from '@/types/database.types';

export function ExpensesDonut({ transactions, accounts }: { transactions: Transaction[]; accounts: Account[] }) {
  return (
    <CategoryDonut
      transactions={transactions}
      accounts={accounts}
      type="expense"
      emptyText="Nessuna spesa registrata"
    />
  );
}
