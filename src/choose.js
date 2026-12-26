// Help me choose: when and how long, then budget, then mood. Tap-only, skippable, and the
// picks update as each answer changes. Also the home search suggestions.
const MOODS = [
    ['food', 'Food'],
    ['nature', 'Nature'],
    ['history', 'History'],
    ['beach', 'Beach'],
    ['bigcity', 'Big city'],
    ['quiet', 'Quiet'],
  ],
  MOOD_WORD = {
    food: 'food',
    nature: 'nature',
    history: 'history and culture',
    beach: 'beaches',
    bigcity: 'big-city energy',
    quiet: 'a quiet pace',
  },
  BAND_STEPS = [1000, 2000, 3500, 5000],
  CHOOSE_DAYS = [
    [3, 'Long weekend'],
    [5, '5 days'],
    [7, '1 week'],
    [10, '10 days'],
    [14, '2 weeks'],
  ];
// Words that lean a city towards a mood (scripts/build.mjs counts them with the same patterns).
const MOOD_WORDS = {
  beach: /beach|island|snorkel|lagoon|reef|surf/g,
  quiet: /quiet|calm|slow|village|unhurried|peaceful/g,
};
let moodCache = null,
  chooseShown = 3,
  chooseView = 'list',
  chooseMap = null,
  choosePicks = [],
  surpriseSeen = [];

// How strongly each city leans towards each mood, as a 0 to 1 standing among all cities.
function moodScores() {
  if (moodCache) return moodCache;
  const raw = {},
    // The hosted build counts these words ahead (c.mw), since summaries arrive after home draws.
    words = (c, k) =>
      c.mw
        ? c.mw[k === 'beach' ? 0 : 1]
        : (
            [c.tagline, c.summary, ...c.items.map((p) => p.name + ' ' + p.summary)]
              .join(' ')
              .toLowerCase()
              .match(MOOD_WORDS[k]) || []
          ).length;
  for (const c of CITIES) {
    const see = c.items.filter((p) => p.kind === 'see'),
      eat = c.items.filter((p) => p.kind === 'eat'),
      count = (types) => see.filter((p) => typesFor(p).some((t) => types.includes(t))).length,
      rank = c.popularity?.tourism?.rank,
      big = (rank ? 1 - rank / 100 : 0) + (c.popularity?.arrivals ? 0.5 : 0);
    // Counted ahead too (c.mc), since the places may arrive after home draws.
    const [food, sights, wild, old, green] = c.mc || [
      eat.length + 2 * eat.filter((p) => p.michelin).length,
      see.length,
      count(['Nature', 'Adventure']),
      count(['History', 'Architecture', 'Spiritual', 'Art']),
      count(['Nature']),
    ];
    raw[c.id] = {
      food,
      nature: sights ? wild / sights : 0,
      history: sights ? old / sights : 0,
      beach: words(c, 'beach'),
      bigcity: big,
      quiet: (big ? 0 : 1) + (sights ? green / sights : 0) * 0.5 + (words(c, 'quiet') ? 0.3 : 0),
    };
  }
  // Editor-set moods (c.mood, 0-3, data/moods.json) lead; the counted signals above only break
  // ties between cities an editor scored the same. Without them, every city high on readership
  // read "Food / Big city" and every small one "Quiet".
  const standing = (get) => {
    const out = {};
    for (const [k] of MOODS) {
      const vals = CITIES.map((c) => get(c, k)).sort((a, b) => a - b),
        below = (x) => {
          let lo = 0,
            hi = vals.length;
          while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (vals[mid] < x) lo = mid + 1;
            else hi = mid;
          }
          return lo;
        };
      for (const c of CITIES)
        (out[c.id] ??= {})[k] = below(get(c, k)) / Math.max(1, vals.length - 1);
    }
    return out;
  };
  const counted = standing((c, k) => raw[c.id][k]);
  moodCache = standing((c, k) => {
    const i = MOODS.findIndex(([m]) => m === k);
    return (c.mood ? c.mood[i] : counted[c.id][k] * 3) + 0.3 * counted[c.id][k];
  });
  return moodCache;
}
// One picture per mood, each from a different city. Food shows a dish, not a skyline.
let moodCovers = null;
function moodCover(k) {
  if (!moodCovers) {
    const ms = moodScores(),
      // Kyoto is the picture at the top of a first visit: not twice on one page.
      used = new Set(['kyoto']);
    moodCovers = {};
    for (const [m] of MOODS) {
      const c = [...CITIES]
        .sort((a, b) => ms[b.id][m] - ms[a.id][m])
        .find((x) => !used.has(x.id) && PHOTO[x.id]);
      used.add(c.id);
      // The dish is named up front (c.dish) for when the city's places are still on their way.
      const dish =
        m === 'food' &&
        (c.dish ||
          c.items.find((p) => p.kind === 'eat' && PHOTO[p.id] && !PHOTO[p.id].context)?.id);
      moodCovers[m] = dish || c.id;
    }
  }
  return moodCovers[k];
}
// Budget bands in US dollars. Currencies close to the dollar get the same round numbers in
// their own money (CA$1,000 rather than CA$1,350).
function bandsUSD() {
  const fx = COSTS.fx[budgetCurrency()] || 1;
  return BAND_STEPS.map((n) => (fx > 0.4 && fx < 2 ? n * fx : n));
}
// The per-person budget band that is active, or 0 when the budget is open or a custom amount.
function chooseBand() {
  const per = B().amount ? budgetUSD() / S.people : 0;
  return bandsUSD().find((b) => Math.abs(b - per) / b < 0.03) || 0;
}
function setBand(usd) {
  B().amount = usd ? Math.round(fromUSD(usd * S.people)) : 0;
}
function chooseAnswered() {
  return Boolean(
    B().warm ||
      B().cool ||
      B().area ||
      B().ideas.length ||
      B().month ||
      B().amount ||
      S.moods.length ||
      B().days !== 7,
  );
}
function chooseSummary() {
  const b = B(),
    out = [];
  out.push(...b.ideas.map(ideaLabel));
  if (b.warm) out.push('somewhere warm');
  if (b.cool) out.push('somewhere cool');
  if (b.area) out.push(b.area);
  if (b.month) out.push(MONTHS_LONG[b.month - 1]);
  out.push(CHOOSE_DAYS.find(([d]) => d === b.days)?.[1].toLowerCase() || `${b.days} days`);
  if (b.amount) out.push(`up to ${cash(budgetUSD() / S.people)} each`);
  if (S.moods.length) out.push(S.moods.map((m) => MOOD_WORD[m]).join(' and '));
  return out.join(' · ');
}
// The answer sits a screen or two below the questions, so a tap up here looked like it did
// nothing. A small bar over the tab bar shows the new answer; tapping it goes there. It steps
// aside once the answer itself is on screen. Used by Help me choose and the budget finder.
let peekFor = '';
function answerPeek(target, ids, text, sub = '') {
  let el = $('#answer-peek');
  if (!el) {
    el = document.createElement('button');
    el.type = 'button';
    el.id = 'answer-peek';
    el.className = 'answer-peek no-print';
    document.body.appendChild(el);
  }
  peekFor = target;
  el.innerHTML = `<span class="cmp-thumbs">${ids.map((id) => photoTag(id, '', false, true)).join('')}</span><span class="ap-text" role="status">${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="mc-go">See ${icon('down')}</span>`;
  answerPeekWatch();
}
function answerPeekWatch() {
  const el = $('#answer-peek');
  if (!el) return;
  const to = peekFor && $(peekFor),
    show = Boolean(to) && to.getBoundingClientRect().top > innerHeight - 150;
  // Gone from the page (another screen opened): forget it, so it can't come back there.
  if (!to) peekFor = '';
  el.hidden = !show;
  document.body.classList.toggle('has-peek', show);
}
addEventListener('scroll', answerPeekWatch, { passive: true });
addEventListener('resize', answerPeekWatch);
document.addEventListener('click', (e) => {
  if (!e.target.closest('#answer-peek')) return;
  $(peekFor)?.scrollIntoView({ block: 'start', behavior: smoothly() });
});
// Home: the remembered answers as one pill, and the Dream / Save / Trip strip.
// A first visit opens on pictures, not tools: six moods, one tap each, straight to three
// cities that fit. It steps aside once you have saved, planned or picked a mood.
let chooseLanding = false,
  // Opened by a mood or a search: just the picks, until all the questions are asked for.
  chooseQuick = false;
function homeFresh() {
  return (
    !S.saved.length &&
    !S.trip.length &&
    !S.moods.length &&
    !S.visited.length &&
    !S.past.length &&
    !tpTrips().length
  );
}
// `tile`: the sample trip story, beside the game, on a first visit.
function homeStart(tile = '') {
  return `<section class="home-start" aria-labelledby="home-start-h"><div class="rowhead"><h2 id="home-start-h">What sounds good?</h2><a class="inline-link" href="#/choose">More ways ${icon('arrow')}</a></div><div class="moodgrid mood-row">${MOODS.map(([k, l]) => `<button class="moodtile" data-action="home-mood" data-id="${k}">${photoTag(moodCover(k), '', true, true)}<span>${l}</span></button>`).join('')}</div><div class="home-more${tile ? '' : ' one'}">${duelLink()}${kindsLink()}${whereToLink()}${tile ? `<div class="home-quick one">${tile}</div>` : ''}</div></section>`;
}
// Too many places to pick from: a game of two pictures at a time (src/duel.js).
function duelLink() {
  return `<a class="duel-link" href="#/duel">${icon('fork')}<span>Can't decide?</span><b>This or that</b></a>`;
}
// Two to four days close to home (src/weekend.js).
function weekendLink() {
  return `<a class="duel-link" href="#/weekend">${icon('car')}<span>Close to home?</span><b>A weekend away</b></a>`;
}
// A cruise, a ski week, a wedding, a trip with a baby: all the app can plan, drawn (src/kinds.js).
function kindsLink() {
  return `<a class="duel-link" href="#/kinds">${icon('ticket')}<span>What kind?</span><b>Every kind of trip</b></a>`;
}
// Two to six friends and one phone (src/whereto.js).
function whereToLink() {
  return `<a class="duel-link" href="#/whereto">${icon('friends')}<span>With friends?</span><b>Pick together</b></a>`;
}
function choosePill() {
  return chooseAnswered()
    ? `<a class="choosepill" href="#/choose">${icon('sliders')}<span>${esc(chooseSummary())}</span><b>Change</b></a>`
    : '';
}

// ---------- Compare up to three cities: pick them here, see them side by side in compare.js ----------
let compareIds = [];
function updateCompareBar() {
  let el = $('#cmpbar');
  if (!el) {
    el = document.createElement('div');
    el.id = 'cmpbar';
    el.className = 'cmpbar no-print';
    document.body.appendChild(el);
  }
  el.hidden = !compareIds.length;
  document.body.classList.toggle('has-compare', compareIds.length > 0);
  el.innerHTML = compareIds.length
    ? `<span class="cmp-thumbs">${compareIds.map((id) => photoTag(id)).join('')}</span><span class="cmp-text">${compareIds.length === 1 ? 'Pick one or two more' : listNames(compareIds.map((id) => C[id].name))}</span><button class="cmp-clear" data-action="cmp-clear" aria-label="Clear comparison">${icon('close')}</button><button class="btn small" data-action="cmp-open" ${compareIds.length < 2 ? 'disabled' : ''}>Compare</button>`
    : '';
}
function toggleCompare(id) {
  if (compareIds.includes(id)) compareIds = compareIds.filter((x) => x !== id);
  else if (compareIds.length >= 3) return toast('Compare up to three at a time.');
  else compareIds.push(id);
  $$(`[data-action="cmp"][data-id="${id}"]`).forEach((b) => {
    const on = compareIds.includes(id);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
    b.innerHTML = icon(on ? 'check' : 'plus') + ' Compare';
  });
  updateCompareBar();
}
// ---------- Search: cities, places and dishes, forgiving of typos ----------
let searchIndex = null;
// Other names people type for a city, besides its own-language name (`local`).
const CITY_NEAR = {
  banff: [
    ['Calgary', 'About 1 h 30 by road from Calgary'],
    ['Canmore', 'Next to Canmore'],
    ['Yoho', 'Next to Yoho National Park'],
  ],
  drumheller: [['Calgary', 'About 1 h 40 by road from Calgary']],
  jasper: [['Edmonton', 'About 4 h by road from Edmonton']],
};
const CITY_ALSO = {
  mecca: ['Makkah', 'Makka'],
  medina: ['Madinah', 'Al Madinah', 'Madina'],
  jeddah: ['Jiddah'],
  jerusalem: ['Al Quds'],
  mumbai: ['Bombay'],
  kolkata: ['Calcutta'],
  chennai: ['Madras'],
  bengaluru: ['Bangalore'],
  varanasi: ['Benares', 'Banaras'],
  kochi: ['Cochin'],
  'ho-chi-minh-city': ['Saigon', 'HCMC'],
  beijing: ['Peking'],
  guangzhou: ['Canton'],
  macau: ['Macao'],
  malacca: ['Melaka'],
  yogyakarta: ['Jogja', 'Jogjakarta'],
  marrakech: ['Marrakesh'],
  fez: ['Fes'],
  cusco: ['Cuzco'],
  'new-york': ['NYC', 'New York'],
  'los-angeles': ['LA'],
  'san-francisco': ['SF'],
  'washington-dc': ['DC'],
  'fuji-five-lakes': ['Mt Fuji', 'Fuji Five Lakes'],
};
function plain(t) {
  return String(t)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
function buildSearchIndex() {
  const out = [];
  for (const c of CITIES) {
    // Equal matches (every city in a country, say) come in the guide's own order.
    const r = cityRanking(c)?.rank ?? 1e4;
    out.push({
      kind: 'city',
      id: c.id,
      label: c.name,
      sub: `City in ${c.country}`,
      t: plain(c.name),
      w: 3,
      r,
    });
    out.push({
      kind: 'city',
      id: c.id,
      label: c.name,
      sub: `In ${c.country}`,
      t: plain(c.country),
      w: 2,
      alt: true,
      r,
    });
    if (c.local)
      out.push({
        kind: 'city',
        id: c.id,
        label: c.name,
        sub: `${c.local.name} · City in ${c.country}`,
        t: plain(c.local.name),
        w: 3,
        alt: true,
      });
    for (const n of CITY_ALSO[c.id] || [])
      out.push({
        kind: 'city',
        id: c.id,
        label: c.name,
        sub: `${n} · City in ${c.country}`,
        t: plain(n),
        w: 3,
        alt: true,
        r,
      });
    // The airport or town next door people type instead: "Calgary" is how you get to Banff.
    for (const [n, why] of CITY_NEAR[c.id] || [])
      out.push({
        kind: 'city',
        id: c.id,
        label: c.name,
        sub: why,
        t: plain(n),
        w: 3,
        alt: true,
        r,
      });
    for (const p of c.items) {
      const what = p.kind === 'eat' ? 'Food' : p.kind === 'shop' ? 'Shopping' : 'Sight';
      out.push({
        kind: 'place',
        id: p.id,
        label: p.name,
        sub: `${what} in ${c.name}`,
        t: plain(p.name),
        w: 1,
      });
      if (p.local)
        out.push({
          kind: 'place',
          id: p.id,
          label: p.name,
          sub: `${p.local.name} · ${what} in ${c.name}`,
          t: plain(p.local.name),
          w: 1,
        });
      for (const d of p.mustOrder || [])
        out.push({
          kind: 'place',
          id: p.id,
          label: d,
          sub: `Dish at ${p.name}, ${c.name}`,
          t: plain(d),
          w: 0,
          dish: true,
        });
    }
  }
  return out;
}
// Edit distance that counts a swapped pair of letters as one slip.
function slips(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}
function searchScore(q, t) {
  if (t === q) return 120;
  if (t.startsWith(q)) return 100;
  const words = t.split(' ');
  if (words.some((w) => w.startsWith(q))) return 80;
  if (t.includes(q)) return 60;
  if (q.length < 4) return 0;
  const max = q.length <= 5 ? 1 : 2;
  let best = 99;
  for (const cand of [t, ...words]) {
    if (cand[0] !== q[0]) continue;
    for (const len of [q.length - 1, q.length, q.length + 1])
      best = Math.min(best, slips(q, cand.slice(0, Math.max(1, len))));
  }
  return best <= max ? 40 - best * 8 : 0;
}
// "temples kyoto", "pizza naples", "museum paris", "beach thailand": a thing and a place in one
// line. When nothing matches the whole line, a city (or else a country) named in it narrows the
// places, and the other words pick among them by name, summary, kind of visit or dish, each word
// from its start, plurals forgiven ("temples" finds a temple). A city with no such place is
// offered itself, so the search never ends in "Nothing matches".
// Places in `cities` whose name, summary, kinds or dishes hold every word, each one at a word's
// start, with plurals and "-ing" forgiven ("hiking" finds hikes, "markets" finds Market). Name
// matches lead, then the usual ranking. Text is kept per place, so a second search is quick.
const thingText = new WeakMap();
function thingPlaces(cities, words, n, skip) {
  const forms = (w) => [
    w,
    ...(w.length > 3 ? [w.replace(/es$/, ''), w.replace(/s$/, '')] : []),
    ...(w.length > 5 && w.endsWith('ing') ? [w.slice(0, -3), w.slice(0, -4)] : []),
  ];
  // The word as typed may start a longer word; a shortened form must end there or take a usual
  // ending, so "skiing" finds Ski Jump but not Cullen skink.
  const end = '(?:e|es|s|ed|er|ers|l?ing)?(?![a-z])';
  const ws = words.map((w) =>
    [...new Set(forms(w))]
      .filter((f) => f.length > 2 || f === w)
      .map((f) => new RegExp(' ' + f.replace(/[^a-z0-9]/g, '\\$&') + (f === w ? '' : end))),
  );
  const text = (p) => {
      let t = thingText.get(p);
      if (t == null) {
        t =
          ' ' +
          plain(
            [p.name, p.summary, ...(p.experienceTypes || []), ...(p.mustOrder || [])].join(' '),
          );
        thingText.set(p, t);
      }
      return t;
    },
    fits = (t) => ws.every((fs) => fs.some((f) => f.test(t)));
  return cities
    .flatMap((c) => (c.items || []).map((x) => ({ p: P[x.id] || x, c })))
    .filter(({ p }) => !skip?.has(p.id) && fits(text(p)))
    .sort(
      (a, b) =>
        fits(' ' + plain(b.p.name)) - fits(' ' + plain(a.p.name)) || comparePlaces(a.p, b.p),
    )
    .slice(0, n)
    .map(({ p, c }) => ({
      kind: 'place',
      id: p.id,
      label: p.name,
      sub: `${p.kind === 'eat' ? 'Food' : p.kind === 'shop' ? 'Shopping' : 'Sight'} in ${c.name}`,
    }));
}
function searchThingIn(q) {
  const line = ` ${q} `,
    hit = (n) => n && line.includes(` ${n} `),
    named = CITIES.filter((c) => hit(plain(shortName(c)))),
    cities = named.length ? named : CITIES.filter((c) => hit(plain(c.country)));
  if (!cities.length) return [];
  const gone = named.length ? named.map((c) => plain(shortName(c))) : [plain(cities[0].country)];
  let rest = line;
  for (const g of gone) rest = rest.replace(` ${g} `, ' ');
  const said = rest.split(' ').filter((w) => w.length > 1),
    plainly = rest
      .replace(ASK_FILL, ' ')
      .split(' ')
      .filter((w) => w.length > 1),
    words = plainly.length ? plainly : said;
  if (!words.length) return [];
  const places = thingPlaces(cities, words, 7);
  return places.length
    ? places
    : named
        .slice(0, 3)
        .map((c) => ({ kind: 'city', id: c.id, label: c.name, sub: `City in ${c.country}` }));
}
const countrySlug = (country) => plain(country).replace(/ /g, '-');
function wishNone() {
  Object.assign(B(), { ideas: [], area: '', cool: false });
}
const REGION_SEARCH = /^(asia|europe|africa|south america|north america|oceania)$/;
// Typing a kind of trip ("beach", "quiet", "big city") rather than a name: offer the same
// one-tap picks as home's mood pictures, ahead of any place that happens to share the word.
const MOOD_SEARCH = {
  food: ['food', 'foodie', 'eat', 'eating', 'cuisine', 'street food'],
  nature: ['nature', 'outdoors', 'outdoor', 'mountains', 'mountain'],
  history: ['history', 'historic', 'culture', 'ancient', 'ruins', 'old town'],
  beach: ['beach', 'beaches', 'island', 'islands', 'seaside', 'coast', 'sun'],
  bigcity: ['big city', 'city break', 'nightlife', 'city life'],
  quiet: ['quiet', 'calm', 'relax', 'relaxing', 'peaceful', 'slow', 'chill'],
};
const MOOD_FILLER =
  /\b(a|an|the|for|trip|trips|holiday|holidays|vacation|getaway|break|place|places|somewhere|ideas?)\b/g;
function searchMood(q) {
  const core = q.replace(MOOD_FILLER, ' ').replace(/\s+/g, ' ').trim();
  if (!core) return null;
  const k = Object.keys(MOOD_SEARCH).find((m) => MOOD_SEARCH[m].includes(core));
  return k
    ? {
        kind: 'mood',
        id: k,
        label: `Trips for ${MOOD_WORD[k]}`,
        sub: 'Three cities that fit, picked for you',
      }
    : null;
}

const ASK_FILL =
  /\b(a|an|and|any|around|at|away|be|best|big|break|but|by|can|cities|countries|country|destinations?|do|during|find|first|for|friend|friends|from|gentle|getaway|go|going|good|great|group|have|house|holidays?|i|ideas?|in|is|it|like|looking|m|me|month|my|near|next|nice|not|of|on|or|our|place|places|plan|planning|please|quite|really|s|season|see|should|show|some|something|somewhere|take|that|the|there|this|time|to|too|two|travel|traveling|travelling|trip|trips|us|vacation|versus|very|visit|vs|want|we|week|weather|where|with|would)\b|\b\d+\b/g;
// Up to twenty people, in digits or words.
const ASK_NUM =
  'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(
    ' ',
  );
const FD_ASK = /\b(?:allerg(?:y|ies|ic)|anaphyla\w*|epipens?|coeliac|celiac)\b/;
const FD_ASK_ALL =
  /\b(?:allerg(?:y|ies|ic)|anaphyla\w*|epipens?|coeliac|celiac|severe|serious|food|foods|tree|nuts?|peanuts?|shellfish|seafood|dairy|milk|eggs?|sesame|soy|gluten|wheat|fish)\b/g;
// "Seoul, Hanoi and Bangkok for two weeks": cities named together are one trip, in the order said.
// Not with "or" or "vs": that is a choice. Returns the trip's row, then each city, or null.
function searchRoute(q) {
  if (/ (?:or|vs|versus) /.test(q)) return null;
  let line = ` ${q} `;
  const got = [];
  for (const [n, c] of CITIES.flatMap((c) =>
    [...new Set([plain(c.name), plain(shortName(c))])].map((n) => [n, c]),
  ).sort((a, b) => b[0].length - a[0].length)) {
    const at = line.indexOf(` ${n} `);
    if (at < 0 || got.some((g) => g.c === c)) continue;
    got.push({ at, c });
    line = line.replace(` ${n} `, ` ${'_'.repeat(n.length)} `);
  }
  // Anything else said ("museums in rome and paris") is a search, not a route.
  const more = line
    .replace(/_+/g, ' ')
    .replace(ASK_FILL, ' ')
    .replace(
      /\b(?:weeks|days?|nights?|then|via|plus|fortnight|with|into|onto|halal|veg\w*)\b/g,
      ' ',
    )
    .trim();
  if (got.length < 2 || got.length > 6 || more) return null;
  const cities = got.sort((a, b) => a.at - b.at).map((g) => g.c);
  return [
    {
      kind: 'route',
      id: cities.map((c) => c.id).join(','),
      pic: cities[0].id,
      label: rdListWords(cities.map(shortName)),
      sub: `One trip, ${cities.length} stops`,
    },
    ...cities.map((c) => ({ kind: 'city', id: c.id, label: c.name, sub: `City in ${c.country}` })),
  ].slice(0, 7);
}
const rdListWords = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
function searchSuggest(query) {
  const q = plain(query);
  if (q.length < 2) return [];
  searchIndex ??= buildSearchIndex();
  // "Weekend", "weekend from London": places close to home (src/weekend.js).
  // "Lisbon friday 5 days": that plan, ready to open (src/soon.js), then the city.
  const soon = lmAsk(q);
  if (soon) return [soon, ...searchSuggest(C[soon.pic].name).slice(0, 1)];
  const slopes = swAsk(q);
  if (slopes) return slopes;
  const wed = wgAsk(q);
  if (wed) return wed;
  const sail = czAsk(q);
  if (sail) return sail;
  const van = vnAsk(q);
  if (van) return van;
  const fairs = fwAsk(q);
  if (fairs) return fairs;
  const near = gwAsk(q) || wtSaid(q);
  if (near) return [near];
  const kind = knAsk(q);
  if (kind) return kind;
  // "Nut allergy", "peanut allergy thailand": the food card first, then what else was said.
  if (FD_ASK.test(q)) {
    const rest = q.replace(FD_ASK_ALL, ' ').replace(ASK_FILL, ' ').replace(/ +/g, ' ').trim(),
      more = rest.length > 1 ? searchSuggest(rest) : [];
    return [
      {
        kind: 'foodcard',
        id: more.find((e) => e.kind === 'city')?.id || '',
        pic: moodCover('food'),
        label: 'Make a food card',
        sub: 'Your allergy in the local language',
      },
      ...more,
    ].slice(0, 7);
  }
  const route = searchRoute(q);
  if (route) return route;
  const out = [];
  for (const e of searchIndex) {
    const s = searchScore(q, e.t);
    if (s) out.push({ ...e, s: s + e.w, fuzzy: s < 60 });
  }
  const mood = searchMood(q);
  if (mood) return [mood, ...searchHits(q, out).filter((e) => !e.fuzzy)].slice(0, 7);
  // "singapore" is the city; "a week in singapore" is a plan.
  const ask = !CITIES.some((c) => plain(c.name) === q) && !REGION_SEARCH.test(q) && searchAsk(q);
  // "food in japan": the places first, its plan after them.
  if (ask?.within) {
    const words = q.replace(ASK_FILL, ' ').replace(/ +/g, ' ').trim();
    return [...searchThingIn(words).slice(0, 5), askRow(ask)];
  }
  // "petra jordan": the city, said with its country.
  const full = CITIES.find((c) => q === plain(`${shortName(c)} ${c.country}`));
  if (full)
    return [{ kind: 'city', id: full.id, label: full.name, sub: `City in ${full.country}` }];
  if (ask) {
    // One thing and nothing else ("hiking"): the picks, then places about it.
    const one = ask.ideas.length === 1 && !IDEAS[ask.ideas[0]] && !q.includes(' ');
    return [
      askRow(ask),
      ...(one || ask.country
        ? searchHits(
            q,
            out.filter((e) => !e.fuzzy),
          ).filter((e) => !e.fuzzy)
        : []),
    ].slice(0, 7);
  }
  if (REGION_SEARCH.test(q)) {
    const r = REGIONS.find((x) => x.toLowerCase() === q);
    return [
      { kind: 'region', id: r, pic: REGION_PIC[r], label: r, sub: 'All its cities' },
      ...[searchAsk(q)].filter(Boolean).map((x) => askRow(x)),
      ...searchHits(q, out).filter((e) => !e.fuzzy),
    ].slice(0, 7);
  }
  if (q.includes(' ') && !out.some((e) => !e.fuzzy)) {
    const thing = searchThingIn(q);
    if (thing.length) return thing;
  }
  return searchHits(q, out);
}
function searchHits(q, out) {
  const seen = new Set();
  const sorted = out
    .sort((a, b) => b.s - a.s || (a.r ?? 1e4) - (b.r ?? 1e4) || a.label.length - b.label.length)
    .filter((e) => {
      const k = e.kind + e.id + (e.dish ? e.label : '');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  // Close spellings ("Did you mean") only when nothing is spelt that way: "hiking" should never
  // offer Hemingway beside a real hike.
  const real = sorted.filter((e) => !e.fuzzy);
  if (!real.length) {
    const words = q.split(' ').filter((w) => w.length > 2);
    const topic = q.length >= 4 && words.length ? thingPlaces(CITIES, words, 7) : [];
    return topic.length ? topic : sorted.slice(0, 3);
  }
  // A handful of hits for a word like "hiking" or "diving": top up with places about it.
  if (real.length < 3 && q.length >= 4) {
    const words = q.split(' ').filter((w) => w.length > 2);
    const have = new Set(real.filter((e) => e.kind === 'place').map((e) => e.id));
    if (words.length) real.push(...thingPlaces(CITIES, words, 7 - real.length, have));
  }
  return real.slice(0, 7);
}
// ---------- The same forgiveness for every other search box ----------
// A city's place search, the trip's city picker, the map, quick places, the log's "Where was
// this?" and the destinations list all filter with this. Every word typed has to be found, in any
// order, with accents and case ignored: "malaga" finds Málaga, "tower tokyo" finds Tokyo Tower.
// Names (`names`) also forgive a slip or two ("kyotto", "colloseum"), but only when nothing is
// spelt that way, so close spellings never crowd out real hits; `more` (summaries, dishes) is
// matched as written. Returns the list in its own order (or `order`'s), name matches first, or
// best guesses first when nothing matched, flagged `close`.
const forgiveWords = new Map();
function forgiveText(key, x, names, more) {
  let m = forgiveWords.get(key);
  if (!m) forgiveWords.set(key, (m = new WeakMap()));
  let t = m.get(x);
  if (!t) {
    const n = names(x).filter(Boolean);
    m.set(
      x,
      (t = {
        n: plain(n.join(' ')),
        all: ' ' + plain([...n, ...(more?.(x) || [])].filter(Boolean).join(' ')),
      }),
    );
  }
  return t;
}
function forgive(list, query, key, names, more, order = (l) => l) {
  const words = plain(query).split(' ').filter(Boolean);
  if (!words.length) return Object.assign(order(list.slice()), { close: false });
  const text = (x) => forgiveText(key, x, names, more),
    exact = order(list.filter((x) => words.every((w) => text(x).all.includes(w))));
  // Name matches lead ("japan" puts Tokyo before Portland's Japanese Garden), each part in order.
  // Within that, a word's start beats its middle: "ramen" is a noodle shop before it is
  // Colonia del Sacramento.
  if (exact.length || words.join('').length < 4) {
    const tiers = [[], [], [], []];
    for (const x of exact) {
      const t = text(x),
        n = ' ' + t.n;
      tiers[
        words.every((w) => n.includes(' ' + w))
          ? 0
          : words.every((w) => t.all.includes(' ' + w))
            ? 1
            : words.every((w) => n.includes(w))
              ? 2
              : 3
      ].push(x);
    }
    return Object.assign(tiers.flat(), { close: false });
  }
  const close = [];
  for (const x of list) {
    const t = text(x);
    let s = 999;
    for (const w of words) {
      s = Math.min(s, t.all.includes(w) ? 60 : w.length >= 4 ? searchScore(w, t.n) : 0);
      if (!s) break;
    }
    if (s) close.push([x, s]);
  }
  return Object.assign(
    close.sort((a, b) => b[1] - a[1]).map(([x]) => x),
    { close: close.length > 0 },
  );
}
// The quiet line above best guesses, so a list of near spellings never looks like a mistake.
function closeNote(query) {
  return `<p class="close-note">${icon('search')}<span>Closest to “${esc(query.trim())}”</span></p>`;
}
// One line of the suggestion list. `asked`: the words it stands for, when nothing was typed.
const sgRow = (e) =>
  `<button role="option" data-action="${e.kind === 'mood' ? 'home-mood' : e.kind === 'region' ? 'region' : 'sg'}"${e.kind === 'region' ? ' data-jump' : ''} data-kind="${e.kind}" data-id="${e.id}"${e.asked ? ` data-asked="${e.asked}"` : ''}>${e.pic ? visualTag(e.pic) : e.kind === 'mood' ? visualTag(moodCover(e.id)) : e.kind === 'city' ? photoTag(e.id) : visualTag(e.id)}<span><strong>${esc(e.label)}</strong><small>${e.fuzzy ? 'Did you mean this? ' : ''}${esc(e.sub)}</small></span>${icon('arrow')}</button>`;
function renderSuggest(query) {
  const el = $('#search-suggest');
  if (!el) return;
  const list = searchSuggest(query);
  el.hidden = plain(query).length < 2;
  // Looking for the pilgrimage itself: its plan leads (src/journey.js).
  const doors = typeof jnSearchHtml === 'function' ? jnSearchHtml(query) : '';
  const same = (b) => [b.dataset.kind, b.dataset.id, b.textContent].join('|'),
    was = new Map([...el.querySelectorAll('button')].map((b) => [same(b), b]));
  el.innerHTML =
    list.length || doors
      ? doors + list.map(sgRow).join('')
      : `<p class="sg-none">Nothing matches that. <a href="#/choose">Let us help you choose</a>.</p>`;
  // The list is drawn again when more places arrive (typedAgain). A line that stays is the same
  // button as before, so a tap already on its way to it still lands.
  for (const b of el.querySelectorAll('button')) {
    const old = was.get(same(b));
    if (old) b.replaceWith(old);
  }
}

document.addEventListener('click', (e) => {
  // A link to Help me choose means all of it; the way back from a city keeps what was there.
  const link = e.target.closest('a[href="#/choose"]');
  if (link && !link.closest('.backline')) chooseQuick = false;
  const t = e.target.closest('[data-action]');
  if (!t) {
    if (!e.target.closest('.door')) $('#search-suggest')?.setAttribute('hidden', '');
    return;
  }
  const a = t.dataset.action,
    id = t.dataset.id;
  if (a === 'home-mood') {
    S.moods = [id];
    wishNone();
    persist();
    chooseLanding = true;
    location.hash = '#/choose';
  } else if (a === 'ch-month') {
    B().month = Number(id);
    rerenderChoose();
  } else if (a === 'ch-days') {
    const band = chooseBand();
    B().days = Number(id);
    if (band) setBand(band);
    rerenderChoose();
  } else if (a === 'ch-band') {
    setBand(Number(id));
    rerenderChoose();
  } else if (a === 'ch-people') {
    const band = chooseBand();
    S.people = Math.min(12, Math.max(1, S.people + Number(t.dataset.dir)));
    if (band) setBand(band);
    rerenderChoose();
  } else if (a === 'ch-mood') {
    S.moods = S.moods.includes(id) ? S.moods.filter((x) => x !== id) : [...S.moods, id].slice(-2);
    rerenderChoose();
  } else if (a === 'ch-view') {
    chooseView = id;
    renderChooseResults();
  } else if (a === 'ch-idea') {
    if (id === 'area') B().area = '';
    else if (id === 'cool') B().cool = false;
    else B().ideas = B().ideas.filter((k) => k !== id);
    rerenderChoose();
  } else if (a === 'ch-warm') {
    B().warm = !B().warm;
    if (B().warm) B().cool = false;
    rerenderChoose();
  } else if (a === 'ch-all') {
    chooseQuick = false;
    route();
  } else if (a === 'ch-more') {
    chooseShown += 6;
    renderChooseResults();
  } else if (a === 'ch-surprise') withTap(chooseSurprise);
  else if (a === 'ch-send') chooseSend();
  else if (a === 'cmp') {
    e.stopPropagation();
    toggleCompare(id);
  } else if (a === 'cmp-clear') {
    const was = compareIds;
    compareIds = [];
    was.forEach((x) => {
      compareIds = [x];
      toggleCompare(x);
    });
    updateCompareBar();
  } else if (a === 'cmp-open') location.hash = '#/compare/' + compareIds.join(',');
  else if (a === 'sg') {
    const q = plain(t.dataset.asked || $('#browse-search').value),
      ask = /^(ask|country)$/.test(t.dataset.kind) && searchAsk(q);
    // "Paris with a wheelchair" opens Paris, and is remembered for its plan.
    if (!ask && wishChairSaid(q)) wishChairOn();
    // "Where to go with a baby", "Denmark with a 10 month old": so is who is along.
    if (ask) wishKids = lmKids(` ${q} `);
    if (ask) {
      askGo(ask);
      if (ask.country) location.hash = '#/country/' + id;
    } else if (t.dataset.kind === 'route') withTap(() => routeGo(id.split(','), q));
    else if (t.dataset.kind === 'foodcard') withTap(() => foodOpen(id));
    else if (t.dataset.kind === 'soon') lmGo(id);
    else if (t.dataset.kind === 'wed') {
      S.wed = cleanWed({ ...S.wed, on: true });
      persist();
      tripTab = 'plan';
      if (location.hash === '#/trip') renderTrip();
      else location.hash = '#/trip';
    } else if (t.dataset.kind === 'weekend') location.hash = '#/weekend' + id;
    else if (t.dataset.kind === 'whereto') location.hash = '#/whereto';
    else if (t.dataset.kind === 'kinds') location.hash = '#/kinds' + (id && '/' + id);
    else if (t.dataset.kind === 'city')
      location.hash = '#/city/' + id + (t.dataset.tab ? '?tab=' + t.dataset.tab : '');
    else {
      placeList = [];
      openPlace(id);
    }
    $('#search-suggest')?.setAttribute('hidden', '');
  }
});
document.addEventListener('change', (e) => {
  const { id, value } = e.target,
    // The same step in the new home's money: "Up to $2,000" becomes "Up to CA$2,000".
    step = bandsUSD().indexOf(chooseBand());
  if (id === 'ch-origin' || id === 'ch-from') B().origin = value;
  else if (id === 'ch-when') B().month = Number(value);
  else if (id === 'ch-long') B().days = Number(value);
  else if (id === 'ch-spend') {
    if (Number(value) >= 0) setBand(Number(value));
  } else return;
  if (step >= 0 && id !== 'ch-spend') setBand(bandsUSD()[step]);
  rerenderChoose();
});
// The suggestion list works from the keyboard like any search: down arrow into the list, up and
// down through it, up from the top back to typing, Escape closes it and keeps what was typed.
document.addEventListener('keydown', (e) => {
  const box = $('#search-suggest');
  if (!box || !(e.target.id === 'browse-search' || box.contains(e.target))) return;
  const opts = [...box.querySelectorAll('button, a')],
    at = opts.indexOf(e.target),
    input = $('#browse-search');
  if (e.target === input && e.key === 'Enter') {
    // Without this the same press would also land on Close, which a new sheet puts the focus on.
    e.preventDefault();
    opts.find((o) => o.matches('button'))?.click();
  } else if (e.key === 'Escape' && !box.hidden) {
    input?.focus();
    box.hidden = true;
  } else if (e.key === 'ArrowDown' && !box.hidden && opts.length) {
    e.preventDefault();
    opts[Math.min(at + 1, opts.length - 1)].focus();
  } else if (e.key === 'ArrowUp' && at >= 0) {
    e.preventDefault();
    (at ? opts[at - 1] : input)?.focus();
  }
});
