// The shruthi box: a tambura drone to sing with. The sound is made on the device, so it works offline and needs no recording.
export const PITCHES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const KATTAI = ['1', '1½', '2', '2½', '3', '4', '4½', '5', '5½', '6', '6½', '7']; // the same pitches as harmonium players count them
export const hertz = i => 440 * 2 ** ((i - 21) / 12); // Sa, from the C below middle C up to B
export const RATE = 24000, ROUND = 5.2; // seconds for the four strings, after which it starts again

// One round of the four strings: Pa (or Ma), Sa, Sa, and Sa an octave below. What is still ringing at the end is laid over the start, so it goes round without a join.
export function drone(sa, first = 'Pa', rate = RATE) {
  const size = Math.round(ROUND * rate), out = new Float32Array(size), BLOCK = 128;
  const strings = [[first === 'Ma' ? sa * 2 / 3 : sa * 3 / 4, 0, .8], [sa * .9997, 1.25, .85], [sa * 1.0003, 2.4, .85], [sa / 2, 3.55, 1]];
  for (const [f, at, loud] of strings) {
    const from = Math.round(at * rate), long = Math.round(9 * rate);
    for (let n = 1; n <= 44 && n * f < 7500; n++) {
      // The buzz of a tambura: the high parts of the note bloom first, and the brightness sinks slowly through them.
      const level = t => loud * n ** -.55 * Math.exp(-t * (.3 + .022 * n)) * (.3 + 1.1 * Math.exp(-((Math.log(n) - Math.log(3 + 13 * Math.exp(-t * .55))) ** 2) / .35)) * (1 - Math.exp(-t / (.012 + .004 * Math.min(n, 12)))) * Math.min(1, (9 - t) / 1.5);
      const w = 2 * Math.PI * n * f / rate, c = 2 * Math.cos(w), turn = n * n * 1.7; let a = Math.sin(turn - w), b = Math.sin(turn - 2 * w), now = 0;
      for (let i = 0; i < long; i += BLOCK) {
        const end = Math.min(BLOCK, long - i), next = level((i + end) / rate), up = (next - now) / end;
        for (let j = 0; j < end; j++) { const s = c * a - b; b = a; a = s; out[(from + i + j) % size] += s * (now + up * j); }
        now = next;
      }
    }
  }
  let top = 0; for (const x of out) top = Math.max(top, Math.abs(x));
  for (let i = 0; i < size; i++) out[i] *= .85 / top;
  return out;
}

const KEY = 'kriti-shruthi';
export function makeShruthi(el) {
  const set = { pitch: 2, first: 'Pa', loud: .6 }; // D, until another is chosen
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (PITCHES[s.pitch]) set.pitch = s.pitch; if (s.first === 'Ma') set.first = 'Ma'; if (s.loud >= .05 && s.loud <= 1) set.loud = s.loud; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch {} };
  let box, out, now; const made = new Map(); // `now` is what is sounding
  function play() {
    if (!box) {
      // Like music, so an iPhone set to silent still plays it.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      box = new AudioContext(); out = box.createGain(); out.gain.value = set.loud; out.connect(box.destination);
    }
    box.resume();
    const key = set.pitch + set.first; let sound = made.get(key);
    if (!sound) { const x = drone(hertz(set.pitch), set.first); sound = box.createBuffer(1, x.length, RATE); sound.copyToChannel(x, 0); if (made.size > 3) made.clear(); made.set(key, sound); }
    const src = box.createBufferSource(), gain = box.createGain(), t = box.currentTime;
    src.buffer = sound; src.loop = true; src.connect(gain).connect(out); gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(1, t + .25);
    quiet(); now = { src, gain }; src.start(); show();
  }
  function quiet() { if (!now) return; const t = box.currentTime, { src, gain } = now; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + .35); src.stop(t + .4); now = null; }
  function stop() { quiet(); show(); const b = box; setTimeout(() => { if (!now) b?.suspend(); }, 600); }
  // A phone call or another app can interrupt it.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && now && box.state !== 'running') box.resume(); });

  const btn = (textContent, onclick, more) => el('button', { type: 'button', textContent, onclick, ...more });
  const notes = PITCHES.map((p, i) => { const b = btn('', () => { set.pitch = i; keep(); play(); }); b.append(el('b', { textContent: p }), el('small', { textContent: KATTAI[i] })); b.ariaLabel = `${p.replace('#', ' sharp')}, ${KATTAI[i]} kattai`; return b; });
  const firsts = ['Pa', 'Ma'].map(x => btn(x, () => { set.first = x; keep(); now ? play() : show(); }));
  const loud = el('input', { type: 'range', min: 5, max: 100, value: set.loud * 100, ariaLabel: 'Loudness', oninput() { set.loud = loud.value / 100; if (out) out.gain.setTargetAtTime(set.loud, box.currentTime, .05); keep(); } });
  const go = btn('', () => now ? stop() : play(), { className: 'main' });
  const sheet = el('dialog', { id: 'shruthi' }); sheet.setAttribute('aria-labelledby', 'shruthi-title');
  sheet.append(el('div', { className: 'head' }, el('h2', { id: 'shruthi-title', textContent: 'Shruthi box' }), btn('Close', () => sheet.close())),
    el('div', { className: 'notes', role: 'group', ariaLabel: 'Pitch of Sa' }, ...notes), el('div', { className: 'firsts2' }, el('span', { textContent: 'First string' }), ...firsts), el('div', { className: 'loud' }, el('span', { textContent: 'Loudness' }), loud), go);
  sheet.onclick = e => { if (e.target === sheet) sheet.close(); };
  document.body.append(sheet);
  const paint = b => { const p = PITCHES[set.pitch]; b.textContent = now ? '♪ ' + p : b.dataset.off; b.setAttribute('aria-pressed', !!now); b.title = b.ariaLabel = now ? `Shruthi box, playing ${p.replace('#', ' sharp')}` : 'Shruthi box'; };
  function show() {
    notes.forEach((b, i) => b.setAttribute('aria-pressed', i === set.pitch)); firsts.forEach((b, i) => b.setAttribute('aria-pressed', ['Pa', 'Ma'][i] === set.first));
    go.textContent = now ? '■ Stop' : `▶ Play ${PITCHES[set.pitch]}`; document.querySelectorAll('.shruthi-open').forEach(paint);
  }
  show();
  // A button that opens it. While it plays, the button says which pitch.
  const button = (off = '♪') => { const b = btn('', () => { show(); sheet.showModal(); }, { className: 'shruthi-open' }); b.dataset.off = off; b.setAttribute('aria-haspopup', 'dialog'); paint(b); return b; };
  return { button, get playing() { return !!now; } };
}
