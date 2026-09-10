'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatCurrency, formatDate, toISODate } from '@/lib/format';
import type { Account, Subscription } from '@/types/database.types';

function nextChargeDateFor(billingDay: number, from: Date): string {
  const candidate = new Date(from.getFullYear(), from.getMonth(), billingDay);
  if (candidate < from) candidate.setMonth(candidate.getMonth() + 1);
  return toISODate(candidate);
}

export function SubscriptionsPanel({
  subscriptions,
  accounts,
  now,
  onChanged,
}: {
  subscriptions: Subscription[];
  accounts: Account[];
  now: Date;
  onChanged: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('abbonamenti');
  const [billingDay, setBillingDay] = useState('1');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Se il componente monta prima che useAccounts() finisca il fetch, lo
  // state iniziale resta '' per sempre (il <select> mostra comunque il primo
  // conto per default del browser, ma internamente accountId resta vuoto):
  // handleCreate farebbe un return silenzioso senza alcun feedback. Appena
  // accounts arriva, sincronizza accountId se non e' stato ancora impostato.
  useEffect(() => {
    if (!accountId && accounts[0]) setAccountId(accounts[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!accountId) {
      setError('Nessun conto selezionato: crea prima un conto nella sezione Finanza.');
      return;
    }
    setBusy(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setBusy(false);
      setError('Sessione scaduta: effettua di nuovo il login.');
      return;
    }

    const day = parseInt(billingDay, 10);
    const { error: insertError } = await supabase.from('subscriptions').insert({
      user_id: user.id,
      name,
      amount: parseFloat(amount),
      category,
      account_id: accountId,
      billing_day: day,
      is_active: true,
      next_charge_date: nextChargeDateFor(day, now),
    });

    setBusy(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setShowForm(false);
    setName('');
    setAmount('');
    onChanged();
  };

  const toggleActive = async (sub: Subscription) => {
    const supabase = createClient();
    // Soft delete: is_active = false, il record resta per storico/analytics.
    await supabase.from('subscriptions').update({ is_active: !sub.is_active }).eq('id', sub.id);
    onChanged();
  };

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-sm">Abbonamenti</h2>
        <button
          onClick={() => setShowForm((s) => !s)}
          disabled={accounts.length === 0}
          className="btn-secondary text-xs"
        >
          {showForm ? 'Annulla' : '+ Nuovo abbonamento'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="space-y-2 mb-4 border-b border-black/10 dark:border-white/10 pb-4">
          <div>
            <label className="label">Nome</label>
            <input required className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Importo mensile</label>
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
              <label className="label">Giorno addebito (1-28)</label>
              <input
                type="number"
                min="1"
                max="28"
                required
                className="input"
                value={billingDay}
                onChange={(e) => setBillingDay(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Categoria</label>
              <input className="input" value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
            <div>
              <label className="label">Conto di addebito</label>
              <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {error && <p className="text-sm text-negative">{error}</p>}

          <button disabled={busy} className="btn-primary w-full text-xs">
            Crea abbonamento
          </button>
        </form>
      )}

      <ul className="space-y-2">
        {subscriptions.map((s) => (
          <li
            key={s.id}
            className={`flex items-center justify-between text-sm rounded-lg px-2 py-1.5 ${
              s.is_active ? '' : 'opacity-40'
            }`}
          >
            <div>
              <p className="font-medium">{s.name}</p>
              <p className="text-xs opacity-60">
                Giorno {s.billing_day} · prossimo addebito {formatDate(s.next_charge_date)}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span>{formatCurrency(Number(s.amount))}</span>
              <button onClick={() => toggleActive(s)} className="text-xs underline opacity-70 hover:opacity-100">
                {s.is_active ? 'disattiva' : 'riattiva'}
              </button>
            </div>
          </li>
        ))}
        {subscriptions.length === 0 && <p className="text-sm opacity-50">Nessun abbonamento configurato.</p>}
      </ul>
    </div>
  );
}
