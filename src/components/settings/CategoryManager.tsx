'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { friendlyDbErrorMessage } from '@/lib/supabase/errors';
import { useCategories } from '@/lib/hooks/useCategories';
import type { TransactionType } from '@/types/database.types';

export function CategoryManager() {
  const { categories, refresh } = useCategories();
  const [error, setError] = useState<string | null>(null);

  const income = categories.filter((c) => c.type === 'income');
  const expense = categories.filter((c) => c.type === 'expense');

  const handleDelete = async (id: string, name: string) => {
    const confirmed = confirm(
      `Eliminare la categoria "${name}"? Le transazioni/abbonamenti che la usano già non vengono modificati, ma non potrai più selezionarla per nuove voci.`
    );
    if (!confirmed) return;
    const supabase = createClient();
    await supabase.from('categories').delete().eq('id', id);
    refresh();
  };

  return (
    <div className="card">
      <h2 className="font-semibold text-sm mb-3">Categorie</h2>
      <p className="text-xs opacity-60 mb-3">
        Usate nei form di transazioni e abbonamenti. Puoi aggiungerne di nuove direttamente da lì
        (opzione &quot;+ Nuova categoria...&quot;) oppure eliminarle da qui.
      </p>

      {error && <p className="text-sm text-negative mb-2">{error}</p>}

      <div className="grid sm:grid-cols-2 gap-4">
        <CategoryGroup
          title="Entrate"
          type="income"
          categories={income}
          onDelete={handleDelete}
          onCreated={refresh}
          onError={setError}
        />
        <CategoryGroup
          title="Uscite"
          type="expense"
          categories={expense}
          onDelete={handleDelete}
          onCreated={refresh}
          onError={setError}
        />
      </div>
    </div>
  );
}

function CategoryGroup({
  title,
  type,
  categories,
  onDelete,
  onCreated,
  onError,
}: {
  title: string;
  type: TransactionType;
  categories: { id: string; name: string }[];
  onDelete: (id: string, name: string) => void;
  onCreated: () => void;
  onError: (message: string | null) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const handleAdd = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusy(true);
    onError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setBusy(false);
      onError('Sessione scaduta: effettua di nuovo il login.');
      return;
    }

    const { error } = await supabase.from('categories').insert({ user_id: user.id, name: trimmed, type });
    setBusy(false);

    if (error) {
      onError(friendlyDbErrorMessage(error, 'una categoria'));
      return;
    }

    setName('');
    setAdding(false);
    onCreated();
  };

  return (
    <div>
      <p className="text-xs font-medium opacity-70 mb-1.5">{title}</p>
      <ul className="space-y-1">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center justify-between text-sm rounded px-2 py-1 bg-black/5 dark:bg-white/5">
            <span>{c.name}</span>
            <button
              onClick={() => onDelete(c.id, c.name)}
              className="text-xs opacity-50 hover:opacity-100 hover:text-negative"
            >
              elimina
            </button>
          </li>
        ))}
        {categories.length === 0 && <p className="text-xs opacity-50 py-1">Nessuna categoria.</p>}
      </ul>

      {adding ? (
        <div className="flex gap-1 mt-2">
          <input
            autoFocus
            className="input text-sm"
            placeholder="Nome categoria"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
          />
          <button onClick={handleAdd} disabled={busy || !name.trim()} className="btn-secondary text-xs shrink-0">
            Salva
          </button>
          <button onClick={() => setAdding(false)} className="btn-secondary text-xs shrink-0">
            Annulla
          </button>
        </div>
      ) : (
        <button onClick={() => setAdding(true)} className="text-xs underline opacity-60 hover:opacity-100 mt-2">
          + Aggiungi categoria
        </button>
      )}
    </div>
  );
}
