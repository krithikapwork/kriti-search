/**
 * Kirtan group script. It runs in the publisher's own Google account, keeps the songbook and
 * song lists in a "Kirtan App" folder in their Drive, and gives them only to people with the passcode.
 *
 * Before deploying, change the password below. Use 10 characters or more, and never share it.
 */
const PUBLISHER_PASSWORD = 'change-me';

function doGet() { return ContentService.createTextOutput('The kirtan group script is running. Copy this page\'s address.'); }

function doPost(e) {
  let ask;
  try { ask = JSON.parse(e.postData.contents); } catch (err) { return reply({ ok: false, error: 'bad-request' }); }
  try {
    const props = PropertiesService.getScriptProperties();
    if (tidy(PUBLISHER_PASSWORD).length < 10) return reply({ ok: false, error: 'not-set-up' });
    const pass = tidy(ask.pass), group = props.getProperty('passcode'), qr = props.getProperty('qr');
    const guest = !!qr && pass === qr; // came in with the satsang QR code
    const role = pass === tidy(PUBLISHER_PASSWORD) ? 'publisher' : guest || (group && pass === group) ? 'user' : '';
    if (!role) { Utilities.sleep(1500); return reply({ ok: false, error: 'wrong-code' }); }
    if (ask.action === 'get') { count(ask, role, props); return get(ask, role, props, guest); }
    if (ask.action === 'audio') return audio(ask, props);
    if (role !== 'publisher') return reply({ ok: false, error: 'not-allowed' });
    if (ask.action === 'who') return reply({ ok: true, who: who(props) });

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (ask.action === 'passcode') {
        const code = tidy(ask.passcode);
        if (code.length < 8 || code === tidy(PUBLISHER_PASSWORD)) return reply({ ok: false, error: 'short-code' });
        props.setProperty('passcode', code);
        props.deleteProperty('qr'); // a new passcode shuts out everyone, so the QR code stops too
        return reply({ ok: true });
      }
      if (ask.action === 'audio-add') return addAudio(ask, props);
      if (ask.action === 'sees') {
        props.setProperty('sees', ask.sees === 'all' ? 'all' : 'lists');
        return reply({ ok: true });
      }
      if (ask.action === 'qr') {
        // One QR code works at a time. A fresh one stops the last one.
        const code = !ask.fresh && qr || Utilities.getUuid().replace(/-/g, '').slice(0, 20);
        props.setProperty('qr', code);
        return reply({ ok: true, code: code });
      }
      if (ask.action === 'book' || ask.action === 'lists') {
        const now = Number(props.getProperty(ask.action + 'Version') || 0);
        // Someone else published first: send theirs back so the app can combine the two.
        if (ask.action === 'lists' && ask.base !== now) return reply({ ok: false, error: 'changed', listsVersion: now }, { lists: read('lists', props) });
        write(ask.action, JSON.stringify(ask.data), props);
        props.setProperty(ask.action + 'Version', String(now + 1));
        return reply({ ok: true, version: now + 1 });
      }
    } finally { lock.releaseLock(); }
    return reply({ ok: false, error: 'bad-request' });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'script-failed' });
  }
}

function get(ask, role, props, guest) {
  const v = { book: Number(props.getProperty('bookVersion') || 0), lists: Number(props.getProperty('listsVersion') || 0) };
  // Members get only the songs in the published lists, unless the publisher has opened up the whole book.
  const all = props.getProperty('sees') === 'all', some = role !== 'publisher' && !all;
  if (some && v.book) v.book = v.book + '/' + v.lists;
  const raw = {};
  for (const k of ['book', 'lists']) if (v[k] && v[k] !== ask[k]) raw[k] = some && k === 'book' ? listedSongs(props) : read(k, props);
  return reply({ ok: true, role: role, guest: guest, sees: all ? 'all' : 'lists', counts: 'all', hasPasscode: !!props.getProperty('passcode'),
    // Every device signed in as the publisher shows the same passcode. Members are never sent it.
    passcode: role === 'publisher' ? props.getProperty('passcode') || '' : undefined,
    bookVersion: v.book, listsVersion: v.lists }, raw);
}

// Who uses the app: for each device a random number, whether it is a publisher's, the first name they chose to give, and the first and last time it was used.
const DEVICES = 2000;
function count(ask, role, props) {
  try {
    if (!/^[0-9a-f]{24}$/.test(String(ask.who || ''))) return;
    const key = 'who:' + ask.who, now = Date.now(), had = JSON.parse(props.getProperty(key) || 'null');
    const boss = role === 'publisher' ? 1 : 0, name = String(ask.name || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 30);
    if (had && had.n === name && (had.p || 0) === boss && now - had.l < 3600000) return; // written at most once an hour
    if (!had && props.getKeys().filter(k => k.indexOf('who:') === 0).length >= DEVICES) return;
    props.setProperty(key, JSON.stringify({ n: name, p: boss, f: had ? had.f : now, l: now }));
  } catch (err) { console.error(err); } // counting never gets in the way of the songs
}
function who(props) {
  const all = props.getProperties();
  return Object.keys(all).filter(k => k.indexOf('who:') === 0).map(k => { const d = JSON.parse(all[k]); return { name: d.n, publisher: !!d.p, first: d.f, last: d.l }; });
}

function listedSongs(props) {
  const ids = {}, book = JSON.parse(read('book', props));
  JSON.parse(read('lists', props) || '[]').forEach(l => l.songs.forEach(s => { ids[s.id] = true; }));
  book.songs = book.songs.filter(s => ids[s.id]);
  return JSON.stringify(book);
}

// Capitals and spaces don't matter, because phones like to add them.
function tidy(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }

const NAMES = { book: 'songbook.json', lists: 'song-lists.json' };
function read(kind, props) {
  const id = props.getProperty(kind + 'File');
  return id ? DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8') : '';
}
function write(kind, text, props) {
  const id = props.getProperty(kind + 'File');
  if (id) { const f = DriveApp.getFileById(id); if (!f.isTrashed()) { f.setContent(text); return; } }
  props.setProperty(kind + 'File', appFolder(props).createFile(NAMES[kind], text, 'application/json').getId());
}
function appFolder(props) {
  let folder = props.getProperty('folder');
  folder = folder ? DriveApp.getFolderById(folder) : DriveApp.createFolder('Kirtan App');
  props.setProperty('folder', folder.getId());
  return folder;
}

// Recordings. Each one is copied into an "Audio" folder inside "Kirtan App", and only those copies are ever sent out.
const MOST = 25e6, PART = 8e6; // bytes: the biggest recording, and how much is sent at a time
function audioType(file) {
  const all = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav' };
  const kind = String(file.getMimeType()).toLowerCase(), end = (/\.(\w+)$/.exec(file.getName().toLowerCase()) || [])[1];
  if (/^video\//.test(kind)) return '';
  if (/^audio\/(mpeg|mp3)$/.test(kind)) return all.mp3;
  if (/^audio\/(mp4|x-m4a|m4a)$/.test(kind)) return all.m4a;
  if (/^audio\/(x-)?wav$/.test(kind)) return all.wav;
  return all[end] || '';
}
function addAudio(ask, props) {
  const id = String(ask.id || '');
  if (!/^[\w-]{10,}$/.test(id)) return reply({ ok: false, error: 'no-file' });
  const had = props.getProperty('audio:' + id) ? id : props.getProperty('copy:' + id); // copied before
  if (had) { try { if (!DriveApp.getFileById(had).isTrashed()) return reply({ ok: true, id: had }); } catch (err) { /* copy it again */ } }
  let file;
  try {
    file = ask.key ? DriveApp.getFileByIdAndResourceKey(id, String(ask.key)) : DriveApp.getFileById(id);
    if (!audioType(file)) return reply({ ok: false, error: 'not-audio' });
    if (file.getSize() > MOST) return reply({ ok: false, error: 'big-audio' });
  } catch (err) { return reply({ ok: false, error: 'no-file' }); }
  let folder = props.getProperty('audioFolder');
  folder = folder ? DriveApp.getFolderById(folder) : appFolder(props).createFolder('Audio');
  props.setProperty('audioFolder', folder.getId());
  let copy;
  try { copy = file.makeCopy(file.getName(), folder).getId(); } catch (err) { console.error(err); return reply({ ok: false, error: 'no-file' }); }
  props.setProperty('audio:' + copy, '1'); props.setProperty('copy:' + id, copy);
  return reply({ ok: true, id: copy });
}
function audio(ask, props) {
  const id = String(ask.id || '');
  if (!props.getProperty('audio:' + id)) return reply({ ok: false, error: 'no-audio' });
  let file; try { file = DriveApp.getFileById(id); if (file.isTrashed()) file = null; } catch (err) { file = null; }
  if (!file) return reply({ ok: false, error: 'no-audio' });
  const bytes = file.getBlob().getBytes(), parts = Math.max(1, Math.ceil(bytes.length / PART)), part = Math.min(parts - 1, Math.max(0, Number(ask.part) || 0));
  return reply({ ok: true, type: audioType(file), parts: parts, data: Utilities.base64Encode(parts === 1 ? bytes : bytes.slice(part * PART, (part + 1) * PART)) });
}

// `raw` holds text that is already JSON.
function reply(o, raw) {
  let s = JSON.stringify(o);
  for (const k in raw || {}) if (raw[k]) s = s.slice(0, -1) + ',"' + k + '":' + raw[k] + '}';
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}
