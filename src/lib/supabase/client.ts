'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@/types/database.types';

// Client Supabase per componenti "use client". Legge le chiavi pubbliche
// dall'ambiente attivo (Prod o Test) iniettato da Vercel/Next in build time.
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  // Errore volutamente esplicito: evita di far partire l'app puntando al
  // progetto Supabase sbagliato (o a nessun progetto) per env mancanti.
  throw new Error(
    'Variabili NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY mancanti. ' +
      'Controlla .env.production o .env.development (vedi README).'
  );
}

export function createClient() {
  return createBrowserClient<Database>(SUPABASE_URL!, SUPABASE_ANON_KEY!);
}
