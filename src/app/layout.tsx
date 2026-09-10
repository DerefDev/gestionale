import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeProvider } from '@/context/ThemeProvider';
import { AuthProvider } from '@/context/AuthProvider';
import { SimulatedDateProvider } from '@/context/SimulatedDateProvider';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import { DevToolbar } from '@/components/DevToolbar';

// L'intera app e' client-side e dietro autenticazione (nessuna pagina ha
// contenuto statico "pubblico" da pre-renderizzare): forziamo il rendering
// dinamico per evitare che `next build` provi a generare staticamente pagine
// che chiamano createClient() (che richiede le variabili NEXT_PUBLIC_SUPABASE_*
// a runtime) durante la fase di build stessa.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Gestionale Personale - Finanza & HR',
  description: 'Gestionale personale avanzato: finanza, cedolini, ferie e ROL (CCNL Terziario)',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Gestionale',
  },
  other: {
    // Next.js emette solo il meta tag legacy "apple-mobile-web-app-capable"
    // tramite `appleWebApp`; i browser Chromium moderni segnalano come
    // deprecato quel tag e chiedono anche lo standard "mobile-web-app-capable".
    'mobile-web-app-capable': 'yes',
  },
};

export const viewport: Viewport = {
  themeColor: '#0EA5E9',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <SimulatedDateProvider>
            <AuthProvider>
              {children}
              <DevToolbar />
            </AuthProvider>
          </SimulatedDateProvider>
        </ThemeProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
