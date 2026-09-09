'use client';

import 'chart.js/auto';
import { Bar } from 'react-chartjs-2';
import type { Transaction } from '@/types/database.types';
import { formatCurrency } from '@/lib/format';

export function MonthlyBars({ transactions }: { transactions: Transaction[] }) {
  const byMonth = new Map<string, { income: number; expense: number }>();

  for (const t of transactions) {
    const key = t.occurred_on.slice(0, 7); // YYYY-MM
    const entry = byMonth.get(key) ?? { income: 0, expense: 0 };
    if (t.type === 'income') entry.income += Number(t.amount);
    else entry.expense += Number(t.amount);
    byMonth.set(key, entry);
  }

  const labels = [...byMonth.keys()].sort();
  const income = labels.map((k) => byMonth.get(k)!.income);
  const expense = labels.map((k) => byMonth.get(k)!.expense);

  if (labels.length === 0) {
    return <p className="text-sm text-center opacity-50 py-10">Nessuna transazione registrata</p>;
  }

  return (
    <Bar
      data={{
        labels: labels.map((l) => formatMonthLabel(l)),
        datasets: [
          { label: 'Entrate', data: income, backgroundColor: '#16A34A' },
          { label: 'Uscite', data: expense, backgroundColor: '#DC2626' },
        ],
      }}
      options={{
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y ?? 0)}` } },
        },
        scales: { y: { beginAtZero: true } },
      }}
    />
  );
}

function formatMonthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('it-IT', { month: 'short', year: '2-digit' }).format(
    new Date(year, month - 1, 1)
  );
}
