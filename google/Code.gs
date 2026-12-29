/**
 * Kirtan group script. It runs in the publisher's own Google account, keeps the songbook and
 * song lists in a "Kirtan App" folder in their Drive, and gives them only to people with a code.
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
    const pass = tidy(ask.pass), code = plain(ask.pass);
    const role = pass === tidy(PUBLISHER_PASSWORD) ? 'publisher' : code && allCodes(props).some(c => plain(c.code) === code) ? 'user' : '';
    if (!role) { Utilities.sleep(1500); return reply({ ok: false, error: 'wrong-code' }); }
    if (ask.action === 'get') return get(ask, role, props);
    if (role !== 'publisher') return reply({ ok: false, error: 'not-allowed' });

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (ask.action === 'codes') {
        let codes = allCodes(props);
        if (ask.stop) codes = codes.filter(c => c.code !== ask.stop);
        if (ask.add) {
          const code = plain(ask.add.code) || newCode();
          if (code.length < 8 || code === plain(PUBLISHER_PASSWORD)) return reply({ ok: false, error: 'short-code' });
          if (codes.some(c => plain(c.code) === code)) return reply({ ok: false, error: 'same-code' });
          if (codes.length >= 30) return reply({ ok: false, error: 'many-codes' });
          codes.push({ code: code, name: String(ask.add.name || 'Code').slice(0, 60), made: new Date().toISOString().slice(0, 10) });
        }
        props.setProperty('codes', JSON.stringify(codes));
        return reply({ ok: true, codes: codes });
      }
      if (ask.action === 'sees') {
        props.setProperty('sees', ask.sees === 'all' ? 'all' : 'lists');
        return reply({ ok: true });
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

function get(ask, role, props) {
  const v = { book: Number(props.getProperty('bookVersion') || 0), lists: Number(props.getProperty('listsVersion') || 0) };
  // Members get only the songs in the published lists, unless the publisher has opened up the whole book.
  const all = props.getProperty('sees') === 'all', some = role !== 'publisher' && !all;
  if (some && v.book) v.book = v.book + '/' + v.lists;
  const raw = {};
  for (const k of ['book', 'lists']) if (v[k] && v[k] !== ask[k]) raw[k] = some && k === 'book' ? listedSongs(props) : read(k, props);
  return reply({ ok: true, role: role, sees: all ? 'all' : 'lists', codes: role === 'publisher' ? allCodes(props) : undefined, bookVersion: v.book, listsVersion: v.lists }, raw);
}

function listedSongs(props) {
  const ids = {}, book = JSON.parse(read('book', props));
  JSON.parse(read('lists', props) || '[]').forEach(l => l.songs.forEach(s => { ids[s.id] = true; }));
  book.songs = book.songs.filter(s => ids[s.id]);
  return JSON.stringify(book);
}

// Capitals and spaces don't matter, because phones like to add them.
function tidy(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
function plain(s) { return tidy(s).replace(/-/g, ''); }

// Each code lets members in, as a link, a QR code or a typed passcode, until the publisher stops it.
function allCodes(props) {
  const saved = props.getProperty('codes');
  if (saved) return JSON.parse(saved);
  // Codes from before there was a list keep working until they are stopped.
  const out = [], group = props.getProperty('passcode'), qr = props.getProperty('qr');
  if (qr) out.push({ code: qr, name: 'Earlier QR code and link', made: '' });
  if (group) out.push({ code: group, name: 'Earlier passcode', made: '' });
  return out;
}
// Eight letters and figures, leaving out the ones that look alike.
function newCode() {
  const from = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 8; i++) out += from[parseInt(Utilities.getUuid().slice(0, 8), 16) % from.length];
  return out;
}

const NAMES = { book: 'songbook.json', lists: 'song-lists.json' };
function read(kind, props) {
  const id = props.getProperty(kind + 'File');
  return id ? DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8') : '';
}
function write(kind, text, props) {
  const id = props.getProperty(kind + 'File');
  if (id) { const f = DriveApp.getFileById(id); if (!f.isTrashed()) { f.setContent(text); return; } }
  let folder = props.getProperty('folder');
  folder = folder ? DriveApp.getFolderById(folder) : DriveApp.createFolder('Kirtan App');
  props.setProperty('folder', folder.getId());
  props.setProperty(kind + 'File', folder.createFile(NAMES[kind], text, 'application/json').getId());
}
// `raw` holds text that is already JSON.
function reply(o, raw) {
  let s = JSON.stringify(o);
  for (const k in raw || {}) if (raw[k]) s = s.slice(0, -1) + ',"' + k + '":' + raw[k] + '}';
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}
