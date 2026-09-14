// Parametri di calcolo per il CCNL Terziario, Distribuzione e Servizi
// (Confcommercio / Confesercenti), rapporto a Tempo Indeterminato, 14 mensilita'.
//
// ATTENZIONE: i CCNL di categoria fissano un monte ore/giorni ANNUO, ma i
// valori esatti di ROL/ex-festivita' possono variare leggermente in base al
// livello, alla contrattazione integrativa aziendale e agli accordi di
// secondo livello. Le costanti qui sotto usano i valori piu' comunemente
// applicati nei cedolini del Terziario. Verificale sempre contro il
// CCNL/cedolino reale della tua azienda e, se necessario, aggiorna solo
// queste costanti: il resto dell'app le consuma senza altre modifiche.
//
// NOTA SUL MODELLO DATI: i cedolini italiani riportano ferie/ROL come saldo
// CUMULATIVO (Maturati/Goduti/Residui dall'assunzione), non come
// maturazione del singolo mese. Le funzioni monthlyFerieAccrual()/
// monthlyRolAccrual() sotto restano utili SOLO per proiettare in avanti un
// saldo noto (projectLeaveBalance, usata dal time-travel della Dev
// Toolbar) - il valore salvato per ogni cedolino (Payslip.ferie_balance/
// rol_balance) e' invece il saldo assoluto letto dal cedolino stesso.

export const CCNL_TERZIARIO = {
  mensilita: 14,
  ferieAnnualDays: 26, // giorni lavorativi annui su cui matura la ferie
  rolAnnualHours: 64, // ROL + ex festivita' cumulati, monte ore annuo
} as const;

/** Maturazione ferie mensile in giorni (26 / 12 ≈ 2.1667, arrotondato a 2 decimali). */
export function monthlyFerieAccrual(partTimePercent = 100): number {
  const full = CCNL_TERZIARIO.ferieAnnualDays / 12;
  return round2((full * partTimePercent) / 100);
}

/** Maturazione ROL/ex-festivita' mensile in ore (64 / 12 ≈ 5.33, arrotondato a 2 decimali). */
export function monthlyRolAccrual(partTimePercent = 100): number {
  const full = CCNL_TERZIARIO.rolAnnualHours / 12;
  return round2((full * partTimePercent) / 100);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Mesi interi tra due date (puo' essere negativo se `to` precede `from`). */
export function monthsBetween(from: Date, to: Date): number {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

/**
 * Proietta il saldo ferie/ROL futuro assumendo una maturazione costante
 * mensile a partire dall'ultimo cedolino registrato fino a una data target
 * (usata dalla Dev Toolbar per il time-travel e dalla proiezione ferie).
 *
 * `monthlyFerieRate`/`monthlyRolRate`: se noti (rilevati dal cedolino
 * dell'utente, vedi computeMonthlyRateFromCumulative), sostituiscono la
 * stima CCNL di default - riflettono il contratto REALE dell'utente
 * (livello, part-time, eventuali accordi aziendali) invece di un valore
 * teorico standard.
 */
export function projectLeaveBalance(params: {
  currentFerie: number;
  currentRol: number;
  fromDate: Date;
  toDate: Date;
  partTimePercent?: number;
  monthlyFerieRate?: number | null;
  monthlyRolRate?: number | null;
}): { projectedFerie: number; projectedRol: number; monthsElapsed: number } {
  const { currentFerie, currentRol, fromDate, toDate, partTimePercent = 100 } = params;

  const monthsElapsed = Math.max(0, monthsBetween(fromDate, toDate));
  const ferieRate = params.monthlyFerieRate ?? monthlyFerieAccrual(partTimePercent);
  const rolRate = params.monthlyRolRate ?? monthlyRolAccrual(partTimePercent);

  return {
    projectedFerie: round2(currentFerie + monthsElapsed * ferieRate),
    projectedRol: round2(currentRol + monthsElapsed * rolRate),
    monthsElapsed,
  };
}

/**
 * Deriva il ritmo di maturazione mensile REALE dal cedolino dell'utente:
 * maturato cumulativo (dall'assunzione) diviso i mesi di anzianita' a quella
 * data. Piu' accurato di una costante CCNL teorica perche' riflette
 * automaticamente livello, part-time ed eventuali accordi aziendali - non
 * richiede che l'utente inserisca o scelga nulla, tutto arriva dall'OCR del
 * suo stesso cedolino (vedi parsePayslip.ts). Restituisce null se i dati non
 * sono sufficienti (data assunzione mancante/non valida, o anzianita' non
 * ancora di un mese pieno).
 */
export function computeMonthlyRateFromCumulative(params: {
  cumulative: number | null;
  hireDateISO: string | null;
  periodYear: number | null;
  periodMonth: number | null;
}): number | null {
  const { cumulative, hireDateISO, periodYear, periodMonth } = params;
  if (cumulative == null || !hireDateISO || !periodYear || !periodMonth) return null;

  const hireDate = new Date(hireDateISO);
  if (Number.isNaN(hireDate.getTime())) return null;

  const periodDate = new Date(periodYear, periodMonth - 1, 1);
  const months = monthsBetween(hireDate, periodDate);
  if (months <= 0) return null;

  return round2(cumulative / months);
}

/**
 * Dati del cedolino demo del Terziario usati dal pulsante "Inietta Cedolino
 * Demo". ferieBalance/rolBalance qui sono saldi RESIDUI di esempio (non un
 * incremento mensile): rappresentano un dipendente alle prime buste paga.
 */
export const DEMO_PAYSLIP = {
  net: 1800,
  gross: 2350,
  mensilita: CCNL_TERZIARIO.mensilita,
  ferieBalance: 2.16,
  rolBalance: 5.33,
  rawOcrText:
    'CEDOLINO DIMOSTRATIVO - CCNL TERZIARIO DISTRIBUZIONE E SERVIZI\n' +
    'NETTO: 1.800,00\nFERIE RESIDUE: 2,16\nROL/EX FEST. RESIDUI: 5,33',
};
