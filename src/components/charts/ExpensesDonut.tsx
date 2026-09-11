'use client';

import { CategoryDonut } from './CategoryDonut';
import type { Transaction } from '@/types/database.types';

export function ExpensesDonut({ transactions }: { transactions: Transaction[] }) {
  return <CategoryDonut transactions={transactions} type="expense" emptyText="Nessuna spesa registrata" />;
}
