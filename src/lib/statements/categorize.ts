// Suggerimento di categoria per le transazioni importate da un estratto
// conto, basato su parole chiave nella descrizione/causale bancaria (nome
// dell'esercente, tipo di operazione). E' sempre e solo un PUNTO DI PARTENZA
// modificabile: nella tabella di conferma import puoi cambiarla riga per
// riga, e una volta importata resta comunque modificabile in qualunque
// momento dalla lista transazioni di Finanza (vedi TransactionsPanel).

import type { Category, TransactionType } from '@/types/database.types';

interface CategoryRule {
  pattern: RegExp;
  categoryName: string;
  type: TransactionType;
}

const RULES: CategoryRule[] = [
  { pattern: /stipendio|salario/i, categoryName: 'stipendio', type: 'income' },
  // Nome del datore di lavoro nella causale del bonifico: un'entrata da
  // "I LABS INDUSTRY" e' quasi certamente lo stipendio, anche quando non
  // corrisponde a nessun cedolino gia' registrato (es. prima ancora di
  // caricare il cedolino di quel mese, o un importo diverso dal solito).
  { pattern: /i\s*labs|\bindustry\b/i, categoryName: 'stipendio', type: 'income' },
  { pattern: /\bbonus\b/i, categoryName: 'bonus', type: 'income' },
  { pattern: /rimbors/i, categoryName: 'rimborso', type: 'income' },

  { pattern: /affitto|canone|locazione/i, categoryName: 'affitto', type: 'expense' },
  { pattern: /farmaci|parafarmac|ospedal|clinic|dentist|ottic|medic/i, categoryName: 'salute', type: 'expense' },
  {
    pattern: /ristorant|pizzeri|trattori|osteri|\bbar\b|\bpub\b|discotec|\bcinema\b/i,
    categoryName: 'svago',
    type: 'expense',
  },
  {
    pattern: /supermerc|super\s?store|\bconad\b|\bcoop\b|esselunga|carrefour|\blidl\b|eurospin|\bdespar\b|\bfamila\b/i,
    categoryName: 'spesa',
    type: 'expense',
  },
  {
    pattern: /benzina|carburante|\bpetroli\b|autostrad|pedaggio|parcheggio|trenital|\batm\b|\btaxi\b|\buber\b/i,
    categoryName: 'trasporti',
    type: 'expense',
  },
  { pattern: /netflix|spotify|prime\s*video|disney/i, categoryName: 'abbonamenti', type: 'expense' },
];

/**
 * Suggerisce una categoria in base a parole chiave nella descrizione, SOLO
 * se quella categoria esiste gia' tra le categorie dell'utente per quel
 * tipo (entrata/uscita) - non ne inventa mai di nuove. Restituisce null se
 * nessuna regola scatta o se la categoria suggerita non esiste: in quel
 * caso il chiamante ricade sul default generico (prima categoria del tipo).
 */
export function guessCategoryFromDescription(
  description: string,
  type: TransactionType,
  categories: Category[]
): string | null {
  for (const rule of RULES) {
    if (rule.type !== type) continue;
    if (!rule.pattern.test(description)) continue;
    const match = categories.find((c) => c.type === type && c.name.toLowerCase() === rule.categoryName);
    if (match) return match.name;
  }
  return null;
}
