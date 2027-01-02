// Keeps the page itself available offline: newest version when online, saved copy when not. The cantos are kept apart from it: see keep.js.
const MINE = 'kriti-bhagavatham-', CACHE = MINE + '14';
const FILES = ['./', 'app.js', 'style.css', 'keep.js', 'find.js', 'names.js', 'follow.js', 'times.js', 'steady.js', 'manifest.webmanifest', ...['style.css', 'group.js', 'config.js', 'steps.js', 'shruthi.js', 'shruthi.css', 'scroll.js', 'player.js', 'edits.js', 'own.js', 'verses.js', 'series.js', 'search.js', 'icons/icon-48.png', 'icons/icon-192.png'].map(f => '../' + f)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(MINE) && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // The PDF reader is only for publishing, so it isn't kept.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok && !/\/vendor\/|\/(pair|read|scripts|glyphs)\.js$/.test(e.request.url)) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request.url.split(/[?#]/)[0], copy))); } return r; })
    .catch(async () => (await (await caches.open(CACHE)).match(e.request, { ignoreSearch: true })) || Response.error()));
});
