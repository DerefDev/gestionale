'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { extractText } from '@/lib/ocr/parsePayslip';
import { parseStatementExcel, parseStatementText, type ParsedStatementRow } from '@/lib/statements/parseStatement';
import { guessCategoryFromDescription } from '@/lib/statements/categorize';
import { formatMonthYear } from '@/lib/format';
import { CategorySelect } from './CategorySelect';
import type { Account, Category, TransactionType } from '@/types/database.types';

interface DuplicateWarning {
  label: string;
  /**
   * 'payslip': la riga corrisponde per importo a un cedolino gia' registrato
   * la cui transazione stipendio non ha ancora una data reale di accredito
   * (payslips.salary_date_confirmed = false). Se l'utente seleziona
   * comunque la riga, al salvataggio NON viene inserita una nuova
   * transazione: si aggiorna solo la data di quella gia' esistente, cosi'
   * lo stipendio non viene conteggiato due volte. Vedi anche
   * PayslipConfirmForm, che gestisce il caso opposto (estratto conto
   * importato prima del cedolino).
   *
   * 'subscription': la riga corrisponde per importo e data (±10 giorni) a
   * un addebito gia' registrato dall'automazione abbonamenti
   * (transactions.source = 'subscription'). Se l'utente la seleziona
   * comunque, si comporta come una riga normale (nuova transazione): serve
   * per i casi in cui NON e' davvero un doppione (es. un secondo addebito
   * imprevisto dello stesso importo).
   */
  kind: 'payslip' | 'subscription';
  payslipId?: string;
  transactionId?: string;
}

interface EditableRow extends ParsedStatementRow {
  included: boolean;
  category: string;
  duplicateWarning?: DuplicateWarning;
}

const EXCEL_EXTENSIONS = /\.(xlsx|xls|csv)$/i;

function defaultCategoryFor(type: TransactionType, categories: Category[]): string {
  // "altro" e' pensato come cestino generico per tutto cio' che nessuna
  // regola/euristica riconosce: va cercato esplicitamente per nome, non
  // dedotto prendendo "la prima categoria del tipo" nell'array (che arriva
  // ordinato ALFABETICAMENTE da useCategories - "abbonamenti" precede
  // "affitto" e "altro" nell'alfabeto, quindi finiva per diventare il
  // default per qualunque spesa non riconosciuta, es. bollette luce/gas o
  // ricariche prepagate scambiate per abbonamenti).
  const altro = categories.find((c) => c.type === type && c.name.toLowerCase() === 'altro');
  if (altro) return altro.name;
  return categories.find((c) => c.type === type)?.name ?? 'altro';
}

function daysBetween(isoA: string, isoB: string): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.abs((new Date(isoA + 'T00:00:00').getTime() - new Date(isoB + 'T00:00:00').getTime()) / msPerDay);
}

/**
 * Importa in blocco le transazioni di un estratto conto su un conto scelto,
 * sia da file Excel/CSV (l'export tipico delle banche) sia da foto/PDF via
 * OCR (stessa pipeline client-side usata per i cedolini: nessun file lascia
 * mai il browser). Il parsing di entrambi i formati è euristico, quindi il
 * risultato è sempre una tabella editabile — riga per riga puoi correggere,
 * escludere o ricategorizzare — prima di salvare qualunque cosa su Supabase.
 */
export function StatementImporter({
  accounts,
  categories,
  onImported,
  onCategoriesChanged,
}: {
  accounts: Account[];
  categories: Category[];
  onImported: () => void;
  onCategoriesChanged: () => void;
}) {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<EditableRow[] | null>(null);
  const [saving, setSaving] = useState(false);

  // Se il componente monta prima che useAccounts() finisca il fetch, lo
  // state iniziale resta '' per sempre (il <select> mostra comunque il primo
  // conto per default del browser, ma internamente accountId resta vuoto).
  // Appena accounts arriva, sincronizza accountId se non e' stato ancora impostato.
  useEffect(() => {
    if (!accountId && accounts[0]) setAccountId(accounts[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts]);

  const handleFile = async (file: File) => {
    setError(null);
    setRows(null);
    setBusy(true);
    setProgress(0);
    try {
      const isExcel = EXCEL_EXTENSIONS.test(file.name);
      const parsed = isExcel ? await parseStatementExcel(file) : parseStatementText(await extractText(file, setProgress));

      if (parsed.length === 0) {
        setError(
          'Non ho trovato transazioni riconoscibili in questo file. Prova un altro formato di esportazione, oppure verifica che il documento contenga righe con data e importo.'
        );
        return;
      }

      const supabase = createClient();

      // Due fonti di possibili doppioni, controllate in parallelo:
      // 1. Cedolini gia' registrati la cui transazione stipendio non ha
      //    ancora una data reale di accredito (payslips.salary_date_confirmed
      //    = false): un'entrata con lo stesso netto e' quasi certamente lo
      //    stesso stipendio, non un secondo accredito.
      // 2. Addebiti gia' registrati dall'automazione abbonamenti
      //    (transactions.source = 'subscription'): un'uscita con lo stesso
      //    importo a pochi giorni di distanza e' quasi certamente lo stesso
      //    addebito ricorrente, non uno aggiuntivo.
      const [{ data: unreconciledPayslips }, { data: subscriptionCharges }] = await Promise.all([
        supabase
          .from('payslips')
          .select('id, net, period_month, period_year, transaction_id')
          .eq('salary_date_confirmed', false)
          .not('transaction_id', 'is', null),
        supabase.from('transactions').select('id, amount, occurred_on, description').eq('source', 'subscription'),
      ]);

      const availablePayslips = (unreconciledPayslips ?? []).slice();
      const availableSubscriptionCharges = (subscriptionCharges ?? []).slice();

      setRows(
        parsed.map((r) => {
          let duplicateWarning: DuplicateWarning | undefined;

          if (r.type === 'income') {
            const idx = availablePayslips.findIndex((p) => Math.abs(Number(p.net) - r.amount) < 0.005);
            if (idx !== -1) {
              const p = availablePayslips[idx];
              availablePayslips.splice(idx, 1); // non riusare lo stesso cedolino per piu' righe
              duplicateWarning = {
                kind: 'payslip',
                payslipId: p.id,
                transactionId: p.transaction_id as string,
                label: `Cedolino ${formatMonthYear(p.period_month, p.period_year)} già caricato nel gestionale`,
              };
            }
          } else {
            const idx = availableSubscriptionCharges.findIndex(
              (tx) => Math.abs(Number(tx.amount) - r.amount) < 0.005 && daysBetween(tx.occurred_on, r.occurredOn) <= 10
            );
            if (idx !== -1) {
              const tx = availableSubscriptionCharges[idx];
              availableSubscriptionCharges.splice(idx, 1); // non riusare lo stesso addebito per piu' righe
              duplicateWarning = {
                kind: 'subscription',
                label: `${tx.description ?? 'Abbonamento'} già presente nel gestionale`,
              };
            }
          }

          return {
            ...r,
            // Un possibile doppione parte deselezionato: l'utente lo vede
            // sempre in tabella, con la spiegazione sotto, e decide lui se
            // selezionarlo (per correggere la data di un cedolino, o perche'
            // non e' davvero un doppione).
            included: duplicateWarning == null,
            category:
              duplicateWarning?.kind === 'payslip'
                ? 'stipendio'
                : (guessCategoryFromDescription(r.description, r.type, categories) ?? defaultCategoryFor(r.type, categories)),
            duplicateWarning,
          };
        })
      );
    } catch (err: any) {
      setError(err.message ?? 'Errore durante la lettura del file.');
    } finally {
      setBusy(false);
    }
  };

  const updateRow = (idx: number, patch: Partial<EditableRow>) => {
    setRows((prev) => (prev ? prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)) : prev));
  };

  const includedRows = rows?.filter((r) => r.included) ?? [];
  const includedCount = includedRows.length;
  const reconcileCount = includedRows.filter((r) => r.duplicateWarning?.kind === 'payslip').length;
  const insertCount = includedCount - reconcileCount;
  const duplicateCount = rows?.filter((r) => r.duplicateWarning).length ?? 0;

  const handleImport = async () => {
    if (!rows || !accountId) return;
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSaving(false);
      setError('Sessione scaduta: effettua di nuovo il login.');
      return;
    }

    const included = rows.filter((r) => r.included);
    if (included.length === 0) {
      setSaving(false);
      setError('Seleziona almeno una transazione da importare.');
      return;
    }

    const toReconcile = included.filter((r) => r.duplicateWarning?.kind === 'payslip');
    const toInsert = included.filter((r) => r.duplicateWarning?.kind !== 'payslip');

    // Riga per riga: aggiorna solo la data della transazione stipendio gia'
    // esistente (mai una nuova transazione) e marca il cedolino come
    // riconciliato, cosi' non verra' piu' proposto come match in futuro.
    for (const r of toReconcile) {
      const { error: updateTxError } = await supabase
        .from('transactions')
        .update({ occurred_on: r.occurredOn })
        .eq('id', r.duplicateWarning!.transactionId!);
      if (updateTxError) {
        setSaving(false);
        setError(updateTxError.message);
        return;
      }
      const { error: updatePayslipError } = await supabase
        .from('payslips')
        .update({ salary_date_confirmed: true })
        .eq('id', r.duplicateWarning!.payslipId!);
      if (updatePayslipError) {
        setSaving(false);
        setError(updatePayslipError.message);
        return;
      }
    }

    if (toInsert.length > 0) {
      const rowsToInsert = toInsert.map((r) => ({
        user_id: user.id,
        account_id: accountId,
        type: r.type,
        amount: r.amount,
        category: r.category,
        description: r.description || null,
        occurred_on: r.occurredOn,
        source: 'statement_import' as const,
      }));
      const { error: insertError } = await supabase.from('transactions').insert(rowsToInsert);
      if (insertError) {
        setSaving(false);
        setError(insertError.message);
        return;
      }
    }

    setSaving(false);
    setRows(null);
    onImported();
  };

  return (
    <div className="card">
      <h2 className="font-semibold text-sm mb-1">Importa estratto conto</h2>
      <p className="text-xs opacity-60 mb-3">
        Carica un file Excel/CSV esportato dalla tua banca, oppure una foto/PDF dell&apos;estratto
        conto (lettura OCR, elaborata interamente nel browser). Controlla e correggi le
        transazioni riconosciute prima di importarle: nessun dato viene salvato automaticamente.
      </p>

      <div className="grid grid-cols-2 gap-2 mb-3">
        <div>
          <label className="label">Conto di destinazione</label>
          <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">File</label>
          <label className="btn-secondary w-full cursor-pointer justify-center">
            {busy ? `Elaborazione... ${Math.round(progress * 100)}%` : 'Scegli file'}
            <input
              type="file"
              accept=".xlsx,.xls,.csv,image/*,application/pdf"
              className="hidden"
              disabled={busy || !accountId}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {accounts.length === 0 && (
        <p className="text-sm opacity-50">Crea prima un conto nella sezione Finanza.</p>
      )}
      {error && <p className="text-sm text-negative">{error}</p>}

      {rows && rows.length > 0 && (
        <div className="mt-2">
          <div className="max-h-96 overflow-y-auto overflow-x-auto border border-black/10 dark:border-white/10 rounded-lg">
            <table className="w-full text-sm">
              <thead>
                {/*
                  Il testo dell'intestazione e' attenuato con un colore
                  (text-black/60), non con "opacity-60" sulla <tr>: opacity crea un
                  gruppo di compositing che si applica anche ai discendenti, quindi
                  renderebbe semi-trasparente anche lo sfondo solido delle <th> qui
                  sotto. Lo sfondo sticky va sulle singole <th> (non su <thead>/<tr>):
                  con border-collapse: collapse (preflight di Tailwind) un background
                  sull'elemento <thead>/<tr> non si dipinge in modo affidabile sopra
                  le celle in tutti i browser.
                */}
                <tr className="text-left text-black/60 dark:text-white/60 text-xs">
                  <th className="sticky top-0 bg-card-light dark:bg-card-dark py-1.5 px-2"></th>
                  <th className="sticky top-0 bg-card-light dark:bg-card-dark py-1.5 px-2">Data</th>
                  <th className="sticky top-0 bg-card-light dark:bg-card-dark py-1.5 px-2">Descrizione</th>
                  <th className="sticky top-0 bg-card-light dark:bg-card-dark py-1.5 px-2">Tipo</th>
                  <th className="sticky top-0 bg-card-light dark:bg-card-dark py-1.5 px-2">Categoria</th>
                  <th className="sticky top-0 bg-card-light dark:bg-card-dark py-1.5 px-2 text-right">Importo</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, idx) => (
                  <tr
                    key={idx}
                    className={`border-t border-black/5 dark:border-white/5 ${r.included ? '' : 'opacity-40'}`}
                  >
                    <td className="py-1 px-2">
                      <input
                        type="checkbox"
                        checked={r.included}
                        onChange={(e) => updateRow(idx, { included: e.target.checked })}
                      />
                    </td>
                    <td className="py-1 px-2">
                      <input
                        type="date"
                        className="input py-1 text-xs"
                        value={r.occurredOn}
                        onChange={(e) => updateRow(idx, { occurredOn: e.target.value })}
                      />
                    </td>
                    <td className="py-1 px-2">
                      <input
                        className="input py-1 text-xs min-w-[10rem]"
                        value={r.description}
                        onChange={(e) => updateRow(idx, { description: e.target.value })}
                      />
                      {r.duplicateWarning && (
                        <p className="text-[10px] text-negative mt-0.5">
                          {r.duplicateWarning.label}
                          {r.duplicateWarning.kind === 'payslip'
                            ? ' — seleziona solo per correggerne la data con quella reale del bonifico'
                            : ' — seleziona solo se non è davvero lo stesso addebito'}
                        </p>
                      )}
                    </td>
                    {r.duplicateWarning?.kind === 'payslip' ? (
                      // Riga di riconciliazione: solo checkbox e data contano al salvataggio
                      // (vedi handleImport) - tipo/categoria/importo restano quelli del
                      // cedolino gia' registrato, mostrati qui solo a titolo informativo.
                      <>
                        <td className="py-1 px-2 text-xs opacity-60">Entrata</td>
                        <td className="py-1 px-2 text-xs opacity-60 capitalize">{r.category}</td>
                        <td className="py-1 px-2 text-xs text-right opacity-60">{r.amount.toFixed(2)}</td>
                      </>
                    ) : (
                      <>
                        <td className="py-1 px-2">
                          <select
                            className="input py-1 text-xs"
                            value={r.type}
                            onChange={(e) => {
                              const type = e.target.value as TransactionType;
                              updateRow(idx, { type, category: defaultCategoryFor(type, categories) });
                            }}
                          >
                            <option value="income">Entrata</option>
                            <option value="expense">Uscita</option>
                          </select>
                        </td>
                        <td className="py-1 px-2">
                          <CategorySelect
                            type={r.type}
                            categories={categories}
                            value={r.category}
                            onChange={(name) => updateRow(idx, { category: name })}
                            onCategoryCreated={onCategoriesChanged}
                          />
                        </td>
                        <td className="py-1 px-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            className="input py-1 text-xs text-right"
                            value={r.amount}
                            onChange={(e) => updateRow(idx, { amount: parseFloat(e.target.value) || 0 })}
                          />
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between mt-3">
            <p className="text-xs opacity-60">
              {includedCount} transazioni selezionate su {rows.length}
              {reconcileCount > 0 &&
                ` (${reconcileCount} aggiornano solo la data di uno stipendio già registrato)`}
              {duplicateCount > 0 &&
                ` — ${duplicateCount} segnalate come possibili doppioni e deselezionate di default`}
            </p>
            <div className="flex gap-2">
              <button onClick={() => setRows(null)} className="btn-secondary text-xs">
                Annulla
              </button>
              <button onClick={handleImport} disabled={saving || includedCount === 0} className="btn-primary text-xs">
                {saving
                  ? 'Importazione...'
                  : reconcileCount > 0
                    ? `Importa ${insertCount} nuove + aggiorna ${reconcileCount} stipendi`
                    : `Importa ${insertCount} transazioni`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
