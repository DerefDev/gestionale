'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { friendlyDbErrorMessage } from '@/lib/supabase/errors';
import type { Category, TransactionType } from '@/types/database.types';

const NEW_CATEGORY_VALUE = '__new__';

/**
 * Select delle categorie filtrate per tipo (entrata/uscita), con
 * un'opzione "+ Nuova categoria" che rivela un campo di testo per crearne
 * una al volo (salvata su Supabase, condivisa tra transazioni e abbonamenti).
 */
export function CategorySelect({
  type,
  categories,
  value,
  onChange,
  onCategoryCreated,
}: {
  type: TransactionType;
  categories: Category[];
  value: string;
  onChange: (name: string) => void;
  onCategoryCreated: () => void;
}) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = categories.filter((c) => c.type === type);

  const handleSelectChange = (selected: string) => {
    if (selected === NEW_CATEGORY_VALUE) {
      setCreating(true);
      setNewName('');
      setError(null);
      return;
    }
    onChange(selected);
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setBusy(false);
      setError('Sessione scaduta: effettua di nuovo il login.');
      return;
    }

    const { error: insertError } = await supabase.from('categories').insert({ user_id: user.id, name, type });
    setBusy(false);

    if (insertError) {
      setError(friendlyDbErrorMessage(insertError, 'una categoria'));
      return;
    }

    setCreating(false);
    onCategoryCreated();
    onChange(name);
  };

  if (creating) {
    return (
      <div>
        <div className="flex gap-1">
          <input
            autoFocus
            className="input"
            placeholder="Nome nuova categoria"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCreate();
              }
            }}
          />
          <button
            type="button"
            onClick={handleCreate}
            disabled={busy || !newName.trim()}
            className="btn-secondary text-xs shrink-0"
          >
            {busy ? '...' : 'Salva'}
          </button>
          <button type="button" onClick={() => setCreating(false)} className="btn-secondary text-xs shrink-0">
            Annulla
          </button>
        </div>
        {error && <p className="text-xs text-negative mt-1">{error}</p>}
      </div>
    );
  }

  return (
    <select className="input" value={value} onChange={(e) => handleSelectChange(e.target.value)}>
      {filtered.map((c) => (
        <option key={c.id} value={c.name}>
          {c.name}
        </option>
      ))}
      <option value={NEW_CATEGORY_VALUE}>+ Nuova categoria...</option>
    </select>
  );
}
