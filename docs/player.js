// A small player for a song's recordings. YouTube ones play in YouTube's own player, which its rules say must stay in view.
// Ones from the group's Drive folder are sound only.
import { noteParts, audioId } from './edits.js';
import { clock } from './scroll.js';

// The video in a YouTube address and the second it starts at, or null for a playlist or channel.
export function videoSpot(link) {
  let u; try { u = new URL(link); } catch { return null; }
  if (!/^(www\.youtube\.com|youtu\.be)$/.test(u.hostname)) return null;
  const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) : /^\/(?:embed|shorts|live|v)\/([^/]+)/.exec(u.pathname)?.[1] || u.searchParams.get('v');
  if (!/^[\w-]{11,}$/.test(id || '')) return null; // like YouTube, only the first 11 characters count
  // Some of the book's links have their start time tucked inside another part of the address.
  let all = u.search + '&' + u.hash.slice(1); try { all = decodeURIComponent(all); } catch {}
  const t = /[?&](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?(?=&|$)/.exec(all) || [];
  return { id: id.slice(0, 11), start: (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0) };
}
// What the player can play at an address, or null.
export function tuneAt(href) { const a = audioId(href), v = !a && videoSpot(href); return a ? { id: a, start: 0, sound: true, href } : v ? { ...v, href } : null; }
// The song's own link first, then any in its note.
export function tunesOf(s) {
  const out = [];
  for (const href of [s.video || '', ...noteParts(s.note || '').filter(p => p.tube || p.audio).map(p => p.href)]) {
    const v = tuneAt(href); if (v && !out.some(o => o.id === v.id && o.start === v.start)) out.push(v);
  }
  return out;
}
let api = null;
const loadApi = () => api ||= new Promise((yes, no) => {
  const s = document.createElement('script'), fail = () => { clearTimeout(timer); s.remove(); api = null; no(new Error('offline')); }, timer = setTimeout(fail, 15000);
  window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); yes(window.YT); };
  s.src = 'https://www.youtube.com/iframe_api'; s.onerror = fail; document.head.append(s);
});

// An audio element that answers like YouTube's player. It is woken by a moment of silence within the tap,
// because phones won't let it start by itself once the recording has arrived.
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
function makeSound(changed, failed) {
  const a = new Audio(); let url = '', rate = 1;
  const on = (e, f) => a.addEventListener(e, () => { if (url) f(); });
  on('playing', () => changed({ data: 1 })); on('pause', () => { if (!a.ended) changed({ data: 2 }); }); on('ended', () => changed({ data: 0 })); on('error', () => failed({ data: 'sound' }));
  const stop = () => { const old = url; url = ''; a.pause(); a.removeAttribute('src'); a.load(); if (old) URL.revokeObjectURL(old); };
  return {
    stop, wake() { a.src = SILENCE; a.play().catch(() => {}); },
    use(blob) { return new Promise(ok => { url = URL.createObjectURL(blob); a.addEventListener('loadedmetadata', ok, { once: true }); a.src = url; a.playbackRate = a.defaultPlaybackRate = rate; a.load(); }); },
    playVideo() { a.play().catch(() => {}); }, pauseVideo() { a.pause(); }, seekTo(t) { a.currentTime = t; },
    getCurrentTime: () => a.currentTime, getDuration: () => Number.isFinite(a.duration) ? a.duration : 0,
    getPlaybackRate: () => a.playbackRate, setPlaybackRate(r) { rate = r; a.playbackRate = a.defaultPlaybackRate = r; },
  };
}

const LEAST = 1; // the shortest part, in seconds
export const SPEEDS = [.5, .75, 1, 1.25, 1.5];
// Which of the slider's three points a finger at x takes hold of: a handle when it is on one, or else the place being played.
// The handles are 22 wide and stand just outside the part, so they never cover the place being played.
export function grab(x, start, end, reach = 18) {
  const a = Math.abs(x - (start - 11)), b = Math.abs(x - (end + 11));
  if (Math.min(a, b) > reach) return 'at';
  return a < b ? 'start' : 'end';
}
// `getSound(id, progress)` gives a Drive recording as a Blob.
export function makePlayer(el, moved, getSound) {
  let song = null, tunes = [], now = 0, yt = null, ready = false, turn = 0, timer = 0, hint = 0, playing = false, speed = 1, length = 0, at = 0, seen = -1, since = 0;
  let start = 0, end = null, loop = false, held = null, off = 0, sent = 0; // `end` is null until it is moved: the whole recording
  let tube = null, tubeReady = false, dead = false, loaded = '', sound = null; // `yt` is whichever of `tube` and `sound` is in use
  let staying = false, want = true, began = 0; // whether the player goes along to the next song, and whether it plays there
  const button = (text, name, onclick) => el('button', { type: 'button', textContent: text, ariaLabel: name, onclick });
  const go = button('', 'Play', () => { want = !playing; if (playing) yt.pauseVideo(); else { yt.playVideo(); expect(); } });
  const back = button('«', 'Back 30 seconds', () => seek(at - 30)), on = button('»', 'Forward 30 seconds', () => seek(at + 30));
  const slow = button('−', 'Slower recording', () => pace(-1)), fast = button('+', 'Faster recording', () => pace(1)), rate = el('b');
  const looper = button('Loop', 'Loop the part between the two handles', () => { loop = !loop; if (loop) { seek(start); yt.playVideo(); expect(); } draw(); });
  go.className = 'go'; for (const b of [back, on]) b.append(el('small', { textContent: '30' }));
  const time = el('small'), total = el('small'), note = el('p', { role: 'status' });
  // The whole player fills the screen, so its slider and buttons stay in reach. iPhones only let it fill the app's own window.
  let full = false;
  const wide = button('', 'Full screen', () => fill(!full)); wide.className = 'wide';
  wide.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M2 7V2h5M13 2h5v5M18 13v5h-5M7 18H2v-5"/></svg>';
  function fill(on) {
    if (on === full) return;
    full = on; box.classList.toggle('full', on); wide.ariaLabel = on ? 'Leave full screen' : 'Full screen';
    if (on) box.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement === box) document.exitFullscreen().catch(() => {});
    if (!on) moved();
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) fill(false); });
  document.addEventListener('keydown', e => { if (full && e.key === 'Escape') fill(false); });
  const point = (k, name) => { const x = el('span', { className: k, tabIndex: 0, role: 'slider', ariaLabel: name }); x.onkeydown = e => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (d && ready) { e.preventDefault(); put(k, (k === 'at' ? at : k === 'start' ? start : last()) + d); settle(k); } }; return x; };
  const points = { at: point('at', 'Place in the recording'), start: point('start', 'Start of the part'), end: point('end', 'End of the part') };
  const track = el('div', { className: 'track' }, el('i'), points.start, points.end, points.at);
  const choose = el('div', { className: 'tunes', role: 'group', ariaLabel: 'Tune' }), screen = el('div', { className: 'screen' });
  const box = el('div', { id: 'player', role: 'group', ariaLabel: 'Recording', hidden: true }, choose,
    el('div', { className: 'view' }, screen, el('div', { className: 'ends' }, button('×', 'Close the recording', () => { if (full) return fill(false); close(); moved(); }), wide)),
    el('div', { className: 'line' }, time, track, total), el('div', { className: 'keys' }, back, go, on, slow, rate, fast, looper), note);

  const last = () => end ?? length;
  const say = (text, link) => note.replaceChildren(...[text, link && el('a', { href: link, target: '_blank', rel: 'noopener', textContent: 'Open in YouTube' })].filter(Boolean));
  function draw() {
    go.textContent = playing ? '❚❚' : '▶\uFE0E'; go.ariaLabel = playing ? 'Pause' : 'Play';
    for (const x of [go, back, on, looper]) x.disabled = !ready;
    slow.disabled = !ready || speed <= SPEEDS[0]; fast.disabled = !ready || speed >= SPEEDS.at(-1);
    rate.textContent = speed + '×'; looper.setAttribute('aria-pressed', loop); tell();
  }
  function tell() {
    const share = t => length ? Math.min(1, Math.max(0, t / length)) : 0;
    for (const [k, t] of [['at', at], ['start', start], ['end', last()]]) {
      track.style.setProperty('--' + k, k === 'end' && !length ? 1 : share(t));
      const p = points[k]; p.ariaValueMin = 0; p.ariaValueMax = Math.round(length); p.ariaValueNow = Math.round(t); p.ariaValueText = clock(t);
    }
    // While an end is being moved, its own time is shown.
    time.textContent = clock(held === 'start' ? start : held === 'end' ? last() : at); total.textContent = clock(length);
  }
  function pace(d) { speed = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, SPEEDS.indexOf(speed) + d))]; yt.setPlaybackRate(speed); draw(); }
  // Moves one point, and the video with it.
  function put(k, t) {
    t = Math.min(length, Math.max(0, t));
    if (k === 'start') start = t = Math.min(t, last() - LEAST); else if (k === 'end') end = t = Math.max(t, start + LEAST);
    at = Math.min(t, Math.max(0, length - .5)); const n = performance.now();
    if (n - sent > 200) { sent = n; yt.seekTo(at, false); }
    tell();
  }
  // Let go of the end and its last two seconds are heard; anything else plays on from where it was put.
  function settle(k) { if (k === 'end' && end >= length - .5) end = null; seek(k === 'end' ? Math.max(start, last() - 2) : at); }
  const spotted = e => { const r = track.getBoundingClientRect(); return [e.clientX - r.left - 22, r.width - 44]; };
  track.onpointerdown = e => {
    if (!ready || !length || held) return;
    const [x, w] = spotted(e); held = grab(x, start / length * w, last() / length * w); off = held === 'at' ? 0 : x - (held === 'start' ? start : last()) / length * w; // so a handle doesn't jump when touched
    try { track.setPointerCapture(e.pointerId); } catch {}
    if (held === 'at') put('at', x / w * length); tell();
  };
  track.onpointermove = e => { if (!held) return; const [x, w] = spotted(e); put(held, (x - off) / w * length); };
  track.onpointerup = track.onpointercancel = () => { if (!held) return; const k = held; held = null; if (ready) settle(k); };
  function seek(t) {
    if (!ready) return;
    at = Math.min(Math.max(0, t), length ? Math.max(0, length - .5) : t); seen = -1; since = performance.now(); yt.seekTo(at, true); tell();
  }
  function tick() {
    if (!ready || held) return;
    const n = performance.now(), t = yt.getCurrentTime() || 0; length = yt.getDuration() || length;
    // YouTube reports the time only a few times a second, so it is carried on in between.
    if (t !== seen) { if (n - since > 400 || seen >= 0) { at = t; since = n; } seen = t; } else if (playing) { at += (n - since) / 1000 * speed; since = n; }
    if (loop && playing && at >= last()) seek(start);
    tell();
  }
  function expect() { // phones may refuse to start a video until it has been tapped itself
    clearTimeout(hint); hint = setTimeout(() => { if (ready && !playing) say(tunes[now].sound ? 'Tap ▶ to start it.' : 'Tap the video once to start it.'); }, 3500);
  }
  function changed(e) {
    if (e.data === 1) want = true; else if (e.data === 2 && playing && performance.now() - began > 1000) want = false; // paused on the video itself
    playing = e.data === 1 || (e.data === 3 && playing);
    if (e.data === 1) { clearTimeout(hint); say(''); if (yt.getPlaybackRate() !== speed) yt.setPlaybackRate(speed); since = performance.now(); seen = -1; }
    if (e.data === 0 && loop) { seek(start); yt.playVideo(); }
    draw();
  }
  function failed(e) {
    if (e.data !== 'sound') dead = true;
    clearTimeout(hint); playing = false; ready = false; draw();
    if (e.data === 'sound') { say('This recording can’t be played here. Ask for it as an m4a or mp3 file.'); return moved(); }
    say(e.data === 100 ? 'This video is no longer on YouTube. ' : [101, 150, 153].includes(e.data) ? 'The owner of this video only lets it play in YouTube. ' : 'This video couldn’t play here. ', tunes[now].href); moved();
  }
  async function load(i) {
    const mine = ++turn; halt(); now = i; began = performance.now();
    [...choose.children].forEach((x, n) => x.setAttribute('aria-pressed', n === i));
    const was = box.classList.contains('sound'); box.classList.toggle('sound', !!tunes[i].sound); if (tunes[i].sound) fill(false); if (was !== !!tunes[i].sound) moved();
    say('Loading…'); draw();
    if (tunes[i].sound) {
      sound ||= makeSound(e => { if (yt === sound && ready) changed(e); }, e => { if (yt === sound) failed(e); });
      yt = sound; if (want) sound.wake();
      try {
        const blob = await getSound(tunes[i].id, n => { if (mine === turn) say(`Getting the recording… ${n}%`); });
        if (mine !== turn) return; await sound.use(blob); if (mine !== turn) return;
        ready = true; sound.setPlaybackRate(speed); say(''); draw(); if (want) { sound.playVideo(); expect(); } timer = setInterval(tick, 100);
      } catch (e) { if (mine === turn) say(e.friendly || 'Couldn’t get the recording. Check your internet, then close this and try again.'); }
      return;
    }
    let YT; try { YT = await loadApi(); } catch { if (mine === turn) say('Couldn’t reach YouTube. Check your internet, then close this and try again.'); return; }
    if (mine !== turn) return;
    // The same YouTube player goes from tune to tune, so a phone that has let it play once lets it carry on.
    if (tube && dead) { try { tube.destroy(); } catch {} tube = null; }
    if (tube) { yt = tube; if (tubeReady) begin(); return; }
    const spot = el('div'); screen.replaceChildren(spot); tubeReady = dead = false; loaded = tunes[i].href;
    const p = tube = yt = new YT.Player(spot, { width: '100%', height: '100%', videoId: tunes[i].id,
      playerVars: { playsinline: 1, controls: 0, rel: 0, disablekb: 1, start: tunes[i].start, origin: location.origin },
      events: {
        onReady() { if (tube !== p) return; tubeReady = true; if (yt === p) begin(); },
        onStateChange(e) { if (yt === p && ready) changed(e); }, onError(e) { if (yt === p) failed(e); } } });
  }
  function begin() {
    const t = tunes[now], video = { videoId: t.id, startSeconds: t.start };
    ready = true; at = t.start; say('');
    if (want) { if (loaded === t.href) yt.playVideo(); else yt.loadVideoById(video); expect(); } else if (loaded !== t.href) yt.cueVideoById(video);
    loaded = ''; draw(); timer = setInterval(tick, 100);
  }
  function halt() {
    clearInterval(timer); clearTimeout(hint); ready = false;
    try { if (yt && yt === sound) sound.stop(); else yt?.pauseVideo(); } catch {}
    yt = null; playing = loop = false; length = at = start = 0; seen = -1; end = held = null;
  }
  function close() { turn++; fill(false); halt(); try { tube?.destroy(); } catch {} tube = null; tubeReady = false; screen.replaceChildren(); song = null; staying = false; box.hidden = true; }
  function open(s, i, jump) {
    tunes = tunesOf(s); if (!tunes[i]) return;
    song = s.id; staying = true; box.hidden = false; choose.hidden = tunes.length < 2; box.classList.toggle('many', tunes.length > 2);
    choose.replaceChildren(...tunes.map((t, n) => button(`Tune ${n + 1}`, `Tune ${n + 1}`, () => { if (n !== now) { want = true; load(n); } })));
    load(i); moved(jump);
  }
  return {
    box, close,
    get song() { return song; },
    get busy() { return !!song; },
    get playing() { return playing; },
    open(s, i = 0) { want = true; open(s, i, true); },
    // Another song is on the screen, or none. An open player goes along, and waits out of sight while there is nothing to play.
    move(s) {
      const same = song && song === s?.id && tunes.map(t => t.href).join() === tunesOf(s).map(t => t.href).join(); // false once its links are edited
      if (!staying || same) return;
      if (s && tunesOf(s).length) return open(s, 0, false);
      turn++; fill(false); halt(); song = null; box.hidden = true; moved();
    },
  };
}
