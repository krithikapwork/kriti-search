// Google sign-in and download. Used only when someone asks for the latest book.
// The access token stays in memory and goes only to Google.
import { GOOGLE_CLIENT_ID, BOOK_NAME } from './config.js';
export const ready = !!GOOGLE_CLIENT_ID;
const fail = friendly => Object.assign(new Error(friendly), { friendly });

// Loaded ahead of the tap, because browsers block a sign-in window that opens late.
if (ready) document.head.append(Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true }));

let token = null;
function signIn() {
  if (token && token.until > Date.now()) return token.value;
  if (!window.google?.accounts?.oauth2) throw fail('Google sign-in hasn’t loaded. Check your connection and try again.');
  return new Promise((ok, no) => google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID, scope: 'https://www.googleapis.com/auth/drive.readonly',
    callback: r => {
      if (!r.access_token || !google.accounts.oauth2.hasGrantedAllScopes(r, 'https://www.googleapis.com/auth/drive.readonly')) return no(fail('The app needs permission to read Drive to get the book.'));
      token = { value: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000 }; ok(token.value);
    },
    error_callback: () => no(fail('Sign-in was closed before it finished.')),
  }).requestAccessToken());
}
async function call(path, key) {
  const r = await fetch('https://www.googleapis.com/drive/v3/files' + path, { headers: { Authorization: 'Bearer ' + key } });
  if (r.status === 401) token = null;
  if (!r.ok) throw fail(r.status === 403 || r.status === 404 ? 'Google Drive refused the request. Check that this account can open the songbook.' : 'Google Drive didn’t answer. Please try again.');
  return r;
}
const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec';
export function dated(name) {
  const m = name.match(/(\d{1,2})-?([A-Za-z]{3})[a-z]*-?(\d{4})/), at = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
  return m && at >= 0 && at % 3 === 0 ? +m[3] * 10000 + (at / 3 + 1) * 100 + +m[1] : 0;
}
export async function newest(haveName, onProgress, say) {
  say('Waiting for Google sign-in…');
  const key = await signIn();
  say('Looking for the newest book…');
  const files = [];
  let page = '';
  do {
    const q = new URLSearchParams({ q: `name contains '${BOOK_NAME}' and mimeType = 'application/pdf' and trashed = false`, fields: 'nextPageToken,files(id,name,size,modifiedTime)', pageSize: '100', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' });
    if (page) q.set('pageToken', page);
    const r = await (await call('?' + q, key)).json();
    files.push(...r.files); page = r.nextPageToken;
  } while (page);
  const best = files.sort((a, b) => dated(b.name) - dated(a.name) || (a.modifiedTime < b.modifiedTime ? 1 : -1))[0];
  if (!best) throw fail('No English songbook found in this Google account’s Drive. Open it once in Drive, then try again.');
  if (haveName && dated(best.name) && dated(best.name) <= dated(haveName)) return null;
  const r = await call(`/${encodeURIComponent(best.id)}?alt=media&supportsAllDrives=true`, key);
  const reader = r.body.getReader(), parts = [];
  for (let n = 0; ;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onProgress(Math.min(1, n / best.size)); }
  return { data: await new Blob(parts).arrayBuffer(), name: best.name };
}
