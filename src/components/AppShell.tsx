'use client';

import { useEffect, useState } from 'react';
import { Sidebar } from './Sidebar';
import { useIsLandscape } from '@/lib/hooks/useIsLandscape';

/**
 * Involucro di layout usato da tutte le pagine protette: mostra la sidebar
 * di navigazione sempre aperta (a sinistra) quando la finestra e' in
 * orientamento landscape (desktop, tablet ruotato), oppure come un cassetto
 * a scomparsa aperto da un pulsante hamburger quando e' in portrait
 * (smartphone in verticale). La decisione si basa sulle dimensioni reali
 * della finestra (vedi useIsLandscape), non su un breakpoint CSS fisso, cosi'
 * si adatta anche a un browser desktop ridimensionato molto stretto/alto.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const isLandscape = useIsLandscape();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Se si passa da portrait a landscape (es. rotazione tablet) mentre il
  // cassetto era aperto, chiudilo: in landscape la sidebar e' gia' sempre
  // visibile come pannello fisso, il cassetto non ha piu' senso.
  useEffect(() => {
    if (isLandscape) setDrawerOpen(false);
  }, [isLandscape]);

  if (isLandscape) {
    return (
      <div className="min-h-screen flex">
        <aside className="sticky top-0 h-screen shrink-0 border-r border-black/10 dark:border-white/10">
          <Sidebar />
        </aside>
        <div className="flex-1 min-w-0">
          <main className="mx-auto max-w-6xl px-4 py-6 space-y-6">{children}</main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 flex items-center gap-3 px-4 py-3 border-b border-black/10 dark:border-white/10 bg-surface-light/90 dark:bg-surface-dark/90 backdrop-blur">
        <button
          onClick={() => setDrawerOpen(true)}
          aria-label="Apri menu"
          className="btn-secondary text-sm px-2.5 py-1.5"
        >
          ☰
        </button>
        <span className="font-semibold text-sm">Gestionale</span>
      </header>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}
      <div
        className={`fixed z-40 top-0 left-0 h-full shadow-xl transition-transform duration-200 ease-out ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <Sidebar onNavigate={() => setDrawerOpen(false)} />
      </div>

      <main className="px-4 py-6 space-y-6">{children}</main>
    </div>
  );
}
