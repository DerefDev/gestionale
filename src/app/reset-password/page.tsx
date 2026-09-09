'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

export default function ResetPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/update-password`,
    });
    setBusy(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }
    setSent(true);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-light dark:bg-surface-dark px-4">
      <div className="card w-full max-w-sm">
        <h1 className="text-lg font-semibold mb-1">Recupera password</h1>
        <p className="text-sm opacity-70 mb-4">
          Inserisci la tua email: riceverai un link per impostare una nuova password.
        </p>

        {sent ? (
          <p className="text-sm text-positive">
            Email inviata (se l&apos;indirizzo è registrato). Controlla la posta in arrivo.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="label">Email</label>
              <input
                type="email"
                required
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            {error && <p className="text-sm text-negative">{error}</p>}

            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? 'Invio in corso...' : 'Invia link di ripristino'}
            </button>
          </form>
        )}

        <Link href="/login" className="block text-center text-xs mt-4 opacity-70 hover:opacity-100">
          Torna al login
        </Link>
      </div>
    </div>
  );
}
