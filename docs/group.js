// Talks to the publisher's group script.
import { GROUP_URL } from './config.js';
export const ready = /^https?:\/\//.test(GROUP_URL);
const SAY = {
  'wrong-code': 'That didn’t work. Check what you typed, or ask your group for a new link.',
  'not-set-up': 'The group script still has its starting password. Change it in the script, then deploy a new version.',
  'not-allowed': 'Only the publisher can do that.',
  'old-script': 'This needs the newer group script. Copy it into your Google project again, then deploy a new version.',
  'short-code': 'Use at least 8 letters or numbers, and not the publisher password.',
  'same-code': 'You already have that passcode. Choose a different one.',
  'many-codes': 'You have 30 codes. Stop some you no longer need first.',
};
// One code works three ways: in a link, in a QR code, and typed as a passcode.
export const inviteLink = (code, base) => `${base}#join=${encodeURIComponent(code)}`;
const read = c => { try { return decodeURIComponent(c); } catch { return ''; } };
export const inviteCode = hash => read(/^#join=([^&\s]{8,200})$/.exec(hash)?.[1] || '');
// The whole link, or the message around it, can be pasted where a passcode is asked for.
export const typedCode = text => read(/#join=([^&\s]{8,200})/.exec(text)?.[1] || '') || text;
// Easier to read out and type: ABCD-EFGH
export const nice = code => /^[a-z0-9]{8}$/i.test(code) ? `${code.slice(0, 4)}-${code.slice(4)}`.toUpperCase() : code;
export async function ask(action, pass, more = {}) {
  let r;
  try {
    // Sent as plain text, because the script can't answer the browser's check for other types.
    const res = await fetch(GROUP_URL, { method: 'POST', body: JSON.stringify({ action, pass, ...more }), headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
    r = await res.json();
  } catch { throw Object.assign(new Error('offline'), { code: 'offline', friendly: 'Couldn’t reach the group. Check your connection and try again.' }); }
  if (r.error === 'bad-request' && ['codes', 'qr', 'sees'].includes(action)) r.error = 'old-script';
  if (!r.ok) throw Object.assign(new Error(r.error), { code: r.error, reply: r, friendly: SAY[r.error] || 'The group script had a problem. Please try again.' });
  return r;
}
