/**
 * Kriti Search script. It runs in the publisher's own Google account, keeps the songbook and
 * song lists in a "Kriti Search App" folder in their Drive, and gives them only to people with the passcode.
 *
 * Before deploying, change the password below. Use 10 characters or more, and never share it.
 */
const PUBLISHER_PASSWORD = 'change-me';

function doGet() { return ContentService.createTextOutput('The Kriti Search script is running. Copy this page\'s address.'); }

function doPost(e) {
  let ask;
  try { ask = JSON.parse(e.postData.contents); } catch (err) { return reply({ ok: false, error: 'bad-request' }); }
  try {
    const props = PropertiesService.getScriptProperties();
    if (tidy(PUBLISHER_PASSWORD).length < 10) return reply({ ok: false, error: 'not-set-up' });
    const pass = tidy(ask.pass);
    let fast = quick(props);
    const isIn = () => { const group = fast.getProperty('passcode'), qr = fast.getProperty('qr'); return !!pass && (pass === qr || pass === group); };
    const role = pass === tidy(PUBLISHER_PASSWORD) ? 'publisher' : isIn() || (fast = quick(props, true), isIn()) ? 'user' : ''; // looks again in case the passcode has just changed
    const qr = fast.getProperty('qr'), guest = !!qr && pass === qr; // came in with the satsang QR code
    if (!role) { Utilities.sleep(1500); return reply({ ok: false, error: 'wrong-code' }); }
    if (ask.action === 'get') { count(ask, role, props); return get(ask, role, fast, guest); }
    if (ask.action === 'audio') return audio(ask, fast);
    if (ask.action === 'bh' || ask.action === 'bh-canto') return bhagavatham(ask, role, fast);
    if (role !== 'publisher') return reply({ ok: false, error: 'not-allowed' });
    if (ask.action === 'who') return reply({ ok: true, who: who(props) });
    if (ask.action === 'bh-folder') return findSounds(ask, props);
    if (ask.action === 'bh-sounds') return reply({ ok: true, sounds: soundSizes(props) });
    if (ask.action === 'bh-sound') return chapterSound(ask, props);
    if (ask.action === 'bh-fixes') return reply({ ok: true, fixes: allFixes(props) });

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
      if (ask.action === 'bh-see') {
        if (ask.on) props.setProperty('bhSees', '1'); else props.deleteProperty('bhSees');
        return reply({ ok: true });
      }
      if (ask.action === 'bh-put') return putCanto(ask, props);
      if (ask.action === 'bh-done') return finishBhagavatham(ask, props);
      if (ask.action === 'bh-fix') return fixTime(ask, props);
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
    } finally { forget(); lock.releaseLock(); }
    return reply({ ok: false, error: 'bad-request' });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'script-failed' });
  }
}

// Google allows a limited number of looks at the settings each day. With hundreds of people using the app, one look a minute is shared by all of them.
const SHARED = ['passcode', 'qr', 'bookVersion', 'listsVersion', 'sees', 'bookFile', 'listsFile', 'bhVersion', 'bhSees', 'bhFiles', 'bhAbout'];
function cache() { try { return CacheService.getScriptCache(); } catch (err) { return null; } }
function quick(props, again) {
  const c = cache(); let kept = null;
  try { kept = !again && c && JSON.parse(c.get('settings')); } catch (err) { console.error(err); }
  if (!kept) {
    const all = props.getProperties(); kept = {};
    SHARED.forEach(k => { if (all[k]) kept[k] = all[k]; });
    try { if (c) c.put('settings', JSON.stringify(kept), 60); } catch (err) { console.error(err); }
  }
  return { getProperty: k => SHARED.indexOf(k) < 0 ? props.getProperty(k) : kept[k] || null, setProperty: (k, v) => props.setProperty(k, v) };
}
function forget() { try { cache().remove('settings'); } catch (err) { console.error(err); } }

function get(ask, role, props, guest) {
  const v = { book: Number(props.getProperty('bookVersion') || 0), lists: Number(props.getProperty('listsVersion') || 0) };
  // Members get only the songs in the published lists, unless the publisher has opened up the whole book.
  const all = props.getProperty('sees') === 'all', some = role !== 'publisher' && !all;
  if (some && v.book) v.book = v.book + '/' + v.lists;
  const raw = {};
  for (const k of ['book', 'lists']) if (v[k] && v[k] !== ask[k]) raw[k] = role === 'publisher' ? read(k, props) : k === 'lists' ? JSON.stringify(shownLists(props)) : some ? listedSongs(props) : read(k, props);
  return reply({ ok: true, role: role, guest: guest, sees: all ? 'all' : 'lists', counts: 'all', details: true, hides: true, hasPasscode: !!props.getProperty('passcode'),
    // Every device signed in as the publisher shows the same passcode. Members are never sent it.
    passcode: role === 'publisher' ? props.getProperty('passcode') || '' : undefined,
    bhagavatham: seesBhagavatham(role, props) ? Number(props.getProperty('bhVersion') || 0) : 0, bhSees: role === 'publisher' ? !!props.getProperty('bhSees') : undefined,
    bookVersion: v.book, listsVersion: v.lists }, raw);
}

// Who uses the app: for each device a random number, whether it is a publisher's, the first name they gave, the country or US time zone its clock is set to, the first and last time it was used,
// and the days it was used in the last few months, as { '2026-12': one bit for each day }.
// The hours of the last few days are kept in the same way, as { '2026-12-31': one bit for each hour }. The usage sheet keeps the days and hours for good.
const DEVICES = 1200, MONTHS = 4, HOURS = 3; // how many devices, and how many months of days and days of hours for each
function hourOf(time) { return Number(Utilities.formatDate(new Date(time), Session.getScriptTimeZone(), 'H')); }
function dayOf(time) { return Utilities.formatDate(new Date(time), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
// For devices counted before days were kept.
function oldDays(d) { const out = {}; [d.f, d.l].forEach(t => { const day = dayOf(t), m = day.slice(0, 7); out[m] = out[m] | 1 << (Number(day.slice(8)) - 1); }); return out; }
function count(ask, role, props) {
  try {
    if (!/^[0-9a-f]{24}$/.test(String(ask.who || ''))) return;
    const key = 'who:' + ask.who, now = Date.now(), c = cache();
    const boss = role === 'publisher' ? 1 : 0, name = String(ask.name || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 30);
    const text = (v, most) => plain(String(v || '').slice(0, most)).replace(/[\u0000-\u001f<>]/g, ' ').trim(), place = text(ask.place, 40);
    // The email address, phone number and state they chose to give. They are shown only in the usage sheet.
    const more = ask.more && typeof ask.more === 'object' ? [text(ask.more.email, 80), text(ask.more.phone, 24), text(ask.more.state, 30)] : null;
    const today = dayOf(now), hour = hourOf(now), same = JSON.stringify([today, hour, boss, name, place, more]);
    if (c && c.get(key) === same) return; // looked at once an hour for each device
    const had = JSON.parse(props.getProperty(key) || 'null'), month = today.slice(0, 7), bit = 1 << (Number(today.slice(8)) - 1), days = had ? had.d || oldDays(had) : {}, hours = had && had.h || {};
    if (had && had.n === name && (had.p || 0) === boss && (!place || had.z === place) && (!more || JSON.stringify(had.m || ['', '', '']) === JSON.stringify(more)) && (hours[today] & 1 << hour)) return;
    if (!had && props.getKeys().filter(k => k.indexOf('who:') === 0).length >= DEVICES) return;
    days[month] = days[month] | bit; hours[today] = hours[today] | 1 << hour;
    Object.keys(hours).sort().slice(0, -HOURS).forEach(d => { delete hours[d]; });
    Object.keys(days).sort().slice(0, -MONTHS).forEach(m => { delete days[m]; });
    const out = { n: name, p: boss, f: had ? had.f : now, l: now, d: days, h: hours, z: place || had && had.z || '' }, about = more || had && had.m;
    if (about && about.join('')) out.m = about;
    props.setProperty(key, JSON.stringify(out));
    if (c) c.put(key, same, 3600);
  } catch (err) { console.error(err); } // counting never gets in the way of the songs
}
function who(props) {
  const all = props.getProperties();
  return Object.keys(all).filter(k => k.indexOf('who:') === 0).map(k => { const d = JSON.parse(all[k]); return { name: d.n, publisher: !!d.p, first: d.f, last: d.l }; });
}

// ---- The usage sheet ----
// Choose makeUsageSheet above and press Run, once. It makes "Kriti Search usage" in the "Kriti Search App" folder, and brings it up to date every night after that.
// Run it again at any time to bring it up to date now.
function makeUsageSheet() {
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'makeUsageSheet')) ScriptApp.newTrigger('makeUsageSheet').timeBased().everyDays(1).atHour(2).create();
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const props = PropertiesService.getScriptProperties(); newNames(props);
    const book = usageBook(props), all = props.getProperties(), zone = book.getSpreadsheetTimeZone();
    // Activity: a row for each device and each hour it was used. Days from before hours were kept have no hour. Rows already there are left alone, so the past stays even when a device is forgotten.
    const log = tab(book, 'Activity', ['Date', 'Name', 'Role', 'Device', 'Hour (0 to 23)', 'Place']), had = rowsOf(log, 6).map(r => [r[0] instanceof Date ? Utilities.formatDate(r[0], zone, 'yyyy-MM-dd') : String(r[0]), String(r[1]), String(r[2]), String(r[3]), r[4], String(r[5])]);
    const seen = {}, fresh = []; had.forEach(r => { seen[r[0] + ' ' + r[3]] = seen[r[0] + ' ' + r[3] + ' ' + r[4]] = true; });
    Object.keys(all).filter(k => k.indexOf('who:') === 0).forEach(k => {
      const d = JSON.parse(all[k]), days = d.d || oldDays(d), device = 'device ' + k.slice(4, 12);
      Object.keys(days).forEach(m => { for (let i = 1; i < 32; i++) if (days[m] & 1 << (i - 1)) {
        const day = m + '-' + ('0' + i).slice(-2);
        const row = hour => fresh.push([day, plain(d.n) || '(no name)', d.p ? 'Publisher' : 'Member', device, hour, d.z || '']), mask = d.h && d.h[day];
        if (mask) { for (let h = 0; h < 24; h++) if (mask & 1 << h && !seen[day + ' ' + device + ' ' + h]) row(h); }
        else if (!seen[day + ' ' + device]) row('');
      } });
    });
    fresh.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[4] - b[4]);
    if (fresh.length) log.getRange(log.getLastRow() + 1, 1, fresh.length, 6).setValues(fresh);
    // The other pages are worked out again each time from Activity.
    const people = {}, months = {}, times = {}, places = {}, states = {};
    const same = name => name.toLowerCase().replace(/[\s.\-]+/g, '');
    had.concat(fresh).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).forEach(r => {
      const id = r[1] === '(no name)' ? r[3] : same(r[1]), m = r[0].slice(0, 7), isNew = !people[id];
      const p = people[id] = people[id] || { first: r[0], days: {}, devices: {} };
      p.place = r[5] || p.place || ''; p.name = r[1]; p.role = r[2]; p.last = r[0]; p.days[r[0]] = p.devices[r[3]] = true;
      const t = months[m] = months[m] || { people: {}, fresh: 0, visits: {} };
      t.people[id] = true; t.visits[id + r[0]] = true; if (isNew) t.fresh++;
      if (r[4] !== '') { const h = times[r[4]] = times[r[4]] || { people: {}, uses: {} }; h.people[id] = h.uses[id + r[0]] = true; }
      if (r[5]) { const w = places[r[5]] = places[r[5]] || { people: {}, uses: {} }; w.people[id] = w.uses[id + r[0]] = true; }
    });
    const n = o => Object.keys(o).length;
    // What people chose to tell about themselves, from each of their devices.
    Object.keys(all).filter(k => k.indexOf('who:') === 0).forEach(k => {
      const d = JSON.parse(all[k]), p = d.m && people[same(plain(d.n))]; if (!p) return;
      p.more = p.more || [[], [], []]; d.m.forEach((v, i) => { if (v && p.more[i].indexOf(v) < 0) p.more[i].push(v); });
    });
    Object.keys(people).forEach(id => { ((people[id].more || [])[2] || []).forEach(s => { states[s] = (states[s] || 0) + 1; }); });
    const told = (p, i) => p.more ? p.more[i].join(', ') : '';
    fill(tab(book, 'People', ['Name', 'Role', 'First used', 'Last used', 'Days used', 'Devices', 'Place', 'State', 'Email', 'Phone']), Object.keys(people).map(k => people[k]).sort((a, b) => a.last < b.last ? 1 : a.last > b.last ? -1 : 0).map(p => [p.name, p.role, p.first, p.last, n(p.days), n(p.devices), p.place, told(p, 2), told(p, 0), told(p, 1)]), 10);
    fill(tab(book, 'Months', ['Month', 'People', 'New people', 'Days used, all people together']), Object.keys(months).sort().reverse().map(m => [m + '-01', n(months[m].people), months[m].fresh, n(months[m].visits)]), 4);
    book.getSheetByName('Months').getRange('A2:A').setNumberFormat('mmmm yyyy');
    const clock = h => (h % 12 || 12) + (h % 24 < 12 ? ' AM' : ' PM');
    fill(tab(book, 'Times of day', ['Time', 'People', 'Times used, counting each person once a day']), Object.keys(times).map(Number).sort((a, b) => a - b).map(h => [clock(h) + ' to ' + clock(h + 1), n(times[h].people), n(times[h].uses)]), 3);
    fill(tab(book, 'Places', ['Place', 'People', 'Days used, all people together']), Object.keys(places).sort((a, b) => n(places[b].people) - n(places[a].people) || (a < b ? -1 : 1)).map(x => [x, n(places[x].people), n(places[x].uses)]), 3);
    fill(tab(book, 'States', ['State', 'People who gave it']), Object.keys(states).sort((a, b) => states[b] - states[a] || (a < b ? -1 : 1)).map(x => [x, states[x]]), 2);
    console.log('The usage sheet is up to date: ' + book.getUrl());
  } finally { lock.releaseLock(); }
}
// The app used to be called Kirtan Search. Gives the folder and sheet made under that name the new one, unless you have named them yourself.
function newNames(props) {
  try {
    const folder = props.getProperty('folder') && DriveApp.getFolderById(props.getProperty('folder'));
    if (folder && folder.getName() === 'Kirtan App') folder.setName('Kriti Search App');
    const sheet = props.getProperty('usageFile') && DriveApp.getFileById(props.getProperty('usageFile'));
    if (sheet && sheet.getName() === 'Kirtan App usage') sheet.setName('Kriti Search usage');
  } catch (err) { console.error(err); }
}
function usageBook(props) {
  const id = props.getProperty('usageFile');
  if (id) try { if (!DriveApp.getFileById(id).isTrashed()) return SpreadsheetApp.openById(id); } catch (err) { console.error(err); }
  const book = SpreadsheetApp.create('Kriti Search usage');
  DriveApp.getFileById(book.getId()).moveTo(appFolder(props));
  props.setProperty('usageFile', book.getId());
  return book;
}
function tab(book, name, heads) {
  let s = book.getSheetByName(name);
  if (!s) {
    const first = book.getSheets()[0]; // a new file starts with one empty page
    s = book.getSheets().length === 1 && !first.getLastRow() ? first.setName(name) : book.insertSheet(name);
    s.setFrozenRows(1);
  }
  s.getRange(1, 1, 1, heads.length).setValues([heads]).setFontWeight('bold');
  return s;
}
function rowsOf(s, wide) { return s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, wide).getValues().filter(r => r[0] !== '') : []; }
function fill(s, rows, wide) {
  if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, wide).clearContent();
  if (rows.length) s.getRange(2, 1, rows.length, wide).setValues(rows);
}
// A name is typed by whoever signs in, so it must never work as a formula in the sheet.
function plain(name) { return String(name || '').replace(/^[^\p{L}\p{N}]+/u, ''); }

// A folder marked `hidden` is for publishers. Members are never sent it, or told that it exists.
function shownLists(props) { return JSON.parse(read('lists', props) || '[]').filter(l => !l.hidden); }
function listedSongs(props) {
  const ids = {}, book = JSON.parse(read('book', props));
  shownLists(props).forEach(l => l.songs.forEach(s => { ids[s.id] = true; }));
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
  folder = folder ? DriveApp.getFolderById(folder) : DriveApp.createFolder('Kriti Search App');
  props.setProperty('folder', folder.getId());
  return folder;
}

// ---- Srimad Bhagavatham ----
// Kept in a "Srimad Bhagavatham" folder of its own, one file for each canto. Members are sent it only while a publisher has opened it to them.
const CANTOS = 12;
function seesBhagavatham(role, props) { return role === 'publisher' || !!props.getProperty('bhSees'); }
function bhagavatham(ask, role, props) {
  if (!seesBhagavatham(role, props)) return reply({ ok: false, error: 'not-allowed' });
  const version = Number(props.getProperty('bhVersion') || 0);
  if (ask.action === 'bh') return reply({ ok: true, role: role, version: version, sees: role === 'publisher' ? !!props.getProperty('bhSees') : undefined, sounds: role === 'publisher' ? Number(props.getProperty('bhSoundVersion') || 0) : undefined, fixes: role === 'publisher' ? Number(props.getProperty('bhFixVersion') || 0) : undefined }, { about: version ? props.getProperty('bhAbout') : '' });
  const id = version && JSON.parse(props.getProperty('bhFiles'))[Number(ask.n)];
  if (!id) return reply({ ok: false, error: 'no-canto' });
  return reply({ ok: true, version: version }, { canto: DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8') });
}
// The cantos arrive one at a time, and replace the ones in use only when all of them are here.
function putCanto(ask, props) {
  const n = Number(ask.n), upload = String(ask.upload || '');
  if (!(n >= 1 && n <= CANTOS && n % 1 === 0) || !/^[0-9a-f]{16}$/.test(upload) || !ask.data) return reply({ ok: false, error: 'bad-request' });
  let next = JSON.parse(props.getProperty('bhNext') || 'null');
  if (!next || next.upload !== upload) { if (next) trash(next.files); next = { upload: upload, files: {} }; }
  if (next.files[n]) trash([next.files[n]]);
  let folder = null; const had = props.getProperty('bhFolder');
  if (had) try { folder = DriveApp.getFolderById(had); if (folder.isTrashed()) folder = null; } catch (err) { console.error(err); }
  folder = folder || DriveApp.createFolder('Srimad Bhagavatham'); props.setProperty('bhFolder', folder.getId());
  next.files[n] = folder.createFile('canto-' + ('0' + n).slice(-2) + '.json', JSON.stringify(ask.data), 'application/json').getId();
  props.setProperty('bhNext', JSON.stringify(next));
  return reply({ ok: true });
}
function finishBhagavatham(ask, props) {
  const next = JSON.parse(props.getProperty('bhNext') || 'null'), about = JSON.stringify(ask.about || null);
  if (!next || next.upload !== ask.upload || Object.keys(next.files).length !== CANTOS || about.length > 8000) return reply({ ok: false, error: 'bad-request' });
  const old = JSON.parse(props.getProperty('bhFiles') || '{}'), version = Number(props.getProperty('bhVersion') || 0) + 1;
  props.setProperty('bhFiles', JSON.stringify(next.files)); props.setProperty('bhAbout', about); props.setProperty('bhVersion', String(version)); props.deleteProperty('bhNext');
  trash(old);
  return reply({ ok: true, version: version });
}
function trash(files) { Object.keys(files).forEach(k => { try { DriveApp.getFileById(files[k]).setTrashed(true); } catch (err) { console.error(err); } }); }

// Recordings of its chapters, for publishers only: members are refused them, and never told they exist.
// They stay in the publisher's own folder, and are known by names such as "157 SBM SK 08 AD 03.mp3" for canto 8, chapter 3.
const MOST_CHAPTER = 45e6; // bytes. Google lets a script read files up to 50 MB.
function findSounds(ask, props) {
  const id = String(ask.id || ''), about = JSON.parse(props.getProperty('bhAbout') || 'null'), had = props.getProperty('bhFolder');
  if (!/^[\w-]{10,}$/.test(id) || !about || !had) return reply({ ok: false, error: 'bad-request' });
  const found = {}; let big = 0;
  const look = (folder, deep) => {
    const files = folder.getFiles();
    while (files.hasNext()) {
      const f = files.next(), m = /SK[\s_]*(\d{1,2})[\s_]+AD[\s_]*(\d{1,3})/i.exec(f.getName()); if (!m) continue;
      const c = Number(m[1]), ch = Number(m[2]), key = c + '.' + ch; if (!(about.slokas[c - 1] || [])[ch - 1] || !audioType(f)) continue;
      const size = f.getSize(); if (size > MOST_CHAPTER) { big++; continue; }
      if (!found[key] || size < found[key][1]) found[key] = [f.getId(), size]; // the smallest copy of a chapter starts soonest
    }
    if (deep) { const inside = folder.getFolders(); while (inside.hasNext()) look(inside.next(), deep - 1); }
  };
  try { look(ask.key ? DriveApp.getFolderByIdAndResourceKey(id, String(ask.key)) : DriveApp.getFolderById(id), 2); } catch (err) { console.error(err); return reply({ ok: false, error: 'no-folder' }); }
  if (!Object.keys(found).length) return reply({ ok: false, error: 'no-sounds' });
  const old = props.getProperty('bhSounds'), version = Number(props.getProperty('bhSoundVersion') || 0) + 1;
  props.setProperty('bhSounds', DriveApp.getFolderById(had).createFile('recordings.json', JSON.stringify(found), 'application/json').getId()); props.setProperty('bhSoundVersion', String(version));
  if (old) trash([old]);
  return reply({ ok: true, version: version, sounds: soundSizes(props), big: big });
}
function allSounds(props) { const id = props.getProperty('bhSounds'); return id ? JSON.parse(DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8')) : {}; }
function soundSizes(props) { const all = allSounds(props), out = {}; Object.keys(all).forEach(k => { out[k] = all[k][1]; }); return out; }
function chapterSound(ask, props) {
  const one = allSounds(props)[String(ask.chapter || '')]; if (!one) return reply({ ok: false, error: 'no-audio' });
  let file; try { file = DriveApp.getFileById(one[0]); } catch (err) { return reply({ ok: false, error: 'no-audio' }); }
  return sendPart(file, ask);
}

// Where a sloka starts in its chapter's recording, when a publisher has put the worked-out time right. Kept for each chapter as { length, t: { sloka: seconds } }; 0 is the closing prayer.
function allFixes(props) { const all = props.getProperties(), out = {}; Object.keys(all).forEach(k => { if (k.indexOf('bhFix:') === 0) out[k.slice(6)] = JSON.parse(all[k]); }); return out; }
function fixTime(ask, props) {
  const chapter = String(ask.chapter || ''), m = /^(\d{1,2})\.(\d{1,3})$/.exec(chapter), about = JSON.parse(props.getProperty('bhAbout') || 'null'), n = ask.n, at = ask.at, length = ask.length, key = 'bhFix:' + chapter;
  const most = m && about && (about.slokas[m[1] - 1] || [])[m[2] - 1], number = x => typeof x === 'number' && isFinite(x);
  if (!most || !number(n) || n % 1 || n < 0 || n > most || !number(length) || length < 5 || length > 36000 || at !== null && (!number(at) || at < 0 || at > length)) return reply({ ok: false, error: 'bad-request' });
  let one = JSON.parse(props.getProperty(key) || 'null');
  if (!one || Math.abs(one.length - length) > 2) one = { length: length, t: {} }; // another recording of the chapter: the old ones don't fit it
  if (at === null) delete one.t[n]; else one.t[n] = Math.round(at * 100) / 100;
  if (Object.keys(one.t).length) props.setProperty(key, JSON.stringify(one)); else props.deleteProperty(key);
  const version = Number(props.getProperty('bhFixVersion') || 0) + 1; props.setProperty('bhFixVersion', String(version));
  return reply({ ok: true, version: version, fixes: allFixes(props) });
}

// Recordings. Each one is copied into an "Audio" folder inside "Kriti Search App", and only those copies are ever sent out.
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
  return sendPart(file, ask);
}
function sendPart(file, ask) {
  const bytes = file.getBlob().getBytes(), parts = Math.max(1, Math.ceil(bytes.length / PART)), part = Math.min(parts - 1, Math.max(0, Number(ask.part) || 0));
  return reply({ ok: true, type: audioType(file), parts: parts, data: Utilities.base64Encode(parts === 1 ? bytes : bytes.slice(part * PART, (part + 1) * PART)) });
}

// `raw` holds text that is already JSON.
function reply(o, raw) {
  let s = JSON.stringify(o);
  for (const k in raw || {}) if (raw[k]) s = s.slice(0, -1) + ',"' + k + '":' + raw[k] + '}';
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}
