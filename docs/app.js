import { prepare, mark, words, sound } from './search.js';
import { makeSplit } from './split.js';
import { draggable } from './drag.js';
import { makePlayer, tunesOf, tuneAt } from './player.js';
import { makeGroups, findGroups, inOrder, FACETS, hasVideo, hasAudio, withAudio } from './groups.js';
import { makeSeries, beside } from './series.js';
import * as V from './verses.js';
import { makeSteps } from './steps.js';
import { sameLine } from './lines.js';
import { makeScroller } from './scroll.js';
import { makeShruthi } from './shruthi.js';
import * as W from './who.js';
import { compare, choose, asNew, fill, missing, take } from './compare.js';
import { closest, SAME, CLOSE } from './similar.js';
import { place as country, stateName } from './places.js';
import { loadBook, saveBook, dropBook, loadState, saveState, convert, addScripts, loadAudio, saveAudio, dropAudio } from './book.js';
import * as group from './group.js';
import { PUB, TAB } from './where.js';
import { poster } from './qr.js';
import * as L from './lists.js';
import * as own from './own.js';
import * as E from './edits.js';
const $ = id => document.getElementById(id), root = document.documentElement;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
let series = new Map(); // from a song's id to the numbered songs it belongs with
let groups, ix, byId, titlesOnly = '', found = { hits: [], sounds: [] }, shown = 0, open = null;
let picks = [], facet = null; // chosen group keys, and the browse list that is open ('lists' for song lists)
let advanced = false; // whether the browse buttons are showing
let listId = null, target = null; // the song list being viewed, and the one songs are being added to
let state = { lists: [], removed: [], group: null }; // kept on this device

const marked = (text, sounds) => mark(text, sounds).map(p => p.on ? el('mark', { textContent: p.t }) : p.t);

// Before the title of a song that has a recording.
const ear = s => s && withAudio(s) ? [el('i', { className: 'ear', role: 'img', ariaLabel: 'Has audio', textContent: '🎧' })] : [];
function more() {
  const frag = document.createDocumentFragment();
  for (const [i, h] of found.hits.slice(shown, shown + 60).entries()) {
    if (found.heads?.[shown + i]) frag.append(el('li', { className: 'head', textContent: found.heads[shown + i] }));
    const b = el('button', {}, el('b', {}, ...ear(h.s), ...marked(h.s.title, found.sounds)));
    b.dataset.id = h.s.id;
    if (h.s.id === open) b.setAttribute('aria-current', 'true');
    if (h.verse) b.dataset.hit = shown + i;
    if (h.line) b.append(el('span', { className: 'ln' }, ...(h.verse ? [el('b', { textContent: V.verseName(h.verse) }), h.line] : marked(h.line, found.sounds))));
    b.append(el('span', { textContent: [h.s.deity, h.s.ragam, place(h.s)].filter(Boolean).join(' · ') }));
    frag.append(target ? el('li', { className: 'row' }, b, addButton(h.s)) : mayAdd() ? el('li', { className: 'row' }, b, starButton(h.s)) : el('li', {}, b));
  }
  shown += 60; $('list').append(frag);
}
const place = s => s.page ? 'p. ' + s.page : s.mine ? 'custom song' : 'song ' + s.id;
const chosen = () => picks.map(k => groups.byKey.get(k));
const count = (n, one, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const label = g => g.facet === 'series' || /^main:(youtube|custom|edited)$/.test(g.key) ? g.name : `${FACETS[g.facet]}: ${g.name}`;
function pick(g, alone) {
  if (facet === g.facet) listAt = { key: g.key, q: $('q').value, top: $('left').scrollTop };
  picks = [...(alone ? [] : picks.filter(k => groups.byKey.get(k).facet !== g.facet)), g.key];
  facet = listId = null; advanced = false; $('q').value = ''; update(); go('');
}
function update() {
  if (!ix) return;
  const q = $('q').value;
  $('clear').hidden = !q;
  const goal = mayAdd() && target && getList(target);
  if (!goal) target = null;
  $('adding').hidden = !goal;
  if (goal) $('adding').replaceChildren(el('span', { textContent: `Adding to ${goal.name}: ${count(goal.songs.length, 'song')}` }), el('button', { textContent: 'Done', onclick() { openList(goal.id); } }));
  if (facet) advanced = facet !== 'lists';
  drawUnsaved();
  $('tabs').hidden = !advanced; $('more').setAttribute('aria-expanded', advanced); $('more').textContent = advanced ? 'Close advanced search' : 'Advanced search';
  $('lists').setAttribute('aria-pressed', facet === 'lists');
  // The opening screen starts with the folders. A long list of them is kept short, so the songs aren't pushed away.
  const { coming, past } = L.sorted(state.lists), all = !q && !picks.length && !facet && !target ? [...coming, ...past] : [], few = all.length > 6 ? all.slice(0, 5) : all;
  $('next').hidden = !all.length;
  $('next').replaceChildren(...few.map(l => folder(l, () => openList(l.id))), ...(few.length < all.length ? [el('button', { className: 'all', textContent: `Show all ${all.length} folders`, onclick: () => $('lists').click() })] : []));
  for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.group ? picks.includes(b.dataset.group) : b.dataset.facet === facet);
  for (const b of $('tabs').querySelectorAll('[data-group]')) b.hidden = !groups.byKey.has(b.dataset.group);
  $('tabs').querySelector('[data-facet=series]').hidden = !groups.all.some(g => g.facet === 'series');
  $('q').placeholder = facet && facet !== 'lists' ? `Find a ${FACETS[facet].toLowerCase()}` : 'Title, lyrics or page number';
  $('picks').hidden = !picks.length;
  $('picks').replaceChildren(...backTo(), ...chosen().map(g => el('button', { textContent: label(g) + ' ×', ariaLabel: 'Remove ' + label(g), onclick() { picks = picks.filter(k => k !== g.key); update(); } })));
  $('list').replaceChildren(); $('left').scrollTop = 0;
  facet === 'lists' ? showLists() : facet ? browse(q) : results(q);
  try { sessionStorage.setItem(TAB + '-view', JSON.stringify({ q, picks, facet, listId, target })); } catch {}
}
// ---- Song lists ----
const getList = id => state.lists.find(l => l.id === id);
const publisher = () => state.group?.role === 'publisher';
const mayAdd = () => !group.ready || publisher(); // members only read the folders, whatever is on this device
const waiting = () => state.removed.length + state.lists.filter(l => l.dirty).length;
const member = () => state.group?.role === 'user';
const counted = () => state.group?.counts === 'all'; // the script can keep names
const tabs = 'BroadcastChannel' in window ? new BroadcastChannel(PUB ? 'kriti-publisher' : 'kriti-sign-in') : null; // the app's other open tabs
const folders = () => JSON.stringify([state.lists, state.removed, state.drafts]);
let told = '';
const keep = async () => {
  nameMenu(); drawCode(); const now = folders(); await saveState(state);
  if (now !== told) { told = now; tabs?.postMessage('folders'); }
};
// Members only have About, so their button says so. The publisher gets a menu.
const nameMenu = () => { const t = member() ? 'About' : group.ready && !state.group ? 'Sign in' : '☰', b = $('update'); b.textContent = t; b.classList.toggle('burger', t === '☰'); t === '☰' ? b.setAttribute('aria-label', 'Menu') : b.removeAttribute('aria-label'); };
// A list of songs is shown as a folder. It may be for a day, or have no date.
const folder = (l, onclick = null) => el('button', { className: 'folder', onclick }, el('i', { textContent: l.hidden ? '🔒' : '📁', ariaHidden: 'true' }), el('span', {}, el('b', { textContent: l.name }), el('small', { textContent: [l.date && L.day(l.date), count(l.songs.length, 'song'), status(l)].filter(Boolean).join(' · ') })));
function openList(id) { facet = 'lists'; listId = id; target = null; $('q').value = ''; update(); go(''); }
// Syncing replaces the folders with fresh copies, so always change the current one, not the copy a button or form was opened with.
function change(l, f) {
  if (!mayAdd()) return;
  let now = getList(l.id);
  if (!now) state.lists.push(now = l);
  if (!now.dirty && now.rev) now.was = L.before(now);
  f(now); now.dirty = true; keep(); update();
}
function toggle(l, s) {
  change(l, l => { const i = l.songs.findIndex(x => x.id === s.id); if (i < 0) l.songs.push({ id: s.id, title: s.title }); else l.songs.splice(i, 1); });
}
// Redraws the list without losing the place in it.
function inPlace(f) { const top = $('left').scrollTop, n = shown; f(); while (shown < n && shown < found.hits.length) more(); $('left').scrollTop = top; }
function addButton(s) {
  const l = getList(target), on = l.songs.some(x => x.id === s.id);
  const b = el('button', { className: 'add', textContent: on ? 'Added' : 'Add', ariaLabel: `${on ? 'Remove' : 'Add'} ${s.title}`, onclick: () => inPlace(() => toggle(l, s)) });
  b.setAttribute('aria-pressed', on);
  return b;
}
// ---- The star: puts a song in any folder, so a folder can also be someone's list of bookmarks ----
let starred = null; // the song whose folders are being chosen
const eventsOf = s => state.lists.filter(l => l.songs.some(x => x.id === s.id));
function starButton(s) {
  const on = eventsOf(s).length;
  return el('button', { className: on ? 'star on' : 'star', textContent: on ? '★' : '☆', ariaLabel: `${on ? `In ${count(on, 'folder')}. Change folders` : 'Add to a folder'}: ${s.title}`, onclick: () => openStar(s) });
}
function openStar(s) { starred = s; $('star-title').textContent = s.title; drawStar(); $('star').showModal(); $('star').scrollTop = 0; }
function drawStar(trouble) {
  const { coming, past } = L.sorted(state.lists), all = [...coming, ...past];
  $('star-say').textContent = trouble || (publisher() && waiting() ? 'Your changes are saved only on this device. Publish when you’re done, to save them to the server.' : all.length ? 'Tap a folder to add this song, or to take it out.' : 'You have no folders yet. Make one below, such as “My bookmarks”.');
  $('star-lists').replaceChildren(...all.map(l => {
    const on = l.songs.some(x => x.id === starred.id);
    const b = el('button', { type: 'button', onclick() { inPlace(() => toggle(l, starred)); drawStar(); show(); [...$('star-lists').querySelectorAll('button')][all.indexOf(l)]?.focus(); } },
      el('i', { textContent: on ? '★' : '☆', ariaHidden: 'true' }), el('span', {}, el('b', { textContent: l.name }), el('small', { textContent: [l.date && L.day(l.date), count(l.songs.length, 'song'), status(l)].filter(Boolean).join(' · ') })));
    b.setAttribute('aria-pressed', on);
    return el('li', {}, b);
  }));
  const n = waiting(), p = $('star-publish');
  p.hidden = !(publisher() && n); p.disabled = publishing; p.textContent = publishing ? 'Saving to the server…' : 'Publish to save to the server';
}
$('star-publish').onclick = async () => { const done = publishLists(); drawStar(); const trouble = await done; if ($('star').open) { drawStar(trouble || 'Published. Saved to the server.'); show(); } };
$('star-new').onclick = () => editList();
$('star-close').onclick = () => $('star').close();
const mayHide = () => publisher() && !!state.group.hides; // once the group's script knows about hidden folders
function status(l) { return [l.hidden && 'publishers only', l.dirty && 'only on this device'].filter(Boolean).join(' · '); }
// Says, above the songs, what is only on this device, with the buttons to save it to the server or drop it.
let notice = '';
function drawUnsaved() {
  const n = waiting(), what = unsent().join(' and '), box = $('unsaved');
  box.hidden = !(what || notice || publishing); if (box.hidden) return;
  if (publishing) return box.replaceChildren(el('p', { textContent: 'Saving to the server…' }));
  const go = el('button', { className: 'main', textContent: n ? 'Publish' : 'See the new book', onclick: () => n ? publishLists() : openBook('songs') });
  box.replaceChildren(...(notice ? [el('p', { textContent: notice })] : []), ...(what ? [el('p', {}, el('b', { textContent: 'Saved only on this device: ' }), `${what}. ${n ? 'Tap Publish to save to the server.' : 'Publish it to save it to the server.'}`),
    el('div', {}, go, el('button', { textContent: 'Discard', ariaLabel: 'Discard what is only on this device', onclick: discardHere }))] : []));
}
function tell(text, ms) { notice = text; drawUnsaved(); if (ms) setTimeout(() => { if (notice === text) { notice = ''; drawUnsaved(); } }, ms); }
function showLists() {
  $('also').hidden = true; found = { hits: [], sounds: [] };
  const l = listId && getList(listId);
  if (l) return showList(l);
  listId = null;
  const { coming, past } = L.sorted(state.lists);
  $('count').replaceChildren(el('span', { textContent: state.lists.length ? count(state.lists.length, 'folder') : 'No folders yet.' }));
  const row = l => { const b = folder(l); b.dataset.list = l.id; return el('li', {}, b); };
  if (mayAdd()) $('list').append(el('li', {}, el('button', { className: 'new', textContent: '+ New folder', onclick: () => editList() })), ...(book ? [el('li', {}, el('button', { className: 'new', textContent: '+ New custom song', onclick: () => editSong() }))] : []));
  $('list').append(...coming.map(row));
  if (publisher() && state.group.sees === 'lists') $('list').prepend(el('li', { className: 'hint', textContent: state.lists.some(l => l.hidden) ? 'Members can see only the songs in your published folders, and nothing in those marked 🔒.' : 'Members can see only the songs in your published folders.' }));
  if (past.length) $('list').append(el('li', { className: 'head', textContent: 'Past dates' }), ...past.map(row));
}
let nudged = null; // the song in a folder whose arrows are showing
function showList(l) {
  const edit = mayAdd(), have = l.songs.map(s => byId.get(s.id)).filter(Boolean);
  found = { hits: have.map(s => ({ s, line: '' })), sounds: [] };
  const acts = el('div', { className: 'acts' });
  if (edit) acts.append(el('button', { textContent: 'Add songs', onclick() { target = l.id; facet = null; listId = null; picks = []; update(); go(''); $('q').focus(); } }), el('button', { textContent: 'Name and date', onclick: () => editList(l) }));
  if (mayHide()) acts.append(el('button', { textContent: l.hidden ? 'Show to members' : 'Hide from members', onclick: () => change(l, l => { l.hidden = l.hidden ? '' : true; }) }));
  if (edit) acts.append(el('button', { textContent: 'Copy as message', async onclick(e) {
    const text = L.asText({ ...l, songs: l.songs.map(s => ({ ...s, page: byId.get(s.id)?.page })) }, group.appLink());
    try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Couldn’t copy'; }
  } }));
  if (edit) acts.append(...(mayAdd() ? [el('button', { textContent: 'Use again', onclick() { const c = { ...structuredClone(l), id: L.newId(), rev: '', was: undefined, date: '', dirty: true }; state.lists.push(c); keep(); openList(c.id); editList(c); } })] : []),
    el('button', { textContent: 'Delete', onclick(e) {
      if (e.target.dataset.sure) { const now = getList(l.id) || l; state.lists = state.lists.filter(x => x.id !== l.id); if (now.rev) state.removed.push({ id: l.id, rev: now.rev }); keep(); listId = null; update(); }
      else { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to delete'; }
    } }));
  $('count').replaceChildren(el('button', { id: 'reset', textContent: 'All folders', onclick() { listId = null; update(); } }));
  $('list').append(el('li', { className: 'listhead' }, el('h2', { textContent: l.name }), el('p', { textContent: [l.date && L.day(l.date), count(l.songs.length, 'song'), status(l)].filter(Boolean).join(' · ') }), ...(l.note ? [el('p', { textContent: l.note })] : []), ...(edit ? [acts] : [])));
  l.songs.forEach((x, i) => {
    const s = byId.get(x.id);
    const b = el('button', { disabled: !s }, el('b', {}, ...ear(s), `${i + 1}. ${s ? s.title : x.title}`), el('span', { textContent: s ? [s.deity, s.ragam, place(s)].filter(Boolean).join(' · ') : 'Not in the book on this device' }));
    if (s) b.dataset.id = s.id;
    const li = el('li', { className: 'row' }, b);
    if (edit) {
      // By id, because the folder may have been changed from elsewhere since it was drawn.
      const put = to => { const top = $('left').scrollTop; change(l, l => { const at = l.songs.findIndex(y => y.id === x.id); if (at >= 0) l.songs.splice(to, 0, ...l.songs.splice(at, 1)); }); $('left').scrollTop = top; };
      const nudge = d => { if (i + d < 0 || i + d >= l.songs.length) return; nudged = x.id; put(i + d); $('list').querySelector('.nudge .grip')?.focus({ preventScroll: true }); $('list').querySelector('.nudge')?.scrollIntoView({ block: 'nearest' }); };
      const grip = el('button', { className: 'grip', textContent: '≡', title: 'Drag to move. Tap for arrows.', ariaLabel: `Move ${s ? s.title : x.title}`, onkeydown(e) { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); nudge(d); } } });
      const arrows = () => { const on = !li.classList.contains('nudge'); for (const r of $('list').querySelectorAll('.nudge')) r.classList.remove('nudge'); li.classList.toggle('nudge', on); nudged = on ? x.id : null; };
      draggable(grip, { row: li, rows: () => [...$('list').querySelectorAll('li.row')], pane: $('left'), drop(to) { nudged = null; put(to); }, tap: arrows });
      grip.onclick = e => { if (!e.detail) arrows(); }; // from the keyboard or a screen reader
      li.append(el('div', { className: 'tools' }, el('button', { className: 'step1', textContent: '↑', ariaLabel: 'Move up', disabled: !i, onclick: () => nudge(-1) }), el('button', { className: 'step1', textContent: '↓', ariaLabel: 'Move down', disabled: i === l.songs.length - 1, onclick: () => nudge(1) }), ...(l.songs.length > 1 ? [grip] : []), el('button', { textContent: '×', ariaLabel: 'Remove from folder', onclick() { const top = $('left').scrollTop; change(l, l => { l.songs = l.songs.filter(y => y.id !== x.id); }); $('left').scrollTop = top; } })));
      if (nudged === x.id) li.classList.add('nudge');
    }
    $('list').append(li);
  });
}
let editing = null;
function editList(l) {
  editing = l || null;
  $('edit-title').textContent = l ? 'Name and date' : 'New folder';
  $('l-name').value = l?.name || ''; $('l-date').value = l?.date || ''; $('l-note').value = l?.note || '';
  $('l-shown').checked = !l?.hidden; $('l-shown').parentElement.hidden = !mayHide();
  $('edit').showModal();
}
$('edit-close').onclick = () => $('edit').close();
$('edit-form').onsubmit = e => {
  e.preventDefault();
  const v = { name: $('l-name').value.trim(), date: $('l-date').value, note: $('l-note').value.trim(), ...(mayHide() ? { hidden: $('l-shown').checked ? '' : true } : {}) };
  if (!v.name) return;
  $('edit').close();
  if (editing) change(editing, l => Object.assign(l, v));
  else {
    const s = $('star').open && starred, l = { id: L.newId(), ...v, songs: s ? [{ id: s.id, title: s.title }] : [], rev: '', dirty: true };
    state.lists.push(l); keep();
    if (s) { inPlace(update); drawStar(); show(); } else openList(l.id);
  }
};
// Everything on this device that hasn't been published: folders, and a new book.
const bookWaits = () => !!(publisher() && (fresh || book && book.from !== 'group'));
const unsent = () => publisher() ? [waiting() && count(waiting(), 'folder'), bookWaits() && 'the new book'].filter(Boolean) : [];
const discardAsk = () => `Tap again to discard ${unsent().join(' and ')}`;
// The published copies are fetched first, so nothing is lost if that fails.
async function discard() {
  if (publishing) return;
  const g = state.group, r = await group.ask('get', g.pass, { book: book?.from === 'group' ? g.bookVersion : 0, lists: 0 });
  fresh = null; state.lists = r.lists || []; state.removed = []; delete state.drafts; listId = getList(listId) ? listId : null; target = getList(target) ? target : null;
  Object.assign(g, { bookVersion: r.bookVersion, listsVersion: r.listsVersion });
  if (r.book) { const b = { ...r.book, from: 'group' }; useBook(b); await saveBook(b); } else if (book && book.from !== 'group') await noBook();
  await keep(); update();
}
async function discardHere(e) {
  const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = discardAsk(); return; }
  b.disabled = true; b.textContent = 'Discarding…';
  try { await discard(); } catch (err) { console.error(err); tell((err.friendly || 'That didn’t work. Please try again.') + ' Your changes are still here.'); }
}
let publishing = false;
async function publishLists() {
  if (publishing) return;
  publishing = true; notice = ''; let trouble = '', copied = false; update();
  try {
    const g = state.group;
    let base = g.listsVersion || 0, published = null;
    if (base) { const r = await group.ask('get', g.pass, { book: g.bookVersion }); published = r.lists || []; base = r.listsVersion; }
    for (let tries = 0; ; tries++) {
      const sent = structuredClone([state.lists, state.removed]);
      const { lists, copies } = L.combine(...sent, published || []);
      try {
        const r = await group.ask('lists', g.pass, { base, data: lists });
        Object.assign(state, L.published(state.lists, state.removed, ...sent, lists));
        g.listsVersion = r.version; await keep(); copied = copies > 0;
        break;
      } catch (err) { if (err.code !== 'changed' || tries > 2) throw err; published = err.reply.lists || []; base = err.reply.listsVersion; }
    }
  } catch (err) { console.error(err); trouble = err.friendly || 'That didn’t publish. Please try again.'; }
  publishing = false; update();
  if (copied) trouble = 'Someone else had changed the same folder, so both copies are here.';
  trouble ? tell(trouble) : tell('Published. Saved to the server.', 6000);
  return trouble;
}

function browse(q) {
  // Counts allow for the other choices already made.
  const others = chosen().filter(g => g.facet !== facet), keys = words(q).map(sound);
  const rows = groups.all.filter(g => g.facet === facet && keys.every(w => words(g.name).some(x => sound(x).includes(w))))
    .map(g => ({ g, n: others.length ? [...g.songs].filter(id => others.every(o => o.songs.has(id))).length : g.songs.size })).filter(r => r.n);
  if (facet !== 'category' && facet !== 'ragam' && facet !== 'album' && facet !== 'series') rows.sort((a, b) => b.n - a.n);
  $('also').hidden = true;
  if (q.trim()) { found = pickedFirst(V.find(ix, q), chosen()); if (found.first) found.heads = { ...found.heads, 0: chosen().length ? `Songs in ${chosen().map(g => g.name).join(' + ')}, ${found.first.toLocaleString()}` : `Songs, ${found.first.toLocaleString()}` }; }
  const songs = q.trim() && found.hits.length;
  $('count').replaceChildren(el('span', { textContent: rows.length ? count(rows.length, FACETS[facet].toLowerCase(), { category: 'categories', deity: 'deities', series: 'numbered series' }[facet]) : songs ? `No ${FACETS[facet].toLowerCase()} by that name` : 'Nothing by that name here.' }), el('button', { id: 'reset', textContent: 'Close list', onclick() { facet = null; $('q').value = ''; update(); } }));
  $('list').append(...rows.map(({ g, n }) => { const b = el('button', { className: 'val' }, el('b', { textContent: g.name }), el('span', { textContent: n.toLocaleString() })); b.dataset.group = g.key; return el('li', {}, b); }));
  if (songs) { shown = 0; more(); }
}
// Songs in everything that was picked come first, then the matches among all the other songs this person can see.
function pickedFirst(r, inside) {
  if (!inside.length) return { ...r, first: r.hits.length };
  const sets = [[], []]; for (const h of r.hits) sets[inside.every(g => g.songs.has(h.s.id)) ? 0 : 1].push(h);
  const [yes, no] = sets;
  return { ...r, first: yes.length, hits: [...yes, ...no], heads: no.length ? { [yes.length]: `In all other songs, ${no.length.toLocaleString()}` } : {} };
}
function results(q) {
  const inside = chosen();
  const { open: opened, also } = q.trim() ? findGroups(groups, q) : { open: null, also: inside.length === 1 && inside[0].parts?.length > 1 ? inside[0].parts : [] };
  const asGroup = opened && !(V.asked(q) && V.find(ix, q).verse) && titlesOnly !== q ? opened : null;
  found = q.trim() && !asGroup ? V.find(ix, q) : { hits: ix.sorted, sounds: [] };
  if (asGroup) found = { ...found, hits: found.hits.filter(h => asGroup.songs.has(h.s.id)) };
  if (inside.length) found = q.trim() ? pickedFirst(found, inside) : { ...found, hits: inOrder(found.hits.filter(h => inside.every(g => g.songs.has(h.s.id))), inside) };
  const n = found.hits.length, first = found.first ?? n;
  $('count').replaceChildren(el('span', { textContent: !ix.sorted.length ? 'No songs have been shared yet. Check again soon.' : !n ? 'No songs match. Try fewer words, or just the part you remember.' : !first ? `None in ${inside.map(g => g.name).join(' + ')}` : (asGroup ? label(asGroup) + ', ' : '') + count(first, 'song') + (found.fuzzy ? ', closest spellings' : '') }));
  if (!n && q.trim() && mayAdd()) $('count').append(el('button', { id: 'reset', textContent: 'Add a custom song', onclick: () => editSong() }));
  if (picks.includes('main:custom') && mayAdd()) $('count').append(el('button', { id: 'reset', textContent: '+ New custom song', onclick: () => editSong() }));
  if (opened) $('count').append(el('button', { id: 'reset', textContent: asGroup ? 'Search lyrics instead' : 'Show the group', onclick() { titlesOnly = asGroup ? q : ''; update(); } }));
  $('also').hidden = !also.length;
  $('also').replaceChildren(...also.map(g => el('button', { textContent: `${g.facet === 'category' ? g.name : label(g)} (${g.songs.size})`, onclick: () => pick(g) })));
  shown = 0; more();
}
const SCRIPTS = [['lyrics', 'English'], ['tamil', 'தமிழ்'], ['sanskrit', 'संस्कृत']];
const go = id => { location.hash = id ? 'song-' + id : 'songs'; };
// A search for "thiruppavai 15" has verses in its list. Opening one goes to its place in the song, and stays there when the letters are changed.
let verse = null;
function openHit(h) { verse = h.verse ? { id: h.s.id, ...h.verse } : null; if (open === h.s.id) show(); else go(h.s.id); }
// Back from one series, ragam and so on to the list it was picked from, at the same place.
let listAt = null; // where that list was
function backTo() {
  const g = groups.byKey.get(picks.at(-1)); if (!g || g.main || !FACETS[g.facet]) return [];
  return [el('button', { id: 'back-to', textContent: `‹ All ${MANY[g.facet]}`, onclick() { const was = listAt?.key === g.key ? listAt : null; picks = picks.slice(0, -1); listId = null; facet = g.facet; $('q').value = was?.q || ''; update(); go(''); if (was) $('left').scrollTop = was.top; } })];
}
const MANY = { category: 'categories', ragam: 'ragams', deity: 'deities', composer: 'composers', language: 'languages', album: 'albums', series: 'numbered series' };
const setQuery = q => { facet = listId = null; picks = []; $('q').value = q; update(); };

let scroller = null, player = null;
const roomy = matchMedia('(min-width:761px) and (min-height:560px)'); // a laptop: the note and the player sit under the song list, away from the words
let letters = null, note = null; // of the song being shown
const aside = el('div', { id: 'aside' });
const bar = el('div', { className: 'bar' }), sizes = el('div', { className: 'sizes' }); // a laptop's top line, and A− A+
const shruthi = PUB && makeShruthi(el); if (shruthi) $('more').after(shruthi.button('♪ Shruthi box')); // for publishers only
const foot = el('div', { id: 'foot' }); $('read').after(foot); // moving between songs, and auto scroll
function arrange() {
  const title = $('title');
  // On a laptop the title's line always shows, so the letters and A− A+ are in it. On a phone they are in the strip.
  if (roomy.matches) { bar.replaceChildren(title, ...(letters ? [letters] : []), sizes); dock.prepend(bar); stick.replaceChildren(); }
  else { bar.remove(); dock.after(title); stick.replaceChildren(...(letters ? [letters] : []), sizes); }
  if (roomy.matches && !steps.on) stick.remove(); else $('lyrics').before(stick);
  if (note) roomy.matches ? aside.prepend(note) : stick.before(note);
  steps.put();
}
roomy.addEventListener('change', () => { if (open) { arrange(); scroller.measure(); } });
const stick = el('div', { id: 'stick' });
const steps = makeSteps(el, $('read'), () => !!scroller?.playing, stick); // from verse to verse in a long song
const dock = el('div', { id: 'dock' }); // stays in place when a song is drawn again, so a recording plays on

// The first line that can be read in full now, and how far down the page it is.
let landed = null; // the line the last change of letters went to. Until the page is moved it's still the one being read, so changing back and forth doesn't drift.
function reading(ps) {
  if (landed && ps[landed.line] === landed.p && Math.abs($('read').scrollTop - landed.top) < 2) return landed;
  const from = (stick.isConnected ? stick : bar).getBoundingClientRect().bottom, line = ps.findIndex(p => p && p.getBoundingClientRect().top >= from);
  return line < 0 ? null : { line, y: ps[line].getBoundingClientRect().top };
}
// `stay` is the line to put where the eye already is, after changing the letters.
function show(stay) {
  if (!ix) return;
  scroller ||= makeScroller($('read'), store, el, on => foot.classList.toggle('rolling', on));
  if (!player) {
    player = makePlayer(el, jump => { const b = $('listen'); if (b) b.hidden = player.busy; scroller.measure();
      // On a phone the player covers half the screen, so bring the words up to it.
      if (jump && !roomy.matches && getComputedStyle(dock).position === 'sticky') $('read').scrollTop += Math.max(0, $('lyrics').getBoundingClientRect().top - dock.getBoundingClientRect().bottom - stick.offsetHeight - 8);
    }, getSound);
    new ResizeObserver(() => { root.style.setProperty('--play', aside.offsetHeight + 'px'); if (player.busy && roomy.matches) $('list').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }); }).observe(aside);
    aside.append(player.box);
  }
  const s = byId.get(location.hash.replace('#song-', '')), read = $('read');
  open = s ? s.id : null;
  document.body.classList.toggle('reading', !!s);
  for (const b of $('list').querySelectorAll('button')) b.dataset.id === open ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
  read.scrollTop = 0;
  if (!s) {
    askName(); player.move(null); dock.hidden = true; // hidden rather than taken away, so YouTube's player isn't lost
    scroller.open(null);
    const tries = ['krsna', 'enna solli alaithal', 'utsavam kirtanai', 'canto 10', 'pancha stuti', 'desh ragam', 'hindi songs', 'கண்ணன்', 'page 611'];
    for (const x of [...read.children]) if (x !== dock) x.remove();
    read.append(el('div', { className: 'empty' }, el('h2', { textContent: 'Spell it the way you hear it' }),
      'Search by title, any line of the lyrics, or a page number. To browse by ragam, deity, composer and more, tap Advanced search.',
      el('div', { className: 'try' }, ...tries.map(t => el('button', { textContent: t, onclick: () => setQuery(t) })))));
    return;
  }
  const at = found.hits.findIndex(h => h.s.id === s.id);
  // A numbered song goes on by its number. In a folder the folder's own order counts, and so does the list while songs are being added to one.
  const run = facet === 'lists' || target ? null : series.get(s.id);
  const step = (label, d) => el('button', { className: d < 0 ? 'step back' : 'step', ariaLabel: label + ' song', title: label + ' song', disabled: !beside(run, s, found.hits, d), onclick: () => go(beside(run, s, found.hits, d).id) }, ...(d < 0 ? ['‹'] : ['Next', ...(steps.on ? [el('span', { textContent: ' song' })] : []), ' ›']));
  const size = d => () => { const v = Math.min(36, Math.max(14, (+store.get('kirtan-size') || 20) + d)); store.set('kirtan-size', v); root.style.setProperty('--size', v + 'px'); };
  const facts = el('p', { className: 'facts' });
  const mine = groups.all.filter(g => !g.main && g.songs.has(s.id));
  for (const k of ['deity', 'ragam', 'composer', 'language']) for (const g of mine.filter(g => g.facet === k)) facts.append(el('button', { textContent: g.name, title: 'Show all songs: ' + label(g), onclick: () => pick(g, true) }), ' · ');
  facts.append(s.page ? `page ${s.page} · song ${s.id}` : s.mine ? 'custom song' : `song ${s.id}`);
  // Lyrics open in the letters last chosen, or English if this song isn't written in those.
  const kinds = SCRIPTS.filter(([k]) => s[k]), want = store.get('kirtan-script'), kind = kinds.some(([k]) => k === want) ? want : 'lyrics';
  const lyrics = el('div', { id: 'lyrics', lang: { tamil: 'ta', sanskrit: 'sa' }[kind] || '' });
  let first = null; const ps = []; // the paragraph of each line
  // Only words of real length are marked in the lyrics, so short ones don't speckle the page.
  if (verse?.id !== s.id) verse = null;
  const spot = verse && V.whereIs(s[kind], verse);
  const sounds = kind === 'lyrics' ? found.sounds.filter(x => x.length > 2) : [];
  for (const [i, l] of s[kind].split('\n').entries()) {
    if (!l.trim()) { lyrics.append(el('div', { className: 'gap' })); continue; }
    const p = el('p', {}, ...marked(l.trim(), sounds));
    p.style.setProperty('--in', l.length - l.trimStart().length);
    if (/^\s*(pallavi|anupallavi|charaNam|nAmAvaLi|shlOkam|பல்லவி|அனுபல்லவி|சரணம்|நாமாவளி|ஶ்லோகம்|पल्लवि|अनुपल्लवि|चरणम्|नामावलि|श्लोकम्|\(.*kAlam\))\s*$/i.test(l)) p.className = 'part';
    lyrics.append(p); ps[i] = p;
    if (spot && i >= spot.from && i <= spot.to) { p.classList.add('here'); if (i === spot.from) first = p; }
    if (!spot && !first && at >= 0 && found.hits[at].line === l.trim()) first = p;
  }
  steps.open(s[kind], ps);
  const goal = target && getList(target);
  const add = goal ? [addButton(s)] : [];
  if (goal) { add[0].className = ''; add[0].addEventListener('click', () => show()); }
  letters?.remove(); note?.remove();
  letters = kinds.length > 1 ? el('div', { id: 'script', role: 'group', ariaLabel: 'Letters' }, ...kinds.map(([k, name]) => { const b = el('button', { textContent: name, onclick() { if (k === kind) return; const spot = reading(ps); store.set('kirtan-script', k); show(spot && { line: sameLine(s[kind], s[k], spot.line), y: spot.y }); } }); b.setAttribute('aria-pressed', k === kind); return b; })) : null;
  sizes.replaceChildren(el('button', { textContent: 'A−', ariaLabel: 'Smaller text', onclick: size(-2) }), el('button', { textContent: 'A+', ariaLabel: 'Larger text', onclick: size(2) }));
  foot.replaceChildren(el('div', { id: 'nav' }, el('button', { id: 'back', textContent: 'Back', onclick: () => go('') }), scroller.start, ...(shruthi ? [shruthi.button()] : []), scroller.bar, el('i'), ...add, step('Previous', -1), step('Next', 1)));
  dock.hidden = false; bar.remove(); // it holds the last song's title
  if (dock.parentNode === read) { for (const x of [...read.children]) if (x !== dock) x.remove(); }
  else { dock.replaceChildren(aside); read.replaceChildren(dock); }
  read.append(el('h2', { id: 'title', textContent: s.title }), facts, ...(run ? [el('p', { id: 'in-series', className: 'facts' }, 'Part of ', el('button', { textContent: run.name, title: 'Show all of them', onclick: () => pick(groups.byKey.get(run.key), true) }), `, ${count(run.songs.length, 'song')}`)] : []));
  const tunes = tunesOf(s);
  if (tunes.length) read.append(el('button', { id: 'listen', className: 'listen', textContent: '🎧 Listen to this song', hidden: player.busy, onclick: () => player.open(s) }));
  else if (hasVideo(s)) read.append(el('a', { className: 'watch', href: s.video, target: '_blank', rel: 'noopener', textContent: 'Listen on YouTube' }));
  if (mayAdd()) read.append(el('div', { className: 'own' }, el('button', { textContent: eventsOf(s).length ? `★ In ${count(eventsOf(s).length, 'folder')}` : '☆ Add to folder', onclick: () => openStar(s) }), el('button', { textContent: 'Edit song', onclick: () => editSong(s) }), el('button', { textContent: s.note || hasAudio(s) ? 'Edit note or audio' : 'Add note or audio', onclick: () => editSong(s, true) }),
    ...(s.was ? [el('p', { textContent: 'You’ve edited this song.' })] : []),
    ...((s.mine || s.was || s.note) && state.group?.sees === 'lists' && !state.lists.some(l => !l.dirty && !l.hidden && l.songs.some(x => x.id === s.id)) ? [el('p', { textContent: 'Members can’t see this song yet. Add it to a folder and publish it.' })] : [])));
  note = s.note ? el('div', { className: 'note' }, el('b', { textContent: 'Note' }), ...E.noteParts(s.note).map(p => { const v = (p.tube || p.audio) && tuneAt(p.href), i = v ? tunes.findIndex(t => t.id === v.id && t.start === v.start) : -1; return i >= 0 ? el('button', { textContent: tunes.length > 1 ? `🎧 Listen to tune ${i + 1}` : '🎧 Listen', onclick: () => player.open(s, i) }) : p.href ? el('a', { href: p.href, target: '_blank', rel: 'noopener', textContent: p.text }) : p; })) : null;
  // A phone doesn't need a second way to listen when the note already has every tune.
  $('listen')?.classList.toggle('twice', !!note && note.querySelectorAll('button').length >= tunes.length);
  read.append(lyrics, ...(s.photos || []).filter(own.isPhoto).map((p, i) => el('img', { className: 'photo', src: p, alt: `Lyrics of ${s.title}, photo ${i + 1}` })));
  arrange();
  // In a folder the songs are sung one after another, so the end of one leads to the next.
  const after = facet === 'lists' && at >= 0 && found.hits[at + 1]?.s;
  if (after) read.append(el('button', { className: 'after', onclick: () => go(after.id) }, 'Next: ', el('b', { textContent: after.title }), ' ›'));
  const cats = mine.filter(g => g.facet === 'category' || g.facet === 'album');
  if (cats.length) read.append(el('div', { className: 'gap' }), el('p', { className: 'facts', textContent: 'Found in' }), el('div', { className: 'cats' }, ...cats.map(g => el('button', { textContent: g.name, onclick: () => pick(g, true) }))));
  scroller.open(s.id); player.move(s);
  if (stay && ps[stay.line]) {
    const p = ps[stay.line]; read.scrollTop += p.getBoundingClientRect().top - stay.y; p.classList.add('same');
    landed = { p, line: stay.line, y: stay.y, top: read.scrollTop };
    $('script').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  } else if (first) { if (spot && steps.on) steps.jump(verse.n); else { if (spot) first.style.scrollMarginTop = (dock.offsetHeight + (stick.isConnected ? stick.offsetHeight : 0) + 12) + 'px'; first.scrollIntoView({ block: spot ? 'start' : 'center' }); } }
  // After an update, carry on from the same place.
  let was = null; try { was = JSON.parse(sessionStorage.getItem(TAB + '-at')); sessionStorage.removeItem(TAB + '-at'); } catch {}
  if (was?.id === s.id) read.scrollTop = was.top;
}

$('left').after(makeSplit(el, store, { key: 'kirtan-side', name: 'Width of the song list', now: () => $('left').offsetWidth, limits: () => [300, innerWidth - 420], set: v => v ? root.style.setProperty('--side', v + 'px') : root.style.removeProperty('--side') }));
const size = +store.get('kirtan-size'); if (size) root.style.setProperty('--size', size + 'px');
$('q').addEventListener('input', () => { if (facet === 'lists') facet = listId = null; update(); });
$('q').addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (facet && facet !== 'lists') { $('list').querySelector('button')?.click(); return; } if (found.hits[0]) { openHit(found.hits[0]); e.target.blur(); } });
$('clear').onclick = () => { setQuery(''); $('q').focus(); };
$('list').onclick = e => { const d = e.target.closest('button')?.dataset; if (d?.group) pick(groups.byKey.get(d.group)); else if (d?.list) openList(d.list); else if (d?.hit) openHit(found.hits[d.hit]); else if (d?.id) { verse = null; go(d.id); } };
$('more').onclick = () => { advanced = !advanced; facet = listId = null; update(); };
$('lists').onclick = () => { const on = facet === 'lists'; facet = on ? null : 'lists'; listId = target = null; $('q').value = ''; go(''); update(); if (on === false) look(); };
$('left').addEventListener('scroll', e => { const t = e.target; if ((!facet || $('q').value.trim()) && shown < found.hits.length && t.scrollTop + t.clientHeight > t.scrollHeight - 600) more(); });
addEventListener('hashchange', () => { const code = group.inviteCode(location.hash); if (code) scanned(code).then(ok => ok || look()); else show(); });

for (const [k, name] of Object.entries(FACETS)) {
  const b = el('button', { textContent: name, onclick() { facet = facet === k ? null : k; $('q').value = ''; go(''); update(); } });
  b.dataset.facet = k; $('tabs').append(b);
}

// Whole groups with a button of their own, shown once they have any songs.
for (const [key, name] of [['main:youtube', 'Songs with audio'], ['main:custom', 'Custom songs'], ['main:edited', 'Songs with edits']]) {
  const b = el('button', { textContent: name, hidden: true, onclick() { if (picks.includes(key)) { picks = picks.filter(k => k !== key); update(); go(''); } else pick(groups.byKey.get(key), key !== 'main:youtube'); } });
  b.dataset.group = key; $('tabs').append(b);
}

let book = null, busy = false;
function useBook(b) {
  const songs = b.songs;
  let v = {}; try { v = JSON.parse(sessionStorage.getItem(TAB + '-view')) || {}; } catch {}
  ix = prepare(songs); byId = new Map(songs.map(s => [s.id, s])); groups = makeGroups(songs); series = makeSeries(songs);
  ix.sorted = [...songs].sort((a, b) => a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1).map(s => ({ s, line: '' }));
  picks = (book ? picks : v.picks || []).filter(k => groups.byKey.has(k));
  if (!book) { facet = v.facet in FACETS || v.facet === 'lists' ? v.facet : null; listId = v.listId || null; target = v.target || null; $('q').value ||= v.q || ''; }
  const at = $('read').scrollTop, same = open;
  book = b;
  update(); show(); if (open && open === same) $('read').scrollTop = at; // new words for the song on the screen don't lose the place
}
const MOVED = 'The publisher password works only on the publisher page now.';
const say = (text, part) => { $('say').textContent = text; if (text === MOVED) $('say').append(' ', el('a', { href: './publisher/', textContent: 'Open the publisher page' })); $('bar').hidden = part === undefined; if (part !== undefined) $('bar').value = part; };
const PAGES = { menu: 'Menu', songs: 'Add songs', members: 'Members', about: 'About', join: 'Sign in', local: 'Songbook' };
let page = 'menu';
function openBook(to = page) {
  const g = state.group;
  page = publisher() ? (['songs', 'members', 'about'].includes(to) ? to : 'menu') : member() ? 'about' : group.ready ? 'join' : 'local';
  for (const e of $('book').querySelectorAll('[data-page]')) e.hidden = !e.dataset.page.split(' ').includes(page);
  for (const e of $('book').querySelectorAll('.pub')) e.hidden = !publisher();
  $('to-menu').hidden = !publisher() || page === 'menu';
  $('book-title').textContent = PAGES[page];
  const have = book ? `This device has the ${book.edition} book, ${book.songs.length.toLocaleString()} songs. It works offline.` : '';
  const old = publisher() && !g.sees ? 'Your Google script is an older version, so members see the whole book. Copy the newer script into your Google project and deploy a new version.' : '';
  $('have').textContent = {
    menu: old,
    songs: bookWaits() && !fresh ? `Saved only on this device: the ${book.edition} book, ${book.songs.length.toLocaleString()} songs. Publish it to save it to the server for everyone.` : `${have || 'No songbook has been published yet.'}${book && !book.scripts ? ' To add Tamil and Sanskrit, choose the Tamil/Sanskrit PDF below.' : ''}`,
    members: old || 'This applies to everyone who comes in with the passcode.',
    about: 'Kriti Search helps you find songs for satsang by title, lyrics or page number.' + (publisher() ? ' You’re signed in as the publisher.' : ''),
    join: have || PUB && 'This link is for publishers only. Sign in once with your publisher password, and this device stays signed in.' || 'Type your name, then the passcode from your group. You’ll be asked for the passcode again when it changes.',
    local: have || 'Choose the English songbook PDF once. After that it stays on this device.',
  }[page];
  $('have').hidden = !$('have').textContent;
  $('row-songs').textContent = !book ? 'Start here: publish the songbook PDFs' : book && book.from !== 'group' ? 'A new book is only on this device' : 'Your own song, or a new book PDF';
  drawRow();
  $('row-members').textContent = `They see ${g?.sees === 'lists' ? 'only the songs in your folders' : 'the whole book'}`;
  $('to-publisher').hidden = PUB; $('row-publisher').textContent = 'The publishers’ own link. This one is for members only';
  $('row-about').textContent = `${$('ver').textContent.replace('App version', 'Version')}, updates and sign out`;
  $('sees').value = g?.sees || 'all';
  $('me').hidden = !(page === 'about' && counted()); fillMe('my'); if (page === 'join') $('join-name').value ||= state.name || '';
  if (page === 'members') drawWho();
  $('check').hidden = $('fresh').hidden = !publisher();
  $('pubbook').hidden = !bookWaits();
  $('discard').hidden ||= !unsent().length; delete $('discard').dataset.sure; $('discard').textContent = 'Discard changes on this device';
  $('pubbook').textContent = `Publish the ${(fresh || book)?.edition || 'new'} book to the server`;
  $('newsong').hidden = !(book && mayAdd());
  $('pick-text').textContent = publisher() ? 'Publish a new book (choose the PDFs)' : book ? 'Choose a newer PDF from this device' : 'Choose the PDF from this device';
  if (!busy) say('');
  if (!$('book').open) $('book').showModal();
}
for (const b of document.querySelectorAll('[data-to]')) b.onclick = () => { openBook(b.dataset.to); $('book').scrollTop = 0; $('close').focus({ focusVisible: false }); };
$('to-menu').onclick = () => { const from = page; openBook('menu'); $('book').querySelector(`[data-to=${from}]`)?.focus(); };
// One job at a time; problems are shown in the dialog.
async function job(f) {
  if (busy) return;
  busy = true; for (const b of $('book').querySelectorAll('button:not(#close),input')) b.disabled = true;
  let done;
  try { done = await f(); } catch (e) { console.error(e); done = e.friendly || 'That didn’t work. Please try again.'; }
  busy = false; for (const b of $('book').querySelectorAll('button,input')) b.disabled = false;
  if ($('book').open) openBook();
  say(done || '');
}
// A newly read book waits here until it is published, so the old one stays if that fails or is stopped.
let fresh = null;
async function shareBook() {
  let b = fresh || book;
  say('Publishing the book…');
  // Custom songs, edits and notes aren't in the PDF, so they come from the book already published.
  const now = await group.ask('get', state.group.pass, { lists: state.group.listsVersion });
  const old = now.book?.songs?.length ? now.book : null, stop = 'Nothing was published, and nothing has changed. The new book is waiting: publish it with the button above, or discard it.';
  // `only`: the Tamil and Sanskrit PDF by itself. It goes onto the published English words, and the book's own date says nothing about it.
  if (b.only && !old) throw Object.assign(new Error('No English book'), { friendly: 'Publish the English PDF first: you can pick both together.' });
  if (b.only) b = { ...addScripts({ ...old, songs: old.songs.filter(s => !s.mine).map(E.plain) }, b.second.scripts, b.second.edition), only: true, second: b.second };
  if (old) b = { ...b, scripts: b.scripts || old.scripts, songs: fill(old.songs, b.songs) };
  const newer = !old || (b.only ? asNew(b.scripts, old.scripts) : asNew(b.edition, old.edition)), picked = old && await approve(old, b, newer);
  if (old && !picked) return stop;
  if (old) b = { ...(newer ? b : { ...old, scripts: old.scripts || b.scripts }), songs: choose(old.songs, b.songs, picked.d, picked, newer) };
  const done = await blend(b, old?.songs.filter(s => !picked.removed.has(s.id)) || (book ? book.songs : []));
  if (!done) return stop;
  b = done.book;
  if (own.tooMany(b.songs)) throw Object.assign(new Error('Too many photos'), { friendly: 'The songbook is full of photos. Remove some from your custom songs first.' });
  say('Publishing the book…');
  const r = await group.ask('book', state.group.pass, { data: { edition: b.edition, scripts: b.scripts || '', name: b.name, songs: b.songs } });
  fresh = null; useBook(b);
  book.from = 'group'; state.group.bookVersion = r.version;
  await saveBook(book); await keep();
  return `Published: ${book.songs.length.toLocaleString()} songs from ${book.edition}${book.scripts ? ', with Tamil and Sanskrit' : ''}. ${picked ? doing(picked, 'added', 'updated', 'removed', 'gained Tamil or Sanskrit words') : ''}${done.kept ? `Your edits to ${count(done.kept, 'song')} were kept. ` : ''}${state.group.sees === 'lists' ? 'Members see the songs you add to your folders.' : 'Everyone gets it the next time they open the app.'}`;
}
// Brings edits, notes and custom songs into a book, asking about any the new book also changed.
async function blend(b, old) {
  const { songs, clashes, kept } = E.carry(b.songs.filter(s => !s.mine).map(E.plain), old);
  if (!clashes.length) return { book: { ...b, songs }, kept };
  const choices = await review(clashes);
  return choices && { book: { ...b, songs: E.settle(songs, clashes, choices) }, kept: kept + [...choices].filter(([, c]) => c !== 'book').length };
}
// Crossed-out lines from `was`, and bold ones from `now`.
function changes(title, was, now) {
  const box = el('div', { className: 'lines' });
  E.diff(was, now).forEach((h, i) => { if (i) box.append(el('hr')); box.append(...h.cut.filter(x => x.trim()).map(t => el('del', { textContent: t.trim() })), ...h.add.filter(x => x.trim()).map(t => el('ins', { textContent: t.trim() }))); });
  if (!box.textContent) box.textContent = 'Only the spacing changed';
  return [el('h4', { textContent: title }), box];
}
const doing = (p, ...verbs) => { const t = ['added', 'changed', 'removed', 'scripts'].map((k, i) => p[k].size && `${p[k].size.toLocaleString()} ${verbs[i]}`).filter(Boolean).join(', '); return t && t + '. '; };
// Shows what the PDF adds, changes and leaves out, each with a box to tick. Gives the choices, or null to publish nothing.
// Adds songs from another collection to the published book, and changes nothing else in it.
async function addPicked(songs) {
  say('Publishing…');
  const now = (await group.ask('get', state.group.pass, { lists: state.group.listsVersion })).book, has = new Set(now.songs.map(s => s.id));
  const b = { ...now, songs: [...now.songs, ...songs.filter(s => !has.has(s.id))] };
  const r = await group.ask('book', state.group.pass, { data: { edition: b.edition, scripts: b.scripts || '', name: b.name, songs: b.songs } });
  fresh = null; useBook(b); book.from = 'group'; state.group.bookVersion = r.version;
  await saveBook(book); await keep();
  return `Published: ${songs.length > 3 ? count(songs.length, 'song') : songs.map(s => s.title).join(', ')} added. ${state.group.sees === 'lists' ? 'Members see the songs you add to your folders.' : 'Everyone gets it the next time they open the app.'}`;
}
function approve(now, b, newer) {
  const mixed = !!b.second?.mixed, d = mixed ? { added: [], changed: [], scripts: [], removed: [], pages: 0, same: 0, others: 0 } : compare(now.songs, b.songs), used = new Set(state.lists.flatMap(l => l.songs.map(s => s.id))), edited = new Set(now.songs.filter(s => s.was && !s.mine).map(s => s.id));
  const picks = { d, added: new Set(d.added.map(x => x.id)), changed: new Set(newer ? d.changed.map(x => x.id) : []), scripts: new Set(newer ? d.scripts.map(x => x.id) : []), removed: new Set() };
  const fold = (title, small, inside) => { // filled in when it is opened, as there may be hundreds
    const box = el('details', {}, el('summary', {}, el('b', { textContent: title }), ...(small ? [el('small', { textContent: small })] : [])));
    box.addEventListener('toggle', () => { if (box.open && box.children.length < 2) box.append(el('div', {}, ...inside())); }); return box;
  };
  const words = s => [el('p', { className: 'words', textContent: s.lyrics })], about = s => [s.deity, s.ragam, s.page && `p. ${s.page}`];
  // One line for the whole group, with a box that ticks every song in it, and the songs inside.
  const group = (key, title, small, verb, line) => {
    const all = d[key], set = picks[key]; if (!all.length) return [];
    const boxes = new Map(), top = el('input', { type: 'checkbox', ariaLabel: `${verb} all: ${title}`, onchange() { for (const x of all) top.checked ? set.add(x.id) : set.delete(x.id); draw(); } });
    const draw = () => { top.checked = set.size === all.length; top.indeterminate = set.size > 0 && !top.checked; for (const [id, box] of boxes) box.checked = set.has(id); total(); };
    const row = x => { const box = el('input', { type: 'checkbox', checked: set.has(x.id), ariaLabel: `${verb} ${x.song.title}`, onchange() { box.checked ? set.add(x.id) : set.delete(x.id); draw(); } }), [text, inside] = line(x); boxes.set(x.id, box); return el('div', { className: 'pick1' }, box, fold(x.song.title, text.filter(Boolean).join(' · '), inside)); };
    draw(); return [el('div', { className: 'pick1' }, top, fold(`${title} (${all.length.toLocaleString()})`, small, () => all.map(row)))];
  };
  const total = () => { const t = doing(picks, 'to add', 'to update', 'to remove', 'to gain Tamil or Sanskrit words'), rest = newer; $('d-yes').disabled = !t && !rest; $('d-sum').textContent = t || (rest ? 'No songs added, updated or removed.' : 'Nothing is ticked.'); };
  const [mine, theirs] = b.only ? [now.scripts, b.scripts] : [now.edition, b.edition], pdf = b.only ? 'This Tamil and Sanskrit PDF' : 'This PDF', dated = t => /\d/.test(t || '') ? t : 'no date';
  $('d-why').textContent = mixed ? `This PDF (${dated(b.second.edition)}) is another collection. Tick the new songs you want. They are added in English letters, and your own songs stay as they are.` : (b.only && !now.scripts ? `${pdf} (${dated(theirs)}) is the first one for your book.` : newer ? mine === theirs ? `${pdf} is the same edition as your book, ${theirs}.` : `${pdf} (${dated(theirs)}) is newer than your book (${dated(mine)}).` : `${pdf} (${dated(theirs)}) is older than your book (${dated(mine)}), so your versions stay unless you tick a song.`) + ' Only what is ticked changes. Tap a line to look inside.';
  const all = b.only ? b.second.lacks || missing(b.second.titles, now.songs) : [], part = t => t.twin?.part || 0, lacks = all.filter(t => part(t) < CLOSE), extra = lacks.length;
  const blank = lacks.filter(t => !/[a-z]/i.test(t.words)).length;
  const tidy = t => t.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  // Songs under another number whose words are ones the book has, most alike first.
  const twins = (title, small, list) => list.length ? [fold(`${title} (${list.length.toLocaleString()})`, small, () => list.sort((a, b) => part(b) - part(a)).map(t => fold(t.title, `${Math.round(part(t) * 100)}% like yours: ${t.twin.song.title} · p. ${t.page}`, () => changes('English', tidy(t.twin.song.lyrics), tidy(t.words)))))] : [];
  // Thousands of songs would be slow to draw, so the list shows the first hundred that fit what is typed and chosen.
  const names = () => {
    const find = el('input', { type: 'search', placeholder: 'Search titles or lyrics', ariaLabel: 'Search titles or lyrics', autocomplete: 'off', autocapitalize: 'off', spellcheck: false }), held = new Map(), list = el('div', {});
    find.setAttribute('autocorrect', 'off');
    // The same search as the app's own, so the spelling needn't be exact.
    const of = new Map(lacks.map(t => [{ id: t.id, title: t.title, page: t.page, lyrics: tidy(t.words), language: t.language, tags: [] }, t])), index = prepare([...of.keys()]);
    for (const t of lacks) held.set(t.language || 'Not marked', (held.get(t.language || 'Not marked') || 0) + 1);
    const lang = el('select', { ariaLabel: 'Language' }, el('option', { value: '', textContent: 'All languages' }), ...[...held].sort((a, b) => b[1] - a[1]).map(([l, n]) => el('option', { value: l, textContent: `${l} (${n.toLocaleString()})` })));
    const fits = () => (find.value.trim() ? search(index, find.value).hits.map(h => of.get(h.s)) : lacks).filter(t => !lang.value || (t.language || 'Not marked') === lang.value);
    const tick = (t, line) => !mixed ? line : el('div', { className: 'pick1' }, el('input', { type: 'checkbox', checked: picks.added.has(t), disabled: !t.id || !/[a-z]/i.test(t.words), ariaLabel: `Add ${t.title}`, onchange(e) { e.target.checked ? picks.added.add(t) : picks.added.delete(t); total(); } }), line);
    const show = () => { const f = fits(); list.replaceChildren(...f.slice(0, 100).map(t => tick(t, fold(t.title, [t.language, `p. ${t.page}`].filter(Boolean).join(' · '), () => [el('p', { className: 'words', textContent: take(t).lyrics || `No English words found. Send a screenshot of this to get it fixed. Fonts: ${(b.second.fonts || []).join(', ')}` })]))), ...(f.length > 100 ? [el('p', { className: 'small', textContent: `Showing 100 of ${f.length.toLocaleString()}. Search to find more.` })] : f.length ? [] : [el('p', { textContent: lang.value ? 'No song like that in this language. Try All languages.' : 'No song like that.' })])); };
    find.oninput = lang.onchange = show; show();
    return [...(extra > 20 ? [find] : []), ...(held.size > 1 ? [lang] : []), el('button', { type: 'button', textContent: 'Copy this list', async onclick(e) { try { await navigator.clipboard.writeText(fits().map(t => `${t.title}${t.id ? ` (${t.id})` : ''}, p. ${t.page}`).join('\n')); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Couldn’t copy'; } } }), list];
  };
  $('d-parts').replaceChildren(
    ...(d.others > 5 ? [el('p', { className: 'warn', textContent: `${count(d.others, 'song number')} belong to a different song in this PDF, so it may be a different book. Look at the changed songs before you publish.` })] : []),
    ...(extra ? [fold(`${mixed ? 'New songs' : 'Songs you don’t have'} (${extra.toLocaleString()})`, mixed ? `Tick to add. Tap a song to read its words${blank ? `. ${count(blank, 'song')} had no English words to compare` : ''}` : 'To add them, choose the English PDF of the same date', names)] : d.added.length ? [] : [el('p', { textContent: 'No new songs: your book already has every song in this PDF.' })]),
    ...twins('Close to a song you have', 'Partly the same words. Tap a song to see what differs', all.filter(t => part(t) >= CLOSE && part(t) < SAME)),
    ...twins('Same as a song you have', 'Another number or name, but nearly the same words', all.filter(t => part(t) >= SAME)),
    ...group('added', 'New songs', 'Tick to add', 'Add', x => [[x.namesake && 'You already have a song with this name', ...about(x.song)], () => words(x.song)]),
    ...group('changed', 'Changed songs', `Tick to use this PDF’s version. What differs: ${Object.keys(E.PARTS).map(k => [E.PARTS[k], d.changed.filter(c => c.parts.some(p => p.k === k)).length]).filter(x => x[1]).map(([t, n]) => `${t} in ${n.toLocaleString()}`).join(', ')}`, 'Update', x => [[x.parts.map(p => E.PARTS[p.k]).join(', '), edited.has(x.id) && 'you edited this one'], () => x.parts.flatMap(p => changes(E.PARTS[p.k], p.was, p.now))]),
    ...group('scripts', 'Songs that gain Tamil or Sanskrit', 'Tick to add the words', 'Add words to', x => [[x.parts.map(p => E.PARTS[p.k]).join(', ')], () => x.parts.flatMap(p => [el('h4', { textContent: E.PARTS[p.k] }), el('p', { className: 'words', textContent: p.now })])]),
    ...group('removed', 'Not in this PDF', 'They stay. Tick to remove', 'Remove', x => [[used.has(x.id) && 'In your folders', edited.has(x.id) && 'you edited this one', ...about(x.song)], () => words(x.song)]),
    ...[d.same && `${count(d.same, 'song')} in this PDF ${d.same === 1 ? 'has' : 'have'} another number but the same words as one you have, so ${d.same === 1 ? 'it isn’t' : 'they aren’t'} listed.`, newer && d.pages && `${count(d.pages, 'song')} only moved to another page.`].filter(Boolean).map(textContent => el('p', { className: 'small', textContent })));
  total();
  return new Promise(done => {
    const end = v => { $('compare').close(); done(v); };
    $('d-yes').onclick = () => end(picks); $('d-no').onclick = () => end(null);
    $('compare').oncancel = e => { e.preventDefault(); end(null); };
    $('compare').showModal(); $('compare').scrollTop = 0;
  });
}
function review(clashes) {
  const choices = new Map(); let at = 0;
  return new Promise(done => {
    const end = v => { $('clash').close(); done(v); };
    const pick = v => { choices.set(clashes[at].id, v); ++at < clashes.length ? draw() : end(choices); };
    const buttons = both => { $('c-both').textContent = both ? 'Save this version' : 'Combine them myself'; $('c-both').className = both ? 'main' : ''; $('c-mine').hidden = $('c-book').hidden = both; $('c-back').hidden = !both; };
    function draw() {
      const c = clashes[at]; buttons(false);
      $('c-count').textContent = `Song ${at + 1} of ${clashes.length} to check`;
      $('c-title').textContent = c.song.title;
      $('c-why').textContent = c.gone ? `You ${c.song.was ? 'edited' : 'wrote a note on'} this song, but it isn’t in the new book.` : 'You edited this song, and the new book changed the same part. Crossed-out lines are from the old book.';
      $('c-mine').textContent = c.gone ? 'Keep it as a custom song' : 'Keep my edit'; $('c-book').textContent = c.gone ? 'Let it go' : 'Use the new book’s version';
      $('c-both').hidden = !!c.gone;
      $('c-parts').replaceChildren(...c.parts.flatMap(p => [el('h3', { textContent: E.PARTS[p.k] }), ...changes('Your edit', p.was, p.mine), ...changes('The new book', p.was, p.book)]));
      $('c-mine').onclick = () => pick('mine'); $('c-book').onclick = () => pick('book'); $('c-back').onclick = draw;
      $('c-both').onclick = () => {
        const boxes = c.parts.map(p => { const joined = E.combine(p.was, p.mine, p.book); return [p.k, el('textarea', { rows: E.LYRICS.includes(p.k) ? 12 : 2, value: joined ?? p.mine, ariaLabel: E.PARTS[p.k] }), joined, p]; });
        buttons(true);
        $('c-parts').replaceChildren(...boxes.flatMap(([k, box, joined, p]) => [el('h3', { textContent: E.PARTS[k] }), el('p', { textContent: joined !== null ? 'Both sets of changes are in here. Check it, then save.' : 'This is your version. Add what you want from the new book’s changes below.' }), box, ...(joined === null ? changes('The new book', p.was, p.book) : [])]));
        $('c-both').onclick = () => { if (boxes.every(([k, b]) => b.value.trim() || !['title', 'lyrics'].includes(k))) pick(Object.fromEntries(boxes.map(([k, b, , p]) => [k, k === 'video' ? E.audioId(b.value.trim()) ? b.value.trim() : E.videoLink(b.value) ?? p.mine : b.value]))); };
        $('clash').scrollTop = 0;
      };
      $('clash').scrollTop = 0;
    }
    $('c-stop').onclick = () => end(null);
    $('clash').oncancel = e => { e.preventDefault(); end(null); };
    draw(); $('clash').showModal();
  });
}
$('file').onchange = e => {
  const files = [...e.target.files]; e.target.value = '';
  if (files.length) job(async () => {
    const got = [];
    for (const [i, f] of files.entries()) {
      const what = files.length > 1 ? `Reading book ${i + 1} of ${files.length}…` : 'Reading the songs…';
      say(what, 0);
      got.push(await convert(await f.arrayBuffer(), f.name, p => say(what, p)));
    }
    const english = got.find(g => g.songs), other = got.find(g => g.scripts), second = other?.mixed ? undefined : other;
    if (!english && other?.mixed && !(publisher() && state.group.bookVersion)) return 'That PDF has English beside the Tamil or Sanskrit, and the app can’t take the words from that kind yet. Choose the English PDF.';
    if (!english && !book) return 'That’s the Tamil and Sanskrit book. Choose the English PDF too: you can pick both together.';
    // Another of the publisher's devices may have a newer book than this one.
    if (publisher() && book?.from === 'group') await refresh(state.group.pass).catch(console.error);
    // Once a book is published, a new PDF is set against that one alone (see shareBook), and not against a copy left waiting on this device.
    if (publisher() && state.group.bookVersion) {
      if (!english && other?.mixed) {
        const now = await group.ask('get', state.group.pass, { lists: state.group.listsVersion });
        other.lacks = missing(other.titles, now.book.songs); say('Comparing the words…', 0);
        (await closest(other.lacks, now.book.songs, p => say('Comparing the words…', p))).forEach((c, i) => { other.lacks[i].twin = c; });
        const picked = await approve(now.book, { only: true, second: other }, false);
        return picked?.added.size ? addPicked([...picked.added].map(take)) : 'Nothing was published, and nothing has changed.';
      }
      fresh = second ? { ...(english ? addScripts(english, second.scripts, second.edition) : { only: true, edition: second.edition, scripts: second.edition || 'yes', name: second.name }), second } : english;
      return shareBook();
    }
    const base = book && book.songs.filter(s => !s.mine).map(E.plain);
    let b = english || { ...book, songs: base };
    if (second) b = { ...addScripts(b, second.scripts, second.edition), from: undefined };
    // A new English book keeps the Tamil and Sanskrit it already had.
    else if (book?.scripts) b = addScripts(b, new Map(base.map(s => [s.id, s])), book.scripts);
    const done = await blend(b, book ? book.songs : []);
    if (!done) return 'Nothing has changed.';
    b = done.book; useBook(b);
    const kept = await saveBook(b);
    if (publisher()) return shareBook();
    return `Ready: ${b.songs.length.toLocaleString()} songs from ${b.edition || b.name}${b.scripts ? ', with Tamil and Sanskrit' : ''}.` + (kept ? '' : ' This browser wouldn’t save it, so you’ll need to choose it again next time.');
  });
};
// Fetch whatever is newer than this device has. True if anything changed.
// The first time, there is nothing to show until the songs arrive, so it keeps trying and says so.
async function firstTime(...x) {
  const t = setTimeout(() => { const text = 'Still opening. Many people may be joining at once, so please keep this page open.'; if ($('book').open) say(text); else $('count').textContent = text; }, 6000);
  try { return await group.getPatiently(...x); } finally { clearTimeout(t); }
}
// `all` asks for the folders even if this phone seems to have the newest, in case it was once sent an old copy.
async function refresh(pass, all) {
  const g = state.group, asked = g?.listsVersion, had = g?.passcode;
  state.who ||= W.newId(); // for the count of devices
  const r = await (book ? (...x) => group.ask('get', ...x) : firstTime)(pass, { ...aboutMe(), book: book?.from === 'group' ? g?.bookVersion : 0, lists: all || state.lists.some(l => l.dirty) && member() ? 0 : g?.listsVersion });
  if (PUB && r.role !== 'publisher') throw Object.assign(new Error('member'), { code: 'wrong-code', friendly: 'That’s the members’ passcode. This link needs the publisher password.' });
  // The members' link is for members. A publisher is sent to the publisher page.
  if (!PUB && r.role === 'publisher') throw Object.assign(new Error('moved'), { code: 'moved', friendly: MOVED });
  // A newer script tells every publisher device the passcode, unless this one has just changed it.
  const code = r.passcode !== undefined && g?.passcode === had ? group.shown(r.passcode) || undefined : g?.pass === pass ? g.passcode : undefined;
  state.group = { pass, role: r.role, guest: !!r.guest, sees: r.sees, counts: r.counts || false, details: !!r.details, hides: !!r.hides, passcode: code, shared: r.passcode !== undefined, bh: r.bhagavatham, bookVersion: r.bookVersion, listsVersion: r.listsVersion };
  // An answer that was overtaken by a publish from this device is out of date.
  if (g && g.pass === pass && (g.listsVersion !== asked || publishing)) { r.lists = undefined; state.group.listsVersion = g.listsVersion; }
  if (r.role !== 'publisher' && !r.bhagavatham && g?.bh) dropBhagavatham(); // closed to members again
  drawBhagavatham();
  const seen = JSON.stringify(state.lists);
  // A publisher's unpublished folders wait out of sight while the device is signed in as a member.
  if (r.role === 'publisher') { if (state.drafts) { const has = new Set(state.lists.filter(l => l.dirty).map(l => l.id)), back = state.drafts.filter(l => !has.has(l.id)), ids = new Set(back.map(l => l.id)); state.lists = [...state.lists.filter(l => !ids.has(l.id)), ...back]; delete state.drafts; } } else putAway();
  if (r.lists) state.lists = L.receive(state.lists, state.removed, r.lists);
  if (r.role !== 'publisher') state.lists = state.lists.filter(l => !l.hidden);
  // The publisher may be trying out a book that isn't published yet; don't replace it.
  const take = r.book && !(r.role === 'publisher' && book && book.from !== 'group');
  if (take) { const b = { ...r.book, from: 'group' }; useBook(b); await saveBook(b); }
  await keep();
  askName();
  const fresh = r.lists && JSON.stringify(state.lists) !== seen;
  // Members who see only the songs in folders get those songs again if the folders had been out of date.
  if (fresh && !take && all && r.role === 'user' && r.sees === 'lists' && g?.listsVersion === r.listsVersion) { state.group.bookVersion = 0; return refresh(pass); }
  if (fresh && !take) inPlace(update);
  return !!(fresh || take);
}
function putAway() {
  const mine = state.lists.filter(l => l.dirty); if (!mine.length) return;
  const ids = new Set(mine.map(l => l.id));
  state.drafts = [...(state.drafts || []).filter(l => !ids.has(l.id)), ...mine]; state.lists = state.lists.filter(l => !l.dirty);
}
// Signing out, or in, reaches every open tab of this browser. Each tab has its own copy of the sign-in, so the others start again from what is kept.
if (tabs) tabs.onmessage = async e => {
  if (e.data === 'me') { // the box about them was filled in on another tab
    const { name, more, asked } = await loadState() || {}; Object.assign(state, { name, more, asked }); if ($('hello').open) $('hello').close();
  } else if (e.data === 'folders') { // otherwise an old copy here could bring back what was published or discarded there
    const s = await loadState(); if (!s?.group || !state.group || s.group.role !== state.group.role) return;
    Object.assign(state, { lists: s.lists, removed: s.removed, drafts: s.drafts }); state.group.listsVersion = s.group.listsVersion; told = folders(); inPlace(update);
  } else if (e.data === 'out' ? state.group : !state.group) { state.group = null; location.reload(); }
};
async function noBook() {
  await dropBook(); book = ix = null; facet = null; picks = [];
  for (const id of ['list', 'read', 'picks']) $(id).replaceChildren();
  for (const id of ['next', 'adding', 'also', 'picks']) $(id).hidden = true;
  document.body.classList.remove('reading'); $('count').textContent = 'No songbook on this device.';
}
// The Srimad Bhagavatham is the second tab at the top. Members see the tabs only while it's open to them.
function drawBhagavatham() { $('areas').hidden = !PUB && !state.group?.bh && !(publisher() && state.group.bh === 0); }
function dropBhagavatham() { try { indexedDB.deleteDatabase('kriti-bhagavatham'); } catch {} }
async function leave() {
  dropBhagavatham();
  player?.close(); await dropAudio();
  fresh = null; state.group = null; putAway(); state.lists = []; state.removed = []; target = listId = null;
  if (book?.from === 'group') {
    await noBook();
  } else update();
  drawBhagavatham(); await keep(); tabs?.postMessage('out');
}
$('join').onsubmit = e => { e.preventDefault(); const pass = group.typedCode($('pass').value.trim()), name = $('join-name').value; if (!W.goodName(name)) { say(W.NEEDED); $('join-name').focus(); return; } if (!pass.trim()) { $('pass').focus(); return; } job(async () => { say('Opening…'); state.name = W.cleanName(name); await refresh(pass); tabs?.postMessage('in'); page = 'menu'; $('pass').value = ''; if (state.group.role === 'user' && book) { $('book').close(); } return ''; }); };
$('check').onclick = () => job(async () => { say('Checking…'); return await refresh(state.group.pass, true) ? 'Updated.' : 'You have the latest book and folders.'; });
$('sees').onchange = e => { const sees = e.target.value; job(async () => { await group.ask('sees', state.group.pass, { sees }); state.group.sees = sees; await keep(); return sees === 'all' ? 'Members can now see the whole book.' : 'Members now see only the songs in your published folders.'; }); };
$('pubbook').onclick = () => job(shareBook);
// ---- How many use the app ----
async function drawWho() {
  const put = (total, people = [], rest = '') => { $('who-total').textContent = total; $('who-list').replaceChildren(...people.map(p => el('li', {}, el('b', { textContent: p.name }), ...(p.publisher ? [el('i', { textContent: 'publisher' })] : []), el('span', { textContent: p.when + (p.devices > 1 ? `, ${p.devices} devices` : '') }))), ...(rest ? [el('li', { textContent: rest })] : []));
    // The most recent few, so a big group doesn't make a long page.
    const more = [...$('who-list').children].slice(8, people.length);
    if (more.length > 1) { for (const m of more) m.hidden = true; more[0].before(el('li', {}, el('button', { id: 'who-all', textContent: `Show all ${people.length.toLocaleString()} names`, onclick(e) { for (const m of more) m.hidden = false; e.target.parentNode.remove(); } }))); } };
  put('Checking…');
  try { const s = W.summary((await group.ask('who', state.group.pass)).who); put(s.total, s.people, s.rest); }
  catch (e) { put(e.code === 'old-script' ? 'To see how many use the app, copy the newer script into your Google project and deploy a new version.' : e.friendly || 'Couldn’t get the count. Please try again.'); }
}
// Everyone gives a first name once on each device. It isn't asked for in the middle of a song, or without a connection.
// Most people type it with the passcode. This box is for those who scan the QR code, or came in before names were asked for.
// Once they are in, there is one box for the first name and, if they like, an email address, phone number and state. It comes once on each device.
const aboutMe = () => ({ who: state.who, name: state.name || '', place: country(), ...(state.more ? { more: state.more } : {}) });
const MORE = ['email', 'phone', 'state'];
function fillMe(x) {
  $(x + '-name').value = state.name || ''; for (const k of MORE) $(x + '-' + k).value = state.more?.[k] || '';
  $(x + '-email').closest('.more').hidden = !state.group?.details;
}
const readMe = x => state.group?.details ? { email: $(x + '-email').value.trim(), phone: $(x + '-phone').value.trim(), state: stateName($(x + '-state').value) } : undefined;
function askName() {
  if (!counted() || W.goodName(state.name) && (state.asked || !state.group.details) || document.querySelector('dialog[open]') || (open && performance.now() > 20000)) return;
  fillMe('hello'); $('hello-say').textContent = ''; $('hello').showModal(); $('hello').scrollTop = 0;
}
// Kept on the device and sent now. Without a connection it goes along the next time the app checks for songs.
async function setMe(x) {
  state.name = W.cleanName($(x + '-name').value); const more = readMe(x); if (more) { state.more = more; state.asked = true; } await keep(); tabs?.postMessage('me');
  const g = state.group; group.ask('get', g.pass, { ...aboutMe(), book: g.bookVersion, lists: g.listsVersion }).catch(() => {});
}
$('hello-form').onsubmit = async e => {
  e.preventDefault();
  if (!W.goodName($('hello-name').value)) { $('hello-say').textContent = W.NEEDED; $('hello-name').focus(); return; }
  await setMe('hello'); $('hello').close();
};
$('hello').addEventListener('cancel', e => e.preventDefault());
for (const id of ['hello', 'book', 'qrbox', 'edit', 'song', 'star']) $(id).addEventListener('close', askName);
$('me').onsubmit = e => { e.preventDefault(); if (!W.goodName($('my-name').value)) { say(W.NEEDED); $('my-name').focus(); return; } job(async () => { await setMe('my'); return 'Saved. Thank you.'; }); };
// ---- Songs added by hand ----
let draft = null; // the song being written: its id, its photos, and how it looked at the start
const FIELDS = [...Object.keys(E.PARTS), 'note'];
const written = () => ({ ...Object.fromEntries(FIELDS.map(k => [k, $('s-' + k).value])), photos: draft.photos });
const songSay = t => { $('s-say').textContent = t; };
function drawPhotos() {
  $('s-photos').replaceChildren(...draft.photos.map((p, i) => el('div', {}, el('img', { src: p, alt: `Photo ${i + 1}` }), el('button', { type: 'button', textContent: '×', ariaLabel: `Remove photo ${i + 1}`, onclick() { draft.photos.splice(i, 1); drawPhotos(); } }))));
}
function editSong(s, noteOnly = false) {
  if (publisher() && book.from !== 'group') { openBook('songs'); say('Publish this device’s book first. Then you can add to it.'); return; }
  if ($('book').open) $('book').close();
  const inBook = !!s && !s.mine;
  draft = { id: s?.id || own.newSongId(), photos: [...(s?.photos || [])], inBook };
  $('song-title').textContent = noteOnly ? s.title : inBook ? 'Edit song' : s ? 'Edit custom song' : 'New custom song';
  $('song-form').classList.toggle('only-note', noteOnly);
  // The book's songs have a box for each kind of letters; a custom song has one box for all of them.
  $('s-lyrics-label').textContent = inBook ? 'English letters' : 'Lyrics';
  for (const k of ['tamil', 'sanskrit']) $(`s-${k}-box`).hidden = !(inBook && s[k]);
  $('s-pick').hidden = $('s-photos').hidden = inBook;
  const lang = $('s-language'); if (s?.language && ![...lang.options].some(o => o.value === s.language)) lang.add(new Option(s.language));
  for (const k of FIELDS) $('s-' + k).value = (k === 'lyrics' && !inBook ? own.joined(s) : !inBook && ['tamil', 'sanskrit'].includes(k) ? '' : s?.[k]) || '';
  $('s-more').open = !!s && !!(s.ragam || s.deity || s.composer || s.language);
  $('s-delete').hidden = !s || (inBook && !s.was); unsure(); drawPhotos(); songSay('');
  draft.first = written(); draft.start = JSON.stringify(draft.first);
  $('song').showModal(); $('song').scrollTop = 0;
  if (noteOnly) $('s-video').focus();
}
const unsure = () => { for (const [id, t] of [['s-delete', draft?.inBook ? 'Go back to the book’s version' : 'Delete this song'], ['s-close', 'Cancel']]) { delete $(id).dataset.sure; $(id).textContent = t; } };
const sure = (id, t) => { const b = $(id); if (b.dataset.sure) return true; unsure(); b.dataset.sure = 1; b.textContent = t; return false; };
// Publishes first and changes this device after, so a failure leaves everything as it was, with the words still in the form.
async function songJob(text, f) {
  if (busy) return;
  busy = true; songSay(text); for (const b of $('song').querySelectorAll('button,input,textarea,select')) b.disabled = true;
  let done = false;
  try { done = await f(); } catch (e) { console.error(e); songSay(e.friendly || 'That didn’t work. What you wrote is still here, so please try again.'); }
  busy = false; for (const b of $('song').querySelectorAll('button,input,textarea,select')) b.disabled = false;
  return done;
}
async function putSongs(f) {
  if (publisher()) await refresh(state.group.pass);
  const b = { ...book, songs: f(book.songs) };
  if (own.tooMany(b.songs)) throw Object.assign(new Error('Too many photos'), { friendly: 'The songbook is full of photos. Remove some from other songs, or type the lyrics instead.' });
  if (publisher()) { const r = await group.ask('book', state.group.pass, { data: { edition: b.edition, scripts: b.scripts || '', name: b.name, songs: b.songs } }); state.group.bookVersion = r.version; }
  useBook(b); await saveBook(b); await keep();
}
// Drive recordings are copied into the group's folder, because phones can't play straight from someone's Drive.
async function takeAudio() {
  const copy = async (f, inNote) => {
    if (draft.links?.has(f.id)) return '';
    if (!publisher()) throw Object.assign(new Error('No group'), { friendly: 'Drive recordings only work in a group’s songbook. Sign in first, or use a YouTube link.' });
    try { return (await group.ask('audio-add', state.group.pass, f)).id; } catch (e) {
      if (inNote && e.code === 'not-audio') return ''; // some other kind of file: it stays a link
      // Saving again keeps a file in the note that Google can't open as a plain link.
      if (inNote && e.code === 'no-file') { (draft.links ||= new Set()).add(f.id); e.friendly += ' Or tap Save song again to keep it as a plain link.'; }
      throw e;
    }
  };
  if ($('s-video').value !== draft.first.video && !E.audioId($('s-video').value) && E.driveFile($('s-video').value)) $('s-video').value = E.audioLink(await copy(E.driveFile($('s-video').value)));
  $('s-note').value = await E.copyAudio($('s-note').value, f => copy(f, true));
  return true;
}
async function getSound(id, progress) {
  const kept = await loadAudio(id); if (kept) return kept;
  if (!state.group) throw Object.assign(new Error('No group'), { friendly: 'Sign in to the group to hear this recording.' });
  const bits = []; let type = '', parts = 1;
  for (let part = 0; part < parts; part++) {
    let r; for (let tries = 0; !r; tries++) try { r = await group.ask('audio', state.group.pass, { id, part }); } catch (e) { if (tries || !['offline', 'script-failed'].includes(e.code)) throw e; }
    const text = atob(r.data), bytes = new Uint8Array(text.length); for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    bits.push(bytes); type = r.type; parts = r.parts; progress(Math.round((part + 1) / parts * 100));
  }
  const blob = new Blob(bits, { type }); if (state.group) await saveAudio(id, type, await blob.arrayBuffer());
  return blob;
}
$('song-form').onsubmit = async e => {
  e.preventDefault();
  // Tidied before it is compared or saved, so what is stored is always a plain YouTube address.
  if ($('s-video').value !== draft.first.video) {
    const typed = $('s-video').value.trim(), link = E.audioId(typed) ? typed : E.videoLink(typed);
    if (link === null && !E.driveFile(typed)) return songSay('That doesn’t look like a YouTube or Google Drive audio link. Tap Share there, then Copy link, and paste it here.');
    if (link !== null) $('s-video').value = link;
  }
  if (['s-video', 's-note'].some(id => $(id).value !== draft.first[id.slice(2)] && /(drive|docs)\.google\.com/i.test($(id).value))) { if (!await songJob('Copying the recording…', takeAudio)) return; }
  if (draft.inBook) {
    // Only what was changed here counts as an edit.
    const now = written(), changes = Object.fromEntries(FIELDS.filter(k => now[k] !== draft.first[k]).map(k => [k, now[k]]));
    if (!now.title.trim() || !now.lyrics.trim()) return songSay('The title and the English letters can’t be empty.');
    if (!Object.keys(changes).length || await songJob('Saving…', async () => { await putSongs(songs => songs.map(x => x.id === draft.id ? E.edit(x, changes) : x)); return true; })) { $('song').close(); show(); }
    return;
  }
  const s = own.makeSong(draft.id, written());
  if (!s.title) return songSay('Please give the song a title.');
  if (!s.lyrics && !s.photos.length) return songSay('Type the lyrics or add a photo.');
  if (await songJob('Saving…', async () => { await putSongs(songs => own.put(songs, s)); return true; })) { $('song').close(); go(s.id); show(); }
};
$('s-file').onchange = async e => {
  const files = [...e.target.files], room = own.PHOTOS - draft.photos.length; e.target.value = '';
  await songJob('Getting the photos ready…', async () => {
    for (const f of files.slice(0, room)) { draft.photos.push(await own.shrink(f)); drawPhotos(); }
    songSay(files.length > room ? `A song can have up to ${own.PHOTOS} photos, so the rest were left out.` : '');
  });
};
$('s-delete').onclick = async () => {
  if (!sure('s-delete', draft.inBook ? 'Tap again to undo your edits' : 'Tap again to delete for everyone')) return;
  if (draft.inBook) {
    if (await songJob('Undoing…', async () => { await putSongs(songs => songs.map(x => x.id === draft.id ? E.withNote(E.plain(x), x.note) : x)); return true; })) { $('song').close(); show(); } else unsure();
    return;
  }
  if (await songJob('Deleting…', async () => { await putSongs(songs => songs.filter(x => x.id !== draft.id)); return true; })) { $('song').close(); go(''); } else unsure();
};
const cancelSong = () => { if (!busy && (JSON.stringify(written()) === draft.start || sure('s-close', 'Tap again to discard what you wrote'))) $('song').close(); };
$('s-close').onclick = cancelSong;
// Closing the photo chooser also sends a cancel event, which isn't meant for the form.
$('song').addEventListener('cancel', e => { if (e.target !== $('song')) return; e.preventDefault(); cancelSong(); });
$('newsong').onclick = () => editSong();
// ---- Sharing: one link and QR code for good, and a passcode that changes ----
let qrFile = null;
function drawShare(note) {
  const p = state.group.passcode;
  $('qr-pass').replaceChildren(...(p ? ['Member passcode', el('b', { textContent: p })] : ['No passcode to show yet']));
  $('qr-say').textContent = note || (p ? 'The link and QR code have it in them, so people get straight in. After you make a new passcode, share them again: the old ones still open the app, but ask for the passcode.' : (state.group.shared ? '' : 'If another publisher made one, ask them for it. ') + 'Tap New passcode to make one. Any passcode, link or QR code you shared before will stop letting people in.');
  $('qr-copy').textContent = 'Copy link';
  drawQr(p);
  delete $('qr-new').dataset.sure; $('qr-new').textContent = 'New passcode';
}
async function openShare() {
  $('book').close(); drawShare(); $('qrbox').showModal(); $('qrbox').scrollTop = 0;
  checkPasscode();
}
// Made again whenever the passcode changes. The last picture goes first, so an old one can't be shared by mistake.
let qrLink = '';
async function drawQr(p) {
  const link = group.scanLink(group.appLink(), p); if (link === qrLink) return;
  qrLink = link; qrFile = null; $('qr-img').hidden = $('qr-share').disabled = true;
  $('qr-about').textContent = p ? 'People who scan this get straight in, with no passcode to type.' : 'This opens the app, and people then type the passcode.';
  const blob = await poster(link, p).catch(() => null); if (link !== qrLink) return;
  if (!blob) { qrLink = ''; $('qr-about').textContent = 'The QR code couldn’t be drawn. Close this and open it again.'; return; }
  URL.revokeObjectURL($('qr-img').src); $('qr-img').src = URL.createObjectURL(blob); $('qr-img').hidden = $('qr-share').disabled = false;
  qrFile = new File([blob], p ? `kriti-qr-${p.replace(/\W+/g, '')}.png` : 'kriti-qr.png', { type: 'image/png' });
}
// The passcode may have been changed from another of the publisher's devices.
async function checkPasscode() {
  const p = state.group?.passcode;
  try { await refresh(state.group.pass); } catch { return; } // offline: keep showing the last one known
  const g = state.group;
  if (g?.shared) {
    if (g.passcode !== p) { drawRow(); drawShare(p && g.passcode ? 'The passcode was changed on another device. This is the current one.' : ''); }
    return;
  }
  // The older script doesn't say what the passcode is, only whether this one still works.
  if (!p || g?.passcode !== p) return;
  try { await group.ask('get', p, { book: g.sees === 'all' ? g.bookVersion : `${g.bookVersion}/${g.listsVersion}`, lists: g.listsVersion }); }
  catch (e) { if (e.code === 'wrong-code' && state.group?.passcode === p) { state.group.passcode = undefined; keep(); drawRow(); drawShare('The passcode was changed on another device. To see one here, make a new one.'); } }
}
// The publisher sees the passcode beside the app's name. Members never do.
function drawCode() {
  const p = publisher() && state.group.passcode;
  $('code').hidden = !p; $('code').classList.toggle('long', !!p && p.length > 4); $('code').replaceChildren(...(p ? ['Member passcode: ', el('b', { textContent: p })] : []));
}
$('code').onclick = () => openShare();
function drawRow() {
  const p = state.group?.passcode;
  $('row-share').replaceChildren(...(p ? ['Member passcode', el('strong', { textContent: p })] : ['Link, QR code and passcode']));
}
$('qr').onclick = openShare;
$('qr-new').onclick = async e => {
  const b = e.target;
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again: the old one stops for everyone'; return; }
  b.disabled = $('qr-copy').disabled = true; $('qr-say').textContent = 'Making a new passcode…';
  const p = group.newPasscode(state.group.passcode); let note;
  try { await group.ask('passcode', state.group.pass, { passcode: p }); state.group.passcode = p; await keep(); note = 'This is the new passcode. The old one has stopped, so send this or the new QR code to your group.'; }
  catch (err) { console.error(err); note = err.friendly || 'That didn’t work. Please try again.'; }
  b.disabled = $('qr-copy').disabled = false; drawShare(note); $('qrbox').scrollTop = 0;
};
$('qr-copy').onclick = async e => { try { await navigator.clipboard.writeText(group.scanLink(group.appLink(), state.group.passcode)); e.target.textContent = 'Link copied'; } catch { e.target.textContent = 'Couldn’t copy'; } };
$('qr-close').onclick = () => $('qrbox').close();
$('qr-menu').onclick = () => { $('qrbox').close(); openBook('menu'); };
$('qr-share').onclick = async () => {
  if (!qrFile) return;
  if (navigator.canShare?.({ files: [qrFile] })) { try { await navigator.share({ files: [qrFile] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  el('a', { href: $('qr-img').src, download: qrFile.name }).click();
};
$('show-pass').onchange = e => { $('pass').type = e.target.checked ? 'text' : 'password'; };
// Someone scanned a QR code, which carries the passcode. A publisher stays one, and an old code never takes away access a member already has.
async function scanned(code) {
  history.replaceState(null, '', location.pathname + location.search);
  if (!group.ready || PUB || publisher()) return false; // the publishers' link never opens with a passcode
  if (!book) $('count').textContent = 'Opening the songbook…';
  try { await refresh(code); tabs?.postMessage('in'); $('book').close(); }
  catch (e) {
    if (state.group) return false;
    console.error(e);
    if (!book) $('count').textContent = 'No songbook on this device yet.';
    openBook(); say(e.code === 'wrong-code' ? 'That one has an older passcode. Type the newest one from your group.' : e.friendly || 'That didn’t work. Please scan it or tap it again.');
  }
  return true;
}
$('discard').onclick = () => { const b = $('discard'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = discardAsk(); return; } job(async () => { say('Discarding…'); await discard(); return 'Discarded. This device now has what everyone else has.'; }); };
$('leave').onclick = () => job(async () => { await leave(); return 'Signed out.'; });
$('update').onclick = () => { openBook('menu'); if (publisher()) checkPasscode(); };
$('close').onclick = () => $('book').close();

state = { ...state, ...await loadState() }; drawBhagavatham();
nameMenu(); drawCode();
const saved = await loadBook(), invite = group.inviteCode(location.hash);
if (saved) useBook(saved);
const scannedIn = !!invite && await scanned(invite);
if (scannedIn) { /* refreshed already */ }
else if (!saved) { $('count').textContent = 'No songbook on this device yet.'; openBook(); }
// Quietly look for new songs and lists, on opening and on coming back to the app.
// A new passcode locks the group's songs; being offline doesn't.
let looked = 0;
async function look() {
  if (!group.ready || !state.group || busy || scroller?.playing || player?.playing || document.querySelector('#edit[open],#song[open],#qrbox[open],#star[open]') || Date.now() - looked < 20000) return;
  looked = Date.now();
  try { if (publisher()) { await refresh(state.group.pass, true); if (!state.group.shared) checkPasscode(); } else await refresh(state.group.pass, true); }
  catch (e) {
    if (e.code !== 'wrong-code' && e.code !== 'moved') return;
    await leave(); openBook();
    say(e.code === 'moved' ? MOVED : PUB ? 'The publisher password was changed. Type the new one.' : 'There’s a new passcode. Type the newest one from your group.');
  }
}
if (!scannedIn) look();
document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
for (const e of ['pageshow', 'online']) addEventListener(e, look);
setInterval(() => { if (!document.hidden) look(); }, 300000); // for an app that is never closed
// ---- iPhone keyboard ----
// The keyboard slides the page up and can leave it there with the top out of reach, so put it back,
// and fit open windows into the space the keyboard leaves.
const view = window.visualViewport;
const fit = () => { root.style.setProperty('--vt', Math.max(0, view.offsetTop) + 'px'); root.style.setProperty('--vh', view.height + 'px'); };
if (view) { view.addEventListener('resize', fit); view.addEventListener('scroll', fit); fit(); }
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input,textarea,select')) scrollTo(0, 0); }, 60));
// ---- New versions of the app ----
// Fetches the app's own files again. Songs, lists and sign-in are kept separately and aren't touched.
$('fresh').onclick = () => job(async () => {
  say('Getting the latest version…');
  const files = new Set(['./', ...performance.getEntriesByType('resource').map(r => r.name).filter(u => u.startsWith(location.origin) && !u.includes('/exec'))]);
  try { if (!navigator.onLine) throw new Error('offline'); await Promise.all([...files].map(async f => { if (!(await fetch(f, { cache: 'reload' })).ok) throw new Error(f); })); }
  catch (e) { throw Object.assign(e, { friendly: 'Couldn’t reach the latest version. Check your connection and try again.' }); }
  await (await navigator.serviceWorker?.getRegistration())?.update().catch(() => {});
  location.reload();
  return 'Reloading…';
});
// A newer version loads by itself when that won't disturb anyone, and otherwise offers a button. The search, the song and the place in it are kept.
let newer = false, back = 0, touched = Date.now();
const writing = () => busy || document.querySelector('#edit[open],#song[open],#star[open]') || $('hello-name').value && $('hello').open || (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && document.activeElement.value && Date.now() - touched < (document.activeElement === $('q') ? 4000 : 60000));
const reload = () => {
  if (open) try { sessionStorage.setItem(TAB + '-at', JSON.stringify({ id: open, top: $('read').scrollTop })); } catch {}
  location.reload();
};
function swap() {
  if (!newer) return;
  // Coming back to the app is a good moment, and so is a list that nobody has touched for a while. A song on the screen may be being sung.
  const calm = Date.now() - back < 15000 || (!open && Date.now() - touched > 20000);
  if (calm && !writing() && !scroller?.playing && !player?.playing && !document.querySelector('#qrbox[open]')) return reload();
  $('newer').hidden = false;
}
$('newer').onclick = reload;
for (const e of ['pointerdown', 'keydown', 'wheel']) addEventListener(e, () => { touched = Date.now(); back = 0; }, { capture: true, passive: true });
if ('serviceWorker' in navigator) {
  const had = navigator.serviceWorker.controller?.scriptURL === new URL('./sw.js', location).href; // not another link's
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { newer = true; swap(); } });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
    let asked = Date.now();
    const check = () => { if (document.hidden) return; swap(); if (Date.now() - asked > 5000) { asked = Date.now(); reg.update().catch(() => {}); } };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { back = Date.now(); check(); } });
    addEventListener('pageshow', e => { if (e.persisted) { back = Date.now(); check(); } });
    addEventListener('online', check);
    setInterval(() => { if (newer) swap(); }, 5000);
    setInterval(check, 600000); // for an app that is never closed
  }).catch(() => {});
}
