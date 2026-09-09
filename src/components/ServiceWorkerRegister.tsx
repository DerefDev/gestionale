'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // installazione PWA non critica: ignora eventuali errori (es. dev senza https)
      });
    }
  }, []);
  return null;
}
