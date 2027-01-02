// Some recordings don't say how long they are, so browsers guess it, and a jump then lands a second or two away from the place asked for.
// This puts the true length and a table of places (a "Xing" header) at the front of such an mp3. The sound itself isn't touched.
const RATES = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]];
function frame(b, i) { // the piece of sound at i, or null
  if (i + 4 > b.length || b[i] !== 255 || (b[i + 1] & 0xE6) !== 0xE2) return null; // layer III only
  const v = b[i + 1] >> 3 & 3, r = b[i + 2] >> 4, h = b[i + 2] >> 2 & 3; if (v === 1 || !r || r === 15 || h === 3) return null;
  const one = v === 3, hz = [44100, 48000, 32000][h] / (one ? 1 : v === 2 ? 2 : 4), mono = b[i + 3] >> 6 === 3;
  const size = rate => Math.floor((one ? 144000 : 72000) * RATES[one ? 0 : 1][rate] / hz);
  return { size: size(r) + (b[i + 2] >> 1 & 1), sizeAt: size, hz, per: one ? 1152 : 576, side: one ? (mono ? 17 : 32) : mono ? 9 : 17 };
}
// The same mp3 with the header, and its true length in seconds; or null if it has one already or isn't a plain mp3.
export function steadied(b) {
  let i = 0; if (b[0] === 73 && b[1] === 68 && b[2] === 51) i = 10 + (b[6] << 21 | b[7] << 14 | b[8] << 7 | b[9]) + (b[5] & 16 ? 10 : 0);
  const near = i + 4096; let f; for (;; i++) { if (i > near || i >= b.length) return null; f = frame(b, i); if (f && frame(b, i + f.size)) break; }
  const from = i, first = f, at = i + 4 + f.side, name = String.fromCharCode(...b.subarray(at, at + 4)), vbri = String.fromCharCode(...b.subarray(i + 36, i + 40)); if (name === 'Xing' || name === 'Info' || vbri === 'VBRI') return null;
  const places = []; let least = f.size, most = f.size;
  while ((f = frame(b, i)) && f.hz === first.hz && i + f.size <= b.length) { places.push(i - from); least = Math.min(least, f.size); most = Math.max(most, f.size); i += f.size; }
  if (i < b.length - 4096 || places.length < 10) return null; // something in the middle couldn't be followed
  let rate = 1; while (rate < 15 && first.sizeAt(rate) < 124 + first.side) rate++; if (rate > 14) return null;
  const head = new Uint8Array(first.sizeAt(rate)), total = i - from + head.length, put = (p, n) => { for (let k = 0; k < 4; k++) head[p + k] = n >>> 24 - 8 * k; };
  head.set([255, b[from + 1] | 1, rate << 4 | b[from + 2] & 12, b[from + 3]]); let p = 4 + first.side;
  head.set([...(most - least <= 1 ? 'Info' : 'Xing')].map(c => c.charCodeAt()), p); put(p + 4, 7); put(p + 8, places.length); put(p + 12, total);
  for (let k = 0; k < 100; k++) head[p + 16 + k] = Math.min(255, Math.floor((places[Math.floor(k / 100 * places.length)] + head.length) / total * 256));
  return { parts: [head, b.subarray(from, i)], length: places.length * first.per / first.hz };
}
export async function steady(blob) {
  try { const done = steadied(new Uint8Array(await blob.arrayBuffer())); return done ? new Blob(done.parts, { type: 'audio/mpeg' }) : blob; } catch { return blob; }
}
