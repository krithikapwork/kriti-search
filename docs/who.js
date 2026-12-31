// Counting who uses the app. A device is known only by a random number made on it.
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
export const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30).trim();
// At least two letters, in any script, so initials are enough.
export const goodName = s => (cleanName(s).match(/\p{L}/gu) || []).length >= 2;
export const NEEDED = 'Please type at least two letters, such as your initials.';
const dayStart = t => new Date(t).setHours(0, 0, 0, 0);
export const daysAgo = (t, now = Date.now()) => Math.max(0, Math.round((dayStart(now) - dayStart(t)) / 864e5));
export function when(t, now = Date.now()) {
  const d = daysAgo(t, now);
  return d === 0 ? 'today' : d === 1 ? 'yesterday' : d < 7 ? `${d} days ago` : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(new Date(t).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
}
// The same name however it is typed: capitals, spaces, dots and dashes don't matter.
const same = s => s.toLowerCase().replace(/[\s.\-]+/g, '');
// What the publisher reads: a line of totals, each person once with all their devices, and the devices without a name yet.
export function summary(all, now = Date.now()) {
  if (!all.length) return { total: 'Nobody has been counted yet. People are counted the next time they open the app online.', people: [], rest: '' };
  const byName = new Map();
  for (const x of [...all].filter(x => x.name).sort((a, b) => b.last - a.last || a.name.localeCompare(b.name))) {
    const p = byName.get(same(x.name));
    if (p) { p.devices++; p.publisher ||= !!x.publisher; } else byName.set(same(x.name), { name: x.name, last: x.last, publisher: !!x.publisher, devices: 1 });
  }
  const people = [...byName.values()], within = n => people.filter(x => daysAgo(x.last, now) < n).length.toLocaleString();
  const rest = all.filter(x => !x.name).length, bosses = people.filter(x => x.publisher).length;
  return {
    total: people.length ? `${people.length.toLocaleString()} ${people.length === 1 ? 'person' : 'people'} so far${bosses ? `, ${bosses.toLocaleString()} of them ${bosses === 1 ? 'a publisher' : 'publishers'}` : ''}. ${within(7)} in the last 7 days, ${within(1)} today.` : 'Nobody has given a name yet.',
    people: people.map(({ last, ...p }) => ({ ...p, when: when(last, now) })),
    rest: rest ? `${rest.toLocaleString()} device${rest === 1 ? ' that hasn’t' : 's that haven’t'} given a name yet` : '',
  };
}
