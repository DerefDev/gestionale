'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { toISODate } from '@/lib/format';
import { DEMO_PAYSLIP, monthlyFerieAccrual, monthlyRolAccrual } from '@/lib/hr/ccnlTerziario';
import { INJECT_DEMO_PAYSLIP_FLAG } from '@/components/DevToolbar';
import type { Account } from '@/types/database.types';
import type { ParsedPayslipFields } from '@/lib/ocr/parsePayslip';

interface FormState {
  net: string;
  gross: string;
  ferieAccrued: string;
  rolAccrued: string;
  mensilita: string;
  periodMonth: string;
  periodYear: string;
  accountId: string;
}

function emptyState(accounts: Account[]): FormState {
  const now = new Date();
  return {
    net: '',
    gross: '',
    ferieAccrued: String(monthlyFerieAccrual()),
    rolAccrued: String(monthlyRolAccrual()),
    mensilita: '14',
    periodMonth: String(now.getMonth() + 1),
    periodYear: String(now.getFullYear()),
    accountId: accounts[0]?.id ?? '',
  };
}

export function PayslipConfirmForm({
  accounts,
  extracted,
  onSaved,
}: {
  accounts: Account[];
  extracted: { fields: ParsedPayslipFields; rawText: string } | null;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => emptyState(accounts));
  const [rawOcrText, setRawOcrText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Consuma il flag "Inietta Cedolino Demo" della Dev Toolbar al mount.
  useEffect(() => {
    try {
      if (localStorage.getItem(INJECT_DEMO_PAYSLIP_FLAG) === '1') {
        localStorage.removeItem(INJECT_DEMO_PAYSLIP_FLAG);
        applyDemo();
      }
    } catch {
      // ignora
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!form.accountId && accounts[0]) {
      setForm((f) => ({ ...f, accountId: accounts[0].id }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts]);

  function applyExtracted(fields: ParsedPayslipFields, rawText: string) {
    setRawOcrText(rawText);
    setSuccess(false);
    setForm((f) => ({
      ...f,
      net: fields.net != null ? String(fields.net) : f.net,
      gross: fields.gross != null ? String(fields.gross) : f.gross,
      ferieAccrued: fields.ferieAccrued != null ? String(fields.ferieAccrued) : f.ferieAccrued,
      rolAccrued: fields.rolAccrued != null ? String(fields.rolAccrued) : f.rolAccrued,
      periodMonth: fields.periodMonth != null ? String(fields.periodMonth) : f.periodMonth,
      periodYear: fields.periodYear != null ? String(fields.periodYear) : f.periodYear,
    }));
  }

  function applyDemo() {
    setSuccess(false);
    setRawOcrText(DEMO_PAYSLIP.rawOcrText);
    const now = new Date();
    setForm((f) => ({
      ...f,
      net: String(DEMO_PAYSLIP.net),
      gross: String(DEMO_PAYSLIP.gross),
      ferieAccrued: String(DEMO_PAYSLIP.ferieAccrued),
      rolAccrued: String(DEMO_PAYSLIP.rolAccrued),
      mensilita: String(DEMO_PAYSLIP.mensilita),
      periodMonth: String(now.getMonth() + 1),
      periodYear: String(now.getFullYear()),
    }));
  }

  // Applica i campi estratti dall'uploader OCR ogni volta che l'utente carica
  // un nuovo documento (il componente padre passa un nuovo oggetto `extracted`).
  useEffect(() => {
    if (extracted) applyExtracted(extracted.fields, extracted.rawText);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extracted]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.accountId) {
      setError('Crea prima un conto nella sezione Finanza.');
      return;
    }

    setBusy(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setBusy(false);
      return;
    }

    const periodMonth = parseInt(form.periodMonth, 10);
    const periodYear = parseInt(form.periodYear, 10);
    const net = parseFloat(form.net);

    // 1. Crea la transazione di accredito stipendio.
    const { data: transaction, error: txError } = await supabase
      .from('transactions')
      .insert({
        user_id: user.id,
        account_id: form.accountId,
        type: 'income',
        amount: net,
        category: 'stipendio',
        description: `Stipendio ${form.periodMonth}/${form.periodYear}`,
        occurred_on: toISODate(new Date(periodYear, periodMonth - 1, 27)),
        source: 'payslip',
      })
      .select()
      .single();

    if (txError || !transaction) {
      setError(txError?.message ?? 'Errore nella creazione della transazione.');
      setBusy(false);
      return;
    }

    // 2. Crea il cedolino collegato alla transazione appena creata.
    const { error: payslipError } = await supabase.from('payslips').insert({
      user_id: user.id,
      period_year: periodYear,
      period_month: periodMonth,
      gross: form.gross ? parseFloat(form.gross) : null,
      net,
      mensilita: parseInt(form.mensilita, 10),
      ferie_accrued: parseFloat(form.ferieAccrued) || 0,
      rol_accrued: parseFloat(form.rolAccrued) || 0,
      account_id: form.accountId,
      transaction_id: transaction.id,
      raw_ocr_text: rawOcrText,
    });

    setBusy(false);

    if (payslipError) {
      // Rollback della transazione se il cedolino non si e' salvato, per non
      // lasciare un accredito "orfano" senza cedolino associato.
      await supabase.from('transactions').delete().eq('id', transaction.id);
      setError(payslipError.message);
      return;
    }

    setSuccess(true);
    setForm(emptyState(accounts));
    setRawOcrText(null);
    onSaved();
  };

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-semibold text-sm">2. Conferma i dati</h2>
        <button type="button" onClick={applyDemo} className="text-xs underline opacity-60 hover:opacity-100">
          usa dati demo
        </button>
      </div>
      <p className="text-xs opacity-60 mb-3">
        Controlla/correggi i valori estratti dall&apos;OCR prima di salvare: nessun dato viene
        registrato senza la tua conferma esplicita.
      </p>

      <form onSubmit={handleSubmit} className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">Mese</label>
            <input
              type="number"
              min={1}
              max={12}
              required
              className="input"
              value={form.periodMonth}
              onChange={(e) => setForm({ ...form, periodMonth: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Anno</label>
            <input
              type="number"
              required
              className="input"
              value={form.periodYear}
              onChange={(e) => setForm({ ...form, periodYear: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">Netto in busta (€)</label>
            <input
              type="number"
              step="0.01"
              required
              className="input"
              value={form.net}
              onChange={(e) => setForm({ ...form, net: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Lordo (€, opzionale)</label>
            <input
              type="number"
              step="0.01"
              className="input"
              value={form.gross}
              onChange={(e) => setForm({ ...form, gross: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">Ferie maturate (gg)</label>
            <input
              type="number"
              step="0.01"
              className="input"
              value={form.ferieAccrued}
              onChange={(e) => setForm({ ...form, ferieAccrued: e.target.value })}
            />
          </div>
          <div>
            <label className="label">ROL/Ex-Fest. maturate (h)</label>
            <input
              type="number"
              step="0.01"
              className="input"
              value={form.rolAccrued}
              onChange={(e) => setForm({ ...form, rolAccrued: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className="label">Conto di accredito</label>
          <select
            className="input"
            value={form.accountId}
            onChange={(e) => setForm({ ...form, accountId: e.target.value })}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        {error && <p className="text-sm text-negative">{error}</p>}
        {success && <p className="text-sm text-positive">Cedolino registrato correttamente.</p>}

        <button disabled={busy || accounts.length === 0} className="btn-primary w-full">
          {busy ? 'Salvataggio...' : 'Conferma e salva cedolino'}
        </button>
      </form>
    </div>
  );
}
