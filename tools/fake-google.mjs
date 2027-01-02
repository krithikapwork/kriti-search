// Runs google/Code.gs outside Google, with stand-ins for the few Google services it uses. For tests only.
import fs from 'node:fs';
import vm from 'node:vm';
export function fakeGoogle(password = 'publisher-secret', script = new URL('../google/Code.gs', import.meta.url), props = {}) {
  const files = {}, used = { looks: 0, writes: 0 }, kept = new Map(); let n = 0;
  const known = id => { if (!files[id] || files[id].locked) throw new Error('No access to ' + id); return files[id]; };
  const file = id => ({ getName: () => known(id).name, getMimeType: () => known(id).mime, getSize: () => known(id).bytes.length,
    makeCopy(name, into) { const f = 'copy-of-file-' + ++n; files[f] = { ...known(id), name, folder: into.getId() }; return file(f); }, getId: () => id, isTrashed: () => !!files[id].trashed, setTrashed(v) { files[id].trashed = v; }, setName(x) { files[id].name = x; }, moveTo(d) { files[id].folder = d.getId(); }, setContent(t) { files[id].text = t; }, getBlob: () => ({ getBytes: () => Array.from(new Int8Array(files[id].bytes)), getDataAsString: () => files[id].text }) });
  const folders = {}, folder = id => ({ getId: () => id, getName: () => folders[id], isTrashed: () => false, setName(x) { folders[id] = x; }, createFile(name, text) { const f = 'f' + ++n; files[f] = { name, text, folder: id }; return file(f); }, createFolder: () => folder('d' + ++n),
    getFiles: () => each(Object.keys(files).filter(f => files[f].folder === id && !files[f].trashed).map(file)), getFolders: () => each(Object.keys(inside).filter(d => inside[d] === id).map(folder)) });
  const inside = {}, each = list => { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; }; // `inside`: which folder a folder is in
  const books = {}, triggers = []; const pad = (a, n) => { while (a.length < n) a.push([]); return a; };
  const sheet = name => { const rows = [], s = { rows, name: () => name, setName(n) { name = n; return s; }, getLastRow: () => rows.reduce((m, r, i) => r.some(v => v !== '' && v != null) ? i + 1 : m, 0), setFrozenRows() {},
    getRange: (r, c, h, w) => { const g = { setNumberFormat: () => g, setFontWeight: () => g, getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => rows[r - 1 + i]?.[c - 1 + j] ?? '')),
      clearContent() { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (rows[r - 1 + i]) rows[r - 1 + i][c - 1 + j] = ''; return g; },
      // Google turns text that looks like a date into one
      setValues(v) { if (v.length !== h || v.some(x => x.length !== w)) throw new Error('size'); pad(rows, r - 1 + h); v.forEach((x, i) => x.forEach((y, j) => { rows[r - 1 + i][c - 1 + j] = /^\d{4}-\d\d-\d\d$/.test(y) ? new box.Date(y + 'T00:00:00Z') : y; })); return g; } }; return g; } }; return s; };
  const spread = id => books[id] && { getId: () => id, getUrl: () => 'https://sheet/' + id, getSpreadsheetTimeZone: () => 'UTC', getSheets: () => books[id], getSheetByName: x => books[id].find(s => s.name() === x) || null, insertSheet(x) { const s = sheet(x); books[id].push(s); return s; } };
  const box = { Date: globalThis.Date, Session: { getScriptTimeZone: () => 'UTC' },
    CacheService: { getScriptCache: () => ({ get: k => { const x = kept.get(k); return x && x.until > Date.now() ? x.v : null; }, put(k, v, s) { kept.set(k, { v, until: Date.now() + s * 1000 }); }, remove(k) { kept.delete(k); } }) },
    SpreadsheetApp: { create(name) { const id = 'sheet' + ++n; files[id] = { name, folder: 'root' }; books[id] = [sheet('Sheet1')]; return spread(id); }, openById: spread },
    ScriptApp: { getProjectTriggers: () => triggers.map(f => ({ getHandlerFunction: () => f })), newTrigger: f => ({ timeBased() { return this; }, everyDays() { return this; }, atHour() { return this; }, create() { triggers.push(f); } }) },
    console, Utilities: { formatDate: (d, zone, f) => { if (f === 'H') return String(d.getUTCHours()); if (f !== 'yyyy-MM-dd') throw new Error(f); return d.toISOString().slice(0, 10); }, sleep() {}, getUuid: () => crypto.randomUUID(), base64Encode: b => Buffer.from(b).toString('base64') }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (used.looks++, props[k] ?? null), setProperty(k, v) { used.writes++; props[k] = v; }, deleteProperty(k) { used.writes++; delete props[k]; }, getKeys: () => (used.looks++, Object.keys(props)), getProperties: () => (used.looks++, { ...props }) }) },
    DriveApp: { getFileById: id => (known(id), file(id)), getFileByIdAndResourceKey: (id, key) => { if (files[id]?.key !== key) throw new Error('No access'); return file(id); }, createFolder: x => { const d = 'd' + ++n; folders[d] = x; return folder(d); }, getFolderById: folder, getFolderByIdAndResourceKey(id, key) { if (!id.startsWith('shared-') || key !== 'key-1') throw new Error('No access'); return folder(id); } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) } };
  const code = fs.readFileSync(script, 'utf8').replace("'change-me'", JSON.stringify(password));
  vm.runInNewContext(code, box);
  return { files, folders, inside, props, used, kept, triggers, run: f => box[f](), sheet: x => Object.values(books).at(-1).find(s => s.name() === x).rows.filter(r => r.some(v => v !== '')).map(r => r.map(v => v instanceof Date ? v.toISOString().slice(0, 10) : v)), post: body => box.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).t };
}
