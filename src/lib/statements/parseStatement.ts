// Estrazione delle righe di un estratto conto, sia da file Excel/CSV
// (formato tipico dell'export online delle banche) sia da testo OCR/PDF
// (riusa extractText di parsePayslip.ts, generico e non specifico al
// cedolino). In entrambi i casi il risultato è SEMPRE mostrato in una
// tabella editabile prima del salvataggio (stessa logica del form di
// conferma cedolino): il parsing qui sotto è quindi volutamente euristico,
// perché ogni banca esporta gli estratti conto con un layout diverso.

import { parseItalianNumber } from '@/lib/ocr/parsePayslip';
import { toISODate } from '@/lib/format';

export interface ParsedStatementRow {
  occurredOn: string; // ISO YYYY-MM-DD
  description: string;
  amount: number; // sempre positivo: il segno è espresso da `type`
  type: 'income' | 'expense';
}

const DEFAULT_DESCRIPTION = 'Importato da estratto conto';

function excelSerialToDate(serial: number): Date | null {
  if (!isFinite(serial)) return null;
  const utcDays = Math.floor(serial - 25569);
  const date = new Date(utcDays * 86400 * 1000);
  return isNaN(date.getTime()) ? null : date;
}

function parseDateCell(cell: unknown): string | null {
  if (cell instanceof Date && !isNaN(cell.getTime())) return toISODate(cell);
  if (typeof cell === 'number') {
    const date = excelSerialToDate(cell);
    return date ? toISODate(date) : null;
  }
  if (typeof cell === 'string') {
    const s = cell.trim();
    let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    if (m) {
      const [, dd, mm, yyyy] = m;
      return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  }
  return null;
}

function parseAmountCell(cell: unknown): number | null {
  if (typeof cell === 'number') return cell;
  if (typeof cell === 'string') {
    const s = cell.trim();
    if (!s) return null;
    // Formato italiano (1.234,56) o con punto come separatore decimale.
    const cleaned = /,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    const n = parseFloat(cleaned.replace(/[^\d.+-]/g, ''));
    return isNaN(n) ? null : n;
  }
  return null;
}

interface HeaderMap {
  date?: number;
  description?: number;
  amount?: number;
  debit?: number;
  credit?: number;
}

function findHeaderRow(aoa: unknown[][]): { idx: number; map: HeaderMap } | null {
  for (let i = 0; i < Math.min(aoa.length, 10); i++) {
    const row = aoa[i];
    if (!row) continue;
    const map: HeaderMap = {};
    row.forEach((cell, colIdx) => {
      const s = String(cell ?? '').trim().toLowerCase();
      if (!s) return;
      if (map.date === undefined && /data/.test(s)) map.date = colIdx;
      else if (map.description === undefined && /descrizion|causale|operazion|dettagli/.test(s)) map.description = colIdx;
      else if (map.amount === undefined && /^importo|ammontare/.test(s)) map.amount = colIdx;
      else if (map.debit === undefined && /\bdare\b|uscit|addebit/.test(s)) map.debit = colIdx;
      else if (map.credit === undefined && /\bavere\b|entrat|accredit/.test(s)) map.credit = colIdx;
    });
    if (map.date !== undefined && (map.amount !== undefined || map.debit !== undefined || map.credit !== undefined)) {
      return { idx: i, map };
    }
  }
  return null;
}

function joinRemainingCells(row: unknown[], usedIdx: (number | undefined)[]): string {
  const used = new Set(usedIdx.filter((v): v is number => v !== undefined));
  return row
    .map((c, idx) => (used.has(idx) ? null : c))
    .filter((c) => c != null && String(c).trim())
    .join(' ')
    .trim();
}

/**
 * Estrae le transazioni da un file Excel/CSV (.xlsx, .xls, .csv). Cerca una
 * riga di intestazione riconoscibile (Data/Descrizione/Importo o
 * Dare/Avere separati); se non la trova, usa un'euristica posizionale
 * (prima cella data-simile = data, ultima cella numerica = importo).
 */
export async function parseStatementExcel(file: File): Promise<ParsedStatementRow[]> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null });

  const header = findHeaderRow(aoa);
  const rows: ParsedStatementRow[] = [];
  const startIdx = header ? header.idx + 1 : 0;

  for (let i = startIdx; i < aoa.length; i++) {
    const row = aoa[i];
    if (!row || row.every((c) => c == null || c === '')) continue;

    let dateISO: string | null = null;
    let amount: number | null = null;
    let type: 'income' | 'expense' = 'expense';
    let description = '';

    if (header) {
      const { map } = header;
      if (map.date !== undefined) dateISO = parseDateCell(row[map.date]);
      if (map.description !== undefined) description = String(row[map.description] ?? '').trim();

      if (map.amount !== undefined) {
        const raw = parseAmountCell(row[map.amount]);
        if (raw != null && raw !== 0) {
          amount = Math.abs(raw);
          type = raw < 0 ? 'expense' : 'income';
        }
      } else {
        const debit = map.debit !== undefined ? parseAmountCell(row[map.debit]) : null;
        const credit = map.credit !== undefined ? parseAmountCell(row[map.credit]) : null;
        if (debit != null && debit !== 0) {
          amount = Math.abs(debit);
          type = 'expense';
        } else if (credit != null && credit !== 0) {
          amount = Math.abs(credit);
          type = 'income';
        }
      }

      if (!description) {
        description = joinRemainingCells(row, [map.date, map.description, map.amount, map.debit, map.credit]);
      }
    } else {
      const dateIdx = row.findIndex((c) => parseDateCell(c) != null);
      if (dateIdx === -1) continue;
      dateISO = parseDateCell(row[dateIdx]);

      let amountIdx = -1;
      for (let c = row.length - 1; c >= 0; c--) {
        if (c === dateIdx) continue;
        const amt = parseAmountCell(row[c]);
        if (amt != null && amt !== 0) {
          amountIdx = c;
          amount = Math.abs(amt);
          type = amt < 0 ? 'expense' : 'income';
          break;
        }
      }
      if (amountIdx === -1) continue;

      description = joinRemainingCells(row, [dateIdx, amountIdx]);
    }

    if (dateISO && amount != null && amount > 0) {
      rows.push({ occurredOn: dateISO, description: description || DEFAULT_DESCRIPTION, amount, type });
    }
  }

  return rows;
}

// Righe la cui descrizione suggerisce un'entrata anche quando l'OCR non ha
// catturato un segno esplicito davanti all'importo (frequente: il segno è
// spesso reso da un semplice colore o dalla colonna Dare/Avere, informazioni
// che il testo estratto da un PDF non conserva).
const INCOME_HINTS = /accredit|bonifico\s+(?:a\s+(?:tuo\s+)?favore|ricevut|da\s)|stipendio|versamento|rimbors|interess/i;

const LINE_DATE = /^(\d{2})\/(\d{2})\/(\d{4})/;
const TRAILING_AMOUNT = /([+-]?\s?\d[\d.]*,\d{2})\s*€?\s*$/;

/**
 * Formato "DATA SEGNO(D/A) IMPORTO VALUTA DESCRIZIONE", usato da diverse
 * banche italiane (es. BPER) nei riepiloghi mensili PDF: data contabile
 * (1-2 cifre giorno, 2 cifre anno - es. "3/08/26"), una lettera D (Dare,
 * uscita) o A (Avere, entrata), l'importo, la data valuta (ignorata) e la
 * descrizione/causale, che continua sulla riga e puo' proseguire su righe
 * successive (righe di continuazione: non iniziano con questo pattern e
 * vengono semplicemente ignorate, la prima riga contiene gia' il
 * beneficiario/causale principale utile per la categorizzazione).
 */
const BANK_LINE_DARE_AVERE = /^(\d{1,2})\/(\d{2})\/(\d{2})\s+([DA])\s+(\d[\d.]*,\d{2})\s+\d{1,2}\/\d{2}\/\d{2}\s+(.*)$/;

function parseBankStatementDareAvere(lines: string[]): ParsedStatementRow[] {
  const rows: ParsedStatementRow[] = [];

  for (const line of lines) {
    const m = line.match(BANK_LINE_DARE_AVERE);
    if (!m) continue;

    const [, dd, mm, yy, sign, rawAmount, description] = m;
    const amount = parseItalianNumber(rawAmount);
    if (Number.isNaN(amount) || amount === 0) continue;

    rows.push({
      occurredOn: `${2000 + parseInt(yy, 10)}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`,
      description: description.trim() || DEFAULT_DESCRIPTION,
      amount,
      // "Dare" = uscita dal conto (spesa), "Avere" = entrata (accredito) -
      // convenzione standard degli estratti conto italiani.
      type: sign === 'A' ? 'income' : 'expense',
    });
  }

  return rows;
}

/**
 * Estrae le transazioni dal testo OCR/PDF di un estratto conto. Prova prima
 * il formato "DATA SEGNO IMPORTO VALUTA DESCRIZIONE" (vedi sopra), che copre
 * diverse banche italiane e non richiede alcuna euristica sul segno; se non
 * trova nulla, ricade sull'euristica generica (riga che inizia con una data
 * dd/mm/yyyy e termina con un importo): il segno (+/-) davanti all'importo,
 * se presente, determina entrata/uscita, altrimenti si usa un'euristica
 * sulla descrizione. In entrambi i casi il risultato va sempre confermato
 * dall'utente prima di importare.
 */
export function parseStatementText(text: string): ParsedStatementRow[] {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const bankFormatRows = parseBankStatementDareAvere(lines);
  if (bankFormatRows.length > 0) return bankFormatRows;

  const rows: ParsedStatementRow[] = [];

  for (const line of lines) {
    const dateMatch = line.match(LINE_DATE);
    const amountMatch = line.match(TRAILING_AMOUNT);
    if (!dateMatch || !amountMatch) continue;

    const [, dd, mm, yyyy] = dateMatch;
    const rawAmount = amountMatch[1].replace(/\s/g, '');
    const explicitlyNegative = rawAmount.startsWith('-');
    const explicitlyPositive = rawAmount.startsWith('+');
    const numeric = parseItalianNumber(rawAmount.replace(/^[+-]/, ''));
    if (Number.isNaN(numeric) || numeric === 0) continue;

    let description = line.slice(dateMatch[0].length, line.length - amountMatch[0].length).trim();
    // Rimuove un'eventuale seconda data (es. "data valuta") subito dopo la prima.
    description = description.replace(/^\d{2}\/\d{2}\/\d{4}\s*/, '').trim();

    const type: 'income' | 'expense' = explicitlyNegative
      ? 'expense'
      : explicitlyPositive
        ? 'income'
        : INCOME_HINTS.test(description)
          ? 'income'
          : 'expense';

    rows.push({
      occurredOn: `${yyyy}-${mm}-${dd}`,
      description: description || DEFAULT_DESCRIPTION,
      amount: Math.abs(numeric),
      type,
    });
  }

  return rows;
}
