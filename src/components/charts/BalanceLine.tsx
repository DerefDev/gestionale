'use client';

import { useRef } from 'react';
import 'chart.js/auto';
import { Chart as ChartJS } from 'chart.js';
import zoomPlugin from 'chartjs-plugin-zoom';
import { Line } from 'react-chartjs-2';
import type { Transaction } from '@/types/database.types';
import { formatCurrency } from '@/lib/format';

ChartJS.register(zoomPlugin);

export function BalanceLine({
  transactions,
  startingBalance,
  zoomable = false,
}: {
  transactions: Transaction[];
  startingBalance: number;
  zoomable?: boolean;
}) {
  const chartRef = useRef<ChartJS<'line'>>(null);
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
      <Line
        ref={chartRef}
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
            zoom: zoomable
              ? {
                  pan: { enabled: true, mode: 'x' },
                  zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'x' },
                  limits: { x: { minRange: 3 } },
                }
              : undefined,
          },
          scales: { x: { ticks: { maxTicksLimit: 8 } } },
        }}
      />
    </div>
  );
}
