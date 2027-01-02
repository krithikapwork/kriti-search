// Goes along with the recording of a chapter: marks the sloka being chanted, and plays from the one whose number is tapped.
import { TIMES } from './times.js';
// The player keeps its sound to itself, so its audio element is noted here as it is made.
let sound = null; const Plain = window.Audio;
window.Audio = function (...a) { sound = new Plain(...a); sound.addEventListener('timeupdate', () => sound.follow?.()); return sound; }; // this goes on while the phone is locked
export const placeAt = (starts, t) => { let i = -1; starts.forEach((s, k) => { if (s[1] <= t + .05) i = k; }); return i; };

// The worked-out times with the publishers' own corrections in their place, unless those were made on another recording.
export function corrected(time, fix) {
  if (!time || !fix || Math.abs(fix.length - time.length) > 6) return time;
  return { ...time, slokas: time.slokas.map(([n, at]) => [n, fix.t[n] ?? at]) };
}

export function makeFollow(el, { read, lyrics, player, steps, scroller, key, play, fixes, saveFix }) {
  const wrong = new Set(), EARLY = .2; // a little before the first letter, so that it isn't cut
  let now = -1, loop = -1, wish = -1, hand = 0, fixing = -1, spot = 0; // `fixing` is the sloka whose start is being put right, and `spot` where it is for now
  const times = () => key() && !wrong.has(key()) ? corrected(TIMES[key()], fixes()[key()]) : null;
  const loaded = () => player.song === key() && sound && sound.src.startsWith('blob:') && sound.duration > 5 && Number.isFinite(sound.duration) ? sound : null; // not the moment of silence before it, whose length can come out as endless
  const place = i => lyrics().querySelectorAll('.sloka')[i];
  function to(i) { now = loop = fixing = -1; hand = 0; const a = loaded(), t = times(); if (!a || !t) return; a.currentTime = Math.max(0, t.slokas[i][1] - EARLY); a.play().catch(() => {}); look(); }
  function tap(i) { if (loaded()) return to(i); wish = i; if (player.song !== key()) play(); }
  const looper = el('button', { type: 'button', className: 'again', textContent: 'Loop this sloka', onclick() { loop = loop === now ? -1 : now; mark(); } });
  function mark() {
    lyrics()?.querySelectorAll('.sloka').forEach((x, i) => x.classList.toggle('chanted', i === now));
    looper.setAttribute('aria-pressed', loop >= 0 && loop === now);
    const x = now >= 0 && place(now); if (!x) return tools.remove();
    tools.replaceChildren(...(fixing === now ? [panel] : [looper, fixer])); (x.querySelector(':scope>div:not([lang])') || x).append(tools);
  }
  // Putting right where a sloka starts. Each change is heard at once, and nothing is kept until it is saved.
  const btn = (textContent, onclick, more) => el('button', { type: 'button', textContent, onclick, ...more });
  const where = el('b'), word = el('p', { role: 'status' }), tools = el('div', { className: 'tools' });
  const fixer = btn('Fix timing', () => { const t = times(); if (!t || !loaded()) return; fixing = now; loop = -1; spot = t.slokas[now][1]; word.textContent = ''; mark(); show(); hear(); panel.scrollIntoView({ block: 'nearest' }); }, { className: 'again' });
  const show = () => { where.textContent = `${Math.floor(spot / 60)}:${(spot % 60).toFixed(1).padStart(4, '0')}`; auto.hidden = fixes()[key()]?.t[times()?.slokas[fixing]?.[0]] === undefined; };
  const hear = () => { const a = loaded(); if (a) { a.currentTime = Math.max(0, spot - EARLY); a.play().catch(() => {}); } };
  function shift(at, again = true) {
    const t = times(), a = loaded(); if (!t || !a) return; const all = t.slokas, least = fixing ? all[fixing - 1][1] + .5 : 0, most = (all[fixing + 1]?.[1] ?? a.duration) - .5;
    spot = Math.round(Math.min(most, Math.max(least, at)) * 10) / 10;
    word.textContent = at < least ? (fixing ? 'It can’t start before the one above it. Fix that one first.' : '') : at > most ? 'It can’t start after the next one. Fix that one first.' : ''; show(); if (again) hear();
  }
  const nudge = (text, by, name) => btn(text, () => shift(spot + by), { ariaLabel: name });
  const save = btn('Save for all publishers', () => keep(spot), { className: 'main' }), auto = btn('Use the automatic time again', () => keep(null)), leave = btn('Cancel', () => { fixing = -1; now = -1; look(); });
  async function keep(at) {
    const k = key(), i = fixing, a = loaded(), t = times(); if (!a || !t) return; for (const b of [save, auto, leave]) b.disabled = true; word.textContent = 'Saving…';
    try { await saveFix(k, t.slokas[i][0], at, Math.round(a.duration * 100) / 100); if (key() === k && fixing === i) { fixing = -1; to(i); } } catch (e) { word.textContent = e.friendly || 'It couldn’t be saved. Please try again.'; } finally { for (const b of [save, auto, leave]) b.disabled = false; }
  }
  const panel = el('div', { className: 'fix', role: 'group', ariaLabel: 'Fix where this sloka starts' }, el('p', {}, 'Starts at ', where),
    el('div', {}, nudge('−1 s', -1, 'One second earlier'), nudge('−0.2', -.2, 'A little earlier'), nudge('+0.2', .2, 'A little later'), nudge('+1 s', 1, 'One second later')),
    el('div', {}, btn('It starts now', () => { const a = loaded(); if (a) shift(a.currentTime - .2, false); }), btn('Hear it', hear)), word, el('div', {}, save, leave), auto);
  function look() {
    const a = loaded(), t = times(); if (!t || !a) { if (now >= 0) { now = loop = fixing = -1; mark(); } return; }
    if (Math.abs(a.duration - t.length) > 6) { wrong.add(key()); now = loop = wish = -1; mark(); return dress(); } // another recording of this chapter
    if (wish >= 0) { if (!player.playing) return; const i = wish; wish = -1; return to(i); }
    if (fixing >= 0) return; // the mark stays on it
    const all = t.slokas, at = a.currentTime;
    if (loop >= 0) {
      const from = all[loop][1], end = all[loop + 1]?.[1] ?? a.duration;
      if (at >= end - EARLY && at < end + 3 || a.ended) { a.currentTime = from - EARLY; if (a.paused) a.play().catch(() => {}); return; }
      if (at < from - 1 || at >= end) loop = -1; // moved elsewhere with the slider
    }
    const i = placeAt(all, at + EARLY); if (i === now) return;
    now = i; mark();
    // The page goes along, unless it is being moved by hand or by Auto scroll.
    if (i >= 0 && all[i][0] && player.playing && !scroller().playing && Date.now() - hand > 6000) steps().jump(i + 1);
  }
  // The numbers become buttons, where the times are known and there is a recording.
  function dress(can = dress.can) {
    dress.can = can; const t = can && times(), box = lyrics(); if (!box) return; now = fixing = -1;
    box.querySelectorAll('.sloka>b').forEach((b, i) => { const n = b.textContent; b.replaceChildren(t ? el('button', { type: 'button', textContent: n, ariaLabel: `Play from sloka ${n}`, onclick: () => tap(i) }) : n); });
    const tip = document.getElementById('tip'); if (tip) tip.hidden = !t; mark(); look();
  }
  const moved = () => { hand = Date.now(); }; for (const e of ['wheel', 'touchmove']) read.addEventListener(e, moved, { passive: true });
  read.addEventListener('keydown', e => { if (/^(Arrow(Up|Down)|Page|Home|End| )/.test(e.key) && e.target === read) moved(); });
  // The arrows and the index of slokas take the sound along.
  addEventListener('click', e => { if (!e.isTrusted || !loaded() || !times()) return; const b = e.target.closest?.('#steps button:not(.which),#verses button'); if (!b) return; const was = player.playing; setTimeout(() => { const n = steps().now; if (b.textContent === 'Close') return; if (n) { to(n - 1); if (!was) sound.pause(); } }); });
  setInterval(() => { if (sound) { sound.follow = look; if (player.busy || now >= 0) look(); } }, 100);
  return { dress };
}
