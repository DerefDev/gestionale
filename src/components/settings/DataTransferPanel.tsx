'use client';

import { useState } from 'react';
import { exportUserData, importUserData, parseBackupFile, type ImportResult } from '@/lib/backup/dataTransfer';
import { useAuth } from '@/context/AuthProvider';

export function DataTransferPanel() {
  const { user } = useAuth();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setMessage(null);
    try {
      const backup = await exportUserData();
      const total = backup.accounts.length + backup.transactions.length + backup.payslips.length + backup.subscriptions.length;
      setMessage({ type: 'success', text: `Esportati ${total} record in un file JSON.` });
    } catch (err: any) {
      setMessage({ type: 'error', text: `Errore durante l'esportazione: ${err.message}` });
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (file: File) => {
    if (!user) return;
    setImporting(true);
    setMessage(null);
    try {
      const raw = await file.text();
      const backup = parseBackupFile(raw);
      const result: ImportResult = await importUserData(backup, user.id);
      setMessage({
        type: 'success',
        text: `Importati: ${result.accounts} conti, ${result.transactions} transazioni, ${result.payslips} cedolini, ${result.subscriptions} abbonamenti. Ricarica la pagina per vederli.`,
      });
    } catch (err: any) {
      setMessage({ type: 'error', text: `Errore durante l'importazione: ${err.message}` });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="card">
      <h2 className="font-semibold text-sm mb-1">Esporta / Importa Dati</h2>
      <p className="text-xs opacity-60 mb-3">
        Esporta un backup JSON di conti, transazioni, cedolini e abbonamenti (solo i tuoi dati,
        filtrati da Row Level Security). Puoi reimportarlo nello stesso account o in uno nuovo,
        ad esempio dopo aver ricreato l&apos;account con un&apos;altra email.
      </p>

      <div className="flex flex-wrap gap-2">
        <button onClick={handleExport} disabled={exporting} className="btn-secondary text-xs">
          {exporting ? 'Esportazione...' : 'Esporta Dati (JSON)'}
        </button>

        <label className="btn-secondary text-xs cursor-pointer">
          {importing ? 'Importazione...' : 'Importa Dati (JSON)'}
          <input
            type="file"
            accept="application/json"
            className="hidden"
            disabled={importing}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportFile(file);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {message && (
        <p className={`text-sm mt-3 ${message.type === 'success' ? 'text-positive' : 'text-negative'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
