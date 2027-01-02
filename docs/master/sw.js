// Keeps the app itself available offline: newest version when online, saved copy when not.
const MINE = 'kriti-master-app-', CACHE = MINE + '24';
const FILES = ['./', 'app.js', 'style.css', 'config.js', 'book.js', 'google.js', 'copy.js', 'shelf.js', 'scripts.js', 'manifest.webmanifest', 'icons/icon-48.png', 'icons/icon-192.png',
  ...['search.js', 'groups.js', 'edits.js', 'own.js', 'similar.js', 'scroll.js', 'series.js', 'lines.js', 'player.js', 'split.js', 'verses.js', 'steps.js', 'shruthi.js', 'shruthi.css', 'parse.js', 'glyphs.js', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs'].map(f => '../' + f)]; // the last ones are shared with the everyday app
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
// The everyday app keeps its files in the same browser, so only this app's old ones are cleared.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(MINE) && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Always asks whether there is a newer copy, so old and new files are never mixed.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; })
    .catch(async () => (await (await caches.open(CACHE)).match(e.request)) || Response.error()));
});
