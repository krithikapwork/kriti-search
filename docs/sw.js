// Keeps the app itself available offline: newest version when online, saved copy when not.
const CACHE = 'kriti-app-82';
const OTHERS = ['./master/', './publisher/', './bhagavatham/'].map(u => new URL(u, location).pathname); // these look after their own files
const FILES = ['./', 'app.js', 'where.js', 'style.css', 'lists.js', 'own.js', 'edits.js', 'compare.js', 'similar.js', 'scroll.js', 'series.js', 'verses.js', 'steps.js', 'shruthi.js', 'shruthi.css', 'lines.js', 'player.js', 'split.js', 'drag.js', 'group.js', 'who.js', 'places.js', 'search.js', 'groups.js', 'parse.js', 'scripts.js', 'glyphs.js', 'book.js', 'config.js', 'manifest.webmanifest', 'icons/icon-48.png', 'icons/icon-192.png', 'qr.js', 'vendor/qrcode.mjs', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && !/^kriti-(master|publisher|bhagavatham|tambura)-/.test(k)).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (OTHERS.some(p => new URL(e.request.url).pathname.startsWith(p))) return;
  // Always asks whether there is a newer copy, so old and new files are never mixed.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; })
    .catch(async () => (await (await caches.open(CACHE)).match(e.request)) || Response.error()));
});
