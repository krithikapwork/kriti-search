// Talks to the publisher's group script.
import { GROUP_URL } from './config.js';
export const ready = /^https?:\/\//.test(GROUP_URL);
const SAY = {
  'wrong-code': 'That didn’t work. Check what you typed, or ask for the newest link or QR code.',
  'not-set-up': 'The group script still has its starting password. Change it in the script, then deploy a new version.',
  'not-allowed': 'Only the publisher can do that.',
  'old-script': 'This needs the newer group script. Copy it into your Google project again, then deploy a new version.',
  'short-code': 'Use at least 8 letters or numbers, and not the publisher password.',
};
// The satsang QR code opens the app with a code in the address.
export const inviteLink = (code, base) => `${base}#join=${code}`;
export const inviteCode = hash => /^#join=([\w-]{8,64})$/.exec(hash)?.[1] || '';
// People can paste the whole link where a passcode is asked for, as an iPhone Home Screen icon may need.
export const typedCode = text => /#join=([\w-]{8,64})/.exec(text)?.[1] || text;
// How to tell one link from another.
export const ending = code => code.slice(-4).toUpperCase();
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
