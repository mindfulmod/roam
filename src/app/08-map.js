// Leaving the map keeps it, drawn, out of the page; coming back to the same view puts it straight
// back instead of drawing hundreds of dots again, which took about a second on a mid-range phone.
// Your filters, zoom and open card stay as you left them, like the other tabs keep your place.
let parkedMap = null;
// Leaflet finishes a zoom on a timer it does not cancel when a map is removed, so leaving a map
// mid-zoom (a filter tap, then straight to another page) threw an error a moment later. Every
// map in the app ends its zoom before it goes.
// Leaflet itself arrives with the rest of the app after the home page (loadMore in 01-core.js),
// so these changes to it run once it is here.
let LaneDots = null;
function leafletSetup() {
  if (LaneDots) return;
  const leafletRemove = L.Map.prototype.remove;
  L.Map.prototype.remove = function () {
    if (this._animatingZoom) this._onZoomTransitionEnd();
    return leafletRemove.call(this);
  };
  LaneDots = L.Canvas.extend(laneDotsLook);
  StreetTiles = L.TileLayer.extend(streetTilesLook);
  // Plus and minus are the app's own icons on every map, and the credits name the map's makers.
  Object.assign(L.Control.Zoom.prototype.options, {
    zoomInText: icon('plus'),
    zoomOutText: icon('minus'),
  });
  L.Control.Attribution.prototype.options.prefix = false;
}
// ---------- Street tiles, shared by every map in the app ----------
// OpenStreetMap has no dark style. In the dark theme each tile is recoloured once, as it arrives,
// and kept as a picture. (A CSS filter over the whole map did the same job, but the browser had to
// redo it on every frame of a drag, and it left the land almost black.) A tile that fails to load
// is asked for again a few times, so one bad moment never leaves a hole in the map for good.
let StreetTiles = null;
const streetLive = new Set(),
  TILE_AGAIN = [1500, 5000, 15000];
const streetTiles = (opts = {}) =>
  new StreetTiles('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    maxZoom: 19,
    ...opts,
  });
const streetTilesLook = {
  onAdd(m) {
    streetLive.add(this);
    return L.TileLayer.prototype.onAdd.call(this, m);
  },
  onRemove(m) {
    streetLive.delete(this);
    return L.TileLayer.prototype.onRemove.call(this, m);
  },
  createTile(coords, done) {
    const dark = isDark(),
      img = document.createElement('img'),
      tile = dark ? document.createElement('canvas') : img,
      url = this.getTileUrl(coords);
    let tries = 0;
    img.alt = '';
    if (dark) {
      tile.width = tile.height = 256;
      tile.setAttribute('role', 'presentation');
      // Lets the page read the tile's colours; OpenStreetMap allows it for any site.
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (dark) {
        nightTile(tile, img);
        // Leaflet asks this of a tile to tell a finished one from one still on its way.
        tile.complete = true;
      }
      if (tries) this.fire('tileback');
      else done(null, tile);
    };
    img.onerror = (e) => {
      if (!tries) done(e, tile);
      const wait = TILE_AGAIN[tries++];
      if (wait)
        setTimeout(() => {
          if (!this._map || this._tiles[this._tileCoordsToKey(coords)]?.el !== tile) return;
          // Safari answers the same address with the same failure unless it is taken off first.
          img.removeAttribute('src');
          img.src = url;
        }, wait);
    };
    img.src = url;
    return tile;
  },
};
// Inverted and turned back to true hues, then the darkest tones opened up so land, streets and
// buildings can be told apart from each other and from the page around the map.
const NIGHT = Uint8ClampedArray.from({ length: 256 }, (_, i) => 18 + 219 * (i / 255) ** 0.72);
function nightTile(tile, img) {
  const ctx = tile.getContext('2d');
  ctx.drawImage(img, 0, 0, 256, 256);
  const pic = ctx.getImageData(0, 0, 256, 256),
    px = new Uint32Array(pic.data.buffer),
    clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
  // Tiles are mostly runs of one colour, so the last answer is usually the next one too.
  let was = -1,
    now = 0;
  for (let i = 0; i < px.length; i++) {
    const v = px[i];
    if (v !== was) {
      const r = 255 - (v & 255),
        g = 255 - ((v >> 8) & 255),
        b = 255 - ((v >> 16) & 255);
      now =
        ((255 << 24) |
          (NIGHT[clamp(0.426 * r + 1.43 * g - 0.856 * b)] << 16) |
          (NIGHT[clamp(0.426 * r + 0.43 * g + 0.144 * b)] << 8) |
          NIGHT[clamp(-0.574 * r + 1.43 * g + 0.144 * b)]) >>>
        0;
      was = v;
    }
    px[i] = now;
  }
  ctx.putImageData(pic, 0, 0);
}
const mapLook = () =>
  [document.documentElement.dataset.theme || '', isMobile(), JSON.stringify(S.stays)].join('|');
function parkMap() {
  const el = $('#app > .map-layout');
  if (!map || !el) return false;
  parkedMap = {
    el,
    look: mapLook(),
    saved: S.saved.join(),
    view: [map.getCenter(), map.getZoom()],
    map,
    streetLayer,
    labelLayer,
    markerLayer,
    routeLayer,
    dotRenderer,
    mapMarkers,
    mapListDraw,
    mapOrder,
  };
  el.remove();
  return true;
}
function unparkMap(id) {
  const p = parkedMap;
  if (!p) return false;
  parkedMap = null;
  const city = validCity(id) ? id : '';
  if (id === 'trip' || city !== mapCity || p.look !== mapLook()) {
    p.map.remove();
    return false;
  }
  headerActive('map');
  $('#app').replaceChildren(p.el);
  ({
    map,
    streetLayer,
    labelLayer,
    markerLayer,
    routeLayer,
    dotRenderer,
    mapMarkers,
    mapListDraw,
    mapOrder,
  } = p);
  map.invalidateSize({ pan: false });
  map.setView(p.view[0], p.view[1], { animate: false });
  if (S.street && navigator.onLine) enableStreet();
  // Something saved or unsaved meanwhile: redraw so the dots and list show it.
  if (pinsDue || p.saved !== S.saved.join()) renderMapPins(pinsDue);
  drawAtlasLabels();
  return true;
}
function renderMap(id = '') {
  // A city's map lists its places' areas, which come with the city.
  if (
    !moreDone &&
    validCity(id) &&
    !withCities(
      [id],
      () => renderMap(id),
      () => ($('#app').innerHTML = loadingPage()),
    )
  )
    return;
  if (unparkMap(id)) return;
  headerActive('map');
  mapCity = id === 'trip' ? '' : validCity(id) ? id : '';
  mapSearchFrom = mapSearchAt = null;
  mapKind = 'all';
  mapQuery = '';
  mapDiet = 'all';
  $('#app').innerHTML =
    `<section class="map-layout"><div class="mapaside"><h1>Follow your curiosity.</h1><select id="map-city" aria-label="Map destination"><option value="">Whole world</option>${CITIES.map((c) => `<option value="${c.id}" ${mapCity === c.id ? 'selected' : ''}>${esc(c.name)}, ${esc(c.country)}</option>`).join('')}</select><button class="map-mobile-toggle" data-action="map-list" aria-label="Show places list">${icon('list')}</button><div class="searchbox">${icon('search')}<input id="map-search" type="search" placeholder="City or place…" autocomplete="off" aria-label="Search the map for a city or place"></div><div class="chips">${[
      ['all', 'All'],
      ['see', 'See'],
      ['eat', 'Eat'],
      ['shop', 'Shop'],
      ['saved', 'Saved'],
    ]
      .map(
        ([k, t]) =>
          `<button class="chip ${k === 'all' ? 'active' : ''}" data-action="map-kind" data-id="${k}">${MM_SHAPES[k] ? mmShape(k) : ''}${t}</button>`,
      )
      .join(
        '',
      )}<select id="map-diet" aria-label="Diet" hidden><option value="all">Any diet</option><option value="halal">Halal</option><option value="vegetarian">Vegetarian</option><option value="vegan">Vegan</option></select></div><div id="map-citybar" class="map-citybar">${mapCityBar()}</div><div id="map-card" class="map-card" hidden></div><div class="map-sheet" id="map-sheet"><button class="sheet-handle" data-action="map-list" aria-expanded="false" aria-controls="map-list"><span class="modal-grab" aria-hidden="true"></span><span class="sheet-count" id="map-count"></span><span class="sheet-hint">${icon('list')}<span>List</span></span></button><div id="map-list" class="maplist"></div></div></div><div class="mapcanvas"><div id="atlasmap" aria-label="Interactive destination and attraction map"></div><div class="map-top"><div class="actions"><div id="map-stay-control">${mapStayHtml()}</div><button class="btn light small" data-action="map-reset" aria-label="World overview" title="World overview">${icon('globe')}<span class="lbl"> Overview</span><span class="lbl-s">World</span></button><button class="btn light small ${S.street ? 'on' : ''}" data-action="tiles" id="tile-toggle" aria-label="Street detail ${S.street ? 'on' : 'off'}" title="Street detail">${icon('map')}<span class="lbl"> Street detail: ${S.street ? 'on' : 'off'}</span><span class="lbl-s">Streets</span></button></div><button class="btn light small" data-action="locate" aria-label="Near me" title="Near me">${icon('locate')}<span class="lbl"> Near me</span><span class="lbl-s">Near me</span></button></div><div class="map-bottom" id="map-note"></div></div></section>`;
  map = L.map('atlasmap', {
    zoomControl: !isMobile(),
    minZoom: 1,
    maxZoom: 18,
    worldCopyJump: true,
    attributionControl: true,
  }).setView([21, 40], 2);
  // A popup's photo can finish loading before the popup is on the page (it was already fetched
  // for the pin), when the page-wide load listener cannot see it: shape it as the popup opens.
  map.on('popupopen', (e) => {
    const img = e.popup.getElement()?.querySelector('.map-popup > img.photo');
    if (img?.complete) photoFitAll([img]);
  });
  map.createPane('offline-outline');
  map.getPane('offline-outline').style.zIndex = '150';
  // The outline and the city dots are drawn on canvas rather than as hundreds of separate page
  // elements, so panning and pinching the world map stays smooth on phones. Each canvas reaches a
  // quarter of the screen past every edge: enough for a short drag, and about half the pixels of
  // the half-screen margin it had, which cut the first open of the map by a third on phones.
  worldOutline({
    pane: 'offline-outline',
    renderer: L.canvas({ pane: 'offline-outline', padding: 0.25 }),
    style: outlineStyle(),
    interactive: false,
  }).addTo(map);
  dotRenderer = new LaneDots({ padding: 0.25, tolerance: isMobile() ? 10 : 4 });
  map.attributionControl.addAttribution(
    '<a href="https://www.naturalearthdata.com/">Natural Earth</a>',
  );
  foldCredit(map);
  markerLayer = L.layerGroup().addTo(map);
  routeLayer = L.layerGroup().addTo(map);
  map.on('click', () => hideMapCard());
  map.createPane('atlas-labels');
  map.getPane('atlas-labels').style.zIndex = '450';
  map.getPane('atlas-labels').style.pointerEvents = 'none';
  labelLayer = L.layerGroup().addTo(map);
  map.on('zoomend moveend', drawAtlasLabels);
  map.on('zoomend', mmRoom);
  map.on('moveend', mmSightsSoon);
  if (S.street && navigator.onLine) enableStreet();
  renderMapPins(true);
  drawAtlasLabels();
  if (!WORLD) worldReady().then(() => map && drawAtlasLabels());
  if (id === 'trip' && S.trip.length) {
    const pts = S.trip.map((id) => [C[id].lat, C[id].lon]);
    // The view first, so the stones are laid out once, where they will stand.
    if (pts.length > 1) map.fitBounds(mmNear(pts), { ...mapRoom(), maxZoom: 6, animate: false });
    else map.setView(pts[0], 7, { animate: false });
    mmTrip(map, routeLayer, S.trip, mapOpenCity);
  }
  setTimeout(() => map?.invalidateSize(), 100);
  setTimeout(mapFameWarm, 600);
}
function enableStreet() {
  if (!map) return;
  if (streetLayer) return;
  // On a computer the edges fill in during a drag; phones wait for the finger to lift.
  streetLayer = streetTiles({ updateWhenIdle: isMobile() });
  let failures = 0;
  streetLayer.on('tileerror', () => {
    failures++;
    // Tiles that never arrive leave a blank map: draw the offline names after all.
    if (failures === 3 && streetLayer) {
      streetLayer.broken = true;
      drawAtlasLabels();
    }
    if (failures >= 3 && $('#map-note'))
      $('#map-note').textContent = 'Street map offline. Pins still work.';
  });
  // The street map came back by itself: put away the stand-in names and the note.
  streetLayer.on('tileback', () => {
    if (!streetLayer?.broken) return;
    failures = 0;
    streetLayer.broken = false;
    drawAtlasLabels();
    if ($('#map-note')) $('#map-note').textContent = '';
  });
  streetLayer.addTo(map);
}
function mapUsesPlaces() {
  return Boolean(mapCity || mapKind !== 'all' || mapDiet !== 'all' || mapQuery.trim());
}
const mapNames = (p) => [p.name, p.local?.name, p.cityName, p.area, C[p.cityId].country],
  mapMore = (p) => [p.summary, ...typesFor(p)];
// Every place, best known first, kept in that order: sorting thousands of them again for each filter
// tapped was half the wait. Worked out a little at a time once the map is up (mapFameWarm).
let fameOrder = null;
function placesByFame() {
  return (fameOrder ||= [...PLACES].sort((a, b) => comparePlaces(a, b, 'popularity')));
}
function mapFameWarm(from = 0) {
  if (fameOrder || !map) return;
  PLACES.slice(from, from + 250).forEach(poolStats);
  if (from < PLACES.length) setTimeout(mapFameWarm, 30, from + 250);
  else placesByFame();
}
function mapItems() {
  let items = mapCity
    ? C[mapCity].items.map((p) => P[p.id])
    : mapUsesPlaces()
      ? mapKind === 'saved'
        ? S.saved.map((id) => P[id])
        : placesByFame()
      : citiesByVisits();
  if (!mapUsesPlaces()) return items;
  const found = forgive(
    items.filter(
      (p) =>
        (mapKind === 'all' || p.kind === mapKind || (mapKind === 'saved' && saved(p.id))) &&
        (mapDiet === 'all' ||
          (p.kind === 'eat' &&
            p.dietary?.evidence?.length &&
            (mapDiet === 'halal'
              ? ['certified', 'operator-stated', 'options'].includes(p.dietary.halal)
              : mapDiet === 'vegan'
                ? p.dietary.vegetarian === 'vegan'
                : ['fully-vegetarian', 'vegan', 'options'].includes(p.dietary.vegetarian)))),
    ),
    mapQuery,
    'map',
    mapNames,
    mapMore,
    (l) =>
      l.sort((a, b) =>
        mapCity && S.stays[mapCity]
          ? hav(S.stays[mapCity], a) - hav(S.stays[mapCity], b)
          : comparePlaces(a, b, 'popularity'),
      ),
  );
  return found;
}
// ---------- Searching the map ----------
// A search over the whole world looks for cities first ("medina" is the city, then its places,
// then every other medina), and the map goes to what the list shows. Inside one city it filters
// that city's places, and still offers another city you name.
const mapWide = () => !mapCity && mapKind === 'all' && mapDiet === 'all' && !!mapQuery.trim();
// One or two letters are the start of a city's name; as a place they would match thousands.
// (Two characters can be a whole word in Japanese or Chinese, so those search places at once.)
const mapShort = () => mapWide() && /^[ -~]{1,2}$/.test(plain(mapQuery));
const cityCalled = (c) =>
  // "Rome · Vatican City", "Granada (Nicaragua)": each part is a name people use for it.
  [...c.name.split(/ · |\(|\)/), c.name, c.local?.name, ...(CITY_ALSO[c.id] || [])]
    .filter(Boolean)
    .map(plain)
    .filter(Boolean);
let cityCalls = null;
function mapCityHits() {
  const q = plain(mapQuery);
  if (!q || mapKind !== 'all' || mapDiet !== 'all' || (mapCity && q.length < 3)) return [];
  cityCalls ??= CITIES.map((c) => ({ c, names: cityCalled(c), country: plain(c.country) }));
  const words = q.split(' '),
    starts = (t, w) => (' ' + t).includes(' ' + w),
    out = [];
  for (const { c, names, country } of cityCalls) {
    if (c.id === mapCity) continue;
    const score = names.includes(q)
      ? 0
      : names.some((n) => n.startsWith(q))
        ? 1
        : q.length > 1 && words.every((w) => names.some((n) => starts(n, w)))
          ? 2
          : !mapCity &&
              q.length > 2 &&
              words.every((w) => starts(country, w) || names.some((n) => starts(n, w)))
            ? 3
            : -1;
    if (score >= 0) out.push({ c, score });
  }
  const rank = (c) => c.popularity?.tourism?.rank ?? 1e4;
  out.sort((a, b) => a.score - b.score || rank(a.c) - rank(b.c));
  return out;
}
// Nothing is spelt that way: the cities that come closest ("medinna").
function mapCityGuess() {
  const q = plain(mapQuery);
  if (q.length < 4 || mapKind !== 'all' || mapDiet !== 'all') return [];
  mapCityHits();
  return cityCalls
    .map(({ c, names }) => ({ c, s: Math.max(...names.map((n) => searchScore(q, n))) }))
    .filter((x) => x.s && x.c.id !== mapCity)
    .sort((a, b) => b.s - a.s)
    .slice(0, 3)
    .map((x) => x.c);
}
// The one city the search names in full, if there is just one.
let mapNamed = '';
// The list for what is typed: cities, and the named city's own places ahead of the rest.
function mapFind() {
  const hits = mapUsesPlaces() && mapQuery.trim() ? mapCityHits() : [],
    full = hits.filter((h) => !h.score),
    items = mapShort() ? [] : mapItems();
  let cities = hits.map((h) => h.c);
  const guess = !cities.length && !!mapQuery.trim() && (items.close || !items.length);
  if (guess) cities = mapCityGuess();
  mapNamed = !mapCity && full.length === 1 ? full[0].c.id : '';
  // Names only near what was typed say so, once, above everything.
  if (!mapNamed) return { cities, items, near: items.close || (guess && cities.length > 0) };
  // All of the city's places, whichever of its names was typed ("makkah").
  const own = C[mapNamed].items
      .map((x) => P[x.id])
      .sort((a, b) => comparePlaces(a, b, 'popularity')),
    rest = items.close ? [] : items.filter((p) => p.cityId !== mapNamed);
  return { cities, items: [...own, ...rest], near: false };
}
// The map follows a world search: to the city you name, or out to hold every hit. Clearing the
// box puts back the view you had.
let mapSearchFrom = null,
  mapSearchAt = null;
function mapFollow(cities, items) {
  if (mapCity) return;
  if (!mapQuery.trim()) {
    if (mapSearchFrom) map.setView(mapSearchFrom[0], mapSearchFrom[1], { animate: false });
    mapSearchFrom = mapSearchAt = null;
    return;
  }
  if (!mapWide() || plain(mapQuery).length < 2) return;
  // One city left ("medi") is as good as its whole name: the map goes right in.
  const one = mapNamed || (cities.length === 1 ? cities[0].id : ''),
    show = one ? C[one].items.map((x) => P[x.id]) : cities.length ? cities : items,
    at = one ? 'in ' + one : show.map((x) => x.id).join();
  if (!show.length || at === mapSearchAt) return;
  mapSearchFrom ||= [map.getCenter(), map.getZoom()];
  mapSearchAt = at;
  if (one || !cities.length) return mapFit(show, false);
  map.fitBounds(
    show.map((c) => [c.lat, c.lon]),
    { ...mapRoom(), maxZoom: 8, animate: false },
  );
}
// Room for what floats over the map: on a phone the search, chips and city bar at the top, the
// buttons at the side and the list handle below, so no pin starts out hidden under them.
// A stone stands up from its spot, so it needs its own height under the lowest bar.
function mapRoom() {
  if (!isMobile()) return { paddingTopLeft: [50, 70], paddingBottomRight: [50, 70] };
  const box = $('#atlasmap').getBoundingClientRect(),
    at = (s) => $(s)?.getBoundingClientRect(),
    top = Math.max(
      ...['#map-search', '.mapaside .chips', '#map-citybar'].map((s) => at(s)?.bottom || 0),
    ),
    sheet = at('#map-sheet');
  return {
    paddingTopLeft: [28, Math.max(0, top - box.top) + 56],
    paddingBottomRight: [96, (sheet?.height ? box.bottom - sheet.top : 140) + 30],
  };
}
// What floats over the big map (its buttons, the search, the filters): names and landmarks keep clear.
const mmBars = (m) =>
  m === map
    ? $$('.map-top .btn, .mapaside :is(.searchbox, #map-city, .chip), .map-citybar > *, #map-sheet')
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width)
    : [];
// The view a city opens on. Its places often sit in one tight centre with a few far apart (Kyoto and
// its hills): where one step closer still holds most of them and the best known, that is the view, and
// the rest are a swipe away.
function mapFit(items, animate) {
  const room = mapRoom(),
    pts = corePoints(items),
    gap = L.point(room.paddingTopLeft).add(room.paddingBottomRight),
    win = map.getSize().subtract(gap);
  let zoom = Math.min(13, map.getBoundsZoom(pts, false, gap)),
    show = pts;
  while (mapCity && pts.length > 11 && zoom < 14) {
    const near = mapMost(pts, zoom + 1, win);
    if (near.length < pts.length * 0.7) break;
    show = near;
    zoom++;
  }
  map.fitBounds(show, { ...room, maxZoom: zoom, ...(animate === false ? { animate } : {}) });
}
// The most of these points that fit a window this size at this zoom, the first of them always in.
function mapMost(pts, zoom, win) {
  const at = pts.map((p) => map.project(p, zoom)),
    [a] = at;
  let best = [];
  for (const { x } of at)
    if (x <= a.x && a.x <= x + win.x)
      for (const { y } of at)
        if (y <= a.y && a.y <= y + win.y) {
          const has = pts.filter(
            (_, i) => at[i].x >= x && at[i].x <= x + win.x && at[i].y >= y && at[i].y <= y + win.y,
          );
          if (has.length > best.length) best = has;
        }
  return best;
}
// Typing never waits for the map: the letters show at once, and the pins and list are drawn when
// the typing pauses for a moment.
let mapTyping = 0;
function mapSearchSoon(q) {
  mapQuery = q;
  clearTimeout(mapTyping);
  mapTyping = setTimeout(mapSearchNow, 110);
}
function mapSearchNow() {
  clearTimeout(mapTyping);
  mapTyping = 0;
  if (!map || !$('#map-search')) return;
  renderMapPins(false);
  // On a phone the answers show in the list; the map is behind it, already in the right place.
  if (isMobile()) setMapSheet(!!mapQuery.trim());
}
document.addEventListener('keydown', (e) => {
  if (e.target.id !== 'map-search') return;
  if (e.key !== 'Enter' && e.key !== 'ArrowDown') return;
  e.preventDefault();
  if (mapTyping) mapSearchNow();
  const first = $('#map-list .maplistitem [role="button"]');
  if (!first || !mapQuery.trim()) return;
  if (e.key === 'ArrowDown') return first.focus();
  e.target.blur();
  first.click();
});
// The words of every place are made ready as you reach for the box, a few at a time, so the first
// letters do not wait for all of them.
let mapWordsReady = false;
document.addEventListener('focusin', (e) => {
  if (e.target.id !== 'map-search' || mapWordsReady) return;
  mapWordsReady = true;
  let i = 0;
  const some = () => {
    for (const end = i + 150; i < end && i < PLACES.length; i++)
      forgiveText('map', PLACES[i], mapNames, mapMore);
    if (i < PLACES.length) setTimeout(some, 8);
  };
  setTimeout(some, 30);
});
// Rows after the first few dozen are drawn as you scroll to them.
const MAP_ROWS = 40;
let mapMore40 = null;
function mapRowsMore(el, items, row) {
  mapMore40?.disconnect();
  const end = el.querySelector('.maplist-end');
  if (!end) return;
  let n = MAP_ROWS;
  const add = () => {
    end.insertAdjacentHTML(
      'beforebegin',
      items
        .slice(n, n + MAP_ROWS)
        .map(row)
        .join(''),
    );
    n += MAP_ROWS;
    if (n < items.length) return;
    mapMore40.disconnect();
    end.remove();
  };
  mapMore40 = new IntersectionObserver((es) => es.some((x) => x.isIntersecting) && add(), {
    rootMargin: '600px 0px',
  });
  mapMore40.observe(end);
}
function popupHtml(p, isCity) {
  return `<div class="map-popup">${photoTag(p.id)}<div class="map-popup-body"><h3>${esc(p.name)}</h3><p>${esc(isCity ? p.tagline : (p.area || p.cityName) + ' · ' + priceLabel(p))}</p>${isCity ? '' : `<div class="map-popup-tags">${typeChips(p, 1)}<span class="pill tierpill t-${tier(p).key}">${tier(p).label}</span></div>`}</div><div class="actions">${isCity ? mapCityButtons(p.id) : `<button class="btn small" data-action="place" data-id="${p.id}">Open ${icon('arrow')}</button>`}${isCity ? cityAdd(p.id, true) : saveButton(p.id) + external(mapsPin(p), icon('pin') + '<span class="visually-hidden">Open in Google Maps</span>', 'btn light small')}</div></div>`;
}
// A popup whose photo arrived taller than the space it opened with: place it again and pan so
// all of it is in view.
function mapPopupRefit() {
  for (const m of Object.values(mapMarkers))
    if (m.isPopupOpen?.()) {
      // Not update(): that draws the content again, a new photo, and so round in a loop.
      const pp = m.getPopup();
      pp._updateLayout?.();
      pp._updatePosition?.();
      pp._adjustPan?.();
    }
}
// The phone map card: the same parts as the popup, with the photo on top in its own frame (so a
// photo is cropped around its subject) and the rank tag on it, and one short line of words.
function mapCardHtml(p, isCity, over) {
  return `<div class="map-popup"><div class="mc-photo">${photoTag(p.id)}${isCity ? '' : contextBadge(p.id)}${isCity ? '' : `<span class="place-rankpill t-${tier(p).key}">${tier(p).label}</span>`}${over}</div><div class="map-popup-body"><h3>${esc(p.name)}</h3><p>${esc(isCity ? p.tagline : (p.area || p.cityName) + ' · ' + priceLabel(p))}</p></div><div class="actions">${isCity ? mapCityButtons(p.id) : `<button class="btn small" data-action="place" data-id="${p.id}">Open ${icon('arrow')}</button>`}${isCity ? cityAdd(p.id, true) : saveButton(p.id) + external(mapsPin(p), icon('pin') + '<span class="visually-hidden">Open in Google Maps</span>', 'btn light small')}</div></div>`;
}
// A city on the map opens two ways, like a shop window: its full guide (the same page as from
// home) or a closer look at its places right here on the map.
function mapCityButtons(id) {
  return `<a class="btn small" href="#/city/${id}">City guide ${icon('arrow')}</a><button class="btn light small mc-zoom" data-action="map-city-open" data-id="${id}">${icon('map')} Places</button>`;
}
// While one city fills the map: a plain way back out to the whole world (to where you were),
// and its full guide one tap away.
function mapCityBar() {
  const c = C[mapCity];
  if (!c) return '';
  return `<button class="mcb-back" data-action="map-reset">${icon('left')}<span>World</span></button><a class="mcb-city" href="#/city/${c.id}"><b>${esc(c.name)}</b><span>City guide</span>${icon('arrow')}</a>`;
}
// Where you sleep, among the map's own buttons, so it is never scrolled out of sight.
const mapStayHtml = () =>
  mapCity
    ? `<button class="btn light small" data-action="edit-stay" data-id="${mapCity}">${icon('home')}<span class="lbl"> ${S.stays[mapCity] ? 'My stay' : 'Add stay'}</span><span class="lbl-s">${S.stays[mapCity] ? 'My stay' : 'Add stay'}</span></button>`
    : '';
// A city tapped where it stands on the map: its card, or the pop-up on a computer.
function mapOpenCity(id) {
  if (isMobile()) showMapCard(id);
  else mapMarkers[id]?.openPopup();
}
function mapCityBarDraw() {
  const bar = $('#map-citybar');
  if (bar) bar.innerHTML = mapCityBar();
}
// The world view you left when you went into a city, so coming back puts you where you were.
let mapWorldView = null;
function mapToWorld() {
  mapCity = '';
  mapKind = 'all';
  mapQuery = '';
  mapDiet = 'all';
  $('#map-diet').value = 'all';
  $('#map-city').value = '';
  $('#map-search').value = '';
  mapSearchFrom = mapSearchAt = null;
  $$('[data-action="map-kind"]').forEach((x) =>
    x.classList.toggle('active', x.dataset.id === 'all'),
  );
  routeLayer.clearLayers();
  hideMapCard();
  const back = mapWorldView;
  mapWorldView = null;
  renderMapPins(!back);
  if (back) map.setView(back[0], back[1], { animate: false });
  mapCityBarDraw();
}
function mapCardWarm(id) {
  const ph = PHOTO[id];
  if (!ph) return;
  const box = document.createElement('div');
  box.innerHTML = photoTag(id);
  const img = box.firstElementChild;
  if (img?.tagName === 'IMG') {
    img.loading = 'eager';
    img.sizes = `${Math.ceil($('#map-card')?.offsetWidth || innerWidth)}px`;
    img.decode?.().catch(() => {});
  }
}
// A city's top picks show as small round photos with their number. Only a place's own photo,
// never a stand-in (it would have no label on a pin), at the smallest size there is.
function pinPhoto(id) {
  const ph = PHOTO[id];
  if (!ph || ph.context) return '';
  const src = ph.cm
    ? commonsThumb(ph.cm, 120)
    : ph.t
      ? ph.data.replace('images/photos/', 'images/photos/t/')
      : ph.s
        ? ph.data.replace('images/photos/', 'images/photos/s/')
        : ph.data;
  return `<img class="pin-ph" src="${esc(src)}" alt="" decoding="async" data-crop>`;
}
// Countries folded in the world list, kept while the app is open.
const mapFolded = new Set();
document.addEventListener(
  'toggle',
  (e) => {
    const g = e.target;
    if (!g.matches?.('.maplist-group')) return;
    if (g.open) mapFolded.delete(g.dataset.country);
    else mapFolded.add(g.dataset.country);
    const all = $('[data-action="map-fold-all"]');
    if (all) all.textContent = $$('.maplist-group').every((x) => !x.open) ? 'Open all' : 'Fold all';
  },
  true,
);
function mapFoldAll() {
  const groups = $$('.maplist-group'),
    open = groups.every((g) => !g.open);
  for (const g of groups) g.open = open;
}
// A filter tapped lights up at once; the pins follow in the next moment.
// Left the map before they did: they are drawn when the kept map comes back (unparkMap).
let pinsDue = false;
function mapPinsSoon(fit) {
  pinsDue = true;
  afterPaint(() => pinsDue && renderMapPins(fit));
}
function renderMapPins(fit = false) {
  if (!map) return;
  pinsDue = false;
  markerLayer.clearLayers();
  mapMarkers = {};
  dotInk = null;
  const { cities, items, near } = mapFind(),
    isCity = !mapUsesPlaces(),
    phone = isMobile();
  // Numbered pins only while there are few enough to read; the world view and big searches get dots.
  const dots = isCity || items.length > (mapCity ? DOT_OVER : DOT_WIDE);
  mapOrder = [...cities, ...items].map((p) => p.id);
  mapShown = items;
  mapFollow(cities, items);
  // Only the top ten of each kind carry a number; the rest are small quiet dots, so a city
  // reads as a few clear picks instead of a pile of numbered badges.
  const numbered = (p) => (popularityRank(p) || 99) <= PIN_NUMBERED;
  // Bigger pins sit on top of the small ones.
  const order = dots ? items : [...items].sort((a, b) => numbered(a) - numbered(b));
  // The pop-up is written when it opens: hundreds of them, unread, slowed every letter typed.
  const tapCard = (m, p, isCity) =>
    phone
      ? m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          showMapCard(p.id);
        })
      : m.bindPopup(() => popupHtml(p, isCity));
  order.forEach((p) => {
    const big = !dots && numbered(p),
      pic = big ? pinPhoto(p.id) : '';
    const m = dots
      ? L.circleMarker([p.lat, p.lon], { renderer: dotRenderer, ...dotStyle(p, isCity) })
      : L.marker([p.lat, p.lon], {
          title: p.name,
          icon: L.divIcon({
            className: '',
            html: mmPin(p.kind, {
              n: big ? popularityRank(p) : '',
              pic,
              on: saved(p.id),
              mini: !big,
            }),
            iconSize: [44, 46],
            // A stone stands on its spot; a small one lies on it.
            iconAnchor: big ? [22, 42] : [22, 23],
            popupAnchor: big ? [0, -36] : [0, -6],
          }),
          // Higher picks sit on top where pins touch (1 over 8, not hidden under it).
          zIndexOffset: big ? 20000 - popularityRank(p) * 1000 : 0,
        });
    tapCard(m, p, isCity);
    m.addTo(markerLayer);
    if (dots && !phone) m.bindTooltip(p.name, { direction: 'top', offset: [0, -5] });
    mapMarkers[p.id] = m;
  });
  // Cities a search found, by name on the map (the first few; the rest are dots). The one you
  // named in full fills the map instead, so it needs no pin.
  // A name that would cover another stays a dot too.
  const taken = [];
  cities.forEach((c, i) => {
    if (c.id === mapNamed) return;
    const at = map.latLngToContainerPoint([c.lat, c.lon]),
      half = c.name.length * 4 + 22,
      free = !taken.some((t) => Math.abs(t.x - at.x) < t.half + half && Math.abs(t.y - at.y) < 36),
      named = i < 8 && free;
    if (named) taken.push({ x: at.x, y: at.y, half });
    const m = named
      ? L.marker([c.lat, c.lon], {
          title: c.name,
          icon: L.divIcon({
            className: 'map-cityname-at',
            html: `<span class="map-cityname">${icon('pin')}${esc(c.name)}</span>`,
            iconSize: [0, 0],
          }),
          zIndexOffset: 40000 - i,
        })
      : L.circleMarker([c.lat, c.lon], { renderer: dotRenderer, ...dotStyle(c, true) });
    tapCard(m, c, true);
    m.addTo(markerLayer);
    mapMarkers[c.id] = m;
  });
  const cityRow = (c) =>
    `<div class="maplistitem"><div data-action="map-city-open" data-id="${c.id}" style="display:flex;align-items:center;gap:11px;flex:1;min-width:0" tabindex="0" role="button" aria-label="Show ${esc(c.name)} on the map">${photoTag(c.id)}<div class="text"><h4>${esc(c.name)}</h4><p>${esc(c.country)} · ${c.items.length} places</p></div></div>${cityAdd(c.id, true)}</div>`;
  const row = (p) =>
    `<div class="maplistitem"><div data-action="map-focus" data-id="${p.id}" style="display:flex;align-items:center;gap:11px;flex:1;min-width:0" tabindex="0" role="button" aria-label="Find ${esc(p.name)} on the map">${photoTag(p.id)}<div class="text"><h4>${isCity ? '' : popularityRank(p) ? '#' + popularityRank(p) + ' ' : ''}${esc(p.name)}</h4><p>${esc(isCity ? p.tagline : ((mapCity && p.area) || p.cityName) + ' · ' + p.duration + ' h')}</p></div></div>${isCity ? cityAdd(p.id, true) : saveButton(p.id)}</div>`;
  // The world list is grouped by country, most-visited first, so the order explains itself.
  // Each country folds away with one tap, so you can skip past one you are not interested in.
  const groups = [];
  if (isCity)
    for (const p of items) {
      if (groups.at(-1)?.country !== p.country) groups.push({ country: p.country, list: [] });
      groups.at(-1).list.push(p);
    }
  // On phones the list sits in a closed sheet: it is drawn when the sheet opens, not on every
  // filter change, which kept hundreds of hidden rows in the page behind the map.
  mapListDraw = () => {
    mapListDraw = null;
    const el = $('#map-list');
    if (!el) return;
    el.innerHTML = (near ? closeNote(mapQuery) : '') + cityHtml() + listHtml();
    // A new answer starts at its top.
    if (mapQuery.trim()) (isMobile() ? el : $('.mapaside')).scrollTop = 0;
    if (!isCity) mapRowsMore(el, items, row);
  };
  const cityHtml = () =>
    cities.length
      ? `<h2 class="maplist-h">${icon('pin')}${cities.length === 1 ? 'City' : 'Cities'}</h2>${cities.slice(0, 6).map(cityRow).join('')}${cities.length > 6 ? `<details class="maplist-more"><summary>${cities.length - 6} more ${cities.length === 7 ? 'city' : 'cities'}${icon('down')}</summary>${cities.slice(6).map(cityRow).join('')}</details>` : ''}${items.length ? `<h2 class="maplist-h">${icon('star')}Places</h2>` : ''}`
      : '';
  const listHtml = () =>
    items.length
      ? isCity
        ? `<p class="maplist-order"><span>${icon('plane')} Busiest first</span><button class="inline-link" data-action="ranking-method">Why?</button>${groups.length > 1 ? `<button class="inline-link" data-action="map-fold-all">${groups.every((g) => mapFolded.has(g.country)) ? 'Open all' : 'Fold all'}</button>` : ''}</p>` +
          groups
            .map(
              (g) =>
                `<details class="maplist-group" data-country="${esc(g.country)}"${mapFolded.has(g.country) ? '' : ' open'}><summary class="maplist-country"><span>${esc(g.country)}${countryVisitors(g.country) ? `<small>${esc(countryVisitors(g.country))}</small>` : ''}</span><em>${g.list.length} ${g.list.length === 1 ? 'city' : 'cities'}${icon('down')}</em></summary>${g.list.map(row).join('')}</details>`,
            )
            .join('')
        : items.slice(0, MAP_ROWS).map(row).join('') +
          (items.length > MAP_ROWS ? '<div class="maplist-end" aria-hidden="true"></div>' : '')
      : cities.length
        ? ''
        : mapShort()
          ? '<p class="muted">Keep typing…</p>'
          : stillNote('look', 'No matching places. Try another filter.');
  if (!isMobile() || $('#map-sheet')?.classList.contains('open')) mapListDraw();
  else $('#map-list').innerHTML = '';
  if ($('#map-count'))
    $('#map-count').textContent =
      (cities.length
        ? `${cities.length} ${cities.length === 1 ? 'city' : 'cities'}${items.length ? ', ' : ''}`
        : '') +
      (items.length || !cities.length
        ? `${items.length} ${isCity ? 'cities' : items.length === 1 ? 'place' : 'places'}` +
          (mapCity ? ' in ' + C[mapCity].name : '')
        : '');
  hideMapCard();
  // Diet choices only mean something for places to eat, so they show only with Eat picked.
  const diet = $('#map-diet');
  if (diet) diet.hidden = mapKind !== 'eat' && mapDiet === 'all';
  if (mapCity && S.stays[mapCity]) {
    const stay = S.stays[mapCity];
    L.marker([stay.lat, stay.lon], {
      icon: L.divIcon({
        className: '',
        html: mmStay(),
        iconSize: [38, 38],
        iconAnchor: [19, 34],
        popupAnchor: [0, -28],
      }),
      zIndexOffset: 30000,
    })
      .bindPopup('<strong>' + esc(stay.label) + '</strong><br>Your saved stay')
      .addTo(markerLayer);
  }
  if ($('#map-stay-control')) $('#map-stay-control').innerHTML = mapStayHtml();
  if (fit && items.length) {
    if (isCity) {
      map.setView([21, 35], 2);
    } else {
      mapFit(items);
    }
  }
  mmRoom();
  mmSights();
}
// The view opens on where most of the places are. A day trip an hour out (Hakone from Tokyo)
// would otherwise shrink the whole city into one pile of pins; it is still there, a swipe away.
function corePoints(items) {
  const pts = items.map((p) => [p.lat, p.lon]);
  if (pts.length < 8) return pts;
  const mid = (i) => pts.map((x) => x[i]).sort((a, b) => a - b)[pts.length >> 1],
    m = { lat: mid(0), lon: mid(1) },
    far = pts.map((x) => hav(m, { lat: x[0], lon: x[1] })),
    cut = [...far].sort((a, b) => a - b)[Math.floor(pts.length * 0.85)];
  // A sight just past the rest (Mount Uhud, by Medina) still belongs in the view.
  return pts.filter((_, i) => far[i] <= Math.max(cut * 1.6, 3));
}
const PIN_NUMBERED = 10;
// City dots and big result sets are canvas circles: their look lives here, not in CSS.
const DOT_OVER = 250,
  DOT_WIDE = 80;
let dotRenderer = null;
// Map dots are the same small stones as the pins (src/mapmade.js), edged so they stand off the map:
// an arch for a city or a sight, a plate for food, a tag for a shop. A pale window means not yet
// yours; saved places and your trip's cities are solid.
const laneDotsLook = {
  _updateCircle(layer) {
    // Far out, where hundreds of cities crowd together, the dots draw smaller. The tap area
    // stays the same size.
    const r = layer._radius,
      z = this._map?.getZoom() ?? 5;
    const o = layer.options,
      w = r * (z < 3 ? 0.7 : z < 4 ? 0.85 : 1);
    if (!this._drawing || layer._empty()) return;
    const ctx = this._ctx,
      { x, y } = layer._point;
    if (o.glow) {
      // In dark mode every town gives off a little light, so far out the world shows its busy coasts.
      // Inside the dot's own bounds, or a redraw of one dot would cut its neighbour's.
      const g = r + 4;
      ctx.drawImage((dotGlow ||= dotGlowPic()), x - g, y - g, 2 * g, 2 * g);
    }
    ctx.beginPath();
    dotPath(ctx, o.shape, x, y, w);
    this._fillStroke(ctx, layer);
    // Far out the windows would only flicker: plain stones.
    if (!o.hole || z < 3) return;
    ctx.beginPath();
    dotPath(ctx, o.shape, x, y + w * 0.06, Math.max(1.4, w * 0.42));
    ctx.fillStyle = o.hole;
    ctx.fill();
  },
};
let dotGlow = null;
function dotGlowPic() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 48;
  const g = cv.getContext('2d'),
    fade = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  for (const [at, a] of [
    [0, 0.42],
    [0.45, 0.22],
    [0.75, 0.06],
    [1, 0],
  ])
    fade.addColorStop(at, `rgb(242 170 79 / ${a})`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 48, 48);
  return cv;
}
function dotPath(ctx, shape, x, y, w) {
  if (shape === 'eat') return ctx.arc(x, y, w, 0, Math.PI * 2);
  const top = y - w * 1.1,
    foot = y + w * 1.05;
  if (shape === 'shop') {
    ctx.moveTo(x - w, foot);
    ctx.lineTo(x - w, top + w * 0.65);
    ctx.lineTo(x - w * 0.4, top);
    ctx.lineTo(x + w * 0.4, top);
    ctx.lineTo(x + w, top + w * 0.65);
  } else {
    ctx.moveTo(x - w * 0.92, foot);
    ctx.arc(x, top + w * 0.92, w * 0.92, Math.PI, 0);
  }
  ctx.lineTo(x + w * (shape === 'shop' ? 1 : 0.92), foot);
  ctx.closePath();
}
let dotInk = null;
function dotStyle(p, isCity, focused = false) {
  // Theme colours are read once per drawing, not once per dot.
  const k = (dotInk ||= {
      on: themeColor('--orange', '#e7764b'),
      eat: themeColor('--k-d88647-s', '#d88647'),
      shop: themeColor('--k-84719a-s', '#84719a'),
      see: themeColor('--teal-fill', '#c8501f'),
      edge: themeColor('--k-fff-b', '#ffffff'),
      hole: themeColor('--paper', '#f7f4ee'),
      ring: themeColor('--ink', '#22201d'),
      phone: isMobile(),
      dark: isDark(),
    }),
    on = focused || saved(p.id) || (isCity && S.trip.includes(p.id)),
    // A city on your trip is a dark stone among the orange ones.
    fill = on
      ? isCity && !focused
        ? k.ring
        : k.on
      : !isCity && (p.kind === 'eat' || p.kind === 'shop')
        ? k[p.kind]
        : k.see;
  return {
    radius: (focused ? 13 : k.phone ? 7 : 6) + (on && !focused ? 1 : 0),
    color: focused ? k.ring : k.edge,
    weight: focused ? 4 : 2,
    fillColor: fill,
    fillOpacity: 1,
    shape: isCity ? 'see' : p.kind,
    hole: on ? '' : k.hole,
    glow: isCity && k.dark,
  };
}
// Marks one pin as saved or focused, whether it is a numbered pin or a canvas dot.
function markPin(id, cls, on) {
  $(`.map-pin.sight[data-city="${id}"]`)?.classList.toggle(cls, on);
  const m = mapMarkers[id];
  if (!m) return;
  if (m.setStyle) {
    const p = P[id] || C[id];
    m.setStyle(dotStyle(p, !P[id] || !mapUsesPlaces(), cls === 'focused' && on));
    if (cls === 'focused' && on) m.bringToFront();
  } else m.getElement()?.querySelector('.map-pin')?.classList.toggle(cls, on);
}
let mapListDraw = null;
// The places drawn now, in list order.
let mapShown = [];
// The phone preview card steps through the places in list order, by arrows or a sideways swipe,
// so you can browse without hunting for small dots.
let mapOrder = [];
function mapCardStep(step) {
  const n = mapOrder.length,
    i = mapOrder.indexOf(focusedPin);
  if (n < 2 || i < 0) return;
  showMapCard(mapOrder[(i + step + n) % n]);
}
let cardTouch = null;
document.addEventListener(
  'touchstart',
  (e) => {
    const t = e.touches[0];
    cardTouch = e.target.closest?.('#map-card') && t ? { x: t.clientX, y: t.clientY } : null;
  },
  { passive: true },
);
document.addEventListener(
  'touchend',
  (e) => {
    const t = e.changedTouches[0];
    if (!cardTouch || !t) return;
    const dx = t.clientX - cardTouch.x,
      dy = t.clientY - cardTouch.y;
    cardTouch = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) mapCardStep(dx < 0 ? 1 : -1);
  },
  { passive: true },
);
function setMapSheet(open) {
  if (open) mapListDraw?.();
  $('#map-sheet')?.classList.toggle('open', open);
  $('#map-list')?.classList.toggle('visible', open);
  $('.sheet-handle')?.setAttribute('aria-expanded', String(open));
  if (open) hideMapCard();
}
// Phones get a docked preview card (Apple/Google Maps style) instead of a floating popup.
function showMapCard(id) {
  const card = $('#map-card');
  if (!card) return;
  const isCity = !P[id];
  const at = mapOrder.indexOf(id),
    n = mapOrder.length,
    step = n > 1 && at >= 0;
  // The photo leads, wide; previous / next sit on it, so a swipe is a flick through pictures.
  card.classList.add('pics');
  card.innerHTML = `<button class="iconbtn close" data-action="map-card-close" aria-label="Close preview">${icon('close')}</button>${mapCardHtml(P[id] || C[id], isCity, step ? `<button class="mc-step prev" data-action="map-card-step" data-id="-1" aria-label="Previous place">${icon('left')}</button><button class="mc-step next" data-action="map-card-step" data-id="1" aria-label="Next place">${icon('arrow')}</button><span class="mc-at">${at + 1} of ${n}</span>` : '')}`;
  // The next picture is fetched now, so the next swipe shows it at once.
  if (step) mapCardWarm(mapOrder[(at + 1) % n]);
  card.hidden = false;
  setMapSheet(false);
  $('.mapaside')?.classList.add('has-card');
  unfocusPins();
  const marker = mapMarkers[id];
  markPin(id, 'focused', true);
  focusedPin = id;
  if (map && marker) {
    const pt = map.latLngToContainerPoint(marker.getLatLng()),
      size = map.getSize(),
      free = size.y - card.offsetHeight - 24,
      // Under the search, the filters and a city's own bar, with room for the stone to stand.
      top = mapRoom().paddingTopLeft[1];
    if (pt.y > free - 30 || pt.y < top || pt.x < 20 || pt.x > size.x - 20)
      map.panBy([pt.x - size.x / 2, pt.y - (top + free) / 2]);
  }
}
function hideMapCard() {
  const card = $('#map-card');
  if (!card || card.hidden) return;
  card.hidden = true;
  card.innerHTML = '';
  $('.mapaside')?.classList.remove('has-card');
  unfocusPins();
}
let focusedPin = '';
function unfocusPins() {
  $$('.map-pin.focused').forEach((x) => x.classList.remove('focused'));
  if (focusedPin) markPin(focusedPin, 'focused', false);
  focusedPin = '';
}
function setMapCity(id, push = true) {
  if (!validCity(id)) return;
  if (!mapCity) mapWorldView = mapSearchFrom || [map.getCenter(), map.getZoom()];
  mapSearchFrom = mapSearchAt = null;
  const from = mapCity;
  mapCity = id;
  mapKind = 'all';
  mapQuery = '';
  mapDiet = 'all';
  $('#map-diet').value = 'all';
  $('#map-city').value = id;
  $('#map-search').value = '';
  $$('[data-action="map-kind"]').forEach((b) =>
    b.classList.toggle('active', b.dataset.id === 'all'),
  );
  routeLayer.clearLayers();
  mapCityBarDraw();
  setMapSheet(false);
  hideMapCard();
  renderMapPins(true);
  // In from the world view, Back comes out to it again; one city to the next just swaps.
  const to = '#/map/' + id;
  if (push && location.hash !== to) {
    if (!from) history.pushState({ mapFromWorld: true }, '', to);
    else history.replaceState(history.state, '', to);
    lastHash = location.hash;
  }
}
function mapLocate() {
  if (!navigator.geolocation) {
    toast('This browser does not offer location. Choose your city instead.');
    return;
  }
  toast('Requesting your location…');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (!map) return;
      const here = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      const nearest = [...CITIES].sort((a, b) => hav(here, a) - hav(here, b))[0];
      const distance = hav(here, nearest);
      if (distance < 180) {
        setMapCity(nearest.id);
        L.marker([here.lat, here.lon], {
          title: 'Where you are',
          keyboard: false,
          icon: L.divIcon({
            className: '',
            html: '<div class="lg-you"></div>',
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          }),
        })
          .addTo(map)
          .bindPopup('Your approximate position');
        map.setView([here.lat, here.lon], Math.max(9, map.getZoom()));
        toast('Showing the nearest covered destination: ' + nearest.name);
      } else {
        map.setView([here.lat, here.lon], 4);
        toast(
          `Nearest covered destination: ${nearest.name}, about ${Math.round(distance)} km away.`,
        );
      }
    },
    () => toast('Location unavailable. Select a destination from the map menu.'),
    { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 },
  );
}
// Map credits fold down to a small "©" in the corner (as on stories and the feed), so no
// footer sits across the map. OpenStreetMap's attribution rules ask for the credit to be
// visible when the map opens, so it starts open and folds at the first touch, click or scroll
// on the map, or after five seconds. Tap the "i" to read it again.
function foldCredit(m) {
  const credit = m.attributionControl?.getContainer();
  if (!credit) return;
  credit.classList.add('soc-credit', 'has-btn', 'open');
  // The folded "i" is its own button beside the credit, so the credit's links never sit
  // inside something that is itself a button.
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'leaflet-control credit-btn';
  btn.textContent = '©';
  btn.setAttribute('aria-label', 'Map credits');
  btn.setAttribute('aria-expanded', 'true');
  credit.before(btn);
  const show = (open) => {
    credit.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
  };
  // Only the person's own touch counts: the app's own fit-to-pins moves don't fold it.
  const box = m.getContainer(),
    fold = (e) => {
      if (e && (credit.contains(e.target) || btn.contains(e.target))) return;
      clearTimeout(timer);
      box.removeEventListener('pointerdown', fold);
      box.removeEventListener('wheel', fold);
      show(false);
    },
    timer = setTimeout(fold, 5000);
  box.addEventListener('pointerdown', fold);
  box.addEventListener('wheel', fold, { passive: true });
  L.DomEvent.disableClickPropagation(credit);
  L.DomEvent.disableClickPropagation(btn);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    show(true);
    credit.querySelector('a')?.focus({ preventScroll: true });
  });
  credit.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!e.target.closest('a')) show(false);
  });
  credit.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      show(false);
      btn.focus();
    }
  });
}
// Without street tiles the map is only land and sea, so it draws its own names: countries
// when zoomed out, city names from the regional view in, and the names of the pinned places
// once you are inside a city. With street detail on, the tiles carry the names instead.
let labelLayer = null,
  countryPoints = null,
  labelTimer = 0;
function countryLabelPoints() {
  if (countryPoints) return countryPoints;
  if (!WORLD) return [];
  countryPoints = [];
  for (const f of WORLD.features || []) {
    const g = f.geometry,
      polys =
        g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
    let best = null,
      area = 0;
    for (const poly of polys) {
      const ring = poly[0];
      let x0 = 180,
        x1 = -180,
        y0 = 90,
        y1 = -90;
      for (const [x, y] of ring) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      const a = (x1 - x0) * (y1 - y0);
      if (a > area) ((area = a), (best = [(y0 + y1) / 2, (x0 + x1) / 2]));
    }
    if (best && f.properties?.name) countryPoints.push({ name: f.properties.name, at: best, area });
  }
  return countryPoints;
}
function atlasLabel(at, text, cls) {
  return L.marker(at, {
    pane: 'atlas-labels',
    interactive: false,
    keyboard: false,
    icon: L.divIcon({
      className: 'atlas-label-anchor',
      html: `<span class="atlas-label ${cls}">${esc(text)}</span>`,
      iconSize: [0, 0],
    }),
  });
}
function drawAtlasLabels() {
  clearTimeout(labelTimer);
  labelTimer = setTimeout(() => {
    if (!map || !labelLayer) return;
    labelLayer.clearLayers();
    if (streetLayer && !streetLayer.broken) return;
    const z = map.getZoom(),
      view = map.getBounds().pad(0.15),
      inView = (lat, lon) => view.contains([lat, lon]),
      placeMode = mapUsesPlaces(),
      taken = [];
    // Labels go in priority order and skip any spot already taken, so names never pile up.
    // Sizes are estimated from the text (about 0.6em a character).
    const put = (at, text, cls, size, dx, centre) => {
      const pt = map.latLngToContainerPoint(at),
        w = text.length * size * 0.6,
        x = centre ? pt.x - w / 2 : pt.x + dx,
        r = { x0: x - 3, x1: x + w + 3, y0: pt.y - size, y1: pt.y + size };
      if (taken.some((t) => r.x0 < t.x1 && r.x1 > t.x0 && r.y0 < t.y1 && r.y1 > t.y0)) return;
      taken.push(r);
      atlasLabel(at, text, cls).addTo(labelLayer);
    };
    // Places first inside a city (names beside their numbered pins), most popular first.
    if (placeMode && z >= 12)
      for (const p of mapShown.filter((p) => inView(p.lat, p.lon)).slice(0, 60))
        put(
          [p.lat, p.lon],
          p.name.length > 24 ? p.name.slice(0, 23) + '…' : p.name,
          'place',
          11,
          (popularityRank(p) || 99) <= PIN_NUMBERED ? 19 : 10,
        );
    // Cities from a regional view in, in the guide's own order.
    if (z >= 4 && (z < 11 || !placeMode))
      for (const c of CITIES.filter((c) => inView(c.lat, c.lon)))
        placeMode
          ? put([c.lat, c.lon], c.name, 'city big', 15, 0, true)
          : put([c.lat, c.lon], c.name, 'city', 12, 10);
    // Countries when zoomed out: big ones first, smaller ones as you zoom in.
    if (z <= 6)
      for (const c of [...countryLabelPoints()].sort((a, b) => b.area - a.area))
        if (c.area > 600 / 4 ** (z - 1) && inView(...c.at))
          put(c.at, c.name.toUpperCase(), 'country', 12, 0, true);
  }, 60);
}
