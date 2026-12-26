// Discovery, transparent rankings, dietary evidence and accommodation origins.
const ART = DATA.art || {},
  POP = DATA.popularity || {};
const TYPES = [
  'Nature',
  'Architecture',
  'History',
  'Technology',
  'Art',
  'Food',
  'Shopping',
  'Adventure',
  'Spiritual',
  'Viewpoint',
  'Entertainment',
];
let browseSort = 'fresh', // today's six (src/fresh.js), else the order of home's row and grids
  experienceFilter = 'all',
  placeQuery = '',
  foodHalal = 'all',
  foodVeg = 'all',
  placeView = 'cards',
  shopTier = 'all',
  shopStyle = 'all',
  activeCityId = '';
let stayMap = null,
  stayMarker = null,
  stayDraft = null,
  stayCity = '',
  staySearchResults = [],
  staySearchAbort = null,
  staySearchTime = 0,
  staySearchSequence = 0;
const geocodeCache = new Map();
function validCoords(lat, lon) {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  );
}
function normalStay(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !validCoords(v.lat, v.lon)) return null;
  return {
    label: String(v.label || 'My stay').slice(0, 180),
    address: String(v.address || '').slice(0, 350),
    lat: v.lat,
    lon: v.lon,
  };
}
function parseStayCoordinates(value) {
  const s = String(value || '').trim();
  let m = s.match(/^\s*(-?\d{1,3}(?:\.\d+)?)\s*[,;]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!m) {
    try {
      const u = new URL(s);
      if (!/(^|\.)google\.[a-z.]+$/.test(u.hostname) && u.hostname !== 'maps.google.com')
        return null;
      const pin = u.href.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/);
      m = pin || u.href.match(/@(-?[\d.]+),(-?[\d.]+)/);
      if (!m) {
        const q =
          u.searchParams.get('query') || u.searchParams.get('q') || u.searchParams.get('ll') || '';
        m = q.match(/^(-?[\d.]+),\s*(-?[\d.]+)$/);
      }
    } catch (e) {
      return null;
    }
  }
  if (!m) return null;
  const lat = Number(m[1]),
    lon = Number(m[2]);
  return validCoords(lat, lon) ? { lat, lon } : null;
}
function fromStay(p) {
  return S.stays?.[p.cityId] ? hav(S.stays[p.cityId], p) : null;
}
function distanceText(km) {
  return km < 1
    ? `${Math.round((km * 1000) / 10) * 10} m`
    : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}
function typesFor(p) {
  return Array.isArray(p.experienceTypes) && p.experienceTypes.length
    ? p.experienceTypes
    : [p.kind === 'eat' ? 'Food' : p.kind === 'shop' ? 'Shopping' : 'History'];
}
function typeChips(p, most = 9) {
  return typesFor(p)
    .slice(0, most)
    .map((t) => `<span class="typechip type-${t.toLowerCase()}">${esc(t)}</span>`)
    .join('');
}
function artTag(id, cls = '', lazy = true) {
  const a = ART[id];
  return a
    ? `<img src="${esc(a.data)}" alt="${esc(a.alt)}" class="art${cls ? ' ' + esc(cls) : ''}" ${lazy ? 'loading="lazy"' : ''} decoding="async">`
    : '';
}
// An illustration only leads when there is no real photograph of the place itself.
function leadsWithArt(id) {
  return Boolean(ART[id]) && !(PHOTO[id] && !PHOTO[id].context);
}
function visualTag(id, cls = '', lazy = true, small = false) {
  return leadsWithArt(id) ? artTag(id, cls, lazy) : photoTag(id, cls, lazy, small);
}
function artCaption(id) {
  return P[id]?.kind === 'eat'
    ? 'Original AI cuisine illustration · not a photograph of the venue, its current menu or proof of dietary suitability'
    : 'Original AI illustration · interpretive scene, not a documentary photograph';
}
function visualBadge(id) {
  return leadsWithArt(id)
    ? '<span class="photo-context art-badge"><span class="pc-l">Original AI illustration</span><span class="pc-s">AI art</span></span>'
    : contextBadge(id);
}
function starterArt(t) {
  return `<div class="starter-art">${artTag('starter-' + t.id)}<span>Original AI illustration</span></div>`;
}
function rankPool(p) {
  return C[p.cityId].items
    .map((x) => P[x.id])
    .filter(
      (x) =>
        x.kind === p.kind &&
        (p.kind !== 'eat' || (x.venueType === 'restaurant') === (p.venueType === 'restaurant')),
    );
}
// ---------------------------------------------------------------------------
// Why a sight stands where it does. Three things count, and each is shown on the place's sheet:
//   read   how many people read its Wikipedia article in a year (months in the news count as usual ones)
//   world  in how many languages Wikipedia has an article on it: known far from home, not only in English
//   pick   our editors' own judgment for a first visit (priority 1 to 3)
// Each is 0 to 1 beside the city's other sights; the score is their weighted mean, our own judgment
// counting most. A sight with no article of its own (a food street, a gorilla trek) takes the middle
// of the sights our editors rate alike, and never less than one they rate lower,
// so it is never last just for having no article. Food and shops have no figures and keep our
// editors' order. Other sites' ratings and review counts are not stored or ranked: their terms do
// not allow it.
// ---------------------------------------------------------------------------
const RANK_WEIGHT = { read: 0.3, world: 0.25, pick: 0.45 };
// A day trip stands a little lower: Modena is no sight of Bologna. Less so for a first-visit pick.
const OUT_OF_TOWN = { 1: 0.1, 2: 0.15, 3: 0.15 };
const PICKED = { 1: 1, 2: 0.5 };
const readersOf = (p) => p.signals?.wikipedia?.views || 0,
  languagesOf = (p) => p.signals?.languages?.count || 0;
const poolKey = (p) =>
  p.cityId + '|' + p.kind + (p.kind === 'eat' ? '|' + (p.venueType === 'restaurant') : '');
const poolCache = new Map();
function poolStats(p) {
  const k = poolKey(p);
  if (poolCache.has(k)) return poolCache.get(k);
  const pool = rankPool(p),
    parts = new Map(),
    score = new Map();
  if (p.kind === 'see') {
    // By size, not by place in the row: a tenth of the readers of the city's best-read sight is
    // half way down, a hundredth is the bottom.
    const near = (v, most) => (v ? Math.max(0, 1 - Math.log10(most / v) / 2) : null),
      reads = Math.max(...pool.map(readersOf)),
      langs = Math.max(...pool.map(languagesOf));
    for (const x of pool) {
      const read = near(readersOf(x), reads),
        l = languagesOf(x),
        world = l ? Math.max(0, 1 - Math.log2(langs / l) / 4) : null,
        pick = PICKED[x.priority] || 0;
      parts.set(x.id, { read, world, pick });
      if (read === null) continue;
      const w = world === null ? 0 : RANK_WEIGHT.world,
        away = x.excursion || hav(C[x.cityId], x) > 15 ? OUT_OF_TOWN[x.priority || 3] : 0;
      score.set(
        x.id,
        (RANK_WEIGHT.read * read + w * (world || 0) + RANK_WEIGHT.pick * pick) /
          (RANK_WEIGHT.read + w + RANK_WEIGHT.pick) -
          away,
      );
    }
    const known = pool.filter((x) => score.has(x.id)),
      best = Math.max(0, ...score.values());
    let low = 0;
    for (const n of [3, 2, 1]) {
      const alike = known
          .filter((x) => (x.priority || 3) === n)
          .map((x) => score.get(x.id))
          .sort((a, b) => a - b),
        // The middle for a first-visit pick, the lower quarter for the rest.
        at = alike[Math.floor((alike.length - 1) / (n === 1 ? 2 : 4))];
      low = Math.max(
        low + 0.001,
        at === undefined ? { 1: best + 0.001, 2: 0.3, 3: 0.1 }[n] : at - 0.001,
      );
      for (const x of pool) if (!score.has(x.id) && (x.priority || 3) === n) score.set(x.id, low);
    }
    // A first-visit pick leads the list, and all of them stand above the extras, however famous.
    const firsts = pool.filter((x) => x.priority === 1).map((x) => score.get(x.id));
    if (firsts.length) {
      const top = { 2: Math.max(...firsts), 3: Math.min(...firsts) };
      for (const x of pool)
        if (x.priority !== 1 && score.get(x.id) >= top[x.priority || 3])
          score.set(x.id, top[x.priority || 3] - 0.001 + score.get(x.id) / 10000);
    }
  }
  const ranked = [...score.keys()].sort(
      (a, b) => score.get(b) - score.get(a) || P[a].priority - P[b].priority,
    ),
    stats = {
      parts,
      score,
      rank: new Map(ranked.map((id, i) => [id, i + 1])),
      ranked: ranked.length,
      size: pool.length,
    };
  poolCache.set(k, stats);
  return stats;
}
function popularityRank(p) {
  return poolStats(p).rank.get(p.id) ?? null;
}
function popularityScore(p) {
  return poolStats(p).score.get(p.id) ?? null;
}
// The one reason worth a glance, as [drawing, words]. The strongest true thing first; a sight that
// is neither famous nor a first-visit pick says so kindly.
function rankWhy(p) {
  if (p.kind !== 'see') return p.priority === 1 ? ['waypost', 'First-visit pick'] : null;
  const l = languagesOf(p);
  if (l >= 70) return ['globe', 'World famous'];
  if (p.signals?.heritage) return ['arch', 'World Heritage'];
  if (poolStats(p).parts.get(p.id)?.read === 1) return ['book', 'Most looked up'];
  if (p.priority === 1) return ['waypost', 'First-visit pick'];
  if (l >= 30) return ['globe', 'Widely known'];
  return (popularityRank(p) || 0) <= poolStats(p).ranked / 2
    ? ['book', 'Often looked up']
    : ['leaf', 'Less known'];
}
function whyMark(p) {
  const w = rankWhy(p);
  return w ? `<span class="whymark">${icon(w[0])}${w[1]}</span>` : '';
}
const compact = (n) =>
  n >= 1e6
    ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'm'
    : n >= 1e3
      ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'k'
      : String(n);
function comparePlaces(a, b, sort = placeSort) {
  if (sort === 'nearby') {
    const x = fromStay(a),
      y = fromStay(b);
    return (x ?? Infinity) - (y ?? Infinity) || a.priority - b.priority;
  }
  if (sort === 'cost') return a.price[0] - b.price[0];
  if (sort === 'recommended') return a.priority - b.priority;
  // Food and shops have no figures: MICHELIN picks first, then our editors' order.
  const fallback = (p) => (p.michelin ? -0.9 + p.michelin.stars * 0.1 : -1);
  return (
    (popularityScore(b) ?? fallback(b)) - (popularityScore(a) ?? fallback(a)) ||
    a.priority - b.priority
  );
}
function matchesDiet(p) {
  const d = p.dietary || {},
    hasEvidence = Array.isArray(d.evidence) && d.evidence.length > 0;
  if (
    foodHalal !== 'all' &&
    (!hasEvidence ||
      !(
        foodHalal === 'certified' ? ['certified'] : ['certified', 'operator-stated', 'options']
      ).includes(d.halal))
  )
    return false;
  if (
    foodVeg !== 'all' &&
    (!hasEvidence ||
      !(
        foodVeg === 'vegan'
          ? ['vegan']
          : foodVeg === 'fully'
            ? ['fully-vegetarian', 'vegan']
            : ['fully-vegetarian', 'vegan', 'options']
      ).includes(d.vegetarian))
  )
    return false;
  return true;
}
function dietaryLabels(p) {
  const d = p.dietary || {},
    labels = [];
  if (d.halal === 'certified') labels.push(['Halal · certified', 'halal']);
  else if (d.halal === 'operator-stated') labels.push(['Halal · operator stated', 'halal']);
  else if (d.halal === 'options') labels.push(['Halal options · check dish', 'halal']);
  if (d.vegetarian === 'vegan') labels.push(['Plant-based menu', 'veggie']);
  else if (d.vegetarian === 'fully-vegetarian') labels.push(['Vegetarian menu', 'veggie']);
  else if (d.vegetarian === 'options') labels.push(['Vegetarian options', 'veggie']);
  return labels.map(([x, k]) => `<span class="dietchip ${k}">${x}</span>`).join('');
}
function dietaryDetail(p) {
  if (p.kind !== 'eat') return '';
  const d = p.dietary || {};
  return `<section class="dietary-detail"><h3>Food that fits you</h3><div class="actions">${dietaryLabels(p) || '<span class="pill gray">Dietary status unverified</span>'}</div><p>${esc(d.note || 'Ask this venue about the specific dish, ingredients and preparation. No halal or vegetarian evidence has been verified for this stop.')}</p><small>Halal: ${esc({ certified: 'certifier evidence linked', 'operator-stated': 'operator claim; no independent certification established', options: 'specific options only; verify preparation', none: 'not halal', unverified: 'not verified' }[d.halal] || 'not verified')}. Vegetarian: ${esc({ vegan: 'plant-based menu', 'fully-vegetarian': 'vegetarian menu', options: 'some dishes only', none: 'no verified options', unverified: 'not verified' }[d.vegetarian] || 'not verified')}. Vegetarian food may contain alcohol and is not automatically halal. Check sauces, stock, shared preparation and the current branch menu.</small><div class="source-links">${(d.evidence || []).map((x) => external(x.url, esc(x.label || x.title || 'Dietary source') + ' ↗') + ` <span>retrieved ${esc(x.checked || DATA.retrieved)}</span>`).join('<br>')}</div></section>`;
}
// What a city's place search reads: names forgive slips, the rest is matched as written.
const cityPlaceNames = (p) => [p.name, p.local?.name, p.area, p.cuisine],
  cityPlaceMore = (p) => [
    p.summary,
    ...(p.mustOrder || []),
    ...typesFor(p),
    p.michelin ? 'michelin star ' + p.michelin.label : '',
  ];
function getCityPlaces(c) {
  const list = c.items
    .map((p) => P[p.id])
    .filter(
      (p) =>
        (cityFilter === 'all' ||
          p.kind === cityFilter ||
          (cityFilter === 'saved' && saved(p.id)) ||
          (cityFilter === 'restaurants' && p.kind === 'eat' && p.venueType === 'restaurant') ||
          (cityFilter === 'michelin' && p.michelin)) &&
        (experienceFilter === 'all' || typesFor(p).includes(experienceFilter)) &&
        (!(foodHalal !== 'all' || foodVeg !== 'all') || (p.kind === 'eat' && matchesDiet(p))),
    );
  return forgive(list, placeQuery, 'city', cityPlaceNames, cityPlaceMore, (l) =>
    l.sort(comparePlaces),
  );
}
function cityRanking(c, metric = browseSort) {
  if (metric === 'arrivals') {
    const a = c.popularity?.arrivals;
    return a
      ? {
          rank: a.rank,
          value: (a.count / 1e6).toFixed(1) + 'm international arrivals',
          short: (a.count / 1e6).toFixed(1) + 'm visitors from abroad',
          label: 'Global arrivals rank · ' + a.year,
          source: a.url,
        }
      : null;
  }
  const a = c.popularity?.tourism;
  return a
    ? {
        rank: a.rank,
        value: 'Global tourism index · ' + a.year,
        label: 'Euromonitor overall destination index',
        source: a.url,
      }
    : null;
}
// Map list order: the most-visited countries first (UN Tourism international arrivals), then
// within each country its most popular places: the published tourism index rank where there is
// one, then how many people read about the city's sights on Wikipedia.
const ARRIVALS = DATA.countryArrivals?.countries || {};
function cityReaders(c) {
  return c.items.reduce((sum, it) => sum + (P[it.id]?.signals?.wikipedia?.views || 0), 0);
}
let cityVisitOrder;
function citiesByVisits() {
  if (cityVisitOrder) return cityVisitOrder;
  const arr = (c) => ARRIVALS[c.country]?.arrivals ?? -1,
    idx = (c) => c.popularity?.tourism?.rank ?? Infinity,
    readers = new Map(CITIES.map((c) => [c.id, cityReaders(c)]));
  cityVisitOrder = [...CITIES].sort(
    (a, b) =>
      arr(b) - arr(a) ||
      a.country.localeCompare(b.country) ||
      idx(a) - idx(b) ||
      readers.get(b.id) - readers.get(a.id) ||
      a.name.localeCompare(b.name),
  );
  return cityVisitOrder;
}
function countryVisitors(country) {
  const a = ARRIVALS[country];
  return a ? `${compact(a.arrivals)} visitors a year` : '';
}
