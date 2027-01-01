// The master copy's own version of ../scripts.js, which also picks up YouTube links, and reads a book with English beside the song's own letters. Kept apart so that changing it can't affect the everyday app.
// Reads the Tamil and Sanskrit book. Works from glyph numbers, because the PDF's own text is scrambled.
import { TAMIL, DEVANAGARI } from '../glyphs.js';

// Letters come in the order they are drawn. These put them in the order they are spelled.
export function tamil(s) {
  return s.replace(/([\u0bc6-\u0bc8])((?:[\u0b95-\u0bb9]\u0bcd)*(?:\u0b95\u0bcd\u0bb7|[\u0b95-\u0bb9]))/g, '$2$1')
    .replace(/\u0bc6([\u2080-\u2089]?)\u0bcc/g, '\u0bcc$1').replace(/\u0bc6([\u2080-\u2089]?)\u0bbe/g, '\u0bca$1').replace(/\u0bc7([\u2080-\u2089]?)\u0bbe/g, '\u0bcb$1');
}
const D = '[\\u0915-\\u0939\\u0958-\\u095f]\\u093c?';
export function devanagari(s) {
  return s.replace(new RegExp(`ि((?:${D}्)*${D}(?:्र)?)`, 'g'), '$1ि')
    .replace(new RegExp(`((?:${D}्)*${D}(?:्र)?[ा-ौॢॣ]*)\ue000`, 'g'), 'र्$1').replace(/\ue000/g, 'र्');
}

const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
async function pieces(page, OPS) {
  const { fnArray, argsArray } = await page.getOperatorList();
  const out = [], stack = [];
  let ctm = [1, 0, 0, 1, 0, 0], tm = ctm, line = ctm, font = null, size = 1, cs = 0, ws = 0, hs = 1, lead = 0;
  const move = (x, y) => { tm = line = mul(line, [1, 0, 0, 1, x, y]); };
  for (let i = 0; i < fnArray.length; i++) {
    const a = argsArray[i];
    switch (fnArray[i]) {
      case OPS.save: stack.push([ctm, font, size, cs, ws, hs, lead]); break;
      case OPS.restore: if (stack.length) [ctm, font, size, cs, ws, hs, lead] = stack.pop(); break;
      case OPS.transform: ctm = mul(ctm, a); break;
      case OPS.beginText: tm = line = [1, 0, 0, 1, 0, 0]; break;
      case OPS.setTextMatrix: tm = line = Array.isArray(a[0]) || ArrayBuffer.isView(a[0]) ? [...a[0]] : [...a]; break;
      case OPS.moveText: move(a[0], a[1]); break;
      case OPS.setLeading: lead = a[0]; break;
      case OPS.setLeadingMoveText: lead = -a[1]; move(a[0], a[1]); break;
      case OPS.nextLine: move(0, lead); break;
      case OPS.setCharSpacing: cs = a[0]; break;
      case OPS.setWordSpacing: ws = a[0]; break;
      case OPS.setHScale: hs = a[0] / 100; break;
      case OPS.setFont: font = page.commonObjs.get(a[0]); size = a[1]; break;
      case OPS.showText: {
        const kind = /Latha/.test(font.name) ? 't' : /Sanskrit|Mangal/.test(font.name) ? 'd' : '';
        // The simple fonts hold only Latin letters and figures; the numbered ones hold the scripts.
        const map = !font.composite ? null : /Latha/.test(font.name) ? TAMIL : /SanskritText/.test(font.name) ? DEVANAGARI : null;
        let s = '', w = 0;
        for (const g of a[0]) {
          if (typeof g === 'number') { w -= g / 1000 * size; continue; }
          s += map?.get(g.originalCharCode) ?? g.unicode;
          w += g.width / 1000 * size + cs + (g.isSpace ? ws : 0);
        }
        const m = mul(ctm, tm);
        tm = mul(tm, [1, 0, 0, 1, w * hs, 0]);
        // A sign drawn on its own belongs to the letter before it, wherever it sits.
        const sign = out.length && /^[\ue000\u0900-\u0903\u093c\u0941-\u094d]+$/.test(s);
        if (sign) { out.at(-1).s += s; break; }
        const seen = /[\u0b80-\u0bff]/.test(s) ? 't' : /[\u0900-\u097f]/.test(s) ? 'd' : ''; // letters in some other font
        out.push({ x: m[4], y: m[5], end: m[4] + w * hs * m[0], h: Math.abs(size * m[3]), s, kind: map || kind === 'd' ? kind : seen, font: font.name });
      }
    }
  }
  return out;
}

// Is this a book with English beside the Tamil or Sanskrit, and not one of Tamil beside Sanskrit?
export const mixed = titles => titles.filter(t => (t.words.match(/[a-z]/gi) || []).length > 60).length > titles.length * .2;
// The part of a row that is in English letters, whatever font it is printed in. The other script's column goes, with its figures.
export function english(items) {
  const parts = []; let end = null;
  for (const i of items) { if (!i.s.trim()) { if (parts.length) parts[parts.length - 1] += ' '; continue; } if (end === null || i.x - end > 20 || i.x < end - 40) parts.push(''); else if (i.x - end > 1.5) parts[parts.length - 1] += ' '; parts[parts.length - 1] += i.s; end = i.end; }
  const other = /[^\u0000-\u024f\u2010-\u2027]/;
  return parts.map(t => other.test(t) ? t.split(/\s+/).filter(w => !other.test(w)).join(' ') : t).filter(t => /[a-z]/i.test(t)).join('  ').trim();
}
const HEAD = /^\s*(Composer|Deity|IndexedLinks|Language|Tags|Ragam):/;
export async function parseScripts(doc, OPS, onProgress = () => {}) {
  const songs = new Map(), titles = [], fonts = new Set(); // titles: every song printed, { id, title, page, language, composer, deity, ragam, tags, indexedlinks, words }, with or without a number; words: its lines in English letters
  let cur = null, mode = '', title = '', edition = '', at = 0, col = {}, about = {};
  const start = () => { const name = title.replace(/\s+/g, ' ').replace(/^\s*Title:\s*/, '').trim(), id = name.match(/\((\d+)\)\s*$/)?.[1] || ''; titles.push({ id, title: name.replace(/\s*\(\d+\)\s*$/, ''), page: at, words: '' }); cur = { t: [], d: [] }; titles.at(-1).letters = cur; if (id && !songs.has(id)) songs.set(id, cur); };
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    if (p % 25 === 0) onProgress(p / doc.numPages);
    const all = await pieces(page, OPS);
    if (p === 1) edition = all.map(i => i.s).join('').match(/Updated As Of:\s*(\d+-\w+-\d{4})/)?.[1] || '';
    const links = (await page.getAnnotations()).filter(a => a.url && /youtu/.test(a.url));
    page.cleanup();
    const rows = [];
    for (const i of all) {
      if (!i.s || i.y > 735) continue;
      let r = rows.find(r => Math.abs(r.y - i.y) < 5);
      if (!r) rows.push(r = { y: i.y, h: 0, items: [] });
      r.items.push(i); if (i.s.trim()) r.h = Math.max(r.h, i.h);
    }
    rows.sort((a, b) => b.y - a.y);
    // Songs in both scripts have Tamil on the left and Devanagari on the right.
    let last = null;
    for (const r of rows) {
      // Kept in the order they were written: vowel signs can sit to the left of the letter they follow.
      const plain = r.items.map(i => i.s).join('');
      if (!plain.trim() || (r.y < 60 && /^\s*(MasterIndex\s*$|Page\s*\|)/.test(plain))) continue;
      if (r.h >= 14 && /^\s*Title:/.test(plain)) { title = plain; at = p; col = {}; about = { language: '', composer: '', deity: '', ragam: '', tags: '', indexedlinks: '', video: '' }; mode = 'title'; cur = null; continue; }
      if (mode === 'title' && !HEAD.test(plain)) { title += ' ' + plain; continue; }
      if (mode === 'title') mode = 'meta';
      const link = links.find(a => a.rect[1] - 4 < r.y && a.rect[3] > r.y)?.url;
      if (link) { if (mode === 'body') titles.at(-1).video ||= link; else about.video ||= link; }
      if (mode === 'meta') {
        // The table has two columns, and a long entry runs on below its label.
        for (const [side, on] of [['l', i => i.x < 292], ['r', i => i.x >= 292]]) {
          let s = r.items.filter(on).map(i => i.s).join('').replace(/\s+/g, ' ').trim(); if (!s) continue;
          const m = s.match(/^(Composer|Deity|IndexedLinks|Language|Ragam|Tags):\s*/); if (m) { col[side] = m[1].toLowerCase(); s = s.slice(m[0].length); }
          if (s && col[side] in about) about[col[side]] = `${about[col[side]]} ${s}`.trim();
        }
        if (/^\s*Language:/.test(plain)) { start(); Object.assign(titles.at(-1), about); mode = 'body'; last = null; } continue; }
      if (mode !== 'body') continue;
      titles.at(-1).words += (last !== null && last - r.y > 22 ? '\n' : '') + english(r.items) + '\n'; r.items.forEach(i => i.s.trim() && fonts.add(i.font));
      // Figures and punctuation belong to the script beside them.
      let k = null, end = null;
      for (const i of r.items) {
        const ink = i.s.trim();
        // English is a column of its own here, and isn't wanted with the other letters.
        if (/[a-z]/i.test(ink) && (!i.kind || /^[\x20-\x7e]+$/.test(ink))) k = 'e'; else if (ink && i.kind) k = i.kind; else if (ink && end !== null && i.x - end > 20) k = null;
        i.col = k; if (ink) end = i.end;
      }
      k = 't'; for (const i of [...r.items].reverse()) i.col ? k = i.col : i.col = k;
      const parts = ['t', 'd'].map(k => [k, r.items.filter(i => i.col === k)]);
      for (const [k, items] of parts) {
        const first = items.find(i => i.s.trim());
        if (!first) continue;
        let s = '', end = null;
        for (const i of items) { if (end !== null && i.x - end > 6 && !/\s$/.test(s) && !/^\s/.test(i.s)) s += ' '; s += i.s; end = Math.max(end ?? 0, i.end); }
        const body = cur[k];
        if (last !== null && last - r.y > 22 && body.length && body.at(-1)) body.push('');
        const left = k === 't' ? 18 : (cur.left = Math.min(cur.left ?? 999, first.x));
        body.push(' '.repeat(Math.min(8, Math.max(0, Math.round((first.x - left) / 6)))) + (k === 't' ? tamil(s) : devanagari(s)).replace(/[ \u200c\u00a0]+/g, ' ').trim());
      }
      last = r.y;
    }
  }
  const text = a => a.filter(l => !/^\s*\*{3}\s*$/.test(l)).join('\n').trim();
  const out = new Map();
  // A few songs are in English in both books, so they have no Tamil.
  for (const [id, s] of songs) out.set(id, { tamil: /[\u0b80-\u0bff]/.test(s.t) ? text(s.t) : '', sanskrit: text(s.d) });
  for (const t of titles) { const c = t.letters; delete t.letters; t.tamil = /[\u0b80-\u0bff]/.test(c.t) ? text(c.t) : ''; t.sanskrit = /[\u0900-\u097f]/.test(c.d) ? text(c.d) : ''; }
  return { edition, songs: out, titles, fonts: [...fonts], mixed: mixed(titles) };
}
