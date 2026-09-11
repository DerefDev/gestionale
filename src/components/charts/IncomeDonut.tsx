'use client';

import { CategoryDonut } from './CategoryDonut';
import type { Transaction } from '@/types/database.types';

export function IncomeDonut({ transactions }: { transactions: Transaction[] }) {
  return <CategoryDonut transactions={transactions} type="income" emptyText="Nessuna entrata registrata" />;
}
