// Service Worker minimale per installabilità PWA (Android/iOS): rende l'app
// installabile su home screen. Le chiamate a Supabase (rete) non vengono mai
// messe in cache: i dati finanziari devono sempre essere freschi.
//
// IMPORTANTE: le richieste di NAVIGAZIONE (il documento HTML) NON vengono
// intercettate. Due motivi:
// 1. Next.js rigenera i nomi dei file JS/CSS ad ogni build (hash nel
//    filename): servire un HTML vecchio dalla cache lo farebbe puntare a
//    bundle che il nuovo deploy ha gia' rimosso dal server, con la pagina
//    che appare caricata ma non e' MAI interattiva (nessun errore visibile,
//    i click sui pulsanti non fanno nulla).
// 2. Un fallback "rete poi cache" per la navigazione puo' risolversi a
//    `undefined` quando non c'e' nulla in cache (prima visita, o richiesta
//    annullata da un redirect/nuova navigazione) - `event.respondWith` non
//    accetta un valore non-Response e produce un errore di rete non gestito
//    esattamente come quello osservato navigando verso una pagina interna.
// L'app comunque richiede sempre una connessione a Supabase per essere
// utile: un fallback offline per l'HTML non avrebbe reale valore pratico.
// Bump di CACHE_NAME forza lo scarto di eventuali cache vecchie e piu'
// problematiche gia' installate nei browser dei visitatori.
const CACHE_NAME = 'gestionale-shell-v3';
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
  // Navigazione (HTML): lascia gestire tutto nativamente al browser, sempre
  // fresca dalla rete. Vedi commento in testa al file.
  if (request.mode === 'navigate') return;

  // Asset statici immutabili (icone, manifest): cache-first va bene, non
  // cambiano mai senza cambiare anche nome/percorso del file.
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
});
