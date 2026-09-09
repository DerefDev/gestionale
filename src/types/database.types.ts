// Tipi TypeScript allineati manualmente allo schema definito in supabase/schema.sql.
// Se modifichi lo schema SQL, aggiorna anche questo file (o rigeneralo con
// `supabase gen types typescript`).

export type AccountType = 'checking' | 'savings' | 'cash' | 'other';
export type TransactionType = 'income' | 'expense';
export type TransactionSource = 'manual' | 'payslip' | 'subscription';

export interface Account {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  currency: string;
  opening_balance: number;
  current_balance: number;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  account_id: string;
  type: TransactionType;
  amount: number;
  category: string;
  description: string | null;
  occurred_on: string; // date ISO
  source: TransactionSource;
  created_at: string;
}

export interface Payslip {
  id: string;
  user_id: string;
  period_year: number;
  period_month: number; // 1-12
  gross: number | null;
  net: number;
  mensilita: number;
  ferie_accrued: number;
  rol_accrued: number;
  transaction_id: string | null;
  account_id: string;
  raw_ocr_text: string | null;
  notes: string | null;
  created_at: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  name: string;
  amount: number;
  category: string;
  account_id: string;
  billing_day: number; // 1-28
  is_active: boolean;
  next_charge_date: string;
  last_charged_at: string | null;
  created_at: string;
}

export interface LeaveBalance {
  user_id: string;
  ferie_balance: number;
  rol_balance: number;
}

export interface AppSettings {
  id: boolean;
  owner_registered: boolean;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      accounts: { Row: Account; Insert: Partial<Account>; Update: Partial<Account> };
      transactions: { Row: Transaction; Insert: Partial<Transaction>; Update: Partial<Transaction> };
      payslips: { Row: Payslip; Insert: Partial<Payslip>; Update: Partial<Payslip> };
      subscriptions: { Row: Subscription; Insert: Partial<Subscription>; Update: Partial<Subscription> };
      app_settings: { Row: AppSettings; Insert: Partial<AppSettings>; Update: Partial<AppSettings> };
    };
    Views: {
      leave_balances: { Row: LeaveBalance };
    };
    Functions: {
      rollback_payslip: { Args: { p_payslip_id: string }; Returns: void };
      purge_user_data: { Args: Record<string, never>; Returns: void };
      charge_my_due_subscriptions: { Args: { as_of?: string }; Returns: number };
    };
  };
}
