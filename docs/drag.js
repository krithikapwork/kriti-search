// Dragging a row of a list to another place by its handle, with a finger or the mouse. Near the top or bottom edge the list scrolls along.
// Where row `from` lands when its middle has been moved by `dy`. `tops` and `heights` are the rows as they were.
export function landing(tops, heights, from, dy) {
  const mid = tops[from] + heights[from] / 2 + dy; let to = from;
  while (to < tops.length - 1 && mid > tops[to + 1] + heights[to + 1] / 2) to++;
  while (to > 0 && mid < tops[to - 1] + heights[to - 1] / 2) to--;
  return to;
}
// `row` is moved within `rows()`, all inside the scrolling box `pane`. `drop(to)` is told its new place, and `tap` that it was only tapped.
export function draggable(grip, { row, rows, pane, drop, tap }) {
  grip.onpointerdown = e => {
    if (e.button) return;
    const all = rows(), from = all.indexOf(row), heights = all.map(r => r.offsetHeight), tops = all.map(r => r.offsetTop);
    const y0 = e.clientY, scroll0 = pane.scrollTop; let y = y0, to = from, moving = false, frame = 0;
    try { grip.setPointerCapture(e.pointerId); } catch {}
    const place = () => {
      const dy = Math.min(tops.at(-1) + heights.at(-1) - tops[from] - heights[from], Math.max(tops[0] - tops[from], y - y0 + pane.scrollTop - scroll0));
      to = landing(tops, heights, from, dy); row.style.transform = `translateY(${dy}px)`;
      all.forEach((r, i) => { if (i !== from) r.style.transform = i > from && i <= to ? `translateY(${-heights[from]}px)` : i < from && i >= to ? `translateY(${heights[from]}px)` : ''; });
    };
    const roll = () => {
      if (!row.isConnected) return end(false); // the list was drawn again meanwhile
      const { top, bottom } = pane.getBoundingClientRect(), EDGE = 70, v = y < top + EDGE ? y - top - EDGE : y > bottom - EDGE ? y - bottom + EDGE : 0;
      if (v) { pane.scrollTop += Math.max(-18, Math.min(18, v / 4)); place(); }
      frame = requestAnimationFrame(roll);
    };
    const end = ok => {
      cancelAnimationFrame(frame); grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; removeEventListener('keydown', stop, true);
      document.body.classList.remove('dragging'); row.classList.remove('lifted');
      for (const r of all) { r.style.transform = ''; r.classList.remove('sliding'); }
      if (ok && moving && to !== from) drop(to); else if (ok && !moving) tap?.();
    };
    const stop = k => { if (k.key === 'Escape') { k.stopPropagation(); k.preventDefault(); end(false); } };
    grip.onpointermove = m => {
      y = m.clientY; if (!moving && Math.abs(y - y0) < 5) return;
      if (!moving) { moving = true; document.body.classList.add('dragging'); row.classList.add('lifted'); for (const r of all) if (r !== row) r.classList.add('sliding'); roll(); }
      place();
    };
    grip.onpointerup = () => end(true); grip.onpointercancel = () => end(false); addEventListener('keydown', stop, true);
  };
}
