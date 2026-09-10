'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatCurrency } from '@/lib/format';
import { friendlyDbErrorMessage } from '@/lib/supabase/errors';
import type { Account, AccountType } from '@/types/database.types';

const TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Conto corrente',
  savings: 'Risparmio',
  cash: 'Contanti',
  other: 'Altro',
};

export function AccountsPanel({
  accounts,
  onChanged,
}: {
  accounts: Account[];
  onChanged: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('checking');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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

    const { error: insertError } = await supabase.from('accounts').insert({
      user_id: user.id,
      name,
      type,
      opening_balance: parseFloat(openingBalance) || 0,
      current_balance: parseFloat(openingBalance) || 0,
    });

    setBusy(false);

    if (insertError) {
      setError(friendlyDbErrorMessage(insertError, 'un conto'));
      return;
    }

    setShowForm(false);
    setName('');
    setOpeningBalance('0');
    onChanged();
  };

  const total = accounts.reduce((sum, a) => sum + Number(a.current_balance), 0);

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-sm">Conti</h2>
        <button onClick={() => setShowForm((s) => !s)} className="btn-secondary text-xs">
          {showForm ? 'Annulla' : '+ Nuovo conto'}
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
              <label className="label">Tipo</label>
              <select className="input" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
                {Object.entries(TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Saldo iniziale</label>
              <input
                type="number"
                step="0.01"
                className="input"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
              />
            </div>
          </div>
          {error && <p className="text-sm text-negative">{error}</p>}

          <button disabled={busy} className="btn-primary w-full text-xs">
            Crea conto
          </button>
        </form>
      )}

      <ul className="space-y-2">
        {accounts.map((a) => (
          <li key={a.id} className="flex items-center justify-between text-sm">
            <span>
              {a.name} <span className="opacity-50 text-xs">({TYPE_LABELS[a.type]})</span>
            </span>
            <span className={Number(a.current_balance) < 0 ? 'text-negative' : ''}>
              {formatCurrency(Number(a.current_balance), a.currency)}
            </span>
          </li>
        ))}
        {accounts.length === 0 && <p className="text-sm opacity-50">Nessun conto. Creane uno per iniziare.</p>}
      </ul>

      {accounts.length > 0 && (
        <div className="flex items-center justify-between text-sm font-semibold mt-3 pt-3 border-t border-black/10 dark:border-white/10">
          <span>Totale</span>
          <span>{formatCurrency(total)}</span>
        </div>
      )}
    </div>
  );
}
