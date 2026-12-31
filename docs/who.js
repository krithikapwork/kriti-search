// Counting the devices that use the app. A device is known only by a random number made on it.
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
export const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30).trim();
const dayStart = t => new Date(t).setHours(0, 0, 0, 0);
export const daysAgo = (t, now = Date.now()) => Math.max(0, Math.round((dayStart(now) - dayStart(t)) / 864e5));
const devices = n => `${n.toLocaleString()} device${n === 1 ? '' : 's'}`;
export function when(t, now = Date.now()) {
  const d = daysAgo(t, now);
  return d === 0 ? 'today' : d === 1 ? 'yesterday' : d < 7 ? `${d} days ago` : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(new Date(t).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
}
// What the publisher reads: a line of totals, the people who gave a name, and how many didn't.
export function summary(all, now = Date.now()) {
  if (!all.length) return { total: 'Nobody has been counted yet. Each device is counted the next time it opens the app online.', people: [], rest: '' };
  const within = n => all.filter(x => daysAgo(x.last, now) < n).length, named = all.filter(x => x.name).sort((a, b) => b.last - a.last || a.name.localeCompare(b.name));
  const rest = all.length - named.length, bosses = all.filter(x => x.publisher).length;
  return {
    total: `${devices(all.length)} so far${bosses ? `, ${bosses.toLocaleString()} of them ${bosses === 1 ? 'a publisher’s' : 'publishers’'}` : ''}. ${within(7).toLocaleString()} in the last 7 days, ${within(1).toLocaleString()} today.`,
    people: named.map(x => ({ name: x.name, publisher: !!x.publisher, when: when(x.last, now) })),
    rest: rest ? `${devices(rest)} without a name` : '',
  };
}
