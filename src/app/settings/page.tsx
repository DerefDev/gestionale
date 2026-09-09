'use client';

import { Navbar } from '@/components/Navbar';
import { ResetDatabaseButton } from '@/components/settings/ResetDatabaseModal';
import { useAuth } from '@/context/AuthProvider';

const APP_ENV = process.env.NEXT_PUBLIC_APP_ENV ?? 'development';
const IS_TEST_MODE = process.env.NEXT_PUBLIC_ENABLE_TEST_MODE === 'true';

export default function SettingsPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-6 space-y-6">
        <h1 className="text-xl font-semibold">Impostazioni</h1>

        <div className="card">
          <h2 className="font-semibold text-sm mb-3">Account</h2>
          <dl className="text-sm space-y-1">
            <div className="flex justify-between">
              <dt className="opacity-60">Email</dt>
              <dd>{user?.email}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="opacity-60">Ambiente</dt>
              <dd className="uppercase">{APP_ENV}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="opacity-60">Dev Toolbar</dt>
              <dd>{IS_TEST_MODE ? 'Attiva' : 'Disattivata'}</dd>
            </div>
          </dl>
        </div>

        <div className="card border-2 border-negative/30">
          <h2 className="font-semibold text-sm mb-1 text-negative">Zona pericolosa</h2>
          <p className="text-xs opacity-60 mb-3">
            Elimina in modo permanente tutti i dati finanziari e HR di questo account (cedolini,
            transazioni, abbonamenti, conti). L&apos;accesso resta valido.
          </p>
          <ResetDatabaseButton />
        </div>
      </main>
    </div>
  );
}
