// "Best Mar–May": the first run of best months, or the chosen month when it is one of them.
function bestLabel(c, m = budgetMonth()) {
  const b = c.bestMonths;
  if (m) return bestIn(c, m) ? `Best in ${MONTHS[m - 1]}` : '';
  if (!b.length) return '';
  let end = b[0];
  for (const x of b.slice(1)) {
    if (x !== end + 1) break;
    end = x;
  }
  return end === b[0]
    ? `Best in ${MONTHS[b[0] - 1]}`
    : `Best ${MONTHS[b[0] - 1]}–${MONTHS[end - 1]}`;
}
function cityPrice(c) {
  return budgetOrigin() ? pick(cityCost(c).total) / S.people : null;
}
// In a row that ranks cities the card carries its number, and the visitors where that is the measure.
const cityCardRanked = (c) => cityCard(c, cityRanking(c));
function cityCard(c, rank) {
  const best = bestLabel(c),
    price = cityPrice(c),
    cmp = compareIds.includes(c.id);
  return `<article class="citycard" data-action="city" data-id="${c.id}"><div class="cityimage">${photoTag(c.id, '', true, true)}${cityAdd(c.id, true)}${rank?.rank ? `<span class="t5n">${rank.rank}</span>` : best ? `<span class="city-rankpill bestmark">${icon('sun')} ${best}</span>` : ''}</div><div class="citybody"><h3><button type="button" class="cardlink" aria-label="Explore ${esc(c.name)}">${esc(c.name)}</button></h3><span class="citycountry">${esc(c.country)}</span>${rank?.short ? `<span class="whymark">${icon('friends')}${rank.short}</span>` : ''}<p>${esc(c.tagline)}</p><div class="cardfoot"><span class="cardprice">${price !== null ? `<b>≈ ${cash(price)}</b><small>${B().days} days${S.people > 1 ? ', each' : ''}</small>` : `<span class="cp-days" title="Days to see it well">${icon('calendar')}<b>${c.days} days</b></span>`}</span><button class="cmpbtn ${cmp ? 'on' : ''}" data-action="cmp" data-id="${c.id}" aria-pressed="${cmp}">${icon(cmp ? 'check' : 'plus')} Compare</button></div></div></article>`;
}
// `extra` goes on the photo (Saved's distance from you). Called as .map(placeCard) it gets an index.
// A city's own list says where a sight stands and why, in place of the tag (`why`).
function placeCard(p, extra = '', why = false) {
  const d = fromStay(p),
    n = why === true && placeSort === 'popularity' && popularityRank(p),
    mark = why === true ? whyMark(p) : '';
  return `<article class="placecard" data-action="place" data-id="${p.id}"><div class="placeimage">${visualTag(p.id, '', true, 'tile')}${saveButton(p.id)}${visualBadge(p.id)}${photoCount(p.id)}${typeof extra === 'string' ? extra : ''}<span class="pc-time">${icon('clock')}${hoursTag(p.duration)}</span>${n ? `<span class="t5n">${n}</span>` : why === true ? '' : `<span class="place-rankpill t-${tier(p).key}">${tier(p).label}</span>`}</div><div class="placebody"><h3><button type="button" class="cardlink" aria-label="Details for ${esc(p.name)}">${esc(p.name)}</button></h3>${mark}${wkCardPill(p)}${p.michelin ? `<div class="michelin-line">${michelinPill(p)}</div>` : ''}<p>${esc(p.summary)}</p>${p.mustOrder?.length ? `<p class="must-order"><strong>Try:</strong> ${esc(p.mustOrder.slice(0, 3).join(' · '))}</p>` : ''}${p.kind === 'eat' ? `<div class="actions dietlabels">${dietaryLabels(p)}</div>` : ''}<div class="placemeta"><span class="pm-bits"><span class="pm">${icon('pin')}${esc(p.area)}</span><span class="pm">${icon('clock')}${hoursTag(p.duration)}</span><span class="pm">${icon('coin')}${priceLabel(p)}</span>${d !== null ? `<span class="pm near-label">${icon('route')}${distanceText(d)}</span>` : ''}</span></div></div></article>`;
}
function rankingRows(items) {
  return `<div class="ranking-list">${items.map((p) => `<article class="ranking-row"><div class="ranking-number">${popularityRank(p) ? `<span class="t5n">${popularityRank(p)}</span>` : ''}</div><button class="ranking-thumb" data-action="place" data-id="${p.id}" aria-label="View ${esc(p.name)}">${visualTag(p.id)}</button><div class="ranking-main"><button class="inline-link" data-action="place" data-id="${p.id}">${esc(p.name)}</button>${whyMark(p)}${wkCardPill(p)}<small>${esc(p.area)}${fromStay(p) !== null ? ' · ' + distanceText(fromStay(p)) + ' from stay' : ''}</small></div>${saveButton(p.id)}</article>`).join('')}</div>`;
}
function cityResults(c) {
  const places = getCityPlaces(c);
  if (!places.length) return placeQuery.trim() ? notHere(c) : noFilterMatch();
  return (
    (places.close ? closeNote(placeQuery) : '') +
    (placeView === 'ranking'
      ? rankingRows(places)
      : `<div class="placegrid pics">${places.map((p) => placeCard(p, '', true)).join('')}</div>`)
  );
}
function noFilterMatch() {
  return `<div class="no-results">${scene('look')}<h3>No matches for these filters.</h3>${foodHalal !== 'all' || foodVeg !== 'all' ? '<p>Not checked by us doesn’t mean there is none. Look nearby on Google Maps, and ask before you order.</p>' : ''}<button class="btn light" data-action="clear-place-filters">Clear filters</button></div>`;
}
// A search that finds nothing is never a dead end. Places in this city that another tab or filter
// hides come first ("ramen" typed on Sights), then the same words across every city ("teamlab"
// typed in Kyoto finds the ones in Tokyo), as pictures to tap.
function notHere(c) {
  const kind = { see: 'Sight', eat: 'Food', shop: 'Shopping' },
    here = forgive(
      c.items.map((p) => P[p.id]),
      placeQuery,
      'city',
      cityPlaceNames,
      cityPlaceMore,
    )
      .slice(0, 4)
      .map((p) => ({ kind: 'place', id: p.id, label: p.name, sub: `${kind[p.kind]} · ${p.area}` })),
    elsewhere = searchSuggest(placeQuery)
      .filter((e) =>
        e.kind === 'mood' ? false : e.kind === 'place' ? P[e.id]?.cityId !== c.id : e.id !== c.id,
      )
      .slice(0, Math.max(2, 4 - here.length)),
    all = [...here, ...elsewhere];
  return `<div class="no-results not-here">${all.length ? '' : scene('look')}<h3>${here.length ? 'Not with these filters' : 'Not in ' + esc(c.name)}</h3>${
    all.length
      ? `<p>${here.length ? 'Found these' : 'Found elsewhere'}</p><div class="nh-list">${all
          .map(
            (e) =>
              `<button data-action="${e.kind === 'city' ? 'nh-city' : 'place'}" data-id="${e.id}">${e.kind === 'city' ? photoTag(e.id) : visualTag(e.id)}<span><strong>${esc(e.label)}</strong><small>${esc(e.sub)}</small></span>${icon('arrow')}</button>`,
          )
          .join('')}</div>`
      : ''
  }<button class="btn light" data-action="clear-place-search">Clear search</button></div>`;
}
function refreshCityResults() {
  const c = C[activeCityId];
  if (!c) return;
  const el = $('#city-places');
  if (el) el.innerHTML = cityResults(c);
  const n = $('#place-result-count');
  if (n) n.innerHTML = resultLine(c);
  const f = $('#filter-btn');
  if (f) f.innerHTML = filterButton();
  const d = $('#filter-done');
  if (d) d.textContent = 'Show ' + getCityPlaces(c).length + ' places';
}
// Trip cost and your stay sit side by side as two small buttons until either is set.
function cityPrompts(c) {
  if (!B().origin) B().origin = guessOrigin();
  if (budgetReady() || S.stays[c.id]) return budgetPanel(c) + stayPanel(c, !S.stays[c.id]);
  return `<div class="city-prompts" data-id="${c.id}"><button class="cp" data-action="bud-edit">${icon('wallet')}<span><strong>Trip cost</strong><small>From home, all in</small></span></button><button class="cp" data-action="edit-stay" data-id="${c.id}">${icon('pin')}<span><strong>Your stay</strong><small>What is nearby</small></span></button></div>`;
}
function stayPanel(c, compact = false) {
  const s = S.stays[c.id],
    near = s
      ? c.items
          .map((p) => P[p.id])
          .filter((p) => p.kind === 'see' && !p.excursion && p.duration < 6 && hav(c, p) < 40)
          .sort((a, b) => hav(s, a) - hav(s, b))
          .slice(0, 3)
      : [];
  if (!s && compact)
    return `<button class="stay-prompt" data-action="edit-stay" data-id="${c.id}">${icon('pin')}<span><strong>Add your stay</strong><small>See what’s close</small></span>${icon('arrow')}</button>`;
  return `<section class="stay-panel ${compact ? 'compact' : ''}"><div class="stay-heading">${icon('pin')}<div><h3>${s ? 'Start from ' + esc(s.label) : 'Where are you staying?'}</h3>${s ? (s.address ? `<p>${esc(s.address)}</p>` : '') : '<p>Add a hotel, address or map pin to see what is close by.</p>'}</div><button class="btn ${s ? 'light' : 'small'}" data-action="edit-stay" data-id="${c.id}">${s ? 'Change stay' : 'Add your stay'}</button></div>${s && !compact ? `<div class="nearby-preview"><span class="eyebrow">Close to your door</span><div class="nearby-options">${near.map((p) => `<button data-action="place" data-id="${p.id}"><span>${esc(p.name)}</span><strong>${distanceText(hav(s, p))}</strong></button>`).join('')}</div><button class="inline-link" data-action="nearby-first" data-id="${c.id}">Show nearby places first ${icon('arrow')}</button><span class="muted"> As the crow flies. Maps has the real way, step-free too.</span></div>` : ''}</section>`;
}
const SORT_LABELS = {
  popularity: 'Best known',
  recommended: 'First-visit picks',
  nearby: 'Closest to my stay',
  cost: 'Lowest cost',
};
// Food and shops carry no figures, so their list never claims to be the most popular first.
const sortWords = () =>
  placeSort === 'popularity' && (cityFilter === 'shop' || FOOD_FILTERS.includes(cityFilter))
    ? 'Our picks'
    : `${SORT_LABELS[placeSort] || SORT_LABELS.popularity} first`;
function activeFilterCount() {
  return (
    (experienceFilter !== 'all') +
    (foodHalal !== 'all') +
    (foodVeg !== 'all') +
    (placeSort !== 'popularity')
  );
}
function filterButton() {
  const n = activeFilterCount();
  return `<button class="btn ghost filterbtn ${n ? 'on' : ''}" data-action="place-filters" aria-label="Sort and filter${n ? ', ' + n + ' active' : ''}">${icon('sliders')}<span class="lbl"> Filters</span>${n ? `<span class="count">${n}</span>` : ''}</button>`;
}
function resultLine(c) {
  const found = getCityPlaces(c),
    n = found.length;
  // Nothing found, or close spellings: the list itself says so, a count and order would not help.
  if (placeQuery.trim() && (!n || found.close)) return '';
  return `${n} place${n === 1 ? '' : 's'} · ${sortWords()} <button class="inline-link" data-action="ranking-method">How ranks work</button>`;
}
function openFilters() {
  const c = C[activeCityId];
  if (!c) return;
  const food = FOOD_FILTERS.includes(cityFilter);
  showModal(
    `<div class="modalcontent filtersheet"><h2 id="modal-heading">Sort & filter</h2><div class="field"><label for="place-sort">Sort by</label><select id="place-sort">${Object.entries(
      SORT_LABELS,
    )
      .map(
        ([k, t]) =>
          `<option value="${k}" ${placeSort === k ? 'selected' : ''} ${k === 'nearby' && !S.stays[c.id] ? 'disabled' : ''}>${t}${k === 'nearby' && !S.stays[c.id] ? ' (add your stay first)' : ''}</option>`,
      )
      .join(
        '',
      )}</select></div><div class="field"><label for="experience-filter">Kind of experience</label><select id="experience-filter"><option value="all">Every type</option>${TYPES.map((t) => `<option ${experienceFilter === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>${food ? `<div class="field"><label for="food-halal">Halal</label><select id="food-halal"><option value="all">Any</option><option value="stated" ${foodHalal === 'stated' ? 'selected' : ''}>Sourced halal choices</option><option value="certified" ${foodHalal === 'certified' ? 'selected' : ''}>Certification evidence only</option></select></div><div class="field"><label for="food-veg">Vegetarian</label><select id="food-veg"><option value="all">Any</option><option value="options" ${foodVeg === 'options' ? 'selected' : ''}>Vegetarian options</option><option value="fully" ${foodVeg === 'fully' ? 'selected' : ''}>Fully vegetarian / plant-based</option><option value="vegan" ${foodVeg === 'vegan' ? 'selected' : ''}>Plant-based menu</option></select></div><p class="filter-note">Halal certification, operator claims and particular halal dishes are labelled separately. Vegetarian does not automatically mean halal.</p>` : ''}<div class="field"><label>Show as</label><div class="view-switch"><button class="${placeView === 'cards' ? 'active' : ''}" data-action="place-view" data-id="cards">Cards</button><button class="${placeView === 'ranking' ? 'active' : ''}" data-action="place-view" data-id="ranking">Ranked list</button></div></div><div class="filter-actions"><button class="btn ghost" data-action="clear-place-filters">Clear all</button><button class="btn" data-action="close-modal" id="filter-done">Show ${getCityPlaces(c).length} places</button></div></div>`,
    'Sort & filter',
  );
}
// Festivals and seasonal happenings (`c.events`) and place tips for some months
// (`p.seasonal`). With a trip month chosen, what falls in it comes first and is marked.
const monthSpan = (ms) =>
  ms.length === 1 ? MONTHS[ms[0] - 1] : `${MONTHS[ms[0] - 1]} to ${MONTHS[ms.at(-1) - 1]}`;
const eventsIn = (c, m) => (c.events || []).filter((e) => e.months.includes(m));
function cityEvents(c) {
  const m = budgetMonth(),
    lang = c.local?.lang || '';
  if (!c.events?.length) return '';
  const list = [...c.events].sort(
    (a, b) => (m ? b.months.includes(m) - a.months.includes(m) : 0) || a.months[0] - b.months[0],
  );
  // This year's days, or that they are not out yet (src/holidays.js).
  const next = (e) => (typeof hdFestNext === 'function' && hdFestNext(c, e)) || '';
  return `<section class="infocard wide events-card" id="city-events"><h3>${icon('sun')}Festivals and seasons</h3><ul class="event-list">${list
    .map(
      (e) =>
        `<li class="${m && e.months.includes(m) ? 'in-month' : ''}"><details class="event-fold"><summary><span class="event-when">${esc([e.when, next(e)].filter(Boolean).join(' · '))}${m && e.months.includes(m) ? ` · <b>in your month</b>` : ''}</span><strong>${esc(e.name)}</strong>${e.local ? ` <span class="event-local"${lang ? ` lang="${esc(lang)}"` : ''}>${esc(e.local)}</span>` : ''}${icon('down')}</summary><p>${esc(e.note)}${e.url ? ' ' + external(e.url, 'Official site ↗') : ''}</p></details></li>`,
    )
    .join('')}</ul><small class="muted">Dates shift a little each year.</small></section>`;
}
function seasonTips(p) {
  const m = budgetMonth();
  return (p.seasonal || [])
    .filter((s) => !m || s.months.includes(m))
    .map(
      (s) =>
        `<p class="keytip season-tip">${icon('sun')}<span><strong>${m ? 'In ' + MONTHS[m - 1] : monthSpan(s.months)}:</strong> ${esc(s.tip)}</span></p>`,
    )
    .join('');
}
const CITY_TABS = [
  ['places', 'Sights'],
  ['food', 'Food'],
  ['shop', 'Shopping'],
  ['arrival', 'Practical'],
  ['sources', 'Sources'],
];
// On a phone the section tabs sit a long scroll down, under the city's glance cards. A copy
// rides under the top bar from the moment the city's name scrolls away, so a first-time visitor sees
// Food, Shopping and Practical exist; a tap goes straight to that list. It steps aside once the
// real tabs reach the top (they stick there themselves).
let cityJump = false;
function cityJumpHtml(id, tab) {
  return `<nav class="city-jump" aria-label="Jump to a section" hidden>${CITY_TABS.slice(0, 4)
    .map(
      ([k, t]) =>
        `<button class="${tab === k ? 'active' : ''}" data-action="city-tab" data-id="${id}" data-tab="${k}" data-jump="1">${t}</button>`,
    )
    .join('')}</nav>`;
}
// The city's intro on its cover. On phones it starts at two lines (styles.css) and More shows the
// rest; it stays open while you switch tabs in that city.
let heroOpen = '';
const cityIntro = (c) =>
  `<p id="city-intro">${esc(c.summary)}</p><button class="hero-more" data-action="hero-more" data-id="${c.id}" aria-controls="city-intro" aria-expanded="${heroOpen === c.id}">${heroOpen === c.id ? 'Less' : 'More'}</button>`;
function toggleCityIntro(b, id) {
  const open = heroOpen !== id;
  heroOpen = open ? id : '';
  b.closest('.cityhero').classList.toggle('open', open);
  b.setAttribute('aria-expanded', open);
  b.textContent = open ? 'Less' : 'More';
}
function cityJumpWatch() {
  const bar = $('.city-jump'),
    name = $('.cityhero h1'),
    tabs = $('.citytabs');
  if (!bar || !name || !tabs) return;
  // Gone as soon as the real tabs are on screen (clear of the bar at the foot), so there are
  // never two rows of the same tabs.
  const top = parseFloat(getComputedStyle(tabs).top) || 0;
  const show =
    name.getBoundingClientRect().bottom < top &&
    tabs.getBoundingClientRect().top > Math.max(top + 46, innerHeight - 130);
  if (bar.hidden === show) bar.hidden = !show;
}
addEventListener('scroll', cityJumpWatch, { passive: true });
function cityTabHtml(c, tab) {
  if (tab === 'arrival' || tab === 'sources') return cityTabLegacy(c, tab);
  if (tab === 'shop')
    return `${shoppingGuide(c)}${getCityPlaces(c).length ? `<h3 class="shopstops-h">Shopping stops with full details</h3><p class="muted result-count" id="place-result-count">${resultLine(c)}</p><div id="city-places">${cityResults(c)}</div>` : ''}`;
  if (tab === 'food' && !FOOD_FILTERS.includes(cityFilter)) cityFilter = 'restaurants';
  const food = tab === 'food' || FOOD_FILTERS.includes(cityFilter);
  const chips = food
    ? [
        ['restaurants', 'Restaurants'],
        ...(c.items.some((x) => x.michelin) ? [['michelin', 'MICHELIN Guide']] : []),
        ['eat', 'All food stops'],
        ['saved', 'Saved'],
      ]
    : [
        ['see', 'Just sights'],
        ['all', 'Everything'],
        ['saved', 'Saved'],
      ];
  return `<div class="placetools"><div class="searchrow"><div class="searchbox">${icon('search')}<input id="place-search" type="search" placeholder="Search ${esc(c.name)}" aria-label="Search places in this city" value="${esc(placeQuery)}"></div><span id="filter-btn">${filterButton()}</span></div><div class="chips">${chips
    .map(
      ([k, t]) =>
        `<button class="chip ${cityFilter === k ? 'active' : ''}" data-action="city-filter" data-id="${k}">${t}</button>`,
    )
    .join(
      '',
    )}</div></div><p class="muted result-count" id="place-result-count">${resultLine(c)}</p><div id="city-places">${cityResults(c)}</div>`;
}
const SHOP_TIERS = {
  budget: ['$', 'Budget'],
  mid: ['$$', 'Mid-range'],
  high: ['$$$', 'High-end'],
};
const SHOP_STYLES = {
  streetwear: 'Streetwear',
  vintage: 'Vintage & thrift',
  designer: 'Designer',
  luxury: 'Luxury',
  'local-design': 'Local design',
  crafts: 'Crafts',
  markets: 'Markets',
  souvenirs: 'Souvenirs',
  food: 'Food to take home',
  malls: 'Malls',
  'department-store': 'Department stores',
  textiles: 'Textiles & tailoring',
  jewelry: 'Jewellery',
  homeware: 'Homeware',
  antiques: 'Antiques',
  books: 'Books',
  outdoor: 'Outdoor gear',
  anime: 'Anime & games',
  electronics: 'Electronics',
  outlets: 'Outlets',
};
function shopMapsUrl(c, s) {
  return (
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent(`${s.name}, ${c.name}, ${c.country}`)
  );
}
function shoppingGuide(c) {
  const g = c.shopping;
  if (!g?.spots?.length) return '';
  const count = {};
  g.spots.forEach((s) => s.styles.forEach((t) => (count[t] = (count[t] || 0) + 1)));
  // Streetwear leads when a city has it; otherwise the most common styles come first.
  const styles = Object.keys(count).sort(
    (a, b) => (b === 'streetwear') - (a === 'streetwear') || count[b] - count[a],
  );
  const chip = (action, k, label, on) =>
    `<button class="chip ${on ? 'active' : ''}" data-action="${action}" data-id="${k}" aria-pressed="${on}">${label}</button>`;
  return `<section class="shopguide" aria-labelledby="shopguide-h"><div class="shopguide-head"><span class="eyebrow">Where to shop</span><h3 id="shopguide-h">${icon('bag')} Shopping in ${esc(c.name)}</h3><p>${esc(g.note)}</p></div><div class="shopfilters"><div class="chips" role="group" aria-label="Price level">${chip('shop-tier', 'all', 'Every budget', shopTier === 'all')}${Object.entries(
    SHOP_TIERS,
  )
    .map(([k, [sym, t]]) => chip('shop-tier', k, `${sym} ${t}`, shopTier === k))
    .join(
      '',
    )}</div><div class="chips shopstyles" role="group" aria-label="Style">${chip('shop-style', 'all', 'Any style', shopStyle === 'all')}${styles.map((k) => chip('shop-style', k, esc(SHOP_STYLES[k] || k), shopStyle === k)).join('')}</div></div><div id="shop-spots">${shopSpots(c)}</div><small class="muted shopguide-note">Editorial picks, checked ${esc(shortDate(new Date((g.checked || DATA.retrieved) + 'T12:00')))}. Opening days and prices change, so confirm before you go. Tap a stop below for photos, rankings and visit details.</small></section>`;
}
function shopSpots(c) {
  const list = (c.shopping?.spots || []).filter(
    (s) =>
      (shopTier === 'all' || s.tier === shopTier) &&
      (shopStyle === 'all' || s.styles.includes(shopStyle)),
  );
  if (!list.length)
    return '<p class="muted shop-empty">No picks match both filters here. Try another price level or style.</p>';
  return `<div class="shopgrid">${list
    .map((s) => {
      const [sym, t] = SHOP_TIERS[s.tier] || ['', s.tier];
      return `<article class="shopcard">${shopSave(s.id)}<div class="shopcard-top"><span class="pill ${s.tier === 'mid' ? 'warm' : ''} shoptier tier-${s.tier}" title="${t}">${sym} ${t}</span><small>${esc(s.area)}</small></div><h4>${esc(s.name)}</h4><p>${esc(s.summary)}</p><div class="shoptags">${s.styles.map((k) => `<span class="pill gray">${esc(SHOP_STYLES[k] || k)}</span>`).join('')}</div><p class="shoptip"><strong>Tip:</strong> ${esc(s.tip)}</p>${external(shopMapsUrl(c, s), icon('pin') + ' Find on Google Maps', 'inline-link shopmap')}</article>`;
    })
    .join('')}</div>`;
}
function setShopFilter(kind, id) {
  if (kind === 'tier') shopTier = id;
  else shopStyle = id;
  const c = C[activeCityId];
  const el = $('.shopguide');
  if (!c || !el) return;
  const rows = $$('.shopfilters .chips').map((r) => r.scrollLeft);
  el.outerHTML = shoppingGuide(c);
  // Each row stays where it was scrolled, so the choice just tapped is still in view.
  $$('.shopfilters .chips').forEach((r, i) => (r.scrollLeft = rows[i] || 0));
}
// The strip along the foot of a city's cover. The drawing code (src/skyline.js) is a file of
// its own in the hosted build, fetched the first time a city page opens: the strip keeps its space
// and is drawn as soon as the code lands. The single-file build has it inline (SKY_FILE is '').
// Whoever needs it asks here, so it is fetched once. The promise it gives always resolves: when the
// code is in, or when it is clear that it won't come.
let skyScript = null,
  skyReady = null;
function skylineLoad() {
  if (typeof skylineSvg === 'function' || !SKY_FILE) return Promise.resolve();
  if (skyScript) return skyReady;
  let done;
  skyReady = new Promise((ok) => (done = ok));
  skyScript = document.createElement('script');
  skyScript.src = SKY_FILE;
  skyScript.onload = () => {
    $$('.skyline-strip[data-sky]').forEach((f) => {
      const c = C[f.dataset.sky];
      if (c?.skyline) f.outerHTML = citySkyline(c, Number(f.dataset.month), f.dataset.when === '1');
    });
    done();
  };
  // With no signal the strip folds away; the next city page tries again.
  skyScript.onerror = () => {
    skyScript.remove();
    skyScript = null;
    $$('.skyline-strip[data-sky], .yr-wait').forEach((f) => f.remove());
    done();
  };
  document.head.append(skyScript);
  return skyReady;
}
// The country's own fine-line pattern (scripts/patterns), printed pale on the paper of a cover
// behind its words. A trip through several countries gets a strip of each, in order.
const landUrl = (country) => {
  const slug = countrySlug(country);
  return typeof LAND === 'string' ? `${LAND}${slug}.svg` : LAND[slug];
};
// Drawing all those lines takes a slow phone a while, so the page draws first without them. Then each
// pattern is made into a small picture, once, and every later drawing of a page has it from the start.
const landPics = {}; // slug: { style, img }, or the promise of it
let landTimer = 0;
function landHtml(countries) {
  const list = [...new Set(countries)].filter(Boolean).slice(0, 4);
  if (list.some((n) => !landPics[countrySlug(n)]?.style) && !landTimer)
    landTimer = setTimeout(landFill, 150);
  return `<span class="land" aria-hidden="true">${list
    .map((n) => {
      const slug = countrySlug(n),
        style = landPics[slug]?.style;
      return `<i data-land="${esc(slug)}"${style ? ` style="${esc(style)}"` : ''}></i>`;
    })
    .join('')}</span>`;
}
function landFill() {
  landTimer = 0;
  for (const i of $$('.land i:not([style])')) {
    const slug = i.dataset.land;
    Promise.resolve((landPics[slug] ??= landPic(slug))).then((p) => {
      if (!p) return delete landPics[slug];
      i.style.cssText = p.style;
      i.classList.add('land-in');
    });
  }
}
// For paper: every pattern in `box` drawn, or given up on.
const landReady = (box) => {
  landFill();
  return Promise.all(
    [...box.querySelectorAll('.land i')].map((i) => landPics[i.dataset.land]),
  ).catch(() => {});
};
async function landPic(slug) {
  try {
    const svg = new Image();
    svg.src = landUrl(slug);
    await svg.decode();
    const k = Math.min(3, Math.max(1, window.devicePixelRatio || 1)),
      cv = document.createElement('canvas');
    cv.width = Math.round(svg.width * k);
    cv.height = Math.round(svg.height * k);
    cv.getContext('2d').drawImage(svg, 0, 0, cv.width, cv.height);
    const url = URL.createObjectURL(await new Promise((ok) => cv.toBlob(ok))),
      img = new Image();
    img.src = url;
    await img.decode();
    // The picture is held on to, so it stays ready to show.
    return (landPics[slug] = {
      style: `background-image:url(${url});background-size:${svg.width}px ${svg.height}px`,
      img,
    });
  } catch {
    // No signal: plain paper this time.
    return null;
  }
}
// It shows the month (src/seasons.js): the one you tapped on this city's page, else when your trip gets
// there, else the month you are looking at, else your trip's, else now. month 0 draws no season.
let skyTap = null;
// What its costs are for: the same, but 0 (the year's average) when nothing says which month.
function cityMonth(c) {
  if (skyTap?.id === c.id) return skyTap.m;
  if (S.startDate && S.trip.includes(c.id)) return monthOfDate(cityArrivalDate(c.id));
  return budgetMonth();
}
function skyMonth(c) {
  return (
    cityMonth(c) ||
    (S.startDate ? monthOfDate(new Date(S.startDate + 'T12:00:00')) : new Date().getMonth() + 1)
  );
}
// say: the month and what it brings, written in the sky ("April · Cherry blossom").
function citySkyline(c, month = skyMonth(c), say = false) {
  if (!c.skyline) return '';
  if (typeof skylineSvg !== 'function')
    return `<figure class="skyline-strip" data-sky="${esc(c.id)}" data-month="${month}"${say ? ' data-when="1"' : ''}></figure>`;
  const se = citySeason(c, month),
    name = se && MONTHS_LONG[month - 1],
    title = `${esc(c.name)} skyline${se ? ` in ${name}${se.word ? `, ${se.word.toLowerCase()}` : ''}` : ''}, drawn for Tandem Roads`;
  return `<figure class="skyline-strip">${say && se ? `<figcaption class="sk-when" aria-hidden="true">${name}${se.word ? ` · ${se.word}` : ''}</figcaption>` : ''}${skylineSvg(c.id, c.skyline, title, se)}</figure>`;
}
// The city's whole year with its skyline (src/year.js, in the same file as the drawing). Until that
// file is in, its place is kept, so the page below doesn't move.
const cityYearHtml = (c, low = false) =>
  typeof yearHtml === 'function'
    ? yearHtml(c, low)
    : `<div class="yr-wait" data-id="${c.id}"${low ? ' data-low="1"' : ''}></div>`;
// A month picked on the page (setMonth in src/budget.js) wins; "Any time" goes back.
function skyMonthTapped(c) {
  skyTap = budgetMonth() ? { id: c.id, m: budgetMonth() } : null;
}
// The city page's way back names the page you came from (your trip, Saved, the map, another
// city...), not "Compare destinations" whatever the way in. Opened straight from a link: Explore.
const CITY_BACK = {
  '': 'Explore',
  trip: 'Your trip',
  saved: 'Saved',
  map: 'Map',
  feed: 'Feed',
  choose: 'Choose',
  country: 'Plan',
  weekend: 'Weekend away',
  compare: 'Side by side',
  duel: 'This or that',
  whereto: 'Your picks',
  budget: 'Budget',
  feel: 'Ideas',
  plan: 'Trip plan',
  log: 'Log',
  story: 'Story',
};
const cityBackLink = (id) =>
  backLinkTo(routeTrail.at(-1) === 'city/' + id ? routeTrail.at(-2) : null, id);
function backLinkTo(from, id = '') {
  const [p, x] = (from ?? '').split('/'),
    label = p === 'city' ? C[x] && x !== id && shortName(C[x]) : CITY_BACK[p],
    href = label ? '#/' + from : '#/';
  return `<a href="${href}">${icon('left')} <span class="back-word">${esc(label || 'Explore')}</span></a>`;
}
function renderCity(id, tab = 'places') {
  if (!validCity(id)) {
    location.hash = '#/';
    return;
  }
  // Fetched alongside the city's details, so both usually land together.
  skylineLoad();
  if (
    !withCities(
      [id],
      () => renderCity(id, tab),
      // The name, summary and cover photo ship with the app, so the real header shows at once.
      () =>
        $('#app > .first-look h1') ||
        ($('#app').innerHTML = loadingPage(
          `<section class="cityhero${heroOpen === id ? ' open' : ''}">${photoTag(id, '', false)}<div class="cityherotext">${landHtml([C[id].country])}<div class="eyebrow">${esc(C[id].country)} · ${esc(C[id].region)}</div><h1>${esc(C[id].name)}</h1>${localName(C[id])}${cityIntro(C[id])}</div></section>`,
        )),
    )
  )
    return;
  const c = C[id];
  if (placeSort === 'nearby' && !S.stays[id]) placeSort = 'popularity';
  if (activeCityId !== id) {
    activeCityId = id;
    cityFilter = tab === 'food' ? 'restaurants' : tab === 'shop' ? 'shop' : 'see';
    experienceFilter = 'all';
    placeQuery = '';
    shopTier = 'all';
    shopStyle = 'all';
    foodHalal = 'all';
    foodVeg = 'all';
    placeSort = 'popularity';
  }
  if (tab === 'food' && !FOOD_FILTERS.includes(cityFilter)) cityFilter = 'restaurants';
  if (tab === 'shop') {
    cityFilter = 'shop';
    placeQuery = '';
    experienceFilter = 'all';
  } else if (cityFilter === 'shop') cityFilter = 'see';
  headerActive('explore');
  // What helps now comes first. Reading about a city: its five sights, when to go and what a day
  // costs, then the list; what makes you smile there, and other cities, wait under the list.
  // Standing in it on your trip: the small things to spot come up, and when to go steps down.
  const here = typeof prHere === 'function' && prHere(c),
    spots = (typeof spCityHtml === 'function' && spCityHtml(c)) || '',
    doors = (typeof jnCityHtml === 'function' && jnCityHtml(c)) || '',
    // A walk a train ride away belongs with the day trips; one that starts here is why you came.
    walkHere = typeof jnStartsHere === 'function' && jnStartsHere(c),
    // On your trip the choice is made: no "Torn between?", no cities like it.
    mine = inTrip(id),
    glance = `<div class="city-mid"><div class="city-mid-main">${cityGlance(c)}</div><div class="city-mid-side">${here ? '' : guideStamps(c)}${cityPrompts(c)}</div></div>`;
  $('#app').innerHTML =
    `<div class="wrap citypage"><div class="backline">${cityBackLink(id)}<div class="actions">${cityAdd(id, false, true)}<a class="btn ghost small" href="#/map/${id}">${icon('map')} City map</a></div></div>${(typeof adHtml === 'function' && adHtml(c)) || ''}<section class="cityhero${heroOpen === id ? ' open' : ''}">${photoTag(c.id, '', false)}<span class="hero-credit">${photoCredit(c.id)}</span><div class="cityherotext">${landHtml([c.country])}<div class="eyebrow">${CITIES.some((x) => x !== c && x.country === c.country) ? `<a class="ch-country" href="#/country/${countrySlug(c.country)}">${esc(c.country)}</a>` : esc(c.country)} · ${esc(c.region)}</div><h1>${esc(c.name)}</h1>${localName(c)}${cityIntro(c)}${cityFeels(c)}${here ? citySkyline(c, skyMonth(c), true) : cityYearHtml(c)}</div></section>${(typeof ptCityHtml === 'function' && ptCityHtml(id)) || ''}${walkHere ? doors : ''}${cityJumpHtml(id, tab)}${cityPhotos(c)}${cityTopFive(c)}${here ? guideStamps(c) + spots : glance}<div class="citytabs">${[
      ['places', 'Sights'],
      ['food', 'Food'],
      ['shop', 'Shopping'],
      ['arrival', 'Practical'],
      ['sources', 'Sources'],
    ]
      .map(
        ([k, t]) =>
          `<button class="${tab === k ? 'active' : ''}" data-action="city-tab" data-id="${id}" data-tab="${k}">${t}</button>`,
      )
      .join(
        '',
      )}</div>${parkNotice(c)}${cityTabHtml(c, tab)}${here ? glance + cityYearHtml(c, true) : spots}${mine ? '' : cpSuggest(c)}${mine ? '' : moreLikeThis(c)}${walkHere ? '' : doors}${alsoFromHere(c)}<div class="resourcebox"><h3>${icon('book')}Your notes for ${esc(c.name)}</h3><div class="field"><textarea data-note="${id}" placeholder="Reservation times, a local tip, reminders…" aria-label="Notes for ${esc(c.name)}">${esc(S.notes[id] || '')}</textarea></div><small class="muted">Kept on this device and in your saved copies.</small></div>${footer()}</div>`;
  qgAfterRender();
  wsAfterRender();
  cityJumpWatch();
  if (tab === 'arrival') prAfterRender();
}
