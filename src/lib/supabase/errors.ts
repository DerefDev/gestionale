import type { PostgrestError } from '@supabase/supabase-js';

/**
 * Traduce i codici di errore Postgres piu' comuni (es. violazione di un
 * indice UNIQUE, codice 23505) in messaggi leggibili per l'utente, invece di
 * mostrare il testo grezzo di Postgres (che nomina l'indice/vincolo interno).
 */
export function friendlyDbErrorMessage(error: PostgrestError, entityLabel: string): string {
  if (error.code === '23505') {
    return `Esiste già ${entityLabel} con questo nome. Scegline uno diverso.`;
  }
  return error.message;
}
