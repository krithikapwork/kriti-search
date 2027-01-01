/**
 * Kriti Master script. It runs in the publisher's own Google account, keeps the master collection in a
 * "Kriti Master App" folder in their Drive, and gives it only to people with the master password.
 * It is separate from the Kriti Search script, and shares nothing with it.
 *
 * Before deploying, change the password below. Use 10 characters or more, and a different one from Kriti Search.
 */
const MASTER_PASSWORD = 'change-me';

function doGet() { return ContentService.createTextOutput('The Kriti Master script is running. Copy this page\'s address.'); }

function doPost(e) {
  let ask;
  try { ask = JSON.parse(e.postData.contents); } catch (err) { return reply({ ok: false, error: 'bad-request' }); }
  try {
    if (tidy(MASTER_PASSWORD).length < 10) return reply({ ok: false, error: 'not-set-up' });
    if (tidy(ask.pass) !== tidy(MASTER_PASSWORD)) { Utilities.sleep(1500); return reply({ ok: false, error: 'wrong-code' }); }
    const props = PropertiesService.getScriptProperties(), now = JSON.parse(props.getProperty('collection') || '{"version":0,"files":[]}');
    if (ask.action === 'open') return reply({ ok: true, version: now.version, pieces: now.files.length });
    // The collection is too big to send at once, so it goes in pieces, each in a file of its own.
    if (ask.action === 'piece') {
      if (ask.version !== now.version || !now.files[ask.n]) return reply({ ok: false, error: 'changed' });
      return reply({ ok: true, text: DriveApp.getFileById(now.files[ask.n]).getBlob().getDataAsString('UTF-8') });
    }
    if (ask.action === 'put') {
      if (!/^[0-9a-f]{16}$/.test(String(ask.upload)) || !(ask.n >= 0 && ask.n < 100)) return reply({ ok: false, error: 'bad-request' });
      const key = 'new:' + ask.upload + ':' + ask.n, had = props.getProperty(key);
      if (had) DriveApp.getFileById(had).setContent(String(ask.text));
      else props.setProperty(key, appFolder(props).createFile('master-collection-' + (ask.n + 1) + '.json', String(ask.text), 'application/json').getId());
      return reply({ ok: true });
    }
    // Nobody sees a new collection until every piece of it is here.
    if (ask.action === 'finish') {
      const lock = LockService.getScriptLock(); lock.waitLock(20000);
      try {
        const all = props.getProperties(), files = [], was = JSON.parse(all.collection || '{"version":0,"files":[]}');
        for (let n = 0; n < ask.pieces; n++) { const id = all['new:' + ask.upload + ':' + n]; if (!id) return reply({ ok: false, error: 'missing-piece' }); files.push(id); }
        if (!files.length) return reply({ ok: false, error: 'missing-piece' });
        props.setProperty('collection', JSON.stringify({ version: was.version + 1, files: files }));
        // The last collection, and anything left from an upload that was stopped, goes to the Drive bin.
        const old = was.files.slice();
        Object.keys(all).filter(k => k.indexOf('new:') === 0).forEach(k => { if (files.indexOf(all[k]) < 0) old.push(all[k]); props.deleteProperty(k); });
        old.forEach(id => { try { DriveApp.getFileById(id).setTrashed(true); } catch (err) { console.error(err); } });
        return reply({ ok: true, version: was.version + 1 });
      } finally { lock.releaseLock(); }
    }
    if (ask.action === 'shelf') return shelf(ask, props);
    return reply({ ok: false, error: 'bad-request' });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'script-failed' });
  }
}

// Bookmarks and folders, shared by everyone with the master password. Each part has the time it was changed, and the newest wins.
function shelf(ask, props) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const id = props.getProperty('shelfFile'); let file = null;
    if (id) try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) file = f; } catch (err) { console.error(err); }
    const all = file ? JSON.parse(file.getBlob().getDataAsString('UTF-8') || '{}') : {}, changes = ask.changes || {}; let changed = false;
    Object.keys(changes).forEach(k => {
      const v = changes[k];
      if (!/^(f:[\w-]+|s:[\w-]+\/[\w-]+)$/.test(k) || !Array.isArray(v) || typeof v[0] !== 'number' || (v[1] !== null && typeof v[1] !== 'string')) return;
      if (!all[k] || v[0] > all[k][0]) { all[k] = [v[0], v[1] && v[1].slice(0, 300)]; changed = true; }
    });
    if (changed) {
      if (file) file.setContent(JSON.stringify(all));
      else props.setProperty('shelfFile', appFolder(props).createFile('master-folders.json', JSON.stringify(all), 'application/json').getId());
    }
    return reply({ ok: true, shelf: all });
  } finally { lock.releaseLock(); }
}

// Capitals and spaces don't matter, because phones like to add them.
function tidy(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }

function appFolder(props) {
  const id = props.getProperty('folder');
  if (id) try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (err) { console.error(err); }
  const folder = DriveApp.createFolder('Kriti Master App');
  props.setProperty('folder', folder.getId());
  return folder;
}

function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
