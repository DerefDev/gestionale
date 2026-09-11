'use client';

import { useRef } from 'react';
import 'chart.js/auto';
import { Chart as ChartJS } from 'chart.js';
import zoomPlugin from 'chartjs-plugin-zoom';
import { Bar } from 'react-chartjs-2';
import type { Transaction } from '@/types/database.types';
import { formatCurrency } from '@/lib/format';

ChartJS.register(zoomPlugin);

export function MonthlyBars({ transactions, zoomable = false }: { transactions: Transaction[]; zoomable?: boolean }) {
  const chartRef = useRef<ChartJS<'bar'>>(null);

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
    <div>
      {zoomable && (
        <button
          type="button"
          onClick={() => chartRef.current?.resetZoom()}
          className="text-xs underline opacity-60 hover:opacity-100 mb-1 float-right"
        >
          Reset zoom
        </button>
      )}
      <Bar
        ref={chartRef}
        data={{
          labels: labels.map((l) => formatMonthLabel(l)),
          datasets: [
            { label: 'Entrate', data: income, backgroundColor: '#16A34A', minBarLength: 3 },
            { label: 'Uscite', data: expense, backgroundColor: '#DC2626', minBarLength: 3 },
          ],
        }}
        options={{
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } },
            tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y ?? 0)}` } },
            zoom: zoomable
              ? {
                  pan: { enabled: true, mode: 'x' },
                  zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'x' },
                  limits: { x: { minRange: 3 } },
                }
              : undefined,
          },
          scales: { y: { beginAtZero: true } },
        }}
      />
    </div>
  );
}

function formatMonthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('it-IT', { month: 'short', year: '2-digit' }).format(
    new Date(year, month - 1, 1)
  );
}
