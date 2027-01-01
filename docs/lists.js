// Song lists. A list is { id, name, date, note, hidden, songs: [{ id, title }], rev, dirty }.
// `rev` is the last published version of it; `dirty` means this device has changes that aren't published, and `was` is how it looked before them.
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const day = (date, opts = { weekday: 'long', day: 'numeric', month: 'long' }) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, opts); };

export function sorted(lists, now = today()) {
  const coming = lists.filter(l => !l.date || l.date >= now).sort((a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : 1);
  const past = lists.filter(l => l.date && l.date < now).sort((a, b) => a.date > b.date ? -1 : 1);
  return { coming, past };
}

// `hidden` means only publishers see it; the script never sends it to members.
const strip = ({ dirty, was, ...l }) => l;
const FIELDS = ['name', 'date', 'note', 'hidden'];
export const before = l => structuredClone({ name: l.name || '', date: l.date || '', note: l.note || '', hidden: l.hidden || '', songs: l.songs });
// This device's changes put onto a newer published copy: what wasn't changed here comes from there. Null if both changed the same words.
export function merge(l, other) {
  const was = l.was, out = { ...other, dirty: true, was: before(other) }, ids = x => x.map(s => s.id).join();
  for (const k of FIELDS) if (was && (l[k] || '') !== (was[k] || '')) { if ((other[k] || '') !== (was[k] || '') && (other[k] || '') !== (l[k] || '')) return null; out[k] = l[k]; }
  const old = was ? was.songs : other.songs, mine = new Set(l.songs.map(s => s.id)), had = new Set(old.map(s => s.id)), theirs = new Set(other.songs.map(s => s.id));
  if (was && ids(old) === ids(other.songs)) out.songs = l.songs; // only this device changed the songs or their order
  else out.songs = [...other.songs.filter(s => !was || mine.has(s.id) || !had.has(s.id)), ...l.songs.filter(s => !had.has(s.id) && !theirs.has(s.id))];
  const same = FIELDS.every(k => (out[k] || '') === (other[k] || '')) && ids(out.songs) === ids(other.songs);
  return same ? strip(other) : out;
}
// Take what was published, keeping this device's unpublished changes.
export function receive(mine, removed, published) {
  const now = new Map(published.map(l => [l.id, l]));
  const keep = new Map(mine.filter(l => l.dirty).map(l => { const o = now.get(l.id); return [l.id, o && l.rev && o.rev !== l.rev && merge(l, o) || l]; })), gone = new Set(removed.map(r => r.id));
  return [...published.filter(l => !keep.has(l.id) && !gone.has(l.id)), ...keep.values()];
}
// Combine this device's changes with what is published now. If someone else changed the same list, keep both.
export function combine(mine, removed, published) {
  const out = new Map(published.map(l => [l.id, l]));
  let copies = 0;
  for (const r of removed) if (out.get(r.id)?.rev === r.rev) out.delete(r.id);
  for (const l of mine.filter(l => l.dirty)) {
    const other = out.get(l.id), both = l.was && other && other.rev !== l.rev && merge(l, other);
    if (both) { if (both.dirty) out.set(l.id, { ...strip(both), rev: newId() }); continue; }
    if (other && other.rev !== l.rev) { const id = newId(); out.set(id, { ...other, id, name: other.name + ' (other copy)' }); copies++; }
    out.set(l.id, { ...strip(l), rev: newId() });
  }
  return { lists: [...out.values()], copies };
}
// After publishing: take what was published, but keep anything changed here while it was being sent.
export function published(mine, removed, sentLists, sentRemoved, out) {
  const sent = new Map(sentLists.map(l => [l.id, JSON.stringify(l)])), now = new Map(out.map(l => [l.id, l])), had = new Set(sentRemoved.map(r => r.id));
  const left = removed.filter(r => !had.has(r.id)).map(r => ({ ...r, rev: now.get(r.id)?.rev || r.rev })), gone = new Set(left.map(r => r.id));
  const changed = mine.filter(l => l.dirty && sent.get(l.id) !== JSON.stringify(l)).map(l => { const o = now.get(l.id); return o ? { ...l, rev: o.rev, was: before(o) } : l; });
  const keep = new Set(changed.map(l => l.id));
  return { lists: [...out.filter(l => !keep.has(l.id) && !gone.has(l.id)), ...changed], removed: left };
}
export const asText = (list, link) => [`*${list.name}*`, list.date && day(list.date), list.note, '', ...list.songs.map((s, i) => `${i + 1}. ${s.title}${s.page ? ` (p. ${s.page})` : ''}`), '', link].filter((x, i, a) => x !== undefined && x !== false && (x || a[i - 1])).join('\n').trim();
