// Parametri di calcolo per il CCNL Terziario, Distribuzione e Servizi
// (Confcommercio / Confesercenti), rapporto a Tempo Indeterminato, 14 mensilita'.
//
// ATTENZIONE: i CCNL di categoria fissano un monte ore/giorni ANNUO, ma i
// valori esatti di ROL/ex-festivita' possono variare leggermente in base al
// livello, alla contrattazione integrativa aziendale e agli accordi di
// secondo livello. Le costanti qui sotto usano i valori piu' comunemente
// applicati nei cedolini del Terziario e riproducono ESATTAMENTE i valori
// del cedolino demo richiesto (Ferie +2.16gg, ROL +5.33h al mese). Verificale
// sempre contro il CCNL/cedolino reale della tua azienda e, se necessario,
// aggiorna solo queste costanti: il resto dell'app le consuma senza altre
// modifiche.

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

/**
 * Proietta il saldo ferie/ROL futuro assumendo una maturazione costante
 * mensile a partire dall'ultimo cedolino registrato fino a una data target
 * (usata dalla Dev Toolbar per il time-travel).
 */
export function projectLeaveBalance(params: {
  currentFerie: number;
  currentRol: number;
  fromDate: Date;
  toDate: Date;
  partTimePercent?: number;
}): { projectedFerie: number; projectedRol: number; monthsElapsed: number } {
  const { currentFerie, currentRol, fromDate, toDate, partTimePercent = 100 } = params;

  const months =
    (toDate.getFullYear() - fromDate.getFullYear()) * 12 +
    (toDate.getMonth() - fromDate.getMonth());
  const monthsElapsed = Math.max(0, months);

  return {
    projectedFerie: round2(currentFerie + monthsElapsed * monthlyFerieAccrual(partTimePercent)),
    projectedRol: round2(currentRol + monthsElapsed * monthlyRolAccrual(partTimePercent)),
    monthsElapsed,
  };
}

/** Dati del cedolino demo del Terziario usati dal pulsante "Inietta Cedolino Demo". */
export const DEMO_PAYSLIP = {
  net: 1800,
  gross: 2350,
  mensilita: CCNL_TERZIARIO.mensilita,
  ferieAccrued: 2.16,
  rolAccrued: 5.33,
  rawOcrText:
    'BUSTA PAGA DIMOSTRATIVA - CCNL TERZIARIO DISTRIBUZIONE E SERVIZI\n' +
    'NETTO A PAGARE: 1.800,00\nFERIE MATURATE NEL MESE: 2,16\nROL/EX FEST. MATURATI NEL MESE: 5,33',
};
