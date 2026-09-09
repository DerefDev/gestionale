'use client';

import { useSimulatedDate } from '@/context/SimulatedDateProvider';
import { projectLeaveBalance } from '@/lib/hr/ccnlTerziario';
import { formatDate } from '@/lib/format';
import type { LeaveBalance } from '@/types/database.types';

export function LeaveBalanceCard({ leaveBalance }: { leaveBalance: LeaveBalance | null }) {
  const { now, isTestMode, simulatedDate } = useSimulatedDate();

  const ferie = Number(leaveBalance?.ferie_balance ?? 0);
  const rol = Number(leaveBalance?.rol_balance ?? 0);

  const projection =
    isTestMode && simulatedDate
      ? projectLeaveBalance({ currentFerie: ferie, currentRol: rol, fromDate: new Date(), toDate: now })
      : null;

  return (
    <div className="card">
      <h2 className="font-semibold text-sm mb-3">Saldo Ferie & ROL</h2>
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Ferie residue" value={`${ferie.toFixed(2)} gg`} />
        <Stat label="ROL / Ex-Fest. residui" value={`${rol.toFixed(2)} h`} />
      </div>

      {projection && (
        <div className="mt-3 pt-3 border-t border-black/10 dark:border-white/10 text-xs opacity-70">
          <p>
            Proiezione al {formatDate(now)} (time-travel, +{projection.monthsElapsed} mesi maturazione
            stimata):
          </p>
          <p className="mt-1">
            Ferie ≈ <strong>{projection.projectedFerie.toFixed(2)} gg</strong> · ROL ≈{' '}
            <strong>{projection.projectedRol.toFixed(2)} h</strong>
          </p>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs opacity-60">{label}</p>
      <p className="text-lg font-semibold">{value}</p>
    </div>
  );
}
