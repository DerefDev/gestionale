'use client';

import 'chart.js/auto';
import { Doughnut } from 'react-chartjs-2';
import type { Transaction, TransactionType } from '@/types/database.types';
import { formatCurrency } from '@/lib/format';

// Tonalità di verde (entrate) e di rosso (uscite): stessa famiglia di colore
// per entrambi i grafici, sfumature diverse per distinguere le categorie.
const GREEN_PALETTE = ['#16A34A', '#22C55E', '#4ADE80', '#15803D', '#86EFAC', '#065F46', '#4D7C0F', '#65A30D'];
const RED_PALETTE = ['#DC2626', '#EF4444', '#F87171', '#991B1B', '#FCA5A5', '#7F1D1D', '#B91C1C', '#F43F5E'];

export function CategoryDonut({
  transactions,
  type,
  emptyText,
}: {
  transactions: Transaction[];
  type: TransactionType;
  emptyText: string;
}) {
  const byCategory = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== type) continue;
    byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + Number(t.amount));
  }

  const labels = [...byCategory.keys()];
  const values = [...byCategory.values()];

  if (labels.length === 0) {
    return <p className="text-sm text-center opacity-50 py-10">{emptyText}</p>;
  }

  const palette = type === 'income' ? GREEN_PALETTE : RED_PALETTE;

  return (
    <Doughnut
      data={{
        labels,
        datasets: [{ data: values, backgroundColor: palette, borderWidth: 0 }],
      }}
      options={{
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${formatCurrency(ctx.parsed)}` } },
        },
        cutout: '65%',
      }}
    />
  );
}
