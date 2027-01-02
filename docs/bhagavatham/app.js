// Srimad Bhagavatham: 12 cantos, fetched one at a time when they are opened.
import { ask, typedCode, ready } from '../group.js';
import { makeSteps } from '../steps.js';
import { makeScroller } from '../scroll.js';
import { makePlayer } from '../player.js';
import { audioLink } from '../edits.js';
import { makeFollow } from './follow.js';
import { steady } from './steady.js';
import * as K from './keep.js';
import * as F from './find.js';
const $ = id => document.getElementById(id), root = document.documentElement;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const FROM = (/[?&]from=(master|publisher)\b/.exec(location.search) || [])[1] || '';
const store = { get: k => { try { return localStorage.getItem('bh-' + k); } catch { return null; } }, clear: () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('bh-') && k !== 'bh-mark') localStorage.removeItem(k); } catch {} }, set: (k, v) => { try { localStorage.setItem('bh-' + k, v); } catch {} } };
const plural = (n, one) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`, mb = n => n < 1e5 ? `${Math.ceil(n / 1000)} KB` : `${(n / 1e6).toFixed(1)} MB`;
let info = {}, pass = '', at = {}, shown = '', open = false, steps, scroller, busy = false, pair = null, sent = '';
const mem = new Map(); // the cantos in use, until the page is closed
const names = new Map(); for (const x of F.NAMES) { const k = `${x.c}.${x.ch}`; names.set(k, [...(names.get(k) || []), x.name]); }

$('songs').href = FROM ? `../${FROM}/` : '../'; // the same songs page this was opened from
const say = text => { $('say').textContent = text || ''; };
const bar = p => { $('bar').hidden = p == null; if (p != null) $('bar').value = p; };

// ---- Getting it ----
async function patiently(action, more) {
  for (let n = 1; ; n++) {
    try { return await ask(action, pass, more); }
    catch (e) { if (n > 3 || !['offline', 'script-failed'].includes(e.code) || navigator.onLine === false) throw e; }
    await new Promise(ok => setTimeout(ok, 1500 * n * (0.5 + Math.random())));
  }
}
const coming = new Map();
function canto(n) {
  if (mem.has(n)) return Promise.resolve(mem.get(n));
  if (!coming.has(n)) coming.set(n, (async () => {
    let c = await K.loadCanto(n);
    if (!c) { const r = await patiently('bh-canto', { n }); c = r.canto; if (r.version === info.version) await K.saveCanto(n, c); else check(); }
    mem.set(n, c); return c;
  })().finally(() => coming.delete(n)));
  return coming.get(n);
}
// Looks for a newer version, and whether this person may still read it.
let checked = false;
async function check() {
  const had = checked; checked = true; pass = await K.signIn(FROM) || info.pass || '';
  if (!pass) { if (info.about) await forget(); return signInFirst('Sign in to read the Srimad Bhagavatham.'); }
  let r; try { r = await patiently('bh', {}); } catch (e) {
    if (['offline', 'script-failed'].includes(e.code)) { if (!info.about) problem(e.friendly); return; }
    await forget();
    if (e.code === 'wrong-code') { info.pass = ''; await K.saveInfo(info); return signInFirst(had ? e.friendly : 'Sign in to read the Srimad Bhagavatham.'); }
    return problem(e.code === 'old-script' ? 'The Srimad Bhagavatham needs the newer Kriti Search script in your Google project.' : e.code === 'not-allowed' ? 'Your publishers haven’t opened the Srimad Bhagavatham to members.' : e.friendly);
  }
  const fresh = r.version !== info.version || !info.about && r.about; if (r.version !== info.version) { mem.clear(); await K.dropCantos(); }
  Object.assign(info, { version: r.version, about: r.about || null, role: r.role, sees: r.sees ?? info.sees }); await K.saveInfo(info); open = true; drawShare();
  if (r.role !== 'publisher') { if (info.sounds || info.fixes) { info.sounds = info.fixes = null; info.soundVersion = info.fixVersion = 0; await K.saveInfo(info); await K.dropSounds(); } } else if (r.sounds && r.sounds !== info.soundVersion) try { const s = (await patiently('bh-sounds', {})).sounds; await heard(r.sounds, s); } catch {}
  if (r.role === 'publisher' && (r.fixes || 0) !== (info.fixVersion || 0)) try { const f = (await patiently('bh-fixes', {})).fixes; Object.assign(info, { fixes: f, fixVersion: r.fixes }); await K.saveInfo(info); if (!player.busy) drawListen(); } catch {}
  if (fresh || !info.about) { shown = ''; route(); }
}
async function forget() { mem.clear(); player.close(); await K.dropCantos(); await K.dropSounds(); info = { ...info, version: 0, about: null, role: '', soundVersion: 0, sounds: null, fixVersion: 0, fixes: null }; await K.saveInfo(info); shown = ''; at = {}; scroller.open(null); document.body.classList.remove('reading'); welcome(); draw(); }
function problem(text) { $('count').textContent = text; $('list').replaceChildren(); }
function signInFirst(text) { problem(text); $('why').textContent = text; openMenu(true); }

// ---- Recordings of the chapters, for publishers only ----
const hasSound = key => info.role === 'publisher' && info.sounds?.[key] || 0;
async function heard(version, sounds) { await K.dropSounds(); Object.assign(info, { soundVersion: version, sounds }); await K.saveInfo(info); drawListen(); }
const getting = new Map(); // a chapter on its way, so it's never asked for twice
function getChapter(key, tell = () => {}) {
  if (!getting.has(key)) { const g = { tell }; getting.set(key, g); g.come = (async () => {
    const kept = await K.loadSound(key); if (kept) return kept;
    const bits = []; let type = '', parts = 1;
    for (let part = 0; part < parts; part++) { const r = await patiently('bh-sound', { chapter: key, part }); bits.push(Uint8Array.from(atob(r.data), x => x.charCodeAt(0))); type = r.type; parts = r.parts; g.tell(Math.round((part + 1) / parts * 100)); }
    const blob = new Blob(bits, { type }); await K.saveSound(key, type, await blob.arrayBuffer()); return blob;
  })().finally(() => getting.delete(key)); } else getting.get(key).tell = tell;
  return getting.get(key).come;
}
const keyOf = id => id.replace('bhagavatham-', '').replace('-', '.'), tune = key => ({ id: key, video: hasSound(key) ? audioLink('bhagavatham-' + key.replace('.', '-')) : '' });
async function getSound(id, tell) {
  const key = keyOf(id), blob = await getChapter(key, tell), [c, ch] = key.split('.').map(Number), to = beside(1, { c, ch });
  if (to && hasSound(to) && hasSound(to) < 8e6) getChapter(to).catch(() => {}); // the next one is fetched meanwhile, if it's small
  return steady(blob);
}
const roomy = matchMedia('(min-width:761px) and (min-height:560px)'), aside = el('div', { id: 'aside' }), dock = el('div', { id: 'dock' }, aside);
const player = makePlayer(el, jump => { drawListen(); scroller?.measure();
  if (jump && !roomy.matches && getComputedStyle(dock).position === 'sticky' && $('lyrics')) $('read').scrollTop += Math.max(0, $('lyrics').getBoundingClientRect().top - dock.getBoundingClientRect().bottom - stick.offsetHeight - 8);
}, getSound);
aside.append(player.box); new ResizeObserver(() => root.style.setProperty('--play', aside.offsetHeight + 'px')).observe(aside);
const follow = makeFollow(el, { read: $('read'), lyrics: () => $('lyrics'), player, steps: () => steps, scroller: () => scroller, key: () => at.ch ? `${at.c}.${at.ch}` : '', play: () => player.open(tune(`${at.c}.${at.ch}`)),
  fixes: () => info.fixes || {}, saveFix: async (chapter, n, at, length) => { let r; try { r = await patiently('bh-fix', { chapter, n, at, length }); } catch (e) { if (e.code === 'not-allowed') e.friendly = 'Only publishers can change this.'; throw e; } Object.assign(info, { fixes: r.fixes, fixVersion: r.version }); await K.saveInfo(info); } });
function drawListen() { const b = $('listen'), size = at.ch && hasSound(`${at.c}.${at.ch}`); if (b) { b.hidden = !size || player.busy; b.textContent = `🎧 Listen to this chapter${size ? ' · ' + mb(size) : ''}`; } if (b) follow.dress(!!size); }

// ---- The left side: cantos, chapters, or what was found ----
const row = (to, no, title, sub, line) => { const b = el('button', { type: 'button', className: 'no', onclick: () => go(to) }, el('i', { textContent: no }), el('span', {}, el('b', { textContent: title }), ...(line ? [el('span', { className: 'ln', textContent: line })] : []), ...(sub ? [el('span', { textContent: sub })] : []))); b.dataset.to = to; if (at.ch && to === `${at.c}.${at.ch}`) b.setAttribute('aria-current', 'true'); return el('li', {}, b); };
// Back goes through the pages and searches of this visit. Going on through the text takes the place of the page it was on, so Back still leads to the search or list it came from.
const side = () => document.body.classList.contains('reading') ? $('read') : $('left');
function go(to, instead = false) {
  if (location.hash.slice(1) === to) return route();
  const { i = 0, from } = history.state || {}, here = called();
  if (!instead) history.replaceState({ i, from, top: side().scrollTop, used: true }, '');
  history[instead ? 'replaceState' : 'pushState'](instead ? { i, from } : { i: i + 1, from: here }, '', '#' + to); route();
}
// What the page being left is called, for the way back to it.
const called = () => { const to = location.hash.slice(1); if (to.startsWith('q=')) { try { return `“${decodeURIComponent(to.slice(2))}”`; } catch { return 'the search'; } } return at.ch ? (names.get(`${at.c}.${at.ch}`) || [`Canto ${at.c}, chapter ${at.ch}`])[0] : at.c ? `Canto ${at.c}` : 'All cantos'; };
const backTo = () => history.state?.i && history.state.from ? [el('button', { type: 'button', className: 'back-to', onclick: back }, `‹ Back to ${history.state.from}`)] : [];
// Where a chapter belongs: every step of it can be opened.
function tree() {
  const { c, ch } = at, up = (text, to, then) => el('button', { type: 'button', textContent: text, onclick: () => { go(to); then?.(); } });
  return el('nav', { className: 'tree', ariaLabel: 'Where this is' }, up('All cantos', 'home'), ' › ', up(`Canto ${c}`, String(c), () => $('list').querySelector(`[data-to="${c}.${ch}"]`)?.scrollIntoView({ block: 'center' })), ' › ', el('b', { textContent: `Chapter ${ch}` }));
}
const back = () => { if (history.state?.i) history.back(); else go('home', true); };
function list(text, ...rows) { $('count').replaceChildren(text); const b = at.ch ? [] : backTo(); $('list').replaceChildren(...b.map(x => el('li', {}, x)), ...rows); }
const title = x => `${x.c}.${x.ch}${x.n ? '.' + x.n : ''}`;
let wide = false; // whether all the cantos were asked for, to search their words
function draw() {
  const q = $('q').value.trim(); $('clear').hidden = !q;
  if (!info.about) { if (open) list(info.role === 'publisher' ? 'Nothing has been published yet.' : 'It hasn’t been published yet.', ...(info.role === 'publisher' ? [el('li', { className: 'ask' }, el('button', { type: 'button', textContent: 'Choose the two PDFs', onclick: () => openMenu() }))] : [])); return; }
  if (q) return found(q);
  const all = info.about.slokas;
  if (at.c && all[at.c - 1]) return list(`Canto ${at.c}: ${plural(all[at.c - 1].length, 'chapter')}`, el('li', {}, el('button', { type: 'button', onclick: () => go('home') }, el('span', { textContent: '‹ All cantos' }))),
    ...all[at.c - 1].map((n, i) => row(`${at.c}.${i + 1}`, `${at.c}.${i + 1}`, (names.get(`${at.c}.${i + 1}`) || [`Chapter ${i + 1}`]).join(' · '), plural(n, 'sloka'))));
  const m = mark(), go1 = m && row(title(m), '🔖', `Continue from ${title(m)}`, [...(names.get(`${m.c}.${m.ch}`) || []), `bookmarked ${day(m.t)}`].join(' · '));
  list('12 cantos', ...(m ? [go1] : []), ...all.map((chs, i) => row(`${i + 1}`, String(i + 1), `Canto ${i + 1}`, `${plural(chs.length, 'chapter')}, ${plural(chs.reduce((a, b) => a + b, 0), 'sloka')}`)));
}
let first = '';
function found(q) {
  const p = F.place(q, info.about, at.c); first = '';
  if (p) {
    if (!p.c) return list(p.wrong);
    const to = p.ch ? title(p) : String(p.c); first = to;
    return list(p.wrong || 'Tap to open', row(to, to, p.ch ? `Canto ${p.c}, chapter ${p.ch}${p.n ? `, sloka ${p.n}` : ''}` : `Canto ${p.c}`, (names.get(`${p.c}.${p.ch}`) || []).join(' · ')));
  }
  const some = F.names(q), rows = some.map(x => { const most = info.about.slokas[x.c - 1]?.[x.ch - 1] || 0, y = { ...x, n: x.n > most ? 0 : x.n }; return row(title(y), title(y), x.name, `Canto ${x.c}, chapter ${x.ch}${y.n ? `, sloka ${y.n}` : ''}`); });
  if (some[0]?.score >= 75) { const x = some[0]; first = title({ ...x, n: x.n > info.about.slokas[x.c - 1][x.ch - 1] ? 0 : x.n }); }
  const missing = info.about.slokas.map((_, i) => i + 1).filter(n => !mem.has(n));
  if (missing.length) {
    if (wide) { fetchAll(missing); return list('Getting the cantos…', ...rows); }
    return list(rows.length ? plural(rows.length, 'well-known part') : 'No well-known part has that name', ...rows, el('li', { className: 'ask' }, el('button', { type: 'button', textContent: 'Search the words of every sloka', onclick: () => { wide = true; found(q); } })));
  }
  const r = F.words(q, mem), n = r.hits.length; if (!first && n === 1) first = title(r.hits[0]);
  list(!n && !rows.length ? 'Nothing found. Try fewer words, or a number such as 10.31.' : [n && (r.close ? 'Closest slokas' : plural(n, 'sloka')), n > 100 && 'showing the first 100'].filter(Boolean).join(', ') || plural(rows.length, 'well-known part'), ...rows,
    ...r.hits.slice(0, 100).map(h => row(title(h), title(h), r.line(h), (names.get(`${h.c}.${h.ch}`) || [`Canto ${h.c}, chapter ${h.ch}`]).join(' · '))));
}
let fetching = false;
async function fetchAll(missing) {
  if (fetching) return; fetching = true; let done = 12 - missing.length;
  const tell = () => { if ($('q').value.trim()) $('count').textContent = `Getting the cantos: ${done} of 12`; };
  const work = async () => { while (missing.length) { await canto(missing.shift()); done++; tell(); } };
  // The ones on this device first, so the limit drops nothing that is about to be read.
  try { tell(); await Promise.all([work(), work(), work()]); } catch (e) { wide = false; fetching = false; $('count').textContent = e.friendly || 'Something went wrong. Please try again.'; return; }
  fetching = false; draw();
}

// ---- A chapter ----
const SCRIPTS = [['en', 'English'], ['sa', 'संस्कृत'], ['both', 'Both']];
const script = () => SCRIPTS.some(x => x[0] === store.get('script')) ? store.get('script') : 'en';
async function chapter(top) {
  const { c, ch, n } = at, key = `${c}.${ch}`, read = $('read');
  document.body.classList.add('reading');
  if (shown !== key + script()) {
    scroller.open(null);
    if (!mem.has(c)) { shown = ''; read.replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: `Canto ${c}, chapter ${ch}` }), 'Opening…')); foot(); }
    let x; try { x = await canto(c); } catch (e) { if (at.c === c && at.ch === ch) read.replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: `Canto ${c}, chapter ${ch}` }), el('p', { textContent: e.code === 'offline' ? 'This canto isn’t saved on this device. Connect to the internet to open it.' : e.friendly || 'Something went wrong.' }), el('button', { type: 'button', textContent: 'Try again', onclick: route }))); return; }
    if (at.c !== c || at.ch !== ch) return; // moved on meanwhile
    page(x[ch]); shown = key + script();
  }
  $('way').replaceChildren(...backTo(), tree());
  steps.jump(n ? x0.findIndex(v => v[0] === n) + 1 : 0); if (top != null) read.scrollTop = top; // as it was left
  pressed(); if (document.activeElement !== $('q')) read.focus({ preventScroll: true }); remember();
}
let x0 = [];
const stick = el('div', { id: 'stick' }); // the letters, A− A+ and the arrows, always in view
function page(all) {
  const { c, ch } = at, s = script(), name = names.get(`${c}.${ch}`); x0 = all.filter(v => v[0]);
  const words = (lang, text) => el('div', { lang }, ...text.split('\n').map(t => el('p', { textContent: t })));
  const both = v => [...(s !== 'en' ? [words('sa', v[2])] : []), ...(s !== 'sa' ? [words('en', v[1])] : [])];
  const parts = x0.map(v => el('section', { className: 'sloka' }, el('b', { textContent: v[0] }), el('div', {}, ...both(v)))), end = all.filter(v => !v[0]).map(v => el('section', { className: 'sloka close' }, ...both(v)));
  const pick = el('div', { id: 'letters', role: 'group', ariaLabel: 'Letters' }, ...SCRIPTS.map(([k, t]) => { const b = el('button', { type: 'button', textContent: t, onclick() { const now = steps.now; store.set('script', k); page(all); shown = `${c}.${ch}${k}`; steps.jump(now); $('letters').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } }); b.setAttribute('aria-pressed', k === s); return b; }));
  const size = d => () => { const v = Math.min(36, Math.max(14, (+store.get('size') || 20) + d)); store.set('size', v); root.style.setProperty('--size', v + 'px'); };
  pick.append(el('i', { style: 'flex:1' }), el('button', { type: 'button', textContent: 'A−', ariaLabel: 'Smaller letters', onclick: size(-2) }), el('button', { type: 'button', textContent: 'A+', ariaLabel: 'Bigger letters', onclick: size(2) }));
  stick.replaceChildren(pick);
  const body = el('div', { id: 'lyrics' }, ...parts, ...end);
  steps.set(x0.map(v => ({ n: v[0], line: v[s === 'sa' ? 2 : 1].split('\n').find((l, i, L) => !/(?:uvaacha|oochu|उवाच|ऊचु):?$/i.test(l) || i === L.length - 1) })), parts.map(p => [p]));
  $('read').replaceChildren(dock, el('div', { id: 'way' }), el('h2', { textContent: name ? name.join(' · ') : `Chapter ${ch}` }), el('button', { type: 'button', id: 'listen', className: 'listen', hidden: true, onclick: () => player.open(tune(`${at.c}.${at.ch}`)) }), el('p', { id: 'tip', className: 'facts', hidden: true, textContent: 'Tap a sloka’s number to hear it from there.' }), stick, body); $('read').scrollTop = 0; steps.put(); steps.box.append(marker); was = undefined; drawMark(); foot(); scroller.open('bhagavatham'); player.move(tune(`${c}.${ch}`)); drawListen();
}
// The bookmark: one place, kept on this device only, for going on with the chanting another day.
const mark = () => { try { const m = JSON.parse(store.get('mark')); return info.about.slokas[m.c - 1][m.ch - 1] >= m.n ? m : null; } catch { return null; } };
const day = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
let was; // the bookmark before the last change, for Undo
const reading = () => x0[Math.max(0, steps.now - 1)]?.[0]; // the sloka at the top
const marker = el('button', { type: 'button', id: 'mark', textContent: '🔖', onclick() {
  const n = reading(), m = mark(), same = m && m.c === at.c && m.ch === at.ch && m.n === n; was = m; if (!n) return;
  store.set('mark', same ? '' : JSON.stringify({ c: at.c, ch: at.ch, n, t: Date.now() })); drawMark(same ? 'Bookmark removed' : ''); seen(); } });
// Marked partway through a sloka, its note would be out of sight above.
const seen = () => { const gap = ribbon.getBoundingClientRect().top - $('stick').getBoundingClientRect().bottom - 12; if (ribbon.isConnected && gap < 0) $('read').scrollBy({ top: gap, behavior: 'instant' }); };
const ribbon = el('p', { id: 'ribbon', role: 'status' });
function drawMark(text) {
  const m = at.ch && mark(), i = m && m.c === at.c && m.ch === at.ch ? x0.findIndex(v => v[0] === m.n) : -1;
  if (i < 0 && !text) ribbon.remove();
  else {
    const undo = was !== undefined ? [' ', el('button', { type: 'button', textContent: 'Undo', onclick() { store.set('mark', was ? JSON.stringify(was) : ''); was = undefined; drawMark(); } })] : [];
    ribbon.replaceChildren(text || `🔖 Your bookmark, ${day(m.t)}`, ...undo); $('lyrics').querySelectorAll('.sloka')[i < 0 ? Math.max(0, steps.now - 1) : i].querySelector(':scope>div').prepend(ribbon);
  }
  pressed();
}
function pressed() { const m = at.ch && mark(), on = !!m && m.c === at.c && m.ch === at.ch && m.n === reading(); marker.setAttribute('aria-pressed', on); marker.title = marker.ariaLabel = on ? 'Remove the bookmark' : 'Bookmark this sloka'; }
$('read').addEventListener('scroll', () => { requestAnimationFrame(() => { if (at.ch && shown) pressed(); }); }, { passive: true });
// Where reading goes on the next time.
const remember = () => { if (at.ch && shown) store.set('last', `${at.c}.${at.ch}${steps.now ? '.' + x0[steps.now - 1][0] : ''}`); };
function beside(d, from = at) { let { c, ch } = from; const all = info.about.slokas; ch += d; if (ch < 1) { c--; ch = all[c - 1]?.length; } else if (ch > all[c - 1].length) { c++; ch = 1; } return all[c - 1] ? `${c}.${ch}` : ''; }
function foot() {
  const step = (d, text) => { const to = beside(d); return el('button', { type: 'button', className: 'step', textContent: text, ariaLabel: d < 0 ? 'Previous chapter' : 'Next chapter', disabled: !to, onclick: () => go(to, true) }); };
  $('foot').replaceChildren(el('div', { id: 'nav' }, el('button', { type: 'button', id: 'home', textContent: 'Home', onclick: () => go('home') }), el('button', { type: 'button', id: 'back', textContent: 'Back', disabled: !history.state?.i, onclick: back }), scroller.start, scroller.bar, el('i'), step(-1, '‹'), step(1, 'Next ›')));
}
function welcome() {
  shown = ''; $('foot').replaceChildren();
  $('read').replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: 'Srimad Bhagavatham' }), 'Type a number such as 10.31.5, a name such as Gopika Gitam, or the first words of a sloka. Or choose a canto.'));
}
// #home is the list of cantos, #10 a canto, #10.31 a chapter, #10.31.5 a sloka, and #q=gopika a search.
function route(top) {
  let to = location.hash.slice(1); const all = info.about?.slokas, had = at.c;
  if (!to && all) { to = F.place(store.get('last') || '', info.about)?.ch ? store.get('last') : '1.1'; history.replaceState({ i: 0 }, '', '#' + to); }
  if (to.startsWith('q=')) { let q = ''; try { q = decodeURIComponent(to.slice(2)); } catch {} if ($('q').value.trim() !== q) $('q').value = q; at = {}; }
  else { const [c = 0, ch = 0, n = 0] = to.split('.').map(Number); at = all?.[c - 1] ? { c, ch: all[c - 1][ch - 1] ? ch : 0, n } : {}; if (!at.ch) $('q').value = ''; }
  if (at.ch) { draw(); const row = $('list').querySelector('[aria-current]'); if (row && roomy.matches) row.scrollIntoView({ block: 'nearest' }); else if (had !== at.c) $('left').scrollTop = 0; return chapter(top); }
  scroller.open(null); document.body.classList.remove('reading'); welcome(); draw(); $('left').scrollTop = top || 0;
}
scroller = makeScroller($('read'), store, el, on => $('foot').classList.toggle('rolling', on)); // the same as in the songs, with one speed for the whole book
steps = makeSteps(el, $('read'), () => scroller.playing, stick, { one: 'sloka', many: 'slokas', whole: 'chapter' });
addEventListener('popstate', e => route(e.state?.top));
// Typing goes to the results. Each further letter changes that same page, but a search something was opened from is kept for Back.
function search() {
  const q = $('q').value.trim(), on = location.hash.startsWith('#q='); $('clear').hidden = !q;
  if (!info.about) return; if (q) go('q=' + encodeURIComponent(q), on && !history.state?.used); else if (on) go('home', true); else draw();
}
let wait; $('q').oninput = () => { clearTimeout(wait); wait = setTimeout(search, 150); };
$('q').onkeydown = e => { if (e.key !== 'Enter') return; clearTimeout(wait); search(); $('q').blur(); if (first) go(first); };
$('clear').onclick = () => { $('q').value = ''; search(); $('q').focus(); };

// ---- The menu ----
// An older script doesn't say whether it's open to members; then the choice starts empty.
function drawShare() { $('share').hidden = !info.about; $('sees').value = info.sees === undefined ? '?' : info.sees ? '1' : ''; }
async function openMenu(join = false) {
  $('join').hidden = !join; $('inside').hidden = join; $('menu-title').textContent = join ? 'Sign in' : 'Menu'; if (!busy) say(''); drawShare(); drawHear();
  const kept = await K.kept(); $('used').textContent = kept.length ? `${mb(kept.reduce((a, x) => a + x.size, 0))}: canto${kept.length > 1 ? 's' : ''} ${kept.map(x => x.n).sort((a, b) => a - b).join(', ')}` : 'Nothing yet. A canto is saved when you open it.';
  const sounds = await K.keptSounds(); if (sounds.length) $('used').textContent += `. ${plural(sounds.length, 'recording')}, ${mb(sounds.reduce((a, x) => a + x.size, 0))}`;
  $('publish').hidden = info.role !== 'publisher';
  const a = info.about; $('now').textContent = a ? `Published: ${plural(a.slokas.reduce((s, c) => s + c.length, 0), 'chapter')}, ${plural(a.count, 'sloka')}.` : 'Nothing has been published yet.';
  if (!$('menu').open) $('menu').showModal();
}
$('update').onclick = () => openMenu(!pass); $('close').onclick = () => $('menu').close(); $('menu').onclick = e => { if (e.target === $('menu')) $('menu').close(); };
$('show-pass').onchange = e => { $('pass').type = e.target.checked ? 'text' : 'password'; };
$('reset').onclick = async () => {
  player.close(); await K.dropSounds(); await K.dropCantos(); store.clear(); mem.clear(); wide = false; shown = ''; $('q').value = ''; root.style.removeProperty('--size'); history.replaceState({ i: 0 }, '', '#1.1'); await route(); await openMenu(); say('Done. Everything is back to how it was at first.');
};
async function job(f) { if (busy) return; busy = true; try { say(await f()); } catch (e) { if (!e.friendly) console.error(e); say(e.friendly || 'Something went wrong. Please try again.'); } finally { busy = false; bar(); } }
$('join').onsubmit = e => { e.preventDefault(); const p = typedCode($('pass').value.trim()); if (!p) return; job(async () => {
  say('Opening…'); const had = pass; pass = p; let r; try { r = await ask('bh', p); } catch (x) { pass = had; if (x.code === 'not-allowed') x.friendly = 'Your publishers haven’t opened the Srimad Bhagavatham to members.'; throw x; }
  Object.assign(info, { pass: p, version: r.version, about: r.about || null, role: r.role, sees: r.sees }); await K.saveInfo(info); open = true; $('pass').value = ''; $('menu').close(); route(); if (r.sounds) check(); return ''; }); };

// ---- Publishing ----
const friendly = text => Object.assign(new Error(text), { friendly: text });
$('file').onchange = e => { const files = [...e.target.files]; e.target.value = ''; if (!files.length) return; pair = null; $('send').hidden = true; $('found').textContent = ''; job(async () => {
  if (files.length !== 2) throw friendly('Choose both PDFs together: the English one and the Sanskrit one.');
  const { readPair } = await import('./pair.js'); say('Reading the PDFs…'); pair = await readPair(files, bar);
  $('found').textContent = `Both PDFs match: ${plural(pair.about.slokas.length, 'canto')}, ${plural(pair.about.slokas.reduce((s, c) => s + c.length, 0), 'chapter')}, ${plural(pair.about.count, 'sloka')}.`; $('send').hidden = false; return 'Nothing is published yet.'; }); };
$('send').onclick = () => job(async () => {
  const upload = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join(''); let n = 0;
  for (const [c, data] of pair.cantos) { say(`Publishing canto ${c} of 12. Please keep this page open.`); bar(n++ / 12); await patiently('bh-put', { upload, n: c, data }); }
  const r = await ask('bh-done', pass, { upload, about: pair.about });
  mem.clear(); await K.dropCantos(); Object.assign(info, { version: r.version, about: pair.about }); await K.saveInfo(info); pair = null; $('send').hidden = true; $('found').textContent = ''; shown = ''; route(); await openMenu();
  return 'Published. Publishers can read it now. Members can’t, until you choose “Members too” above.'; });
$('sees').onchange = e => { const on = e.target.value === '1'; job(async () => {
  try { await ask('bh-see', pass, { on }); } catch (x) { drawShare(); throw x; }
  info.sees = on; await K.saveInfo(info); return on ? 'Members can now read it. They see its tab the next time they open the app.' : 'Only publishers can open it now. It comes off members’ devices the next time they open it.'; }); };

function drawHear() {
  $('hear').hidden = !info.about; const s = info.sounds, all = info.about?.slokas || []; if (!s) { $('heard').textContent = 'Publishers can listen to the chapters. Members never can, even when they can read it.'; return; }
  const none = all.map((chs, i) => [i + 1, chs.filter((_, k) => !s[`${i + 1}.${k + 1}`]).length, chs.length]).filter(x => x[1]);
  $('heard').textContent = `Found for ${Object.keys(s).length} of ${plural(all.reduce((t, c) => t + c.length, 0), 'chapter')}.` + (none.length ? ' Missing: ' + none.map(([c, n, of]) => `canto ${c}${n < of ? ` (${n})` : ''}`).join(', ') + '.' : '') + ' Members can’t hear them.';
}
const TROUBLE = { 'no-folder': 'Google couldn’t open that folder. In Drive, share it as a Viewer with the Google account your Kriti Search script is in, then try again.', 'no-sounds': 'No recordings were found there. Their names need the canto and chapter, such as “SK 08 AD 03”.' };
$('hear').onsubmit = e => { e.preventDefault(); const link = $('folder').value.trim(), id = /\/folders\/([\w-]{10,})/.exec(link)?.[1], key = /[?&]resourcekey=([\w-]+)/.exec(link)?.[1]; job(async () => {
  if (!id) throw friendly('Paste the link to a folder: in Google Drive, open the folder’s menu, then Share, then Copy link.');
  say('Looking through the folder. This can take a minute or two…'); let r; try { r = await ask('bh-folder', pass, { id, key }); } catch (x) { x.friendly = TROUBLE[x.code] || x.friendly; throw x; }
  await heard(r.version, r.sounds); $('folder').value = ''; drawHear(); return 'Done.' + (r.big ? ` ${plural(r.big, 'recording')} over 45 MB can’t be used.` : ''); }); };

// ---- Starting ----
const view = window.visualViewport, fit = () => { root.style.setProperty('--vt', Math.max(0, view.offsetTop) + 'px'); root.style.setProperty('--vh', view.height + 'px'); };
if (view) { view.addEventListener('resize', fit); view.addEventListener('scroll', fit); fit(); }
if (+store.get('size')) root.style.setProperty('--size', +store.get('size') + 'px');
if ('serviceWorker' in navigator) {
  const had = navigator.serviceWorker.controller?.scriptURL === new URL('./sw.js', location).href;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) $('newer').hidden = false; });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
}
$('newer').onclick = () => location.reload();
info = await K.loadInfo(); open = !!info.about; if (ready) pass = await K.signIn(FROM) || info.pass || ''; route(); // the page may be one that has to be fetched
if (ready) await check();
addEventListener('pagehide', remember);
document.addEventListener('visibilitychange', () => { if (document.hidden) remember(); else if (!busy && !scroller.playing && !player.playing) check(); });
