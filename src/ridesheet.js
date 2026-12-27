// The Ride easy sheet: motion sickness and nervous flyers (rs-open). Its row and place words are in
// src/ride.js.
// Part of the last script (TAP_FILES in scripts/app-files.mjs).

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
      S.kids && S.kids !== 'teen' && ['kids', 'Kids: talk, sing, play music', 'Not screens'],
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
