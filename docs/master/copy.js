// Works out what copying songs into the everyday app would do, and what undoing it would.
import { closest, SAME, CLOSE } from '../similar.js';
import { near } from '../search.js';
const idThere = s => 'm' + s.id; // says which master song it came from, and stays when the song is edited there
// As the everyday app keeps its own custom songs: they can be edited and deleted there, and stay when a new book is published.
export const toCustom = s => ({ id: idThere(s), mine: true, title: s.title, lyrics: s.lyrics, ...(s.tamil && { tamil: s.tamil }), ...(s.sanskrit && { sanskrit: s.sanskrit }), photos: [], ragam: s.ragam, deity: s.deity, composer: s.composer, language: s.language, tags: [], index: '', video: s.video || '', page: 0 });
// Sorts the songs into: fresh, had (already there, whatever its number), and alike (another version, perhaps). `there` is the everyday song it matched.
export async function plan(songs, everyday, onProgress) {
  const ids = new Map(everyday.map(s => [s.id, s])), out = { fresh: [], had: [], alike: [] }, rest = [];
  for (const song of songs) { const there = ids.get(song.id) || ids.get(idThere(song)); there ? out.had.push({ song, there }) : rest.push(song); }
  const near = await closest(rest.map(s => ({ title: s.title, words: s.lyrics })), everyday, onProgress);
  rest.forEach((song, i) => { const m = near[i]; (m?.part >= SAME ? out.had : m?.part >= CLOSE ? out.alike : out.fresh).push({ song, there: m?.song }); });
  return out;
}
// The groups (categories, composers and so on) that the everyday app doesn't have. One that is only spelled a little differently there comes with that name in `like`.
export function extra(groups, theirs) {
  const names = new Map(); for (const g of theirs) if (!g.main) { if (!names.has(g.facet)) names.set(g.facet, []); names.get(g.facet).push(g); }
  const out = new Map();
  for (const g of groups) {
    const there = names.get(g.facet) || []; if (g.main || there.some(t => t.key === g.key)) continue;
    const like = there.find(t => t.says.some(a => g.says.some(b => a && (a === b || a.length > 6 && b.length > 6 && near(a, b, Math.min(a.length, b.length) > 8 ? 2 : 1)))));
    out.set(g.key, like ? like.name : '');
  }
  return out;
}
// Never twice, even if another device copied some of them meanwhile.
export function add(everyday, songs) {
  const ids = new Set(everyday.map(s => s.id)), fresh = songs.map(toCustom).filter(s => !ids.has(s.id));
  return { songs: [...everyday, ...fresh], stamps: Object.fromEntries(fresh.map(s => [s.id, stamp(s)])) };
}
// Takes a copy back out. Songs edited since, or put in a folder, stay. `stamps` has each copied song's id and a mark of how it was.
export const stamp = s => { let h = 5381; for (const c of JSON.stringify(s)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h; };
export function undo(everyday, stamps, lists) {
  const inFolder = new Set((lists || []).flatMap(l => l.songs.map(s => s.id)));
  const songs = everyday.filter(s => !(s.id in stamps) || inFolder.has(s.id) || stamps[s.id] !== stamp(s));
  return { songs, removed: everyday.length - songs.length, kept: songs.filter(s => s.id in stamps).length };
}
// A folder sent to the everyday app starts out hidden from members. `brought` in it has the stamps of the songs that came with it, so that any device can take them back out.
export const folderThere = (lists, folder) => (lists || []).find(l => l.id === 'm' + folder.id);
// `songs` are [{ id, title }] as the everyday app has them. One that is there already only gains what it lacks: publishers may have renamed it, shown it to members or added to it.
export function putFolder(lists, folder, songs, stamps, rev) {
  const old = folderThere(lists, folder), had = new Set(old?.songs.map(s => s.id)), more = songs.filter(s => !had.has(s.id) && had.add(s.id));
  const l = { ...(old || { id: 'm' + folder.id, name: folder.name.slice(0, 80), date: '', note: '', hidden: true }), songs: [...(old?.songs || []), ...more], brought: { ...old?.brought, ...stamps }, rev };
  return { lists: old ? lists.map(x => x === old ? l : x) : [...(lists || []), l], added: more.length };
}
// Songs edited since, or used in another folder, stay.
export function takeFolder(everyday, lists, folder) {
  const old = folderThere(lists, folder), left = (lists || []).filter(l => l !== old);
  return { ...undo(everyday, old?.brought || {}, left), lists: left };
}
