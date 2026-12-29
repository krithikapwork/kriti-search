import { prepare, search, mark, words, sound } from './search.js';
import { makeGroups, findGroups, FACETS } from './groups.js';
import { loadBook, saveBook, dropBook, loadState, saveState, convert, addScripts } from './book.js';
import * as group from './group.js';
import { poster } from './qr.js';
import * as L from './lists.js';
import * as own from './own.js';
const $ = id => document.getElementById(id), root = document.documentElement;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
let groups, ix, byId, titlesOnly = '', found = { hits: [], sounds: [] }, shown = 0, open = null;
let picks = [], facet = null; // chosen group keys, and the browse list that is open ('lists' for song lists)
let advanced = false; // whether the browse buttons are showing
let listId = null, target = null; // the song list being viewed, and the one songs are being added to
let state = { lists: [], removed: [], group: null }; // kept on this device

const marked = (text, sounds) => mark(text, sounds).map(p => p.on ? el('mark', { textContent: p.t }) : p.t);

function more() {
  const frag = document.createDocumentFragment();
  for (const h of found.hits.slice(shown, shown + 60)) {
    const b = el('button', {}, el('b', {}, ...marked(h.s.title, found.sounds)));
    b.dataset.id = h.s.id;
    if (h.s.id === open) b.setAttribute('aria-current', 'true');
    if (h.line) b.append(el('span', { className: 'ln' }, ...marked(h.line, found.sounds)));
    b.append(el('span', { textContent: [h.s.deity, h.s.ragam, place(h.s)].filter(Boolean).join(' · ') }));
    frag.append(target ? el('li', { className: 'row' }, b, addButton(h.s)) : el('li', {}, b));
  }
  shown += 60; $('list').append(frag);
}
const place = s => s.page ? 'p. ' + s.page : 'custom song';
const chosen = () => picks.map(k => groups.byKey.get(k));
const count = (n, one, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const label = g => `${FACETS[g.facet]}: ${g.name}`;
function pick(g, alone) {
  picks = [...(alone ? [] : picks.filter(k => groups.byKey.get(k).facet !== g.facet)), g.key];
  facet = listId = null; advanced = false; $('q').value = ''; update(); go('');
}
function update() {
  if (!ix) return;
  const q = $('q').value;
  $('clear').hidden = !q;
  const goal = target && getList(target);
  if (!goal) target = null;
  $('adding').hidden = !goal;
  if (goal) $('adding').replaceChildren(el('span', { textContent: `Adding to ${goal.name}: ${count(goal.songs.length, 'song')}` }), el('button', { textContent: 'Done', onclick() { openList(goal.id); } }));
  if (facet) advanced = facet !== 'lists';
  $('tabs').hidden = !advanced; $('more').setAttribute('aria-expanded', advanced); $('more').textContent = advanced ? 'Close advanced search' : 'Advanced search';
  $('lists').setAttribute('aria-pressed', facet === 'lists');
  const coming = !q && !picks.length && !facet && !target && L.next(state.lists);
  $('next').hidden = !coming;
  if (coming) { $('next').replaceChildren(el('b', { textContent: coming.name }), `${L.day(coming.date)}, ${count(coming.songs.length, 'song')}`); $('next').onclick = () => openList(coming.id); }
  for (const b of $('tabs').children) b.setAttribute('aria-pressed', b === custom ? picks.includes('main:custom') : b.dataset.facet === facet);
  custom.hidden = !groups.byKey.has('main:custom');
  $('q').placeholder = facet && facet !== 'lists' ? `Find a ${FACETS[facet].toLowerCase()}` : 'Title, lyrics or page number';
  $('picks').hidden = !picks.length;
  $('picks').replaceChildren(...chosen().map(g => el('button', { textContent: label(g) + ' ×', ariaLabel: 'Remove ' + label(g), onclick() { picks = picks.filter(k => k !== g.key); update(); } })));
  $('list').replaceChildren(); $('left').scrollTop = 0;
  facet === 'lists' ? showLists() : facet ? browse(q) : results(q);
  try { sessionStorage.setItem('kirtan-view', JSON.stringify({ q, picks, facet, listId, target })); } catch {}
}
// ---- Song lists ----
const getList = id => state.lists.find(l => l.id === id);
const publisher = () => state.group?.role === 'publisher';
const mayAdd = () => !group.ready || publisher(); // members only read lists
const mayEdit = l => !group.ready || publisher() || l.dirty || !l.rev;
const waiting = () => state.removed.length + state.lists.filter(l => l.dirty).length;
const member = () => state.group?.role === 'user';
const keep = () => { nameMenu(); return saveState(state); };
// Members only have About, so their button says so. The publisher gets a menu.
const nameMenu = () => { const t = member() ? 'About' : group.ready && !state.group ? 'Sign in' : '☰', b = $('update'); b.textContent = t; b.classList.toggle('burger', t === '☰'); t === '☰' ? b.setAttribute('aria-label', 'Menu') : b.removeAttribute('aria-label'); };
function openList(id) { facet = 'lists'; listId = id; target = null; $('q').value = ''; update(); go(''); }
// Syncing replaces the events with fresh copies, so always change the current one, not the copy a button or form was opened with.
function change(l, f) {
  let now = getList(l.id);
  if (!now) state.lists.push(now = l);
  f(now); now.dirty = true; keep(); update();
}
function toggle(l, s) {
  change(l, l => { const i = l.songs.findIndex(x => x.id === s.id); if (i < 0) l.songs.push({ id: s.id, title: s.title }); else l.songs.splice(i, 1); });
}
function addButton(s) {
  const l = getList(target), on = l.songs.some(x => x.id === s.id);
  const b = el('button', { className: 'add', textContent: on ? 'Added' : 'Add', ariaLabel: `${on ? 'Remove' : 'Add'} ${s.title}`, onclick() {
    const top = $('left').scrollTop, n = shown; toggle(l, s); while (shown < n && shown < found.hits.length) more(); $('left').scrollTop = top;
  } });
  b.setAttribute('aria-pressed', on);
  return b;
}
function status(l) { return !l.dirty ? '' : publisher() ? 'not published yet' : 'only on this device'; }
function publishBar() {
  const n = waiting();
  if (publishing) return [el('button', { className: 'main', textContent: 'Publishing…', disabled: true })];
  return publisher() && n ? [el('button', { className: 'main', textContent: 'Publish to everyone', onclick: publishLists })] : [];
}
function showLists() {
  $('also').hidden = true; found = { hits: [], sounds: [] };
  const l = listId && getList(listId);
  if (l) return showList(l);
  listId = null;
  const { coming, past } = L.sorted(state.lists);
  $('count').replaceChildren(el('span', { textContent: state.lists.length ? count(state.lists.length, 'event') : 'No event songs yet.' }), ...publishBar());
  const row = l => { const b = el('button', {}, el('b', { textContent: l.name }), el('span', { textContent: [l.date && L.day(l.date), count(l.songs.length, 'song'), status(l)].filter(Boolean).join(' · ') })); b.dataset.list = l.id; return el('li', {}, b); };
  if (mayAdd()) $('list').append(el('li', {}, el('button', { className: 'new', textContent: '+ New event', onclick: () => editList() })), ...(book ? [el('li', {}, el('button', { className: 'new', textContent: '+ New custom song', onclick: () => editSong() }))] : []));
  $('list').append(...coming.map(row));
  if (publisher() && state.group.sees === 'lists') $('list').prepend(el('li', { className: 'hint', textContent: 'Members can see only the songs in your published events.' }));
  if (past.length) $('list').append(el('li', { className: 'head', textContent: 'Past events' }), ...past.map(row));
}
function showList(l) {
  const edit = mayEdit(l), have = l.songs.map(s => byId.get(s.id)).filter(Boolean);
  found = { hits: have.map(s => ({ s, line: '' })), sounds: [] };
  const acts = el('div', { className: 'acts' }, ...publishBar());
  if (edit) acts.append(el('button', { textContent: 'Add songs', onclick() { target = l.id; facet = null; listId = null; picks = []; update(); go(''); $('q').focus(); } }), el('button', { textContent: 'Name and date', onclick: () => editList(l) }));
  acts.append(el('button', { textContent: 'Copy as message', async onclick(e) {
    const text = L.asText({ ...l, songs: l.songs.map(s => ({ ...s, page: byId.get(s.id)?.page })) }, location.href.split('#')[0]);
    try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Couldn’t copy'; }
  } }));
  if (edit) acts.append(...(mayAdd() ? [el('button', { textContent: 'Use again', onclick() { const c = { ...structuredClone(l), id: L.newId(), rev: '', date: '', dirty: true }; state.lists.push(c); keep(); openList(c.id); editList(c); } })] : []),
    el('button', { textContent: 'Delete', onclick(e) {
      if (e.target.dataset.sure) { const now = getList(l.id) || l; state.lists = state.lists.filter(x => x.id !== l.id); if (now.rev) state.removed.push({ id: l.id, rev: now.rev }); keep(); listId = null; update(); }
      else { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to delete'; }
    } }));
  $('count').replaceChildren(el('button', { id: 'reset', textContent: 'All events', onclick() { listId = null; update(); } }));
  $('list').append(el('li', { className: 'listhead' }, el('h2', { textContent: l.name }), el('p', { textContent: [l.date && L.day(l.date), count(l.songs.length, 'song'), status(l)].filter(Boolean).join(' · ') }), ...(l.note ? [el('p', { textContent: l.note })] : []), acts));
  l.songs.forEach((x, i) => {
    const s = byId.get(x.id);
    const b = el('button', { disabled: !s }, el('b', { textContent: `${i + 1}. ${s ? s.title : x.title}` }), el('span', { textContent: s ? [s.deity, s.ragam, place(s)].filter(Boolean).join(' · ') : 'Not in the book on this device' }));
    if (s) b.dataset.id = s.id;
    const li = el('li', { className: 'row' }, b);
    if (edit) {
      const move = d => () => { const top = $('left').scrollTop; change(l, l => { l.songs.splice(i + d, 0, ...l.songs.splice(i, 1)); }); $('left').scrollTop = top; };
      li.append(el('div', { className: 'tools' }, el('button', { textContent: '↑', ariaLabel: 'Move up', disabled: !i, onclick: move(-1) }), el('button', { textContent: '↓', ariaLabel: 'Move down', disabled: i === l.songs.length - 1, onclick: move(1) }), el('button', { textContent: '×', ariaLabel: 'Remove from event', onclick() { const top = $('left').scrollTop; change(l, l => { l.songs.splice(i, 1); }); $('left').scrollTop = top; } })));
    }
    $('list').append(li);
  });
}
let editing = null;
function editList(l) {
  editing = l || null;
  $('edit-title').textContent = l ? 'Name and date' : 'New event';
  $('l-name').value = l?.name || ''; $('l-date').value = l?.date || ''; $('l-note').value = l?.note || '';
  $('edit').showModal();
}
$('edit-close').onclick = () => $('edit').close();
$('edit-form').onsubmit = e => {
  e.preventDefault();
  const v = { name: $('l-name').value.trim(), date: $('l-date').value, note: $('l-note').value.trim() };
  if (!v.name) return;
  $('edit').close();
  if (editing) change(editing, l => Object.assign(l, v));
  else { const l = { id: L.newId(), ...v, songs: [], rev: '', dirty: true }; state.lists.push(l); keep(); openList(l.id); }
};
let publishing = false;
async function publishLists() {
  if (publishing) return;
  publishing = true; let trouble = '', copied = false; update();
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
  if (copied) trouble = 'Someone else had changed the same event, so both copies are here.';
  if (trouble) $('count').prepend(el('span', { textContent: trouble + ' ' }));
}

function browse(q) {
  // Counts allow for the other choices already made.
  const others = chosen().filter(g => g.facet !== facet), keys = words(q).map(sound);
  const rows = groups.all.filter(g => g.facet === facet && keys.every(w => words(g.name).some(x => sound(x).includes(w))))
    .map(g => ({ g, n: others.length ? [...g.songs].filter(id => others.every(o => o.songs.has(id))).length : g.songs.size })).filter(r => r.n);
  if (facet !== 'category' && facet !== 'ragam' && facet !== 'album') rows.sort((a, b) => b.n - a.n);
  $('also').hidden = true;
  $('count').replaceChildren(el('span', { textContent: rows.length ? count(rows.length, FACETS[facet].toLowerCase(), { category: 'categories', deity: 'deities' }[facet]) : 'Nothing by that name here.' }), el('button', { id: 'reset', textContent: 'Close list', onclick() { facet = null; $('q').value = ''; update(); } }));
  $('list').append(...rows.map(({ g, n }) => { const b = el('button', { className: 'val' }, el('b', { textContent: g.name }), el('span', { textContent: n.toLocaleString() })); b.dataset.group = g.key; return el('li', {}, b); }));
}
function results(q) {
  const inside = chosen();
  const { open: opened, also } = q.trim() ? findGroups(groups, q) : { open: null, also: inside.length === 1 && inside[0].parts?.length > 1 ? inside[0].parts : [] };
  const asGroup = opened && titlesOnly !== q ? opened : null;
  found = q.trim() && !asGroup ? search(ix, q) : { hits: ix.sorted, sounds: [] };
  const all = asGroup ? [...inside, asGroup] : inside;
  if (all.length) found = { ...found, hits: found.hits.filter(h => all.every(g => g.songs.has(h.s.id))) };
  const n = found.hits.length;
  $('count').replaceChildren(el('span', { textContent: !ix.sorted.length ? 'No songs have been shared yet. Check again soon.' : !n ? 'No songs match. Try fewer words, or just the part you remember.' : (asGroup ? label(asGroup) + ', ' : '') + count(n, 'song') + (found.fuzzy ? ', closest spellings' : '') }));
  if (!n && q.trim() && mayAdd()) $('count').append(el('button', { id: 'reset', textContent: 'Add a custom song', onclick: () => editSong() }));
  if (picks.includes('main:custom') && mayAdd()) $('count').append(el('button', { id: 'reset', textContent: '+ New custom song', onclick: () => editSong() }));
  if (opened) $('count').append(el('button', { id: 'reset', textContent: asGroup ? 'Search lyrics instead' : 'Show the group', onclick() { titlesOnly = asGroup ? q : ''; update(); } }));
  $('also').hidden = !also.length;
  $('also').replaceChildren(...also.map(g => el('button', { textContent: `${g.facet === 'category' ? g.name : label(g)} (${g.songs.size})`, onclick: () => pick(g) })));
  shown = 0; more();
}
const SCRIPTS = [['lyrics', 'English'], ['tamil', 'தமிழ்'], ['sanskrit', 'संस्कृत']];
const go = id => { location.hash = id ? 'song-' + id : 'songs'; };
const setQuery = q => { facet = listId = null; picks = []; $('q').value = q; update(); };

function show() {
  if (!ix) return;
  const s = byId.get(location.hash.replace('#song-', '')), read = $('read');
  open = s ? s.id : null;
  document.body.classList.toggle('reading', !!s);
  for (const b of $('list').querySelectorAll('button')) b.dataset.id === open ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
  read.scrollTop = 0;
  if (!s) {
    const tries = ['krsna', 'enna solli alaithal', 'utsavam kirtanai', 'canto 10', 'pancha stuti', 'desh ragam', 'hindi songs', 'கண்ணன்', 'page 611'];
    read.replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: 'Spell it the way you hear it' }),
      'Search by title, any line of the lyrics, or a page number. To browse by ragam, deity, composer and more, tap Advanced search.',
      el('div', { className: 'try' }, ...tries.map(t => el('button', { textContent: t, onclick: () => setQuery(t) })))));
    return;
  }
  const at = found.hits.findIndex(h => h.s.id === s.id);
  const step = (label, d) => el('button', { textContent: label, disabled: at < 0 || !found.hits[at + d], onclick: () => go(found.hits[at + d].s.id) });
  const size = d => () => { const v = Math.min(36, Math.max(14, (+store.get('kirtan-size') || 20) + d)); store.set('kirtan-size', v); root.style.setProperty('--size', v + 'px'); };
  const facts = el('p', { className: 'facts' });
  const mine = groups.all.filter(g => !g.main && g.songs.has(s.id));
  for (const k of ['deity', 'ragam', 'composer', 'language']) for (const g of mine.filter(g => g.facet === k)) facts.append(el('button', { textContent: g.name, title: 'Show all songs: ' + label(g), onclick: () => pick(g, true) }), ' · ');
  facts.append(s.page ? `page ${s.page} · song ${s.id}` : 'custom song');
  // Lyrics open in the letters last chosen, or English if this song isn't written in those.
  const kinds = SCRIPTS.filter(([k]) => s[k]), want = store.get('kirtan-script'), kind = kinds.some(([k]) => k === want) ? want : 'lyrics';
  const lyrics = el('div', { id: 'lyrics', lang: { tamil: 'ta', sanskrit: 'sa' }[kind] || '' });
  let first = null;
  // Only words of real length are marked in the lyrics, so short ones don't speckle the page.
  const sounds = kind === 'lyrics' ? found.sounds.filter(x => x.length > 2) : [];
  for (const l of s[kind].split('\n')) {
    if (!l.trim()) { lyrics.append(el('div', { className: 'gap' })); continue; }
    const p = el('p', {}, ...marked(l.trim(), sounds));
    p.style.setProperty('--in', l.length - l.trimStart().length);
    if (/^\s*(pallavi|anupallavi|charaNam|nAmAvaLi|shlOkam|பல்லவி|அனுபல்லவி|சரணம்|நாமாவளி|ஶ்லோகம்|पल्लवि|अनुपल्लवि|चरणम्|नामावलि|श्लोकम्|\(.*kAlam\))\s*$/i.test(l)) p.className = 'part';
    lyrics.append(p);
    if (!first && at >= 0 && found.hits[at].line === l.trim()) first = p;
  }
  const goal = target && getList(target);
  const add = goal ? [addButton(s)] : [];
  if (goal) { add[0].className = ''; add[0].addEventListener('click', show); }
  read.replaceChildren(
    el('div', { className: 'bar' }, el('button', { id: 'back', textContent: 'Back', onclick: () => go('') }), step('Previous', -1), step('Next', 1), el('i'), ...add,
      el('button', { textContent: 'A−', ariaLabel: 'Smaller text', onclick: size(-2) }), el('button', { textContent: 'A+', ariaLabel: 'Larger text', onclick: size(2) })),
    el('h2', { textContent: s.title }), facts);
  if (/^https:\/\/(www\.youtube\.com|youtu\.be)\//.test(s.video)) read.append(el('a', { className: 'watch', href: s.video, target: '_blank', rel: 'noopener', textContent: 'Listen on YouTube' }));
  if (kinds.length > 1) read.append(el('div', { id: 'script', role: 'group', ariaLabel: 'Letters' }, ...kinds.map(([k, name]) => { const b = el('button', { textContent: name, onclick() { store.set('kirtan-script', k); show(); } }); b.setAttribute('aria-pressed', k === kind); return b; })));
  if (s.mine && mayAdd()) read.append(el('div', { className: 'own' }, el('button', { textContent: 'Edit song', onclick: () => editSong(s) }),
    ...(state.group?.sees === 'lists' && !state.lists.some(l => !l.dirty && l.songs.some(x => x.id === s.id)) ? [el('p', { textContent: 'Members can’t see this yet. Add it to an event and publish it.' })] : [])));
  read.append(lyrics, ...(s.photos || []).filter(own.isPhoto).map((p, i) => el('img', { className: 'photo', src: p, alt: `Lyrics of ${s.title}, photo ${i + 1}` })));
  const cats = mine.filter(g => g.facet === 'category' || g.facet === 'album');
  if (cats.length) read.append(el('div', { className: 'gap' }), el('p', { className: 'facts', textContent: 'Found in' }), el('div', { className: 'cats' }, ...cats.map(g => el('button', { textContent: g.name, onclick: () => pick(g, true) }))));
  if (first) first.scrollIntoView({ block: 'center' });
}

const size = +store.get('kirtan-size'); if (size) root.style.setProperty('--size', size + 'px');
$('q').addEventListener('input', () => { if (facet === 'lists') facet = listId = null; update(); });
$('q').addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (facet && facet !== 'lists') { $('list').querySelector('button')?.click(); return; } if (found.hits[0]) { go(found.hits[0].s.id); e.target.blur(); } });
$('clear').onclick = () => { setQuery(''); $('q').focus(); };
$('list').onclick = e => { const d = e.target.closest('button')?.dataset; if (d?.group) pick(groups.byKey.get(d.group)); else if (d?.list) openList(d.list); else if (d?.id) go(d.id); };
$('more').onclick = () => { advanced = !advanced; facet = listId = null; update(); };
$('lists').onclick = () => { const on = facet === 'lists'; facet = on ? null : 'lists'; listId = target = null; $('q').value = ''; go(''); update(); };
$('left').addEventListener('scroll', e => { const t = e.target; if (!facet && shown < found.hits.length && t.scrollTop + t.clientHeight > t.scrollHeight - 600) more(); });
addEventListener('hashchange', () => { const code = group.inviteCode(location.hash); if (code) scanned(code); else show(); });

for (const [k, name] of Object.entries(FACETS)) {
  const b = el('button', { textContent: name, onclick() { facet = facet === k ? null : k; $('q').value = ''; go(''); update(); } });
  b.dataset.facet = k; $('tabs').append(b);
}

// The publisher's own songs, shown once there are any.
const custom = el('button', { id: 'custom', textContent: 'Custom songs', hidden: true, onclick() { if (picks.includes('main:custom')) { picks = []; update(); go(''); } else pick(groups.byKey.get('main:custom'), true); } });
$('tabs').append(custom);

let book = null, busy = false;
function useBook(b) {
  const songs = b.songs;
  let v = {}; try { v = JSON.parse(sessionStorage.getItem('kirtan-view')) || {}; } catch {}
  ix = prepare(songs); byId = new Map(songs.map(s => [s.id, s])); groups = makeGroups(songs);
  ix.sorted = [...songs].sort((a, b) => a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1).map(s => ({ s, line: '' }));
  picks = (book ? picks : v.picks || []).filter(k => groups.byKey.has(k));
  if (!book) { facet = v.facet in FACETS || v.facet === 'lists' ? v.facet : null; listId = v.listId || null; target = v.target || null; $('q').value ||= v.q || ''; }
  book = b;
  update(); show();
}
const say = (text, part) => { $('say').textContent = text; $('bar').hidden = part === undefined; if (part !== undefined) $('bar').value = part; };
const PAGES = { menu: 'Menu', share: 'Share the songs', songs: 'Add songs', members: 'Members', about: 'About', join: 'Sign in', local: 'Songbook' };
let page = 'menu';
function openBook(to = page) {
  const g = state.group;
  page = publisher() ? (['share', 'songs', 'members', 'about'].includes(to) ? to : 'menu') : member() ? 'about' : group.ready ? 'join' : 'local';
  for (const e of $('book').querySelectorAll('[data-page]')) e.hidden = !e.dataset.page.split(' ').includes(page);
  for (const e of $('book').querySelectorAll('.pub')) e.hidden = !publisher();
  $('to-menu').hidden = !publisher() || page === 'menu';
  $('book-title').textContent = PAGES[page];
  const have = book ? `This device has the ${book.edition} book, ${book.songs.length.toLocaleString()} songs. It works offline.` : '';
  const old = publisher() && !g.sees ? 'Your Google script is an older version, so members see the whole book. Copy the newer script into your Google project and deploy a new version.' : '';
  $('have').textContent = {
    menu: old,
    share: g?.codes ? 'Each code is a link, a QR code and a passcode in one. Send whichever is easiest. Stopping one doesn’t affect the others.' : 'To have several codes and stop them one by one, copy the newer script into your Google project and deploy a new version. Until then there is one code.',
    songs: `${have || 'No songbook has been published yet.'}${book && !book.scripts ? ' To add Tamil and Sanskrit, choose the Tamil/Sanskrit PDF below.' : ''}`,
    members: old || 'This applies to everyone who comes in with one of your codes.',
    about: 'Kirtan Search helps you find songs for satsang by title, lyrics or page number.' + (publisher() ? ' You’re signed in as the publisher.' : ''),
    join: have || 'Tap the link or scan the QR code from your group. Or type the passcode, or paste the link, here.',
    local: have || 'Choose the English songbook PDF once. After that it stays on this device.',
  }[page];
  $('have').hidden = !$('have').textContent;
  $('row-songs').textContent = !book ? 'Start here: publish the songbook PDFs' : book && book.from !== 'group' ? 'A book is waiting to be published' : 'Your own song, or a new book PDF';
  if (publisher()) drawCodes();
  $('row-members').textContent = `They see ${g?.sees === 'lists' ? 'only your event songs' : 'the whole book'}`;
  $('row-about').textContent = `${$('ver').textContent.replace('App version', 'Version')}, updates and sign out`;
  $('sees').value = g?.sees || 'all';
  $('check').hidden = $('fresh').hidden = !publisher();
  $('pubbook').hidden = !(publisher() && book && book.from !== 'group');
  $('pubbook').textContent = `Publish the ${book?.edition || 'new'} book to everyone`;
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
async function shareBook() {
  say('Publishing the book…');
  // Songs added by hand aren't in the PDF, so carry over the ones already published.
  const now = await group.ask('get', state.group.pass, { lists: state.group.listsVersion });
  if (now.book) useBook({ ...book, songs: own.keepMine(book.songs, now.book.songs) });
  const r = await group.ask('book', state.group.pass, { data: { edition: book.edition, scripts: book.scripts || '', name: book.name, songs: book.songs } });
  book.from = 'group'; state.group.bookVersion = r.version;
  await saveBook(book); await keep();
  return `Published: ${book.songs.length.toLocaleString()} songs from ${book.edition}${book.scripts ? ', with Tamil and Sanskrit' : ''}. ${state.group.sees === 'lists' ? 'Members see the songs you add to your events.' : 'Everyone gets it the next time they open the app.'}`;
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
    const english = got.find(g => g.songs), second = got.find(g => g.scripts);
    if (!english && !book) return 'That’s the Tamil and Sanskrit book. Choose the English PDF too: you can pick both together.';
    let b = english || book;
    if (second) b = { ...addScripts(b, second.scripts, second.edition), from: undefined };
    // A new English book keeps the Tamil and Sanskrit it already had.
    else if (book?.scripts) b = addScripts(b, new Map(book.songs.map(s => [s.id, s])), book.scripts);
    if (book) b = { ...b, songs: own.keepMine(b.songs, book.songs) };
    useBook(b);
    const kept = await saveBook(b);
    if (publisher()) return shareBook();
    return `Ready: ${b.songs.length.toLocaleString()} songs from ${b.edition || b.name}${b.scripts ? ', with Tamil and Sanskrit' : ''}.` + (kept ? '' : ' This browser wouldn’t save it, so you’ll need to choose it again next time.');
  });
};
// Fetch whatever is newer than this device has. True if anything changed.
async function refresh(pass) {
  const g = state.group, asked = g?.listsVersion;
  const r = await group.ask('get', pass, { book: book?.from === 'group' ? g?.bookVersion : 0, lists: g?.listsVersion });
  state.group = { pass, role: r.role, codes: r.codes, sees: r.sees, bookVersion: r.bookVersion, listsVersion: r.listsVersion };
  // An answer that was overtaken by a publish from this device is out of date.
  if (g && g.pass === pass && (g.listsVersion !== asked || publishing)) { r.lists = undefined; state.group.listsVersion = g.listsVersion; }
  if (r.lists) state.lists = L.receive(state.lists, state.removed, r.lists);
  // The publisher may be trying out a book that isn't published yet; don't replace it.
  const take = r.book && !(r.role === 'publisher' && book && book.from !== 'group');
  if (take) { const b = { ...r.book, from: 'group' }; useBook(b); await saveBook(b); }
  await keep();
  if (r.lists && !take) { const top = $('left').scrollTop; update(); $('left').scrollTop = top; }
  return !!(r.lists || take);
}
async function leave() {
  state.group = null; state.lists = state.lists.filter(l => l.dirty); state.removed = []; target = listId = null;
  if (book?.from === 'group') {
    await dropBook(); book = ix = null; facet = null; picks = [];
    for (const id of ['list', 'read', 'picks']) $(id).replaceChildren();
    for (const id of ['next', 'adding', 'also', 'picks']) $(id).hidden = true;
    document.body.classList.remove('reading'); $('count').textContent = 'No songbook on this device.';
  } else update();
  await keep();
}
$('join').onsubmit = e => { e.preventDefault(); const pass = group.typedCode($('pass').value.trim()); if (pass.trim()) job(async () => { say('Opening…'); await refresh(pass); page = 'menu'; $('pass').value = ''; if (state.group.role === 'user' && book) { $('book').close(); } return ''; }); };
$('check').onclick = () => job(async () => { say('Checking…'); return await refresh(state.group.pass) ? 'Updated.' : 'You have the latest book and event songs.'; });
$('sees').onchange = e => { const sees = e.target.value; job(async () => { await group.ask('sees', state.group.pass, { sees }); state.group.sees = sees; await keep(); return sees === 'all' ? 'Members can now see the whole book.' : 'Members now see only the songs in your published events.'; }); };
$('pubbook').onclick = () => job(shareBook);
// ---- Songs added by hand ----
let draft = null; // the song being written: its id, its photos, and how it looked at the start
const FIELDS = ['title', 'lyrics', 'ragam', 'deity', 'composer', 'language'];
const written = () => ({ ...Object.fromEntries(FIELDS.map(k => [k, $('s-' + k).value])), photos: draft.photos });
const songSay = t => { $('s-say').textContent = t; };
function drawPhotos() {
  $('s-photos').replaceChildren(...draft.photos.map((p, i) => el('div', {}, el('img', { src: p, alt: `Photo ${i + 1}` }), el('button', { type: 'button', textContent: '×', ariaLabel: `Remove photo ${i + 1}`, onclick() { draft.photos.splice(i, 1); drawPhotos(); } }))));
}
function editSong(s) {
  if (publisher() && book.from !== 'group') { openBook('songs'); say('Publish this device’s book first. Then you can add songs to it.'); return; }
  if ($('book').open) $('book').close();
  draft = { id: s?.id || own.newSongId(), photos: [...(s?.photos || [])] };
  $('song-title').textContent = s ? 'Edit custom song' : 'New custom song';
  const lang = $('s-language'); if (s?.language && ![...lang.options].some(o => o.value === s.language)) lang.add(new Option(s.language));
  for (const k of FIELDS) $('s-' + k).value = (k === 'lyrics' ? own.joined(s) : s?.[k]) || '';
  $('s-more').open = !!s && !!(s.ragam || s.deity || s.composer || s.language);
  $('s-delete').hidden = !s; unsure(); drawPhotos(); songSay('');
  draft.start = JSON.stringify(written());
  $('song').showModal();
}
const unsure = () => { for (const [id, t] of [['s-delete', 'Delete this song'], ['s-close', 'Cancel']]) { delete $(id).dataset.sure; $(id).textContent = t; } };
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
$('song-form').onsubmit = async e => {
  e.preventDefault();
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
  if (!sure('s-delete', 'Tap again to delete for everyone')) return;
  if (await songJob('Deleting…', async () => { await putSongs(songs => songs.filter(x => x.id !== draft.id)); return true; })) { $('song').close(); go(''); } else unsure();
};
const cancelSong = () => { if (!busy && (JSON.stringify(written()) === draft.start || sure('s-close', 'Tap again to discard what you wrote'))) $('song').close(); };
$('s-close').onclick = cancelSong;
// Closing the photo chooser also sends a cancel event, which isn't meant for the form.
$('song').addEventListener('cancel', e => { if (e.target !== $('song')) return; e.preventDefault(); cancelSong(); });
$('newsong').onclick = () => editSong();
// ---- Codes that let people in ----
let qrFile = null, qrText = '', shown1 = null; // the code being shown
function drawCodes() {
  const codes = state.group.codes;
  $('row-share').textContent = codes?.length ? `Link, QR code or passcode, ${count(codes.length, 'code')} working` : 'By link, QR code or passcode';
  $('newcode').hidden = !codes;
  $('codes').replaceChildren(...(codes || [{ name: 'QR code and link' }]).map(c => {
    const b = el('button', { className: 'row', type: 'button', onclick: () => openCode(c) }, el('b', { textContent: c.name }), el('span', { textContent: [c.code && (c.code.length < 20 ? group.nice(c.code) : `Ends in ${c.code.slice(-4)}`), c.made && `made ${L.day(c.made, { day: 'numeric', month: 'short', year: 'numeric' })}`].filter(Boolean).join(', ') }));
    return el('li', {}, b);
  }));
}
$('newcode').onsubmit = e => { e.preventDefault(); let made; job(async () => {
  say('Making the code…');
  const r = await group.ask('codes', state.group.pass, { add: { name: $('c-name').value.trim(), code: $('c-code').value } });
  state.group.codes = r.codes; await keep(); made = r.codes.at(-1); $('c-name').value = $('c-code').value = '';
  return '';
}).then(() => { if (made) openCode(made); }); };
async function openCode(c) {
  $('book').close(); qrFile = null; shown1 = c;
  $('qr-img').hidden = $('qr-pass').hidden = true; $('qr-title').textContent = c.name;
  calm(); $('qrbox').showModal(); $('qrbox').scrollTop = 0;
  $('qr-say').textContent = 'Getting it ready…'; $('qr-share').disabled = $('qr-copy').disabled = $('qr-stop').disabled = true;
  try {
    // The older script has just one code, and gives it only when asked.
    const code = c.code || (await group.ask('qr', state.group.pass)).code;
    const base = location.href.split('#')[0], link = group.inviteLink(code, base), pass = group.nice(code), blob = await poster(link, pass);
    qrText = `Kirtan songs: tap to open\n${link}\n\nOr open ${base} and type the passcode: ${pass}`;
    URL.revokeObjectURL($('qr-img').src);
    $('qr-img').src = URL.createObjectURL(blob); $('qr-img').hidden = false;
    $('qr-pass').replaceChildren('Passcode: ', el('b', { textContent: pass })); $('qr-pass').hidden = false;
    qrFile = new File([blob], 'kirtan-qr.png', { type: 'image/png' });
    $('qr-say').textContent = 'The link, the QR code and the passcode are the same code. It works until you stop it.';
  } catch (e) { console.error(e); $('qr-say').textContent = e.friendly || 'That didn’t work. Please try again.'; }
  $('qr-share').disabled = $('qr-copy').disabled = $('qr-stop').disabled = !qrFile;
}
const calm = () => { delete $('qr-stop').dataset.sure; $('qr-stop').textContent = state.group?.codes ? 'Stop this code' : 'Make a new one'; $('qr-copy').textContent = 'Copy link and passcode'; };
$('qr-copy').onclick = async e => { try { await navigator.clipboard.writeText(qrText); e.target.textContent = 'Copied. Paste it in your message.'; } catch { e.target.textContent = 'Couldn’t copy'; } };
$('qr-close').onclick = () => $('qrbox').close();
$('qr-menu').onclick = () => { $('qrbox').close(); openBook('share'); };
$('qr-stop').onclick = async e => {
  const b = e.target, several = !!state.group.codes;
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = several ? 'Tap again: people using it will be locked out' : 'Tap again: everyone will need the new one'; return; }
  b.disabled = true; $('qr-say').textContent = several ? 'Stopping it…' : 'Making a new one…';
  try {
    if (several) {
      const r = await group.ask('codes', state.group.pass, { stop: shown1.code });
      state.group.codes = r.codes; await keep(); $('qrbox').close(); openBook('share'); say(`“${shown1.name}” has stopped. People who used it are locked out the next time they’re online.`);
    } else {
      // The older script: replacing the passcode with one nobody knows also ends the QR code.
      await group.ask('passcode', state.group.pass, { passcode: crypto.randomUUID() }); $('qrbox').close(); await openCode(shown1);
    }
  } catch (err) { console.error(err); $('qr-say').textContent = err.friendly || 'That didn’t work. Please try again.'; }
  b.disabled = false;
};
$('qr-share').onclick = async () => {
  if (navigator.canShare?.({ files: [qrFile] })) { try { await navigator.share({ files: [qrFile] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  el('a', { href: $('qr-img').src, download: qrFile.name }).click();
};
$('show-pass').onchange = e => { $('pass').type = e.target.checked ? 'text' : 'password'; };
// Someone came in by link or QR code. The publisher stays the publisher, and a member with a working code isn't upset by an old one.
async function scanned(code) {
  history.replaceState(null, '', location.pathname + location.search);
  if (!group.ready || publisher()) return false;
  if (!book) $('count').textContent = 'Opening the songbook…';
  try {
    try { await refresh(code); } catch (e) { if (e.code !== 'wrong-code' || !state.group) throw e; await refresh(state.group.pass); }
    $('book').close();
  } catch (e) {
    console.error(e);
    if (e.code === 'wrong-code' && state.group) await leave();
    if (!book) $('count').textContent = 'No songbook on this device yet.';
    openBook(); say(e.code === 'wrong-code' ? 'This code has stopped working. Ask your group for a new link.' : e.friendly || 'That didn’t work. Please scan it or tap it again.');
  }
  return true;
}
$('leave').onclick = () => job(async () => { await leave(); return 'Signed out.'; });
$('update').onclick = () => openBook('menu');
$('close').onclick = () => $('book').close();

state = { ...state, ...await loadState() };
nameMenu();
const saved = await loadBook(), invite = group.inviteCode(location.hash);
if (saved) useBook(saved);
if (invite && await scanned(invite)) { /* refreshed already */ }
else if (!saved) { $('count').textContent = 'No songbook on this device yet.'; openBook(); }
// Quietly look for new songs and lists, on opening and on coming back to the app.
// Stopping a code locks the group's songs; being offline doesn't.
let looked = 0;
async function look() {
  if (!group.ready || !state.group || busy || document.querySelector('#edit[open],#song[open],#qrbox[open]') || Date.now() - looked < 60000) return;
  looked = Date.now();
  try { await refresh(state.group.pass); }
  catch (e) {
    if (e.code !== 'wrong-code') return;
    await leave(); openBook();
    say('The code you used has been stopped. Ask your group for a new link.');
  }
}
if (!invite) look();
document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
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
// A newer version loads by itself once nobody is in the middle of something.
let newer = false;
const swap = () => { if (newer && !busy && !document.querySelector('dialog[open]') && !$('q').value) location.reload(); };
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { newer = true; swap(); } });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { swap(); reg.update().catch(() => {}); } });
  }).catch(() => {});
}
