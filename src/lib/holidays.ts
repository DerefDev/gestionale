import HolidaysLib from 'date-holidays';

let cached: HolidaysLib | null = null;

function getInstance(): HolidaysLib {
  if (!cached) {
    cached = new HolidaysLib('IT');
  }
  return cached;
}

/** Elenco festivita' italiane per un dato anno (usato per validare/annotare le date lavorative). */
export function italianHolidays(year: number) {
  return getInstance().getHolidays(year);
}

export function isItalianHoliday(date: Date): boolean {
  return getInstance().isHoliday(date) !== false;
}
