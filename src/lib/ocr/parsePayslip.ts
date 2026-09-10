// OCR "privacy-first": tutta l'estrazione avviene nel browser dell'utente.
// Nessun file (foto o PDF del cedolino) lascia mai il device: ne' tesseract.js
// ne' pdfjs-dist effettuano chiamate di rete con il contenuto del documento.
// Il testo estratto viene mostrato in un form di conferma editabile: l'utente
// verifica/corregge SEMPRE i valori prima che vengano salvati su Supabase.

export interface ParsedPayslipFields {
  net: number | null;
  gross: number | null;
  ferieAccrued: number | null;
  rolAccrued: number | null;
  periodMonth: number | null;
  periodYear: number | null;
}

const MONTHS_IT = [
  'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre',
];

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
    text += content.items.map((item: any) => ('str' in item ? item.str : '')).join(' ') + '\n';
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

function parseItalianNumber(raw: string): number {
  // "1.800,00" -> 1800.00
  return parseFloat(raw.replace(/\./g, '').replace(',', '.'));
}

/**
 * Estrazione euristica dei campi principali da testo OCR di un cedolino
 * italiano (Terziario). Best-effort: i pattern dei cedolini variano molto
 * per software paghe (Zucchetti, TeamSystem, ADP, ecc.), percio' il risultato
 * va sempre confermato/corretto dall'utente nel form di conferma.
 */
export function parsePayslipText(text: string): ParsedPayslipFields {
  const normalized = text.replace(/\s+/g, ' ');

  const net = matchAmount(normalized, [
    /netto\s+(?:a\s+)?pagare[:\s]*€?\s*([\d.,]+)/i,
    /netto\s+in\s+busta[:\s]*€?\s*([\d.,]+)/i,
    /totale\s+netto[:\s]*€?\s*([\d.,]+)/i,
  ]);

  const gross = matchAmount(normalized, [
    /totale\s+competenze[:\s]*€?\s*([\d.,]+)/i,
    /lordo[:\s]*€?\s*([\d.,]+)/i,
    /retribuzione\s+lorda[:\s]*€?\s*([\d.,]+)/i,
  ]);

  const ferieAccrued = matchAmount(normalized, [
    /ferie\s+matura(?:te|zione)[^0-9]{0,20}([\d.,]+)/i,
    /ferie[^0-9%]{0,10}([\d.,]+)\s*(?:gg|giorni)/i,
  ]);

  const rolAccrued = matchAmount(normalized, [
    /rol\s*\/?\s*ex[\s.]*fest[^0-9]{0,20}([\d.,]+)/i,
    /r\.?o\.?l\.?\s+matura(?:te|zione)[^0-9]{0,20}([\d.,]+)/i,
    /permessi[^0-9]{0,20}([\d.,]+)\s*(?:h|ore)/i,
  ]);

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

  return { net, gross, ferieAccrued, rolAccrued, periodMonth, periodYear };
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
