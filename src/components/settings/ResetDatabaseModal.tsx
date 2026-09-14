'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const CONFIRM_PHRASE = 'CANCELLA TUTTO';

export function ResetDatabaseButton() {
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const canConfirm = confirmText === CONFIRM_PHRASE;

  const handleClose = () => {
    setOpen(false);
    setConfirmText('');
    setError(null);
    setDone(false);
  };

  const handleConfirm = async () => {
    if (!canConfirm) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('purge_user_data');
    setBusy(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setDone(true);
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-danger">
        RESET TOTALE DATABASE
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="card w-full max-w-md border-2 border-negative">
            <h2 className="text-lg font-semibold text-negative mb-2">Reset totale database</h2>

            {done ? (
              <>
                <p className="text-sm text-positive mb-4">
                  Tutti i dati (cedolini, transazioni, abbonamenti, conti) sono stati eliminati.
                  L&apos;account di login resta attivo, ed è stato ricreato il conto di default
                  &quot;Banca&quot;, vuoto — esattamente come al primo accesso.
                </p>
                <button onClick={() => { handleClose(); window.location.reload(); }} className="btn-primary w-full">
                  Chiudi
                </button>
              </>
            ) : (
              <>
                <p className="text-sm mb-3">
                  Questa azione elimina <strong>irreversibilmente</strong> tutti i cedolini, le
                  transazioni, gli abbonamenti e i conti dell&apos;account corrente, e ricrea da
                  zero il conto di default &quot;Banca&quot; (vuoto). L&apos;accesso (email/password)
                  NON viene cancellato.
                </p>
                <p className="text-sm mb-1">
                  Per confermare, digita esattamente <code className="font-mono font-bold">{CONFIRM_PHRASE}</code>:
                </p>
                <input
                  className="input mb-3"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={CONFIRM_PHRASE}
                  autoFocus
                />

                {error && <p className="text-sm text-negative mb-2">{error}</p>}

                <div className="flex gap-2">
                  <button onClick={handleClose} className="btn-secondary flex-1">
                    Annulla
                  </button>
                  <button onClick={handleConfirm} disabled={!canConfirm || busy} className="btn-danger flex-1">
                    {busy ? 'Cancellazione...' : 'Conferma cancellazione'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
