// Offline cache for Surprise Town. Bump VERSION when any page file changes (voice clips and pictures are cached as they are used).
const VERSION = 'surprise-town-v7';
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './fonts/fredoka-600.woff2', './fonts/andika-700.woff2',
  ...'abcdefghijklmnopqrstuvwxyz'.split('').map((l) => `./voice/${l}.mp3`), './voice/m1.mp3', './voice/z1.mp3',
  ...'abcdefghijklmnp'.split('').map((l) => `./objects/${l}.png`)];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
// only this game's old caches are removed: the site shares one cache store across /lab/
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('surprise-town-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(VERSION).then((k) => k.put('./index.html', c)); return r; }).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then((k) => k.put(e.request, c)); } return r; })));
});
