'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatCurrency, formatMonthYear } from '@/lib/format';
import type { Payslip } from '@/types/database.types';

export function PayslipList({ payslips, onChanged }: { payslips: Payslip[]; onChanged: () => void }) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRollback = async (payslip: Payslip) => {
    const confirmed = confirm(
      `Annullare il cedolino ${formatMonthYear(payslip.period_month, payslip.period_year)}? ` +
        `Verranno eliminati il cedolino e la transazione di accredito stipendio collegata (${formatCurrency(
          Number(payslip.net)
        )}). I saldi ferie/ROL verranno ricalcolati automaticamente.`
    );
    if (!confirmed) return;

    setPendingId(payslip.id);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('rollback_payslip', { p_payslip_id: payslip.id });
    setPendingId(null);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    onChanged();
  };

  return (
    <div className="card">
      <h2 className="font-semibold text-sm mb-3">Storico cedolini</h2>

      {error && <p className="text-sm text-negative mb-2">{error}</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left opacity-60 text-xs">
              <th className="py-1.5 pr-2">Periodo</th>
              <th className="py-1.5 pr-2 text-right">Netto</th>
              <th className="py-1.5 pr-2 text-right">Ferie residue</th>
              <th className="py-1.5 pr-2 text-right">ROL residuo</th>
              <th className="py-1.5"></th>
            </tr>
          </thead>
          <tbody>
            {payslips.map((p) => (
              <tr key={p.id} className="border-t border-black/5 dark:border-white/5">
                <td className="py-1.5 pr-2 capitalize whitespace-nowrap">
                  {formatMonthYear(p.period_month, p.period_year)}
                </td>
                <td className="py-1.5 pr-2 text-right whitespace-nowrap">{formatCurrency(Number(p.net))}</td>
                <td className="py-1.5 pr-2 text-right whitespace-nowrap">{Number(p.ferie_balance).toFixed(2)} gg</td>
                <td className="py-1.5 pr-2 text-right whitespace-nowrap">{Number(p.rol_balance).toFixed(2)} h</td>
                <td className="py-1.5 text-right">
                  <button
                    onClick={() => handleRollback(p)}
                    disabled={pendingId === p.id}
                    className="text-xs opacity-50 hover:opacity-100 hover:text-negative"
                  >
                    {pendingId === p.id ? '...' : 'rollback'}
                  </button>
                </td>
              </tr>
            ))}
            {payslips.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center opacity-50">
                  Nessun cedolino registrato.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
