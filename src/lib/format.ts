export function formatCurrency(amount: number, currency = 'EUR'): string {
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency }).format(amount);
}

export function formatDate(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

export function formatMonthYear(month: number, year: number): string {
  const d = new Date(year, month - 1, 1);
  return new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' }).format(d);
}

/**
 * Formatta una data come "YYYY-MM-DD" usando i componenti LOCALI (non UTC).
 * `date.toISOString()` converte prima in UTC: per un utente in un fuso
 * avanti rispetto a UTC (es. l'Italia), la mezzanotte locale puo' finire nel
 * giorno PRECEDENTE una volta convertita, restituendo una data sbagliata di
 * un giorno. Rilevante soprattutto per calcoli su calendario (festivita',
 * proiezioni ferie), dove un giorno di scarto puo' cambiare il risultato.
 */
export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
