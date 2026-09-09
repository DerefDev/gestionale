import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeProvider } from '@/context/ThemeProvider';
import { AuthProvider } from '@/context/AuthProvider';
import { SimulatedDateProvider } from '@/context/SimulatedDateProvider';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import { DevToolbar } from '@/components/DevToolbar';

export const metadata: Metadata = {
  title: 'Gestionale Personale - Finanza & HR',
  description: 'Gestionale personale avanzato: finanza, cedolini, ferie e ROL (CCNL Terziario)',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Gestionale',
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
