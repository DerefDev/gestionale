'use client';

import { createClient } from '@/lib/supabase/client';
import type { Account, Payslip, Subscription, Transaction } from '@/types/database.types';

const BACKUP_FORMAT = 'gestionale-personale-backup';
const BACKUP_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exported_at: string;
  accounts: Account[];
  transactions: Transaction[];
  payslips: Payslip[];
  subscriptions: Subscription[];
}

/**
 * Esporta tutti i dati dell'utente corrente (conti, transazioni, cedolini,
 * abbonamenti) in un file JSON scaricato dal browser. Le query sono
 * automaticamente filtrate da Row Level Security: e' fisicamente impossibile
 * esportare dati di un altro utente, anche modificando il codice client.
 */
export async function exportUserData(): Promise<BackupFile> {
  const supabase = createClient();

  const [{ data: accounts }, { data: transactions }, { data: payslips }, { data: subscriptions }] =
    await Promise.all([
      supabase.from('accounts').select('*'),
      supabase.from('transactions').select('*'),
      supabase.from('payslips').select('*'),
      supabase.from('subscriptions').select('*'),
    ]);

  const backup: BackupFile = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exported_at: new Date().toISOString(),
    accounts: (accounts as Account[]) ?? [],
    transactions: (transactions as Transaction[]) ?? [],
    payslips: (payslips as Payslip[]) ?? [],
    subscriptions: (subscriptions as Subscription[]) ?? [],
  };

  downloadJson(backup, `gestionale-backup-${backup.exported_at.slice(0, 10)}.json`);
  return backup;
}

function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseBackupFile(raw: string): BackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Il file non è un JSON valido.');
  }

  const b = parsed as Partial<BackupFile>;
  if (b.format !== BACKUP_FORMAT) {
    throw new Error('Il file non è un backup valido di questa applicazione.');
  }
  if (!Array.isArray(b.accounts) || !Array.isArray(b.transactions) || !Array.isArray(b.payslips) || !Array.isArray(b.subscriptions)) {
    throw new Error('Il file di backup è incompleto o corrotto.');
  }

  return b as BackupFile;
}

export interface ImportResult {
  accounts: number;
  transactions: number;
  payslips: number;
  subscriptions: number;
}

/**
 * Importa un backup nell'account attualmente autenticato. Gli ID originali
 * (UUID) vengono preservati cosi' le relazioni tra tabelle (account_id,
 * transaction_id) restano coerenti senza bisogno di rimappature; solo
 * `user_id` viene riscritto per appartenere all'utente corrente - Row Level
 * Security impedirebbe comunque di scrivere righe con uno user_id diverso
 * dal proprio. L'inserimento segue l'ordine delle dipendenze di chiave
 * esterna: accounts -> transactions -> payslips -> subscriptions.
 */
export async function importUserData(backup: BackupFile, userId: string): Promise<ImportResult> {
  const supabase = createClient();
  const result: ImportResult = { accounts: 0, transactions: 0, payslips: 0, subscriptions: 0 };

  if (backup.accounts.length > 0) {
    const rows = backup.accounts.map((a) => ({ ...a, user_id: userId }));
    const { error, count } = await supabase.from('accounts').insert(rows, { count: 'exact' });
    if (error) throw new Error(`Conti: ${error.message}`);
    result.accounts = count ?? rows.length;
  }

  if (backup.transactions.length > 0) {
    const rows = backup.transactions.map((t) => ({ ...t, user_id: userId }));
    const { error, count } = await supabase.from('transactions').insert(rows, { count: 'exact' });
    if (error) throw new Error(`Transazioni: ${error.message}`);
    result.transactions = count ?? rows.length;
  }

  if (backup.payslips.length > 0) {
    const rows = backup.payslips.map((p) => ({ ...p, user_id: userId }));
    const { error, count } = await supabase.from('payslips').insert(rows, { count: 'exact' });
    if (error) throw new Error(`Cedolini: ${error.message}`);
    result.payslips = count ?? rows.length;
  }

  if (backup.subscriptions.length > 0) {
    const rows = backup.subscriptions.map((s) => ({ ...s, user_id: userId }));
    const { error, count } = await supabase.from('subscriptions').insert(rows, { count: 'exact' });
    if (error) throw new Error(`Abbonamenti: ${error.message}`);
    result.subscriptions = count ?? rows.length;
  }

  return result;
}
