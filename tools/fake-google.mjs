// Runs google/Code.gs outside Google, with stand-ins for the few Google services it uses. For tests only.
import fs from 'node:fs';
import vm from 'node:vm';
export function fakeGoogle(password = 'publisher-secret', script = new URL('../google/Code.gs', import.meta.url), props = {}) {
  const files = {}; let n = 0;
  const known = id => { if (!files[id] || files[id].locked) throw new Error('No access to ' + id); return files[id]; };
  const file = id => ({ getName: () => known(id).name, getMimeType: () => known(id).mime, getSize: () => known(id).bytes.length,
    makeCopy(name, into) { const f = 'copy-of-file-' + ++n; files[f] = { ...known(id), name, folder: into.getId() }; return file(f); }, getId: () => id, isTrashed: () => !!files[id].trashed, setContent(t) { files[id].text = t; }, getBlob: () => ({ getBytes: () => Array.from(new Int8Array(files[id].bytes)), getDataAsString: () => files[id].text }) });
  const folder = id => ({ getId: () => id, createFile(name, text) { const f = 'f' + ++n; files[f] = { name, text, folder: id }; return file(f); }, createFolder: () => folder('d' + ++n) });
  const box = { console, Utilities: { sleep() {}, getUuid: () => crypto.randomUUID(), base64Encode: b => Buffer.from(b).toString('base64') }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty(k, v) { props[k] = v; }, deleteProperty(k) { delete props[k]; }, getKeys: () => Object.keys(props), getProperties: () => ({ ...props }) }) },
    DriveApp: { getFileById: id => (known(id), file(id)), getFileByIdAndResourceKey: (id, key) => { if (files[id]?.key !== key) throw new Error('No access'); return file(id); }, createFolder: () => folder('d' + ++n), getFolderById: folder },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) } };
  const code = fs.readFileSync(script, 'utf8').replace("'change-me'", JSON.stringify(password));
  vm.runInNewContext(code, box);
  return { files, props, post: body => box.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).t };
}
