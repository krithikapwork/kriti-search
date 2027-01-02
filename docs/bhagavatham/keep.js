// What this device keeps of the Srimad Bhagavatham: only the cantos read lately, up to a limit. The one unused for longest makes way.
const open = (name, store) => new Promise((ok, no) => {
  const r = indexedDB.open(name, 1);
  // Another app's storage is only looked into. If it isn't there it must not be made here, or that app would find it empty.
  r.onupgradeneeded = () => store ? r.result.createObjectStore(store) : r.transaction.abort();
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const NAME = 'kriti-bhagavatham';
async function tx(mode, f) {
  const d = await open(NAME, 'k');
  try { return await new Promise((ok, no) => { const t = d.transaction('k', mode), r = f(t.objectStore('k')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); }
  finally { d.close(); }
}
const get = key => tx('readonly', s => s.get(key)).catch(() => undefined);
const put = (key, v) => tx('readwrite', s => s.put(v, key)).catch(() => {});
const ROOM = 2e6; // bytes. Nobody is asked about it: when it's full, the canto unused for longest goes.
export const loadInfo = async () => await get('info') || {}; // { version, about, role, pass }
export const saveInfo = info => put('info', info);

const pipe = async (data, by) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(by)).arrayBuffer());
const zip = globalThis.CompressionStream ? async text => ({ zip: true, bytes: await pipe(text, new CompressionStream('gzip')) }) : async text => ({ bytes: new TextEncoder().encode(text) });
const unzip = async x => new TextDecoder().decode(x.zip ? await pipe(x.bytes, new DecompressionStream('gzip')) : x.bytes);
export const kept = async () => (await get('kept') || []).sort((a, b) => b.used - a.used); // [{ n, size, used }], the latest first
export const fits = (list, room) => { let sum = 0; return list.filter(x => (sum += x.size) <= room || sum === x.size); }; // the latest one always stays
// Changes to the list take turns, as several cantos can arrive together.
let last = Promise.resolve();
const turn = f => { const mine = last.then(f); last = mine.catch(() => {}); return mine; };
async function settle(list) {
  const stay = fits(list, ROOM), gone = list.filter(x => !stay.includes(x));
  await tx('readwrite', s => { for (const x of gone) s.delete('canto:' + x.n); return s.put(stay, 'kept'); });
}
export async function loadCanto(n) {
  try {
    const x = await get('canto:' + n); if (!x) return null;
    turn(async () => { const list = await kept(), mine = list.find(k => k.n === n); if (mine) { mine.used = Date.now(); await put('kept', list); } });
    return JSON.parse(await unzip(x));
  } catch { return null; }
}
export async function saveCanto(n, canto) {
  try {
    const x = await zip(JSON.stringify(canto));
    await turn(async () => { const list = [{ n, size: x.bytes.length, used: Date.now() }, ...(await kept()).filter(k => k.n !== n)]; await tx('readwrite', s => s.put(x, 'canto:' + n)); await settle(list); });
  } catch {} // no room: it is still shown, and fetched again next time
}
export const dropCantos = () => turn(() => tx('readwrite', s => { for (let n = 1; n <= 12; n++) s.delete('canto:' + n); return s.delete('kept'); })).catch(() => {});
// Recordings are kept apart from the cantos, with room of their own. Only publishers have them.
const SOUND_ROOM = 60e6;
export const keptSounds = async () => (await get('sounds') || []).sort((a, b) => b.used - a.used); // [{ n: '10.31', size, used }]
export async function loadSound(n) {
  try { const x = await get('sound:' + n); if (!x) return null; turn(async () => { const list = await keptSounds(), mine = list.find(k => k.n === n); if (mine) { mine.used = Date.now(); await put('sounds', list); } }); return new Blob([x.bytes], { type: x.type }); } catch { return null; }
}
export async function saveSound(n, type, bytes) {
  try {
    await turn(async () => { const list = [{ n, size: bytes.byteLength, used: Date.now() }, ...(await keptSounds()).filter(k => k.n !== n)], stay = fits(list, SOUND_ROOM);
      await tx('readwrite', s => { for (const x of list) if (!stay.includes(x)) s.delete('sound:' + x.n); s.put({ type, bytes }, 'sound:' + n); return s.put(stay, 'sounds'); }); });
  } catch {}
}
export const dropSounds = () => turn(async () => { const all = await keptSounds(); await tx('readwrite', s => { for (const x of all) s.delete('sound:' + x.n); return s.delete('sounds'); }); }).catch(() => {});
export const dropAll = () => tx('readwrite', s => s.clear()).catch(() => {});

// The sign-in of the app this was opened from, so nobody types it twice. Publishers' comes first, except for the members' app.
async function look(name, store, pick) { try { const d = await open(name); try { return await new Promise(ok => { const r = d.transaction(store).objectStore(store).get('state'); r.onsuccess = () => ok(pick(r.result || {})); r.onerror = () => ok(''); }); } finally { d.close(); } } catch { return ''; } }
export async function signIn(from) {
  const publisher = () => look('kriti-publisher', 'book', s => s.group?.pass), member = () => look('kirtan-search', 'book', s => s.group?.pass);
  const master = () => look('kriti-master', 'book', s => s.everyday);
  for (const f of from === 'master' ? [master, publisher] : from === 'publisher' ? [publisher] : [member]) { const p = await f(); if (p) return p; }
  return '';
}
