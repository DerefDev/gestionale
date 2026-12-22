# Gestionale Personale Avanzato (Finanza + HR)

Applicazione web cross-platform (mobile/desktop, installabile come PWA) per la gestione
personale di finanza e dati HR (cedolini, ferie, ROL), pensata per un **singolo
proprietario**, con architettura **100% serverless**: nessun backend proprio, solo
frontend Next.js + database/auth Supabase, distribuibile gratuitamente su Vercel.

Stack: **Next.js 14 (App Router, TypeScript) · Supabase (Postgres + Auth + RLS) ·
Tailwind CSS · Chart.js · tesseract.js + pdfjs-dist (OCR client-side) · xlsx (import
Excel/CSV client-side) · date-holidays · PWA**.

> 📄 È disponibile anche un **[manuale PDF](docs/Manuale_Gestionale_Personale_Avanzato.pdf)**
> con la stessa guida di questo README in formato stampabile/condivisibile, comprensivo di
> indice e segnalibri di navigazione.

---

## Indice

1. [Architettura del progetto](#1-architettura-del-progetto)
2. [Guida passo-passo Supabase (PROD e TEST)](#2-guida-passo-passo-supabase-prod-e-test)
3. [Guida al deploy su Vercel & Git](#3-guida-al-deploy-su-vercel--git)
4. [Guida alle funzionalità avanzate](#4-guida-alle-funzionalità-avanzate)
5. [Struttura del codice](#5-struttura-del-codice)
6. [Sviluppo locale](#6-sviluppo-locale)
7. [Parametri CCNL e disclaimer](#7-parametri-ccnl-e-disclaimer)

---

## 1. Architettura del progetto

### 1.1 Panoramica Serverless

```
┌───────────────────────────────┐        ┌──────────────────────────────────────┐
│   Browser (client)            │        │   Supabase (progetto PROD)           │
│                               │  HTTPS │                                      │
│  Next.js (React, App Router)  │◄──────►│  • Postgres (accounts, transactions, │
│  - UI (Tailwind, Chart.js)    │  REST/ │    payslips, subscriptions)          │
│  - Auth client (@supabase/ssr)│   RPC  │  • Row Level Security (RLS)          │
│  - OCR client-side            │        │  • Stored Procedures PL/pgSQL        │
│    (tesseract.js, pdfjs-dist) │        │  • pg_cron (job notturno abbonamenti)│
│  - Service Worker (PWA)       │        │  • Supabase Auth (email+password)    │
└───────────────────────────────┘        └──────────────────────────────────────┘
        ▲
        │ deploy statico + funzioni edge (middleware sessione)
        │
┌──────────────────────────────┐        ┌───────────────────────────────────┐
│   Vercel (hosting gratuito)  │        │   Supabase (progetto TEST/staging)│
│  - ramo `main`  → Production │        │   (istanza fisicamente separata,  │
│  - ramo `staging` → Preview  │        │    proprie chiavi API)            │
└──────────────────────────────┘        └───────────────────────────────────┘
```

Non esiste alcun server applicativo proprietario: Next.js viene compilato ed eseguito
come funzioni serverless/edge di Vercel (solo per il middleware di sessione — nessuna
`app/api/*` custom è necessaria), mentre **tutta la logica di dominio "pesante" vive nel
database** sotto forma di Stored Procedure PL/pgSQL (rollback cedolino, reset dati,
addebito abbonamenti), eseguite direttamente da Postgres o schedulate da `pg_cron`.

### 1.2 Flusso dei dati

1. L'utente si autentica con Supabase Auth (email + password). La sessione viene
   salvata in cookie httpOnly gestiti da `@supabase/ssr` e rinfrescata automaticamente
   dal middleware (`src/middleware.ts`) ad ogni richiesta.
2. Ogni lettura/scrittura verso Postgres passa dal client Supabase (`anon key`
   pubblica) **ma è filtrata da Row Level Security**: una riga è visibile/scrivibile
   solo se `user_id = auth.uid()`. Anche se le chiavi pubbliche finissero nel bundle
   JS (è normale, sono progettate per esserlo), un utente non autenticato o loggato
   con un account diverso non può leggere dati altrui.
3. Le operazioni "delicate" (rollback cedolino, reset totale, addebito abbonamenti)
   sono implementate come **funzioni Postgres** (`supabase.rpc(...)`), non come
   logica sparsa lato client: questo garantisce atomicità (o l'intera operazione
   riesce, o fallisce senza lasciare stati intermedi) e centralizza le regole di
   sicurezza in un unico posto (vedi `supabase/schema.sql`).

### 1.3 Privacy dell'OCR (client-side, "privacy first")

Il modulo cedolini usa `tesseract.js` (motore OCR compilato in WebAssembly) e
`pdfjs-dist` (parsing PDF) **eseguiti interamente nel browser dell'utente**
(`src/lib/ocr/parsePayslip.ts`):

- Una foto/scansione del cedolino non viene **mai** caricata su un server: il
  riconoscimento testo avviene in un web worker locale.
- Un PDF "digitale" (testo selezionabile) viene letto direttamente con `pdfjs-dist`
  senza alcun OCR. Se il testo estratto è troppo corto (PDF scansionato come
  immagine), l'app esegue automaticamente il fallback: ogni pagina viene renderizzata
  su un `<canvas>` locale e passata a `tesseract.js`.
- Il testo estratto viene analizzato con euristiche a espressioni regolari
  (`parsePayslipText`) per pre-compilare un **form di conferma**: l'utente verifica e
  corregge sempre i valori (netto, ferie, ROL, periodo) prima che qualsiasi dato
  venga inviato a Supabase. Nessun salvataggio automatico "silenzioso".

> **Nota tecnica sul worker di pdfjs-dist**: `pdfjs-dist` esegue il parsing PDF in un
> web worker dedicato (`pdf.worker.min.mjs`), un vero modulo ESM. Se lo si referenzia
> con il pattern webpack `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url)`,
> Next.js prova a farlo passare dalla pipeline di build (Terser) come script
> "classico" e la build fallisce su `import`/`export`. Per questo lo script
> [`scripts/copy-pdf-worker.js`](scripts/copy-pdf-worker.js) copia il file così
> com'è in `public/pdf.worker.min.mjs` in fase di `postinstall`/`prebuild` (vedi
> `package.json`), e l'app lo referenzia a runtime con un semplice path statico
> (`/pdf.worker.min.mjs`), servito da Next.js senza alcuna trasformazione. Il file
> non va committato (è generato): è già escluso in `.gitignore`.

### 1.4 Isolamento PROD / TEST

L'app legge la configurazione (URL Supabase, anon key, flag Dev Toolbar) esclusivamente
da variabili d'ambiente `NEXT_PUBLIC_*`, mai da valori hardcoded. Creando due progetti
Supabase distinti e due file `.env` distinti (vedi sezioni 2 e 3), Produzione e Test
non condividono **mai** dati, chiavi API o sessioni di autenticazione.

---

## 2. Guida passo-passo Supabase (PROD e TEST)

Ripeti questi passaggi **due volte**: una per il progetto di Produzione, una per il
progetto di Test. Non riutilizzare mai lo stesso progetto per entrambi gli scopi.

### 2.1 Creazione dei progetti

1. Vai su [supabase.com/dashboard](https://supabase.com/dashboard) e accedi.
2. Click su **New Project**.
3. Assegna un nome chiaro per distinguerli, es. `gestionale-prod` e `gestionale-test`.
4. Scegli una password del database sicura (salvala in un password manager) e la
   region più vicina a te.
5. Attendi il provisioning (1-2 minuti).

Ripeti per il secondo progetto.

### 2.2 Esecuzione dello schema SQL

Per **ciascuno** dei due progetti:

1. Nel menu laterale, apri **SQL Editor**.
2. Click su **New query**.
3. Copia-incolla l'intero contenuto del file [`supabase/schema.sql`](supabase/schema.sql)
   di questo repository.
4. Click **Run**.
5. Verifica che non ci siano errori. Lo script crea: tabelle (`accounts`,
   `transactions`, `payslips`, `subscriptions`, `app_settings`), la vista
   `leave_balances`, tutte le policy RLS, i trigger di saldo conto, le Stored
   Procedure (`rollback_payslip`, `purge_user_data`, `charge_all_due_subscriptions`,
   `charge_my_due_subscriptions`) e il job `pg_cron` notturno.

> **Se `create extension pg_cron` fallisce con "permission denied"**: vai su
> **Database → Extensions** nella dashboard, cerca `pg_cron` e abilitala dalla UI,
> poi ri-esegui l'intero script SQL (è idempotente, puoi rilanciarlo senza problemi).

### 2.3 Configurazione Auth

1. Vai su **Authentication → Providers** e assicurati che **Email** sia abilitato.
2. Vai su **Authentication → URL Configuration** e imposta:
   - **Site URL**: l'URL Vercel del progetto (es. `https://gestionale-tuonome.vercel.app`
     per PROD, `https://gestionale-tuonome-staging.vercel.app` per TEST).
   - **Redirect URLs**: aggiungi anche `http://localhost:3000/*` per lo sviluppo locale
     e l'URL `/update-password` del tuo dominio (necessario per il link di reset
     password).
3. (Consigliato, dopo aver creato il tuo account proprietario) Vai su
   **Authentication → Settings** e disattiva **"Allow new users to sign up"** per
   impedire registrazioni successive: l'app è pensata per un singolo proprietario e la
   pagina `/setup` mostra comunque il form di registrazione solo se nessun utente è
   ancora presente, ma disabilitare i signup lato Supabase aggiunge un livello di
   sicurezza in più.

### 2.4 Recupero delle chiavi API

1. Vai su **Project Settings → API**.
2. Copia:
   - **Project URL** → variabile `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public key** → variabile `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. **Non copiare mai la `service_role` key in questo progetto**: l'app è
   volutamente 100% client-side e usa solo la chiave pubblica anon, protetta da RLS.

Incolla questi valori nei rispettivi file locali (copiati dai template):

```bash
cp .env.production.example .env.production    # per il progetto PROD
cp .env.development.example .env.development   # per il progetto TEST
```

---

## 3. Guida al deploy su Vercel & Git

### 3.1 Setup dei rami Git

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git checkout -b staging
git checkout main
git remote add origin <URL-DEL-TUO-REPO>
git push -u origin main
git push -u origin staging
```

- `main` → ambiente di **Produzione**
- `staging` → ambiente di **Test**

### 3.2 Import del progetto su Vercel

1. Vai su [vercel.com/new](https://vercel.com/new) e importa il repository.
2. Nella configurazione build, lascia i default (Vercel rileva Next.js
   automaticamente: `next build`, output directory gestita da Vercel).
3. **Production Branch**: imposta `main` in **Settings → Git**.

### 3.3 Variabili d'ambiente su Vercel

Vai su **Settings → Environment Variables** e aggiungi, **per ciascun ambiente**:

| Variabile | Ambiente Vercel | Valore |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Production | URL del progetto Supabase **PROD** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production | anon key del progetto Supabase **PROD** |
| `NEXT_PUBLIC_APP_ENV` | Production | `production` |
| `NEXT_PUBLIC_ENABLE_TEST_MODE` | Production | `false` |
| `NEXT_PUBLIC_SUPABASE_URL` | Preview (branch `staging`) | URL del progetto Supabase **TEST** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Preview (branch `staging`) | anon key del progetto Supabase **TEST** |
| `NEXT_PUBLIC_APP_ENV` | Preview (branch `staging`) | `test` |
| `NEXT_PUBLIC_ENABLE_TEST_MODE` | Preview (branch `staging`) | `true` |

Vercel permette di scoping delle env var per "Production" / "Preview" / "Development":
quando aggiungi ciascuna variabile, seleziona l'ambiente corretto e, per il valore
Preview, usa **"Add for specific branches"** selezionando `staging` così le Preview di
altri branch/PR non ricevono per errore le chiavi di test.

### 3.4 Deploy

- Ogni push su `main` genera automaticamente un deploy di **Produzione**
  (`https://<progetto>.vercel.app`).
- Ogni push su `staging` genera un deploy **Preview** dedicato
  (`https://<progetto>-git-staging-<team>.vercel.app`), con la Dev Toolbar attiva e
  puntato al database di Test.

### 3.5 Primo accesso

Apri l'URL di produzione (o di staging): poiché il database è vuoto, l'app mostra
automaticamente la schermata `/setup` per creare l'unico account proprietario.
Accessi successivi mostreranno solo il form `/login`.

---

## 4. Guida alle funzionalità avanzate

### 4.1 Dev Toolbar & Time-Travel (solo ambiente TEST)

Quando `NEXT_PUBLIC_ENABLE_TEST_MODE=true`, in basso a destra compare un pannello
"DEV TOOLBAR":

- **Data Simulata (Time-Travel)**: seleziona una data futura (o passata) per
  sovrascrivere la data "corrente" dell'app in tutti i calcoli lato client
  (proiezioni ferie/ROL nella pagina Cedolini, calcolo del prossimo addebito
  abbonamento). La data simulata è salvata in `localStorage` e persiste tra i
  refresh, finché non la resetti (campo vuoto).
- **Simula Addebito Abbonamenti**: invoca la funzione Postgres
  `charge_my_due_subscriptions(as_of)` passando la data simulata, così puoi
  verificare che l'automazione notturna produca le transazioni attese senza
  aspettare la mezzanotte. Questa funzione opera **solo** sui tuoi abbonamenti
  (RLS + `SECURITY INVOKER`): è sicura da esporre al client. Il job reale
  schedulato da `pg_cron` (`charge_all_due_subscriptions`) invece non è invocabile
  dal client per nessun motivo (permessi `EXECUTE` revocati a `authenticated`/`anon`).
- **Inietta Cedolino Demo**: ti porta sulla pagina "Cedolini & Ferie" e pre-compila
  il form di conferma con i dati del cedolino dimostrativo del Terziario (Netto
  1.800€, Ferie residue 2,16 gg, ROL residuo 5,33 h) — utile per testare rapidamente
  il flusso completo senza caricare un file reale.

La Dev Toolbar **non viene mai renderizzata in Produzione**: è condizionata
interamente da `NEXT_PUBLIC_ENABLE_TEST_MODE`, che nel `.env.production` è impostato
staticamente a `false`.

### 4.2 Rollback dei cedolini

Ogni cedolino registrato è collegato 1:1 a una transazione di accredito stipendio
(`payslips.transaction_id → transactions.id`). Cliccando "rollback" nello storico
cedolini, l'app invoca la funzione Postgres `rollback_payslip(p_payslip_id)`, che in
un'unica operazione:

1. Verifica che il cedolino appartenga all'utente autenticato (altrimenti errore).
2. Elimina la riga `payslips`.
3. Elimina la transazione di accredito collegata.

Il saldo ferie/ROL (vista `leave_balances`) riflette sempre l'**ultimo cedolino
registrato** (per periodo), non una somma: `payslips.ferie_balance`/`rol_balance`
sono già il saldo residuo assoluto letto dal cedolino (i cedolini italiani riportano
un riepilogo cumulativo Maturati/Goduti/Residui dall'assunzione, non un incremento
mensile da sommare). Se elimini l'ultimo cedolino con "rollback", il saldo torna
automaticamente a quello del cedolino precedente, perché la vista non è un
contatore denormalizzato ma una query sempre calcolata al volo.

### 4.3 Reset totale del database (sicuro)

In **Impostazioni → Zona pericolosa**, il pulsante rosso "RESET TOTALE DATABASE" apre
un modal che richiede di digitare esattamente `CANCELLA TUTTO` prima di abilitare la
conferma. Alla conferma, l'app chiama la funzione Postgres `purge_user_data()`, che
cancella (in ordine sicuro rispetto ai vincoli di chiave esterna) tutti i cedolini, gli
abbonamenti, le transazioni e i conti dell'utente corrente, e ricrea subito dopo il
conto di default "Banca" (vuoto, saldo zero) — esattamente lo stato di un account
appena registrato. **L'account di login (email/password) non viene toccato**: puoi
continuare a usare l'app da zero, senza dover creare un conto a mano.

Questa funzione è disponibile sia in Produzione sia in Test, proprio per permetterti
di ripulire i dati di prova senza dover ricreare l'intero progetto Supabase.

### 4.4 Eliminazione completa dell'account (dati + login)

Sempre in **Impostazioni → Zona pericolosa**, il pulsante "ELIMINA ACCOUNT" va oltre
il reset dati: richiede di digitare `ELIMINA ACCOUNT` e, alla conferma, chiama la
funzione Postgres `delete_own_account()`, che:

1. Riporta `app_settings.owner_registered` a `false`.
2. Cancella la riga dell'utente corrente in `auth.users`.

Tutti i dati applicativi (conti, transazioni, cedolini, abbonamenti) spariscono
automaticamente per effetto delle foreign key `on delete cascade` verso
`auth.users`: non serve cancellarli esplicitamente. Dopo la chiamata, il client
esegue anche `supabase.auth.signOut()` per ripulire la sessione locale e reindirizza
a `/setup`, dove è possibile registrare un nuovo proprietario — anche con
un'email diversa da quella appena eliminata, dato che l'app torna esattamente allo
stato di "database vuoto, nessun proprietario registrato".

A differenza di `purge_user_data()`, questa operazione è **irreversibile anche per le
credenziali di accesso**: consigliato esportare prima i propri dati (vedi sotto) se si
vuole poterli reimportare nel nuovo account.

### 4.5 Esporta / Importa dati

Sempre in Impostazioni:

- **Esporta Dati (JSON)** scarica un file con tutti i record dell'utente corrente
  (conti, transazioni, cedolini, abbonamenti), filtrati automaticamente da Row Level
  Security — non è possibile esportare dati di altri utenti nemmeno modificando il
  codice client. Il file include un marcatore di formato/versione per essere
  riconosciuto in fase di importazione.
- **Importa Dati (JSON)** legge un file esportato in precedenza e reinserisce i
  record nell'account attualmente autenticato, riscrivendo `user_id` sull'utente
  corrente ma **preservando gli UUID originali** di ogni riga: le relazioni tra
  tabelle (`account_id`, `transaction_id`) restano coerenti senza bisogno di
  rimappature. L'inserimento rispetta l'ordine delle dipendenze di chiave esterna
  (conti → transazioni → cedolini → abbonamenti).

Il caso d'uso tipico è: esporta i dati, elimina l'account con l'email attuale,
registrane uno nuovo con un'altra email, poi importa il file appena esportato per
ritrovare tutto lo storico nel nuovo account.

### 4.6 Automazione notturna abbonamenti

Il job `pg_cron` `nightly-subscription-charge` esegue ogni notte alle **00:05**
(fuso orario del server Postgres, tipicamente UTC) la funzione
`charge_all_due_subscriptions(current_date)`, che per **ogni utente** e per ogni
abbonamento attivo con `next_charge_date <= oggi`:

1. Crea una transazione di spesa (`type = 'expense'`, `source = 'subscription'`) per
   **ogni** ciclo di fatturazione scaduto, non solo il primo: se sono passati più mesi
   da `next_charge_date` (es. un salto della Dev Toolbar di più mesi in un colpo solo,
   o un periodo di inattività del cron), vengono registrati un addebito per novembre,
   uno per dicembre, ecc. — esattamente come se li avessi simulati un mese alla volta.
2. Avanza `next_charge_date` di un mese per ogni ciclo addebitato (mantenendo il
   giorno di fatturazione originale), fino a superare la data corrente.

Puoi verificare lo storico di esecuzione con:

```sql
select * from cron.job_run_details order by start_time desc limit 20;
```

### 4.7 Soft delete abbonamenti

Disattivare un abbonamento (pulsante "disattiva" nella pagina Abbonamenti) imposta
`is_active = false` senza eliminare la riga: lo storico degli addebiti passati resta
intatto per i grafici di analytics, e l'automazione notturna lo ignora finché non
viene riattivato. Il pulsante "elimina" invece cancella definitivamente la riga.

### 4.8 Categorie personalizzabili

Le categorie di transazioni/abbonamenti sono gestite in una tabella dedicata
(`categories`, separata per entrate/uscite), non hardcoded nel codice. Si aggiungono al
volo dal form stesso (opzione "+ Nuova categoria...") oppure da **Impostazioni →
Categorie**, dove si possono anche eliminare. Ogni nuovo proprietario riceve un set di
categorie di default alla registrazione (stipendio, affitto, spesa, ecc.).

### 4.9 Vista per conto in Finanza

Nella pagina Finanza un selettore in alto permette di passare dalla "Vista generale"
(tutti i conti aggregati) a un singolo conto: grafici e lista transazioni si filtrano
di conseguenza, e il form "Nuova transazione" precompila automaticamente quel conto
come conto di destinazione.

### 4.10 Grafici con zoom (Dashboard)

I grafici a barre (mensile) e a linee (andamento saldo) nella Dashboard supportano
pan (trascinamento) e zoom (rotellina/pinch) tramite `chartjs-plugin-zoom`, utile con
molti mesi di storico; un pulsante "Reset zoom" riporta alla vista completa.

### 4.11 Layout responsive

L'app usa una sidebar di navigazione a sinistra, sempre visibile quando la finestra è
più larga che alta (desktop, tablet in orizzontale); quando è più alta che larga
(smartphone in verticale) diventa un pannello a scomparsa aperto da un pulsante
hamburger. La decisione si basa sulle dimensioni reali della finestra (non un
breakpoint fisso), quindi si adatta anche ridimensionando una finestra desktop.

### 4.12 Gestione smart delle ferie

Nella pagina Cedolini, oltre al saldo attuale:

- **Ritmo di maturazione rilevato automaticamente**: quando carichi un cedolino, l'app
  cerca anche la data di assunzione ("DATA ASS.") e il maturato cumulativo ferie/ROL
  dall'assunzione (colonna "Maturati" delle tabelle riepilogo). Da questi due dati
  calcola il ritmo mensile REALE del tuo contratto (maturato ÷ mesi di anzianità) e lo
  usa al posto della stima CCNL generica per tutte le proiezioni — non devi inserire
  né scegliere nulla, arriva tutto dall'OCR dello stesso cedolino che carichi
  normalmente. Se questi due dati non vengono trovati (es. cedolino con layout
  diverso), l'app usa semplicemente la stima CCNL di default.
- **Previsione a data scelta**: quante ferie/ore ROL avrai a una data futura (preset
  rapidi: Natale, Capodanno, +3/+6/12 mesi, o una data qualsiasi) assumendo di non
  consumarne nel frattempo.
- **Ponti consigliati**: nei prossimi 15 mesi, quali brevi periodi di ferie a ridosso
  di weekend/festività nazionali massimizzano i giorni liberi consecutivi (es. "1
  giorno di ferie il 7 dicembre → 4 giorni liberi consecutivi"), con indicazione se il
  saldo ferie proiettato a quella data sarà sufficiente a coprirli.

### 4.13 Conto predefinito, trasferimenti e import estratto conto

- **Conto "Banca" predefinito**: ogni nuovo proprietario riceve automaticamente un
  conto chiamato "Banca" alla registrazione (e viene creato anche retroattivamente per
  chi ha già un account, se non esiste già), così puoi registrare la prima transazione
  o il primo cedolino senza dover prima creare un conto a mano.
- **Trasferimento tra conti** (Finanza → "Trasferimento tra conti"): sposta denaro tra
  due tuoi conti in un solo passaggio. Genera automaticamente una coppia di
  transazioni collegate (uscita dal conto di origine, entrata su quello di
  destinazione, stesso importo e data, categoria "trasferimento"), così i saldi di
  entrambi i conti restano coerenti. Eliminando una delle due righe dalla lista
  transazioni si elimina automaticamente anche l'altra.
- **Categoria abbonamenti fissa**: un abbonamento è per definizione una spesa
  ricorrente, quindi la sua categoria è sempre "abbonamenti" — non è più selezionabile
  in creazione/modifica (niente più "abbonamento con categoria svago"), regola imposta
  anche a livello di database come rete di sicurezza indipendente dal client.
- **Import estratto conto** (Finanza → "Importa estratto conto"): carica l'export
  della tua banca in Excel/CSV, oppure una foto/PDF dell'estratto conto (lettura OCR
  client-side, stessa pipeline privacy-first usata per i cedolini), scegliendo il
  conto di destinazione. Il riconoscimento di data/descrizione/importo/entrata-uscita
  è euristico (ogni banca esporta con un layout diverso): il risultato è sempre una
  tabella editabile — puoi correggere, ricategorizzare o escludere singole righe —
  prima di importare in blocco le transazioni selezionate. Per i formati "DATA
  SEGNO(D/A) IMPORTO VALUTA DESCRIZIONE" (comuni a diverse banche italiane) il segno
  entrata/uscita viene letto direttamente dalla lettera D (Dare)/A (Avere), non
  indovinato dalla descrizione.
- **Categoria suggerita in base a parole chiave**: ogni riga importata riceve una
  categoria suggerita cercando parole chiave nella causale/esercente (es.
  "BAR"/"RISTORANTE" → svago, "CANONE"/"AFFITTO" → affitto, "SUPERSTORE"/"CONAD" →
  spesa, "PETROLI"/"AUTOSTRADA" → trasporti, "FARMACIA"/"OTTICA" → salute,
  "RIMBORSO" → rimborso), solo se quella categoria esiste già tra le tue. Se nessuna
  parola chiave scatta (es. bollette luce/gas, ricariche di carte prepagate,
  addebiti PayPal generici), la riga resta nella categoria generica "altro" — non
  viene mai forzata su una categoria "a caso" solo perché compare per prima in
  ordine alfabetico nella tua lista. Sempre e solo un punto di partenza:
  correggibile riga per riga nella tabella di conferma, e restando modificabile
  anche dopo l'import — vedi il punto successivo.
- **Transazioni modificabili dopo il salvataggio**: nella lista transazioni di
  Finanza, il pulsante "modifica" (assente per le righe di un trasferimento, che
  restano una coppia collegata) apre la stessa riga in modifica — data, tipo,
  categoria, importo, descrizione — senza dover eliminare e ricreare la
  transazione. Utile soprattutto per correggere la categorizzazione automatica
  dell'import estratto conto quando la parola chiave non basta o manca.
- **Niente doppio conteggio di stipendi e abbonamenti già registrati**: due
  controlli automatici, entrambi per **importo** (mai per nome dell'esercente/causale):
  - *Stipendio*: lo stipendio viene tipicamente accreditato in banca il mese
    successivo a quello di competenza del cedolino, quindi la transazione creata
    confermando un cedolino usa una data provvisoria (la data di stampa del
    cedolino stesso se l'OCR la trova — "Stampato dd/mm/yyyy" — altrimenti il
    giorno 27 del mese di competenza). Se un'entrata dell'estratto conto coincide
    per importo con il netto di un cedolino la cui transazione non ha ancora una
    data confermata, la riga viene segnalata come possibile doppione: se la
    selezioni, **non genera una nuova transazione**, aggiorna solo la data di
    quella già esistente con quella reale del bonifico. Funziona anche
    nell'ordine inverso (estratto conto importato prima del cedolino): confermando
    il cedolino, l'app cerca una transazione di entrata già esistente con lo
    stesso netto (non ancora collegata a nessun cedolino) e la riusa invece di
    crearne una seconda.
  - *Abbonamenti*: se un'uscita dell'estratto conto coincide per importo (ed è
    entro una decina di giorni di data) con un addebito già registrato
    dall'automazione notturna abbonamenti, viene segnalata come possibile
    doppione allo stesso modo.
  - In entrambi i casi la riga resta **sempre visibile in tabella con la sua
    checkbox, ma deselezionata di default**, con una spiegazione in rosso sotto
    la descrizione (es. "Cedolino luglio 2026 già caricato nel gestionale" o
    "Spotify già presente nel gestionale"): sei sempre tu a decidere se
    selezionarla (per correggere la data di un cedolino, o perché in realtà non
    era un doppione).

---

## 5. Struttura del codice

```
gestionale-personale/
├── src/
│   ├── app/                      # Route Next.js (App Router)
│   │   ├── page.tsx               # Dashboard
│   │   ├── login/, setup/         # Autenticazione
│   │   ├── reset-password/, update-password/
│   │   ├── payslips/              # Modulo Cedolino, Ferie & ROL
│   │   ├── finance/               # Modulo Finanza (conti, transazioni, grafici)
│   │   ├── subscriptions/         # Modulo Abbonamenti
│   │   └── settings/              # Impostazioni + Reset dati
│   ├── components/                # Componenti UI riutilizzabili
│   ├── context/                   # ThemeProvider, AuthProvider, SimulatedDateProvider
│   ├── lib/
│   │   ├── supabase/               # Client Supabase (browser/server/middleware)
│   │   ├── hr/ccnlTerziario.ts     # Parametri e calcoli CCNL Terziario
│   │   ├── ocr/parsePayslip.ts     # OCR client-side (tesseract.js + pdfjs-dist)
│   │   └── hooks/                  # Hook dati (useAccounts, useTransactions, ...)
│   ├── types/database.types.ts    # Tipi TypeScript allineati a schema.sql
│   └── middleware.ts              # Protezione rotte + refresh sessione
├── supabase/schema.sql            # Schema completo: tabelle, RLS, funzioni, cron
├── public/                        # manifest.json, service worker, icone PWA
├── .env.production.example
└── .env.development.example
```

---

## 6. Sviluppo locale

```bash
npm install
cp .env.development.example .env.development
# modifica .env.development con le chiavi del tuo progetto Supabase di TEST
npm run dev
```

Apri [http://localhost:3000](http://localhost:3000). Al primo avvio (nessun utente nel
database di test) vedrai la schermata di configurazione iniziale.

```bash
npm run build     # build di produzione
npm run typecheck # controllo TypeScript
npm run lint      # ESLint
```

---

## 7. Modello dati ferie/ROL, parametri CCNL e disclaimer

### 7.1 Saldo assoluto, non incremento

Ogni cedolino salvato registra `ferie_balance`/`rol_balance`: il **saldo residuo
assoluto** così come appare sul cedolino reale (i cedolini italiani riportano quasi
sempre un riepilogo Maturati/Goduti/Residui cumulativo dall'assunzione, non "quanto
è maturato questo mese"). Il saldo mostrato nell'app (vista `leave_balances`) è
semplicemente il valore dell'**ultimo cedolino registrato** per periodo — non una
somma di tutti i cedolini. Quando registri un nuovo cedolino, l'app pre-compila
ferie/ROL con una stima ("ultimo saldo noto + maturazione mensile CCNL"), ma va
sempre corretta guardando il valore reale sul documento, perché l'app non può sapere
quante ferie/ROL hai effettivamente goduto nel frattempo.

### 7.2 Parametri CCNL

I calcoli di maturazione mensile stimata (`src/lib/hr/ccnlTerziario.ts`, usati per la
proiezione time-travel e per pre-compilare il form di un nuovo cedolino) usano i
seguenti parametri, coerenti con l'uso più comune nei cedolini del **CCNL Terziario,
Distribuzione e Servizi** (tempo indeterminato, 14 mensilità):

- **Ferie**: 26 giorni lavorativi annui → maturazione mensile ≈ **2,16 giorni**
  (26 / 12).
- **ROL + Ex-Festività**: 64 ore annue cumulate → maturazione mensile ≈ **5,33 ore**
  (64 / 12).

⚠️ **I CCNL di categoria fissano un monte ore/giorni annuo, ma il valore esatto può
variare** in base al livello di inquadramento, alla contrattazione integrativa
aziendale e agli accordi di secondo livello — un cedolino reale usato per calibrare
l'estrazione OCR di questo progetto mostrava, ad esempio, una maturazione ferie
effettiva più alta di quella qui sopra. Verifica sempre questi valori contro il
CCNL/cedolino reale della tua azienda. Se necessario, modifica **solo** le costanti
in `CCNL_TERZIARIO` (`src/lib/hr/ccnlTerziario.ts`): tutto il resto dell'app le
consuma senza bisogno di altre modifiche.

### 7.3 Estrazione OCR di ferie/ROL da cedolini a tabella

Molti software paghe italiani (es. Ranocchi Software, Zucchetti) stampano il
cedolino come un modulo a tabella dove etichetta e valore possono finire lontani
nel testo estratto "grezzo" da un PDF, anche se sono visivamente sulla stessa riga.
`extractTextFromPdf` (`src/lib/ocr/parsePayslip.ts`) raggruppa gli elementi di testo
per coordinata Y prima di cercare i pattern, così l'estrazione segue il layout
visivo riga per riga invece dell'ordine (spesso diverso) del content stream del PDF.
Per ferie/ROL, cerca il numero **più a destra** sulla riga dell'etichetta (o, se
quella riga non ne ha, sulla riga immediatamente successiva): nelle tabelle
Maturati/Goduti/Residui è tipicamente la colonna Residui quella più a destra, che è
esattamente il saldo assoluto che questo modello dati si aspetta.

L'estrazione OCR dei cedolini è euristica (basata su pattern regex comuni ai
software paghe italiani) e va sempre verificata/corretta nel form di conferma prima
del salvataggio: software paghe diversi (Zucchetti, TeamSystem, ADP, Inaz, ecc.)
formattano i cedolini in modo differente.
