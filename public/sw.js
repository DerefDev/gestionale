// Service Worker minimale per installabilità PWA (Android/iOS): rende l'app
// installabile su home screen. Le chiamate a Supabase (rete) non vengono mai
// messe in cache: i dati finanziari devono sempre essere freschi.
//
// IMPORTANTE: intercettiamo SOLO le richieste per i pochi file elencati in
// APP_SHELL (icone, manifest). Una versione precedente intercettava OGNI
// richiesta GET same-origin non di navigazione, incluse quelle che Next.js
// emette durante il routing client-side (fetch dei payload RSC): quando una
// di queste viene annullata da una navigazione successiva (cosa normale e
// frequente in una SPA), `fetch(request)` nel fallback rifiuta e, non
// essendo gestito, produce un "Uncaught (in promise) TypeError: Failed to
// fetch" - esattamente l'errore osservato navigando tra le pagine. Le
// richieste di navigazione (documento HTML) non vengono intercettate per lo
// stesso motivo gia' documentato in precedenza: Next.js rigenera i nomi dei
// bundle ad ogni build, quindi un HTML servito da cache vecchia punterebbe a
// file ormai inesistenti, con l'app che appare caricata ma mai interattiva.
// Bump di CACHE_NAME forza lo scarto di eventuali cache vecchie e piu'
// problematiche gia' installate nei browser dei visitatori.
const CACHE_NAME = 'gestionale-shell-v4';
const APP_SHELL = ['/manifest.json', '/icons/icon.svg', '/icons/icon-maskable.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;
  if (request.method !== 'GET') return;
  // Solo i file dell'app shell precaricati vengono gestiti dal service
  // worker: tutto il resto (navigazioni, richieste RSC/dati di Next.js,
  // chunk JS, chiamate a Supabase) passa sempre nativamente alla rete.
  if (!APP_SHELL.includes(url.pathname)) return;

  event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
});
