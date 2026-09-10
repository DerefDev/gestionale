'use client';

import { Navbar } from '@/components/Navbar';
import { ResetDatabaseButton } from '@/components/settings/ResetDatabaseModal';
import { DeleteAccountButton } from '@/components/settings/DeleteAccountModal';
import { DataTransferPanel } from '@/components/settings/DataTransferPanel';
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

        <DataTransferPanel />

        <div className="card border-2 border-negative/30 space-y-4">
          <div>
            <h2 className="font-semibold text-sm mb-1 text-negative">Zona pericolosa</h2>
            <p className="text-xs opacity-60 mb-3">
              Elimina in modo permanente tutti i dati finanziari e HR di questo account (cedolini,
              transazioni, abbonamenti, conti). L&apos;accesso resta valido.
            </p>
            <ResetDatabaseButton />
          </div>

          <div className="pt-4 border-t border-negative/20">
            <p className="text-xs opacity-60 mb-3">
              Elimina definitivamente anche l&apos;account di accesso: dopo questa operazione
              email e password attuali non funzioneranno più e l&apos;app tornerà alla schermata di
              configurazione iniziale, permettendo di registrare un nuovo proprietario (anche con
              un&apos;email diversa). Esporta prima i tuoi dati se vuoi poterli reimportare.
            </p>
            <DeleteAccountButton />
          </div>
        </div>
      </main>
    </div>
  );
}
