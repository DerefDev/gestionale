'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatCurrency, formatDate, toISODate } from '@/lib/format';
import { CategorySelect } from './CategorySelect';
import type { Account, Category, Transaction, TransactionType } from '@/types/database.types';

export function TransactionsPanel({
  transactions,
  accounts,
  categories,
  defaultAccountId,
  onChanged,
  onCategoriesChanged,
}: {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  /** Conto preselezionato (es. quello filtrato in Finanza): se impostato, il form parte già su questo conto. */
  defaultAccountId?: string;
  onChanged: () => void;
  onCategoriesChanged: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [accountId, setAccountId] = useState(defaultAccountId ?? accounts[0]?.id ?? '');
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

  // Quando in Finanza viene selezionato un conto specifico (o si torna alla
  // vista generale), il form di una nuova transazione si allinea di
  // conseguenza invece di restare sul conto scelto in precedenza.
  useEffect(() => {
    if (defaultAccountId) setAccountId(defaultAccountId);
  }, [defaultAccountId]);

  // Se non c'e' ancora una categoria selezionata, o quella selezionata non
  // appartiene piu' al tipo corrente (dopo aver cambiato Entrata/Uscita),
  // seleziona la prima categoria disponibile per quel tipo.
  useEffect(() => {
    const stillValid = categories.some((c) => c.type === type && c.name === category);
    if (!stillValid) {
      const first = categories.find((c) => c.type === type);
      setCategory(first?.name ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, categories]);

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

  const handleDelete = async (t: Transaction) => {
    const supabase = createClient();
    if (t.transfer_group_id) {
      // Un trasferimento e' una coppia di righe collegate: elimina entrambe
      // insieme, altrimenti resterebbe una sola gamba e i saldi non
      // tornerebbero piu' coerenti tra i due conti.
      await supabase.rpc('delete_transfer', { p_transfer_group_id: t.transfer_group_id });
    } else {
      await supabase.from('transactions').delete().eq('id', t.id);
    }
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
              <CategorySelect
                type={type}
                categories={categories}
                value={category}
                onChange={setCategory}
                onCategoryCreated={onCategoriesChanged}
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

      <div className="max-h-96 overflow-y-auto overflow-x-auto border border-black/10 dark:border-white/10 rounded-lg">
        <table className="w-full text-sm">
          <thead>
            {/*
              Il testo dell'intestazione e' attenuato con un colore (text-black/60),
              non con "opacity-60" sulla <tr>: opacity crea un gruppo di compositing
              che si applica anche ai discendenti, quindi renderebbe semi-trasparente
              anche lo sfondo solido delle <th> qui sotto, lasciando intravedere le
              righe che scorrono dietro durante lo scroll. Lo sfondo sticky va sulle
              singole <th> (non su <thead>/<tr>): con border-collapse: collapse
              (preflight di Tailwind) un background sull'elemento <thead>/<tr> non si
              dipinge in modo affidabile sopra le celle in tutti i browser.
            */}
            <tr className="text-left text-black/60 dark:text-white/60 text-xs">
              <th className="sticky top-0 bg-card-light dark:bg-card-dark py-1.5 pr-2">Data</th>
              <th className="sticky top-0 bg-card-light dark:bg-card-dark py-1.5 pr-2">Categoria</th>
              <th className="sticky top-0 bg-card-light dark:bg-card-dark py-1.5 pr-2">Descrizione</th>
              <th className="sticky top-0 bg-card-light dark:bg-card-dark py-1.5 pr-2 text-right">Importo</th>
              <th className="sticky top-0 bg-card-light dark:bg-card-dark py-1.5"></th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <TransactionRow
                key={t.id}
                transaction={t}
                categories={categories}
                onChanged={onChanged}
                onCategoriesChanged={onCategoriesChanged}
                onDelete={() => handleDelete(t)}
              />
            ))}
            {transactions.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-black/50 dark:text-white/50">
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

function TransactionRow({
  transaction: t,
  categories,
  onChanged,
  onCategoriesChanged,
  onDelete,
}: {
  transaction: Transaction;
  categories: Category[];
  onChanged: () => void;
  onCategoriesChanged: () => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [type, setType] = useState<TransactionType>(t.type);
  const [amount, setAmount] = useState(String(t.amount));
  const [category, setCategory] = useState(t.category);
  const [description, setDescription] = useState(t.description ?? '');
  const [occurredOn, setOccurredOn] = useState(t.occurred_on);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startEdit = () => {
    setType(t.type);
    setAmount(String(t.amount));
    setCategory(t.category);
    setDescription(t.description ?? '');
    setOccurredOn(t.occurred_on);
    setError(null);
    setEditing(true);
  };

  // Se il tipo cambia durante la modifica, la categoria scelta in precedenza
  // potrebbe non appartenere piu' al nuovo tipo (es. da "spesa" a "stipendio"
  // dopo aver cambiato Uscita -> Entrata): passa alla prima categoria valida.
  const handleTypeChange = (newType: TransactionType) => {
    setType(newType);
    if (!categories.some((c) => c.type === newType && c.name === category)) {
      setCategory(categories.find((c) => c.type === newType)?.name ?? '');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from('transactions')
      .update({
        type,
        amount: parseFloat(amount),
        category,
        description: description || null,
        occurred_on: occurredOn,
      })
      .eq('id', t.id);

    setBusy(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setEditing(false);
    onChanged();
  };

  if (editing) {
    return (
      <tr className="border-t border-black/5 dark:border-white/5">
        <td colSpan={5} className="py-2">
          <form onSubmit={handleSave} className="space-y-2 px-1">
            <div className="grid grid-cols-2 gap-2">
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
              <div>
                <label className="label">Tipo</label>
                <select className="input" value={type} onChange={(e) => handleTypeChange(e.target.value as TransactionType)}>
                  <option value="income">Entrata</option>
                  <option value="expense">Uscita</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Categoria</label>
                <CategorySelect
                  type={type}
                  categories={categories}
                  value={category}
                  onChange={setCategory}
                  onCategoryCreated={onCategoriesChanged}
                />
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
            <div>
              <label className="label">Descrizione (opzionale)</label>
              <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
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
        </td>
      </tr>
    );
  }

  return (
    <tr className="border-t border-black/5 dark:border-white/5">
      <td className="py-1.5 pr-2 whitespace-nowrap">{formatDate(t.occurred_on)}</td>
      <td className="py-1.5 pr-2 capitalize">
        {t.category}
        {t.transfer_group_id && <span className="text-black/50 dark:text-white/50 text-xs"> (trasferimento)</span>}
      </td>
      {/*
        text-black/70 invece di "opacity-70": opacity crea un layer di
        compositing separato per la cella, che in alcuni browser puo'
        essere disegnato SOPRA l'intestazione sticky durante lo scroll
        (lo stesso problema gia' risolto sopra per l'intestazione stessa) -
        qui e' ancora piu' visibile perche' e' proprio la colonna sotto
        "Descrizione" a scorrere.
      */}
      <td className="py-1.5 pr-2 text-black/70 dark:text-white/70">{t.description ?? '-'}</td>
      <td className={`py-1.5 pr-2 text-right whitespace-nowrap ${t.type === 'income' ? 'text-positive' : 'text-negative'}`}>
        {t.type === 'income' ? '+' : '-'}
        {formatCurrency(Number(t.amount))}
      </td>
      <td className="py-1.5 text-right whitespace-nowrap">
        {!t.transfer_group_id && (
          <button onClick={startEdit} className="text-xs text-black/50 dark:text-white/50 hover:opacity-100 mr-2">
            modifica
          </button>
        )}
        <button onClick={onDelete} className="text-xs text-black/50 dark:text-white/50 hover:text-negative">
          elimina
        </button>
      </td>
    </tr>
  );
}
