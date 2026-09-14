'use client';

import { useEffect, useState } from 'react';
import { findBridgeSuggestions, type BridgeSuggestion } from '@/lib/hr/bridgeDays';
import { monthlyFerieAccrual, projectLeaveBalance } from '@/lib/hr/ccnlTerziario';
import { formatDate } from '@/lib/format';
import type { LeaveBalance } from '@/types/database.types';

/**
 * Suggerisce "ponti": brevi periodi di ferie a ridosso di weekend/festivita'
 * nazionali che moltiplicano i giorni liberi consecutivi ottenuti. Per
 * ciascuno, verifica anche se il saldo ferie proiettato a quella data sara'
 * sufficiente a coprirlo, cosi' i suggerimenti sono concretamente fattibili
 * e non solo teorici.
 */
export function BridgeDaysCard({ leaveBalance, now }: { leaveBalance: LeaveBalance | null; now: Date }) {
  const ferieRate = leaveBalance?.ferie_monthly_rate ?? monthlyFerieAccrual();
  const currentFerie = Number(leaveBalance?.ferie_balance ?? 0);

  const [suggestions, setSuggestions] = useState<BridgeSuggestion[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    // date-holidays e' caricato dinamicamente (e' pesante, vedi commento in
    // src/lib/holidays.ts): il calcolo avviene qui, non al primo render.
    findBridgeSuggestions({ fromDate: now, monthsAhead: 15 }).then((result) => {
      if (!cancelled) setSuggestions(result.slice(0, 8));
    });
    return () => {
      cancelled = true;
    };
  }, [now]);

  return (
    <div className="card">
      <h2 className="font-semibold text-sm mb-1">Ponti consigliati</h2>
      <p className="text-xs opacity-60 mb-3">
        Combinazioni di ferie e festività nazionali che massimizzano i giorni liberi consecutivi
        nei prossimi 15 mesi, in ordine di convenienza.
      </p>

      {suggestions == null ? (
        <p className="text-sm opacity-50 py-4 text-center">Calcolo in corso...</p>
      ) : suggestions.length === 0 ? (
        <p className="text-sm opacity-50 py-4 text-center">
          Nessun ponte particolarmente conveniente trovato nel periodo considerato.
        </p>
      ) : (
        <ul className="space-y-2">
          {suggestions.map((s, idx) => {
            const projection = projectLeaveBalance({
              currentFerie,
              currentRol: 0,
              fromDate: now,
              toDate: new Date(s.rangeStart + 'T12:00:00'),
              monthlyFerieRate: ferieRate,
              monthlyRolRate: 0,
            });
            const affordable = projection.projectedFerie >= s.vacationDaysNeeded;

            return (
              <li key={idx} className="rounded-lg bg-black/5 dark:bg-white/5 p-3 text-sm">
                <div className="flex items-center justify-between">
                  <p className="font-medium">
                    {formatDate(s.rangeStart)} → {formatDate(s.rangeEnd)}
                  </p>
                  <span className="text-xs font-semibold text-brand">{s.efficiency}× efficienza</span>
                </div>
                <p className="text-xs opacity-70 mt-1">
                  Prendi {s.vacationDaysNeeded} {s.vacationDaysNeeded === 1 ? 'giorno' : 'giorni'} di ferie (
                  {s.vacationDates.map((d) => formatDate(d)).join(', ')}) e ottieni{' '}
                  <strong>{s.totalDaysOff} giorni liberi consecutivi</strong>.
                </p>
                <p className={`text-xs mt-1 ${affordable ? 'text-positive' : 'text-warning'}`}>
                  {affordable
                    ? `Saldo ferie sufficiente a quella data (proiezione: ${projection.projectedFerie.toFixed(2)} gg).`
                    : `Saldo ferie proiettato insufficiente (${projection.projectedFerie.toFixed(2)} gg su ${s.vacationDaysNeeded} necessari) — potrebbe servire aspettare o usare meno ferie nel frattempo.`}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
