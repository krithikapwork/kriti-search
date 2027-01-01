// Works out what copying songs into the everyday app would do, and what undoing it would.
import { closest, SAME, CLOSE } from '../similar.js';
const idThere = s => 'm' + s.id; // says which master song it came from, and stays when the song is edited there
// As the everyday app keeps its own custom songs: they can be edited and deleted there, and stay when a new book is published.
export const toCustom = s => ({ id: idThere(s), mine: true, title: s.title, lyrics: s.lyrics, photos: [], ragam: s.ragam, deity: s.deity, composer: s.composer, language: s.language, tags: [], index: '', video: '', page: 0 });
// Sorts the songs into: fresh, had (already there, whatever its number), and alike (another version, perhaps). `there` is the everyday song it matched.
export async function plan(songs, everyday, onProgress) {
  const ids = new Map(everyday.map(s => [s.id, s])), out = { fresh: [], had: [], alike: [] }, rest = [];
  for (const song of songs) { const there = ids.get(song.id) || ids.get(idThere(song)); there ? out.had.push({ song, there }) : rest.push(song); }
  const near = await closest(rest.map(s => ({ title: s.title, words: s.lyrics })), everyday, onProgress);
  rest.forEach((song, i) => { const m = near[i]; (m?.part >= SAME ? out.had : m?.part >= CLOSE ? out.alike : out.fresh).push({ song, there: m?.song }); });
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
