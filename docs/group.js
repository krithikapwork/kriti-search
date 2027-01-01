// Talks to the publisher's group script.
import { GROUP_URL } from './config.js';
export const ready = /^https?:\/\//.test(GROUP_URL);
const SAY = {
  'wrong-code': 'That didn’t work. Check what you typed, or ask your group for the newest passcode.',
  'not-set-up': 'The group script still has its starting password. Change it in the script, then deploy a new version.',
  'not-allowed': 'Only the publisher can do that.',
  'old-script': 'This needs the newer group script. Copy it into your Google project again, then deploy a new version.',
  'no-file': 'Google couldn’t open that recording. In Drive, tap Share, set it to “Anyone with the link”, then save here again.',
  'not-audio': 'That file isn’t a recording the app can play. Use an m4a or mp3 file.',
  'big-audio': 'That recording is too big. Use one under 25 MB, about 25 minutes as m4a or mp3.',
  'no-audio': 'This recording is no longer in the group’s Drive folder. Please tell your publisher.',
  'no-canto': 'That canto isn’t in the group’s Drive. Please tell your publisher.',
  'short-code': 'Use at least 8 letters or numbers, and not the publisher password.',
};
// The app's own address never changes. The passcode lets people in, and changes whenever the publisher likes.
// The link and QR code that are shared carry the passcode, so nothing is typed after tapping or scanning. They change with the passcode.
export const appLink = (at = location) => at.origin + at.pathname.replace(/index\.html$/, '').replace(/publisher\/$/, ''); // always the members' link
// Four digits, so it is quick to say and type. Never the one in use now, nor one people would guess first.
export function newPasscode(now) {
  for (;;) {
    const n = crypto.getRandomValues(new Uint16Array(1))[0], p = String(n % 10000).padStart(4, '0');
    if (n < 60000 && p !== now && p !== '1234' && !/^(.)\1+$/.test(p)) return p;
  }
}
// The script wants at least 8 characters, so four digits travel with a fixed word in front.
export const shown = p => /^kirtan\d{4}$/.test(p) ? p.slice(6) : p.length < 20 ? p : ''; // the longest ones were made by an older version, for nobody to type
const full = p => /^\s*\d{4}\s*$/.test(p) ? 'kirtan' + p.trim() : p;
export const scanLink = (link, passcode) => passcode ? `${link}#join=${encodeURIComponent((shown(passcode) || passcode).toLowerCase().replace(/\s+/g, ''))}` : link;
export const inviteCode = hash => { try { return decodeURIComponent(/^#join=(\d{4}|[\w\-.~!*'()%]{8,200})$/.exec(hash)?.[1] || ''); } catch { return ''; } };
// The link, or a whole message with it, can be pasted where the passcode is asked for.
export const typedCode = text => /#join=([\w-]{8,64}|\d{4}\b)/.exec(text)?.[1] || /passcode:\s*(\d{4}|[a-z0-9]{4} ?[a-z0-9]{4})\b/i.exec(text)?.[1] || text;
// Google runs only about 30 requests of a script at once and turns the rest away. When a whole group signs in together,
// those turned away wait a moment and ask again. The waits differ from phone to phone, so they don't all come back at once.
export async function getPatiently(pass, more, wait = ms => new Promise(ok => setTimeout(ok, ms))) {
  for (let n = 0; ; n++) {
    try { return await ask('get', pass, more); }
    catch (e) { if (n > 4 || !['offline', 'script-failed'].includes(e.code) || globalThis.navigator?.onLine === false) throw e; }
    await wait((1500 + 1500 * n) * (0.5 + Math.random()));
  }
}
export async function ask(action, pass, more = {}) {
  pass = full(pass); if (more.passcode) more = { ...more, passcode: full(more.passcode) };
  let r;
  try {
    // Sent as plain text, because the script can't answer the browser's check for other types.
    const res = await fetch(GROUP_URL, { method: 'POST', body: JSON.stringify({ action, pass, ...more }), headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
    r = await res.json();
  } catch { throw Object.assign(new Error('offline'), { code: 'offline', friendly: 'Couldn’t reach the group. Check your connection and try again.' }); }
  if (r.error === 'bad-request' && (/^bh/.test(action) || ['qr', 'sees', 'audio', 'audio-add', 'who'].includes(action))) r.error = 'old-script';
  if (!r.ok) throw Object.assign(new Error(r.error), { code: r.error, reply: r, friendly: SAY[r.error] || 'The group script had a problem. Please try again.' });
  return r;
}
