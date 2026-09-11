'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSimulatedDate } from '@/context/SimulatedDateProvider';
import { createClient } from '@/lib/supabase/client';
import { toISODate } from '@/lib/format';
import { useAuth } from '@/context/AuthProvider';

/**
 * Flag in localStorage consumato da <PayslipConfirmForm> al mount per
 * pre-compilare il form con i dati del cedolino demo. Usare localStorage (e
 * non un semplice CustomEvent) evita race condition con la navigazione verso
 * /payslips: il flag resta finche' la pagina non lo consuma esplicitamente.
 */
export const INJECT_DEMO_PAYSLIP_FLAG = 'dev_inject_demo_payslip';

export function DevToolbar() {
  const { isTestMode, now, simulatedDate, setSimulatedDate, clearSimulatedDate } = useSimulatedDate();
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isTestMode) return null;

  const handleDateChange = (value: string) => {
    if (!value) return clearSimulatedDate();
    setSimulatedDate(new Date(value + 'T12:00:00'));
  };

  const handleSimulateCharge = async () => {
    if (!user) {
      setStatus('Effettua il login per simulare gli addebiti.');
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc('charge_my_due_subscriptions', {
        as_of: toISODate(now),
      });
      if (error) throw error;
      setStatus(`Addebiti simulati: ${data} addebito/i registrato/i (conta anche più cicli arretrati per lo stesso abbonamento) al ${toISODate(now)}.`);
    } catch (err: any) {
      setStatus(`Errore: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleInjectDemo = () => {
    try {
      localStorage.setItem(INJECT_DEMO_PAYSLIP_FLAG, '1');
    } catch {
      // ignora
    }
    router.push('/payslips');
    setStatus('Cedolino demo iniettato nel form (vai su Cedolini & Ferie).');
  };

  return (
    <div className="fixed bottom-3 right-3 z-50 w-[300px] text-xs font-mono">
      <div className="rounded-xl border-2 border-warning bg-warning/10 backdrop-blur shadow-lg overflow-hidden">
        <button
          onClick={() => setOpen((o) => !o)}
          className="w-full flex items-center justify-between px-3 py-2 bg-warning text-white font-bold"
        >
          <span>DEV TOOLBAR — TEST MODE</span>
          <span>{open ? '▾' : '▸'}</span>
        </button>

        {open && (
          <div className="p-3 space-y-3 bg-surface-light dark:bg-elevated-dark text-text-light dark:text-text-dark">
            <div>
              <label className="label">Data Simulata (Time-Travel)</label>
              <input
                type="date"
                className="input"
                value={simulatedDate ? toISODate(simulatedDate) : ''}
                onChange={(e) => handleDateChange(e.target.value)}
              />
              <p className="mt-1 text-[10px] opacity-60">
                Ora effettiva: {toISODate(now)} {simulatedDate ? '(simulata)' : '(reale)'}
              </p>
            </div>

            <button onClick={handleSimulateCharge} disabled={busy} className="btn-secondary w-full text-xs">
              Simula Addebito Abbonamenti
            </button>

            <button onClick={handleInjectDemo} className="btn-secondary w-full text-xs">
              Inietta Cedolino Demo
            </button>

            {status && <p className="text-[11px] leading-snug opacity-80 break-words">{status}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
