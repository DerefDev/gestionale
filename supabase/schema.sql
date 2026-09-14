-- ============================================================================
-- Gestionale Personale Avanzato (Finanza + HR) - Schema Supabase (PostgreSQL)
-- ============================================================================
-- Esegui questo intero script UNA VOLTA per ogni progetto Supabase (uno per
-- PROD, uno per TEST) nell'SQL Editor della dashboard. Lo script e'
-- idempotente dove possibile (IF NOT EXISTS) cosi' puoi ri-eseguirlo senza
-- rischi in caso di errori parziali.
--
-- Modello di sicurezza: single-owner app. Ogni riga porta user_id
-- REFERENCES auth.users(id) e Row Level Security impone che un utente possa
-- leggere/scrivere SOLO le proprie righe (auth.uid() = user_id). Anche se in
-- teoria un solo utente usera' l'app, l'RLS resta attiva a difesa in
-- profondita' (es. se in futuro registri piu' proprietari).
-- ============================================================================


-- ------------------------------------------------------------------
-- 0. ESTENSIONI
-- ------------------------------------------------------------------
create extension if not exists pgcrypto;      -- gen_random_uuid()
create extension if not exists pg_cron;       -- job schedulati (addebito abbonamenti notturno)
-- Se il comando sopra fallisce con "permission denied": vai su
-- Supabase Dashboard -> Database -> Extensions -> abilita "pg_cron" dalla UI,
-- poi ri-esegui questo intero script.


-- ------------------------------------------------------------------
-- 1. STATO APP (rileva il "primo avvio" per mostrare Setup vs Login)
-- ------------------------------------------------------------------
-- Riga singola (id boolean con check id = true forza al massimo 1 riga).
-- Leggibile da chiunque (anche anonimo, pre-login) SOLO per sapere se un
-- proprietario e' gia' registrato: non contiene dati personali.
create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  owner_registered boolean not null default false,
  created_at timestamptz not null default now()
);
insert into public.app_settings (id, owner_registered) values (true, false) on conflict (id) do nothing;

alter table public.app_settings enable row level security;
drop policy if exists "app_settings_select_anyone" on public.app_settings;
create policy "app_settings_select_anyone" on public.app_settings for select using (true);

-- Trigger: al primo (e unico) signUp via Supabase Auth, marca l'owner come
-- registrato e semina le categorie di default (entrata/uscita). security
-- definer perche' deve scrivere su app_settings/categories mentre l'utente
-- non ha ancora una sessione RLS-friendly durante il signUp stesso.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.app_settings set owner_registered = true where id = true;

  insert into public.categories (user_id, name, type)
  values
    (new.id, 'stipendio', 'income'),
    (new.id, 'bonus', 'income'),
    (new.id, 'rimborso', 'income'),
    (new.id, 'altro', 'income'),
    (new.id, 'affitto', 'expense'),
    (new.id, 'spesa', 'expense'),
    (new.id, 'trasporti', 'expense'),
    (new.id, 'salute', 'expense'),
    (new.id, 'svago', 'expense'),
    (new.id, 'abbonamenti', 'expense'),
    (new.id, 'altro', 'expense')
  on conflict (user_id, type, name) do nothing;

  -- Conto predefinito "Banca": l'utente ha sempre almeno un conto pronto
  -- all'uso subito dopo la registrazione, senza doverne creare uno a mano
  -- prima di poter registrare la prima transazione o il primo cedolino.
  insert into public.accounts (user_id, name, type, opening_balance, current_balance)
  values (new.id, 'Banca', 'checking', 0, 0)
  on conflict (user_id, name) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ------------------------------------------------------------------
-- 2. TABELLE
-- ------------------------------------------------------------------

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null default 'checking' check (type in ('checking', 'savings', 'cash', 'other')),
  currency text not null default 'EUR',
  opening_balance numeric(12,2) not null default 0,
  current_balance numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  amount numeric(12,2) not null check (amount > 0),
  category text not null default 'altro',
  description text,
  occurred_on date not null default current_date,
  source text not null default 'manual' check (source in ('manual', 'payslip', 'subscription', 'transfer', 'statement_import')),
  -- Le due righe (uscita sul conto di origine, entrata su quello di
  -- destinazione) generate da un trasferimento tra conti condividono questo
  -- id, cosi' si possono riconoscere/eliminare insieme (vedi create_transfer
  -- / delete_transfer piu' sotto). NULL per transazioni normali.
  transfer_group_id uuid,
  created_at timestamptz not null default now()
);

-- Migrazione da versioni precedenti: allarga il vincolo su source e aggiunge
-- transfer_group_id se mancano (no-op su un'installazione nuova).
alter table public.transactions add column if not exists transfer_group_id uuid;
alter table public.transactions drop constraint if exists transactions_source_check;
alter table public.transactions add constraint transactions_source_check
  check (source in ('manual', 'payslip', 'subscription', 'transfer', 'statement_import'));

create table if not exists public.payslips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_year int not null check (period_year between 2000 and 2100),
  period_month int not null check (period_month between 1 and 12),
  gross numeric(12,2),
  net numeric(12,2) not null check (net >= 0),
  mensilita smallint not null default 14,
  -- Saldo ASSOLUTO letto dal cedolino a questa data (es. "residui" nel
  -- riquadro ferie/ROL del cedolino), NON un incremento da sommare ai
  -- cedolini precedenti: e' cosi' che i cedolini italiani riportano questi
  -- dati (Maturati/Goduti/Residui cumulativi dall'assunzione), non come
  -- maturazione del singolo mese. Vedi vista leave_balances piu' sotto.
  ferie_balance numeric(6,2) not null default 0,
  rol_balance numeric(6,2) not null default 0,
  -- Ritmo di maturazione mensile (gg/mese, h/mese) rilevato automaticamente
  -- dal cedolino: data assunzione + maturato cumulativo indicati sul
  -- documento stesso, letti via OCR (vedi parsePayslip.ts), da cui si
  -- ricava "maturato cumulativo / mesi di anzianita'". NULL se l'OCR non e'
  -- riuscito a rilevarli (es. dati inseriti a mano): l'app in quel caso usa
  -- come stima di default le costanti CCNL_TERZIARIO.
  ferie_monthly_rate numeric(6,3),
  rol_monthly_rate numeric(6,3),
  account_id uuid not null references public.accounts(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete set null,
  -- True quando la transazione collegata (transaction_id) riporta gia' la
  -- data REALE di accredito in banca, non piu' l'approssimazione usata al
  -- momento della conferma del cedolino (giorno 27 del mese di competenza,
  -- perche' lo stipendio arriva tipicamente il mese successivo). Diventa
  -- true in uno di due modi: (a) importando l'estratto conto che contiene
  -- l'accredito reale, la data della transazione viene corretta con quella
  -- del bonifico invece di creare una seconda transazione duplicata; (b) se
  -- l'estratto conto viene caricato PRIMA del cedolino, la conferma del
  -- cedolino trova e riusa quella transazione (stesso importo netto, non
  -- ancora collegata a nessun cedolino) invece di crearne una nuova. Il
  -- match e' sempre per importo (netto), mai per nome della causale/datore
  -- di lavoro. Vedi StatementImporter.tsx e PayslipConfirmForm.tsx.
  salary_date_confirmed boolean not null default false,
  raw_ocr_text text,
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, period_year, period_month)
);

alter table public.payslips add column if not exists ferie_monthly_rate numeric(6,3);
alter table public.payslips add column if not exists rol_monthly_rate numeric(6,3);
alter table public.payslips add column if not exists salary_date_confirmed boolean not null default false;

-- Migrazione da versioni precedenti dello schema (colonne rinominate da
-- ferie_accrued/rol_accrued, che modellavano un incremento mensile da
-- sommare, a ferie_balance/rol_balance, il saldo assoluto come nei cedolini
-- reali). No-op su un'installazione nuova (le colonne vecchie non esistono).
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'payslips' and column_name = 'ferie_accrued'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'payslips' and column_name = 'ferie_balance'
  ) then
    alter table public.payslips rename column ferie_accrued to ferie_balance;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'payslips' and column_name = 'rol_accrued'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'payslips' and column_name = 'rol_balance'
  ) then
    alter table public.payslips rename column rol_accrued to rol_balance;
  end if;
end $$;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  amount numeric(12,2) not null check (amount > 0),
  category text not null default 'abbonamenti',
  account_id uuid not null references public.accounts(id) on delete cascade,
  billing_day smallint not null check (billing_day between 1 and 28),
  is_active boolean not null default true,
  next_charge_date date not null,
  last_charged_at date,
  created_at timestamptz not null default now()
);

-- Un abbonamento e' per definizione una spesa ricorrente: la categoria e'
-- sempre "abbonamenti" (mai scelta libera come "svago"), sia lato client
-- (SubscriptionsPanel non mostra piu' un selettore categoria) sia qui, come
-- rete di sicurezza indipendente dal client. Corregge prima le eventuali
-- righe esistenti con categoria diversa, cosi' il vincolo non fallisce su
-- un'installazione gia' in uso.
update public.subscriptions set category = 'abbonamenti' where category <> 'abbonamenti';
alter table public.subscriptions drop constraint if exists subscriptions_category_check;
alter table public.subscriptions add constraint subscriptions_category_check check (category = 'abbonamenti');

-- Categorie personalizzabili di transazioni/abbonamenti, separate per
-- entrata/uscita. `transactions.category`/`subscriptions.category` restano
-- semplici colonne testo (non FK): questa tabella serve a popolare le scelte
-- nei form e a permettere di aggiungerne di nuove, senza dover migrare le
-- righe esistenti se una categoria viene rinominata o rimossa altrove.
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('income', 'expense')),
  created_at timestamptz not null default now(),
  unique (user_id, type, name)
);

-- Semina le categorie di default anche per utenti gia' esistenti (il
-- trigger handle_new_user() copre solo i signUp futuri). Idempotente.
insert into public.categories (user_id, name, type)
select u.id, c.name, c.type
from auth.users u
cross join (
  values
    ('stipendio', 'income'), ('bonus', 'income'), ('rimborso', 'income'), ('altro', 'income'),
    ('affitto', 'expense'), ('spesa', 'expense'), ('trasporti', 'expense'), ('salute', 'expense'),
    ('svago', 'expense'), ('abbonamenti', 'expense'), ('altro', 'expense')
) as c(name, type)
on conflict (user_id, type, name) do nothing;

-- Conto predefinito "Banca" anche per utenti gia' esistenti (il trigger
-- handle_new_user() copre solo i signUp futuri). Idempotente: salta gli
-- utenti che hanno gia' un conto con questo nome.
insert into public.accounts (user_id, name, type, opening_balance, current_balance)
select u.id, 'Banca', 'checking', 0, 0
from auth.users u
where not exists (
  select 1 from public.accounts a where a.user_id = u.id and a.name = 'Banca'
);

create index if not exists idx_transactions_user on public.transactions(user_id, occurred_on desc);
create index if not exists idx_transactions_account on public.transactions(account_id);
create index if not exists idx_transactions_transfer_group on public.transactions(transfer_group_id) where transfer_group_id is not null;
create index if not exists idx_payslips_user on public.payslips(user_id, period_year, period_month);
create index if not exists idx_subscriptions_user on public.subscriptions(user_id);
create index if not exists idx_subscriptions_due on public.subscriptions(next_charge_date) where is_active;
create index if not exists idx_categories_user_type on public.categories(user_id, type);

-- Nomi univoci per utente: niente due conti (o due abbonamenti) con lo
-- stesso nome per lo stesso proprietario. Un indice UNIQUE (non una CHECK)
-- perche' Postgres non supporta vincoli CHECK cross-riga; l'errore che
-- PostgREST restituisce al client (codice 23505) viene intercettato e
-- mostrato come messaggio leggibile invece del testo grezzo di Postgres.
--
-- NOTA: se questo comando fallisce perche' esistono gia' righe duplicate
-- (es. durante i test), elimina manualmente i duplicati e ri-esegui.
create unique index if not exists ux_accounts_user_name on public.accounts(user_id, name);
create unique index if not exists ux_subscriptions_user_name on public.subscriptions(user_id, name);


-- ------------------------------------------------------------------
-- 3. VISTA SALDI FERIE/ROL
-- ------------------------------------------------------------------
-- security_invoker: la vista applica l'RLS della tabella sottostante rispetto
-- all'utente che la interroga (richiede Postgres 15+, standard su Supabase).
--
-- Il saldo e' quello dell'ULTIMO cedolino registrato (per periodo), non una
-- somma: ferie_balance/rol_balance sono gia' saldi assoluti letti dal
-- cedolino stesso (vedi commento sulla tabella payslips), quindi il cedolino
-- piu' recente e' gia' la fonte di verita' piu' aggiornata.
create or replace view public.leave_balances
  with (security_invoker = true) as
select distinct on (user_id)
  user_id,
  ferie_balance::numeric(8,2) as ferie_balance,
  rol_balance::numeric(8,2) as rol_balance,
  ferie_monthly_rate,
  rol_monthly_rate
from public.payslips
order by user_id, period_year desc, period_month desc, created_at desc;


-- ------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY
-- ------------------------------------------------------------------
alter table public.accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.payslips enable row level security;
alter table public.subscriptions enable row level security;

drop policy if exists "accounts_select_own" on public.accounts;
drop policy if exists "accounts_insert_own" on public.accounts;
drop policy if exists "accounts_update_own" on public.accounts;
drop policy if exists "accounts_delete_own" on public.accounts;
create policy "accounts_select_own" on public.accounts for select using (auth.uid() = user_id);
create policy "accounts_insert_own" on public.accounts for insert with check (auth.uid() = user_id);
create policy "accounts_update_own" on public.accounts for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "accounts_delete_own" on public.accounts for delete using (auth.uid() = user_id);

drop policy if exists "transactions_select_own" on public.transactions;
drop policy if exists "transactions_insert_own" on public.transactions;
drop policy if exists "transactions_update_own" on public.transactions;
drop policy if exists "transactions_delete_own" on public.transactions;
create policy "transactions_select_own" on public.transactions for select using (auth.uid() = user_id);
create policy "transactions_insert_own" on public.transactions for insert with check (auth.uid() = user_id);
create policy "transactions_update_own" on public.transactions for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "transactions_delete_own" on public.transactions for delete using (auth.uid() = user_id);

drop policy if exists "payslips_select_own" on public.payslips;
drop policy if exists "payslips_insert_own" on public.payslips;
drop policy if exists "payslips_update_own" on public.payslips;
drop policy if exists "payslips_delete_own" on public.payslips;
create policy "payslips_select_own" on public.payslips for select using (auth.uid() = user_id);
create policy "payslips_insert_own" on public.payslips for insert with check (auth.uid() = user_id);
create policy "payslips_update_own" on public.payslips for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "payslips_delete_own" on public.payslips for delete using (auth.uid() = user_id);

drop policy if exists "subscriptions_select_own" on public.subscriptions;
drop policy if exists "subscriptions_insert_own" on public.subscriptions;
drop policy if exists "subscriptions_update_own" on public.subscriptions;
drop policy if exists "subscriptions_delete_own" on public.subscriptions;
create policy "subscriptions_select_own" on public.subscriptions for select using (auth.uid() = user_id);
create policy "subscriptions_insert_own" on public.subscriptions for insert with check (auth.uid() = user_id);
create policy "subscriptions_update_own" on public.subscriptions for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "subscriptions_delete_own" on public.subscriptions for delete using (auth.uid() = user_id);

alter table public.categories enable row level security;
drop policy if exists "categories_select_own" on public.categories;
drop policy if exists "categories_insert_own" on public.categories;
drop policy if exists "categories_update_own" on public.categories;
drop policy if exists "categories_delete_own" on public.categories;
create policy "categories_select_own" on public.categories for select using (auth.uid() = user_id);
create policy "categories_insert_own" on public.categories for insert with check (auth.uid() = user_id);
create policy "categories_update_own" on public.categories for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "categories_delete_own" on public.categories for delete using (auth.uid() = user_id);


-- ------------------------------------------------------------------
-- 5. GRANT (privilegi SQL di base, indipendenti dalle policy RLS sopra)
-- ------------------------------------------------------------------
-- Row Level Security filtra QUALI righe un ruolo puo' vedere/modificare, ma
-- non sostituisce i privilegi SQL di base: senza un GRANT esplicito su una
-- tabella, Postgres nega l'accesso con "permission denied for table X" ancora
-- PRIMA di arrivare a valutare le policy RLS (succede identico sia in SELECT
-- che in INSERT/UPDATE/DELETE). PostgREST/Supabase si connette con il ruolo
-- `authenticator`, che poi passa a `anon` o `authenticated` in base al JWT:
-- questi due ruoli devono avere i privilegi qui sotto su ogni tabella/vista
-- che il client interroga.
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on public.accounts to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.payslips to authenticated;
grant select, insert, update, delete on public.subscriptions to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
-- app_settings: letto anche da utenti anonimi (schermate /login e /setup,
-- prima ancora di autenticarsi) per capire se mostrare Login o Setup.
grant select on public.app_settings to anon, authenticated;
-- leave_balances e' una vista security_invoker: Postgres ri-verifica i
-- privilegi del ruolo chiamante sulla tabella sottostante (payslips, gia'
-- concessa sopra) OLTRE al privilegio sulla vista stessa.
grant select on public.leave_balances to authenticated;


-- ------------------------------------------------------------------
-- 6. TRIGGER: mantieni accounts.current_balance sincronizzato
-- ------------------------------------------------------------------
create or replace function public.recalc_account_balance(p_account_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.accounts a
  set current_balance = a.opening_balance + coalesce((
    select sum(case when t.type = 'income' then t.amount else -t.amount end)
    from public.transactions t
    where t.account_id = a.id
  ), 0)
  where a.id = p_account_id;
end;
$$;

create or replace function public.trg_transactions_balance()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (tg_op = 'DELETE') then
    perform public.recalc_account_balance(old.account_id);
    return old;
  end if;

  perform public.recalc_account_balance(new.account_id);
  if (tg_op = 'UPDATE' and old.account_id <> new.account_id) then
    perform public.recalc_account_balance(old.account_id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_transactions_balance_iud on public.transactions;
create trigger trg_transactions_balance_iud
  after insert or update or delete on public.transactions
  for each row execute function public.trg_transactions_balance();


-- ------------------------------------------------------------------
-- 7. FUNZIONE: Rollback cedolino (elimina cedolino + transazione collegata)
-- ------------------------------------------------------------------
-- SECURITY INVOKER: gira con i permessi dell'utente chiamante, quindi le
-- policy RLS di riga sopra si applicano normalmente (non puo' toccare
-- cedolini di altri utenti).
create or replace function public.rollback_payslip(p_payslip_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_transaction_id uuid;
begin
  select transaction_id into v_transaction_id
  from public.payslips
  where id = p_payslip_id and user_id = auth.uid();

  if not found then
    raise exception 'Cedolino non trovato o non appartenente all''utente corrente';
  end if;

  delete from public.payslips where id = p_payslip_id and user_id = auth.uid();

  if v_transaction_id is not null then
    delete from public.transactions where id = v_transaction_id and user_id = auth.uid();
  end if;
end;
$$;

grant execute on function public.rollback_payslip(uuid) to authenticated;


-- ------------------------------------------------------------------
-- 7b. FUNZIONE: Trasferimento tra conti
-- ------------------------------------------------------------------
-- Un trasferimento e' modellato come una coppia di transazioni normali
-- (uscita dal conto di origine, entrata su quello di destinazione, stesso
-- importo, stessa data) cosi' che il saldo di entrambi i conti resti
-- corretto tramite il trigger trg_transactions_balance_iud gia' esistente,
-- senza bisogno di logica di calcolo saldo separata. transfer_group_id lega
-- le due righe per poterle riconoscere e cancellare insieme.
create or replace function public.create_transfer(
  p_from_account uuid,
  p_to_account uuid,
  p_amount numeric,
  p_occurred_on date default current_date,
  p_description text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_group_id uuid := gen_random_uuid();
  v_from_name text;
  v_to_name text;
begin
  if p_from_account = p_to_account then
    raise exception 'Il conto di origine e il conto di destinazione devono essere diversi';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'L''importo del trasferimento deve essere positivo';
  end if;

  select name into v_from_name from public.accounts where id = p_from_account and user_id = auth.uid();
  if not found then
    raise exception 'Conto di origine non trovato';
  end if;

  select name into v_to_name from public.accounts where id = p_to_account and user_id = auth.uid();
  if not found then
    raise exception 'Conto di destinazione non trovato';
  end if;

  insert into public.transactions
    (user_id, account_id, type, amount, category, description, occurred_on, source, transfer_group_id)
  values
    (auth.uid(), p_from_account, 'expense', p_amount, 'trasferimento',
     coalesce(nullif(p_description, ''), 'Trasferimento a ' || v_to_name), p_occurred_on, 'transfer', v_group_id),
    (auth.uid(), p_to_account, 'income', p_amount, 'trasferimento',
     coalesce(nullif(p_description, ''), 'Trasferimento da ' || v_from_name), p_occurred_on, 'transfer', v_group_id);

  return v_group_id;
end;
$$;

grant execute on function public.create_transfer(uuid, uuid, numeric, date, text) to authenticated;

-- Elimina entrambe le righe di un trasferimento in un colpo solo (usata al
-- posto della semplice DELETE su una singola transazione, cosi' l'utente non
-- si ritrova con una sola gamba del trasferimento e un saldo incoerente).
create or replace function public.delete_transfer(p_transfer_group_id uuid)
returns void
language sql
security invoker
set search_path = public
as $$
  delete from public.transactions
  where transfer_group_id = p_transfer_group_id and user_id = auth.uid();
$$;

grant execute on function public.delete_transfer(uuid) to authenticated;


-- ------------------------------------------------------------------
-- 8. FUNZIONE: Reset totale dati utente (RESET TOTALE DATABASE)
-- ------------------------------------------------------------------
create or replace function public.purge_user_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.payslips where user_id = auth.uid();
  delete from public.subscriptions where user_id = auth.uid();
  delete from public.transactions where user_id = auth.uid();
  delete from public.accounts where user_id = auth.uid();

  -- Il reset riporta l'utente esattamente allo stato di un account appena
  -- registrato (vedi handle_new_user()): un solo conto di default "Banca",
  -- vuoto, cosi' l'app resta subito utilizzabile senza dover creare un
  -- conto a mano dopo ogni reset.
  insert into public.accounts (user_id, name, type, opening_balance, current_balance)
  values (auth.uid(), 'Banca', 'checking', 0, 0);
end;
$$;

grant execute on function public.purge_user_data() to authenticated;


-- ------------------------------------------------------------------
-- 9. FUNZIONE: Eliminazione completa account (dati + login)
-- ------------------------------------------------------------------
-- A differenza di purge_user_data(), qui cancelliamo anche la riga in
-- auth.users dell'utente corrente: questo elimina definitivamente le
-- credenziali di accesso, oltre a tutti i dati. security definer perche'
-- l'eliminazione diretta da auth.users richiede privilegi che il ruolo
-- `authenticated` non ha normalmente.
--
-- Sicurezza: la funzione opera SEMPRE e SOLO su auth.uid() (l'utente che la
-- chiama), non accetta parametri, quindi non e' possibile eliminare
-- l'account di qualcun altro.
--
-- I dati applicativi (accounts/transactions/payslips/subscriptions) NON
-- vanno cancellati esplicitamente qui: tutte le tabelle hanno
-- user_id ... references auth.users(id) on delete cascade, quindi
-- spariscono automaticamente quando la riga in auth.users viene eliminata.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Nessun utente autenticato';
  end if;

  -- Riporta l'app allo stato "nessun proprietario registrato" cosi' la
  -- prossima visita mostra di nuovo /setup e permette una nuova
  -- registrazione (anche con un'email diversa).
  update public.app_settings set owner_registered = false where id = true;

  delete from auth.users where id = v_uid;
end;
$$;

grant execute on function public.delete_own_account() to authenticated;


-- ------------------------------------------------------------------
-- 10. ADDEBITO ABBONAMENTI (automazione notturna + simulazione da Dev Toolbar)
-- ------------------------------------------------------------------
-- Funzione interna condivisa: addebita gli abbonamenti attivi e scaduti di
-- UN utente specifico, alla data "as_of". Se sono passati piu' cicli di
-- fatturazione da next_charge_date (es. un salto temporale di piu' mesi
-- dalla Dev Toolbar, o un cron rimasto fermo per settimane), registra UNA
-- transazione per CIASCUN ciclo scaduto, non solo la prima: la versione
-- precedente avanzava next_charge_date fino a superare as_of ma inseriva
-- una sola transazione, "saltando" silenziosamente gli addebiti intermedi
-- (es. da next_charge_date = 7 novembre, un salto diretto al 10 dicembre
-- addebitava solo novembre invece di novembre E dicembre).
create or replace function public._charge_subscriptions_for_user(p_user_id uuid, p_as_of date)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub record;
  v_charge_date date;
  v_charged_count int := 0;
begin
  for v_sub in
    select * from public.subscriptions
    where user_id = p_user_id and is_active = true and next_charge_date <= p_as_of
    for update
  loop
    v_charge_date := v_sub.next_charge_date;
    while v_charge_date <= p_as_of loop
      insert into public.transactions (user_id, account_id, type, amount, category, description, occurred_on, source)
      values (v_sub.user_id, v_sub.account_id, 'expense', v_sub.amount, v_sub.category,
              'Addebito automatico abbonamento: ' || v_sub.name, v_charge_date, 'subscription');

      v_charged_count := v_charged_count + 1;
      v_charge_date := (v_charge_date + interval '1 month')::date;
    end loop;

    update public.subscriptions
    set next_charge_date = v_charge_date, last_charged_at = p_as_of
    where id = v_sub.id;
  end loop;

  return v_charged_count;
end;
$$;

-- Versione "tutti gli utenti", SECURITY DEFINER: eseguita SOLO dal job
-- pg_cron (come proprietario del database). Non e' concedibile ai ruoli
-- client per evitare che un utente autenticato possa forzare addebiti su
-- account di altri utenti.
create or replace function public.charge_all_due_subscriptions(as_of date default current_date)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user record;
  v_total int := 0;
begin
  for v_user in select distinct user_id from public.subscriptions where is_active = true loop
    v_total := v_total + public._charge_subscriptions_for_user(v_user.user_id, as_of);
  end loop;
  return v_total;
end;
$$;

revoke execute on function public.charge_all_due_subscriptions(date) from public, authenticated, anon;

-- Versione "solo i miei abbonamenti", SECURITY INVOKER: usata dal pulsante
-- "Simula Addebito Abbonamenti" della Dev Toolbar. Opera esclusivamente sugli
-- abbonamenti dell'utente autenticato (auth.uid()), quindi e' sicura da
-- esporre al client.
create or replace function public.charge_my_due_subscriptions(as_of date default current_date)
returns int
language plpgsql
security invoker
set search_path = public
as $$
begin
  return public._charge_subscriptions_for_user(auth.uid(), as_of);
end;
$$;

grant execute on function public.charge_my_due_subscriptions(date) to authenticated;


-- ------------------------------------------------------------------
-- 11. PG_CRON: addebito automatico ogni notte alle 00:05
-- ------------------------------------------------------------------
select cron.unschedule(jobid) from cron.job where jobname = 'nightly-subscription-charge';

select cron.schedule(
  'nightly-subscription-charge',
  '5 0 * * *',
  $$select public.charge_all_due_subscriptions(current_date);$$
);

-- Verifica lo storico delle esecuzioni con:
--   select * from cron.job_run_details order by start_time desc limit 20;


-- ============================================================================
-- FINE SCRIPT. Vedi README.md per la procedura di deploy Vercel e la guida
-- passo-passo alla creazione dei due progetti Supabase (PROD/TEST).
-- ============================================================================
