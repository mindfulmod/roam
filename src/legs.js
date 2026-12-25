// Easy on the legs: the worry of tired legs, a parent who can't do many stairs, a stroller, a
// stick or a chair. The questions are always the same: is the city steep, is it cobbled, do the
// stations have lifts, which sights are a real climb, and is there an easier way up.
//
// - Practical tab (Day to day): the card (id qg-legs). Three tags (hills, underfoot, lifts), the
//   easier ways around, where to sit, how to get help, then the city's sights by effort: the steep
//   ones with their easier way, and the ones that are easy on the legs.
// - Place sheet: a sight with a known climb says so, with its easier way (ezPlaceHtml).
// - Today: about how far on foot between today's stops and which stop is a climb (ezTodayHtml).
// - Today and the day plan: a place to sit near the middle of a heavy day's stops (ezRestHtml).
// - "Go easy on my legs" (localStorage tr-legs-easy): Today's legs switch to a ride past 10 min
//   on foot instead of 20 (around.js mvLeg), and the walking line shows every morning.
//
// Data: data/legs.json cities{id:{hills 0-2, ground 0-2, lift? 0-3, lw?, easy:[[icon, words]],
// rest?, help?, bags?, src?}} as c.legs (CITY_DETAIL); places{id:[climb 0-2, what, easier?]} as
// p.legs (MORE_ITEM). Our own short summary; station figures from the operators (sources on card).

const EZ_CHECKED = 'Dec 2026';
const EZ_KEY = 'tr-legs-easy';
const EZ_HILLS = ['Flat', 'Some hills', 'Steep hills'];
const EZ_GROUND = ['Smooth', 'Some gravel or cobbles', 'Cobbles and steps'];
const EZ_CLIMB = ['Easy on the legs', 'Some steps or slope', 'A real climb'];
const EZ_MORE = { bench: 'Where to sit', friends: 'Asking for help', bag: 'Bags' };
// On foot past this many minutes, a leg between stops becomes a ride when going easy.
const EZ_WALK_MAX = 10;
const EZ_UP_MAX = 4; // the same when the stop is a real climb

function ezEasy() {
  try {
    return localStorage.getItem(EZ_KEY) === '1';
  } catch {
    return false;
  }
}
function ezSetEasy(on) {
  try {
    if (on) localStorage.setItem(EZ_KEY, '1');
    else localStorage.removeItem(EZ_KEY);
  } catch {
    /* private mode: the switch lasts this visit only */
  }
}

// How a wheelchair gets into a place: 2 no steps, 1 partly, 0 steps only, null not known. The
// sight's own page (data/chair.json) wins over what mappers say (data/access.json).
const whLevel = (p) => p?.chair?.level ?? p?.step?.[0] ?? null;

// The city's sights that have a climb on record, steepest first, then by rank.
function ezPlaces(c) {
  return c.items
    .map((x) => P[x.id])
    .filter((p) => p?.legs)
    .sort((a, b) => b.legs[0] - a.legs[0] || (a.priority || 9) - (b.priority || 9));
}

function ezSwitch(extra = '') {
  const on = ezEasy();
  return `<button type="button" class="ez-easy${extra}" data-action="ez-easy" aria-pressed="${on}">${icon('walk')}<span><b>Go easy on my legs</b><small>${on ? 'On: a ride past 10 min on foot' : 'Shorter walks between stops'}</small></span><i class="ez-knob" aria-hidden="true"></i></button>`;
}

function ezRow(p) {
  const [climb, what, easier] = p.legs;
  return `<li><button type="button" class="ez-row ez-c${climb}" data-action="place" data-id="${p.id}"><span class="ez-pic">${photoTag(p.id, '', true, true)}</span><span class="ez-words"><b>${esc(p.name)}</b><small>${esc(what)}</small>${easier ? `<small class="ez-way">${icon('arrow')}${esc(easier)}</small>` : ''}</span></button></li>`;
}

// The card on the Practical tab.
function legsHtml(c) {
  const g = c.legs;
  if (!g) return '';
  const all = ezPlaces(c),
    hard = all.filter((p) => p.legs[0] === 2),
    some = all.filter((p) => p.legs[0] === 1),
    easy = all.filter((p) => p.legs[0] === 0);
  const tags = [
    `<li class="en-tag ez-h${g.hills}">${icon('stairs')}<small>Hills</small><b>${EZ_HILLS[g.hills]}</b>${qgMeter(g.hills + 1, 3, `Hills: ${EZ_HILLS[g.hills]}`)}</li>`,
    `<li class="en-tag">${icon('shoe')}<small>Underfoot</small><b>${EZ_GROUND[g.ground]}</b>${qgMeter(g.ground + 1, 3, `Underfoot: ${EZ_GROUND[g.ground]}`)}</li>`,
    'lift' in g
      ? `<li class="en-tag">${icon('lift')}<small>Lifts</small><b>${esc(g.lw)}</b>${qgMeter(g.lift + 1, 4, `Step-free stations: ${g.lift + 1} of 4`)}</li>`
      : '',
  ].join('');
  const tip = ([ic, w]) => `<p class="mv-tip">${icon(ic)}<span>${esc(w)}</span></p>`,
    tips = g.easy.map(tip).join(''),
    // Sitting down, asking for help and bags: one fold, its icons on the bar.
    more = [
      g.rest && ['bench', g.rest],
      g.help && ['friends', g.help],
      g.bags && ['bag', g.bags],
    ].filter(Boolean),
    moreHtml = more.length
      ? `<details class="help-fold ez-more"><summary>${icon(more[0][0])}<span>${more.map(([ic]) => EZ_MORE[ic]).join(', ')}</span>${icon('down')}</summary><div class="help-body">${more.map(tip).join('')}</div></details>`
      : '';
  const group = (list, title, open) =>
    list.length
      ? `<details class="help-fold ez-fold"${open ? ' open' : ''}><summary>${icon(title[0])}<span>${esc(title[1])} (${list.length})</span>${icon('down')}</summary><ul class="ez-rows">${list.map(ezRow).join('')}</ul></details>`
      : '';
  const srcs = g.src || [];
  return `<section class="legscard" id="qg-legs" aria-labelledby="ez-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('stairs')}</span><div><h3 id="ez-h-${c.id}">Easy on the legs</h3><p>Hills, steps and lifts</p></div></header><ul class="en-tiles ez-tags">${tags}</ul>${ezSwitch()}${gnSetHtml(c)}${whSetHtml(c)}${whCityHtml(c)}<h4 class="mv-sub">Easier ways</h4>${tips}${moreHtml}${hard.length || some.length || easy.length ? `<h4 class="mv-sub">Sights by effort</h4>` : ''}${group(hard, ['stairs', 'A real climb'], true)}${group(some, ['walk', 'Some steps or slope'])}${group(easy, ['check', 'Easy on the legs'])}${wcLegsHtml(c)}<p class="mv-fine">${[`Our own short summary, checked ${EZ_CHECKED}. Lifts break: check the day you go`, ...srcs.map((s) => external(s.url, esc(s.title) + ' ↗'))].join(' · ')}</p></section>`;
}

// The tile's one fact on the Practical board.
function ezFact(c) {
  const g = c.legs;
  if (!g) return '';
  const lift = !('lift' in g)
    ? ''
    : g.lift >= 2
      ? 'lifts at most stations'
      : 'stairs at many stations';
  return [EZ_HILLS[g.hills], lift].filter(Boolean).join(' · ');
}

// Place sheet: how much climbing, and the easier way.
function ezPlaceHtml(p) {
  if (!p?.legs) return '';
  const [climb, what, easier] = p.legs;
  return `<div class="ez-place ez-c${climb}"><span class="ez-ico" aria-hidden="true">${icon(climb ? 'stairs' : 'walk')}</span><span><small>${EZ_CLIMB[climb]}</small><b>${esc(what)}</b>${easier ? `<span class="ez-way">${icon('arrow')}${esc(easier)}</span>` : ''}</span></div>`;
}

// The easier way up to a climb, for Next up when going easy ("Bus 737 stops at the castle gate").
const ezUp = (p) => (ezEasy() && P[p?.id]?.legs?.[0] === 2 && P[p.id].legs[2]) || '';

// Today: about how far on foot between the stops (from the stay when it is on the map), and the
// stop that is a climb. '' when there is little to say.
function ezWalk(c, items) {
  const st = S.stays[c.id];
  let prev = st && Number.isFinite(st.lat) ? st : null,
    km = 0;
  for (const p of items) {
    if (prev && Number.isFinite(prev.lat) && Number.isFinite(p.lat)) {
      const l = mvLeg(prev, p, c);
      if (l.by === 'walk') km += hav(prev, p) * 1.25;
    }
    prev = p;
  }
  return km;
}
// Leading, it says only what today asks; the switch itself waits in More.
function ezTodayHtml(c, items) {
  if (!items?.length) return '';
  // With a wheelchair the way in and the ride matter, not the climb (src/chair.js).
  if (S.chair) return '';
  const km = ezWalk(c, items),
    climbs = items.filter((p) => P[p.id]?.legs?.[0] === 2).map((p) => P[p.id]),
    easy = ezEasy();
  if (!climbs.length && km < 2 && !easy) return '';
  const k = km < 1 ? 'Under 1 km' : `About ${Math.round(km)} km`;
  const lines = climbs
    .map(
      (p) =>
        `<button type="button" class="rd-line ez-climb" data-action="place" data-id="${p.id}">${icon('stairs')}<span><b>${esc(p.name)}</b><small>${EZ_CLIMB[2]}</small>${p.legs[2] ? `<small class="ez-way">${icon('arrow')}${esc(p.legs[2])}</small>` : ''}</span></button>`,
    )
    .join('');
  const walk =
    km >= 1 || easy
      ? `<p class="rd-line ez-walk">${icon('walk')}<span>${k} on foot between stops${easy ? ' · going easy' : ''}</span></p>`
      : '';
  return `<div class="ez-today">${walk}${lines}${ezRestHtml(c, items, !climbs.length)}</div>`;
}
// Should Today lead with it: a climb or a long walk in the morning, or every morning when going easy.
function ezTodayNow(c, items, am) {
  if (!am || !items?.length) return false;
  return ezEasy() || items.some((p) => P[p.id]?.legs?.[0] === 2) || ezWalk(c, items) >= 5;
}

// A place to sit along the day: a café, sweets, a garden or a quiet hall near the middle of the
// day's stops (the same "rest" places What now? offers), within a short walk. Shown only when the
// day asks a lot of the legs: going easy, a real climb, or about 4 km on foot.
const EZ_REST_KM = 0.8;
function ezHeavy(c, items) {
  if (S.chair) return false; // a seat is not what is missing
  return ezEasy() || items.some((p) => P[p.id]?.legs?.[0] === 2) || ezWalk(c, items) >= 4;
}
function ezRestPick(c, items) {
  if (!items || items.length < 2 || typeof nnFits !== 'function') return null;
  const ids = new Set(items.map((p) => p.id)),
    m = Math.floor((items.length - 1) / 2),
    a = items[m],
    b = items[m + 1],
    mid = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 };
  if (![a.lat, b.lat, a.lon, b.lon].every(Number.isFinite)) return null;
  let best = null,
    bestKm = EZ_REST_KM;
  for (const x of c.items) {
    const p = P[x.id];
    if (!p || ids.has(p.id) || !Number.isFinite(p.lat) || !nnFits(p, 'rest', false)) continue;
    const km = hav(mid, p);
    if (km < bestKm) ((best = p), (bestKm = km));
  }
  if (!best) return null;
  const near = hav(a, best) <= hav(b, best) ? a : b;
  return { p: best, near, min: nnWalk(hav(near, best)) };
}
const ezCafes = (p) => `https://www.google.com/maps/search/cafe/@${p.lat},${p.lon},17z`;
function ezRestHtml(c, items, named = false) {
  if (!items?.length || items.length < 2 || !ezHeavy(c, items)) return '';
  const r = ezRestPick(c, items);
  if (r)
    return `<button type="button" class="ez-rest" data-action="place" data-id="${r.p.id}"><span class="ez-rpic" aria-hidden="true">${photoTag(r.p.id, '', true, true)}</span><span><small>${icon('bench')}A sit-down on the way</small><b>${esc(r.p.name)}</b><small>About ${r.min} min from ${esc(r.near.name)}</small></span></button>`;
  // None of our places is close: a short pause after the middle stop, cafés there in Maps.
  const at = items[Math.floor((items.length - 1) / 2)];
  if (!Number.isFinite(at?.lat)) return '';
  return `<a class="ez-rest" href="${esc(ezCafes(at))}" target="_blank" rel="noopener noreferrer"><span class="ez-rpic ez-bench" aria-hidden="true">${icon('bench')}</span><span><small>A sit-down on the way</small><b>Cafés nearby ↗</b>${named ? `<small>After ${esc(at.name)}</small>` : ''}</span></a>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="ez-easy"]');
  if (!b) return;
  const on = !ezEasy();
  ezSetEasy(on);
  $$('.ez-easy').forEach((x) => {
    x.setAttribute('aria-pressed', String(on));
    x.querySelector('small').textContent = on
      ? 'On: a ride past 10 min on foot'
      : 'Shorter walks between stops';
  });
  toast(on ? 'Going easy: rides sooner between stops' : 'Back to usual walking');
  // Today's legs and walking line change with it.
  if (b.closest('.rd-today')) {
    const y = scrollY;
    route();
    scrollTo(0, y);
  }
});
