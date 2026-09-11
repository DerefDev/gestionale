'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatCurrency, formatDate, toISODate } from '@/lib/format';
import { friendlyDbErrorMessage } from '@/lib/supabase/errors';
import { CategorySelect } from './CategorySelect';
import type { Account, Category, Subscription } from '@/types/database.types';

function nextChargeDateFor(billingDay: number, from: Date): string {
  const candidate = new Date(from.getFullYear(), from.getMonth(), billingDay);
  if (candidate < from) candidate.setMonth(candidate.getMonth() + 1);
  return toISODate(candidate);
}

export function SubscriptionsPanel({
  subscriptions,
  accounts,
  categories,
  now,
  onChanged,
  onCategoriesChanged,
}: {
  subscriptions: Subscription[];
  accounts: Account[];
  categories: Category[];
  now: Date;
  onChanged: () => void;
  onCategoriesChanged: () => void;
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

  // Se la categoria di default ("abbonamenti") e' stata rinominata/eliminata,
  // passa alla prima categoria di spesa disponibile.
  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.type === 'expense' && c.name === category)) {
      const first = categories.find((c) => c.type === 'expense');
      if (first) setCategory(first.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories]);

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
      setError(friendlyDbErrorMessage(insertError, 'un abbonamento'));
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

  const handleDelete = async (sub: Subscription) => {
    const confirmed = confirm(
      `Eliminare definitivamente l'abbonamento "${sub.name}"? A differenza di "disattiva", questa azione cancella la riga e non e' reversibile (per tenere lo storico, usa invece "disattiva").`
    );
    if (!confirmed) return;
    const supabase = createClient();
    await supabase.from('subscriptions').delete().eq('id', sub.id);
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
              <CategorySelect
                type="expense"
                categories={categories}
                value={category}
                onChange={setCategory}
                onCategoryCreated={onCategoriesChanged}
              />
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
          <SubscriptionRow
            key={s.id}
            subscription={s}
            accounts={accounts}
            categories={categories}
            onChanged={onChanged}
            onCategoriesChanged={onCategoriesChanged}
          >
            <button onClick={() => toggleActive(s)} className="text-xs underline opacity-70 hover:opacity-100">
              {s.is_active ? 'disattiva' : 'riattiva'}
            </button>
            <button onClick={() => handleDelete(s)} className="text-xs underline opacity-70 hover:opacity-100 hover:text-negative">
              elimina
            </button>
          </SubscriptionRow>
        ))}
        {subscriptions.length === 0 && <p className="text-sm opacity-50">Nessun abbonamento configurato.</p>}
      </ul>
    </div>
  );
}

function SubscriptionRow({
  subscription: s,
  accounts,
  categories,
  onChanged,
  onCategoriesChanged,
  children,
}: {
  subscription: Subscription;
  accounts: Account[];
  categories: Category[];
  onChanged: () => void;
  onCategoriesChanged: () => void;
  children: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(s.name);
  const [amount, setAmount] = useState(String(s.amount));
  const [category, setCategory] = useState(s.category);
  const [billingDay, setBillingDay] = useState(String(s.billing_day));
  const [accountId, setAccountId] = useState(s.account_id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startEdit = () => {
    setName(s.name);
    setAmount(String(s.amount));
    setCategory(s.category);
    setBillingDay(String(s.billing_day));
    setAccountId(s.account_id);
    setError(null);
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from('subscriptions')
      .update({
        name,
        amount: parseFloat(amount),
        category,
        billing_day: parseInt(billingDay, 10),
        account_id: accountId,
      })
      .eq('id', s.id);

    setBusy(false);

    if (updateError) {
      setError(friendlyDbErrorMessage(updateError, 'un abbonamento'));
      return;
    }

    setEditing(false);
    onChanged();
  };

  if (editing) {
    return (
      <li className="rounded-lg px-2 py-2 border border-black/10 dark:border-white/10">
        <form onSubmit={handleSave} className="space-y-2">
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
              <CategorySelect
                type="expense"
                categories={categories}
                value={category}
                onChange={setCategory}
                onCategoryCreated={onCategoriesChanged}
              />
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

          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(false)} className="btn-secondary flex-1 text-xs">
              Annulla
            </button>
            <button disabled={busy} className="btn-primary flex-1 text-xs">
              {busy ? 'Salvataggio...' : 'Salva modifiche'}
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li
      className={`flex items-center justify-between text-sm rounded-lg px-2 py-1.5 ${s.is_active ? '' : 'opacity-40'}`}
    >
      <div>
        <p className="font-medium">{s.name}</p>
        <p className="text-xs opacity-60">
          Giorno {s.billing_day} · prossimo addebito {formatDate(s.next_charge_date)}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <span>{formatCurrency(Number(s.amount))}</span>
        <button onClick={startEdit} className="text-xs underline opacity-70 hover:opacity-100">
          modifica
        </button>
        {children}
      </div>
    </li>
  );
}
