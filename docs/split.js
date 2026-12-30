// A bar between two parts of the screen that can be dragged to share out the room. Laptops only: the style sheet hides it on phones.
export function makeSplit(el, store, { key, name, now, limits, set }) {
  let from = null;
  const bar = el('div', { className: 'split', role: 'separator', tabIndex: 0, title: 'Drag to resize. Double-click to reset.', ariaLabel: name, ariaOrientation: 'vertical' });
  const put = v => { const [a, b] = limits(); v = Math.round(Math.min(Math.max(a, b), Math.max(a, v))); set(v); store.set(key, v); };
  bar.onpointerdown = e => { if (e.button) return; e.preventDefault(); bar.focus({ preventScroll: true }); from = [e.clientX, now()]; try { bar.setPointerCapture(e.pointerId); } catch {} document.body.classList.add('dragging'); };
  bar.onpointermove = e => { if (from) put(from[1] + e.clientX - from[0]); };
  bar.onpointerup = bar.onpointercancel = () => { from = null; document.body.classList.remove('dragging'); };
  bar.ondblclick = () => { store.set(key, ''); set(null); };
  bar.onkeydown = e => { const d = { ArrowLeft: -20, ArrowRight: 20 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); put(now() + d); } };
  const saved = +store.get(key); if (saved) set(saved);
  return bar;
}
