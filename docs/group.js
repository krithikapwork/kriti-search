// Talks to the publisher's group script.
import { GROUP_URL } from './config.js';
export const ready = /^https?:\/\//.test(GROUP_URL);
const SAY = {
  'wrong-code': 'That didn’t work. Check what you typed, or ask your group for the newest passcode.',
  'not-set-up': 'The group script still has its starting password. Change it in the script, then deploy a new version.',
  'not-allowed': 'Only the publisher can do that.',
  'old-script': 'This needs the newer group script. Copy it into your Google project again, then deploy a new version.',
  'short-code': 'Use at least 8 letters or numbers, and not the publisher password.',
};
// The link and QR code just open the app and never change. The passcode lets people in, and changes whenever the publisher likes.
export const appLink = (at = location) => at.origin + at.pathname.replace(/index\.html$/, '');
// Eight letters and figures without look-alikes. The space makes it easier to read out; the script ignores it.
export function newPasscode() {
  const from = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', out = [];
  while (out.length < 8) for (const n of crypto.getRandomValues(new Uint8Array(16))) if (n < 248 && out.length < 8) out.push(from[n % from.length]);
  return out.slice(0, 4).join('') + ' ' + out.slice(4).join('');
}
export const message = (link, passcode) => `Kirtan songs: ${link}` + (passcode ? `\nPasscode: ${passcode}` : '');
// Links shared before this carried a code of their own. They work until the next new passcode.
export const inviteCode = hash => /^#join=([\w-]{8,64})$/.exec(hash)?.[1] || '';
// The whole message can be pasted where the passcode is asked for.
export const typedCode = text => /#join=([\w-]{8,64})/.exec(text)?.[1] || /passcode:\s*([a-z0-9]{4} ?[a-z0-9]{4})\b/i.exec(text)?.[1] || text;
export async function ask(action, pass, more = {}) {
  let r;
  try {
    // Sent as plain text, because the script can't answer the browser's check for other types.
    const res = await fetch(GROUP_URL, { method: 'POST', body: JSON.stringify({ action, pass, ...more }), headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
    r = await res.json();
  } catch { throw Object.assign(new Error('offline'), { code: 'offline', friendly: 'Couldn’t reach the group. Check your connection and try again.' }); }
  if (r.error === 'bad-request' && (action === 'qr' || action === 'sees')) r.error = 'old-script';
  if (!r.ok) throw Object.assign(new Error(r.error), { code: r.error, reply: r, friendly: SAY[r.error] || 'The group script had a problem. Please try again.' });
  return r;
}
