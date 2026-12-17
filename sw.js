// Service worker: rende l'app utilizzabile offline.
const VERSION = 'ciclica-v11';
const ASSETS = [
  './', './index.html', './app.css',
  './app.js', './store.js', './engine.js', './dates.js', './ics.js', './ui.js',
  './log.js', './calendar.js', './insights.js', './settings.js', './methods.js', './icons.js', './guide.js', './mascot.js',
  './mascot/felice.webp', './mascot/sorpresa.webp', './mascot/triste.webp', './mascot/arrabbiata.webp',
  './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== 'ciclica-dynamic').map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const url = new URL(req.url);
  if (url.pathname.endsWith('.ics')) {
    e.respondWith(caches.open('ciclica-dynamic').then((c) => c.match(req, { ignoreSearch: true })).then((r) => r || fetch(req)));
    return;
  }
  // rete prima (per ricevere gli aggiornamenti), cache se offline
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});
