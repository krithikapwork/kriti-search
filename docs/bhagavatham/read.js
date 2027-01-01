// Reads the two Srimad Bhagavatham PDFs, one in English letters and one in Devanagari, into cantos, chapters and slokas.
import { devanagari } from '../scripts.js';
// The Devanagari PDF names many of its letters wrongly, so each was read from its shape. \ue000 is the hook for r, as in ../glyphs.js.
const LETTERS = `1श्र|2ी|3म|4द्|5भ|6ा|7ग|8व|9त|10्|11अ|12थ|13प्र|14स्|15क|16न्|17द|18ो|19ऽ|20ध्|21य|22ज|23इ|24र|25श|26च|27े\ue000|28ष|29ु|30ि|31ज्ञ|32ट्|33े|34न|35ब्र|36ह्|37हृ|38आ|39ि|40ि|41स|42ू|43ि|44ृ|45ि|46ि|47त्र|48ि|49ो\ue000|50ध|51म्|52ह|53त्|54प|55\ue000|56ज्|57झ|58ै|59ण|60ल|61ि|62ई|63श्|64रु|65रू|66क्ष|67ल्|68ळ|69फ|70ख|71द्र|72ब|73ऋ|74ौ|75स्र|76ए|77ग्|78च्|79छ|80ऊ|81घ|82ख्|83प्|84ि|85ष्|86ठ|87ग्र|88ञ्|89ि|90भ्|91ी|92व्|93द्द|94क्|95ी|96ष्र|97ङ्|98उ|99ट|100ण्|101ड्|102द्ध|103क्र|104ढ|105व्र|106द्भ|107ै\ue000|108ब्|109छ्र|110दृ|111य्|112क्ष्|113ड|114ह्र|115भ्र|116ि|117ओ|118थ्|119ध्र|120ञ|121घ्र|122ी\ue000|123म्र|124ह्|125ऐ|126औ|127ठ्|128ि|129त्र्|130ट्र|131द्म्|132ज्ञ्|133न्र|134घ्|135द्म|136ी|137ज्र|138ग्र्|139ॠ|140छ्|141ौ\ue000|142ढ्र|143ट्ट|144ढ्|145ड्र|146ध्र्|147छ्|148ज्र्|149छ्रु|150घ्र्|151भ्र्|152श्र्|153द्र्|154ी\ue000|155द्ध्|156ळ्|157क्ष्र|158ङ|159द्द्|160क्र्|161ट्र्|162ह्र्`;
const MAP = new Map(LETTERS.split('|').map(x => [parseInt(x), x.replace(/^\d+/, '')]));

// The lines of a page, each in the order it was written, with the left edge of its first letter.
async function linesOf(page, OPS) {
  const { fnArray, argsArray } = await page.getOperatorList(), rows = [];
  let font = null, size = 1, tm = [1, 0, 0, 1, 0, 0], line = tm, lead = 0, cs = 0, ws = 0;
  const move = (x, y) => { tm = line = [line[0], line[1], line[2], line[3], line[0] * x + line[2] * y + line[4], line[1] * x + line[3] * y + line[5]]; };
  let ctm = page.getViewport({ scale: 1 }).transform; const stack = [], mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  for (let i = 0; i < fnArray.length; i++) {
    const a = argsArray[i];
    switch (fnArray[i]) {
      case OPS.save: stack.push([ctm, font, size, lead, cs, ws]); break;
      case OPS.restore: if (stack.length) [ctm, font, size, lead, cs, ws] = stack.pop(); break;
      case OPS.transform: ctm = mul(ctm, a); break;
      case OPS.beginText: tm = line = [1, 0, 0, 1, 0, 0]; break;
      case OPS.setTextMatrix: tm = line = [...(a[0]?.length ? a[0] : a)]; break;
      case OPS.moveText: move(a[0], a[1]); break;
      case OPS.setLeading: lead = a[0]; break;
      case OPS.setLeadingMoveText: lead = -a[1]; move(a[0], a[1]); break;
      case OPS.nextLine: move(0, -lead); break;
      case OPS.setCharSpacing: cs = a[0]; break;
      case OPS.setWordSpacing: ws = a[0]; break;
      case OPS.setFont: font = page.commonObjs.get(a[0]); size = a[1]; break;
      case OPS.showText: {
        const symbols = /TTD6/.test(font.name), ours = /TT93/.test(font.name); let s = '', w = 0;
        for (const g of a[0]) { if (typeof g === 'number') { w -= g / 1000 * size; continue; } s += symbols ? '' : ours ? MAP.get(g.originalCharCode) ?? g.unicode : g.unicode; w += g.width / 1000 * size + cs + (g.isSpace ? ws : 0); }
        const m = mul(ctm, tm); tm = mul(tm, [1, 0, 0, 1, w, 0]); if (Math.abs(m[1]) > Math.abs(m[0])) break; // the page number is printed sideways
        let r = rows.find(r => Math.abs(r.y - m[5]) < 5); if (!r) rows.push(r = { y: m[5], x: m[4], s: '' });
        if (s.trim() && !r.s.trim()) r.x = m[4]; r.s += s;
      }
    }
  }
  return rows.sort((a, b) => a.y - b.y); // y counts downwards here, and follows the page's rotation
}
// The hook is sounded before its whole cluster, which here can end in the middle of a split word: मूर्त् यभि. And the long vowel r is a sign of its own after a consonant.
const hooks = s => s.replace(/((?:[क-हळ]्)*[क-हळ]्?[\u093e-\u094c]*)\ue000/g, 'र्$1').replace(/्ॠ/g, 'ॄ');
const tidy = (s, script) => (script ? devanagari(hooks(s)) : s.replace(/ӥ/g, 'ṅ').replace(/§/g, 'ñ')).replace(/[\s\u200c\u200d]+/g, ' ').replace(/ ([:|;!])/g, '$1').trim();

// Returns { script, chapters: Map('10.31' → [{ n, text }]) }. Slokas are numbered in front.
export async function readBook(doc, OPS, onProgress = () => {}) {
  const chapters = new Map(); let now = null, script = false, top = null;
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p), rows = await linesOf(page, OPS); page.cleanup(); if (p % 20 === 0) onProgress(p / doc.numPages);
    for (const r of rows) {
      if (/[\u0900-\u097f]/.test(r.s)) script = true;
      const s = tidy(r.s, script), head = /^(?:skandha|स्कन्द|स्कन्ध)\s*-?\s*(\d+)\s*:\s*(?:aDhyaaya|अध्याय)\s*-?\s*(\d+)/.exec(s);
      if (head) { top = `${+head[1]}.${+head[2]}`; now = null; if (!chapters.has(top)) chapters.set(top, []); continue; }
      if (!s || !top || /^-+$/.test(s) || /^Page ?\d+$/.test(s)) continue;
      if (/^(?:aTha|अथ) .*(?:skandha|स्कन्द|स्कन्ध)\s*:/.test(s) && s.length < 90) continue; // the next chapter's title
      // The closing prayer after the last sloka is kept apart from it, as number 0.
      if (now?.n && /^(?:ithi|इति) (?:s\w*ree\w*|श्रीम\S*)\s*(?:bhaagavath|भागवत)/i.test(s)) { now = { n: 0, lines: [s] }; chapters.get(top).push(now); continue; }
      const v = /^(\d{1,3})(?=\s|[^\d.])\s*(.*)$/.exec(s);
      if (v) { now = { n: +v[1], lines: [] }; chapters.get(top).push(now); if (v[2]) now.lines.push(v[2]); }
      else if (now) now.lines.push(s); else { now = { n: 0, lines: [s] }; chapters.get(top).push(now); }
    }
  }
  return { script, chapters: new Map([...chapters].map(([k, v]) => [k, v.map(x => ({ n: x.n, text: x.lines.join('\n') }))])) };
}
