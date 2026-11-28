// Offline cache for the ABC Surprise Box. Bump VERSION when any file changes.
const VERSION = 'abc-box-v2';
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const FILES = [
  './', './index.html', './manifest.json', './icon-192.png', './icon-512.png',
  './fonts/fredoka-600.woff2', './fonts/andika-700.woff2',
  ...LETTERS.map((l) => `./voice/${l}.mp3`), './voice/m1.mp3', './voice/z1.mp3',
  ...'abcdefghijklmnp'.split('').map((l) => `./objects/${l}.png`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
