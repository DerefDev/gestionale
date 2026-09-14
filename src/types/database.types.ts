// Tipi TypeScript allineati manualmente allo schema definito in supabase/schema.sql.
// Se modifichi lo schema SQL, aggiorna anche questo file (o rigeneralo con
// `supabase gen types typescript`).
//
// IMPORTANTE: le shape di riga qui sotto usano `type` (alias) e NON
// `interface`. @supabase/postgrest-js verifica strutturalmente ogni `Row`
// contro `Record<string, unknown>`; una `interface` NON viene mai considerata
// assegnabile a un tipo con index signature (le interfacce non ricevono mai
// una index signature implicita), mentre un `type` alias con la stessa forma
// sì. Con `interface` qui, ogni query Supabase tipizzata collassa
// silenziosamente a `never` (nessun errore nel punto sbagliato: l'errore
// emerge altrove, dove si usa il risultato). Non convertire questi `type` in
// `interface`.

export type AccountType = 'checking' | 'savings' | 'cash' | 'other';
export type TransactionType = 'income' | 'expense';
export type TransactionSource = 'manual' | 'payslip' | 'subscription' | 'transfer' | 'statement_import';

export type Account = {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  currency: string;
  opening_balance: number;
  current_balance: number;
  created_at: string;
};

export type Transaction = {
  id: string;
  user_id: string;
  account_id: string;
  type: TransactionType;
  amount: number;
  category: string;
  description: string | null;
  occurred_on: string; // date ISO
  source: TransactionSource;
  /** Lega le due righe di un trasferimento tra conti (vedi create_transfer/delete_transfer). Null per transazioni normali. */
  transfer_group_id: string | null;
  created_at: string;
};

export type Payslip = {
  id: string;
  user_id: string;
  period_year: number;
  period_month: number; // 1-12
  gross: number | null;
  net: number;
  mensilita: number;
  // Saldo ASSOLUTO letto dal cedolino a questa data (es. "residui"), non un
  // incremento da sommare - vedi commento su leave_balances in schema.sql.
  ferie_balance: number;
  rol_balance: number;
  // Ritmo di maturazione (gg/mese, h/mese) rilevato dal cedolino (data
  // assunzione + maturato cumulativo via OCR); null se non rilevabile.
  ferie_monthly_rate: number | null;
  rol_monthly_rate: number | null;
  /** True se transaction_id riporta gia' la data reale di accredito in banca (vedi commento in schema.sql). */
  salary_date_confirmed: boolean;
  transaction_id: string | null;
  account_id: string;
  raw_ocr_text: string | null;
  notes: string | null;
  created_at: string;
};

export type Subscription = {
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
};

export type LeaveBalance = {
  user_id: string;
  ferie_balance: number;
  rol_balance: number;
  ferie_monthly_rate: number | null;
  rol_monthly_rate: number | null;
};

export type AppSettings = {
  id: boolean;
  owner_registered: boolean;
  created_at: string;
};

export type Category = {
  id: string;
  user_id: string;
  name: string;
  type: TransactionType;
  created_at: string;
};

// NOTA: ogni tabella/vista include `Relationships: []` anche se qui non
// modelliamo le foreign key: @supabase/postgrest-js richiede questo campo
// per soddisfare il vincolo strutturale `GenericTable`/`GenericView`.
export type Database = {
  public: {
    Tables: {
      accounts: {
        Row: Account;
        Insert: Partial<Account>;
        Update: Partial<Account>;
        Relationships: [];
      };
      transactions: {
        Row: Transaction;
        Insert: Partial<Transaction>;
        Update: Partial<Transaction>;
        Relationships: [];
      };
      payslips: {
        Row: Payslip;
        Insert: Partial<Payslip>;
        Update: Partial<Payslip>;
        Relationships: [];
      };
      subscriptions: {
        Row: Subscription;
        Insert: Partial<Subscription>;
        Update: Partial<Subscription>;
        Relationships: [];
      };
      app_settings: {
        Row: AppSettings;
        Insert: Partial<AppSettings>;
        Update: Partial<AppSettings>;
        Relationships: [];
      };
      categories: {
        Row: Category;
        Insert: Partial<Category>;
        Update: Partial<Category>;
        Relationships: [];
      };
    };
    Views: {
      leave_balances: { Row: LeaveBalance; Relationships: [] };
    };
    Functions: {
      rollback_payslip: { Args: { p_payslip_id: string }; Returns: void };
      purge_user_data: { Args: Record<string, never>; Returns: void };
      delete_own_account: { Args: Record<string, never>; Returns: void };
      charge_my_due_subscriptions: { Args: { as_of?: string }; Returns: number };
      create_transfer: {
        Args: {
          p_from_account: string;
          p_to_account: string;
          p_amount: number;
          p_occurred_on?: string;
          p_description?: string | null;
        };
        Returns: string;
      };
      delete_transfer: { Args: { p_transfer_group_id: string }; Returns: void };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
