'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { toISODate } from '@/lib/format';
import {
  DEMO_PAYSLIP,
  computeMonthlyRateFromCumulative,
  monthlyFerieAccrual,
  monthlyRolAccrual,
} from '@/lib/hr/ccnlTerziario';
import { INJECT_DEMO_PAYSLIP_FLAG } from '@/components/DevToolbar';
import type { Account, LeaveBalance } from '@/types/database.types';
import type { ParsedPayslipFields } from '@/lib/ocr/parsePayslip';

interface FormState {
  net: string;
  gross: string;
  ferieBalance: string;
  rolBalance: string;
  mensilita: string;
  periodMonth: string;
  periodYear: string;
  accountId: string;
}

/**
 * Stato iniziale del form per un nuovo cedolino. ferieBalance/rolBalance
 * partono da "ultimo saldo noto + maturazione mensile CCNL stimata" come
 * SUGGERIMENTO di partenza (non e' detto sia esatto: il cedolino reale
 * riporta il saldo residuo effettivo, che tiene conto anche delle ferie/ROL
 * effettivamente goduti nel mese, cosa che l'app non puo' prevedere) -
 * l'utente lo corregge sempre guardando il proprio cedolino.
 */
function emptyState(accounts: Account[], leaveBalance: LeaveBalance | null): FormState {
  const now = new Date();
  const ferieRate = leaveBalance?.ferie_monthly_rate ?? monthlyFerieAccrual();
  const rolRate = leaveBalance?.rol_monthly_rate ?? monthlyRolAccrual();
  const estimatedFerie = Number(leaveBalance?.ferie_balance ?? 0) + ferieRate;
  const estimatedRol = Number(leaveBalance?.rol_balance ?? 0) + rolRate;
  return {
    net: '',
    gross: '',
    ferieBalance: String(Math.round(estimatedFerie * 100) / 100),
    rolBalance: String(Math.round(estimatedRol * 100) / 100),
    mensilita: '14',
    periodMonth: String(now.getMonth() + 1),
    periodYear: String(now.getFullYear()),
    accountId: accounts[0]?.id ?? '',
  };
}

export function PayslipConfirmForm({
  accounts,
  leaveBalance,
  extracted,
  onSaved,
}: {
  accounts: Account[];
  leaveBalance: LeaveBalance | null;
  extracted: { fields: ParsedPayslipFields; rawText: string } | null;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => emptyState(accounts, leaveBalance));
  const [rawOcrText, setRawOcrText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  // Ritmo di maturazione mensile rilevato dal cedolino corrente (data
  // assunzione + maturato cumulativo via OCR), se disponibile. null finche'
  // non si carica un documento da cui l'app riesce a derivarlo - in quel
  // caso il resto dell'app usa la stima CCNL di default.
  const [detectedFerieRate, setDetectedFerieRate] = useState<number | null>(null);
  const [detectedRolRate, setDetectedRolRate] = useState<number | null>(null);
  // Data di stampa del cedolino ("Stampato dd/mm/yyyy"), se l'OCR la trova:
  // usata come stima provvisoria della data di accredito (piu' vicina alla
  // realta' di un fisso "giorno 27 del mese"), finche' non arriva quella
  // vera importando l'estratto conto - vedi handleSubmit piu' sotto.
  const [extractedPrintedDate, setExtractedPrintedDate] = useState<string | null>(null);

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
      ferieBalance: fields.ferieBalance != null ? String(fields.ferieBalance) : f.ferieBalance,
      rolBalance: fields.rolBalance != null ? String(fields.rolBalance) : f.rolBalance,
      periodMonth: fields.periodMonth != null ? String(fields.periodMonth) : f.periodMonth,
      periodYear: fields.periodYear != null ? String(fields.periodYear) : f.periodYear,
    }));

    // Deriva il ritmo di maturazione reale (niente da inserire per l'utente:
    // arriva tutto dall'OCR dello stesso cedolino). Usa il periodo appena
    // estratto se presente, altrimenti quello gia' nel form.
    const periodMonth = fields.periodMonth ?? parseInt(form.periodMonth, 10) ?? null;
    const periodYear = fields.periodYear ?? parseInt(form.periodYear, 10) ?? null;
    setDetectedFerieRate(
      computeMonthlyRateFromCumulative({
        cumulative: fields.ferieMaturatiCumulative,
        hireDateISO: fields.hireDate,
        periodMonth,
        periodYear,
      })
    );
    setDetectedRolRate(
      computeMonthlyRateFromCumulative({
        cumulative: fields.rolMaturatiCumulative,
        hireDateISO: fields.hireDate,
        periodMonth,
        periodYear,
      })
    );
    setExtractedPrintedDate(fields.printedDate);
  }

  function applyDemo() {
    setSuccess(false);
    setRawOcrText(DEMO_PAYSLIP.rawOcrText);
    setExtractedPrintedDate(null);
    const now = new Date();
    setForm((f) => ({
      ...f,
      net: String(DEMO_PAYSLIP.net),
      gross: String(DEMO_PAYSLIP.gross),
      ferieBalance: String(DEMO_PAYSLIP.ferieBalance),
      rolBalance: String(DEMO_PAYSLIP.rolBalance),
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
    const description = `Stipendio ${form.periodMonth}/${form.periodYear}`;

    // 0. Lo stipendio arriva tipicamente in banca il mese successivo (o
    // dopo) rispetto al mese di competenza del cedolino: se l'estratto
    // conto con quell'accredito e' gia' stato importato PRIMA di questo
    // cedolino, esiste gia' una transazione di entrata con lo stesso
    // importo netto, non ancora collegata a nessun cedolino. In quel caso
    // la riusiamo (correggendone categoria/descrizione) invece di creare
    // una seconda transazione duplicata - stesso importo, stessa data
    // reale, un solo accredito. Il match e' sempre per importo, mai per il
    // nome del datore di lavoro nella causale.
    const windowStart = toISODate(new Date(periodYear, periodMonth - 1, 1));
    const windowEnd = toISODate(new Date(periodYear, periodMonth + 2, 0));

    const [{ data: candidates }, { data: linkedPayslips }] = await Promise.all([
      supabase
        .from('transactions')
        .select('*')
        .eq('user_id', user.id)
        .eq('type', 'income')
        .eq('amount', net)
        .gte('occurred_on', windowStart)
        .lte('occurred_on', windowEnd)
        .order('occurred_on', { ascending: true }),
      supabase.from('payslips').select('transaction_id').not('transaction_id', 'is', null),
    ]);

    const alreadyLinkedIds = new Set((linkedPayslips ?? []).map((p) => p.transaction_id));
    const existingTransaction = (candidates ?? []).find((t) => !alreadyLinkedIds.has(t.id)) ?? null;

    let transactionId: string;
    let salaryDateConfirmed: boolean;

    if (existingTransaction) {
      // Riusa la transazione gia' importata dall'estratto conto: e' gia' la
      // data reale di accredito, non serve altro che allinearne
      // categoria/descrizione a quelle di un accredito stipendio "normale".
      const { error: updateError } = await supabase
        .from('transactions')
        .update({ category: 'stipendio', description, source: 'payslip' })
        .eq('id', existingTransaction.id);

      if (updateError) {
        setError(updateError.message);
        setBusy(false);
        return;
      }

      transactionId = existingTransaction.id;
      salaryDateConfirmed = true;
    } else {
      // Nessuna transazione da riusare: creane una nuova con una data
      // PROVVISORIA - verra' corretta con la data reale di accredito
      // quando/se importerai l'estratto conto di quel mese (vedi
      // StatementImporter.tsx). Preferisce la data di stampa del cedolino
      // stesso ("Stampato dd/mm/yyyy", estratta dall'OCR - di solito piu'
      // vicina alla realta' dello stipendio, accreditato il mese
      // successivo, rispetto a una stima fissa), altrimenti il giorno 27
      // del mese di competenza.
      const provisionalDate = extractedPrintedDate ?? toISODate(new Date(periodYear, periodMonth - 1, 27));
      const { data: transaction, error: txError } = await supabase
        .from('transactions')
        .insert({
          user_id: user.id,
          account_id: form.accountId,
          type: 'income',
          amount: net,
          category: 'stipendio',
          description,
          occurred_on: provisionalDate,
          source: 'payslip',
        })
        .select()
        .single();

      if (txError || !transaction) {
        setError(txError?.message ?? 'Errore nella creazione della transazione.');
        setBusy(false);
        return;
      }

      transactionId = transaction.id;
      salaryDateConfirmed = false;
    }

    // 2. Crea il cedolino collegato alla transazione (nuova o riusata).
    const { error: payslipError } = await supabase.from('payslips').insert({
      user_id: user.id,
      period_year: periodYear,
      period_month: periodMonth,
      gross: form.gross ? parseFloat(form.gross) : null,
      net,
      mensilita: parseInt(form.mensilita, 10),
      ferie_balance: parseFloat(form.ferieBalance) || 0,
      rol_balance: parseFloat(form.rolBalance) || 0,
      ferie_monthly_rate: detectedFerieRate,
      rol_monthly_rate: detectedRolRate,
      account_id: form.accountId,
      transaction_id: transactionId,
      salary_date_confirmed: salaryDateConfirmed,
      raw_ocr_text: rawOcrText,
    });

    setBusy(false);

    if (payslipError) {
      // Rollback: se il cedolino non si e' salvato, non lasciare un
      // accredito "orfano" senza cedolino associato. Se la transazione era
      // stata riusata (gia' esistente da un estratto conto), NON la
      // cancelliamo - resta comunque una transazione valida, ripristiniamo
      // solo categoria/descrizione/source come prima del tentativo.
      if (existingTransaction) {
        await supabase
          .from('transactions')
          .update({
            category: existingTransaction.category,
            description: existingTransaction.description,
            source: existingTransaction.source,
          })
          .eq('id', existingTransaction.id);
      } else {
        await supabase.from('transactions').delete().eq('id', transactionId);
      }
      setError(payslipError.message);
      return;
    }

    setSuccess(true);
    setForm(emptyState(accounts, leaveBalance));
    setRawOcrText(null);
    setDetectedFerieRate(null);
    setDetectedRolRate(null);
    setExtractedPrintedDate(null);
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
            <label className="label">Ferie residue (gg)</label>
            <input
              type="number"
              step="0.01"
              className="input"
              value={form.ferieBalance}
              onChange={(e) => setForm({ ...form, ferieBalance: e.target.value })}
            />
            <p className="text-[10px] opacity-50 mt-0.5">
              Saldo totale residuo indicato sul cedolino, non un incremento.
            </p>
          </div>
          <div>
            <label className="label">ROL/Ex-Fest. residui (h)</label>
            <input
              type="number"
              step="0.01"
              className="input"
              value={form.rolBalance}
              onChange={(e) => setForm({ ...form, rolBalance: e.target.value })}
            />
            <p className="text-[10px] opacity-50 mt-0.5">
              Saldo totale residuo indicato sul cedolino, non un incremento.
            </p>
          </div>
        </div>

        {(detectedFerieRate != null || detectedRolRate != null) && (
          <p className="text-xs rounded-lg bg-positive/10 text-positive px-3 py-2">
            Ritmo di maturazione rilevato dal cedolino:{' '}
            {detectedFerieRate != null && <>{detectedFerieRate.toFixed(2)} gg/mese ferie</>}
            {detectedFerieRate != null && detectedRolRate != null && ', '}
            {detectedRolRate != null && <>{detectedRolRate.toFixed(2)} h/mese ROL</>}. Verrà usato al posto
            della stima CCNL generica per le proiezioni future.
          </p>
        )}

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
