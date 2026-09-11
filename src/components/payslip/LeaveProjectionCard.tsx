'use client';

import { useState } from 'react';
import { monthlyFerieAccrual, monthlyRolAccrual, projectLeaveBalance } from '@/lib/hr/ccnlTerziario';
import { formatDate, toISODate } from '@/lib/format';
import type { LeaveBalance } from '@/types/database.types';

function nextChristmas(from: Date): Date {
  const year = from.getMonth() === 11 && from.getDate() > 25 ? from.getFullYear() + 1 : from.getFullYear();
  return new Date(year, 11, 25);
}

function addMonths(from: Date, months: number): Date {
  return new Date(from.getFullYear(), from.getMonth() + months, from.getDate());
}

export function LeaveProjectionCard({ leaveBalance, now }: { leaveBalance: LeaveBalance | null; now: Date }) {
  const [targetDate, setTargetDate] = useState(() => toISODate(nextChristmas(now)));

  const ferieRate = leaveBalance?.ferie_monthly_rate ?? monthlyFerieAccrual();
  const rolRate = leaveBalance?.rol_monthly_rate ?? monthlyRolAccrual();
  const usingDetectedRate = leaveBalance?.ferie_monthly_rate != null;

  const target = new Date(targetDate + 'T12:00:00');
  const projection = projectLeaveBalance({
    currentFerie: Number(leaveBalance?.ferie_balance ?? 0),
    currentRol: Number(leaveBalance?.rol_balance ?? 0),
    fromDate: now,
    toDate: target,
    monthlyFerieRate: ferieRate,
    monthlyRolRate: rolRate,
  });

  const presets: { label: string; date: Date }[] = [
    { label: 'Natale', date: nextChristmas(now) },
    { label: 'Capodanno', date: new Date(now.getFullYear() + 1, 0, 1) },
    { label: '+3 mesi', date: addMonths(now, 3) },
    { label: '+6 mesi', date: addMonths(now, 6) },
    { label: '+1 anno', date: addMonths(now, 12) },
  ];

  return (
    <div className="card">
      <h2 className="font-semibold text-sm mb-1">Previsione ferie/ROL</h2>
      <p className="text-xs opacity-60 mb-3">
        Quante ferie e ore ROL avrai maturato a una certa data, se non ne consumi nel frattempo.
        {targetDate && ' '}
        Ritmo usato: {ferieRate.toFixed(2)} gg/mese ferie, {rolRate.toFixed(2)} h/mese ROL —{' '}
        {usingDetectedRate ? 'rilevato dal tuo cedolino' : 'stima CCNL generica (nessun cedolino ancora analizzato)'}.
      </p>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {presets.map((p) => (
          <button
            key={p.label}
            onClick={() => setTargetDate(toISODate(p.date))}
            className="btn-secondary text-xs"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 mb-3">
        <label className="label mb-0 shrink-0">Data:</label>
        <input
          type="date"
          className="input"
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
        />
      </div>

      <div className="rounded-lg bg-black/5 dark:bg-white/5 p-3 text-sm">
        <p>
          Al <strong>{formatDate(target)}</strong> (tra {Math.max(0, projection.monthsElapsed)} mesi) avrai
          circa:
        </p>
        <div className="grid grid-cols-2 gap-3 mt-2">
          <div>
            <p className="text-xs opacity-60">Ferie</p>
            <p className="text-lg font-semibold">{projection.projectedFerie.toFixed(2)} gg</p>
          </div>
          <div>
            <p className="text-xs opacity-60">ROL/Ex-Fest.</p>
            <p className="text-lg font-semibold">{projection.projectedRol.toFixed(2)} h</p>
          </div>
        </div>
      </div>
    </div>
  );
}
