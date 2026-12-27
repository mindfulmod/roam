// ---------------------------------------------------------------------------
// Inspiration: "surprise me", the home page's feel paths (src/ideas.js) and "since you're going
// to X" suggestions on each city page.
// ---------------------------------------------------------------------------
// Cross-city order: the city-relative popularity score, then Wikipedia readership.
function worldOrder(a, b) {
  return (
    (popularityScore(b) ?? -1) - (popularityScore(a) ?? -1) ||
    (b.signals?.wikipedia?.views ?? -1) - (a.signals?.wikipedia?.views ?? -1)
  );
}
function surprise() {
  if (!placesDone)
    return loadPlaces().then(surprise, () => toast('Check your connection and try again.'));
  // A top-3 sight from a random city, so the surprise is always worth it.
  const picks = PLACES.filter(
    (p) => p.kind === 'see' && popularityRank(p) !== null && popularityRank(p) <= 3,
  );
  const p = picks[Math.floor(Math.random() * picks.length)];
  if (p) openPlace(p.id);
}
function travelLabel(m) {
  return m < 60
    ? m + ' min'
    : Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '');
}
// A nearby city's two best sights. On a first visit its places may still be on their way: the list
// is filled in when they come (loadPlaces in 01-core.js).
function nearTop(o) {
  return o.items
    .map((p) => P[p.id])
    .filter((p) => p.kind === 'see')
    .sort(worldOrder)
    .slice(0, 2)
    .map(
      (p) =>
        `<li><button class="inline-link" data-action="place" data-id="${p.id}">${esc(p.name)}</button></li>`,
    )
    .join('');
}
function nearTopFill() {
  for (const ul of $$('ul[data-near]')) {
    ul.innerHTML = nearTop(C[ul.dataset.near]);
    ul.hidden = !ul.innerHTML;
    ul.removeAttribute('data-near');
  }
}
function alsoFromHere(c) {
  const linked = new Map(
    (c.connections || []).filter((x) => validCity(x.to) && !inTrip(x.to)).map((x) => [x.to, x]),
  );
  // The cities that name this one (c.from, worked out by scripts/build.mjs).
  for (const x of c.from || []) if (!linked.has(x.to) && !inTrip(x.to)) linked.set(x.to, x);
  const near = CITIES.filter(
    (o) =>
      o.id !== c.id &&
      !linked.has(o.id) &&
      !inTrip(o.id) &&
      (o.country === c.country || hav(c, o) < 600),
  )
    .sort((a, b) => hav(c, a) - hav(c, b))
    .slice(0, Math.max(0, 4 - linked.size));
  const cities = [...[...linked.keys()].map((id) => C[id]), ...near].slice(0, 4);
  const trips = c.items
    .filter((p) => p.excursion)
    .map((p) => P[p.id])
    .sort(worldOrder);
  if (!cities.length && !trips.length) return '';
  const cityHtml = cities
    .map((o) => {
      const l = linked.get(o.id),
        top = nearTop(o);
      return `<article class="alsocard"><a class="alsoimage" href="#/city/${o.id}">${photoTag(o.id)}</a><div class="alsobody"><span class="eyebrow">${l ? `${esc(l.mode)} · about ${travelLabel(l.minutes)}` : `${esc(o.country)} · ${distanceText(hav(c, o))} away`}</span><h3><a href="#/city/${o.id}">${esc(o.name)}</a></h3><p>${esc(o.tagline || o.summary)}</p>${top ? `<ul>${top}</ul>` : placesDone ? '' : `<ul data-near="${o.id}" hidden></ul>`}</div></article>`;
    })
    .join('');
  return `<section class="alsofrom"><div class="rowhead"><h2>Near ${esc(c.name)}</h2></div>${trips.length ? `<h3 class="alsoh">Day trips</h3><div class="alsotrips">${trips.map((p) => `<button class="alsotrip" data-action="place" data-id="${p.id}"><strong>${esc(p.name)}</strong><small>${p.duration > 16 ? 'Multi-day' : hoursTag(p.duration)}</small></button>`).join('')}</div>` : ''}${cities.length ? `<h3 class="alsoh">Easy to add</h3><div class="alsogrid">${cityHtml}</div>` : ''}</section>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  if (b.dataset.action === 'surprise') surprise();
});

function renderExplore() {
  const tile = storyTile(),
    fresh = homeFresh(),
    // A return visit (homenow.js): the hero follows the trip, one focus card, what is new.
    back = townDone && !fresh ? hnHome() : null,
    hero = back?.hero || { pic: 'kyoto', h1: 'Where to next?' },
    // The cities and places looked at last (again.js), except on the trip, when Today leads.
    again = back?.ph.k === 'on' ? '' : agRowHtml(back ? hero.pic : '') || '';
  // What stands in the cover with the search: the trip's own ticket, or two doors into the app.
  const top = back?.top ? `<div class="hn-top">${back.top}</div>` : '',
    coverMore =
      back?.top != null && back.ph.k !== 'dream'
        ? top
        : `${top}<div class="home-quick${tile ? '' : ' one'}"><a class="hq hq-choose" href="#/choose"><i>${icon('compass')}</i><span><strong>Help me choose</strong><small>Match my trip</small></span></a>${tile}</div>`;
  // Other ways to choose: under the month's ideas, and at the foot while you are on a trip.
  const on = back?.ph.k === 'on',
    ways = fresh
      ? ''
      : `<div class="home-more">${kindsLink()}${weekendLink()}${whereToLink()}</div>`;
  // A picture of somewhere to dream about says where it is, and opens it.
  const where =
    hero.h1 === 'Where to next?' && validCity(hero.pic)
      ? `<a class="hero-where" href="#/city/${hero.pic}">${icon('pin')}${esc(shortName(C[hero.pic]))}</a>`
      : '';
  homeTicket = back?.ph.k === 'plan' || back?.ph.k === 'on';
  headerActive('explore');
  $('#app').innerHTML =
    `<div class="wrap home${back ? ' hn-' + back.ph.k : ''}"><div class="home-cover"><section class="home-hero">${photoTag(hero.pic, '', false)}${where}<div class="home-hero-copy"><h1>${esc(hero.h1)}</h1></div><span class="hero-credit">${photoCredit(hero.pic)}</span></section><section class="doors"><div class="door door-search"><div class="searchbox hero-search">${icon('search')}<input type="search" id="browse-search" autocomplete="off" aria-label="Search cities, sights and dishes" placeholder="Search a city, sight or dish"></div><div class="suggest" id="search-suggest" role="listbox" hidden></div></div></section>${fresh ? '' : `<div class="home-cover-more">${coverMore}</div>`}</div>${
      fresh ? (hsBringHtml() || '') + again + homeStart(tile) : again
    }${choosePill()}<div class="chips region-chips" id="region-chips">${['All', ...REGIONS].map((r) => `<button class="chip ${browseRegion === r ? 'active' : ''}" data-action="region" data-id="${r}">${r === 'All' ? 'Everywhere' : r}</button>`).join('')}</div><div class="browse-tools" id="browse">${monthPick()}<label class="sortpick pill-pick">${icon('sliders')}<select id="browse-sort" aria-label="Order of cities">${[
      ['fresh', 'Fresh ideas'],
      ['tourism', 'Top cities'],
      ['arrivals', 'Most visited'],
      ['personal', 'Japan first'],
    ]
      .map(([k, t]) => `<option value="${k}" ${browseSort === k ? 'selected' : ''}>${t}</option>`)
      .join(
        '',
      )}</select></label></div><div id="browse-results"></div>${feelSection(back ? hnTurn() : 0)}${on ? '' : ways}<div id="continents">${continents()}</div><div class="rowhead"><h2>Ready-made trips</h2><a href="#/trip" class="inline-link">See all ${icon('arrow')}</a></div><div class="hrow">${homeTrips()
      .slice(0, 6)
      .map(
        (t) =>
          `<article class="tripteaser" data-action="template" data-id="${t.id}"><div class="starter-art">${photoTag(t.cities[0], '', true, true)}</div><div class="teaser-body"><div class="tag">${t.tag}</div><h3><button type="button" class="cardlink" aria-label="Plan ${esc(t.title)}">${t.title}</button></h3><p>${t.highlights}</p></div></article>`,
      )
      .join('')}</div>${on ? ways : ''}${footer()}</div>`;
  renderBrowse();
}
// Ready-made trips: those that suit the month ideas are for first, a different one each day.
function homeTrips() {
  const m = ideaMonth(),
    n = TEMPLATES.length,
    turn = freshDay() % n,
    suits = (t) => t.cities.filter((id) => bestIn(C[id], m)).length / t.cities.length >= 0.5;
  return [...TEMPLATES.slice(turn), ...TEMPLATES.slice(0, turn)].sort(
    (a, b) => suits(b) - suits(a),
  );
}
// The six continents as pictures: one tap opens all of a continent's cities. They stand in for a
// row of cards each, which made home seven rows of the same thing. Once a continent is open (or a
// search is on) the chips take their place, to switch between them.
const REGIONS = ['Asia', 'Europe', 'Africa', 'South America', 'North America', 'Oceania'],
  REGION_PIC = {
    Asia: 'taipei',
    Europe: 'florence',
    Africa: 'marrakech',
    'South America': 'rio-de-janeiro',
    'North America': 'springdale',
    Oceania: 'sydney',
  };
function continents() {
  return `<section class="continents"><div class="rowhead"><h2>Around the world</h2></div><div class="contgrid">${REGIONS.map((r) => `<button class="cont" data-action="region" data-id="${r}" data-jump>${photoTag(REGION_PIC[r], '', true, true)}<span><strong>${r}</strong></span></button>`).join('')}</div></section>`;
}
// "When can I go?": one menu of months. The pick also prices every estimate for that month.
function monthPick() {
  const m = budgetMonth();
  return `<label class="sortpick month-pick pill-pick">${icon('calendar')}<span class="visually-hidden">When are you going?</span><select id="month-pick" aria-label="When are you going?"><option value="0" ${m ? '' : 'selected'}>Any time</option>${MONTHS_LONG.map((t, i) => `<option value="${i + 1}" ${m === i + 1 ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
}
function syncMonthChips() {
  const el = $('#month-pick');
  if (el) el.value = String(budgetMonth() || 0);
}
const bestIn = (c, m) => c.bestMonths.includes(m);
function browseOrder(list) {
  if (browseSort === 'personal') return list;
  if (browseSort === 'fresh' && browseRegion !== 'All' && !browseQuery.trim())
    return freshOrder(list);
  return [...list].sort((a, b) => (cityRanking(a)?.rank ?? 1e4) - (cityRanking(b)?.rank ?? 1e4));
}
// The city page opens on a saveable strip of its five most popular sights.
function cityTopFive(c) {
  const top = topFive(c.id);
  if (!top.length) return '';
  return `<section class="topfive"><div class="rowhead"><h2>Top 5 in ${esc(c.name)}</h2>${top.some((p) => !saved(p.id)) ? `<button class="inline-link" data-action="save-top5" data-id="${c.id}">${icon('heart')}Save all five</button>` : ''}</div><div class="t5row">${top.map((p, i) => `<article class="t5card" data-action="place" data-id="${p.id}">${visualTag(p.id, '', true, true)}${saveButton(p.id)}<span class="t5n">${i + 1}</span><strong><button type="button" class="cardlink">${esc(p.name)}</button></strong>${whyMark(p)}</article>`).join('')}</div></section>`;
}
// Days needed, flight time and daily spend as tiles, then the twelve-month strip.
function cityGlance(c) {
  const f = flightHours(c),
    o = budgetOrigin(),
    // The trip price beside it says how many days, with buttons to change them.
    said = budgetReady() && !(typeof prHere === 'function' && prHere(c)),
    dots = Array.from(
      { length: Math.min(10, Math.max(c.days, 7)) },
      (_, i) => `<i class="${i < c.days ? 'on' : ''}"></i>`,
    ).join('');
  return `<section class="cityglance"><div class="glance">${said ? '' : `<div class="g-tile"><label>${icon('calendar')}Days</label><div class="daydots">${dots}</div><strong>${c.days} days</strong></div>`}${f ? `<div class="g-tile"><label>${icon('globe')}From ${esc(o.name)}</label><div class="g-bar"><i style="width:${f.ground ? 6 : Math.min(100, Math.round((f.h / 24) * 100))}%"></i></div><strong>${f.label}${f.ground ? '' : f.hop ? ' with a connection' : ' in the air'}</strong></div>` : ''}<div class="g-tile"><label>${icon('wallet')}A day, each</label><strong class="g-cost" title="Food, local travel and sights">${esc(mnRange(c.dailyBudget, c.currency))}</strong>${mnGlanceHome(c)}</div></div></section>`;
}
// A row stops at 20 cards, so home stays small; the full list is a grid (below).
const GRID_STEP = 24;
let gridShown = GRID_STEP;
function cityRow(title, list, aside = '', card = cityCard) {
  return `<section class="cityrow"><div class="rowhead"><h2>${title}</h2>${aside}</div><div class="hrow">${list
    .slice(0, 20)
    .map((c) => card(c))
    .join('')}</div></section>`;
}
// The full grid draws a page of cards at a time and adds the next page as you near the end.
let gridWatch = null;
function moreGrid() {
  const el = $('#browse-results .citygrid'),
    list = el?._list;
  if (!list) return;
  const next = list.slice(gridShown, gridShown + GRID_STEP);
  gridShown += next.length;
  el.insertAdjacentHTML('beforeend', next.map(cityCard).join(''));
  const btn = $('#grid-more');
  if (btn && gridShown >= list.length) {
    gridWatch?.disconnect();
    btn.hidden = true;
  } else if (btn) btn.textContent = `Show ${list.length - gridShown} more`;
}
function renderBrowse() {
  gridShown = GRID_STEP;
  gridWatch?.disconnect();
  const found = forgive(
      CITIES.filter((c) => browseRegion === 'All' || c.region === browseRegion),
      browseQuery,
      'browse',
      (c) => [c.name, c.local?.name, c.country],
      (c) => [c.tagline, ...c.items.map((p) => p.name + ' ' + p.summary)],
      browseOrder,
    ),
    list = found,
    q = browseQuery.trim();
  const el = $('#browse-results');
  if (!el) return;
  if (!list.length) {
    el.innerHTML = stillNote('look', 'No matching destinations. Try a city, country or landmark.');
    return;
  }
  // Rows of cards while browsing everything; a full grid once the person narrows down.
  const all = browseRegion === 'All' && !q;
  $('#continents').hidden = !all;
  $('#region-chips').hidden = all;
  // The feels keep to the month picked above them, and step aside for a continent's own cities.
  const feels = $('.home .feelrow');
  if (feels) {
    feels.hidden = !all;
    if (all && Number(feels.dataset.m) !== ideaMonth()) feels.outerHTML = feelSection(feelTurn);
  }
  if (all) {
    const top = list.filter((c) => cityRanking(c)).slice(0, 10);
    const m = budgetMonth(),
      best = m ? list.filter((c) => bestIn(c, m)) : [],
      quiet = best.filter((c) => 'LS'.includes(COSTS.seasons?.[c.id]?.[m - 1] || 'H'));
    // Today's six first; the famous ones are one pick away, under Top cities.
    const fresh = browseSort === 'fresh' ? freshRow() : '';
    el.innerHTML =
      fresh +
      (m
        ? best.length
          ? cityRow(`At their best in ${MONTHS_LONG[m - 1]}`, best) +
            (quiet.length >= 3 ? cityRow('Good weather, fewer crowds', quiet) : '')
          : `<p class="muted">No destination here lists ${MONTHS_LONG[m - 1]} among its best months.</p>`
        : '') +
      budgetHomeRow() +
      (fresh
        ? ''
        : browseSort === 'personal'
          ? cityRow('Japan first', list.slice(0, 10))
          : cityRow(
              browseSort === 'arrivals' ? 'Most visited in the world' : 'Top cities worldwide',
              top,
              `<button class="inline-link" data-action="ranking-method">Why this order?</button>`,
              cityCardRanked,
            ));
    return;
  }
  const m = budgetMonth();
  if (m) list.sort((a, b) => bestIn(b, m) - bestIn(a, m));
  el.innerHTML = `${found.close ? closeNote(q) : ''}<p class="muted result-count">${list.length} destination${list.length > 1 ? 's' : ''}${m ? ` · ${list.filter((c) => bestIn(c, m)).length} at their best in ${MONTHS_LONG[m - 1]}` : ''}${browseRegion !== 'All' ? ' in ' + esc(browseRegion) + ` · <button class="inline-link" data-action="region" data-id="All">Show everywhere</button>` : ''}</p><div class="citygrid">${list.slice(0, gridShown).map(cityCard).join('')}</div>${list.length > gridShown ? `<button class="btn light grid-more" id="grid-more" data-action="grid-more">Show ${list.length - gridShown} more</button>` : ''}`;
  $('#browse-results .citygrid')._list = list;
  const btn = $('#grid-more');
  if (btn && 'IntersectionObserver' in window) {
    gridWatch = new IntersectionObserver((es) => es.some((x) => x.isIntersecting) && moreGrid(), {
      rootMargin: '600px 0px',
    });
    gridWatch.observe(btn);
  }
}
