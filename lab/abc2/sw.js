// The ABC Surprise Box moved to /lab/town/ (29 Nov 2026). This worker replaces the old one, clears the old game's
// caches (only its own: the site shares one cache store) and unregisters itself, so the redirect page is always fetched.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('abc-box')).map((k) => caches.delete(k))))
    .then(() => self.registration.unregister())
    .then(() => self.clients.claim())
));
