// Runs google/Code.gs outside Google, with stand-ins for the few Google services it uses. For tests only.
import fs from 'node:fs';
import vm from 'node:vm';
export function fakeGoogle(password = 'publisher-secret', script = new URL('../google/Code.gs', import.meta.url), props = {}) {
  const files = {}; let n = 0;
  const file = id => ({ getId: () => id, isTrashed: () => false, setContent(t) { files[id].text = t; }, getBlob: () => ({ getDataAsString: () => files[id].text }) });
  const folder = id => ({ getId: () => id, createFile(name, text) { const f = 'f' + ++n; files[f] = { name, text, folder: id }; return file(f); } });
  const box = { console, Utilities: { sleep() {}, getUuid: () => crypto.randomUUID() }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty(k, v) { props[k] = v; }, deleteProperty(k) { delete props[k]; } }) },
    DriveApp: { getFileById: file, createFolder: () => folder('d' + ++n), getFolderById: folder },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) } };
  const code = fs.readFileSync(script, 'utf8').replace("'change-me'", JSON.stringify(password));
  vm.runInNewContext(code, box);
  return { files, props, post: body => box.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).t };
}
