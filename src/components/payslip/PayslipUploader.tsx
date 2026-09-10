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

  const handleFile = async (file: File) => {
    setError(null);
    setBusy(true);
    setProgress(0);
    try {
      const text = await extractText(file, setProgress);
      const fields = parsePayslipText(text);
      onExtracted(fields, text);
    } catch (err: any) {
      setError(err.message ?? 'Errore durante la lettura del documento.');
    } finally {
      setBusy(false);
    }
  };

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
    </div>
  );
}
