// Big screens with a mouse or trackpad. Sideways rows (.hrow) hide their scrollbar and show
// whole cards, so on a laptop nothing said there was more, and a mouse wheel can't move them.
// Each row gets round back / next buttons at its sides, shown only when there is more that way.
// Phones and tablets keep swiping (the row peeks the next card there). Keyboard users tab
// through the cards, and the row follows focus, so the buttons stay out of the tab order.
const deskFine = matchMedia('(hover: hover) and (pointer: fine)');
function deskRowEnds(w) {
  const r = w.firstElementChild;
  const more = r.scrollWidth - r.clientWidth;
  w.classList.toggle('at-start', r.scrollLeft < 4);
  w.classList.toggle('at-end', r.scrollLeft > more - 4);
}
function deskRows() {
  if (!deskFine.matches) return;
  for (const r of document.querySelectorAll('#app .hrow:not([data-desk])')) {
    r.dataset.desk = '';
    // Moving a row into its holder resets how far it was scrolled (a page put back as you left it).
    const left = r.scrollLeft;
    const w = document.createElement('div');
    w.className = 'hrow-desk at-start';
    r.before(w);
    w.append(r);
    if (left) r.scrollLeft = left;
    w.insertAdjacentHTML(
      'beforeend',
      `<button type="button" class="hrow-go back" tabindex="-1" aria-label="Back">${icon('left')}</button><button type="button" class="hrow-go next" tabindex="-1" aria-label="More">${icon('arrow')}</button>`,
    );
    r.addEventListener('scroll', () => deskRowEnds(w), { passive: true });
    requestAnimationFrame(() => deskRowEnds(w));
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.hrow-go');
  if (!b) return;
  const r = b.parentElement.firstElementChild;
  // Most of a screen's worth, so the card cut at the edge comes in whole (the row snaps to cards).
  const step = Math.max(200, r.clientWidth * 0.85) * (b.classList.contains('back') ? -1 : 1);
  r.scrollBy({ left: step, behavior: smoothly() });
});
// Rows are drawn by many pages and redrawn in place (home's region chips, the Saved filters...).
let deskQueued = false;
new MutationObserver(() => {
  if (deskQueued || !deskFine.matches) return;
  deskQueued = true;
  queueMicrotask(() => {
    deskQueued = false;
    deskRows();
  });
}).observe(document.getElementById('app'), { childList: true, subtree: true });
addEventListener('resize', () => $$('#app .hrow-desk').forEach(deskRowEnds), { passive: true });
