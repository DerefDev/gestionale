'use client';

import 'chart.js/auto';
import { Doughnut } from 'react-chartjs-2';
import type { Transaction } from '@/types/database.types';
import { formatCurrency } from '@/lib/format';

const PALETTE = ['#0EA5E9', '#DC2626', '#D97706', '#16A34A', '#7C3AED', '#DB2777', '#0891B2', '#65A30D'];

export function ExpensesDonut({ transactions }: { transactions: Transaction[] }) {
  const byCategory = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + Number(t.amount));
  }

  const labels = [...byCategory.keys()];
  const values = [...byCategory.values()];

  if (labels.length === 0) {
    return <EmptyState text="Nessuna spesa registrata" />;
  }

  return (
    <Doughnut
      data={{
        labels,
        datasets: [{ data: values, backgroundColor: PALETTE, borderWidth: 0 }],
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

function EmptyState({ text }: { text: string }) {
  return <p className="text-sm text-center opacity-50 py-10">{text}</p>;
}
