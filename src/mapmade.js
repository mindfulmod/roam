// What stands on every map in the app, drawn by us (styles in src/mapmade.css):
//   - a place is a stone: a milestone for a sight, a plate for somewhere to eat, a luggage tag for a
//     shop. The See, Eat and Shop filters wear the same shapes, so they double as the key
//   - a trip is a road with two lanes: paper with a dashed centre while it is only planned, solid
//     once it is travelled. It bends a little, as a road does
//   - trip stops too close to tell apart share one stone ("2-4"), and open out as you zoom in
//   - zoomed in on part of the world, a city stands on the map as the landmark it is known by

// ---------------------------------------------------------------- Stones
const MM_SHAPES = {
  see: 'M3 23V12a9 9 0 0 1 18 0v11q0 1-1 1H4q-1 0-1-1Z',
  eat: 'M12 4a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Z',
  shop: 'M8.5 3h7L21 9v14q0 1-1 1H4q-1 0-1-1V9Z',
};
function mmShape(kind) {
  return `<svg class="mm-shape" viewBox="2 2 20 23" aria-hidden="true"><path d="${MM_SHAPES[kind] || MM_SHAPES.see}"/></svg>`;
}
// One place: `n` its number, `pic` its photo, `size` big or mini.
function mmPin(kind, { n = '', pic = '', on = false, mini = false } = {}) {
  return `<div class="map-pin ${kind}${mini ? ' mini' : ''}${pic ? ' ph' : ''}${on ? ' selected' : ''}">${mmShape(kind)}${pic}${n ? `<b>${n}</b>` : ''}</div>`;
}
// Your hotel: a lit house.
function mmStay() {
  return '<div class="stay-pin"><svg viewBox="0 0 34 34" aria-hidden="true"><path class="mm-wall" d="M17 4 31 15.5h-3V30H6V15.5H3Z"/><path class="mm-lamp" d="M10 18h5v5h-5Z"/><path class="mm-door" d="M19 30v-9a3 3 0 0 1 6 0v9Z"/></svg></div>';
}

// ---------------------------------------------------------------- Roads
// The points of a trip, each at most half the world from the one before, so a flight over the
// Pacific does not run back across the whole map.
function mmNear(pts) {
  let was = null;
  return pts.map(([lat, lon]) => {
    if (was !== null) lon += 360 * Math.round((was - lon) / 360);
    was = lon;
    return [lat, lon];
  });
}
// Each leg swings gently to its left, so there and back again are two roads.
function mmBend(pts, by = 0.1) {
  const out = pts.slice(0, 1);
  for (let i = 1; i < pts.length; i++) {
    const a = L.CRS.EPSG3857.latLngToPoint(L.latLng(pts[i - 1]), 10),
      b = L.CRS.EPSG3857.latLngToPoint(L.latLng(pts[i]), 10),
      mid = L.point((a.x + b.x) / 2 + (b.y - a.y) * by, (a.y + b.y) / 2 - (b.x - a.x) * by);
    for (let k = 1; k < 12; k++) {
      const t = k / 12,
        u = 1 - t,
        p = L.point(
          u * u * a.x + 2 * u * t * mid.x + t * t * b.x,
          u * u * a.y + 2 * u * t * mid.y + t * t * b.y,
        ),
        at = L.CRS.EPSG3857.pointToLatLng(p, 10);
      out.push([at.lat, at.lng]);
    }
    out.push(pts[i]);
  }
  return out;
}
// Colours are in the styles, so a road turns with the theme. `color`: a day's own.
function mmRoad(pts, { planned = false, color = '', bend = 0.1 } = {}) {
  const road = L.layerGroup();
  if (pts.length < 2) return road;
  const way = mmBend(pts, bend),
    lay = (name, weight, more) =>
      L.polyline(way, {
        weight,
        interactive: false,
        className: `mm-road ${name}${planned ? ' planned' : ''}`,
        ...more,
      }).addTo(road);
  lay('edge', planned ? 7.5 : 8);
  lay(
    'bed',
    planned ? 5 : 5.5,
    color ? { color } : { className: `mm-road bed own${planned ? ' planned' : ''}` },
  );
  lay('lane', 1.5, { dashArray: '6 6', lineCap: 'butt' });
  return road;
}

// ---------------------------------------------------------------- A trip's stops
// "1-3", or "1, 4" when you come back to the same place.
function mmRuns(ns) {
  const runs = [];
  for (const n of ns) {
    const r = runs.at(-1);
    if (r && r[1] === n - 1) r[1] = n;
    else runs.push([n, n]);
  }
  return runs.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ');
}
// Numbered stones for `stops` ({lat, lon, name, tap}), kept in `layer` and laid out again on every zoom.
function mmStops(m, layer, stops, { color = '' } = {}) {
  const own = L.layerGroup().addTo(layer);
  const draw = () => {
    // Its layer was emptied, or the map has gone.
    if (!m._loaded || !layer.hasLayer(own)) return m.off('zoomend resize', draw);
    own.clearLayers();
    const groups = [];
    stops.forEach((s, i) => {
      const at = m.latLngToLayerPoint([s.lat, s.lon]),
        g = groups.find((o) => at.distanceTo(o.at) < 30);
      if (g) g.list.push([i + 1, s]);
      else groups.push({ at, list: [[i + 1, s]] });
    });
    for (const g of groups) {
      const [, first] = g.list[0],
        names = [...new Set(g.list.map(([, s]) => s.name))],
        num = mmRuns(g.list.map(([n]) => n));
      L.marker([first.lat, first.lon], {
        title: names.join(', '),
        alt: `${num}: ${names.join(', ')}`,
        keyboard: false,
        icon: L.divIcon({
          className: 'trip-pin',
          html: `<b${color ? ` style="--day:${color}"` : ''}>${num}</b><span>${esc(names[0])}${names.length > 1 ? ` <i>+${names.length - 1}</i>` : ''}</span>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
      })
        .on('click', () => {
          const box = L.latLngBounds(g.list.map(([, s]) => [s.lat, s.lon]));
          if (names.length > 1 && m.getZoom() < m.getMaxZoom())
            m.fitBounds(box, { padding: [60, 60], maxZoom: 12, animate: !mmCalm() });
          else first.tap?.();
        })
        .addTo(own);
    }
    mmNames(m);
  };
  const names = () => (layer.hasLayer(own) ? mmNames(m) : m.off('moveend', names));
  m.on('zoomend resize', draw);
  m.on('moveend', names);
  if (m._loaded) draw();
  else m.whenReady(draw);
  return own;
}
const mmCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Each name goes where it is whole and covers nothing: right of its stone, above, below or left.
// With no room at all it waits for a closer look.
function mmNames(m) {
  const box = m.getContainer().getBoundingClientRect(),
    pins = [...m.getContainer().querySelectorAll('.trip-pin')],
    stones = pins.map((p) => p.firstElementChild.getBoundingClientRect()),
    taken = [],
    clash = (a, b) =>
      a.left < b.right + 2 && a.right > b.left - 2 && a.top < b.bottom + 2 && a.bottom > b.top - 2;
  pins.forEach((pin, i) => {
    const name = pin.children[1];
    if (!name) return;
    for (const side of ['', 'above', 'below', 'flip', 'mute']) {
      pin.classList.remove('flip', 'above', 'below', 'mute');
      if (side) pin.classList.add(side);
      if (side === 'mute') return;
      const r = name.getBoundingClientRect();
      if (
        r.left >= box.left + 2 &&
        r.right <= box.right - 2 &&
        r.top >= box.top + 2 &&
        r.bottom <= box.bottom - 2 &&
        !taken.some((t) => clash(r, t)) &&
        !stones.some((t, k) => k !== i && clash(r, t))
      )
        return void taken.push(r);
    }
  });
}
// A whole trip of cities on a map: the road and its stones.
function mmTrip(m, layer, ids, tap) {
  const pts = mmNear(ids.map((id) => [C[id].lat, C[id].lon]));
  mmRoad(pts, { planned: true }).addTo(layer);
  mmStops(
    m,
    layer,
    ids.map((id, i) => ({
      lat: pts[i][0],
      lon: pts[i][1],
      name: C[id].name,
      tap: tap && (() => tap(id)),
    })),
  );
  return pts;
}

// ---------------------------------------------------------------- Where pins touch
// In a dense centre a lower pick steps down to a small stone beside a better one, and grows back as
// you zoom in and there is room.
function mmRoom() {
  if (!map || !mapMarkers) return;
  const taken = [];
  const pins = Object.values(mapMarkers)
    .map((k) => [k, k.getElement?.()?.querySelector('.map-pin:not(.mini)')])
    .filter(([, el]) => el)
    .sort(([a], [b]) => b.options.zIndexOffset - a.options.zIndexOffset);
  for (const [k, el] of pins) {
    const at = map.latLngToLayerPoint(k.getLatLng()),
      tight = taken.some((t) => Math.abs(t.x - at.x) < 38 && Math.abs(t.y - at.y) < 42);
    el.classList.toggle('tight', tight);
    if (!tight) taken.push(at);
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
