// Compare two or three cities side by side (#/compare/<id>,<id>[,<id>]).
// Choosing between places is where people stall, so this page answers the few things that
// usually decide it, picture first and with as few words as we can:
//   - each city's photo and its drawn skyline at the top, with what it wins as small stamps
//   - then one row per question: feel, weather in your month, best months, a day's cost, getting
//     there, getting around, crowds that month, after dark, English, days to see it
//   - meters and icons, not sentences; the best answer in a row gets the orange mark
// Everything comes from data the app already has (moodScores, c.climate, c.dailyBudget,
// flightHours, c.guide transit, COSTS.seasons, c.safe, c.countryGuide english). There are
// no outside ratings here: see roam data source rules.

const CP_MAX = 3;
const CP_CROWD = ['', 'Quiet', 'Moderate', 'Busy', 'Very busy'];
const CP_NIGHT = ['', 'Ride home', 'Lit streets', 'Easy'];
const CP_TRANSIT = ['', 'Car needed', 'Taxis help', 'Fair', 'Good', 'Great'];
const CP_ENGLISH = ['', 'Little', 'Some', 'Common', 'Wide'];

// How busy the month is: the city's season that month (COSTS.seasons, the same quiet to very
// busy colours as the When to go strip), so the row changes with the month you pick.
const CP_SEASON = { L: 1, S: 2, H: 3, P: 4 };
const cpCrowd = (c, m) => CP_SEASON[COSTS.seasons?.[c.id]?.[m]] || null;

// The month the page talks about: the one picked on Choose, else this month.
// A column is narrow on a phone: the name without its region or park note
// ("Sequoia and Kings Canyon (Three Rivers)" -> "Sequoia and Kings Canyon").
const cpName = (c) => shortName(c).replace(/\s*\([^)]*\)$/, '') || c.name;

// Back goes where you came from: the city page (from Torn between?), Choose, else Explore.
let cpFrom = '';
function cpBackLink() {
  if (prevRoutePath != null && !prevRoutePath.startsWith('compare')) cpFrom = prevRoutePath;
  const [p, id] = cpFrom.split('/');
  const [href, label] =
    p === 'city' && C[id]
      ? [`#/city/${id}`, shortName(C[id])]
      : p === 'choose'
        ? ['#/' + cpFrom, 'Choose']
        : ['#/', 'Explore'];
  return `<a href="${href}">${icon('left')} ${esc(label)}</a>`;
}

const cpMonth = () => (B().month ? B().month - 1 : new Date().getMonth());

function cpFacts(c, o, m) {
  const ms = moodScores()[c.id] || {},
    w = c.climate,
    d = c.dailyBudget;
  return {
    // The city's own three feel tags (data/moods.json); older data falls back to its top moods.
    feel: c.feel?.length
      ? c.feel.map((t) => ['tag', t])
      : MOODS.map(([k]) => k)
          .sort((a, b) => (ms[b] || 0) - (ms[a] || 0))
          .slice(0, 2)
          .map((k) => ['mood', k]),
    wx: w ? { hi: w.hi[m], lo: w.lo[m], wet: w.wet[m] } : null,
    best: c.bestMonths.includes(m + 1),
    day: d ? toUSD((d[0] + d[1]) / 2, c.currency) : null,
    fly: o ? flightHours(c, o) : null,
    transit: c.guide?.transit?.[0] || null,
    crowd: cpCrowd(c, m),
    night: c.safe?.night || null,
    english: c.countryGuide?.english?.[0] || null,
    days: c.days || null,
  };
}

// Which column answers a row best; ties share the mark, and a row where all agree marks none.
function cpBest(vals, better) {
  const known = vals.filter((v) => v !== null && v !== undefined);
  if (known.length < 2) return [];
  const top = better === 'low' ? Math.min(...known) : Math.max(...known);
  if (known.every((v) => v === top)) return [];
  return vals.map((v, i) => (v === top ? i : -1)).filter((i) => i >= 0);
}

// A tiny meter of road segments, shared with the quick guide's look (qg-meter in look.css).
const cpMeter = (n, of, label) =>
  n ? qgMeter(n, of, label) : '<span class="cp-none" aria-label="Not known">–</span>';

// Weather in a month: an icon, the usual high and low, and rainy days as drops (one per 4 days
// with 1 mm or more past 2: London's 8 shows 2, Tokyo's July 11 shows 3, Bangkok's September 4).
function cpWx(w) {
  if (!w) return '<span class="cp-none" aria-label="Not known">–</span>';
  const [ico, word] = pkSky(w);
  return `<span class="cp-wx" role="img" aria-label="${esc(word)}, about ${w.hi}° by day, ${w.lo}° at night, ${w.wet} rain days">${icon(ico)}<b>${w.hi}°</b><small>${w.lo}°</small></span><span class="cp-drops" aria-hidden="true">${Array.from({ length: 4 }, (_, i) => `<i class="${w.wet > i * 4 + 2 ? 'on' : ''}"></i>`).join('')}</span>`;
}

function cpMonths(c, m) {
  return `<span class="cp-months" role="img" aria-label="Best in ${esc(listNames(c.bestMonths.map((x) => MONTHS_LONG[x - 1])))}">${MONTHS.map((n, i) => `<i class="${c.bestMonths.includes(i + 1) ? 'on' : ''}${i === m ? ' now' : ''}" title="${n}"></i>`).join('')}</span><small class="cp-when-words" aria-hidden="true">${seasonShort(c.bestMonths) || 'All year'}</small>`;
}

// One row: an icon and a short title over the cells, one per city.
function cpRow(key, ico, title, cells, best = []) {
  return `<section class="cp-row" data-row="${key}"><h3>${icon(ico)}<span>${title}</span></h3><div class="cp-cells">${cells.map((h, i) => `<div class="cp-cell${best.includes(i) ? ' win' : ''}">${h}</div>`).join('')}</div></section>`;
}

// What each city wins, as at most two stamps under its picture.
const CP_WINS = [
  ['best', 'sun', 'In season'],
  ['day', 'coin', 'Costs less'],
  ['fly', 'plane', 'Closer'],
  ['transit', 'train', 'Easy transit'],
  ['crowd', 'friends', 'Calmer'],
  ['night', 'moon', 'Easy at night'],
  ['english', 'chat', 'More English'],
];

function renderCompare(arg = '') {
  headerActive('explore');
  const ids = [...new Set(arg.split(','))].filter(validCity).slice(0, CP_MAX);
  if (ids.length < 2) {
    location.hash = '#/';
    return;
  }
  compareIds = ids;
  updateCompareBar();
  skylineLoad();
  if (
    !withCities(
      ids,
      () => renderCompare(arg),
      () =>
        ($('#app').innerHTML = loadingPage(
          `<div class="cp-heads" style="--n:${ids.length}">${ids.map((id) => `<div class="cp-head"><div class="cp-photo">${photoTag(id, '', false, true)}</div><strong>${esc(C[id].name)}</strong></div>`).join('')}</div>`,
        )),
    )
  )
    return;
  const cs = ids.map((id) => C[id]),
    o = budgetOrigin() || ORIGIN[guessOrigin()] || null,
    m = cpMonth(),
    f = cs.map((c) => cpFacts(c, o, m)),
    col = (k) => f.map((x) => x[k]),
    flyH = f.map((x) => (x.fly ? (x.fly.ground ? 2 : x.fly.h) : null)),
    best = {
      best: col('best').every(Boolean)
        ? []
        : col('best')
            .map((v, i) => (v ? i : -1))
            .filter((i) => i >= 0),
      day: cpBest(
        col('day').map((v) => (v === null ? null : niceRound(v))),
        'low',
      ),
      fly: cpBest(flyH, 'low'),
      transit: cpBest(col('transit'), 'high'),
      crowd: cpBest(col('crowd'), 'low'),
      night: cpBest(col('night'), 'high'),
      english: cpBest(col('english'), 'high'),
    },
    wins = cs.map((_, i) => CP_WINS.filter(([k]) => best[k].includes(i)).slice(0, 2)),
    n = cs.length,
    mood = (c, [kind, k]) => {
      if (kind === 'mood')
        return `<span class="cp-mood">${photoTag(moodCover(k), '', true, true)}<small>${MOODS.find((x) => x[0] === k)[1]}</small></span>`;
      const pic = feelPhoto(c, k);
      return `<span class="cp-mood">${pic ? photoTag(pic, '', true, true) : `<span class="photo cp-mood-ico" aria-hidden="true">${icon(feelIcon(k))}</span>`}<small>${esc(FEEL[k]?.label || k)}</small></span>`;
    };

  const heads = `<div class="cp-heads" style="--n:${n}">${cs
    .map(
      (c, i) =>
        `<div class="cp-head"><a class="cp-photo" href="#/city/${c.id}" aria-label="Open ${esc(c.name)}">${photoTag(c.id, '', false, true)}</a>${c.skyline && typeof skylineSvg === 'function' ? `<div class="skyline-strip cp-sky" aria-hidden="true">${skylineSvg(c.id, c.skyline, '', citySeason(c, cpMonth() + 1))}</div>` : ''}<strong title="${esc(c.name)}">${esc(cpName(c))}</strong><small>${esc(c.country)}</small>${wins[i].length ? `<span class="cp-wins">${wins[i].map(([, ico, w]) => `<em>${icon(ico)}${w}</em>`).join('')}</span>` : ''}<button class="cp-drop iconbtn" data-action="cp-drop" data-id="${c.id}" aria-label="Take ${esc(c.name)} out">${icon('close')}</button></div>`,
    )
    .join(
      '',
    )}${n < CP_MAX ? `<a class="cp-add" href="#/choose">${icon('plus')}<span>Add a city</span></a>` : ''}</div>`;
  // Names stay in view as the rows scroll by.
  const names = `<div class="cp-names" style="--n:${n}" aria-hidden="true">${cs.map((c) => `<span>${photoTag(c.id, '', true, true)}<b>${esc(cpName(c))}</b></span>`).join('')}</div>`;

  const rows = [
    cpRow(
      'feel',
      'heart',
      'Feels like',
      f.map(
        (x, i) => `<span class="cp-moods">${x.feel.map((t) => mood(cs[i], t)).join('')}</span>`,
      ),
    ),
    cpRow(
      'wx',
      'thermo',
      `In ${MONTHS_LONG[m]}`,
      f.map((x) => cpWx(x.wx)),
      best.best,
    ),
    cpRow(
      'months',
      'calendar',
      'Best months',
      cs.map((c) => cpMonths(c, m)),
    ),
    f.some((x) => x.day)
      ? cpRow(
          'day',
          'wallet',
          'A day, each',
          f.map((x, i) =>
            x.day
              ? `<b class="cp-big">${esc(cash(x.day))}</b>${cs[i].dayFee ? `<small>with ${esc(cs[i].dayFee)}</small>` : ''}`
              : '–',
          ),
          best.day,
        )
      : '',
    o && flyH.some((x) => x !== null)
      ? cpRow(
          'fly',
          'plane',
          `From ${esc(o.name)}`,
          f.map((x) =>
            !x.fly
              ? '–'
              : x.fly.ground
                ? `<span class="cp-fly">${icon(x.fly.by === 'car' ? 'car' : x.fly.by === 'ferry' ? 'ship' : 'train')}<b>${x.fly.by === 'car' ? 'Drive' : x.fly.by === 'ferry' ? 'Ferry' : 'Train'}</b></span>`
                : `<span class="cp-fly"><b class="cp-big">${x.fly.h} h</b>${x.fly.hop ? '<small>1 stop</small>' : ''}</span>`,
          ),
          best.fly,
        )
      : '',
    cpRow(
      'transit',
      'train',
      'Getting around',
      f.map(
        (x) =>
          `${cpMeter(x.transit, 5, QG.transit[x.transit] || '')}<small>${CP_TRANSIT[x.transit] || ''}</small>`,
      ),
      best.transit,
    ),
    cpRow(
      'crowd',
      'friends',
      'Crowds',
      f.map(
        (x) =>
          `${cpMeter(x.crowd, 4, CP_CROWD[x.crowd] || '')}<small>${CP_CROWD[x.crowd] || ''}</small>`,
      ),
      best.crowd,
    ),
    cpRow(
      'night',
      'moon',
      'After dark',
      f.map(
        (x) =>
          `${cpMeter(x.night, 3, CP_NIGHT[x.night] || '')}<small>${CP_NIGHT[x.night] || ''}</small>`,
      ),
      best.night,
    ),
    cpRow(
      'english',
      'chat',
      'English',
      f.map(
        (x) =>
          `${cpMeter(x.english, 4, CP_ENGLISH[x.english] || '')}<small>${CP_ENGLISH[x.english] || ''}</small>`,
      ),
      best.english,
    ),
    cpRow(
      'days',
      'clock',
      'To see it well',
      f.map((x) => (x.days ? `<b class="cp-big">${x.days}</b><small>days</small>` : '–')),
    ),
  ].join('');

  const now = new Date().getMonth(),
    months = MONTHS.map((_, i) => (now + i) % 12);
  $('#app').innerHTML =
    `<div class="wrap cp-page"><div class="backline">${cpBackLink()}</div><h1 class="cp-title">Side by side</h1>${heads}${names}<div class="cp-when chips rowchips" aria-label="Month">${months.map((i) => `<button class="chip ${i === m ? 'active' : ''}" data-action="cp-month" data-id="${i + 1}" aria-pressed="${i === m}">${MONTHS[i]}</button>`).join('')}</div><div class="cp-rows" style="--n:${n}">${rows}</div><div class="cp-picks" style="--n:${n}">${cs.map((c) => `<div>${cityAdd(c.id, false, true)}<a class="btn ghost small" href="#/city/${c.id}">Open</a></div>`).join('')}</div><p class="cp-fine">Our own rough guides: usual weather 2015–2024 (NASA POWER, rain days from NOAA stations), day costs for food, getting around and sights, crowds by season.</p>${footer()}</div>`;
  rowPickIntoView($('.cp-when .active'));
  cpWatchNames();
}

const FEEL = DATA.feel || {};
// A tag no place pictures gets a drawn icon near its meaning.
const FEEL_ICON = [
  [/beach|surf|island|resort|lagoon|sunset|diving|cenote/, 'sun'],
  [/boat|whale|harbour|fjord|canal/, 'ship'],
  [/wildlife|bird|safari|camel/, 'paw'],
  [
    /food|dining|tapas|curry|bbq|beef|ramen|pizza|paella|seafood|dim-sum|spice|chocolate|market/,
    'food',
  ],
  [/cafe|coffee|tea|wine|beer|pub|sake|whisky|tequila/, 'cup'],
  [/night|stargaz|northern|live-music|casino|show|theatre|opera|film|dance|flamenco/, 'moon'],
  [
    /hik|mountain|volcano|glacier|canyon|cliff|desert|dune|cave|climb|forest|jungle|waterfall|lake|river|boulder|adventure|paraglid|balloon/,
    'walk',
  ],
  [/snow/, 'snow'],
  [/hot-spring|sauna|wellness/, 'drop'],
  [/train|tram/, 'train'],
  [/cycl/, 'route'],
  [/craft|shopping/, 'bag'],
  [/skyline|viewpoint|design|tech|art|mural/, 'eye'],
  [
    /castle|ruin|temple|church|palace|old-town|museum|monaster|mosque|shrine|pilgrim|colonial|college|monument|peace|indigenous|bridge/,
    'book',
  ],
];
const feelIcon = (tag) => FEEL_ICON.find(([re]) => re.test(tag))?.[1] || 'compass';
// The city's own picture for the tag (c.fp, picked at build by scripts/feel-pics.mjs, the same one
// its feel path shows); a city's first feel falls back on its cover, others on an icon.
function feelPhoto(c, tag) {
  if (!FEEL[tag]) return null;
  const pic = feelPic(c, tag);
  return pic !== c.id ? pic : c.feel?.[0] === tag && PHOTO[c.id] ? c.id : null;
}

// On a city page: "Torn between?" with the nearby cities most like it, one tap to side by side.
// Like = shares feel tags (then one of its two strongest moods); nearby first among equals, as
// that is the choice people weigh.
function cpTop(id) {
  const ms = moodScores()[id] || {};
  return MOODS.map(([k]) => k)
    .sort((a, b) => (ms[b] || 0) - (ms[a] || 0))
    .slice(0, 2);
}
function cpSuggest(c) {
  const mine = cpTop(c.id),
    near = CITIES.filter((x) => x.id !== c.id)
      .map((x) => ({
        x,
        km: hav(c, x),
        like:
          2 * (x.feel || []).filter((t) => c.feel?.includes(t)).length +
          cpTop(x.id).filter((k) => mine.includes(k)).length,
      }))
      .filter((o) => o.km < 2500)
      .sort((a, b) => b.like - a.like || a.km - b.km)
      .slice(0, 3)
      .map((o) => o.x);
  if (near.length < 2) return '';
  return `<section class="cp-torn" aria-labelledby="cp-torn-h"><h2 id="cp-torn-h">${icon('shuffle')}Torn between?</h2><div class="cp-torn-row">${near.map((x) => `<a href="#/compare/${c.id},${x.id}" aria-label="${esc(c.name)} or ${esc(x.name)}, side by side">${photoTag(x.id, '', true, true)}<span><small>or</small> ${esc(cpName(x))}</span></a>`).join('')}</div></section>`;
}

// The small names strip shows once the big pictures scroll away.
let cpObs = null;
function cpWatchNames() {
  cpObs?.disconnect();
  const heads = $('.cp-heads'),
    bar = $('.cp-names');
  if (!heads || !bar || !('IntersectionObserver' in window)) return;
  cpObs = new IntersectionObserver(([e]) => bar.classList.toggle('show', !e.isIntersecting), {
    rootMargin: '-60px 0px 0px 0px',
  });
  cpObs.observe(heads);
}

function cpAction(a, id) {
  if (a === 'cp-drop') {
    const rest = compareIds.filter((x) => x !== id);
    if (rest.length >= 2) location.hash = '#/compare/' + rest.join(',');
    else {
      compareIds = rest;
      updateCompareBar();
      location.hash = rest.length ? '#/city/' + rest[0] : '#/';
    }
    return true;
  }
  if (a === 'cp-month') {
    B().month = Number(id);
    persist();
    renderCompare(compareIds.join(','));
    return true;
  }
  return false;
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action^="cp-"]');
  if (t && cpAction(t.dataset.action, t.dataset.id)) e.preventDefault();
});
