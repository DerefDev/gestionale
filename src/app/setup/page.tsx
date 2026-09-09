'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function SetupPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [ownerRegistered, setOwnerRegistered] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from('app_settings')
      .select('owner_registered')
      .eq('id', true)
      .single()
      .then(({ data }) => {
        setOwnerRegistered(Boolean(data?.owner_registered));
        setChecking(false);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Le password non coincidono.');
      return;
    }
    if (password.length < 8) {
      setError('La password deve avere almeno 8 caratteri.');
      return;
    }

    setBusy(true);
    const supabase = createClient();
    const { error: signUpError } = await supabase.auth.signUp({ email, password });
    setBusy(false);

    if (signUpError) {
      setError(signUpError.message);
      return;
    }

    setInfo(
      'Account proprietario creato. Se la conferma email e\' attiva su Supabase, controlla la casella di posta prima di accedere.'
    );
    setTimeout(() => router.push('/login'), 2500);
  };

  if (checking) {
    return <CenterMessage text="Verifica configurazione in corso..." />;
  }

  if (ownerRegistered) {
    return (
      <CenterMessage text="Un proprietario e' gia' registrato su questo progetto Supabase. Vai al login.">
        <a href="/login" className="btn-primary mt-4 inline-flex">
          Vai al Login
        </a>
      </CenterMessage>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-light dark:bg-surface-dark px-4">
      <div className="card w-full max-w-sm">
        <h1 className="text-lg font-semibold mb-1">Configurazione iniziale</h1>
        <p className="text-sm opacity-70 mb-4">
          Nessun proprietario registrato su questo database. Crea il tuo account: sarà l&apos;unico
          utente ammesso.
        </p>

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
          <div>
            <label className="label">Password</label>
            <input
              type="password"
              required
              minLength={8}
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Conferma Password</label>
            <input
              type="password"
              required
              className="input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          {error && <p className="text-sm text-negative">{error}</p>}
          {info && <p className="text-sm text-positive">{info}</p>}

          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Creazione in corso...' : 'Crea account proprietario'}
          </button>
        </form>
      </div>
    </div>
  );
}

function CenterMessage({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-light dark:bg-surface-dark px-4">
      <div className="card w-full max-w-sm text-center">
        <p className="text-sm">{text}</p>
        {children}
      </div>
    </div>
  );
}
