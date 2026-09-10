// Service Worker minimale per installabilità PWA (Android/iOS) + cache offline
// dell'app shell. Le chiamate a Supabase (rete) non vengono mai messe in cache:
// i dati finanziari devono sempre essere freschi.
//
// IMPORTANTE: le richieste di NAVIGAZIONE (il documento HTML, es. "/") sono
// servite con strategia "rete-first, cache come fallback offline" e non
// "cache-first". Next.js rigenera i nomi dei file JS/CSS ad ogni build (hash
// nel filename): se l'HTML della shell venisse servito da una cache vecchia,
// conterrebbe riferimenti a bundle che il nuovo deploy ha gia' rimosso dal
// server, con il risultato che l'app appare caricata ma non e' MAI interattiva
// (nessun errore visibile, i click sui pulsanti non fanno nulla). Bump di
// CACHE_NAME forza inoltre lo scarto di eventuali cache vecchie gia'
// installate nei browser dei visitatori.
const CACHE_NAME = 'gestionale-shell-v2';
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

  // Mai intercettare chiamate verso Supabase o altre API esterne.
  if (url.origin !== self.location.origin) return;
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    // Rete-first: prende sempre l'HTML piu' recente quando online (evitando
    // riferimenti a bundle JS ormai inesistenti), aggiornando la cache per un
    // eventuale fallback offline futuro.
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Asset statici immutabili (icone, manifest): cache-first va bene, non
  // cambiano mai senza cambiare anche nome/percorso del file.
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
});
