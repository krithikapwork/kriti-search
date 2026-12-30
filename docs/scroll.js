// Scrolls a long song by itself. The speed is in lines a minute, so it keeps time at any text size.
export const LEVELS = 20, USUAL = 6;
export const linesAMinute = level => 4 * 1.22 ** (level - 1); // 4 to about 175
export const clock = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// `turned(on)` is called when scrolling starts or stops: its own buttons only show while it runs.
export function makeScroller(read, store, el, turned) {
  let id = null, level = USUAL, playing = false, begun = false, held = false, awake = null;
  let pos = 0, last = 0, glide = 0, quiet = 0, then = 0, frame = 0, end = 0, line = 32, said = '';
  const speeds = () => { try { return JSON.parse(store.get('kirtan-speeds')) || {}; } catch { return {}; } };
  const button = (text, name, onclick) => el('button', { type: 'button', textContent: text, ariaLabel: name, onclick });
  // Words, not play and pause signs: nothing here plays any sound.
  const start = button('Auto scroll', 'Auto scroll', () => set(true)), play = button('Stop scroll', 'Stop scroll', () => set(false)), time = el('small'), num = el('b');
  const slow = button('−', 'Slower', null), fast = button('+', 'Faster', null);
  start.className = play.className = 'go';
  // Holding − or + down keeps changing the speed. The tap that ends a hold isn't counted again.
  for (const [b, d] of [[slow, -1], [fast, 1]]) {
    let timer = 0, long = false;
    const stop = () => { clearTimeout(timer); timer = 0; };
    const again = () => { long = true; speed(d); timer = b.disabled ? 0 : setTimeout(again, 160); };
    b.addEventListener('pointerdown', () => { stop(); long = false; timer = setTimeout(again, 450); });
    for (const e of ['pointerup', 'pointerleave', 'pointercancel', 'contextmenu']) b.addEventListener(e, stop);
    b.onclick = () => { if (long) long = false; else speed(d); };
  }
  const bar = el('div', { id: 'roll', role: 'group', ariaLabel: 'Auto scroll' },
    button('↑', 'Back a few lines', () => jump(-1)), play, button('↓', 'Forward a few lines', () => jump(1)),
    el('i'), slow, el('span', {}, num, time), fast);

  function measure() {
    const words = read.querySelector('#lyrics'); if (!words) return;
    const tail = [...read.querySelectorAll('.photo')].at(-1) || words;
    // Finish when the last line is in view, not at the very bottom of the page.
    const bottom = tail.getBoundingClientRect().bottom - read.getBoundingClientRect().top + read.scrollTop;
    end = Math.min(bottom + 24, read.scrollHeight) - read.clientHeight;
    line = parseFloat(getComputedStyle(words).lineHeight) || 32;
    start.hidden = end < 20;
    draw();
  }
  const rate = () => linesAMinute(level) / 60 * line; // pixels a second
  function draw() {
    const left = clock((end - read.scrollTop) / rate()) + ' left';
    if (left !== said) time.textContent = said = left;
    num.textContent = 'Speed ' + level; slow.disabled = level <= 1; fast.disabled = level >= LEVELS;
  }
  function speed(d) {
    level = Math.min(LEVELS, Math.max(1, level + d));
    store.set('kirtan-speeds', JSON.stringify({ ...speeds(), [id]: level })); // remembered for this song
    draw();
  }
  function jump(d) {
    glide += d * Math.max(line * 3, read.clientHeight * .35);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { read.scrollTop += glide; glide = 0; }
    pos = last = read.scrollTop; run();
  }
  function set(on) {
    if (on && read.scrollTop >= end - 2) { read.scrollTop = 0; glide = 0; }
    playing = on; if (on) { begun = true; stayAwake(); }
    const had = document.activeElement === (on ? start : play); turned(on); if (had) (on ? play : start).focus({ preventScroll: true });
    pos = last = read.scrollTop; quiet = 0; run();
  }
  function run() { if (!frame && (playing || glide)) { then = performance.now(); frame = requestAnimationFrame(tick); } }
  function tick(now) {
    frame = 0;
    const dt = Math.min(100, Math.max(0, now - then)) / 1000, at = read.scrollTop; then = now;
    // A finger or wheel moved the page: follow it, and carry on once it settles.
    if (Math.abs(at - last) > 1.5) { pos = last = at; glide = 0; quiet = now + 350; }
    if (!held && now >= quiet && !document.querySelector('dialog[open]')) {
      const hop = Math.abs(glide) < 1 ? glide : glide * Math.min(1, dt * 9);
      glide -= hop; pos += hop + (playing ? rate() * dt : 0);
      const most = playing && hop <= 0 ? end : read.scrollHeight - read.clientHeight;
      if (pos <= 0 || pos >= most) { glide = 0; pos = Math.min(Math.max(pos, 0), most); }
      read.scrollTop = pos; last = read.scrollTop;
      if (playing && pos >= end) { set(false); letSleep(); }
    }
    draw(); if (playing || glide) frame ||= requestAnimationFrame(tick); // keeps `then` from this frame, so no time is lost
  }
  // The screen stays on from the first start until the song ends or is closed, also through stops.
  async function stayAwake() {
    if (awake || !navigator.wakeLock) return;
    try { const lock = await navigator.wakeLock.request('screen'); if (!begun) return lock.release(); awake = lock; lock.onrelease = () => { if (awake === lock) awake = null; }; } catch {}
  }
  function letSleep() { begun = false; awake?.release().catch(() => {}); awake = null; }

  read.addEventListener('touchstart', () => { held = true; }, { passive: true });
  for (const e of ['touchend', 'touchcancel']) read.addEventListener(e, ev => { held = ev.touches.length > 0; }, { passive: true });
  // Once it has started, tapping the words stops it and carries on.
  read.addEventListener('click', e => { if (begun && e.target.closest('#lyrics') && !String(getSelection())) set(!playing); });
  read.addEventListener('scroll', () => { if (!frame) draw(); }, { passive: true });
  document.addEventListener('keydown', e => { if (e.key === ' ' && id && !start.hidden && !e.target.closest('button,a,input,textarea,select,dialog')) { e.preventDefault(); set(!playing); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && begun) stayAwake(); });
  const watch = new ResizeObserver(measure);

  return {
    bar, start,
    get busy() { return begun; },
    get playing() { return playing; },
    measure,
    // Called each time the song page is drawn.
    open(song) {
      watch.disconnect(); if (playing) set(false); letSleep(); glide = 0; held = false; start.hidden = true;
      id = song; if (!id) return;
      level = Math.min(LEVELS, Math.max(1, speeds()[id] | 0 || USUAL));
      read.append(el('div', { className: 'end' })); pos = last = read.scrollTop;
      watch.observe(read); watch.observe(read.querySelector('#lyrics')); for (const p of read.querySelectorAll('.photo')) watch.observe(p);
      measure();
    },
  };
}
