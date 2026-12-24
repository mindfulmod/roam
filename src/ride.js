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

// "Boats and bends": the rides first, then three short groups in the order you need them.
function rsQueasyHtml(rides) {
  const roadOnly = rides.length && rides.every((r) => r.x.k === 'road'),
    seaOnly = rides.length && rides.every((r) => r.x.k === 'sea');
  const before = rsList([
    ['health', 'Pills: 30–60 min before', 'Most make you sleepy. Ask a pharmacist'],
    ['food', 'Eat light before', 'Nothing heavy or spicy. No alcohol'],
    ['leaf', 'Ginger sweets or tea', 'Helps some people'],
  ]);
  const seat = [
    !roadOnly && ['ship', 'Boat: low, in the middle', 'Small fast boat: near the back'],
    !seaOnly && ['bend', 'Bus or car: up front', 'Facing forward'],
  ].filter(Boolean);
  const on = rsList([
    ...seat,
    ['eye', 'Look far ahead', 'At the horizon, not the waves'],
    ['phone', 'Screens and books away', 'Music or a podcast is fine'],
    ['cloud', 'Fresh air on your face', 'Outside deck, open window'],
  ]);
  const feel = rsList(
    [
      ['eye', 'Close your eyes, breathe slowly', ''],
      ['drop', 'Small sips of water', ''],
      ['walk', 'Once off, walk a little', 'It usually passes soon'],
      S.kids && ['kids', 'Kids: talk, sing, play music', 'Not screens'],
    ].filter(Boolean),
  );
  return `${rides.length ? `<h3 class="dl-h">${icon('route')}On this trip</h3><ul class="ez-rows rs-rows">${rides.map(rsRow).join('')}</ul>` : ''}<h3 class="dl-h">${icon('clock')}Before</h3>${before}<h3 class="dl-h">${icon('ship')}On board</h3>${on}<details class="lv-fold" data-keep="rs-feel"><summary>${icon('tummy')}Feeling queasy?${icon('down')}</summary>${feel}</details>`;
}

// "Nervous flyer": a flight as a road of its noises, then bumps, then what helps.
function rsPlaneHtml() {
  const road = `<ol class="lv-road fl-road rs-flight">${[
    ['plane', 'Take-off', 'Loud engines, a firm push: normal'],
    ['wave', 'A minute up', 'Engines go quieter: climb power turned down'],
    ['sliders', 'Thuds and whirs', 'Wheels folding, wing flaps moving'],
    ['chat', 'Dings', 'The crew calling each other'],
    ['down', 'Landing', 'A roar after touchdown is braking'],
  ]
    .map(([i, a, b]) => `<li>${icon(i)}<b>${esc(a)}</b><small>${esc(b)}</small></li>`)
    .join('')}</ol>`;
  const bumps = `<section class="dl-law rs-bumps" aria-label="Bumps"><ul class="dl-chips"><li>${icon('car')}<span><b>Like a car on gravel</b><small>Planes are built for far more</small></span></li><li>${icon('check')}<span><b>Belt on whenever you sit</b><small>It keeps you safe in sudden bumps</small></span></li></ul></section>`;
  const help = rsList([
    ['pin', 'A seat over the wing', 'Bumps feel smallest there'],
    ['chat', 'Tell the crew you’re nervous', 'They’re used to it, and kind'],
    ['lungs', 'Breathe in 4, out 6', 'A few times, slowly'],
    ['phone', 'Something you know', 'A show or songs, downloaded'],
  ]);
  return `${road}<h3 class="dl-h">${icon('cloud')}Bumps</h3>${bumps}<h3 class="dl-h">${icon('heart')}What helps</h3>${help}`;
}

let rsTab = 'sea',
  rsFrom = '';

function rsSheet() {
  const from = P[rsFrom] ? rsPlace(P[rsFrom]) : null,
    trip = rsTripRides(),
    rides = from ? [from, ...trip.filter((r) => r.id !== from.id)] : trip;
  const tabs = `<div class="fl-tabs" role="group" aria-label="Which worry">${[
    ['sea', 'ship', 'Boats and bends'],
    ['plane', 'plane', 'Nervous flyer'],
  ]
    .map(
      ([k, i, t]) =>
        `<button type="button" data-action="rs-tab" data-id="${k}" aria-pressed="${rsTab === k}"${rsTab === k ? ' class="on"' : ''}>${icon(i)}<span>${esc(t)}</span></button>`,
    )
    .join('')}</div>`;
  const calm =
    rsTab === 'plane'
      ? 'Flying is the safest way to travel. Feeling nervous is common.'
      : 'Many people get queasy. A few small things help a lot.';
  const srcs = (typeof RIDE_SRC !== 'undefined' ? RIDE_SRC : []).map((s) =>
    external(s.url, esc(s.title) + ' ↗'),
  );
  return `<div class="fl-sheet rs-sheet"><h2>Ride easy</h2>${tabs}<p class="fl-calm">${icon('friends')}${calm}</p>${rsTab === 'plane' ? rsPlaneHtml() : rsQueasyHtml(rides)}<p class="pk-foot">${['Usual conditions; the sea changes day to day. Not medical advice', ...srcs].join(' · ')}</p></div>`;
}

// tab 'sea' | 'plane'; from: a place id to put first.
function rsOpen(tab = 'sea', from = '') {
  rsTab = tab === 'plane' ? 'plane' : 'sea';
  rsFrom = from;
  showModal(rsSheet(), 'Ride easy');
}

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
