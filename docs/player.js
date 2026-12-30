// A small player for a song's recordings. They play in YouTube's own player, which its rules say must stay in view.
import { noteParts } from './edits.js';
import { clock } from './scroll.js';

// The video in a YouTube address and the second it starts at, or null for a playlist or channel.
export function videoSpot(link) {
  let u; try { u = new URL(link); } catch { return null; }
  if (!/^(www\.youtube\.com|youtu\.be)$/.test(u.hostname)) return null;
  const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) : /^\/(?:embed|shorts|live|v)\/([^/]+)/.exec(u.pathname)?.[1] || u.searchParams.get('v');
  if (!/^[\w-]{11}$/.test(id || '')) return null;
  // Some of the book's links have their start time tucked inside another part of the address.
  let all = u.search + '&' + u.hash.slice(1); try { all = decodeURIComponent(all); } catch {}
  const t = /[?&](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?(?=&|$)/.exec(all) || [];
  return { id, start: (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0) };
}
// The song's own link first, then any in its note.
export function tunesOf(s) {
  const out = [];
  for (const href of [s.video || '', ...noteParts(s.note || '').filter(p => p.tube).map(p => p.href)]) {
    const v = videoSpot(href); if (v && !out.some(o => o.id === v.id && o.start === v.start)) out.push({ ...v, href });
  }
  return out;
}
// The stretch of time around a loop that its handles move in, so a short part of a long recording is easy to adjust.
export function around([a, b], length) { const room = Math.max(8, (b - a) / 2); return [Math.max(0, a - room), Math.min(length, b + room)]; }

let api = null;
const loadApi = () => api ||= new Promise((yes, no) => {
  const s = document.createElement('script'), fail = () => { clearTimeout(timer); s.remove(); api = null; no(new Error('offline')); }, timer = setTimeout(fail, 15000);
  window.onYouTubeIframeAPIReady = () => { clearTimeout(timer); yes(window.YT); };
  s.src = 'https://www.youtube.com/iframe_api'; s.onerror = fail; document.head.append(s);
});

const LEAST = 1; // the shortest loop, in seconds
export function makePlayer(el, moved) {
  let song = null, tunes = [], now = 0, yt = null, ready = false, turn = 0, timer = 0, hint = 0, playing = false, speed = 1, length = 0, at = 0, seen = -1, since = 0, from = null, loop = null, sliding = false;
  const button = (text, name, onclick) => el('button', { type: 'button', textContent: text, ariaLabel: name, onclick });
  const range = (name, step) => el('input', { type: 'range', min: 0, max: 1, step, value: 0, ariaLabel: name });
  const go = button('', 'Play', () => { if (!ready) return; if (playing) yt.pauseVideo(); else { yt.playVideo(); expect(); } });
  const back = button('« 5s', 'Back 5 seconds', () => seek(at - 5)), on = button('5s »', 'Forward 5 seconds', () => seek(at + 5));
  const looper = button('', 'Loop', mark), line = range('Place in the recording', .5), time = el('small'), total = el('small'), note = el('p', { role: 'status' });
  const speeds = [.5, .75, 1].map(v => button(v + '×', `Speed ${v}`, () => { speed = v; if (ready) yt.setPlaybackRate(v); draw(); }));
  const a = range('Loop start', .1), b = range('Loop end', .1), at1 = el('small'), at2 = el('small');
  const ends = el('div', { className: 'ends' }, at1, el('div', { className: 'two' }, a, b), at2);
  const choose = el('div', { className: 'seg tunes', role: 'group', ariaLabel: 'Tune' }), screen = el('div', { className: 'screen' });
  go.className = 'go'; looper.className = 'loop';
  const box = el('div', { id: 'player', role: 'group', ariaLabel: 'Recording', hidden: true },
    el('div', { className: 'ptop' }, choose, el('i'), button('Close', 'Close the recording', () => { close(); moved(); })),
    el('div', { className: 'pmain' }, screen, el('div', { className: 'keys' }, go, el('div', {}, back, on), looper, el('div', { className: 'seg', role: 'group', ariaLabel: 'Speed' }, ...speeds))),
    el('div', { className: 'pline' }, time, line, total), ends, note);

  const say = (text, link) => note.replaceChildren(...[text, link && el('a', { href: link, target: '_blank', rel: 'noopener', textContent: 'Open in YouTube' })].filter(Boolean));
  function draw() {
    go.textContent = playing ? '❚❚' : '▶\uFE0E'; go.ariaLabel = playing ? 'Pause' : 'Play';
    for (const x of [go, back, on, looper, line, ...speeds]) x.disabled = !ready;
    looper.textContent = loop ? 'Stop loop' : from === null ? 'Loop' : 'End loop here'; looper.ariaLabel = loop ? 'Stop loop' : from === null ? 'Start a loop here' : 'End the loop here';
    looper.setAttribute('aria-pressed', !!loop || from !== null);
    speeds.forEach((x, i) => x.setAttribute('aria-pressed', [.5, .75, 1][i] === speed));
    ends.hidden = !loop; if (loop) { at1.textContent = clock(loop[0]); at2.textContent = clock(loop[1]); }
    tell();
  }
  function tell() {
    line.max = Math.max(1, length); if (!sliding) { line.value = at; time.textContent = clock(at); } total.textContent = clock(length);
    line.setAttribute('aria-valuetext', clock(at));
  }
  function handles() { const [x, y] = around(loop, length); for (const r of [a, b]) { r.min = x; r.max = y; } a.value = loop[0]; b.value = loop[1]; }
  function mark() {
    if (loop) { loop = null; }
    else if (from === null) { from = at; say('Tap again where the loop should end.'); draw(); moved(); return; }
    else {
      const x = Math.min(from, at), y = Math.max(from, at);
      if (y - x < LEAST) return say('Let it play a little further, then tap to end the loop.');
      loop = [x, y]; handles(); seek(x); yt.playVideo();
    }
    from = null; say(''); draw(); moved();
  }
  for (const r of [a, b]) {
    r.oninput = () => {
      if (!loop) return;
      if (r === a) { loop[0] = Math.min(+a.value, loop[1] - LEAST); a.value = loop[0]; } else { loop[1] = Math.max(+b.value, loop[0] + LEAST); b.value = loop[1]; }
      draw();
    };
    // Heard at once: from the new start, or just before the new end.
    r.onchange = () => { if (!loop) return; handles(); seek(r === a ? loop[0] : Math.max(loop[0], loop[1] - 2)); };
  }
  line.oninput = () => { sliding = true; time.textContent = clock(+line.value); };
  line.onchange = () => { sliding = false; seek(+line.value); };
  function seek(t) {
    if (!ready) return;
    at = Math.min(Math.max(0, t), length ? Math.max(0, length - .5) : t); seen = -1; since = performance.now(); yt.seekTo(at, true); tell();
  }
  function tick() {
    if (!ready) return;
    const n = performance.now(), t = yt.getCurrentTime() || 0; length = yt.getDuration() || length;
    // YouTube reports the time only a few times a second, so it is carried on in between.
    if (t !== seen) { if (n - since > 400 || seen >= 0) { at = t; since = n; } seen = t; } else if (playing) { at += (n - since) / 1000 * speed; since = n; }
    if (loop && playing && at >= loop[1]) seek(loop[0]);
    tell();
  }
  function expect() { // phones may refuse to start a video until it has been tapped itself
    clearTimeout(hint); hint = setTimeout(() => { if (ready && !playing) say('Tap the video once to start it.'); }, 3500);
  }
  function changed(e) {
    playing = e.data === 1 || (e.data === 3 && playing);
    if (e.data === 1) { clearTimeout(hint); if (from === null) say(''); if (yt.getPlaybackRate() !== speed) yt.setPlaybackRate(speed); since = performance.now(); seen = -1; }
    if (e.data === 0 && loop) { seek(loop[0]); yt.playVideo(); }
    draw();
  }
  function failed(e) {
    clearTimeout(hint); playing = false; ready = false; draw();
    say(e.data === 100 ? 'This video is no longer on YouTube. ' : [101, 150, 153].includes(e.data) ? 'The owner of this video only lets it play in YouTube. ' : 'This video couldn’t play here. ', tunes[now].href); moved();
  }
  async function start(i) {
    const mine = ++turn; drop(); now = i;
    [...choose.children].forEach((x, n) => x.setAttribute('aria-pressed', n === i));
    say('Loading…'); draw();
    let YT; try { YT = await loadApi(); } catch { if (mine === turn) say('Couldn’t reach YouTube. Check your internet, then close this and try again.'); return; }
    if (mine !== turn) return;
    const spot = el('div'); screen.replaceChildren(spot);
    yt = new YT.Player(spot, { width: '100%', height: '100%', videoId: tunes[i].id,
      playerVars: { playsinline: 1, controls: 0, rel: 0, disablekb: 1, start: tunes[i].start, origin: location.origin },
      events: {
        onReady() { if (mine !== turn) return; ready = true; at = tunes[i].start; say(''); draw(); yt.playVideo(); expect(); timer = setInterval(tick, 100); },
        onStateChange(e) { if (mine === turn) changed(e); }, onError(e) { if (mine === turn) failed(e); } } });
  }
  function drop() {
    clearInterval(timer); clearTimeout(hint); try { yt?.destroy(); } catch {}
    yt = null; ready = playing = sliding = false; length = at = 0; seen = -1; from = loop = null; screen.replaceChildren();
  }
  function close() { turn++; drop(); song = null; box.hidden = true; }
  return {
    box, close,
    get song() { return song; },
    get busy() { return !!song; },
    open(s, i = 0) {
      tunes = tunesOf(s); if (!tunes[i]) return;
      song = s.id; box.hidden = false; choose.hidden = tunes.length < 2;
      choose.replaceChildren(...tunes.map((t, n) => button(`Tune ${n + 1}`, `Tune ${n + 1}`, () => { if (n !== now) start(n); })));
      start(i); moved();
    },
  };
}
