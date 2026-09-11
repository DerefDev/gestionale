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
