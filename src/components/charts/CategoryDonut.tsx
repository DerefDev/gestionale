'use client';

import 'chart.js/auto';
import { Doughnut } from 'react-chartjs-2';
import type { Account, Transaction, TransactionType } from '@/types/database.types';
import { formatCurrency } from '@/lib/format';

// Tonalità di verde (entrate) e di rosso (uscite): stessa famiglia di colore
// per entrambi i grafici, sfumature diverse per distinguere le categorie.
const GREEN_PALETTE = ['#16A34A', '#22C55E', '#4ADE80', '#15803D', '#86EFAC', '#065F46', '#4D7C0F', '#65A30D'];
const RED_PALETTE = ['#DC2626', '#EF4444', '#F87171', '#991B1B', '#FCA5A5', '#7F1D1D', '#B91C1C', '#F43F5E'];

export function CategoryDonut({
  transactions,
  accounts,
  type,
  emptyText,
}: {
  transactions: Transaction[];
  /** Per mostrare, nel tooltip, la ripartizione per conto di ogni categoria. */
  accounts: Account[];
  type: TransactionType;
  emptyText: string;
}) {
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));

  const byCategory = new Map<string, number>();
  // categoria -> (nome conto -> totale): per il dettaglio nel tooltip, utile
  // soprattutto nella vista generale/Dashboard dove una categoria puo'
  // comprendere movimenti su piu' conti.
  const byCategoryAndAccount = new Map<string, Map<string, number>>();

  for (const t of transactions) {
    if (t.type !== type) continue;
    const amount = Number(t.amount);
    byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + amount);

    const accName = accountName.get(t.account_id) ?? 'Conto sconosciuto';
    const perAccount = byCategoryAndAccount.get(t.category) ?? new Map<string, number>();
    perAccount.set(accName, (perAccount.get(accName) ?? 0) + amount);
    byCategoryAndAccount.set(t.category, perAccount);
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
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.label}: ${formatCurrency(ctx.parsed)}`,
              afterLabel: (ctx) => {
                // Se c'e' un solo conto in tutto, ripetere "quale conto" in
                // ogni tooltip sarebbe solo rumore: nessuna ambiguita' da
                // chiarire. Utile soprattutto in vista generale/Dashboard,
                // dove piu' conti sono aggregati insieme.
                if (accounts.length <= 1) return undefined;
                const perAccount = byCategoryAndAccount.get(String(ctx.label));
                if (!perAccount) return undefined;
                return [...perAccount.entries()]
                  .sort((a, b) => b[1] - a[1])
                  .map(([name, amount]) => `  ${name}: ${formatCurrency(amount)}`);
              },
            },
          },
        },
        cutout: '65%',
      }}
    />
  );
}
