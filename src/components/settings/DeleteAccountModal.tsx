'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const CONFIRM_PHRASE = 'ELIMINA ACCOUNT';

export function DeleteAccountButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canConfirm = confirmText === CONFIRM_PHRASE;

  const handleClose = () => {
    setOpen(false);
    setConfirmText('');
    setError(null);
  };

  const handleConfirm = async () => {
    if (!canConfirm) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();

    const { error: rpcError } = await supabase.rpc('delete_own_account');
    if (rpcError) {
      setBusy(false);
      setError(rpcError.message);
      return;
    }

    // La riga in auth.users non esiste piu': chiudiamo comunque la sessione
    // locale (cookie/localStorage) per ripulire il token ormai orfano.
    await supabase.auth.signOut();
    router.push('/setup');
    router.refresh();
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-danger">
        ELIMINA ACCOUNT
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="card w-full max-w-md border-2 border-negative">
            <h2 className="text-lg font-semibold text-negative mb-2">Elimina account</h2>

            <p className="text-sm mb-3">
              Questa azione elimina <strong>irreversibilmente</strong> tutti i dati (cedolini,
              transazioni, abbonamenti, conti) <strong>e anche l&apos;account di accesso stesso</strong>{' '}
              (email/password). A differenza del &quot;Reset totale database&quot;, dopo questa
              operazione non potrai più accedere con queste credenziali: verrai riportato alla
              schermata di configurazione iniziale, dove potrai registrare un nuovo proprietario
              (anche con un&apos;email diversa).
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
                {busy ? 'Eliminazione...' : 'Elimina account definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
