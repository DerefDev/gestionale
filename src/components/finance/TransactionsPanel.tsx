'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatCurrency, formatDate, toISODate } from '@/lib/format';
import type { Account, Transaction, TransactionType } from '@/types/database.types';

const CATEGORIES = ['stipendio', 'affitto', 'spesa', 'trasporti', 'abbonamenti', 'salute', 'svago', 'altro'];

export function TransactionsPanel({
  transactions,
  accounts,
  onChanged,
}: {
  transactions: Transaction[];
  accounts: Account[];
  onChanged: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [occurredOn, setOccurredOn] = useState(toISODate(new Date()));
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

    const { error: insertError } = await supabase.from('transactions').insert({
      user_id: user.id,
      account_id: accountId,
      type,
      amount: parseFloat(amount),
      category,
      description: description || null,
      occurred_on: occurredOn,
      source: 'manual',
    });

    setBusy(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setShowForm(false);
    setAmount('');
    setDescription('');
    onChanged();
  };

  const handleDelete = async (id: string) => {
    const supabase = createClient();
    await supabase.from('transactions').delete().eq('id', id);
    onChanged();
  };

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-sm">Transazioni</h2>
        <button
          onClick={() => setShowForm((s) => !s)}
          disabled={accounts.length === 0}
          className="btn-secondary text-xs"
        >
          {showForm ? 'Annulla' : '+ Nuova transazione'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="space-y-2 mb-4 border-b border-black/10 dark:border-white/10 pb-4">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Tipo</label>
              <select className="input" value={type} onChange={(e) => setType(e.target.value as TransactionType)}>
                <option value="income">Entrata</option>
                <option value="expense">Uscita</option>
              </select>
            </div>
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
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Categoria</label>
              <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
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
            <label className="label">Conto</label>
            <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Descrizione (opzionale)</label>
            <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          {error && <p className="text-sm text-negative">{error}</p>}

          <button disabled={busy} className="btn-primary w-full text-xs">
            Salva transazione
          </button>
        </form>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left opacity-60 text-xs">
              <th className="py-1.5 pr-2">Data</th>
              <th className="py-1.5 pr-2">Categoria</th>
              <th className="py-1.5 pr-2">Descrizione</th>
              <th className="py-1.5 pr-2 text-right">Importo</th>
              <th className="py-1.5"></th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id} className="border-t border-black/5 dark:border-white/5">
                <td className="py-1.5 pr-2 whitespace-nowrap">{formatDate(t.occurred_on)}</td>
                <td className="py-1.5 pr-2 capitalize">{t.category}</td>
                <td className="py-1.5 pr-2 opacity-70">{t.description ?? '-'}</td>
                <td className={`py-1.5 pr-2 text-right whitespace-nowrap ${t.type === 'income' ? 'text-positive' : 'text-negative'}`}>
                  {t.type === 'income' ? '+' : '-'}
                  {formatCurrency(Number(t.amount))}
                </td>
                <td className="py-1.5 text-right">
                  <button onClick={() => handleDelete(t.id)} className="text-xs opacity-50 hover:opacity-100 hover:text-negative">
                    elimina
                  </button>
                </td>
              </tr>
            ))}
            {transactions.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center opacity-50">
                  Nessuna transazione.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
