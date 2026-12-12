// Where to stay: a few areas per city (data/stay.json), each with a photo of a place in it, what it
// suits as icon chips, four small meters and one short line, plus a map of where the areas sit
// beside the sights. Sits at the top of the city's Practical tab. A saved stay (S.stays, 15-stay.js)
// is marked on its area. Prefix ws.
const WS_FOR = {
  first: ['star', 'First visit'],
  food: ['food', 'Food'],
  night: ['moon', 'Nights out'],
  quiet: ['sun', 'Quiet'],
  budget: ['coin', 'Good value'],
  family: ['friends', 'Families'],
  shop: ['bag', 'Shopping'],
  luxe: ['heart', 'A treat'],
  nature: ['compass', 'Nature'],
  beach: ['drop', 'Beach'],
  hub: ['train', 'Easy trains'],
  old: ['book', 'Old town'],
  // One area per city is easy on your own: central, lit at night, travellers about (src/solo.js).
  solo: ['solo', 'Good alone'],
};
const WS_METERS = [
  [
    'walk',
    'pin',
    'Sights on foot',
    ['A ride to most sights', 'Some sights on foot', 'Many sights on foot'],
  ],
  ['trains', 'train', 'Trains and buses', ['Few links', 'Good links', 'Links everywhere']],
  ['price', 'coin', 'Price', ['Good value', 'Middling prices', 'Pricier']],
  ['night', 'moon', 'After dark', ['Calm at night', 'Some life at night', 'Lively at night']],
];
let wsMap = null,
  wsLayers = [],
  wsIO = null;

// Which area a saved stay is in: the nearest one whose circle (with a little slack) holds it.
function wsMine(c) {
  const s = S.stays?.[c.id];
  if (!s || !c.stayAreas) return -1;
  let best = -1,
    bestD = Infinity;
  c.stayAreas.areas.forEach((a, i) => {
    const d = hav(s, a) * 1000;
    if (d < Math.max(a.r * 1.6, 700) && d < bestD) {
      best = i;
      bestD = d;
    }
  });
  return best;
}
const wsHotels = (a) => `https://www.google.com/maps/search/hotels/@${a.lat},${a.lon},15z`;

function wsArea(c, a, i, mine) {
  const ph = P[a.photo];
  return `<article class="ws-area${mine ? ' mine' : ''}" id="ws-${c.id}-${i}" data-i="${i}"><div class="ws-photo">${PHOTO[a.photo] ? photoTag(a.photo, '', true, true) : visualTag(a.photo, '', true, true)}<span class="ws-num" aria-hidden="true">${i + 1}</span>${mine ? `<span class="ws-here">${icon('heart')}Your stay</span>` : ''}${ph && !PHOTO[a.photo]?.context ? `<small class="ws-cap">${esc(ph.name)}</small>` : ''}</div><div class="ws-body"><h4><span class="sr-only">Area ${i + 1}: </span>${esc(a.name)}</h4>${a.local ? `<small class="ws-local" lang="${c.local?.lang || ''}">${esc(a.local)}</small>` : ''}<div class="ws-for">${a.for
    .map((k) => `<span class="ws-tag">${icon(WS_FOR[k][0])}${esc(WS_FOR[k][1])}</span>`)
    .join('')}</div><ul class="ws-meters">${WS_METERS.map(
    ([k, ic, label, words]) =>
      `<li title="${esc(words[a[k] - 1])}">${icon(ic)}<span>${esc(label)}</span>${qgMeter(a[k], 3, `${label}: ${words[a[k] - 1]}`)}</li>`,
  ).join(
    '',
  )}</ul><p class="ws-note">${esc(a.note)}</p><div class="ws-acts">${external(wsHotels(a), `${icon('search')}Hotels here`, 'btn light small')}<button type="button" class="btn ghost small ws-pin" data-action="ws-pin" data-id="${c.id}" data-i="${i}" aria-label="Show ${esc(a.name)} on the map">${icon('map')}</button></div></div></article>`;
}

function cityStayAreas(c) {
  const st = c.stayAreas;
  if (!st?.areas?.length) return '';
  const mine = wsMine(c),
    saved = S.stays?.[c.id];
  const credits = [...new Set(st.areas.map((a) => a.photo))]
    .filter((id) => PHOTO[id])
    .map((id) => `<li>${esc(P[id]?.name || id)}: ${photoCredit(id)}</li>`)
    .join('');
  return `<section class="staycard" id="city-stay" aria-labelledby="ws-h-${c.id}"><header class="mn-head"><span class="mn-coin" aria-hidden="true">${icon('pin')}</span><div><h3 id="ws-h-${c.id}">Where to stay</h3><p class="mn-cur">${st.areas.length} areas, each good for something</p></div></header><div class="ws-map" data-city="${c.id}" role="img" aria-label="Map: where the ${st.areas.length} areas sit beside ${esc(c.name)}’s sights"></div><div class="ws-areas">${st.areas
    .map((a, i) => wsArea(c, a, i, i === mine))
    .join(
      '',
    )}</div>${saved ? '' : `<button type="button" class="btn ghost small ws-booked" data-action="edit-stay" data-id="${c.id}">${icon('plus')}Booked? Add your stay</button>`}<details class="soft-fold ws-more"><summary>Sources</summary><p class="mn-fine">Areas, meters and lines are our own short summary, checked ${esc(st.checked || '')}. Look at the exact street before you book.</p><p class="qg-src">${st.sources.map((s) => external(s.url, esc(s.title) + ' ↗')).join(' · ')}</p>${credits ? `<ul class="ws-credits">${credits}</ul>` : ''}</details></section>`;
}

function wsLeave() {
  wsIO?.disconnect();
  wsIO = null;
  wsMap?.remove();
  wsMap = null;
  wsLayers = [];
}
// The map draws itself once the card comes near the screen.
function wsAfterRender() {
  wsLeave();
  if (wsJump) {
    wsJump = false;
    requestAnimationFrame(() => {
      const el = $('#city-stay');
      prOpenFor(el);
      el?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  const el = $('.ws-map[data-city]');
  if (!el || typeof L === 'undefined') return;
  if (!('IntersectionObserver' in window)) return wsDraw(el);
  wsIO = new IntersectionObserver(
    (es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      wsIO.disconnect();
      wsDraw(el);
    },
    { rootMargin: '300px 0px' },
  );
  wsIO.observe(el);
}
function wsDraw(el) {
  const c = C[el.dataset.city];
  if (!c?.stayAreas || !el.isConnected) return;
  wsMap = L.map(el, {
    zoomControl: false,
    attributionControl: true,
    scrollWheelZoom: false,
    dragging: !isMobile(),
    touchZoom: true,
    doubleClickZoom: true,
    keyboard: false,
  });
  wsMap.attributionControl.setPrefix(false);
  if (navigator.onLine)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).addTo(wsMap);
  // The city's best-known sights as small dots, so you can see which area sits near them.
  c.items
    .filter((p) => p.kind === 'see')
    .sort((a, b) => (a.priority || 9) - (b.priority || 9))
    .slice(0, 14)
    .forEach((p) =>
      L.circleMarker([p.lat, p.lon], {
        radius: 4,
        weight: 1.5,
        color: '#fff',
        fillColor: '#2a2724',
        fillOpacity: 0.85,
        interactive: false,
      }).addTo(wsMap),
    );
  const pts = [];
  c.stayAreas.areas.forEach((a, i) => {
    const circle = L.circle([a.lat, a.lon], {
      radius: a.r,
      color: '#c8501f',
      weight: 2,
      fillColor: '#c8501f',
      fillOpacity: 0.14,
    }).addTo(wsMap);
    const pin = L.marker([a.lat, a.lon], {
      keyboard: false,
      title: a.name,
      icon: L.divIcon({
        className: '',
        html: `<span class="ws-mpin">${i + 1}</span>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      }),
    }).addTo(wsMap);
    const go = () => wsFocus(c.id, i, 'tile');
    circle.on('click', go);
    pin.on('click', go);
    wsLayers.push(circle);
    const dy = a.r / 111320,
      dx = dy / Math.cos((a.lat * Math.PI) / 180);
    pts.push([a.lat - dy, a.lon - dx], [a.lat + dy, a.lon + dx]);
  });
  const s = S.stays?.[c.id];
  if (s)
    L.marker([s.lat, s.lon], {
      keyboard: false,
      interactive: false,
      icon: L.divIcon({
        className: '',
        html: `<span class="ws-mine">${icon('heart')}</span>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      }),
    }).addTo(wsMap);
  wsMap.fitBounds(L.latLngBounds(pts), { padding: [18, 18], maxZoom: 15 });
}
// From a pin: bring the area's tile into view. From a tile: light its circle and show the map.
function wsFocus(id, i, to) {
  wsLayers.forEach((l, k) =>
    l.setStyle({ fillOpacity: k === i ? 0.32 : 0.14, weight: k === i ? 3 : 2 }),
  );
  const tile = $(`#ws-${id}-${i}`);
  $$('.ws-area.lit').forEach((x) => x.classList.remove('lit'));
  tile?.classList.add('lit');
  if (to === 'tile' && tile) {
    const row = tile.parentElement;
    row.scrollTo({ left: tile.offsetLeft - row.offsetLeft - 4, behavior: smoothly() });
    if (tile.getBoundingClientRect().top > innerHeight - 80)
      tile.scrollIntoView({ block: 'nearest', behavior: smoothly() });
  } else {
    const a = C[id].stayAreas.areas[i];
    wsMap?.panTo([a.lat, a.lon]);
    const m = $('.ws-map');
    if (m && m.getBoundingClientRect().top < 60)
      m.scrollIntoView({ block: 'center', behavior: smoothly() });
  }
}
// From the trip's Ready to go list: open the city's Practical tab at this card.
let wsJump = false;
function wsJumpTo(id) {
  wsJump = true;
  closeModal();
  const target = '#/city/' + id + '?tab=arrival';
  if (location.hash === target) renderCity(id, 'arrival');
  else location.hash = target;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="ws-pin"], [data-action="ws-jump"]');
  if (!b) return;
  if (b.dataset.action === 'ws-jump') wsJumpTo(b.dataset.id);
  else wsFocus(b.dataset.id, Number(b.dataset.i), 'map');
});
