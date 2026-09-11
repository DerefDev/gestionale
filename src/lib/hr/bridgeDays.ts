import { italianHolidays } from '@/lib/holidays';
import { toISODate } from '@/lib/format';

export interface BridgeSuggestion {
  /** Date (ISO) dei giorni feriali da prendere come ferie per ottenere il ponte. */
  vacationDates: string[];
  /** Primo e ultimo giorno dell'intero blocco libero (weekend/festivo/ferie incluse). */
  rangeStart: string;
  rangeEnd: string;
  totalDaysOff: number;
  vacationDaysNeeded: number;
  /** totalDaysOff / vacationDaysNeeded: piu' e' alto, piu' "conviene". */
  efficiency: number;
}

function isWeekend(d: Date): boolean {
  const day = d.getDay();
  return day === 0 || day === 6;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Trova le occasioni di "ponte": brevi blocchi di giorni lavorativi (1-4)
 * incastrati tra due periodi liberi (weekend e/o festivita' nazionali) che,
 * se coperti con ferie, moltiplicano i giorni di riposo consecutivi
 * ottenuti rispetto ai giorni di ferie effettivamente spesi. Usa il
 * calendario festivita' italiane (date-holidays, gia' configurato per IT).
 */
export async function findBridgeSuggestions(params: {
  fromDate: Date;
  monthsAhead?: number;
  maxVacationDaysPerBridge?: number;
  minEfficiency?: number;
}): Promise<BridgeSuggestion[]> {
  const { fromDate, monthsAhead = 15, maxVacationDaysPerBridge = 4, minEfficiency = 2 } = params;

  const start = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  const end = new Date(start);
  end.setMonth(end.getMonth() + monthsAhead);

  const years = new Set<number>();
  for (let y = start.getFullYear(); y <= end.getFullYear(); y++) years.add(y);
  const holidaySet = new Set<string>();
  for (const y of years) {
    for (const h of await italianHolidays(y)) {
      // h.start e' gia' un oggetto Date (ora locale): usiamo toISODate (che
      // legge i componenti locali, non UTC) per evitare che la conversione
      // sposti la data di un giorno.
      holidaySet.add(toISODate(h.start));
    }
  }

  const days: { date: Date; free: boolean }[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const date = new Date(d);
    days.push({ date, free: isWeekend(date) || holidaySet.has(toISODate(date)) });
  }

  const suggestions: BridgeSuggestion[] = [];

  for (let i = 0; i < days.length; i++) {
    if (days[i].free) continue;

    let j = i;
    while (j < days.length && !days[j].free) j++;
    const workBlockLength = j - i;

    const precededByFree = i > 0 && days[i - 1].free;
    const followedByFree = j < days.length && days[j].free;

    if (workBlockLength > 0 && workBlockLength <= maxVacationDaysPerBridge && precededByFree && followedByFree) {
      let beforeCount = 0;
      for (let k = i - 1; k >= 0 && days[k].free; k--) beforeCount++;
      let afterCount = 0;
      for (let k = j; k < days.length && days[k].free; k++) afterCount++;

      const totalDaysOff = beforeCount + workBlockLength + afterCount;
      const efficiency = round2(totalDaysOff / workBlockLength);

      if (efficiency >= minEfficiency) {
        suggestions.push({
          vacationDates: days.slice(i, j).map((d) => toISODate(d.date)),
          rangeStart: toISODate(days[i - beforeCount].date),
          rangeEnd: toISODate(days[j + afterCount - 1].date),
          totalDaysOff,
          vacationDaysNeeded: workBlockLength,
          efficiency,
        });
      }
    }

    i = j - 1;
  }

  suggestions.sort((a, b) => b.efficiency - a.efficiency || a.rangeStart.localeCompare(b.rangeStart));
  return suggestions;
}
