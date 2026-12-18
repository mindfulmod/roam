// Gentle days: travelling with little ones or with older parents. The worries are the same few:
// too much in a day, nowhere to sit, a nap or a rest that never comes, a long walk to the gate,
// and not knowing which sights suit the family. Surveys of older travellers put physical limits
// first among what keeps them home (AARP travel research 2025: mobility and stamina); parents of
// young kids name keeping them happy and finding a rest (see src/kids.js for the sources).
//
// What this adds, on top of With kids (src/kids.js) and Easy on the legs (src/legs.js):
// - "Older or slower walkers" (S.gentle): a trip setting and a switch on the legs card. The plan
//   keeps two things a day and two hours less (06-trip.js citySchedule), and Go easy on my legs
//   turns on (rides past 10 min on foot).
// - A rest after lunch in the day plan, between the morning and afternoon stops, when little ones
//   (under 6) or slower walkers are along: back to the stay, or a sit-down near the stops.
// - Today: the same rest, leading around midday.
// - Kids along: "Kids like it" on the city's kid sights in the day plan and the place sheet.
// - Ready to go: "Help at the airport" (free wheelchair or a ride to the gate, asked 48 h ahead).
// - Pack: shoes already walked in, and a cushion for long rides.

const GN_REST = '1–3 pm';
const GN_PACE = 'Gentle days: two things, a rest after lunch, rides past 10 min on foot';

// Does this trip want a rest after lunch: little ones or slower walkers along.
function gnRestDay() {
  return S.kids === 'small' || Boolean(S.gentle);
}

// Trip settings and the legs card both set it; on also turns on Go easy on my legs.
function gnSet(on) {
  S.gentle = Boolean(on);
  if (on && typeof ezSetEasy === 'function') ezSetEasy(true);
  persist();
}

// On the legs card, when the city is on the trip: one pill, pressed when slower walkers are along.
function gnSetHtml(c) {
  if (!S.trip.includes(c.id)) return '';
  return `<div class="kd-along gn-along" role="group" aria-label="Slower walkers on this trip"><span>${icon('calendar')}Older parents or slower walkers?</span><button type="button" class="kd-set gn-set" data-action="gn-set" aria-pressed="${Boolean(S.gentle)}">Plan gentle days</button></div>`;
}

// The rest between the morning and the afternoon. Back to the stay when it is on file; a
// sit-down near the stops when one of our places is close (src/legs.js ezRestPick).
function gnRestHtml(c, items) {
  if (!gnRestDay() || !items || items.length < 2) return '';
  const stay = S.stays[c.id],
    pick = typeof ezRestPick === 'function' ? ezRestPick(c, items) : null,
    nap = S.kids === 'small' ? ' · a nap for little ones' : '';
  const place = pick
    ? `<button type="button" class="ez-rest gn-spot" data-action="place" data-id="${pick.p.id}"><span class="ez-rpic" aria-hidden="true">${photoTag(pick.p.id, '', true, true)}</span><span><small>${icon('bench')}Or sit down nearby</small><b>${esc(pick.p.name)}</b><small>About ${pick.min} min from ${esc(pick.near.name)}</small></span></button>`
    : '';
  return `<div class="gn-rest" role="note"><span class="gn-badge" aria-hidden="true">${icon('moon')}</span><span class="gn-words"><b>Rest after lunch</b><small>${GN_REST} · ${stay ? `back to ${esc(stay.label)}` : 'back to your stay'}${nap}</small></span></div>${place}`;
}

// Today, around midday: the same rest, with the way back to the stay.
function gnTodayHtml(c, d) {
  if (!gnRestDay() || d.to || !(d.items || []).length) return '';
  const stay = S.stays[c.id];
  return `<div class="gn-today"><p class="rd-line gn-line">${icon('moon')}<span><b>Rest after lunch</b> · ${GN_REST}${S.kids === 'small' ? ' · little ones nap' : ''}</span></p>${stay ? `<button type="button" class="btn light small" data-action="rd-stay" data-id="${c.id}">${icon('home')} Back to my stay</button>` : ''}</div>`;
}
function gnTodayNow() {
  const h = new Date().getHours();
  return h >= 11 && h < 15;
}

// Kids along: is this one of the city's sights kids enjoy (data/kids.json places).
function gnKidPlace(p) {
  if (!S.kids || !p) return false;
  const c = C[p.cityId];
  return Boolean(c?.kids?.places?.includes(p.id));
}
function gnKidPill(p) {
  return gnKidPlace(p) ? `<span class="pill gn-kid">${icon('kids')}Kids like it</span>` : '';
}
function gnPlaceHtml(p) {
  return gnKidPlace(p)
    ? `<p class="gn-kidline">${icon('kids')}<span><b>Good with kids</b><small>One of our picks for little ones here</small></span></p>`
    : '';
}

// Ready to go (src/ready.js): help at the airport, when slower walkers are along.
function gnReadyRow() {
  if (!S.gentle) return null;
  return {
    id: 'assist',
    ico: 'plane',
    title: 'Help at the airport',
    short: 'Free · ask 48 h before you fly',
    more: `<p>A wheelchair or a ride to the gate, help through security, boarding first. It’s free.</p><p>Ask the airline when you book, at the latest 48 hours before. Bringing a walker or chair? Tell them too.</p><p>${external('https://otc-cta.gc.ca/eng/publication/accessible-travel-all-everywhere', 'Planning ahead, otc-cta.gc.ca ↗')}</p>`,
  };
}

// The packing list (src/pack.js): two things that make long days kinder on older legs.
function gnPackRows() {
  if (!S.gentle) return [];
  return [
    { id: 'gn-shoes', ico: 'shoe', title: 'Shoes they’ve already walked in', why: [] },
    { id: 'gn-cushion', ico: 'bench', title: 'A small cushion for long rides', why: [] },
  ];
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="gn-set"]');
  if (!b) return;
  gnSet(!S.gentle);
  for (const x of $$('.gn-set')) x.setAttribute('aria-pressed', String(S.gentle));
  // The legs switch beside it turns on with it.
  if (S.gentle)
    for (const x of $$('.ez-easy')) {
      x.setAttribute('aria-pressed', 'true');
      const s = x.querySelector('small');
      if (s) s.textContent = 'On: a ride past 10 min on foot';
    }
  toast(
    S.gentle
      ? 'Gentle days in your plan, with a rest after lunch.'
      : 'Days back to your usual pace.',
  );
});
