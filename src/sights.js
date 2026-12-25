// Zoomed in on part of the world, each city stands on the map as the landmark it is known by, in the
// window of its own stone (mmSights in src/maproom.js asks for it). Part of the sky file, with the
// code that draws the landmarks (skDraw in src/skyline.js); their recipes are one file more.
const MM_MOST = 28; // enough for a laptop's map, and still quick on a phone
let mmMarks = null, // city id -> its landmark's recipe
  mmJob = null;
const mmLoad = () =>
  (mmJob ??= (
    typeof MARKS_FILE === 'string'
      ? fetch(MARKS_FILE).then((r) =>
          r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)),
        )
      : Promise.resolve(MARKS_FILE)
  )
    .then((marks) => (mmMarks = marks))
    .catch(() => (mmJob = null)));
function mmLandmark(id) {
  const recipe = mmMarks?.[id];
  if (!recipe) return '';
  const { svg, top, half } = skDraw(recipe),
    // Tall or wide, it fills the same window.
    w = Math.max(half * 2, (top * 34) / 32, 40) * 1.02,
    h = (w * 32) / 34;
  return `<svg class="sk-own" viewBox="${skN(-w / 2)} ${skN(-h)} ${skN(w)} ${skN(h)}" preserveAspectRatio="xMidYMax" aria-hidden="true">${svg}</svg>`;
}
function mmStand() {
  if (!mmMarks) return void mmLoad().then(() => mmMarks && mmSights());
  // Your trip's own stones and names come first when it is drawn here, and nothing stands half under
  // a button.
  const view = map.getBounds(),
    box = map.getContainer().getBoundingClientRect(),
    full = [
      ...$$('#atlasmap :is(.trip-pin > b, .trip-pin:not(.mute) > span)').map((el) =>
        el.getBoundingClientRect(),
      ),
      ...mmBars(map),
    ],
    taken = [],
    keep = new Map();
  // Best known first; one that would cover another stays a dot.
  const list = mapShown.filter((c) => view.contains([c.lat, c.lon]) && mmMarks[c.id]);
  list.sort((a, b) => (b.id === focusedPin) - (a.id === focusedPin) || mmFame(a) - mmFame(b));
  for (const c of list) {
    if (keep.size >= MM_MOST) break;
    const at = map.latLngToLayerPoint([c.lat, c.lon]),
      { x, y } = map.latLngToContainerPoint([c.lat, c.lon]),
      l = box.left + x,
      t = box.top + y;
    if (
      c.id !== focusedPin &&
      full.some((r) => l + 27 > r.left && l - 27 < r.right && t + 16 > r.top && t - 35 < r.bottom)
    )
      continue;
    if (taken.some((t) => Math.abs(t.x - at.x) < 48 && Math.abs(t.y - at.y) < 52)) continue;
    taken.push(at);
    keep.set(c.id, c);
  }
  // Those already standing stay as they are, so nothing blinks when the map moves.
  mmLayer.eachLayer((k) => {
    const { city } = k.options;
    if (!keep.delete(city)) return mmLayer.removeLayer(k);
    k.getElement()?.firstElementChild.classList.toggle('selected', S.trip.includes(city));
  });
  for (const [id, c] of keep)
    L.marker([c.lat, c.lon], {
      city: id,
      title: c.name,
      alt: c.name,
      // The list beside the map is the way in without a pointer.
      keyboard: false,
      zIndexOffset: 1000 - Math.round(mmFame(c)),
      icon: L.divIcon({
        className: '',
        html: `<div class="map-pin sight${S.trip.includes(id) ? ' selected' : ''}${id === focusedPin ? ' focused' : ''}" data-city="${id}">${mmLandmark(id)}</div>`,
        iconSize: [44, 46],
        // Low enough to cover the small stone it stands in for.
        iconAnchor: [22, 31],
      }),
    })
      .on('click', () => {
        // The pop-up hangs above the landmark, not across it.
        const pop = mapMarkers[id]?.getPopup?.();
        if (pop) pop.options.offset = L.point(0, -26);
        mapOpenCity(id);
      })
      .addTo(mmLayer);
}
const mmFame = (c) => c.popularity?.tourism?.rank ?? 900;
