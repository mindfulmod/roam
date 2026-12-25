// Turning a tablet or phone keeps your place. The page is laid out anew at its new width, and what
// you were reading ends up screens away. So while the page rests, the thing near the top of the
// screen is noted, and after a turn the page (or the open sheet) is scrolled back to it.
let tnSpot = null, // { box, el, at: how far down `el` the line is (0 to 1), y: where on screen }
  tnWide = innerWidth,
  tnWait = 0;
const tnBox = () => $('.modal-backdrop:last-of-type .modal') || document.scrollingElement;
function tnMark() {
  // Mid-turn the page has already moved: what is noted stands.
  if (innerWidth !== tnWide) return;
  const box = tnBox();
  tnSpot = null;
  if (box.scrollTop < 40) return;
  const inside = box === document.scrollingElement ? $('#app') : box;
  for (let y = innerHeight * 0.2; y < innerHeight * 0.7; y += 36)
    for (const el of document.elementsFromPoint(innerWidth * 0.3, y)) {
      if (el === inside || !inside.contains(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.height > innerHeight * 0.6 || r.height < 12) continue;
      // Bars that ride along with the page say nothing about where you are in it.
      let p = el;
      while (p !== inside && !/fixed|sticky/.test(getComputedStyle(p).position))
        p = p.parentElement;
      if (p !== inside) continue;
      tnSpot = { box, el, at: (y - r.top) / r.height, y: y / innerHeight };
      return;
    }
}
function tnBack() {
  const s = tnSpot;
  if (!s?.el.isConnected || s.box !== tnBox()) return;
  const r = s.el.getBoundingClientRect();
  if (!r.height) return;
  const by = r.top + r.height * s.at - s.y * innerHeight;
  if (Math.abs(by) > 2) s.box.scrollBy({ top: by, behavior: 'instant' });
}
const tnSoon = () => {
  clearTimeout(tnWait);
  tnWait = setTimeout(tnMark, 160);
};
if (matchMedia('(any-pointer: coarse)').matches) {
  addEventListener('scroll', tnSoon, { capture: true, passive: true });
  // A fold opened or a sheet closed moves things without a scroll.
  addEventListener('click', tnSoon, { capture: true, passive: true });
  addEventListener('resize', () => {
    if (innerWidth === tnWide) return;
    clearTimeout(tnWait);
    const spot = tnSpot;
    tnBack();
    // Once more when photos and maps have taken their new sizes, unless a finger moved on.
    let moved = false;
    const hand = () => (moved = true);
    addEventListener('touchstart', hand, { once: true, passive: true });
    requestAnimationFrame(() => requestAnimationFrame(() => !moved && tnBack()));
    setTimeout(() => {
      removeEventListener('touchstart', hand);
      if (!moved && tnSpot === spot) tnBack();
      tnWide = innerWidth;
      tnSoon();
    }, 350);
  });
}
// A map across the whole page would catch the finger that scrolls past it: there, as on a phone,
// one finger moves the page and two move the map. Beside other things it moves with one.
const mapLetsBy = (el) =>
  isMobile() || (matchMedia('(pointer: coarse)').matches && el.offsetWidth > innerWidth * 0.7);
addEventListener('resize', () => {
  if (tripMap) tripMap.dragging[mapLetsBy(tripMap.getContainer()) ? 'disable' : 'enable']();
});
// An iPad mini is as wide as a phone upright and wider than one sideways, and the map works
// differently on each (a card at the foot, or a pop-up on the pin): it changes over as you turn,
// with the same place open.
matchMedia('(max-width: 760px)').addEventListener('change', () => {
  if (!map || !$('#atlasmap')) return;
  const open =
    $('#map-card')?.hidden === false
      ? focusedPin
      : Object.keys(mapMarkers).find((id) => mapMarkers[id].isPopupOpen?.());
  map.closePopup();
  hideMapCard();
  if (isMobile()) map.zoomControl?.remove();
  else (map.zoomControl ||= L.control.zoom()).addTo(map);
  renderMapPins();
  if (!open) return;
  if (isMobile()) showMapCard(open);
  else mapMarkers[open]?.openPopup();
});
