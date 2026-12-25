// Ride easy: two quiet fears on the way. About a third of people get queasy on boats and winding
// roads, and many hold back from a whale watch, a reef day or the bus over the hills because of it.
// A smaller group is scared of the flight itself. Both feel better with a little knowing ahead:
// how rough this ride usually is, where to sit, and what the odd noises on a plane mean.
//
// - Place sheet: a boat or winding road says how much it usually rocks or bends, how long, and the
//   best seat (rsPlaceHtml). Calm water says so too: that is also good to know.
// - Ready to go: "Queasy rides" when the trip has a boat that can rock or a bendy road, with the
//   pills timing and the steadier way where there is one.
// - Pack list: travel sickness pills or ginger, for those trips.
// - Today: a rough ride today leads in the morning with the seat and the "pill an hour before".
// - The sheet (rsOpen): "Boats and bends" (this trip's rides, then before / on board / feeling it)
//   and "Nervous flyer" (what each noise of a flight is, bumps, what helps). The Airport sheet
//   (src/fly.js) opens the flyer tab.
//
// Data: data/ride.json places {id: {k: sea|road, r: 1-3, m: minutes, s: small fast boat, w: when
// worse, e: a steadier way}}, towns {cityId: {..., how}} for the road into or around a town, and
// sources. Advice follows the NHS and medSask pages (Transderm-V patches left Canada, so the
// pills are the sleepy kind: ask a pharmacist) and the FAA's turbulence page.

const RS_SEA = ['Calm water', 'Can rock', 'Often rough'];
const RS_ROAD = ['Gentle bends', 'Bendy', 'Very bendy'];
const rsWord = (x) => (x.k === 'road' ? RS_ROAD : RS_SEA)[x.r - 1];
const rsIcon = (x) => (x.k === 'road' ? 'bend' : 'ship');
// Where the ride moves least: the middle of a boat low down (NHS), the back of a small fast boat
// (the bow slams), the front of a bus or car looking ahead (NHS).
const rsSeat = (x) =>
  x.k === 'road'
    ? 'Front seats, eyes on the road'
    : x.s
      ? 'Sit near the back: the front bounces most'
      : 'Sit low, in the middle';
const rsMins = (m) => (!m ? '' : m < 60 ? `${m} min` : `${(Math.round(m / 30) / 2).toString()} h`);
const rsHow = (x) => [rsMins(x.m), x.k === 'road' ? 'on the road' : 'on the water'].join(' ');

// Rides of a place or of a town ({id, name, pic, x, town}).
function rsPlace(p) {
  return p?.ride ? { id: p.id, name: p.name, pic: p.id, x: p.ride, city: p.cityId } : null;
}
function rsTown(c) {
  return c?.rideIn
    ? { id: c.id, name: `${c.name}: ${c.rideIn.how}`, x: c.rideIn, city: c.id, town: true }
    : null;
}

// The trip's rides in day order, each once: the day plan's stops, then the roads into towns.
function rsTripRides() {
  if (!S.trip.length || typeof rdDayList !== 'function') return [];
  const out = new Map();
  for (const d of rdDayList()) {
    const t =
      d.to || d.night ? rsTown(d.to || d.night) : !out.has(d.city.id) ? rsTown(d.city) : null;
    if (t && !out.has(t.id)) out.set(t.id, t);
    for (const p of d.items || []) {
      const r = rsPlace(P[p.id] || p);
      if (r && !out.has(r.id)) out.set(r.id, r);
    }
  }
  return [...out.values()];
}
const rsBumpy = (list) => list.filter((r) => r.x.r >= 2);

function rsRow(r) {
  const x = r.x,
    pic = r.pic
      ? `<span class="ez-pic">${photoTag(r.pic, '', true, true)}</span>`
      : `<span class="ez-pic rs-pic" aria-hidden="true">${icon(rsIcon(x))}</span>`,
    tag = `<span class="rs-tag rs-r${x.r}">${icon(rsIcon(x))}${esc(rsWord(x))}${qgMeter(x.r, 3, `${rsWord(x)}: ${x.r} of 3`)}</span>`,
    body = `${pic}<span class="ez-words"><b>${esc(r.name)}</b>${tag}<small>${esc(x.w || rsHow(x))}</small>${x.r >= 2 ? `<small class="ez-way">${icon('arrow')}${esc(rsSeat(x))}</small>` : ''}${x.e && x.r >= 2 ? `<small class="ez-way rs-alt">${icon('route')}Steadier: ${esc(x.e)}</small>` : ''}</span>`;
  return `<li>${r.town ? `<div class="ez-row">${body}</div>` : `<button type="button" class="ez-row" data-action="place" data-id="${r.id}">${body}</button>`}</li>`;
}

const rsList = (rows) =>
  `<ul class="lv-list">${rows
    .map(
      ([i, a, b]) =>
        `<li>${icon(i)}<span><b>${esc(a)}</b>${b ? `<small>${esc(b)}</small>` : ''}</span></li>`,
    )
    .join('')}</ul>`;

let rsTab = 'sea',
  rsFrom = '';

// Place sheet: how this boat or road usually feels, how long, and the seat.
function rsPlaceHtml(p) {
  const x = p?.ride;
  if (!x) return '';
  return `<button type="button" class="ez-place rs-place rs-r${x.r}" data-action="rs-open" data-tab="sea" data-id="${p.id}"><span class="ez-ico" aria-hidden="true">${icon(rsIcon(x))}</span><span><small>${esc(rsWord(x))}${x.m ? ` · ${esc(rsMins(x.m))}` : ''}</small><b>${esc(x.r >= 2 ? rsSeat(x) : x.k === 'road' ? 'Most feel fine' : 'Most feel fine on board')}</b>${x.w ? `<span class="ez-way">${icon('info')}${esc(x.w)}</span>` : ''}</span></button>`;
}

// Ready to go: the trip's boats that rock and bendy roads.
function rsReadyRow() {
  const bumpy = rsBumpy(rsTripRides());
  if (!bumpy.length) return null;
  const top = [...bumpy].sort((a, b) => b.x.r - a.x.r)[0];
  return {
    id: 'ride',
    ico: rsIcon(top.x),
    title: 'Queasy rides',
    short:
      bumpy.length === 1
        ? `${rsShort(top.name)}: ${rsWord(top.x).toLowerCase()}`
        : `${bumpy.length} rides that ${bumpy.every((r) => r.x.k === 'road') ? 'bend' : 'can rock'}`,
    more: `<ul class="ez-rows rs-rows">${bumpy.slice(0, 4).map(rsRow).join('')}</ul><p class="mv-tip">${icon('health')}<span>Pills or ginger in your day bag. Pills work best 30–60 min before</span></p><button class="btn light small" data-action="rs-open" data-tab="sea">${icon('ship')} Ride easy tips</button>`,
  };
}
const rsShort = (name) => (name.length > 22 ? name.split(/[\s,:(]/)[0] : name);

// Pack list: one row when the trip has a ride that rocks or bends.
function rsPackRow() {
  const bumpy = rsBumpy(rsTripRides());
  if (!bumpy.length) return null;
  return {
    id: 'ride',
    ico: 'tummy',
    title: 'Travel sickness pills or ginger',
    why: [...new Set(bumpy.map((r) => C[r.city]?.name).filter(Boolean))],
  };
}

// Today: today's rough ride (or the bendy road into town on a travel day).
function rsTodayHtml(here, d) {
  const list =
    d.to || d.night
      ? [rsTown(d.to || d.night)].filter(Boolean)
      : (d.items || []).map((p) => rsPlace(P[p.id] || p)).filter(Boolean);
  const bumpy = rsBumpy(list);
  if (!bumpy.length) return '';
  return bumpy
    .map(
      (r) =>
        `<button type="button" class="rd-line rs-today" data-action="rs-open" data-tab="sea" data-id="${r.town ? '' : r.id}">${icon(rsIcon(r.x))}<span><b>${esc(rsShort(r.name))}: ${esc(rsWord(r.x).toLowerCase())}</b><small>${esc(rsSeat(r.x))}. Pills 30–60 min before</small></span></button>`,
    )
    .join('');
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="rs-"]');
  if (!b) return;
  if (b.dataset.action === 'rs-open') rsOpen(b.dataset.tab, b.dataset.id || '');
  else if (b.dataset.action === 'rs-tab') {
    rsTab = b.dataset.id;
    $('.rs-sheet').outerHTML = rsSheet();
  }
});
