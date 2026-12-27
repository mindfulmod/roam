// "A week in Italy": most people start from a country and a length, not from a list of cities.
// #/country/<name>?d=7 answers with a route that is already worked out: a hub, the places people
// most often pair with it, days shared out and the rides between. One tap makes it the trip.
// Anything can be swapped below it. Opened from the home search, the empty Trip page and the
// country name on a city page.

// Only Muslims may enter these, so they are never put in a route for you; they stay in the list.
const CN_ASK_FIRST = ['mecca', 'medina'];
let cnFor = '',
  cnIds = null,
  cnEach = null,
  cnSeason = false,
  cnShown = 6;

// "Southeast Asia", "Japan and South Korea": more than one country, or part of a big one.
const cnPair = (name) =>
  countryNames().get(plain(name)) ? null : name.split(' and ').map((n) => countryOf(n));
const cnIsRegion = (name) => !CITIES.some((c) => c.country === name);
const cnLevel = (name) => Math.max(...(cnPair(name) || [name]).map((n) => ADVISED[n] || 0));
// Best known first: the first fifty of the published tourism index, then readers (further down it
// weighs airports and trade: Thessaloniki stands in it, Santorini does not). A region is the
// cities on its routes, then others close to them in the same countries.
function cnCities(name) {
  const pair = cnPair(name),
    rank = (c) => (c.popularity?.tourism?.rank <= 50 ? c.popularity.tourism.rank : 1e4),
    sort = (l) => l.sort((a, b) => rank(a) - rank(b) || cityReaders(b) - cityReaders(a));
  if (pair) return sort(pair.flatMap(cnCities));
  const own = CITIES.filter((c) => c.country === name),
    on = [...new Set((ROUTES[name] || []).flatMap((l) => l.split(' ').filter((w) => C[w])))].map(
      (id) => C[id],
    );
  if (own.length) return [...sort(own), ...on.filter((c) => c.country !== name)];
  const lands = new Set(on.map((c) => c.country));
  return [
    ...sort([...on]),
    ...sort(
      CITIES.filter(
        (c) => lands.has(c.country) && !on.includes(c) && on.some((x) => hav(x, c) < 500),
      ),
    ),
  ].filter((c) => !CN_ASK_FIRST.includes(c.id));
}
// The route for N days in a month: [city, days] stops written by hand (src/routes.js). n is how
// long it is, shorter than asked where a place needs no more.
function cnRoute(name, days, month = 0) {
  const pair = cnPair(name);
  if (!pair) {
    const line = routeLine(name, days, month);
    if (line) return line;
    const c = cnCities(name).find((x) => !CN_ASK_FIRST.includes(x.id)),
      n = Math.min(days, Math.max(3, c.days + 1));
    return { stops: [[c.id, n]], n };
  }
  // Two countries: a route in each, joined where they lie closest. A long weekend is one city.
  if (days < 5) return cnRoute(pair[0], days, month);
  const half = Math.ceil((days - 1) / 2),
    parts = [half, days - 1 - half].map((d, i) => {
      const r = cnRoute(pair[i], d < 5 ? 3 : d < 7 ? 5 : 7, month),
        stops = r.stops.map((x) => [...x]);
      // Spare days go to the longest stay.
      stops.reduce((a, b) => (b[1] > a[1] ? b : a))[1] += d - r.n;
      return stops;
    }),
    flips = [false, true].flatMap((a) => [false, true].map((b) => [a, b])),
    joined = flips.map(([a, b]) => [
      ...(a ? [...parts[0]].reverse() : parts[0]),
      ...(b ? [...parts[1]].reverse() : parts[1]),
    ]),
    stops = joined.reduce((a, b) =>
      routeDist(b.map((x) => x[0])) < routeDist(a.map((x) => x[0])) - 1 ? b : a,
    );
  return { stops, n: days };
}
// Days for a set of cities you changed yourself.
function cnDays(ids, days) {
  return tfSplit(Math.max(days, ids.length * 2 - 1), ids, ids.length - 1);
}
// A new place goes in where it adds the least travel; the rest keep their order.
function cnInsert(ids, id) {
  const ways = ids.map((_, i) => [...ids.slice(0, i + 1), id, ...ids.slice(i + 1)]);
  return ways.reduce((a, b) => (routeDist(b) < routeDist(a) ? b : a));
}
// Months when at least half of the route's days fall in a place at its best.
// On a trip of months each place is asked about the month you would be there.
function cnBest(ids, each) {
  const all = ids.reduce((s, id) => s + each[id], 0);
  return MONTHS.map((_, i) => i + 1).filter((m) => ltBest(ids, each, m) >= all / 2);
}
function cnWhen(ids, each) {
  const m = B().month,
    best = cnBest(ids, each),
    short = seasonShort(best);
  if (!m) return short ? `Best ${short}` : '';
  const name = MONTHS_LONG[m - 1];
  // Weeks on end: how much of it falls in good months counts, not the first one.
  if (ids.reduce((s, id) => s + each[id], ids.length - 1) >= LT_DAYS) {
    const share = ltBest(ids, each, m) / ids.reduce((s, id) => s + each[id], 0);
    return share >= 0.5
      ? `Good weather most of the way, leaving in ${name}`
      : `Best leaving ${short}`;
  }
  if (best.includes(m)) return `At its best in ${name}`;
  if (cnSeason) return `Chosen for ${name}`;
  return short ? `Quieter season in ${name}. Best ${short}` : '';
}
// The lengths to choose from: weeks everywhere, months where a route is written for them.
const CN_LONG = [
    [30, '1 month'],
    [60, '2 months'],
    [90, '3 months'],
  ],
  cnLens = (name) =>
    ROUTES[name]?.some((l) => routeLen(l) >= 30) ? [...CHOOSE_DAYS, ...CN_LONG] : CHOOSE_DAYS;
const cnLen = (d, name) => (cnLens(name).some(([n]) => n === d) ? d : 7);
const cnDaysWord = (n) => `${n} day${n === 1 ? '' : 's'}`;

function renderCountry(slug, params) {
  headerActive('explore');
  const country = countryOf(slug);
  if (!country) return (location.hash = '#/');
  const all = cnCities(country),
    level = cnLevel(country),
    days = cnLen(Number(params?.get('d')) || B().days, country),
    month = B().month,
    key = [slug, days, month].join();
  if (cnFor !== key) {
    cnFor = key;
    cnIds = null;
    cnSeason = Boolean(ROUTE_SEASONS[country]?.some((x) => x.includes(month)));
    cnShown = 6;
  }
  // Where the advice is not to go, the places are here to read about, without a plan to book.
  const plan = level < 3;
  if (plan && !cnIds) {
    const { stops } = cnRoute(country, days, month);
    cnIds = stops.map(([id]) => id);
    cnEach = Object.fromEntries(stops);
  }
  const ids = plan ? cnIds : [],
    each = plan ? cnEach : {},
    lands = new Set(ids.map((id) => C[id].country)),
    landOf = cnIsRegion(country)
      ? lands.size
        ? [...lands]
        : all.map((c) => c.country)
      : [country],
    when = plan ? cnWhen(ids, each) : '',
    total = plan ? Object.values(each).reduce((a, b) => a + b, ids.length - 1) : 0,
    est =
      plan && budgetOrigin()
        ? pick(templateCost({ cities: ids, days: ids.map((id) => each[id]) }).total) / S.people
        : 0,
    rest = all.filter((c) => !ids.includes(c.id)),
    row = (id, i) => {
      const c = C[id],
        l = i ? leg(C[ids[i - 1]], c) : null;
      return `${l ? `<li class="cn-ride">${icon(tvIcon(C[ids[i - 1]], c))}<span>${esc(l.mode)}${l.minutes ? ` · about ${durationLabel(l.minutes)}` : ''}</span></li>` : ''}<li class="cn-stop">${photoTag(id, '', true, true)}<a href="#/city/${id}"><b>${esc(shortName(c))}</b><small>${cnDaysWord(each[id])}${lands.size > 1 && c.country !== country ? ` · ${esc(c.country)}` : ''}</small></a>${ids.length > 1 ? `<button class="iconbtn" data-action="cn-out" data-id="${id}" aria-label="Leave out ${esc(c.name)}" title="Leave out">${icon('close')}</button>` : ''}</li>`;
    };
  $('#app').innerHTML =
    `<div class="wrap cnpage"><div class="backline"><a href="#/">${icon('left')} Explore</a></div><header class="cn-head">${landHtml(landOf)}<h1>${esc(country)}</h1>${LAND_FROM[country] ? `<p>${esc(LAND_FROM[country])}</p>` : ''}</header>${
      plan
        ? `<div class="chips rowchips cn-len" role="group" aria-label="How long?">${cnLens(country)
            .map(
              ([d, t]) =>
                `<button class="chip ${d === days ? 'active' : ''}" data-action="cn-len" data-id="${d}" aria-pressed="${d === days}">${t}</button>`,
            )
            .join(
              '',
            )}</div>${choosePillHtml('cn-when', 'calendar', 'When?', chooseOpts([[0, 'Any time'], ...MONTHS_LONG.map((t, i) => [i + 1, t])], month), month)}<section class="cn-plan" aria-label="A plan for ${cnDaysWord(days)}"><ol>${ids.map(row).join('')}</ol><p class="cn-sum"><b>${cnDaysWord(total)}</b>${ids.length > 1 ? ` · ${ids.length - 1} on the move` : ''}${est ? ` · about ${cash(est)}${S.people > 1 ? ' each' : ''}` : ''}${total > days ? ` · ${total - days} more than you have` : ''}${total < days ? ' covers it' : ''}${when ? `<span>${icon('sun')} ${esc(when)}</span>` : ''}</p>${wishSlow && !S.trip.length ? `<p class="cn-slow">${icon('bench')}<span>Gentle days: two things, and a rest after lunch</span></p>` : ''}${S.chair && !S.trip.length ? `<p class="cn-slow">${icon('wheel')}<span>Planned around step-free ways in</span></p>` : ''}<button class="btn" data-action="cn-use">${S.trip.length ? 'Add to my trip' : 'Use this plan'} ${icon('arrow')}</button></section>`
        : `<p class="cn-advice">${icon('info')}<span>Canada’s advice: ${esc(QG.advisory[level].toLowerCase())}</span></p>`
    }${
      rest.length
        ? `<h2 class="cn-h">${plan ? 'Add a place' : 'Places here'}</h2><div class="moodgrid cn-more">${rest
            .slice(0, cnShown)
            .map((c) =>
              plan
                ? `<button class="moodtile" data-action="cn-in" data-id="${c.id}" aria-label="Add ${esc(c.name)}">${photoTag(c.id, '', true, true)}<span>${esc(shortName(c))}</span></button>`
                : `<a class="moodtile" href="#/city/${c.id}">${photoTag(c.id, '', true, true)}<span>${esc(shortName(c))}</span></a>`,
            )
            .join(
              '',
            )}</div>${rest.length > cnShown ? `<button class="btn light small cn-all" data-action="cn-more">Show all ${rest.length}</button>` : ''}`
        : ''
    }${footer()}</div>`;
  rowPickIntoView($('.cn-len .active'));
}
function cnRedraw() {
  const y = window.scrollY,
    [path, q] = location.hash.replace(/^#\//, '').split('?');
  renderCountry(path.split('/')[1], new URLSearchParams(q || ''));
  window.scrollTo({ top: y, behavior: 'instant' });
}
// The plan becomes the trip: its days are settled, so the trip opens on Dates, with the month
// picked while choosing already filled in.
function cnUse() {
  const fresh = !S.trip.length,
    split = cnEach,
    // Cities already in the trip keep their days; saying "added" when nothing was is no help.
    news = cnIds.filter((id) => !inTrip(id)),
    was = {
      trip: [...S.trip],
      days: { ...S.days },
      checklist: [...S.checklist],
      at: S.startDate,
      gentle: S.gentle,
      chair: S.chair,
      kids: S.kids,
      people: S.people,
    };
  for (const id of cnIds)
    if (!inTrip(id)) {
      S.trip.push(id);
      S.days[id] = split[id];
    }
  if (fresh) {
    if (!S.checklist.includes('pl-days')) S.checklist.push('pl-days');
    psCarryMonth();
    if (wishSlow) gnSet(true);
    if (wishKids.said) {
      S.kids = wishKids.kids;
      S.people = Math.max(2 + (wishKids.n || 0), S.people);
    }
  }
  persist();
  tripTab = 'plan';
  location.hash = '#/trip';
  if (!news.length)
    return toast(`${clNames(cnIds)} ${cnIds.length > 1 ? 'are' : 'is'} already in your trip.`);
  const some = news.length < cnIds.length && `${clNames(news)} added to your trip.`;
  toast(
    fresh
      ? `Your trip is planned${wishSlow ? ', with gentle days' : S.chair ? ', around step-free ways in' : ''}.`
      : some || 'Added to your trip.',
    {
      label: 'Undo',
      run: () => {
        Object.assign(S, {
          trip: was.trip,
          days: was.days,
          checklist: was.checklist,
          startDate: was.at,
          gentle: was.gentle,
          kids: was.kids,
          people: was.people,
          chair: was.chair,
        });
        persist();
        route();
      },
    },
  );
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="cn-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id,
    slug = location.hash.split(/[/?]/)[2],
    days = cnLen(
      Number(new URLSearchParams(location.hash.split('?')[1] || '').get('d')) || B().days,
      countryOf(slug),
    );
  if (a === 'cn-len') {
    history.replaceState(history.state, '', `#/country/${slug}?d=${id}`);
    // Help me choose picks one city, so it knows weeks only.
    B().days = Math.min(14, Number(id));
    persist();
  } else if (a === 'cn-out' || a === 'cn-in') {
    // Taking one out shares its days among the rest; a new one stays within the days you have.
    const was = Object.values(cnEach).reduce((x, y) => x + y, cnIds.length - 1);
    cnIds = a === 'cn-out' ? cnIds.filter((x) => x !== id) : cnInsert(cnIds, id);
    cnEach = cnDays(cnIds, a === 'cn-out' ? Math.min(was, days) : days);
  }
  if (a === 'cn-more') cnShown = 99;
  else if (a === 'cn-use') return cnUse();
  cnRedraw();
  if (a === 'cn-in') $('.cn-plan')?.scrollIntoView({ block: 'nearest', behavior: smoothly() });
});
document.addEventListener('change', (e) => {
  if (e.target.id !== 'cn-when') return;
  B().month = Number(e.target.value);
  persist();
  cnRedraw();
  $('#cn-when')?.focus({ preventScroll: true });
});
