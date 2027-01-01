// Keeps the app itself available offline: newest version when online, saved copy when not.
const CACHE = 'kriti-app-72', MASTER = new URL('./master/', location).pathname;
const FILES = ['./', 'app.js', 'style.css', 'lists.js', 'own.js', 'edits.js', 'compare.js', 'similar.js', 'scroll.js', 'series.js', 'player.js', 'split.js', 'group.js', 'who.js', 'places.js', 'search.js', 'groups.js', 'parse.js', 'scripts.js', 'glyphs.js', 'book.js', 'config.js', 'manifest.webmanifest', 'icons/icon-48.png', 'icons/icon-192.png', 'qr.js', 'vendor/qrcode.mjs', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && !k.startsWith('kriti-master-')).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.startsWith(MASTER)) return; // the publishers' master copy looks after its own files
  // Always asks whether there is a newer copy, so old and new files are never mixed.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; })
    .catch(async () => (await caches.match(e.request)) || Response.error()));
});
