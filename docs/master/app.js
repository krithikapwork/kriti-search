import { prepare, mark, sound, words } from '../search.js';
import { makeGroups, findGroups, inOrder, hasVideo, FACETS } from '../groups.js';
import { makeScroller } from '../scroll.js';
import { makePlayer, tunesOf } from '../player.js';
import { makeSeries, beside } from '../series.js';
import * as V from './verses.js';
import { makeSteps } from './steps.js';
import { sameLine } from '../lines.js';
import { makeSplit } from '../split.js';
import { load, save, clearAll, convert } from './book.js';
import { ready, syncShelf, getCollection, putCollection, getEveryday, putEveryday, putLists } from './google.js';
import { EVERYDAY_APP } from './config.js';
import * as C from './copy.js';
import * as F from './shelf.js';
const $ = id => document.getElementById(id), root = document.documentElement;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
// The everyday app shares this browser's storage, so every name here starts with "master".
const store = { get(k) { try { return localStorage.getItem('master:' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('master:' + k, v); } catch {} } };
const count = (n, one, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`;
let state = { pass: '', version: 0, everyday: '', copies: [], shelf: {}, unsent: {} }; // kept on this device
let at = null; // the folder on the screen, or 'all' for the list of them
let book = null, groups, ix, byId = new Map(), found = { hits: [], sounds: [] }, shown = 0, open = null, busy = false;
let picks = [], facet = null, advanced = false, titlesOnly = '', exact = false;
let extras = null; // with "not in Kriti Search" on: the groups it doesn't have
let choosing = false; const chosen = new Set(); // songs ticked for copying; they stay ticked from one search to the next
const AUDIO = 'main:youtube';
let series = new Map(); // from a song's id to the numbered songs it belongs with
const keep = () => save('state', state);
const marked = (text, sounds) => mark(text, sounds).map(p => p.on ? el('mark', { textContent: p.t }) : p.t);
const label = g => g.main || g.facet === 'series' ? g.name : `${FACETS[g.facet]}: ${g.name}`;
const picked = () => picks.map(k => groups.byKey.get(k));
const go = id => { location.hash = id ? 'song-' + id : 'songs'; };
// A search for "thiruppavai 15" has verses in its list. Opening one goes to its place in the song, and stays there when the letters are changed.
let verse = null;
function openHit(h) { verse = h.verse ? { id: h.s.id, ...h.verse } : null; if (open === h.s.id) show(); else go(h.s.id); }
// Back from one series, ragam and so on to the list it was picked from, at the same place.
let listAt = null; // where that list was
function backTo() {
  const g = groups.byKey.get(picks.at(-1)); if (!g || g.main || !FACETS[g.facet]) return [];
  return [el('button', { id: 'back-to', textContent: `‹ All ${MANY[g.facet]}`, onclick() { const was = listAt?.key === g.key ? listAt : null; picks = picks.slice(0, -1); at = null; facet = g.facet; $('q').value = was?.q || ''; update(); go(''); if (was) $('left').scrollTop = was.top; } })];
}
const MANY = { category: 'categories', ragam: 'ragams', deity: 'deities', composer: 'composers', language: 'languages', album: 'albums', series: 'numbered series' };
$('everyday').href = EVERYDAY_APP;
for (const a of document.querySelectorAll('.apps')) addEventListener('click', e => { if (!a.contains(e.target) || e.target.closest('a')) a.open = false; });

// ---- The list ----
// Before the title of a song that has a recording.
const ear = s => hasVideo(s) ? [el('i', { className: 'ear', role: 'img', ariaLabel: 'Has audio', textContent: '🎧' })] : [];
function more() {
  const frag = document.createDocumentFragment();
  for (const [i, h] of found.hits.slice(shown, shown + 60).entries()) {
    if (found.heads?.[shown + i]) frag.append(el('li', { className: 'head', textContent: found.heads[shown + i] }));
    const b = el('button', {}, el('b', {}, ...ear(h.s), ...marked(h.s.title, found.sounds)));
    b.dataset.id = h.s.id; if (h.s.id === open) b.setAttribute('aria-current', 'true');
    if (h.verse) b.dataset.hit = shown + i;
    if (h.line) b.append(el('span', { className: 'ln' }, ...(h.verse ? [el('b', { textContent: V.verseName(h.verse) }), h.line] : marked(h.line, found.sounds))));
    b.append(el('span', { textContent: [h.s.deity, h.s.ragam, h.s.composer, h.s.page && 'p. ' + h.s.page].filter(Boolean).join(' · ') }));
    const star = () => el('button', { className: 'star' }); // filled in by `stars`
    frag.append(choosing ? el('li', { className: 'row' }, el('label', { className: 'box1' }, el('input', { type: 'checkbox', value: h.s.id, checked: chosen.has(h.s.id), ariaLabel: 'Choose ' + h.s.title })), b) : el('li', { className: 'row' }, b, star()));
  }
  shown += 60; $('list').append(frag); stars();
}
function pick(g, alone) {
  if (facet === g.facet) listAt = { key: g.key, q: $('q').value, top: $('left').scrollTop };
  picks = [...(alone ? [] : picks.filter(k => groups.byKey.get(k).facet !== g.facet)), g.key];
  at = facet = null; advanced = false; exact = false; $('q').value = ''; update(); go('');
}
function update() {
  if (!ix) return;
  const q = $('q').value;
  $('clear').hidden = !q; if (facet) advanced = true;
  $('tabs').hidden = !advanced; $('more').setAttribute('aria-expanded', advanced); $('more').textContent = advanced ? 'Close advanced search' : 'Advanced search';
  for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.facet === facet);
  $('with-audio').setAttribute('aria-pressed', picks.includes(AUDIO)); $('tabs').querySelector('[data-facet=series]').hidden = !groups.all.some(g => g.facet === 'series');
  $('q').placeholder = facet ? `Find a ${FACETS[facet].toLowerCase()}` : 'Title, lyrics or page number';
  $('picks').hidden = !picks.length;
  $('picks').replaceChildren(...backTo(), ...picked().map(g => el('button', { textContent: label(g) + ' ×', ariaLabel: 'Remove ' + label(g), onclick() { picks = picks.filter(k => k !== g.key); update(); } })));
  $('list').replaceChildren(); $('left').scrollTop = 0;
  $('folders').setAttribute('aria-pressed', !!at); drawNext(q);
  at === 'all' ? showFolders() : at ? showFolder() : facet ? browse(q) : results(q);
  drawChosen();
  try { sessionStorage.setItem('master-view', JSON.stringify({ q, picks, facet, at })); } catch {}
}
function browse(q) {
  const others = picked().filter(g => g.facet !== facet), keys = words(q).map(sound);
  const rows = groups.all.filter(g => g.facet === facet && (!extras || extras.has(g.key)) && keys.every(w => words(g.name).some(x => sound(x).includes(w))))
    .map(g => ({ g, n: others.length ? [...g.songs].filter(id => others.every(o => o.songs.has(id))).length : g.songs.size })).filter(r => r.n);
  if (!['category', 'ragam', 'album', 'series'].includes(facet)) rows.sort((a, b) => b.n - a.n);
  found = { hits: [], sounds: [] }; $('also').hidden = false;
  $('also').replaceChildren(el('button', { id: 'extras', ariaPressed: String(!!extras), textContent: extras ? 'Show all ×' : 'Only those not in Kriti Search', onclick() { if (extras) { extras = null; update(); } else findExtras(); } }));
  $('count').replaceChildren(el('span', { textContent: rows.length ? count(rows.length, FACETS[facet].toLowerCase(), { category: 'categories', deity: 'deities', series: 'numbered series' }[facet]) + (extras ? ' not in Kriti Search' : '') : extras && !q.trim() ? 'Kriti Search already has all of these.' : 'Nothing by that name here.' }), el('button', { id: 'reset', textContent: 'Close list', onclick() { facet = null; $('q').value = ''; update(); } }));
  $('list').append(...rows.map(({ g, n }) => { const b = el('button', { className: 'val' }, el('b', {}, g.name, ...(extras?.get(g.key) ? [el('small', { textContent: `There it may be “${extras.get(g.key)}”` })] : [])), el('span', { textContent: n.toLocaleString() })); b.dataset.group = g.key; return el('li', {}, b); }));
}
function results(q) {
  const inside = picked(), has = h => inside.every(g => g.songs.has(h.s.id)), typed = !!q.trim();
  const { open: opened, also } = typed ? findGroups(groups, q) : { open: null, also: inside.length === 1 && inside[0].parts?.length > 1 ? inside[0].parts : [] };
  const asGroup = opened && !(V.asked(q) && V.find(ix, q).verse) && titlesOnly !== q && !exact ? opened : null;
  found = typed && !asGroup ? V.find(ix, q) : { hits: ix.sorted, sounds: [] };
  if (asGroup) found = { ...found, hits: found.hits.filter(h => asGroup.songs.has(h.s.id)) };
  // Songs whose title has the very words typed, in any spelling: "anna" without "ananda".
  const keys = words(q).map(sound), named = typed && !asGroup && keys.length ? found.hits.filter(h => { const t = new Set(words(h.s.title).map(sound)); return keys.every(k => t.has(k)); }) : [];
  if (exact && !named.length) exact = false;
  const wide = found.hits.length; if (exact) found.hits = named;
  let first = null;
  if (inside.length) {
    const yes = found.hits.filter(has), no = typed ? found.hits.filter(h => !has(h)) : [];
    found = { ...found, hits: [...(typed ? yes : inOrder(yes, inside)), ...no], heads: no.length ? { [yes.length]: `In all other songs, ${no.length.toLocaleString()}` } : {} }; first = yes.length;
  }
  const n = found.hits.length; found.first = first ?? n;
  const c = $('count');
  c.replaceChildren(el('span', { textContent: !n ? 'No songs match. Try fewer words, or just the part you remember.' : !found.first ? `None in ${inside.map(g => g.name).join(' + ')}` : (asGroup ? label(asGroup) + ', ' : '') + count(found.first, 'song') + (found.fuzzy ? ', closest spellings' : '') }));
  if (opened && !exact) c.append(el('button', { id: 'reset', textContent: asGroup ? 'Search lyrics instead' : 'Show the group', onclick() { titlesOnly = asGroup ? q : ''; update(); } }));
  if (n && !choosing) c.append(el('button', { id: 'choose', className: 'main', textContent: 'Choose songs', onclick() { choosing = true; update(); } }));
  const chips = also.map(g => el('button', { textContent: `${g.facet === 'category' ? g.name : label(g)} (${g.songs.size})`, onclick: () => pick(g) }));
  if (exact) chips.unshift(el('button', { id: 'exact', textContent: 'Show every match ×', onclick() { exact = false; update(); } }));
  else if (named.length && named.length < wide) chips.unshift(el('button', { id: 'exact', textContent: `Only “${q.trim()}” in the title (${named.length.toLocaleString()})`, onclick() { exact = true; update(); } }));
  $('also').hidden = !chips.length; $('also').replaceChildren(...chips);
  shown = 0; more();
}
// ---- Bookmarks and folders ----
const shelves = () => F.folders(state.shelf), folderOf = id => shelves().find(f => f.id === id), marked1 = id => !!state.shelf[`s:${F.MARKS}/${id}`]?.[1];
const inFolders = s => shelves().filter(f => f.id !== F.MARKS && f.songs.some(x => x.id === s.id));
function stars() {
  for (const b of $('list').querySelectorAll('.star')) { const id = b.previousElementSibling.dataset.id, on = marked1(id); b.textContent = on ? '★' : '☆'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.ariaLabel = 'Bookmark ' + byId.get(id)?.title; }
}
let sending = 0;
function change(changes) {
  if (!Object.keys(changes).length) return;
  state.shelf = F.merge(state.shelf, changes); state.unsent = F.merge(state.unsent, changes); keep();
  clearTimeout(sending); sending = setTimeout(sync, 1200);
}
// Sends what changed here and takes in what changed elsewhere. Without a connection, it goes the next time.
let syncing = false;
async function sync() {
  if (!ready || !state.pass) return;
  if (syncing) { clearTimeout(sending); sending = setTimeout(sync, 1500); return; }
  syncing = true; const sent = state.unsent, pass = state.pass, was = JSON.stringify(shelves());
  try {
    const all = await syncShelf(pass, sent); if (state.pass !== pass) return;
    for (const k of Object.keys(sent)) if (state.unsent[k]?.[0] === sent[k][0]) delete state.unsent[k];
    state.shelf = F.merge(all, state.unsent); state.alone = false; await keep();
    if (JSON.stringify(shelves()) !== was) redraw();
  } catch (e) { if (e.code === 'bad-request') { state.alone = true; await keep(); } else console.error(e); } // an older script can't keep them
  finally { syncing = false; }
}
// Shows a change without losing the place in the list or the song.
function redraw() {
  if (!ix || choosing) return;
  const top = $('left').scrollTop, n = shown;
  if (at || !$('q').value) { update(); while (!facet && at !== 'all' && shown < Math.min(n, found.hits.length)) more(); $('left').scrollTop = top; } else stars();
  drawMarks();
}
const folderRow = f => { const b = el('button', { className: 'folder' }, el('i', { textContent: f.id === F.MARKS ? '★' : '📁', ariaHidden: 'true' }), el('span', {}, el('b', { textContent: f.name }), el('small', { textContent: count(f.songs.length, 'song') }))); b.onclick = () => openFolder(f.id); return b; };
function openFolder(id) { at = id; facet = null; advanced = exact = false; picks = []; $('q').value = ''; go(''); update(); }
// The opening screen starts with them, kept short so the songs aren't pushed away.
function drawNext(q) {
  const all = q || picks.length || facet || at || choosing ? [] : shelves().filter(f => f.songs.length || f.id !== F.MARKS), few = all.length > 5 ? all.slice(0, 4) : all;
  $('next').hidden = !all.length;
  $('next').replaceChildren(...few.map(folderRow), ...(few.length < all.length ? [el('button', { className: 'all', textContent: `Show all ${all.length} folders`, onclick: () => openFolder('all') })] : []));
}
function showFolders() {
  found = { hits: [], sounds: [], first: 0 }; $('also').hidden = true; const all = shelves();
  $('count').replaceChildren(el('span', { textContent: all.length > 1 ? count(all.length - 1, 'folder') : 'No folders yet' }), el('button', { id: 'new-folder', className: 'main', textContent: '+ New folder', onclick: () => openPut(null) }));
  $('list').append(...all.map(f => el('li', {}, folderRow(f))));
}
function showFolder() {
  const f = folderOf(at); if (!f) { at = 'all'; return showFolders(); }
  const here = f.songs.filter(s => byId.has(s.id)), gone = f.songs.filter(s => !byId.has(s.id)), marks = f.id === F.MARKS;
  found = { hits: here.map(s => ({ s: byId.get(s.id), line: '' })), sounds: [], first: here.length }; $('also').hidden = true;
  const tool = (id, textContent, onclick) => el('button', { id, textContent, onclick });
  $('count').replaceChildren(el('div', { className: 'listhead' }, el('h2', { textContent: f.name }), el('p', { textContent: f.songs.length ? count(f.songs.length, 'song') : marks ? 'Tap ☆ beside any song to bookmark it.' : 'Nothing here yet. Open a song and tap Add to folder, or use Choose songs to add many at once.' }),
    ...(choosing ? [] : [el('div', { className: 'acts' }, tool('to-all', '‹ All folders', () => openFolder('all')), ...(here.length ? [Object.assign(tool('send', 'Send to Kriti Search', () => openCopy(here.map(s => byId.get(s.id)), null, f)), { className: 'main' }), tool('choose', 'Choose songs', () => { choosing = true; update(); })] : []),
      ...(marks ? [] : [tool('rename', 'Rename', () => openPut(null, f)), tool('delete', 'Delete folder', e => { const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete'; return; } change(F.drop(state.shelf, f.id)); openFolder('all'); })]))])));
  shown = 0; more();
  // A newer master PDF may not have them any more.
  for (const s of gone) $('list').append(el('li', { className: 'lost' }, el('span', { textContent: `${s.title}: not in this collection` }), el('button', { textContent: 'Remove', onclick() { change(F.set(state.shelf, f.id, [s], false)); update(); } })));
}
// The box for putting songs in folders. With no songs it makes a folder, or renames `folder`.
let putting = null;
function openPut(songs, folder) {
  putting = { songs, folder }; $('put-title').textContent = folder ? 'Rename folder' : songs ? 'Add to folder' : 'New folder';
  $('put-what').textContent = !songs ? '' : songs.length === 1 ? songs[0].title : count(songs.length, 'song'); $('put-what').hidden = !songs;
  $('put-label').textContent = folder || !songs ? 'Name' : 'New folder'; $('put-go').textContent = folder ? 'Save' : songs ? 'Make it and add' : 'Make this folder'; $('put-name').value = folder?.name || '';
  drawPut(); $('put').showModal(); if (!songs) $('put-name').focus();
}
function drawPut() {
  const { songs } = putting, all = songs ? shelves() : [];
  $('put-list').replaceChildren(...all.map(f => {
    const has = new Set(f.songs.map(s => s.id)), n = songs.filter(s => has.has(s.id)).length, on = n === songs.length;
    const b = el('button', { onclick() { change(F.set(state.shelf, f.id, songs, !on)); drawPut(); stars(); } }, el('i', { textContent: on ? '✓' : '+', ariaHidden: 'true' }), el('span', {}, el('b', { textContent: f.name }), el('small', { textContent: on ? 'In here. Tap to take out.' : n ? `${n} of these in here. Tap to add the rest.` : count(f.songs.length, 'song') })));
    b.setAttribute('aria-pressed', on); return el('li', {}, b);
  }));
}
$('put-new').onsubmit = e => {
  e.preventDefault(); const text = $('put-name').value.trim(), { songs, folder } = putting; if (!text) { $('put-name').focus(); return; }
  const id = folder?.id || F.newId(); change(F.name(state.shelf, id, text));
  if (songs) { change(F.set(state.shelf, id, songs, true)); $('put-name').value = ''; $('put-name').blur(); drawPut(); } else { $('put').close(); openFolder(id); }
};
$('put-close').onclick = () => $('put').close();
$('put').addEventListener('close', () => { if (choosing && putting?.songs) { choosing = false; chosen.clear(); update(); } else redraw(); });
$('folders').onclick = () => { if (at) { at = null; update(); } else openFolder('all'); };
// On the song's page.
function drawMarks() {
  const s = open && byId.get(open), box = $('marks'); if (!s || !box) return;
  const on = marked1(s.id), n = inFolders(s).length;
  box.replaceChildren(el('button', { id: 'mark', textContent: on ? '★ Bookmarked' : '☆ Bookmark', onclick() { change(F.set(state.shelf, F.MARKS, [s], !on)); stars(); drawMarks(); if (at === F.MARKS) redraw(); } }), el('button', { id: 'file-it', textContent: n ? `In ${count(n, 'folder')}` : 'Add to folder', onclick: () => openPut([s]) }));
  $('mark').setAttribute('aria-pressed', on);
}
async function findExtras() {
  if (!state.everyday) { openCopy([], findExtras); return; }
  const b = $('extras'); if (b) { b.disabled = true; b.textContent = 'Comparing with Kriti Search…'; }
  try { extras = C.extra(groups.all, makeGroups((await everydayNow(state.everyday)).book.songs).all); update(); }
  catch (e) {
    console.error(e);
    if (e.code === 'wrong-code') { state.everyday = ''; await keep(); update(); openCopy([], findExtras); copySay(e.friendly); return; }
    update(); $('count').prepend(el('span', { textContent: (e.friendly || 'That didn’t work. Please try again.') + ' ' }));
  }
}
// ---- Choosing ----
const listed = () => facet || at === 'all' ? [] : found.hits.slice(0, found.first).map(h => h.s.id);
function drawChosen() {
  const here = listed(), all = here.length > 0 && here.every(id => chosen.has(id));
  $('chosen').hidden = !choosing; if (!choosing) return;
  $('chosen').replaceChildren(el('span', { textContent: chosen.size ? `${count(chosen.size, 'song')} chosen` : 'Tick the songs you want, or choose all of these.' }),
    el('button', { id: 'all', textContent: all ? 'Untick these' : `Choose all ${here.length.toLocaleString()}`, disabled: !here.length, onclick() { for (const id of here) all ? chosen.delete(id) : chosen.add(id); ticks(); } }),
    el('button', { id: 'file-these', textContent: 'Add to folder', disabled: !chosen.size, onclick: () => openPut([...chosen].map(id => byId.get(id)).filter(Boolean)) }),
    ...(at && at !== 'all' ? [el('button', { id: 'take-out', textContent: at === F.MARKS ? 'Remove bookmarks' : 'Take out of folder', disabled: !chosen.size, onclick() { change(F.set(state.shelf, at, [...chosen].map(id => ({ id })), false)); choosing = false; chosen.clear(); update(); } })] : []),
    el('button', { id: 'stop', textContent: 'Cancel', onclick() { choosing = false; chosen.clear(); update(); } }),
    el('button', { id: 'copy-these', className: 'main', textContent: chosen.size ? `Copy ${chosen.size.toLocaleString()} to Kriti Search` : 'Copy to Kriti Search', disabled: !chosen.size, onclick: () => openCopy([...chosen].map(id => byId.get(id)).filter(Boolean)) }));
}
const ticks = () => { for (const i of $('list').querySelectorAll('.box1 input')) i.checked = chosen.has(i.value); drawChosen(); };
$('list').onchange = e => { e.target.checked ? chosen.add(e.target.value) : chosen.delete(e.target.value); drawChosen(); };

// ---- A song ----
const roomy = matchMedia('(min-width:761px) and (min-height:560px)');
const bar = el('div', { className: 'bar' }), sizes = el('div', { className: 'sizes' }), foot = $('foot');
const scroller = makeScroller($('read'), store, el, on => foot.classList.toggle('rolling', on));
const aside = el('div', { id: 'aside' }), dock = el('div', { id: 'dock', hidden: true }, aside); // stays in place from song to song, so the recording isn't lost
const player = makePlayer(el, jump => {
  const b = $('listen'); if (b) b.hidden = player.busy; scroller.measure();
  // On a phone the player covers half the screen, so bring the words up to it.
  if (jump && !roomy.matches && getComputedStyle(dock).position === 'sticky') $('read').scrollTop += Math.max(0, $('lyrics').getBoundingClientRect().top - dock.getBoundingClientRect().bottom - 8);
}, () => Promise.reject(new Error('no recordings here'))); // the master copy only has YouTube ones
aside.append(player.box); $('read').append(dock);
new ResizeObserver(() => { root.style.setProperty('--play', aside.offsetHeight + 'px'); if (player.busy && roomy.matches) $('list').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }); }).observe(aside);
const fill = (...kids) => { for (const x of [...$('read').children]) if (x !== dock) x.remove(); $('read').append(...kids); };
function arrange() { const t = $('title'); if (roomy.matches) { bar.replaceChildren(t, sizes); dock.prepend(bar); } else { bar.remove(); dock.after(t); if ($('script')) $('script').after(sizes); else (stick.isConnected ? stick : $('lyrics')).before(sizes); } }
roomy.addEventListener('change', () => { if (open) { arrange(); scroller.measure(); } });
const stick = el('div', { id: 'stick' }); // the letters to read in, and the arrows, always in view
const steps = makeSteps(el, $('read'), () => scroller.playing, stick); // from verse to verse in a long song
const SCRIPTS = [['lyrics', 'English'], ['tamil', 'தமிழ்'], ['sanskrit', 'संस्कृत']];
// The first line that can be read in full now, and how far down the page it is.
let landed = null; // the line the last change of letters went to. Until the page is moved it's still the one being read, so changing back and forth doesn't drift.
function reading(ps) {
  if (landed && ps[landed.line] === landed.p && Math.abs($('read').scrollTop - landed.top) < 2) return landed;
  const from = stick.getBoundingClientRect().bottom, line = ps.findIndex(p => p && p.getBoundingClientRect().top >= from);
  return line < 0 ? null : { line, y: ps[line].getBoundingClientRect().top };
}
// `stay` is the line to put where the eye already is, after changing the letters.
function show(stay) {
  if (!ix) return;
  const s = byId.get(decodeURIComponent(location.hash.replace('#song-', ''))), read = $('read');
  open = s ? s.id : null; document.body.classList.toggle('reading', !!s);
  for (const b of $('list').querySelectorAll('button')) b.dataset.id === open ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
  read.scrollTop = 0;
  if (!s) {
    scroller.open(null); player.move(null); dock.hidden = true; bar.remove();
    fill(el('div', { className: 'empty' }, el('h2', { textContent: 'The whole collection' }), 'Search by title, any line of the lyrics, or a page number, or browse by composer, deity, ragam and more in Advanced search. Songs you copy from here go to your everyday Kriti Search. Nothing else on this screen is seen by anyone but the publishers.'));
    return;
  }
  const pos = found.hits.findIndex(h => h.s.id === s.id);
  // A numbered song goes on by its number. In a folder the folder's own order counts.
  const run = at && at !== 'all' ? null : series.get(s.id);
  const step = (name, d) => el('button', { className: d < 0 ? 'step back' : 'step', ariaLabel: name + ' song', disabled: !beside(run, s, found.hits, d), onclick: () => go(beside(run, s, found.hits, d).id) }, ...(d < 0 ? ['‹'] : ['Next', ...(steps.on ? [el('span', { textContent: ' song' })] : []), ' ›']));
  const size = d => () => { const v = Math.min(36, Math.max(14, (+store.get('size') || 20) + d)); store.set('size', v); root.style.setProperty('--size', v + 'px'); };
  const facts = el('p', { className: 'facts' }), mine = groups.all.filter(g => !g.main && g.songs.has(s.id));
  for (const k of ['deity', 'ragam', 'composer', 'language']) for (const g of mine.filter(g => g.facet === k)) facts.append(el('button', { textContent: g.name, title: 'Show all songs: ' + label(g), onclick: () => pick(g, true) }), ' · ');
  facts.append([s.page && 'page ' + s.page, /^\d+$/.test(s.id) && 'song ' + s.id].filter(Boolean).join(' · '));
  // Lyrics open in the letters last chosen, or English if this song isn't written in those.
  const kinds = SCRIPTS.filter(([k]) => s[k]), want = store.get('script'), kind = kinds.some(([k]) => k === want) ? want : kinds[0]?.[0] || 'lyrics';
  const letters = kinds.length > 1 ? [el('div', { id: 'script', role: 'group', ariaLabel: 'Letters' }, ...kinds.map(([k, name]) => { const b = el('button', { textContent: name, onclick() { if (k === kind) return; const spot = reading(ps); store.set('script', k); show(spot && { line: sameLine(s[kind], s[k], spot.line), y: spot.y }); } }); b.setAttribute('aria-pressed', k === kind); return b; }))] : [];
  const lyrics = el('div', { id: 'lyrics', lang: { tamil: 'ta', sanskrit: 'sa' }[kind] || '' }), sounds = kind === 'lyrics' ? found.sounds.filter(x => x.length > 2) : [], ps = []; let first = null;
  if (verse?.id !== s.id) verse = null;
  const spot = verse && V.whereIs(s[kind], verse);
  for (const [i, l] of s[kind].split('\n').entries()) {
    if (!l.trim()) { lyrics.append(el('div', { className: 'gap' })); continue; }
    const p = el('p', {}, ...marked(l.trim(), sounds)); p.style.setProperty('--in', l.length - l.trimStart().length);
    if (/^\s*(pallavi|anupallavi|charaNam|nAmAvaLi|shlOkam|பல்லவி|அனுபல்லவி|சரணம்|நாமாவளி|ஶ்லோகம்|पल्लवि|अनुपल्लवि|चरणम्|नामावलि|श्लोकम्|\(.*kAlam\))\s*$/i.test(l)) p.className = 'part';
    lyrics.append(p); ps[i] = p; if (spot && i >= spot.from && i <= spot.to) { p.classList.add('here'); if (i === spot.from) first = p; }
    if (!spot && !first && pos >= 0 && found.hits[pos].line === l.trim()) first = p;
  }
  if (!kinds.length) lyrics.append(el('p', { textContent: `No English words could be read for this song. They may be on page ${s.page} of the PDF.` }));
  steps.open(s[kind], ps);
  sizes.replaceChildren(el('button', { textContent: 'A−', ariaLabel: 'Smaller text', onclick: size(-2) }), el('button', { textContent: 'A+', ariaLabel: 'Larger text', onclick: size(2) }));
  foot.replaceChildren(el('div', { id: 'nav' }, el('button', { id: 'back', textContent: 'Back', onclick: () => go('') }), scroller.start, scroller.bar, el('i'), step('Previous', -1), step('Next', 1)));
  const tunes = tunesOf(s); dock.hidden = false; bar.remove();
  stick.replaceChildren(...letters);
  fill(el('h2', { id: 'title', textContent: s.title }), facts, ...(run ? [el('p', { id: 'in-series', className: 'facts' }, 'Part of ', el('button', { textContent: run.name, title: 'Show all of them', onclick: () => pick(groups.byKey.get(run.key), true) }), `, ${count(run.songs.length, 'song')}`)] : []), ...(tunes.length ? [el('button', { id: 'listen', className: 'listen', textContent: '🎧 Listen to this song', hidden: player.busy, onclick: () => player.open(s) })] : []), ...(hasVideo(s) ? [el('a', { className: 'watch', href: s.video, target: '_blank', rel: 'noopener', textContent: (tunes.length ? 'Open in' : '🎧 Listen on') + ' YouTube' })] : []), el('div', { className: 'own' }, el('span', { id: 'marks' }), el('button', { id: 'copy-one', textContent: 'Copy to Kriti Search', onclick: () => openCopy([s]) })), ...(letters.length || steps.on ? [stick] : []), lyrics);
  arrange(); drawMarks();
  const cats = mine.filter(g => g.facet === 'category' || g.facet === 'album');
  if (cats.length) read.append(el('div', { className: 'gap' }), el('p', { className: 'facts', textContent: 'Found in' }), el('div', { className: 'cats' }, ...cats.map(g => el('button', { textContent: g.name, onclick: () => pick(g, true) }))));
  scroller.open(s.id); player.move(s);
  steps.put();
  if (stay && ps[stay.line]) {
    const p = ps[stay.line]; read.scrollTop += p.getBoundingClientRect().top - stay.y; p.classList.add('same');
    landed = { p, line: stay.line, y: stay.y, top: read.scrollTop };
    $('script').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  } else if (first) { if (spot && steps.on) steps.jump(verse.n); else { if (spot) first.style.scrollMarginTop = (dock.offsetHeight + (stick.isConnected ? stick.offsetHeight : 0) + 12) + 'px'; first.scrollIntoView({ block: spot ? 'start' : 'center' }); } }
}

// ---- Copying into the everyday app ----
let job = null; // the songs being copied, and what the everyday app said
const copySay = t => { $('copy-say').textContent = t; };
// With `then`, only the password is asked for, and `then` follows. With `folder`, the songs go as a folder that only publishers see.
function openCopy(songs, then, folder) {
  job = { songs, then, folder }; $('copy-title').textContent = then ? 'Compare with Kriti Search' : folder ? `Send “${folder.name}” to Kriti Search` : 'Copy to Kriti Search'; $('take-back').hidden = true; $('plan').replaceChildren(); $('copy-yes').hidden = true; copySay('');
  $('copy-pass').hidden = !!state.everyday; $('everyday-pass').value = '';
  $('copy').showModal(); if (state.everyday) check(); else $('everyday-pass').focus();
}
$('copy-pass').onsubmit = async e => {
  e.preventDefault(); const pass = $('everyday-pass').value.trim(); if (!pass) return;
  $('copy-pass').querySelector('.main').disabled = true;
  if (await check(pass)) { state.everyday = pass; await keep(); $('copy-pass').hidden = true; $('everyday-pass').value = ''; if (job.then) { $('copy').close(); job.then(); } }
  $('copy-pass').querySelector('.main').disabled = false;
};
async function everydayNow(pass) {
  const r = await getEveryday(pass);
  if (!r.book) throw Object.assign(new Error('no book'), { friendly: 'Your everyday Kriti Search has no published songbook yet. Publish that first.' });
  return r;
}
async function check(pass = state.everyday) {
  const mine = job; copySay('Looking at what Kriti Search has now…');
  try {
    const r = await everydayNow(pass); if (mine.then) { copySay(''); return job === mine && $('copy').open; }
    // Without these two, members could see the songs.
    const no = !mine.folder ? '' : !r.hides ? 'Kriti Search needs its new Google script first, so that folders can be hidden from members. Nothing was sent.'
      : r.sees === 'all' ? 'In Kriti Search, members can see the whole book, so they would find these songs by searching. Choose “Only the songs in my folders” in its Members page first. Nothing was sent.' : '';
    const p = no ? { fresh: [], had: [], alike: [] } : await C.plan(mine.songs, r.book.songs);
    if (job !== mine || !$('copy').open) return true;
    Object.assign(mine, { ...p, sees: r.sees, had: p.had, known: new Set(r.book.songs.map(s => s.id)), yes: new Set([...p.fresh, ...(mine.folder ? p.alike : [])].map(x => x.song.id)), there: mine.folder && C.folderThere(r.lists, mine.folder) }); copySay(no);
    if (no) $('copy-yes').hidden = true; else drawPlan();
    if (mine.there) { $('take-back').hidden = false; $('take-back').disabled = false; delete $('take-back').dataset.sure; $('take-back').textContent = 'Remove it from Kriti Search'; }
    return true;
  } catch (e) {
    console.error(e); if (job !== mine) return false;
    if (e.code === 'wrong-code' && state.everyday) { state.everyday = ''; await keep(); $('copy-pass').hidden = false; }
    copySay(e.friendly || 'That didn’t work. Please try again.'); return false;
  }
}
function drawPlan() {
  const { fresh, had, alike, yes, folder, there } = job;
  const row = (x, tick) => {
    const text = el('span', {}, x.song.title, el('small', { textContent: [x.song.composer, x.song.language, x.song.page && 'p. ' + x.song.page].filter(Boolean).join(' · ') }), ...(x.there && !tick ? [el('small', { textContent: 'There as: ' + x.there.title })] : x.there && alike.includes(x) ? [el('small', { textContent: 'Looks like: ' + x.there.title })] : []));
    return el('li', {}, tick ? el('label', { className: 'tick' }, el('input', { type: 'checkbox', checked: yes.has(x.song.id), onchange(e) { e.target.checked ? yes.add(x.song.id) : yes.delete(x.song.id); drawYes(); } }), text) : text);
  };
  const part = (name, list, tick, note) => list.length ? [el('details', { open: list.length === 1 }, el('summary', { textContent: `${name}: ${list.length.toLocaleString()}` }), ...(note ? [el('p', { className: 'small', textContent: note })] : []), el('ul', {}, ...list.map(x => row(x, tick))))] : [];
  $('plan').replaceChildren(...(folder ? [el('p', { textContent: !there ? 'Only publishers will see this folder. They can show it to members from Kriti Search.' : there.hidden ? 'This folder is in Kriti Search, where only publishers see it.' : 'This folder is in Kriti Search, and members can see it.' })] : []), ...part('New to Kriti Search', fresh, true), ...part('Look like ones you have', alike, true, 'These share many words with a song that is already there, so they may be another version. ' + (folder ? 'Untick any you don’t want to send.' : 'Tick any you want as well.')), ...part(folder ? 'Already there, so the folder uses those' : 'Already there, so left out', had, false));
  drawYes();
}
// What the folder is to hold, by the numbers the everyday app knows the songs by.
function folderSongs(j) {
  const there = new Map(j.had.map(x => [x.song.id, x.there]));
  return j.songs.map(s => there.get(s.id) || j.yes.has(s.id) && C.toCustom(s)).filter(Boolean).map(s => ({ id: s.id, title: s.title }));
}
function drawYes() {
  // A folder can be there without its songs, if the connection dropped while it was being sent.
  const has = new Set(job.there?.songs?.map(s => s.id).filter(id => job.known.has(id))), n = job.n = job.folder ? new Set(folderSongs(job).map(s => s.id).filter(id => !has.has(id))).size : job.yes.size, b = $('copy-yes'); delete b.dataset.sure; b.hidden = false; b.disabled = !n;
  if (job.folder) b.textContent = job.there ? n ? `Add ${count(n, 'new song')} to it` : 'Nothing new to send' : `Send ${count(n, 'song')}`;
  else b.textContent = n ? `Copy ${count(n, 'song')}` : 'Nothing to copy';
}
$('copy-yes').onclick = async () => {
  const b = $('copy-yes'), mine = job;
  if (mine.folder) return sendFolder(b, mine);
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = mine.sees === 'all' ? 'Tap again: every member will see them' : 'Tap again to add them'; return; }
  b.disabled = true; for (const i of $('plan').querySelectorAll('input')) i.disabled = true; busy = true; copySay('Copying…');
  try {
    const r = await everydayNow(state.everyday), now = r.book, songs = mine.songs.filter(s => mine.yes.has(s.id)), out = C.add(now.songs, songs), ids = Object.keys(out.stamps);
    if (ids.length) {
      const send = putEveryday(state.everyday, { edition: now.edition, scripts: now.scripts || '', name: now.name, songs: out.songs });
      // Noted before the answer comes, so a copy can be undone even if the connection drops just then.
      state.copies.unshift({ at: Date.now(), name: songs.length === 1 ? songs[0].title : `${count(ids.length, 'song')}, from ${songs[0].title}`, stamps: out.stamps }); state.copies.length = Math.min(state.copies.length, 30); await keep();
      await send;
    }
    $('plan').replaceChildren(); b.hidden = true; choosing = false; chosen.clear(); extras = null; update();
    copySay(`${count(ids.length, 'song')} added to Kriti Search, under Custom songs. ${r.sees === 'all' ? 'Members can see them now.' : 'Members will see them once you put them in a folder there.'} To take this back, open the menu here.`);
  } catch (e) {
    console.error(e); copySay(e.code === 'offline' ? 'The connection dropped, so the songs may or may not have been added. Close this and try again: any that got there will show as already there.' : e.friendly || 'That didn’t work. Please try again.');
    b.disabled = false; for (const i of $('plan').querySelectorAll('input')) i.disabled = false; drawYes();
  }
  busy = false;
};
// Folders are published whole, so a change made by someone else meanwhile is read again and added to.
async function publishFolders(make) {
  for (let tries = 0; ; tries++) {
    const r = await everydayNow(state.everyday); if (!r.hides || r.sees === 'all') throw Object.assign(new Error('visible'), { friendly: 'Kriti Search was changed a moment ago. Close this and try again.' });
    try { const out = make(r); await putLists(state.everyday, r.listsVersion || 0, out.lists); return { r, out }; } catch (e) { if (e.code !== 'changed' || tries > 2) throw e; }
  }
}
const send = book => putEveryday(state.everyday, { edition: book.edition, scripts: book.scripts || '', name: book.name, songs: book.songs });
const dropped = 'The connection dropped, so it may not be finished. Close this and try again: nothing is added twice.';
async function folderJob(buttons, doing, f) {
  for (const b of buttons) b.disabled = true; for (const i of $('plan').querySelectorAll('input')) i.disabled = true; busy = true; copySay(doing);
  try { const done = await f(); $('plan').replaceChildren(); for (const b of buttons) b.hidden = true; extras = null; update(); copySay(done); }
  catch (e) { console.error(e); copySay(e.code === 'offline' ? dropped : e.friendly || 'That didn’t work. Please try again.'); for (const b of buttons) b.hidden = true; }
  busy = false;
}
function sendFolder(b, mine) {
  const shown = mine.there && !mine.there.hidden;
  if (shown && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again: members will see them'; return; }
  return folderJob([b, $('take-back')], 'Sending…', async () => {
    const songs = mine.songs.filter(s => mine.yes.has(s.id)), stamps = now => C.add(now, songs).stamps;
    // The folder goes first. It says which songs came with it, so they can be taken back even if the connection drops just then.
    await publishFolders(r => C.putFolder(r.lists, mine.folder, folderSongs(mine), stamps(r.book.songs), F.newId()));
    const now = (await everydayNow(state.everyday)).book, all = C.add(now.songs, songs).songs;
    if (all.length > now.songs.length) await send({ ...now, songs: all });
    return `${count(mine.n, 'song')} sent. ${shown ? 'Members can see them now.' : 'Publishers will find the folder in Kriti Search, marked 🔒.'} To take it back, open this folder here and tap Send to Kriti Search.`;
  });
}
$('take-back').onclick = e => {
  const b = e.target, mine = job;
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = mine.there.hidden ? 'Tap again to remove it for all publishers' : 'Tap again to remove it for everyone'; return; }
  return folderJob([b, $('copy-yes')], 'Removing…', async () => {
    // The songs go first, while the folder still says which ones came with it.
    const r = await everydayNow(state.everyday), out = C.takeFolder(r.book.songs, r.lists, mine.folder);
    if (out.removed) await send({ ...r.book, songs: out.songs });
    await publishFolders(r => ({ lists: (r.lists || []).filter(l => l !== C.folderThere(r.lists, mine.folder)) }));
    return `The folder is out of Kriti Search, with ${count(out.removed, 'song')}.${out.kept ? ` ${count(out.kept, 'song')} stayed, because ${out.kept === 1 ? 'it was' : 'they were'} edited or used in another folder there.` : ''}`;
  });
};
$('copy-close').onclick = () => { if (!busy) $('copy').close(); };
$('copy').addEventListener('cancel', e => { if (busy) e.preventDefault(); });
function drawLog() {
  $('copies').hidden = !state.copies.length; $('forget').hidden = !state.everyday;
  $('log').replaceChildren(...state.copies.map(c => el('li', {}, c.name, el('small', { textContent: new Date(c.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) }),
    el('button', { textContent: 'Undo this copy', onclick(e) { const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = `Tap again to take ${Object.keys(c.stamps).length === 1 ? 'it' : 'them'} out of Kriti Search`; return; } work(() => undoCopy(c)); } }))));
}
async function undoCopy(c) {
  if (!state.everyday) return 'Copy a song first, so this device knows the Kriti Search password. Then undo this.';
  say('Undoing…');
  const r = await everydayNow(state.everyday), now = r.book, out = C.undo(now.songs, c.stamps, r.lists);
  if (out.removed) await putEveryday(state.everyday, { edition: now.edition, scripts: now.scripts || '', name: now.name, songs: out.songs });
  state.copies = state.copies.filter(x => x !== c); await keep();
  return `${count(out.removed, 'song')} taken out of Kriti Search.${out.kept ? ` ${count(out.kept, 'song')} stayed, because you’ve edited ${out.kept === 1 ? 'it' : 'them'} or put ${out.kept === 1 ? 'it' : 'them'} in a folder there.` : ''}`;
}

// ---- The collection and the menu ----
function useBook(b) {
  let v = {}; if (!book) try { v = JSON.parse(sessionStorage.getItem('master-view')) || {}; } catch {}
  ix = prepare(b.songs); byId = new Map(b.songs.map(s => [s.id, s])); groups = makeGroups(b.songs); series = makeSeries(b.songs);
  ix.sorted = b.songs.map(s => [s.title.toLowerCase(), s]).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([, s]) => ({ s, line: '' }));
  extras = null; picks = (book ? picks : v.picks || []).filter(k => groups.byKey.has(k));
  if (!book) { facet = v.facet in FACETS ? v.facet : null; at = v.at || null; $('q').value ||= v.q || ''; }
  book = b; update(); show();
}
const say = (text, part) => { $('say').textContent = text; $('bar').hidden = part === undefined; if (part !== undefined) $('bar').value = part; };
const nothing = text => { $('count').textContent = text; };
const contents = () => `${count(book.songs.length, 'song')} from ${book.edition || book.name}, ${(groups.byKey.get(AUDIO)?.songs.size || 0).toLocaleString()} with YouTube links, ${book.songs.filter(s => s.tamil || s.sanskrit).length.toLocaleString()} in Tamil or Sanskrit letters`;
function openMenu() {
  const inside = !!state.pass, mine = book?.from === 'pdf';
  $('join').hidden = inside || !ready; $('inside').hidden = !inside; $('book-title').textContent = inside ? 'Menu' : 'Sign in';
  $('have').textContent = !ready ? 'This app isn’t connected to its Google script yet. See the README.' : !inside ? 'This is the private master copy, for publishers only. Members: your songs are in Kriti Search.'
    : mine ? `Saved only on this device: ${contents()}. Other devices don’t have it yet. Tap Publish to save it to the server.` : book ? `The published collection: ${contents()}. It works offline.` : 'No collection has been published yet. Choose the master PDF to start.';
  $('publish').hidden = $('drop').hidden = !mine; $('check').hidden = mine; $('pick-text').textContent = book ? 'Choose a newer master PDF' : 'Choose the master PDF';
  const left = Object.keys(state.unsent).length;
  $('only-here').hidden = !inside || !(state.alone || left); $('only-here').textContent = state.alone ? 'Bookmarks and folders are only on this device for now. To have them on your other devices too, copy the newer master script into your Google project and deploy a new version.' : 'Some changes to your bookmarks and folders haven’t been saved to Google yet. They will be when you’re next online.';
  drawLog(); if (!busy) say('');
  if (!$('book').open) { $('book').showModal(); $('book').scrollTop = 0; }
}
async function work(f) { // one job at a time
  if (busy) return;
  busy = true; const all = $('book').querySelectorAll('button:not(#close),input'); for (const b of all) b.disabled = true;
  let done; try { done = await f(); } catch (e) { console.error(e); done = e.friendly || 'That didn’t work. Please try again.'; }
  for (const b of all) b.disabled = false; busy = false;
  if ($('book').open) openMenu(); say(done || '');
}
async function refresh(pass, quietly) {
  const r = await getCollection(pass, book?.from === 'google' ? state.version : -1, p => quietly || say('Getting the collection…', p));
  state.pass = pass;
  if (r.book) { const b = { ...r.book, from: 'google' }; useBook(b); await save('book', b); }
  else if (!r.version && !book) nothing('No collection has been published yet.');
  state.version = r.version; await keep(); sync(); return !!r.book;
}
// After a new password, changes that haven't been sent wait here for the next sign-in.
async function leave(wait) {
  const unsent = wait ? state.unsent : {};
  player.close(); await clearAll(); state = { pass: '', version: 0, everyday: '', copies: [], shelf: { ...unsent }, unsent }; if (wait) await keep();
  at = null; book = ix = extras = null; byId = new Map(); picks = []; facet = null; choosing = false; chosen.clear(); found = { hits: [], sounds: [] }; $('q').value = '';
  try { sessionStorage.removeItem('master-view'); } catch {}
  fill(); dock.hidden = true; for (const id of ['list', 'picks', 'also', 'foot', 'next']) $(id).replaceChildren(); for (const id of ['picks', 'also', 'chosen', 'tabs', 'next']) $(id).hidden = true;
  scroller.open(null); document.body.classList.remove('reading'); nothing('Signed out.'); history.replaceState(null, '', location.pathname);
}
$('join').onsubmit = e => { e.preventDefault(); const pass = $('pass').value.trim(); if (!pass) return; work(async () => { say('Opening…'); await refresh(pass); $('pass').value = ''; tabs?.postMessage('in'); if (book) $('book').close(); return ''; }); };
$('show-pass').onchange = e => { $('pass').type = e.target.checked ? 'text' : 'password'; };
$('file').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  work(async () => {
    say('Reading the PDF. A big one takes a few minutes, so keep this screen open…', 0);
    const r = await convert(await f.arrayBuffer(), f.name, p => say('Reading the PDF. Keep this screen open…', typeof p === 'number' ? p : 0));
    const b = { ...r, from: 'pdf' }, blank = b.songs.filter(s => !/[a-z]/i.test(s.lyrics)).length; useBook(b);
    const kept = await save('book', b);
    return `Read ${count(b.songs.length, 'song')}${blank ? `. No English words could be read in ${count(blank, 'song')}` : ''}. Close this and look at a few, then come back. It’s only on this device until you tap Publish, which saves it to the server.${kept ? '' : ' This device has no room to keep them, so publish before you leave.'}`;
  });
};
// For a PDF whose Tamil or Sanskrit comes out wrong: pictures of its letters, to be sent to whoever looks after the app.
$('letters').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  work(async () => {
    say('Looking at the letters. This takes a few minutes, so keep this screen open…', 0);
    const { letterFile } = await import('./letters.js'), text = await letterFile(await f.arrayBuffer(), p => say('Looking at the letters. Keep this screen open…', p)), a = $('letters-save');
    if (a.href) URL.revokeObjectURL(a.href); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = 'letter-check.txt'; a.hidden = false;
    return 'Done. Tap “Save the letter check file”, then send that file. Your collection hasn’t changed.';
  });
};
$('publish').onclick = () => work(async () => {
  say('Publishing. Keep this screen open…', 0);
  const { from, ...b } = book; state.version = await putCollection(state.pass, b, p => say('Publishing. Keep this screen open…', p));
  book.from = 'google'; await save('book', book); await keep();
  return `Published and saved to the server. Anyone with the master password can now open these ${count(book.songs.length, 'song')}.`;
});
$('drop').onclick = () => work(async () => {
  say('Getting the published one…'); const r = await getCollection(state.pass, -1, p => say('Getting the published one…', p));
  if (!r.book) { const keepIt = state; await leave(); state = keepIt; await keep(); nothing('No collection has been published yet.'); return 'Thrown away. Nothing has been published yet.'; }
  const b = { ...r.book, from: 'google' }; useBook(b); await save('book', b); state.version = r.version; await keep(); return 'This device has the published collection again.';
});
$('check').onclick = () => work(async () => { say('Checking…'); return await refresh(state.pass) ? 'Updated.' : 'You have the newest collection.'; });
$('forget').onclick = () => work(async () => { state.everyday = ''; await keep(); return 'Forgotten. You’ll be asked for it the next time you copy.'; });
$('leave').onclick = e => { const b = e.target, text = 'Sign out and clear this device'; if (Object.keys(state.unsent).length && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again: changes to folders on this device will be lost'; return; } delete b.dataset.sure; b.textContent = text; work(async () => { await leave(); tabs?.postMessage('out'); return 'Signed out. The collection is no longer on this device.'; }); };
$('update').onclick = openMenu; $('close').onclick = () => $('book').close();

// ---- Controls ----
for (const [k, name] of Object.entries(FACETS)) { const b = el('button', { textContent: name, onclick() { facet = facet === k ? null : k; at = null; $('q').value = ''; go(''); update(); } }); b.dataset.facet = k; $('tabs').append(b); }
// The songs with a recording have a button of their own, always there.
$('tabs').append(el('button', { id: 'with-audio', textContent: '🎧 Songs with audio' }));
$('with-audio').onclick = () => {
  if (picks.includes(AUDIO)) { picks = picks.filter(k => k !== AUDIO); return update(); }
  const g = groups?.byKey.get(AUDIO); if (g) return pick(g);
  at = facet = null; update(); nothing(book?.from === 'pdf' ? 'This device is showing its own copy of the PDF, which has no YouTube links and was never published. Tap ☰, then “Use the published collection instead”.'
    : 'The published collection has no YouTube links yet. On the device that has them, tap ☰ and publish. Or choose the master PDF again here, then publish.');
};
let typing; // it is a big collection, so it is searched once the typing pauses
$('q').addEventListener('input', () => { clearTimeout(typing); exact = false; at = null; $('clear').hidden = !$('q').value; typing = setTimeout(update, 180); });
$('q').addEventListener('keydown', e => { if (e.key !== 'Enter') return; clearTimeout(typing); update(); if (facet) { $('list').querySelector('button')?.click(); return; } if (found.hits[0] && !choosing) openHit(found.hits[0]); e.target.blur(); });
$('clear').onclick = () => { $('q').value = ''; at = null; exact = false; clearTimeout(typing); update(); $('q').focus(); };
$('more').onclick = () => { advanced = !advanced; at = facet = null; update(); };
$('list').onclick = e => { const b = e.target.closest('button'), d = b?.dataset; if (b?.classList.contains('star')) { const s = byId.get(b.previousElementSibling.dataset.id); change(F.set(state.shelf, F.MARKS, [s], !marked1(s.id))); stars(); drawMarks(); if (!at && !$('q').value) drawNext(''); return; } if (d?.group) pick(groups.byKey.get(d.group)); else if (d?.hit) openHit(found.hits[d.hit]); else if (d?.id) { verse = null; go(d.id); } };
$('left').addEventListener('scroll', e => { const t = e.target; if (!facet && shown < found.hits.length && t.scrollTop + t.clientHeight > t.scrollHeight - 600) more(); });
$('left').after(makeSplit(el, store, { key: 'side', name: 'Width of the song list', now: () => $('left').offsetWidth, limits: () => [300, innerWidth - 420], set: v => v ? root.style.setProperty('--side', v + 'px') : root.style.removeProperty('--side') }));
if (+store.get('size')) root.style.setProperty('--size', +store.get('size') + 'px');
addEventListener('hashchange', () => show());
// Signing out in one tab signs out the others.
const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('kriti-master') : null;
if (tabs) tabs.onmessage = e => { if (e.data === 'out' ? state.pass : !state.pass) location.reload(); };
// The iPhone keyboard: put the page back after it, and fit open windows into the space it leaves.
const view = window.visualViewport, fit = () => { root.style.setProperty('--vt', Math.max(0, view.offsetTop) + 'px'); root.style.setProperty('--vh', view.height + 'px'); };
if (view) { view.addEventListener('resize', fit); view.addEventListener('scroll', fit); fit(); }
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input,textarea,select')) scrollTo(0, 0); }, 60));

// ---- Starting ----
state = { ...state, ...await load('state') };
const saved = state.pass && await load('book');
if (saved) useBook(saved); else if (!state.pass) { nothing('Sign in to open the master copy.'); openMenu(); }
// Quietly looks for a newer collection. A changed password shuts this device out and clears it; being offline doesn't.
let looked = 0;
async function look() {
  if (!ready || !state.pass || busy || book?.from === 'pdf' || choosing || scroller.playing || player.playing || document.querySelector('dialog[open]') || Date.now() - looked < 60000) return;
  looked = Date.now();
  try { await refresh(state.pass, true); }
  catch (e) { if (e.code === 'wrong-code') { await leave(true); openMenu(); say('The master password has changed. Type the new one.'); } else if (!book) nothing('Couldn’t get the collection. Check your connection, then tap ☰ and check again.'); }
}
if (state.pass && !saved) nothing('Opening the collection…');
look(); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
// New versions of the app.
const reload = () => location.reload(); $('newer').onclick = reload;
$('fresh').onclick = () => work(async () => { say('Getting the latest version…'); await (await navigator.serviceWorker?.getRegistration())?.update().catch(() => {}); reload(); return 'Reloading…'; });
if ('serviceWorker' in navigator) {
  const had = navigator.serviceWorker.controller?.scriptURL === new URL('./sw.js', location).href; // not another link's
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) $('newer').hidden = false; });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
}
