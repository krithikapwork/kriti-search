// Bookmarks and folders of the master copy. They are one flat record, so two devices' changes can always be put together, whatever order they arrive in:
//   'f:<folder>'        [time, name]   or [time, null] once deleted
//   's:<folder>/<song>' [time, title]  or [time, null] once taken out
// The newest time wins. Bookmarks are a folder that is always there.
export const MARKS = 'marks';
export const merge = (a, b) => { const out = { ...a }; for (const [k, v] of Object.entries(b || {})) if (!out[k] || v[0] > out[k][0]) out[k] = v; return out; };
const put = (shelf, k, v) => ({ [k]: [Math.max(Date.now(), (shelf[k]?.[0] || 0) + 1), v] });
export const newId = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// Each of these gives only what changed.
export const name = (shelf, id, text) => put(shelf, 'f:' + id, text);
export const drop = (shelf, id) => put(shelf, 'f:' + id, null);
export const set = (shelf, id, songs, on) => Object.assign({}, ...songs.filter(s => !!shelf[`s:${id}/${s.id}`]?.[1] !== on).map(s => put(shelf, `s:${id}/${s.id}`, on ? s.title || s.id : null)));
// The folders by name, each with its songs in the order they were added. Bookmarks come first.
export function folders(shelf) {
  const all = new Map([[MARKS, { id: MARKS, name: 'Bookmarks', songs: [] }]]);
  for (const [k, [, v]] of Object.entries(shelf)) if (k.startsWith('f:') && v) all.set(k.slice(2), { id: k.slice(2), name: v, songs: [] });
  for (const [k, [t, title]] of Object.entries(shelf)) { const m = /^s:([^/]+)\/(.+)$/.exec(k); if (m && title) all.get(m[1])?.songs.push({ id: m[2], title, t }); }
  for (const f of all.values()) f.songs.sort((a, b) => a.t - b.t);
  const [marks, ...rest] = all.values();
  return [marks, ...rest.sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1)];
}
