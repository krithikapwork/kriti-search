// ▲ Verse 15 of 30 ▼ above the words of a long song, with an index of its verses. Also for the slokas of a chapter of the Srimad Bhagavatham.
import { indexed } from './verses.js';
// `bar` is the strip that stays in view while the words scroll, with the letters and A− A+. The arrows go in it too.
export function makeSteps(el, read, rolling, bar, { one = 'verse', many = 'verses', whole = 'song' } = {}) {
  const One = one[0].toUpperCase() + one.slice(1);
  let all = [], now = 0, still = 0, lines = [];
  const arrow = (text, name, d) => el('button', { type: 'button', textContent: text, ariaLabel: `${name} ${one}`, title: `${name} ${one}`, onclick: () => jump(now + d) });
  const up = arrow('▲', 'Previous', -1), down = arrow('▼', 'Next', 1), middle = el('button', { type: 'button', className: 'which', onclick: index });
  middle.setAttribute('aria-haspopup', 'dialog');
  const box = el('div', { id: 'steps', role: 'group', ariaLabel: many[0].toUpperCase() + many.slice(1) }, up, middle, down);
  const list = el('dialog', { id: 'verses' }); list.setAttribute('aria-labelledby', 'verses-title'); document.body.append(list);
  list.onclick = e => { if (e.target === list) list.close(); };
  // What already stays at the top of the page, such as the recording on a phone or the title on a laptop. The strip sits under it.
  const above = () => Math.max(0, ...[...read.querySelectorAll('#dock,#dock .bar')].filter(x => getComputedStyle(x).position === 'sticky').map(x => x.offsetHeight));
  const place = () => { bar.style.top = above() + 'px'; };
  const cover = () => above() + bar.offsetHeight + 10;
  new ResizeObserver(place).observe(read);
  const watch = new ResizeObserver(place);
  function draw() {
    const gone = [up, down].includes(document.activeElement) && document.activeElement;
    up.disabled = now < 1; down.disabled = now >= all.length;
    if (gone?.disabled) middle.focus({ preventScroll: true });
    middle.textContent = (now ? `${One} ${all[now - 1].n} of ${all.at(-1).n}` : `${all.at(-1).n} ${many}`) + ' ▾';
    lines.forEach((ps, i) => ps.forEach(p => p.classList.toggle('here', i === now - 1)));
  }
  function jump(n) {
    place(); const far = Math.abs(n - now) > 1 || rolling() || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = n ? lines[n - 1][0].getBoundingClientRect().top - read.getBoundingClientRect().top + read.scrollTop - cover() : 0;
    still = Date.now() + (far ? 150 : 800); now = n; draw(); read.scrollTo({ top, behavior: far ? 'instant' : 'smooth' });
  }
  function index() {
    const to = (n, ...kids) => { const b = el('button', { type: 'button', onclick() { list.close(); jump(n); } }, ...kids); if (n === now) b.setAttribute('aria-current', 'true'); return b; };
    list.replaceChildren(el('div', { className: 'head' }, el('h2', { id: 'verses-title', textContent: `Go to a ${one}` }), el('button', { type: 'button', textContent: 'Close', onclick: () => list.close() })),
      el('div', { className: 'numbers' }, ...all.map((v, i) => { const b = to(i + 1, String(v.n)); b.ariaLabel = `${One} ${v.n}`; return b; })),
      el('div', { className: 'firsts' }, to(0, el('b', { textContent: '↑' }), el('span', { textContent: `Top of the ${whole}` })), ...all.map((v, i) => to(i + 1, el('b', { textContent: v.n }), el('span', { textContent: v.line })))));
    list.showModal(); list.scrollTop = 0;
  }
  // The verse being read is the last one to have come up under the arrows.
  read.addEventListener('scroll', () => {
    if (!all.length || Date.now() < still) return;
    const y = read.getBoundingClientRect().top + cover() + 30; let n = 0;
    if (read.scrollTop > 0) lines.forEach((ps, i) => { if (ps[0].getBoundingClientRect().top <= y) n = i + 1; });
    if (n !== now) { now = n; draw(); }
  }, { passive: true });
  addEventListener('hashchange', () => list.close());
  return {
    box, jump,
    get now() { return now; },
    get on() { return all.length > 0; },
    // For the song on the page. `ps` has the paragraph of each line of its text. Returns whether it has enough verses for this.
    open(text, ps) {
      box.remove(); watch.disconnect(); all = indexed(text || ''); now = 0; lines = all.map(v => ps.slice(v.from, v.to + 1).filter(Boolean)); if (!all.length) return false;
      draw(); return true;
    },
    // For a chapter: `list` has the number and first words of each sloka, and `ps` what shows it on the page.
    set(list, ps) { box.remove(); watch.disconnect(); all = list; now = 0; lines = ps; draw(); },
    // Once the page is laid out.
    put() { if (all.length) bar.append(box); watch.disconnect(); for (const x of read.querySelectorAll('#dock,#dock .bar')) watch.observe(x); place(); },
  };
}
