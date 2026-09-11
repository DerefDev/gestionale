'use client';

import 'chart.js/auto';
import { Doughnut } from 'react-chartjs-2';
import type { Account, Transaction } from '@/types/database.types';
import { formatCurrency } from '@/lib/format';

/**
 * Ciambella a 2 sole fette: entrate vs uscite. L'angolo di ciascuna fetta è
 * proporzionale al totale (comportamento naturale di una torta/ciambella
 * Chart.js con 2 valori): se entrate e uscite sono uguali, le due fette sono
 * due semicerchi identici; se le uscite sono minori, la loro fetta si
 * restringe lasciando spazio a quella delle entrate, che tende a un cerchio
 * pieno quando le uscite si avvicinano a zero.
 */
export function IncomeExpenseBalanceDonut({
  transactions,
  accounts,
}: {
  transactions: Transaction[];
  /** Per mostrare, nel tooltip, la ripartizione per conto di entrate/uscite. */
  accounts: Account[];
}) {
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));

  const totalIncome = transactions.filter((t) => t.type === 'income').reduce((sum, t) => sum + Number(t.amount), 0);
  const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((sum, t) => sum + Number(t.amount), 0);

  if (totalIncome === 0 && totalExpense === 0) {
    return <p className="text-sm text-center opacity-50 py-10">Nessuna transazione registrata</p>;
  }

  const balance = totalIncome - totalExpense;

  const byLabelAndAccount = new Map<string, Map<string, number>>([
    ['Entrate', new Map()],
    ['Uscite', new Map()],
  ]);
  for (const t of transactions) {
    const label = t.type === 'income' ? 'Entrate' : 'Uscite';
    const accName = accountName.get(t.account_id) ?? 'Conto sconosciuto';
    const perAccount = byLabelAndAccount.get(label)!;
    perAccount.set(accName, (perAccount.get(accName) ?? 0) + Number(t.amount));
  }

  return (
    <div>
      <Doughnut
        data={{
          labels: ['Entrate', 'Uscite'],
          datasets: [
            {
              data: [totalIncome, totalExpense],
              backgroundColor: ['#16A34A', '#DC2626'],
              borderWidth: 0,
            },
          ],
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
                  // chiarire.
                  if (accounts.length <= 1) return undefined;
                  const perAccount = byLabelAndAccount.get(String(ctx.label));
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
      <p className="text-xs text-center mt-2 opacity-70">
        Saldo:{' '}
        <span className={balance >= 0 ? 'text-positive font-medium' : 'text-negative font-medium'}>
          {formatCurrency(balance)}
        </span>
      </p>
    </div>
  );
}
