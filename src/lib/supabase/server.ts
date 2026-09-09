import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { Database } from '@/types/database.types';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// Client Supabase per Server Components / Route Handlers. Usa SOLO la anon
// key (mai la service_role key) e propaga la sessione via cookie httpOnly
// gestiti da @supabase/ssr. Nessun accesso privilegiato lato server: tutta
// la sicurezza dei dati resta demandata a Row Level Security su Postgres.
export function createClient() {
  const cookieStore = cookies();

  return createServerClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Chiamato da un Server Component: la scrittura cookie è delegata
          // al middleware, che gira su ogni richiesta e rinfresca la sessione.
        }
      },
    },
  });
}
