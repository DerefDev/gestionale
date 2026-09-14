// OCR "privacy-first": tutta l'estrazione avviene nel browser dell'utente.
// Nessun file (foto o PDF del cedolino) lascia mai il device: ne' tesseract.js
// ne' pdfjs-dist effettuano chiamate di rete con il contenuto del documento.
// Il testo estratto viene mostrato in un form di conferma editabile: l'utente
// verifica/corregge SEMPRE i valori prima che vengano salvati su Supabase.

export interface ParsedPayslipFields {
  net: number | null;
  gross: number | null;
  /** Saldo ASSOLUTO ferie residue letto dal cedolino (non un incremento). */
  ferieBalance: number | null;
  /**
   * Saldo ASSOLUTO ROL + Ex Festività residui letto dal cedolino (non un
   * incremento). Molti cedolini riportano ROL ed Ex Festività come due righe
   * separate della tabella Maturati/Goduti/Residui: qui vengono sommate,
   * perché l'app le tratta come un unico monte-ore cumulativo.
   */
  rolBalance: number | null;
  periodMonth: number | null;
  periodYear: number | null;
  /**
   * Data di assunzione ("DATA ASS." sul cedolino), formato ISO YYYY-MM-DD.
   * Insieme a ferieMaturatiCumulative/rolMaturatiCumulative permette di
   * derivare il ritmo di maturazione mensile REALE del contratto
   * dell'utente (maturato cumulativo / mesi di anzianità), senza dover
   * chiedere nulla all'utente - vedi computeMonthlyRateFromCumulative in
   * ccnlTerziario.ts.
   */
  hireDate: string | null;
  /** Ferie MATURATE cumulativamente dall'assunzione (non il residuo). */
  ferieMaturatiCumulative: number | null;
  /** ROL + Ex Festività MATURATI cumulativamente dall'assunzione (somma delle due righe, non il residuo). */
  rolMaturatiCumulative: number | null;
  /**
   * Data di stampa del cedolino ("Stampato dd/mm/yyyy"), formato ISO
   * YYYY-MM-DD. Usata come data PROVVISORIA della transazione stipendio
   * (di solito più vicina alla data reale di accredito, che avviene il
   * mese successivo, rispetto a una stima fissa come il 27 del mese di
   * competenza) finché non viene corretta con la data reale importando
   * l'estratto conto - vedi PayslipConfirmForm e StatementImporter.
   */
  printedDate: string | null;
}

const MONTHS_IT = [
  'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre',
];

/**
 * pdfjs-dist restituisce gli item di testo nell'ordine del content stream del
 * PDF, che per documenti a tabelle (tipico dei cedolini italiani) spesso NON
 * corrisponde all'ordine di lettura visivo: etichetta e valore numerico
 * possono finire lontani nella stringa concatenata anche se sono nella
 * stessa riga a schermo. Raggruppando gli item per coordinata Y (con una
 * tolleranza) e ordinandoli per X all'interno di ogni riga, il testo
 * ricostruito segue il layout visivo riga per riga: le euristiche di
 * parsePayslipText, che cercano un numero sulla stessa riga di un'etichetta
 * (o al massimo su quella successiva), diventano molto piu' affidabili.
 */
function groupTextItemsIntoLines(items: any[]): string {
  const points = items
    .filter((it) => typeof it.str === 'string' && it.str.trim() && Array.isArray(it.transform))
    .map((it) => ({ str: it.str as string, x: it.transform[4] as number, y: it.transform[5] as number }));

  const Y_TOLERANCE = 2.5;
  const rows: { y: number; items: { str: string; x: number }[] }[] = [];
  for (const point of points) {
    let row = rows.find((r) => Math.abs(r.y - point.y) <= Y_TOLERANCE);
    if (!row) {
      row = { y: point.y, items: [] };
      rows.push(row);
    }
    row.items.push({ str: point.str, x: point.x });
  }

  rows.sort((a, b) => b.y - a.y); // dall'alto verso il basso (Y decrescente nelle coordinate PDF)
  for (const row of rows) row.items.sort((a, b) => a.x - b.x);

  return rows.map((row) => row.items.map((it) => it.str).join(' ')).join('\n');
}

/**
 * Cerca un'etichetta (es. "netto", "ferie") riga per riga e restituisce un
 * numero trovato sulla stessa riga; se la riga dell'etichetta non contiene
 * numeri (comune nei moduli a tabella, dove l'etichetta e' in fondo a una
 * riga di intestazioni e il valore e' sulla riga successiva), controlla
 * anche le righe immediatamente seguenti.
 *
 * `pick`: nelle tabelle "Maturati/Goduti/Residui" dei cedolini italiani i tre
 * numeri compaiono in quest'ordine sulla stessa riga - 'last' (default) da'
 * il Residuo (colonna piu' a destra, il saldo attuale), 'first' da' il
 * Maturato cumulativo dall'assunzione (usato per derivare il ritmo di
 * maturazione reale, vedi ccnlTerziario.ts).
 */
function numberNearLabel(
  lines: string[],
  labelPattern: RegExp,
  opts?: { lookaheadLines?: number; pick?: 'first' | 'last' }
): number | null {
  const lookaheadLines = opts?.lookaheadLines ?? 1;
  const pick = opts?.pick ?? 'last';

  // Richiede la virgola decimale con esattamente 2 cifre (formato italiano
  // standard per importi/ore/giorni sui cedolini: "1.829,00", "48,49"...).
  // Senza questo vincolo, un numero "di servizio" nella stessa riga
  // dell'etichetta (es. "1/5 STIP." vicino a "NETTO", letto come "1" e "5")
  // veniva scambiato per il valore cercato, bloccando la ricerca prima di
  // arrivare alla riga successiva dove si trova il valore vero.
  const NUMBER_PATTERN = /\d[\d.]*,\d{2}\b/g;

  for (let i = 0; i < lines.length; i++) {
    if (!labelPattern.test(lines[i])) continue;
    for (let j = i; j <= Math.min(lines.length - 1, i + lookaheadLines); j++) {
      const numbers = lines[j].match(NUMBER_PATTERN);
      if (numbers && numbers.length > 0) {
        const raw = pick === 'first' ? numbers[0] : numbers[numbers.length - 1];
        const value = parseItalianNumber(raw);
        if (!Number.isNaN(value)) return value;
      }
    }
  }
  return null;
}

/** Estrae il testo grezzo da un'immagine (foto/scansione) usando tesseract.js, lingua italiana. */
export async function extractTextFromImage(
  file: File,
  onProgress?: (progress: number) => void
): Promise<string> {
  const Tesseract = await import('tesseract.js');
  const { data } = await Tesseract.recognize(file, 'ita', {
    logger: (m) => {
      if (m.status === 'recognizing text' && onProgress) onProgress(m.progress);
    },
  });
  return data.text;
}

/**
 * Estrae il testo da un PDF. Se il PDF e' "digitale" (testo selezionabile)
 * usa pdfjs-dist direttamente. Se il testo estratto e' troppo corto (PDF
 * scansionato come immagine), esegue il fallback: renderizza ogni pagina su
 * canvas ed applica l'OCR con tesseract.js.
 */
export async function extractTextFromPdf(
  file: File,
  onProgress?: (progress: number) => void
): Promise<string> {
  const pdfjsLib = await import('pdfjs-dist');
  // Il worker (pdf.worker.min.mjs) e' servito come asset statico da /public
  // (copiato li' in fase di build da scripts/copy-pdf-worker.js) invece di
  // essere referenziato con `new URL(..., import.meta.url)`: quel pattern
  // farebbe entrare il file .mjs nella pipeline webpack, che tenta di
  // minificarlo con Terser come script "classico" e fallisce sui suoi
  // `import`/`export` (e' un vero modulo ESM). Da /public viene servito cosi'
  // com'e', senza alcuna trasformazione.
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

  let text = '';
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    text += groupTextItemsIntoLines(content.items) + '\n';
    onProgress?.(pageNum / pdf.numPages);
  }

  if (text.trim().length > 40) {
    return text; // PDF digitale: testo sufficiente, niente OCR necessario.
  }

  // Fallback: PDF scansionato -> render pagina su canvas -> OCR.
  const Tesseract = await import('tesseract.js');
  let ocrText = '';
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d')!;
    await page.render({ canvasContext: ctx, viewport }).promise;

    const { data } = await Tesseract.recognize(canvas, 'ita');
    ocrText += data.text + '\n';
    onProgress?.(pageNum / pdf.numPages);
  }
  return ocrText;
}

const OCR_TIMEOUT_MS = 45_000;

/**
 * Il worker WASM di tesseract.js, su alcune immagini (es. profili colore
 * incorporati non standard), puo' andare in crash internamente senza
 * propagare ne' un risultato ne' un errore al thread principale: la Promise
 * di recognize() resterebbe altrimenti in sospeso per sempre, con l'utente
 * bloccato su uno spinner senza alcun feedback. Questo timeout garantisce
 * che, in quel caso, l'utente riceva comunque un errore chiaro entro un
 * tempo ragionevole (e possa comunque compilare il form di conferma a mano).
 */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              "L'elaborazione OCR ha impiegato troppo tempo (oltre 45 secondi) e potrebbe essere andata in errore internamente. Riprova con un'immagine più leggera/nitida, oppure compila i campi manualmente qui sotto."
            )
          ),
        ms
      )
    ),
  ]);
}

export async function extractText(
  file: File,
  onProgress?: (progress: number) => void
): Promise<string> {
  if (file.type === 'application/pdf') return withTimeout(extractTextFromPdf(file, onProgress), OCR_TIMEOUT_MS);
  if (file.type.startsWith('image/')) return withTimeout(extractTextFromImage(file, onProgress), OCR_TIMEOUT_MS);
  throw new Error('Formato non supportato: carica una foto (JPG/PNG) o un PDF del cedolino.');
}

export function parseItalianNumber(raw: string): number {
  // "1.800,00" -> 1800.00
  return parseFloat(raw.replace(/\./g, '').replace(',', '.'));
}

/** Somma due valori opzionali trattando i null come 0, a meno che siano entrambi null. */
function sumNullable(a: number | null, b: number | null): number | null {
  if (a == null && b == null) return null;
  return (a ?? 0) + (b ?? 0);
}

/**
 * Estrazione euristica dei campi principali da testo OCR/PDF di un cedolino
 * italiano (Terziario). Best-effort: i pattern dei cedolini variano molto
 * per software paghe (Zucchetti, TeamSystem, ADP, Ranocchi Software, ecc.),
 * percio' il risultato va sempre confermato/corretto dall'utente nel form
 * di conferma.
 *
 * Due strategie, in ordine:
 * 1. Pattern specifici su singola riga/frase (es. "NETTO A PAGARE: 1.500,00"),
 *    per i software paghe che scrivono etichetta e valore vicini.
 * 2. Fallback riga-per-riga (numberNearLabel): cerca l'etichetta e prende
 *    l'ultimo numero sulla stessa riga o (se la riga dell'etichetta non ne
 *    ha, comune nei moduli a tabella) sulla riga immediatamente successiva.
 *    Necessario per cedolini "a modulo" dove i valori di ferie/ROL sono un
 *    riepilogo cumulativo Maturati/Goduti/Residui in una tabella, con la
 *    colonna Residui (quella che interessa qui) piu' a destra.
 */
export function parsePayslipText(text: string): ParsedPayslipFields {
  const normalized = text.replace(/\s+/g, ' ');
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let net =
    matchAmount(normalized, [
      /netto\s+(?:a\s+)?pagare[:\s]*€?\s*([\d.,]+)/i,
      /netto\s+in\s+busta[:\s]*€?\s*([\d.,]+)/i,
      /totale\s+netto[:\s]*€?\s*([\d.,]+)/i,
    ]) ?? numberNearLabel(lines, /\bnetto\b/i, { lookaheadLines: 2 });

  let gross =
    matchAmount(normalized, [
      /totale\s+competenze[:\s]*€?\s*([\d.,]+)/i,
      /lordo[:\s]*€?\s*([\d.,]+)/i,
      /retribuzione\s+lorda[:\s]*€?\s*([\d.,]+)/i,
    ]) ??
    numberNearLabel(lines, /totale\s+competenze|retribuzione\s+lorda|\blordo\b/i, { lookaheadLines: 2 }) ??
    // Ultima spiaggia se nessuna etichetta nota per il lordo viene trovata
    // (software paghe con un formato non previsto): il lordo e' per
    // definizione l'importo piu' alto riportato sul cedolino (il netto ne e'
    // una decurtazione dopo trattenute/imposte), quindi cercarlo cosi'
    // garantisce che il campo venga sempre rilevato, non lasciato vuoto.
    highestAmountInText(normalized);

  // Sul cedolino il lordo e' sempre l'importo piu' alto (il netto ne e' una
  // decurtazione dopo trattenute/imposte): se i pattern hanno per errore
  // scambiato le due cifre (es. per un layout a colonne non previsto), questo
  // controllo le rimette nell'ordine corretto invece di salvare un lordo
  // inferiore al netto, che non avrebbe senso.
  if (gross != null && net != null && gross < net) {
    [gross, net] = [net, gross];
  }

  // Le righe "FERIE GODUTE"/"ROL GODUTE"/"EX FESTIVITA' GODUTE" appartengono
  // alla tabella voci/competenze del mese (un dato diverso, non il saldo
  // residuo) e vanno escluse dal fallback riga-per-riga.
  const FERIE_ROW = /\bferie\b(?!\s*godut)/i;
  // Riga "ROL" e riga "EX FESTIVITA'" sono voci separate nella tabella
  // Maturati/Goduti/Residui di molti cedolini (incluso quello di
  // riferimento usato per calibrare questo parser): l'app le tratta come un
  // unico monte-ore cumulativo, quindi vanno sommate, non scelta una sola.
  const ROL_ROW = /\brol\b(?!\s*godut)/i;
  const EX_FEST_ROW = /\bex[\s.]*festivit[aà]'?\b(?!\s*godut)/i;

  const ferieBalance =
    matchAmount(normalized, [
      /ferie\s+residu[eo][^0-9]{0,10}([\d.,]+)/i,
      /ferie\s+matura(?:te|zione)[^0-9]{0,20}([\d.,]+)/i,
      /ferie[^0-9%]{0,10}([\d.,]+)\s*(?:gg|giorni)/i,
    ]) ?? numberNearLabel(lines, FERIE_ROW);

  const rolResidui =
    matchAmount(normalized, [
      /rol\s+residu[oi][^0-9]{0,10}([\d.,]+)/i,
      /permessi[^0-9]{0,20}([\d.,]+)\s*(?:h|ore)/i,
    ]) ?? numberNearLabel(lines, ROL_ROW);
  const exFestResidui =
    matchAmount(normalized, [/ex[\s.]*fest[^0-9]{0,20}residu[oi][^0-9]{0,10}([\d.,]+)/i]) ??
    numberNearLabel(lines, EX_FEST_ROW);
  const rolBalance = sumNullable(rolResidui, exFestResidui);

  // Colonna "Maturati" (la prima nella riga, cumulativa dall'assunzione):
  // serve solo per derivare il ritmo di maturazione mensile reale insieme
  // alla data di assunzione, non e' un campo che l'utente vede/modifica.
  const ferieMaturatiCumulative = numberNearLabel(lines, FERIE_ROW, { pick: 'first' });
  const rolMaturatiCumulative = sumNullable(
    numberNearLabel(lines, ROL_ROW, { pick: 'first' }),
    numberNearLabel(lines, EX_FEST_ROW, { pick: 'first' })
  );

  // Data di assunzione ("DATA ASS. 20/03/2023"): richiede esplicitamente
  // "ass" per non confondersi con "DATA CONV." (conversione contratto) o
  // "DATA CESS." (cessazione), che possono comparire nella stessa zona del
  // cedolino.
  let hireDate: string | null = null;
  const hireDateMatch = normalized.match(/data\s+ass\.?[:\s]*([0-3]?\d)\/([01]?\d)\/(\d{4})/i);
  if (hireDateMatch) {
    const [, dd, mm, yyyy] = hireDateMatch;
    hireDate = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }

  // Data di stampa del cedolino ("Stampato 04/09/2026 ore 18:11:37", in alto
  // sul documento): usata come stima provvisoria della data di accredito
  // dello stipendio finche' non arriva quella reale dall'estratto conto -
  // vedi commento su ParsedPayslipFields.printedDate.
  let printedDate: string | null = null;
  const printedDateMatch = normalized.match(/stampat[oa](?:\s+il)?[:\s]*([0-3]?\d)\/([01]?\d)\/(\d{4})/i);
  if (printedDateMatch) {
    const [, dd, mm, yyyy] = printedDateMatch;
    printedDate = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }

  let periodMonth: number | null = null;
  let periodYear: number | null = null;
  const monthYearMatch = normalized.match(
    /(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+(\d{4})/i
  );
  if (monthYearMatch) {
    periodMonth = MONTHS_IT.indexOf(monthYearMatch[1].toLowerCase()) + 1;
    periodYear = parseInt(monthYearMatch[2], 10);
  } else {
    const numericMatch = normalized.match(/periodo[:\s]*(\d{1,2})[\/\-](\d{4})/i);
    if (numericMatch) {
      periodMonth = parseInt(numericMatch[1], 10);
      periodYear = parseInt(numericMatch[2], 10);
    }
  }

  return {
    net,
    gross,
    ferieBalance,
    rolBalance,
    periodMonth,
    periodYear,
    hireDate,
    ferieMaturatiCumulative,
    rolMaturatiCumulative,
    printedDate,
  };
}

function matchAmount(text: string, patterns: RegExp[]): number | null {
  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (m?.[1]) {
      const value = parseItalianNumber(m[1]);
      if (!Number.isNaN(value)) return value;
    }
  }
  return null;
}

/**
 * Il numero piu' alto in formato italiano (virgola decimale, due cifre) su
 * tutto il documento, escluse le percentuali (es. aliquota IRPEF "23,00%",
 * che condividono lo stesso formato ma non sono un importo). Usato come
 * ultima spiaggia per il lordo quando nessuna etichetta nota viene trovata:
 * sul cedolino il lordo e' per definizione l'importo piu' alto riportato.
 */
function highestAmountInText(text: string): number | null {
  const matches = text.match(/\d[\d.]*,\d{2}\b(?!\s*%)/g);
  if (!matches) return null;

  let max: number | null = null;
  for (const raw of matches) {
    const value = parseItalianNumber(raw);
    if (!Number.isNaN(value) && (max == null || value > max)) max = value;
  }
  return max;
}
