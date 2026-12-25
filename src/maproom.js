// The big map only (#/map): how its stones share the ground, and when landmarks stand on it. What every
// map uses is in src/mapmade.js.

// ---------------------------------------------------------------- Where pins touch
// In a dense centre every stone gets its own ground, best known first. With no room for its photo a
// pick becomes a small stone; with no room for that either, the small stone stands beside its spot on
// a stake. A pebble that others would cover, or a pick with no ground at all, waits until you zoom in.
const MM_BESIDE = [24, 36, 48].flatMap((d) =>
  [0, 180, -90, -45, -135, 45, 135, 90].map((a) => [
    Math.round(d * Math.cos((a * Math.PI) / 180)),
    Math.round(d * Math.sin((a * Math.PI) / 180)),
  ]),
);
function mmRoom() {
  if (!map || !mapMarkers) return;
  const taken = [],
    // Half its width, its height above the spot and below it.
    box = (at, [w, up, low]) => [at.x - w, at.y - up, at.x + w, at.y + low],
    // How much of box a is under box b, 0 to 1.
    under = (a, b) =>
      (Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
        Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))) /
      ((a[2] - a[0]) * (a[3] - a[1])),
    free = (a) => !taken.some((b) => under(a, b)),
    pins = Object.values(mapMarkers)
      .map((k) => [k, k.getElement?.()?.querySelector('.map-pin')])
      .filter(([, el]) => el)
      .map(([k, el]) => [k, el, el.matches('.mini'), el.matches('.selected')])
      .sort(
        (a, b) =>
          a[2] - b[2] ||
          (a[2] ? b[3] - a[3] : b[0].options.zIndexOffset - a[0].options.zIndexOffset),
      ),
    stay = mapCity && S.stays[mapCity];
  if (stay) taken.push(box(map.latLngToLayerPoint([stay.lat, stay.lon]), [17, 32, 2]));
  for (const [k, el, mini] of pins) {
    const at = map.latLngToLayerPoint(k.getLatLng());
    if (mini) {
      const own = box(at, [7, 7, 9]),
        lost = taken.some((b) => under(own, b) > 0.45);
      el.parentElement.classList.toggle('mm-under', lost);
      if (!lost) taken.push(own);
      continue;
    }
    let own = box(at, el.matches('.ph') ? [21, 43, 3] : [15, 31, 2]),
      by = null;
    const tight = !free(own),
      small = (p) => box(p, [12, 26, 1]);
    if (tight) {
      own = small(at);
      if (!free(own)) by = MM_BESIDE.find((d) => free(small(at.add(d))));
      if (by) own = small(at.add(by));
    }
    const lost = tight && !by && !free(own);
    el.parentElement.classList.toggle('mm-under', lost);
    el.classList.toggle('tight', tight);
    el.classList.toggle('staked', Boolean(by));
    const [x, y] = by || [0, 0];
    el.style.cssText = by
      ? `--x:${x}px;--y:${y}px;--far:${Math.round(Math.hypot(x, y))}px;--turn:${Math.round((Math.atan2(-y, -x) * 180) / Math.PI)}deg`
      : '';
    if (!lost) taken.push(own);
  }
}
// ---------------------------------------------------------------- Cities as their landmarks
// The drawing itself is in src/sights.js, which comes with the skylines the first time it is needed.
const MM_FROM = 4; // zoom from which landmarks stand on the world map
let mmLayer = null,
  mmWait = 0;
function mmSightsSoon() {
  clearTimeout(mmWait);
  mmWait = setTimeout(mmSights, 90);
}
function mmSights() {
  if (!map) return;
  if (!mmLayer || mmLayer._map !== map) mmLayer = L.layerGroup().addTo(map);
  if (mapUsesPlaces() || map.getZoom() < MM_FROM) return void mmLayer.clearLayers();
  if (typeof mmStand === 'function') return mmStand();
  // With no signal the stones stay, and the next move of the map tries again.
  if (!navigator.connection?.saveData)
    skylineLoad().then(() => typeof mmStand === 'function' && mmSights());
}
