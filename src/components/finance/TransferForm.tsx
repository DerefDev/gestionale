'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { toISODate } from '@/lib/format';
import type { Account } from '@/types/database.types';

/**
 * Trasferimento tra due conti propri: genera automaticamente una coppia di
 * transazioni collegate (uscita dal conto di origine, entrata su quello di
 * destinazione, stesso importo) tramite l'RPC create_transfer, cosi' i saldi
 * di entrambi i conti restano coerenti senza inserire due righe a mano.
 */
export function TransferForm({ accounts, onChanged }: { accounts: Account[]; onChanged: () => void }) {
  const [showForm, setShowForm] = useState(false);
  const [fromAccountId, setFromAccountId] = useState(accounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [occurredOn, setOccurredOn] = useState(toISODate(new Date()));
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Se il componente monta prima che useAccounts() finisca il fetch, gli
  // state iniziali restano '' per sempre (i <select> mostrano comunque il
  // primo/secondo conto per default del browser, ma internamente
  // fromAccountId/toAccountId restano vuoti): handleTransfer mostrerebbe
  // "Seleziona entrambi i conti" anche con entrambi i <select> visibilmente
  // compilati. Appena accounts arriva, sincronizza gli id non ancora impostati.
  useEffect(() => {
    if (!fromAccountId && accounts[0]) setFromAccountId(accounts[0].id);
    if (!toAccountId && (accounts[1] ?? accounts[0])) setToAccountId((accounts[1] ?? accounts[0]).id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts]);

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fromAccountId || !toAccountId) {
      setError('Seleziona entrambi i conti.');
      return;
    }
    if (fromAccountId === toAccountId) {
      setError('Il conto di origine e quello di destinazione devono essere diversi.');
      return;
    }

    setBusy(true);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('create_transfer', {
      p_from_account: fromAccountId,
      p_to_account: toAccountId,
      p_amount: parseFloat(amount),
      p_occurred_on: occurredOn,
      p_description: description || null,
    });
    setBusy(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    setShowForm(false);
    setAmount('');
    setDescription('');
    onChanged();
  };

  if (accounts.length < 2) {
    return (
      <div className="card">
        <h2 className="font-semibold text-sm mb-1">Trasferimento tra conti</h2>
        <p className="text-sm opacity-50">Servono almeno due conti per poter trasferire denaro tra loro.</p>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-sm">Trasferimento tra conti</h2>
        <button onClick={() => setShowForm((s) => !s)} className="btn-secondary text-xs">
          {showForm ? 'Annulla' : '+ Nuovo trasferimento'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleTransfer} className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Da</label>
              <select className="input" value={fromAccountId} onChange={(e) => setFromAccountId(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">A</label>
              <select className="input" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Importo</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                className="input"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Data</label>
              <input
                type="date"
                required
                className="input"
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="label">Descrizione (opzionale)</label>
            <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          {error && <p className="text-sm text-negative">{error}</p>}

          <button disabled={busy} className="btn-primary w-full text-xs">
            {busy ? 'Trasferimento...' : 'Trasferisci'}
          </button>
        </form>
      )}
    </div>
  );
}
