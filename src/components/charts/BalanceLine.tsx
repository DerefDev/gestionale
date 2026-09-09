'use client';

import 'chart.js/auto';
import { Line } from 'react-chartjs-2';
import type { Transaction } from '@/types/database.types';
import { formatCurrency } from '@/lib/format';

export function BalanceLine({
  transactions,
  startingBalance,
}: {
  transactions: Transaction[];
  startingBalance: number;
}) {
  const sorted = [...transactions].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));

  if (sorted.length === 0) {
    return <p className="text-sm text-center opacity-50 py-10">Nessuna transazione registrata</p>;
  }

  let running = startingBalance;
  const labels: string[] = [];
  const values: number[] = [];

  for (const t of sorted) {
    running += t.type === 'income' ? Number(t.amount) : -Number(t.amount);
    labels.push(t.occurred_on);
    values.push(running);
  }

  return (
    <Line
      data={{
        labels,
        datasets: [
          {
            label: 'Saldo cumulato',
            data: values,
            borderColor: '#0EA5E9',
            backgroundColor: 'rgba(14,165,233,0.15)',
            fill: true,
            tension: 0.25,
            pointRadius: 2,
          },
        ],
      }}
      options={{
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => formatCurrency(ctx.parsed.y ?? 0) } },
        },
        scales: { x: { ticks: { maxTicksLimit: 8 } } },
      }}
    />
  );
}
