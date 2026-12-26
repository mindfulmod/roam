// The wedding's sheet: whose, when, where, and the way back, on one page. What it does to the days is
// in src/bigday.js. Every answer is kept at once. Part of the last script (TAP_FILES).

const WG_RIDES = [
  ['bus', 'bus', 'Wedding bus'],
  ['taxi', 'taxi', 'Driver or taxi'],
  ['own', 'car', 'Our own car'],
  ['sleep', 'moon', 'Sleep there'],
];
let wgFound = []; // what the map search gave

// One ordinary taxi takes four.
function wgCars(n) {
  return n < 5
    ? ''
    : n < 9
      ? ` For ${n} of you: two cars or a van.`
      : ` For ${n} of you: a small bus.`;
}
function wgRideSay() {
  const n = wgOn() ? wgHeads() : S.people,
    italy = S.trip.some((id) => C[id].country === 'Italy');
  return {
    '': 'Taxis can be hard to find in the countryside at night. Ask the couple first: there may be a bus.',
    bus: 'Ask when the last one leaves, and where it stops.',
    taxi: `Book it before you fly, for the way there and back.${wgCars(n)}`,
    own: `One of you drinks nothing.${italy ? ' In Italy new drivers may not have any.' : ''}`,
    sleep: 'Take what you need for the night with you.',
  }[S.wed.ride];
}
const wgSpotHtml = () =>
  S.wed.spot
    ? `<p class="tk-spot">${icon('check')}<span>${esc(S.wed.spot.address || S.wed.spot.label)}</span></p>`
    : '';
const WG_FROM = {
  dress: 'https://learnitalianpod.com/2023/03/06/what-to-wear-to-a-wedding-in-italy/',
  meal: 'https://theculturetrip.com/europe/italy/articles/13-tips-to-survive-a-traditional-italian-wedding',
  gift: 'https://www.catsa-acsta.gc.ca/en/what-can-bring/item/wrapped-gifts',
};
// Italy's customs are read from guides; elsewhere only what holds anywhere.
function wgKnowHtml() {
  const italy = S.trip.some((id) => C[id].country === 'Italy'),
    row = (ico, t, say, url) =>
      `<li>${icon(ico)}<span><b>${t}</b><small>${say}</small>${url ? external(url, 'Where that is from ↗') : ''}</span></li>`;
  return `<ul class="wg-know">${
    italy
      ? row(
          'shirt',
          'Dress up, not in white',
          'Cover shoulders and knees in church.',
          WG_FROM.dress,
        ) +
        row(
          'gift',
          'Money in a card is welcome',
          'Common in Italy. If the couple has a list, use it.',
          WG_FROM.meal,
        ) +
        row('food', 'Eat a light lunch', 'Dinner has many courses and ends late.', WG_FROM.meal)
      : row('shirt', 'Ask what people wear', 'White is for the couple in many places.') +
        row('gift', 'Ask if there is a list', 'Money in a card travels best.')
  }${row('plane', 'Fly with the gift unwrapped', 'Security may need to open it.', budgetOrigin()?.country === 'Canada' ? WG_FROM.gift : '')}</ul>`;
}
const wgTimeField = (key, label, hint = '') =>
  `<div class="field"><label for="wg-${key}">${label}</label><input id="wg-${key}" type="time" data-wg="${key}" value="${esc(S.wed[key])}">${hint ? `<small>${hint}</small>` : ''}</div>`;
const wgMeal = (key, label) =>
  `<label class="wg-meal"><input type="checkbox" data-wg-meal="${key}" ${S.wed[key] ? 'checked' : ''}><span>${label}</span></label>${S.wed[key] ? `<div class="field"><input type="time" data-wg="${key}" aria-label="${label}, when" value="${esc(S.wed[key])}"></div>` : ''}`;
const wgLiveHtml = () =>
  `${wgOn() ? wgRoad() : ''}<h3 id="wg-back">How do you get back?</h3><div class="wg-rides" role="radiogroup" aria-labelledby="wg-back">${WG_RIDES.map(([id, ico, t]) => `<label class="chip-radio"><input type="radio" name="wg-ride" value="${id}" ${S.wed.ride === id ? 'checked' : ''}><span>${icon(ico)}${t}</span></label>`).join('')}</div><p class="wg-tip">${icon('info')}<span>${esc(wgRideSay())}</span></p><h3>Around it</h3><div class="wg-meals">${wgMeal('eve', 'Dinner the night before')}${wgMeal('next', 'Brunch the day after')}</div>`;
function wgSheetHtml() {
  const w = S.wed;
  return `<div class="wg-sheet"><h2 tabindex="-1">${icon('rings')} A wedding</h2><div class="field"><label for="wg-name">Whose?</label><input id="wg-name" data-wg="name" maxlength="60" autocomplete="off" placeholder="Anna and Marco" value="${esc(w.name)}"></div><div class="tk-two"><div class="field"><label for="wg-day">Day</label><input id="wg-day" type="date" data-wg="day" min="${tlToday()}" value="${esc(w.day)}"></div>${wgTimeField('at', 'Starts')}</div><div class="field"><label for="wg-where">Where?</label><div class="tk-find"><input id="wg-where" maxlength="160" autocomplete="off" placeholder="Villa, church or address" value="${esc(w.spot?.label || '')}"><button type="button" class="btn light" data-action="wg-find">${icon('search')} Find</button></div><div class="tk-found wg-found" role="status">${wgSpotHtml()}</div></div>${wgTimeField('to', 'You leave around')}<div class="wg-live">${wgLiveHtml()}</div><h3>Good to know</h3>${wgKnowHtml()}<div class="actions"><button type="button" class="btn" data-action="close-modal">Done</button><button type="button" class="btn text" data-action="wg-off">No wedding</button></div></div>`;
}
// Kept, the page behind drawn again, and the part of the sheet that follows from it.
function wgKeep(patch, focus = '') {
  S.wed = cleanWed({ ...S.wed, ...patch, on: true });
  // No dates yet: the wedding gives them.
  if (patch.day && S.wed.day && !S.startDate && !S.hold && S.trip.length) {
    const from = wgStart();
    S.startDate = from < tlToday() ? tlToday() : from;
  }
  wgRedraw();
  const live = $('.wg-live');
  if (!live) return;
  live.innerHTML = wgLiveHtml();
  if (focus) $(`.wg-live ${focus}`)?.focus({ preventScroll: true });
}
function wgRedraw() {
  persist();
  if (location.hash.startsWith('#/trip')) rerenderTrip();
}
async function wgFind() {
  const q = $('#wg-where')?.value.trim(),
    box = $('.wg-found'),
    city = wgOn() ? wgLay().c.id : S.trip[0];
  if (!q || !box) return;
  if (!navigator.onLine) return void (box.textContent = 'The map search needs signal.');
  box.textContent = 'Looking…';
  let rows = null;
  try {
    rows = city ? await photonFind(q, city) : [];
  } catch {
    // Said below.
  }
  if (!box.isConnected) return;
  wgFound = (rows || []).slice(0, 4);
  box.innerHTML = wgFound.length
    ? wgFound
        .map(
          (p, i) =>
            `<button type="button" data-action="wg-spot" data-key="${i}">${icon('pin')}<span><b>${esc(p.label)}</b><small>${esc(p.address)}</small></span></button>`,
        )
        .join('')
    : `<p>${rows ? 'Nothing found. Try the town or the street.' : 'The map search did not answer. Try again in a moment.'}</p>`;
}
// What didn't fit, put right (wgWarn).
function wgPutRight(id) {
  const first = S.trip[0],
    last = S.trip.at(-1),
    trip = dyShared();
  if (id === 'start') {
    const from = wgStart();
    S.startDate = from < tlToday() ? tlToday() : from;
  } else if (id === 'sooner') {
    // The same days as before, and one more in the first city.
    S.days = { ...S.days, [first]: tfDays(first) + 1 };
    S.startDate = tpShift(S.startDate, -1);
    const set = S.agreed[first];
    if (set)
      S.agreed[first] = Object.fromEntries(
        Object.entries(set).map(([n, list]) => [Number(n) + 1, list]),
      );
    feSlide(first, 1);
  } else S.days = { ...S.days, [last]: tfDays(last) + 1 };
  if (id !== 'sooner') persist();
  else {
    chSlid(first, 1);
    if (trip && S.agreed[first]) {
      dyFreeze(first);
      persist();
      dyQueue(trip, first, Object.keys(S.agreed[first]).map(Number));
    }
  }
  rerenderTrip();
  chToast();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="wg-"]'),
    a = b?.dataset.action;
  if (!a || !tapDone) return;
  if (a === 'wg-open') {
    if (!S.wed.on) {
      S.wed = cleanWed({ on: true });
      wgRedraw();
    }
    showModal(wgSheetHtml(), 'A wedding');
    if (b.dataset.id === 'back') $('#wg-back')?.scrollIntoView({ block: 'start' });
  } else if (a === 'wg-fix') wgPutRight(b.dataset.id);
  else if (a === 'wg-find') wgFind();
  else if (a === 'wg-spot' && wgFound[b.dataset.key]) {
    const spot = wgFound[b.dataset.key];
    $('#wg-where').value = spot.label;
    wgKeep({ spot });
    $('.wg-found').innerHTML = wgSpotHtml();
    $('#wg-where').focus({ preventScroll: true });
  } else if (a === 'wg-off') {
    const was = S.wed;
    S.wed = { on: false };
    closeModal('user');
    wgRedraw();
    toast('No wedding now.', {
      label: 'Undo',
      run: () => {
        S.wed = was;
        wgRedraw();
      },
    });
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t.closest?.('.wg-sheet')) return;
  if (t.name === 'wg-ride') wgKeep({ ride: t.value }, `[value="${t.value}"]`);
  else if (t.dataset.wgMeal) {
    const k = t.dataset.wgMeal;
    wgKeep({ [k]: t.checked ? (k === 'eve' ? '19:30' : '11:30') : '' }, `[data-wg-meal="${k}"]`);
  } else if (t.dataset.wg)
    wgKeep({ [t.dataset.wg]: t.value }, t.id ? '' : `[data-wg="${t.dataset.wg}"]`);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.target.id !== 'wg-where') return;
  e.preventDefault();
  wgFind();
});

// The first day that puts you there two nights before, or straight into the later city it is near.
function wgStart() {
  const lay = chLay({ ...S, startDate: S.startDate || S.wed.day }),
    spot = nuPoint(S.wed.spot),
    km = (id) => (spot ? hav(C[id], spot) : 0),
    id = S.trip.reduce((a, b) => (km(b) < km(a) - 5 ? b : a)),
    k = lay.days.findIndex((d) => d.city === id && d.n);
  return tpShift(S.wed.day, -(k + Math.min(k ? 1 : 2, tfDays(id) - 1)));
}
