// Talks to the two Google scripts: this app's own, and the everyday app's when songs are copied there.
import { MASTER_URL, EVERYDAY_URL } from './config.js';
export const ready = /^https?:\/\//.test(MASTER_URL);
const SAY = {
  'wrong-code': 'That password didn’t work. Check it and try again.',
  'not-set-up': 'The Google script still has its starting password. Change it in the script, then deploy a new version.',
  'changed': 'The collection was changed a moment ago. Please try again.',
};
const pause = ms => new Promise(ok => setTimeout(ok, ms));
async function post(url, body, tries = 3) {
  for (let n = 1; ; n++) {
    let r;
    try {
      // Sent as plain text, because the script can't answer the browser's check for other types.
      r = await (await fetch(url, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' } })).json();
    } catch { r = { error: 'offline' }; }
    if (r.ok) return r;
    if (n < tries && navigator.onLine && ['offline', 'script-failed'].includes(r.error)) { await pause(1200 * n); continue; }
    throw Object.assign(new Error(r.error), { code: r.error, friendly: r.error === 'offline' ? 'Couldn’t reach Google. Check your connection and try again.' : SAY[r.error] || 'The Google script had a problem. Please try again.' });
  }
}
export const PIECE = 2e6; // letters in each piece
export function cut(text, size = PIECE) {
  const out = [];
  for (let at = 0; at < text.length;) {
    let end = Math.min(text.length, at + size);
    if (end < text.length && /[\ud800-\udbff]/.test(text[end - 1])) end++; // never in the middle of a letter
    out.push(text.slice(at, end)); at = end;
  }
  return out;
}
// The collection, or null when the one on this device (`have`) is the newest.
export async function getCollection(pass, have, onProgress = () => {}) {
  const { version, pieces } = await post(MASTER_URL, { action: 'open', pass });
  if (version === have || !version) return { version, book: null };
  const got = []; let done = 0, next = 0; onProgress(0);
  const worker = async () => { while (next < pieces) { const n = next++; got[n] = (await post(MASTER_URL, { action: 'piece', pass, version, n })).text; onProgress(++done / pieces); } };
  await Promise.all([worker(), worker(), worker()]);
  return { version, book: JSON.parse(got.join('')) };
}
export async function putCollection(pass, book, onProgress = () => {}) {
  const parts = cut(JSON.stringify(book)), upload = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
  for (const [n, text] of parts.entries()) { onProgress(n / parts.length); await post(MASTER_URL, { action: 'put', pass, upload, n, text }); }
  return (await post(MASTER_URL, { action: 'finish', pass, upload, pieces: parts.length }, 1)).version;
}
// Sends the changes to the bookmarks and folders, and gets everyone's.
export const syncShelf = async (pass, changes) => (await post(MASTER_URL, { action: 'shelf', pass, changes }, 1)).shelf;
// The everyday app. Only its publisher password is any use here.
export async function getEveryday(pass, have = {}) {
  const r = await post(EVERYDAY_URL, { action: 'get', pass, ...have });
  if (r.role !== 'publisher') throw Object.assign(new Error('member'), { code: 'wrong-code', friendly: 'That’s the members’ passcode. Copying needs the Kriti Search publisher password.' });
  return r;
}
// Sent once only: a second try after a lost answer could undo something published in between.
export const putEveryday = (pass, data) => post(EVERYDAY_URL, { action: 'book', pass, data }, 1);
// The folders, all together. `base` is the version they were changed from: if someone published meanwhile, the code is 'changed'.
export const putLists = (pass, base, data) => post(EVERYDAY_URL, { action: 'lists', pass, base, data }, 1);
