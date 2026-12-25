// A city's whole year in one drawing, on its cover under the drawn skyline: a road over twelve months
// that you ride along with a finger. The road climbs in the months a trip costs more, the ground under
// it takes the colour of the usual heat, people stand beside it when it is busy, light falls on the
// best months, and it rains, snows or flies a flag where it does. The month you stop at is the month
// the whole app counts with (setMonth in src/budget.js), so the skyline, the prices, the festivals and
// the Practical board all follow.
//
// Served in the same file as the skyline, which only city pages fetch.
//
// A real range input lies under the drawing for keyboards and screen readers; fingers and the mouse
// are read here, because a phone only lets you drag a range by its small handle.

const YR_W = 30, // one month's width in the drawing
  YR_TOP = 42, // the road in the dearest month
  YR_HILL = 24, // how far down it goes in the cheapest
  YR_FOOT = 94; // where people stand
const YR_BUSY = { L: 'Quiet', S: 'Moderate', H: 'Busy', P: 'Very busy' };
const YR_CROWD = { L: 1, S: 2, H: 3, P: 4 };

// What each month brings: price, crowds, weather, festivals.
function yrMonths(c) {
  const o = budgetOrigin(),
    w = c.climate,
    cost = o ? cityYear(c) : null,
    est = cost?.map((y) => y.est),
    lo = est && Math.min(...est),
    hi = est && Math.max(...est),
    // Hills are as high as the difference is big: a quarter dearer is a full climb.
    rise = est ? YR_HILL * Math.min(1, (hi - lo) / lo / 0.25) : 0;
  return MONTHS.map((_, i) => {
    const m = i + 1,
      mean = w ? (w.hi[i] + w.lo[i]) / 2 : 15,
      snow = w && mean <= 1 && w.wet[i] >= 4,
      wet = w ? w.wet[i] : 0,
      rain = !w || snow ? 0 : wet >= 14 || (wet >= 9 && w.mm[i] >= 170) ? 3 : wet >= 10 ? 1 : 0;
    return {
      m,
      est: est?.[i],
      cheap: est && hi > lo && est[i] === lo,
      y: YR_TOP + YR_HILL / 2 + (est && hi > lo ? rise * (0.5 - (est[i] - lo) / (hi - lo)) : 0),
      busy: seasonOf(c, m) || 'S',
      best: c.bestMonths.includes(m),
      hi: w?.hi[i],
      lo: w?.lo[i],
      wet,
      snow,
      rain,
      // Short festivals first: one that lasts all summer is no reason to pick a month.
      events: eventsIn(c, m).sort((a, b) => a.months.length - b.months.length),
    };
  });
}
// The colour of the ground: 0 freezing to 6 very hot, by the usual high.
const yrHeat = (hi) => (hi == null ? 3 : [2, 9, 16, 23, 29, 34].findIndex((t) => hi <= t) + 1 || 7);

const yrX = (i) => i * YR_W + YR_W / 2;
// The road's height at any point between two months. Its curve is drawn with the same smooth step.
function yrRoadY(ys, at) {
  const i = Math.max(0, Math.min(10, Math.floor(at))),
    t = Math.max(0, Math.min(1, at - i));
  return ys[i] + (ys[i + 1] - ys[i]) * t * t * (3 - 2 * t);
}
const yrPerson = (x) =>
  `<circle cx="${x}" cy="${YR_FOOT - 11.6}" r="2.1"/><path d="M${x - 2.4} ${YR_FOOT}v-6a2.4 2.4 0 0 1 4.8 0v6Z"/>`;
function yrDrawing(c, year, m) {
  const ys = year.map((y) => y.y),
    line =
      `M0 ${ys[0]}H${yrX(0)}` +
      ys
        .slice(1)
        .map((y, i) => `C${yrX(i) + 10} ${ys[i]} ${yrX(i) + 20} ${y} ${yrX(i + 1)} ${y}`)
        .join('') +
      `H${12 * YR_W}`;
  // Best months next to each other share one patch of light, with one sun.
  const runs = [];
  for (const y of year.filter((y) => y.best)) {
    const run = runs.at(-1);
    if (run && run[1] === y.m - 1) run[1] = y.m;
    else runs.push([y.m, y.m]);
  }
  const light = runs
    .map(([a, b]) => {
      const x = (a - 1) * YR_W,
        w = (b - a + 1) * YR_W,
        mid = x + w / 2;
      return `<rect class="yr-light" x="${x + 1}" width="${w - 2}" height="80" rx="9"/><circle class="yr-sun" cx="${mid}" cy="11" r="6.5"/><path class="yr-slit" d="M${mid - 7} 12.6h14M${mid - 7} 15.4h14"/>`;
    })
    .join('');
  const sky = year
    .map((y) => {
      const x = yrX(y.m - 1);
      if (y.snow)
        return `<g class="yr-snow">${[
          [-7, 24],
          [0, 29],
          [7, 23],
          [-3, 34],
          [6, 32],
        ]
          .map(([a, b]) => `<circle cx="${x + a}" cy="${b}" r="1.3"/>`)
          .join('')}</g>`;
      if (!y.rain) return '';
      return `<path class="yr-rain" d="${(y.rain === 3 ? [-8, -2, 4, 10] : [0, 6])
        .map((a, i) => `M${x + a} ${i % 2 ? 25 : 22}l-2.6 7`)
        .join('')}"/>`;
    })
    .join('');
  const flags = year
    .filter((y) => y.events[0]?.months.length <= 2)
    .map((y) => {
      const x = yrX(y.m - 1) + 9,
        foot = yrRoadY(ys, y.m - 1 + 0.3);
      return `<path class="yr-pole" d="M${x} ${foot.toFixed(1)}v-21"/><path class="yr-flag" d="M${x} ${(foot - 21).toFixed(1)}l-11 3.6l11 3.6Z"/>`;
    })
    .join('');
  const people = year
    .map((y) => {
      const n = YR_CROWD[y.busy];
      return Array.from({ length: n }, (_, i) =>
        yrPerson(yrX(y.m - 1) + (i - (n - 1) / 2) * 6),
      ).join('');
    })
    .join('');
  return `<svg class="yr-draw" viewBox="0 0 ${12 * YR_W} 100" aria-hidden="true" focusable="false"><defs><linearGradient id="yr-heat-${c.id}">${year
    .map(
      (y) =>
        `<stop offset="${(((y.m - 0.5) / 12) * 100).toFixed(1)}%" style="stop-color:var(--yr-t${yrHeat(y.hi)})"/>`,
    )
    .join(
      '',
    )}</linearGradient></defs>${light}<path d="${line}V100H0Z" fill="url(#yr-heat-${c.id})"/>${flags}<path class="yr-lane" d="${line}"/><path class="yr-dash" d="${line}"/><g class="yr-people">${people}</g>${sky}<g class="yr-bike" style="${yrBikeAt(year, m - 1)}"><g class="yr-lean"><g class="yr-face">${YR_BIKE}</g></g></g></svg>`;
}
// Two on a tandem, wheels on the road at 0,0.
const YR_BIKE = `<g class="yr-wheels"><circle cx="-9" cy="-4.4" r="4"/><circle cx="9" cy="-4.4" r="4"/><path d="M-9 -4.4L-5 -10.5H5.5L9 -4.4M-5 -10.5L-1 -4.4H4L5.5 -10.5M-9 -4.4H4M5.5 -10.5L7 -13H9"/></g><g class="yr-riders"><path d="M-5 -11.5L-2.4 -17L2 -13.4M2.6 -11.5L5 -17L8.4 -13.4"/><circle cx="-1.4" cy="-20.6" r="2.5"/><circle cx="6" cy="-20.6" r="2.5"/></g>`;

const yrWord = (c, m) => citySeason(c, m)?.word || '';
const yrDays = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
function yrWeather(c, y) {
  const d = wxMonth(c, y.m);
  // A storm season says the most, and alone ("Typhoon peak", not "Hot · rainy season · typhoon peak").
  if (wxAny(d)) {
    const say = wxSay(c, new Set([y.m]));
    return d.storm
      ? say
          .split(' · ')
          .at(-1)
          .replace(/^./, (x) => x.toUpperCase())
      : say;
  }
  if (y.snow) return `${yrDays(y.wet)} of snow or rain`;
  return y.wet <= 3 ? 'Dry' : `${yrDays(y.wet)} of rain`;
}
// The month's festival, with its days when they are known and short enough to say.
function yrFest(c, y) {
  const e = y.events[0];
  if (!e) return '';
  const next = hdFestNext(c, e),
    when = /^\d.*\d$/.test(next) ? next.replace(/ \d{4}$/, '') : e.when.length <= 12 ? e.when : '',
    more = y.events.length - 1;
  return `<a class="yr-fest" href="#/city/${c.id}?tab=arrival&card=events"><svg viewBox="0 0 16 18" aria-hidden="true"><path class="yr-pole" d="M3 17V1.5"/><path class="yr-flag" d="M3 2l11 4l-11 4Z"/></svg><b>${esc(e.name)}</b>${when || more ? `<small>${esc([when, more && `+${more}`].filter(Boolean).join(' · '))}</small>` : ''}</a>`;
}
function yrHead(c, year, m) {
  const word = yrWord(c, m);
  return `<strong>${MONTHS_LONG[m - 1]}</strong>${year[m - 1].best ? `<em>${icon('sun')} Best time</em>` : ''}${budgetMonth() ? '<button class="inline-link" data-action="bud-month-pick" data-id="0">Any time</button>' : ''}<div class="yr-line">${word ? `<span>${word}</span>` : ''}${yrFest(c, year[m - 1])}</div>`;
}
function yrFacts(c, year, m) {
  const y = year[m - 1],
    n = YR_CROWD[y.busy],
    fact = (ico, big, small) =>
      `<li><span class="yr-ico" aria-hidden="true">${ico}</span><b>${big}</b><small>${small}</small></li>`;
  return [
    y.hi != null &&
      fact(
        `<i class="yr-dot" style="background:var(--yr-t${yrHeat(y.hi)})"></i>`,
        `${Math.round(y.hi)}°<span class="yr-lo"> / ${Math.round(y.lo)}°</span>`,
        esc(yrWeather(c, y)),
      ),
    fact(
      `<svg class="yr-people" viewBox="0 ${YR_FOOT - 14} 24 14">${Array.from({ length: 4 }, (_, i) => `<g${i < n ? '' : ' class="off"'}>${yrPerson(3 + i * 6)}</g>`).join('')}</svg>`,
      YR_BUSY[y.busy],
      'Crowds',
    ),
    y.est != null &&
      fact(
        icon('wallet'),
        `≈ ${cash(y.est)}`,
        y.cheap ? 'Lowest price' : yrDays(S.days[c.id] || c.days),
      ),
  ]
    .filter(Boolean)
    .join('');
}
// The same, in one breath, for a screen reader on the slider.
function yrSay(c, year, m) {
  const y = year[m - 1];
  return [
    MONTHS_LONG[m - 1],
    yrWord(c, m).toLowerCase(),
    y.best && 'one of the best months',
    `${YR_BUSY[y.busy].toLowerCase()}`,
    y.hi != null && `highs about ${Math.round(y.hi)}°, ${yrWeather(c, y).toLowerCase()}`,
    y.est != null && `about ${cash(y.est)}${y.cheap ? ', the lowest price' : ''}`,
    y.events[0]?.name,
  ]
    .filter(Boolean)
    .join(', ');
}
const yrSig = (year) => year.map((y) => y.est).join();
// low: standing on its own card further down, on a day you are in the city.
function yearHtml(c, low = false) {
  const year = yrMonths(c),
    m = skyMonth(c);
  // A long warning ("Very hot · typhoon peak") takes two lines; then every month keeps room for two.
  const two = year.some((y) => y.hi != null && yrWeather(c, y).length > 19);
  return `<section class="yr${low ? ' low' : ''}${two ? ' two' : ''}" data-id="${c.id}" data-m="${m}" data-sig="${yrSig(year)}" aria-label="${esc(c.name)} through the year"><div class="yr-head">${yrHead(c, year, m)}</div>${citySkyline(c, m)}<div class="yr-road">${yrDrawing(c, year, m)}<div class="yr-letters" aria-hidden="true">${MONTHS.map((t, i) => `<span${i === m - 1 ? ' class="on"' : ''}>${i === m - 1 ? t : t[0]}</span>`).join('')}</div><input class="yr-range" type="range" min="1" max="12" step="1" value="${m}" aria-label="Month" aria-valuetext="${esc(yrSay(c, year, m))}"></div><ul class="yr-facts">${yrFacts(c, year, m)}</ul></section>`;
}
// Where the bike is and how it leans, `at` counted from 0 (January) with parts of a month.
function yrBikeAt(year, at) {
  const ys = year.map((y) => y.y),
    slope = (yrRoadY(ys, at + 0.2) - yrRoadY(ys, at - 0.2)) / (0.4 * YR_W);
  return `--yr-x:${yrX(at).toFixed(1)}px;--yr-y:${(yrRoadY(ys, at) - 2).toFixed(1)}px;--yr-a:${((Math.atan(slope) * 180) / Math.PI).toFixed(1)}deg`;
}
// The section on the page now, with its city and its year worked out once.
let yrNow = null;
function yrHere() {
  const el = $('.yr[data-id]'),
    c = el && C[el.dataset.id];
  if (!c) return null;
  if (yrNow?.el !== el) yrNow = { el, c, year: yrMonths(c) };
  return yrNow;
}
// The skyline in the month shown. It is the one big drawing here, so a finger that runs through the
// year gets it where it slows down, and the bike never waits for it.
let yrSkyTimer = 0;
function yrSky(c) {
  clearTimeout(yrSkyTimer);
  yrSkyTimer = 0;
  const m = Number($('.yr[data-id]')?.dataset.m);
  if (m)
    for (const strip of $$('.cityherotext .skyline-strip, .yr .skyline-strip'))
      strip.outerHTML = citySkyline(c, m, !strip.closest('.yr'));
}
// Show another month in place. `at`: where a finger holds the bike, between two months.
function yrShow(m, at = m - 1) {
  const y = yrHere();
  if (!y) return;
  const { el, c, year } = y,
    road = el.querySelector('.yr-road');
  // On the bike alone: set higher up, the whole drawing would be styled again at every step.
  road.querySelector('.yr-bike').style.cssText = yrBikeAt(year, at);
  const moved = Number(el.dataset.m) !== m;
  if (moved) {
    el.classList.toggle('back', m < Number(el.dataset.m));
    el.dataset.m = m;
    clearTimeout(yrSkyTimer);
    if (yrDrag?.on) yrSkyTimer = setTimeout(yrSky, 70, c);
    else yrSky(c);
    el.querySelectorAll('.yr-letters span').forEach((s, i) => {
      s.classList.toggle('on', i === m - 1);
      s.textContent = i === m - 1 ? MONTHS[i] : MONTHS[i][0];
    });
    el.querySelector('.yr-facts').innerHTML = yrFacts(c, year, m);
  }
  if (moved || !yrDrag?.on) yrWords(y, m);
}
function yrWords({ el, c, year }, m) {
  el.querySelector('.yr-head').innerHTML = yrHead(c, year, m);
  const range = el.querySelector('.yr-range');
  range.value = m;
  range.setAttribute('aria-valuetext', yrSay(c, year, m));
}
// The month or anything the prices hang on (home, days, travellers, style) changed.
function yrChanged(c) {
  const y = yrHere();
  if (!y) return;
  clearTimeout(yrTimer);
  const year = yrMonths(c);
  if (y.el.dataset.sig !== yrSig(year)) {
    const held = y.el.contains(document.activeElement);
    y.el.outerHTML = yearHtml(c, y.el.classList.contains('low'));
    if (held) $('.yr-range').focus({ preventScroll: true });
  }
  const held = document.activeElement?.closest('.yr-head');
  yrShow(skyMonth(c));
  // "Any time" is gone once pressed: a keyboard goes on from the slider.
  if (held) $('.yr-range').focus({ preventScroll: true });
}

let yrDrag = null,
  yrTimer = 0;
const yrAt = (road, x) => {
  const r = road.getBoundingClientRect();
  return Math.max(0, Math.min(11, ((x - r.left) / r.width) * 12 - 0.5));
};
function yrMove(x) {
  const at = yrAt(yrDrag.road, x);
  yrShow(
    Math.round(at) + 1,
    matchMedia('(prefers-reduced-motion: reduce)').matches ? Math.round(at) : at,
  );
}
document.addEventListener('pointerdown', (e) => {
  const road = e.target instanceof Element && e.target.closest('.yr-road');
  if (!road || e.button || yrDrag) return;
  yrDrag = {
    road,
    id: e.pointerId,
    x: e.clientX,
    was: Number(road.closest('.yr').dataset.m),
    on: false,
  };
  if (e.pointerType === 'mouse') yrGrab(e);
});
function yrGrab(e) {
  yrDrag.on = true;
  yrDrag.road.classList.add('held');
  yrDrag.road.setPointerCapture?.(e.pointerId);
  yrMove(e.clientX);
}
document.addEventListener('pointermove', (e) => {
  if (e.pointerId !== yrDrag?.id) return;
  // A finger that goes up or down is scrolling the page, and the browser takes it from here.
  if (yrDrag.on) yrMove(e.clientX);
  else if (Math.abs(e.clientX - yrDrag.x) > 6) yrGrab(e);
});
document.addEventListener('pointerup', (e) => {
  if (e.pointerId !== yrDrag?.id) return;
  const { road } = yrDrag;
  yrMove(e.clientX);
  road.classList.remove('held');
  yrDrag = null;
  const y = yrHere();
  if (!y) return;
  if (yrSkyTimer) yrSky(y.c);
  y.el.querySelector('.yr-range').focus({ preventScroll: true });
  setMonth(Number(y.el.dataset.m));
});
document.addEventListener('pointercancel', (e) => {
  if (e.pointerId !== yrDrag?.id) return;
  yrDrag.road.classList.remove('held');
  const { on, was } = yrDrag;
  yrDrag = null;
  if (on) yrShow(was);
});
// Arrow keys and a screen reader's swipes: the drawing at once, the rest of the page when they rest.
document.addEventListener('input', (e) => {
  if (!e.target.matches?.('.yr-range')) return;
  const m = Number(e.target.value),
    at = location.hash;
  yrShow(m);
  clearTimeout(yrTimer);
  yrTimer = setTimeout(() => location.hash === at && setMonth(m), 400);
});

// A city page that was drawn before this file came kept the place (cityYearHtml in src/app/12-city.js).
for (const f of document.querySelectorAll('.yr-wait'))
  f.outerHTML = yearHtml(C[f.dataset.id], f.dataset.low === '1');
