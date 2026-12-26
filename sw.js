/* WordNest offline shell (landed V3.6.88, 2026-12-25).
   github.io is intermittently unreachable from his network without a
   VPN, so the app shell must open from cache first. Strategy:
   same-origin GET = cache-first with background revalidation, so the
   app opens instantly offline and a new version lands in cache
   whenever the network works, showing on the next open. Dictionary /
   translation / AI APIs are not intercepted. */
const SHELL = 'wordnest-shell-v1';
const RUNTIME = 'wordnest-runtime-v1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon.svg', './dict.js', './book.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(
    ks.filter(k => k !== SHELL && k !== RUNTIME).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});
function swr(req, cacheName) {
  return caches.open(cacheName).then(cache => cache.match(req).then(cached => {
    const network = fetch(req).then(res => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => cached);
    return cached || network;
  }));
}
function netFirst(req) {
  /* The page itself: network first (2.5s cap) so a new version shows
     on the open that fetches it, cache fallback keeps offline opens
     instant. He was two versions behind and could not tell why. */
  return caches.open(SHELL).then(cache => {
    const net = fetch(req).then(res => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    });
    const timer = new Promise((_, rej) => setTimeout(rej, 2500));
    return Promise.race([net, timer]).catch(() =>
      cache.match(req).then(c => c || net));
  });
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === self.location.origin) {
    const isPage = e.request.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname);
    e.respondWith(isPage ? netFirst(e.request) : swr(e.request, SHELL));
    return;
  }
  if (/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(url.hostname))
    e.respondWith(swr(e.request, RUNTIME));
});
