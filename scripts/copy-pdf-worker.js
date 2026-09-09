// pdfjs-dist v4 ships il proprio worker come modulo ESM (pdf.worker.min.mjs).
// Se lo si referenzia con `new URL(..., import.meta.url)` webpack lo trascina
// nella pipeline di build e Terser prova a minificarlo come script "classico",
// fallendo su `import`/`export` (vedi errore di build Vercel: "'import', and
// 'export' cannot be used outside of module code").
//
// Soluzione: copiamo il file così com'è in /public in una fase pre-build,
// cosi' Next.js lo serve come asset statico (nessuna trasformazione webpack)
// e lo referenziamo a runtime con un semplice path assoluto '/pdf.worker.min.mjs'.
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs');
const destDir = path.join(__dirname, '..', 'public');
const dest = path.join(destDir, 'pdf.worker.min.mjs');

if (!fs.existsSync(src)) {
  console.warn('[copy-pdf-worker] pdf.worker.min.mjs non trovato in node_modules/pdfjs-dist/build: salto la copia.');
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(src, dest);
console.log('[copy-pdf-worker] pdf.worker.min.mjs copiato in /public');
