// The master copy's own version of ../scripts.js, which also picks up YouTube links, and reads a book with English beside the song's own letters. Kept apart so that changing it can't affect the everyday app.
// Reads the Tamil and Sanskrit book. Works from glyph numbers, because the PDF's own text is scrambled.
import { TAMIL, DEVANAGARI as COMMON } from '../glyphs.js';
// Rarer letters of Sanskrit Text, which only the master PDF uses. Each was read from its shape, since the PDF's own labels for many are wrong.
const RARE = `485|492ईं|498ऎ|505ॠ|538ऴ|546ग़|576ॄ|592ी\ue000|598े\ue000ं|607्रू|610द्दृ|620ह्रु|621ह्रू|627क्ख|643क्प्र|647क्म्य|656क्श्म|669क्स्त|678क्स्व|679ख्ख|683ख्व|685ग्न्य|690ग्र्य|702ङ्क्त्य|704ङ्क्त्व|722ङ्ग्य|724ङ्ग्व|731ङ्च|732ङ्ज|733ङ्त|746ङ्य|753ङ्ह|758च्छ्य|759च्छ्ल|760च्छ्व|761च्ञ|763च्म|775ज्ञ्य|778ज्म|786झ्र|789ञ्च्य|793ञ्छ्य|797ञ्ज्ञ|800ञ्ज्व|816ट्छ|818ट्ट्य|819ट्ठ|820ट्ण|821ट्त|822ट्त्र|827ट्म|830ट्श|834ट्स|839ट्स्व|845ड्घ|847ड्ज|854ड्द|859ड्भ|862ड्म|864ड्ल|865ड्व|869ढ्व|874त्क्ल|879त्ख|896त्प्ल|907त्ष|912त्स्त्र|917त्स्प|919त्स्फ|923त्स्र|925थ्न|928थ्र|937द्द्य|938द्द्र|941थ्व्य|945द्ध्र|951द्भ्य|953द्भ्व|968ध्र्य|970ध्व्य|978न्ख|981न्ग्र|983न्घ|997न्त्व्य|998न्त्स|1021न्ध्र्य|1037न्म्र|1038न्म्ल|1045न्व्र|1057न्स्म|1065प्क|1069प्छ|1071प्ण|1075प्त्र्य|1096फ्र|1098ब्ग्र|1101ब्त|1107ब्ब|1109ब्भ|1123भ्ल|1129म्न्य|1135म्फ|1138म्ब्र|1151म्व|1158ल्क्य|1160ल्ग्व|1164ल्द|1167ल्फ|1174ल्र|1176ल्ल्य|1182व्ण|1188व्व|1189व्ह|1196श्र्व|1202ष्क्र|1211ष्ट्र्य|1218ष्ण्व|1223ष्फ|1225ष्म्य|1229ष्ष|1231स्क्र|1244स्थ्य|1259स्व्य|1261स्स्य|1282क्|1288घ्|1291छ्|1292ज्व्|1294झ्|1302थ्|1316फ्|1321भ्|1326य्|1328ल्|1330ळ्|1332व्|1335श्|1336ष्|1352क्ष्|1355ग्न्|1362ज्ञ्|1363त्त्|1368ध्र्|1397य|1537स्त्थ|1562ग्ग|1564ग्ण`;
export const DEVANAGARI = new Map([...COMMON, ...RARE.split('|').map(x => [parseInt(x), x.replace(/^\d+/, '')])]);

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
        const map = !font.composite ? null : /Latha/.test(font.name) ? TAMIL : /Sanskrit ?Text/.test(font.name) ? DEVANAGARI : null;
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
    // The columns aren't level with each other, so each one's blank lines are found from its own last line.
    let ends = {};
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
        if (/^\s*Language:/.test(plain)) { start(); Object.assign(titles.at(-1), about); mode = 'body'; ends = {}; } continue; }
      if (mode !== 'body') continue;
      const words = english(r.items); if (words) { titles.at(-1).words += (ends.e - r.y > 22 ? '\n' : '') + words + '\n'; ends.e = r.y; } r.items.forEach(i => i.s.trim() && fonts.add(i.font));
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
        if (ends[k] - r.y > 22 && body.length && body.at(-1)) body.push('');
        const left = k === 't' ? 18 : (cur.left = Math.min(cur.left ?? 999, first.x));
        body.push(' '.repeat(Math.min(8, Math.max(0, Math.round((first.x - left) / 6)))) + (k === 't' ? tamil(s) : devanagari(s)).replace(/[ \u200c\u00a0]+/g, ' ').trim());
        ends[k] = r.y;
      }
    }
  }
  const text = a => a.filter(l => !/^\s*\*{3}\s*$/.test(l)).join('\n').trim();
  const out = new Map();
  // A few songs are in English in both books, so they have no Tamil.
  for (const [id, s] of songs) out.set(id, { tamil: /[\u0b80-\u0bff]/.test(s.t) ? text(s.t) : '', sanskrit: text(s.d) });
  for (const t of titles) { const c = t.letters; delete t.letters; t.tamil = /[\u0b80-\u0bff]/.test(c.t) ? text(c.t) : ''; t.sanskrit = /[\u0900-\u097f]/.test(c.d) ? text(c.d) : ''; }
  return { edition, songs: out, titles, fonts: [...fonts], mixed: mixed(titles) };
}
