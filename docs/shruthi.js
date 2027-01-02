// The shruthi box: a tambura drone to sing with. Its sound is saved on the device, so it works offline.
export const PITCHES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const KATTAI = ['1', '1½', '2', '2½', '3', '4', '4½', '5', '5½', '6', '6½', '7']; // the same pitches as harmonium players count them
// A real tanpura, recorded by sankalp, in loops made by tools/tambura/make.py. Each one serves three pitches, a semitone down, as it is, and a semitone up.
const LOOPS = ['cs', 'e', 'g', 'as'], PAD = .3; // seconds repeated at both ends, so the silence a phone may add there is never heard
export const LENGTH = { "pa-cs": 23.58866, "pa-e": 22.6741, "pa-g": 21.83562, "pa-as": 21.05209, "ma-cs": 23.89993, "ma-e": 22.9829, "ma-g": 22.12696, "ma-as": 21.33939 };
export const loopFor = (pitch, first) => ({ name: `${first.toLowerCase()}-${LOOPS[Math.floor(pitch / 3)]}`, speed: 2 ** ((pitch % 3 - 1) / 12) });
// Kept apart from the apps' own files, so they are fetched once and stay through updates.
const STORE = 'kriti-tambura-1';
async function file(name) {
  const url = new URL(`./tambura/${name}.mp3`, import.meta.url).href; let kept;
  try { kept = await caches.open(STORE); const had = await kept.match(url); if (had) return had.arrayBuffer(); } catch {}
  const r = await fetch(url); if (!r.ok) throw new Error('no sound');
  try { await kept?.put(url, r.clone()); } catch {}
  return r.arrayBuffer();
}

const KEY = 'kriti-shruthi';
export function makeShruthi(el) {
  const set = { pitch: 2, first: 'Pa', loud: .6 }; // D, until another is chosen
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (PITCHES[s.pitch]) set.pitch = s.pitch; if (s.first === 'Ma') set.first = 'Ma'; if (s.loud >= .05 && s.loud <= 1) set.loud = s.loud; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch {} };
  let box, out, now, turn = 0; const made = new Map(); // `now` is what is sounding, or about to
  const level = () => set.loud * 1.5;
  async function play() {
    if (!box) {
      // Like music, so an iPhone set to silent still plays it.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      box = new AudioContext(); out = box.createGain(); out.gain.value = level(); out.connect(box.destination);
    }
    box.resume(); const mine = ++turn, { name, speed } = loopFor(set.pitch, set.first); note.textContent = '';
    if (!made.has(name)) {
      const wait = setTimeout(() => { if (mine === turn) note.textContent = 'Getting the sound…'; }, 300);
      try { const sound = await box.decodeAudioData(await file(name)); if (made.size > 1) made.clear(); made.set(name, sound); }
      catch { if (mine === turn) { quiet(); show(); note.textContent = 'The sound isn’t on this device yet. Connect to the internet once, then try again.'; } return; }
      finally { clearTimeout(wait); }
      if (mine !== turn) return; note.textContent = '';
    }
    const src = box.createBufferSource(), gain = box.createGain(), t = box.currentTime;
    src.buffer = made.get(name); src.loop = true; src.loopStart = PAD / 2; src.loopEnd = PAD / 2 + LENGTH[name]; src.playbackRate.value = speed; src.connect(gain).connect(out); gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(1, t + .4);
    quiet(); now = { src, gain }; src.start(0, PAD / 2); show();
  }
  function quiet() { if (!now) return; const t = box.currentTime, { src, gain } = now; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + .35); src.stop(t + .4); now = null; }
  function stop() { turn++; quiet(); show(); const b = box; setTimeout(() => { if (!now) b?.suspend(); }, 600); }
  // A phone call or another app can interrupt it.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && now && box.state !== 'running') box.resume(); });

  const btn = (textContent, onclick, more) => el('button', { type: 'button', textContent, onclick, ...more });
  const notes = PITCHES.map((p, i) => { const b = btn('', () => { set.pitch = i; keep(); play(); }); b.append(el('b', { textContent: p }), el('small', { textContent: KATTAI[i] })); b.ariaLabel = `${p.replace('#', ' sharp')}, ${KATTAI[i]} kattai`; return b; });
  const firsts = ['Pa', 'Ma'].map(x => btn(x, () => { set.first = x; keep(); now ? play() : show(); }));
  const loud = el('input', { type: 'range', min: 5, max: 100, value: set.loud * 100, ariaLabel: 'Loudness', oninput() { set.loud = loud.value / 100; if (out) out.gain.setTargetAtTime(level(), box.currentTime, .05); keep(); } });
  const note = el('p', { className: 'small' }); note.setAttribute('role', 'status');
  const go = btn('', () => now ? stop() : play(), { className: 'main' });
  const sheet = el('dialog', { id: 'shruthi' }); sheet.setAttribute('aria-labelledby', 'shruthi-title');
  sheet.append(el('div', { className: 'head' }, el('h2', { id: 'shruthi-title', textContent: 'Shruthi box' }), btn('Close', () => sheet.close())),
    el('div', { className: 'notes', role: 'group', ariaLabel: 'Pitch of Sa' }, ...notes), el('div', { className: 'firsts2' }, el('span', { textContent: 'First string' }), ...firsts), el('div', { className: 'loud' }, el('span', { textContent: 'Loudness' }), loud), note, go,
    el('p', { className: 'credit' }, 'A real tanpura, ', el('a', { href: 'https://freesound.org/s/153263/', target: '_blank', rel: 'noopener', textContent: 'recorded by sankalp' }), ' (', el('a', { href: 'https://creativecommons.org/licenses/by/4.0/', target: '_blank', rel: 'noopener', textContent: 'CC BY 4.0' }), '), looped and tuned for this app.'));
  sheet.onclick = e => { if (e.target === sheet) sheet.close(); };
  document.body.append(sheet);
  const paint = b => { const p = PITCHES[set.pitch]; b.textContent = now ? '♪ ' + p : b.dataset.off; b.setAttribute('aria-pressed', !!now); b.title = b.ariaLabel = now ? `Shruthi box, playing ${p.replace('#', ' sharp')}` : 'Shruthi box'; };
  function show() {
    notes.forEach((b, i) => b.setAttribute('aria-pressed', i === set.pitch)); firsts.forEach((b, i) => b.setAttribute('aria-pressed', ['Pa', 'Ma'][i] === set.first));
    go.textContent = now ? '■ Stop' : `▶ Play ${PITCHES[set.pitch]}`; document.querySelectorAll('.shruthi-open').forEach(paint);
  }
  show();
  // The rest is fetched quietly, for when there is no connection.
  setTimeout(async () => { for (const n of Object.keys(LENGTH)) try { await file(n); } catch { return; } }, 5000);
  // A button that opens it. While it plays, the button says which pitch.
  const button = (off = '♪') => { const b = btn('', () => { show(); sheet.showModal(); }, { className: 'shruthi-open' }); b.dataset.off = off; b.setAttribute('aria-haspopup', 'dialog'); paint(b); return b; };
  return { button, get playing() { return !!now; } };
}
