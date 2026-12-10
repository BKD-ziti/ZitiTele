// Offline support. Online, every request goes to the network first, so a new
// version shows up on the next load. Offline, the last copy is served.
const CACHE = 'zititele-v5';
const SHELL = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'script.js',
  'manifest.webmanifest',
  'icon.svg',
  'favicon.svg',
  'favicon.ico',
  'apple-touch-icon.png',
  'fonts/atkinson-400.woff2',
  'fonts/atkinson-700.woff2',
  'fonts/atkinson-400-italic.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('zititele-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())),
      ),
  );
});
