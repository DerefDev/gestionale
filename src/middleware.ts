import { type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Applica il middleware a tutte le rotte tranne asset statici,
     * immagini, manifest, service worker e il worker OCR di pdfjs-dist
     * (deve restare raggiungibile anche senza sessione "fresca").
     */
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|icons/|pdf.worker.min.mjs).*)',
  ],
};
