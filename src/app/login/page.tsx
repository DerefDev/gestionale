'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ownerRegistered, setOwnerRegistered] = useState<boolean | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from('app_settings')
      .select('*')
      .eq('id', true)
      .single()
      .then(({ data }) => setOwnerRegistered(Boolean(data?.owner_registered)));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);

    if (signInError) {
      setError(signInError.message);
      return;
    }
    router.push('/');
    router.refresh();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-light dark:bg-surface-dark px-4">
      <div className="card w-full max-w-sm">
        <h1 className="text-lg font-semibold mb-4">Accedi</h1>

        {ownerRegistered === false && (
          <p className="text-sm mb-4 rounded-lg bg-warning/10 text-warning px-3 py-2">
            Nessun proprietario registrato.{' '}
            <Link href="/setup" className="underline font-medium">
              Vai alla configurazione iniziale
            </Link>
            .
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label">Email</label>
            <input
              type="email"
              autoComplete="email"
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
              autoComplete="current-password"
              required
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <p className="text-sm text-negative">{error}</p>}

          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Accesso in corso...' : 'Accedi'}
          </button>
        </form>

        <Link href="/reset-password" className="block text-center text-xs mt-4 opacity-70 hover:opacity-100">
          Password dimenticata?
        </Link>
      </div>
    </div>
  );
}
