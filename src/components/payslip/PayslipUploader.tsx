'use client';

import { useState } from 'react';
import { extractText, parsePayslipText, type ParsedPayslipFields } from '@/lib/ocr/parsePayslip';

export function PayslipUploader({
  onExtracted,
}: {
  onExtracted: (fields: ParsedPayslipFields, rawText: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ fields: ParsedPayslipFields; rawText: string } | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    setResult(null);
    setBusy(true);
    setProgress(0);
    try {
      const text = await extractText(file, setProgress);
      const fields = parsePayslipText(text);
      setResult({ fields, rawText: text });
      onExtracted(fields, text);
    } catch (err: any) {
      setError(err.message ?? 'Errore durante la lettura del documento.');
    } finally {
      setBusy(false);
    }
  };

  const recognizedCount = result ? Object.values(result.fields).filter((v) => v != null).length : 0;

  return (
    <div className="card">
      <h2 className="font-semibold text-sm mb-2">1. Carica il cedolino</h2>
      <p className="text-xs opacity-60 mb-3">
        Foto (JPG/PNG) o PDF. L&apos;elaborazione OCR avviene interamente nel browser: il file non
        viene mai caricato su un server. Se l&apos;OCR non funziona su un documento specifico, puoi
        comunque compilare i campi a mano nel form qui accanto.
      </p>

      <label className="btn-secondary w-full cursor-pointer justify-center">
        {busy ? `Elaborazione... ${Math.round(progress * 100)}%` : 'Scegli file'}
        <input
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
            e.target.value = '';
          }}
        />
      </label>

      {error && <p className="text-sm text-negative mt-2">{error}</p>}

      {result && (
        <div className="mt-3 text-xs">
          {recognizedCount > 0 ? (
            <p className="text-positive">
              OCR completato: {recognizedCount} campo/i riconosciuto/i automaticamente. Controlla i
              valori nel form qui accanto prima di salvare.
            </p>
          ) : (
            <p className="text-warning">
              OCR completato, ma non ho riconosciuto automaticamente nessun valore in questo
              documento (formato non previsto dai pattern di riconoscimento). Compila i campi a
              mano nel form qui accanto — il testo letto è comunque disponibile qui sotto se vuoi
              controllarlo.
            </p>
          )}
          <details className="mt-1 opacity-70">
            <summary className="cursor-pointer select-none">Testo letto dall&apos;OCR (debug)</summary>
            <pre className="whitespace-pre-wrap break-words mt-1 p-2 rounded bg-black/5 dark:bg-white/10 max-h-48 overflow-y-auto">
              {result.rawText || '(nessun testo estratto)'}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}
