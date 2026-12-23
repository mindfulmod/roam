// "A week in Italy": most people start from a country and a length, not from a list of cities.
// #/country/<name>?d=7 answers with a route that is already worked out: a hub, the places people
// most often pair with it, days shared out and the rides between. One tap makes it the trip.
// Anything can be swapped below it. Opened from the home search, the empty Trip page and the
// country name on a city page.

// Classic first routes, in the order places join as a trip gets longer; the first is where it
// starts. A country not listed here is worked out from its best-known places and travel times.
const CN_CLASSIC = {
  Italy: ['rome', 'florence', 'venice', 'naples'],
  Japan: ['tokyo', 'kyoto', 'osaka', 'hiroshima'],
  Spain: ['barcelona', 'madrid', 'seville', 'granada'],
  Portugal: ['lisbon', 'porto', 'lagos', 'funchal'],
  France: ['paris', 'lyon', 'nice', 'avignon'],
  Greece: ['athens', 'santorini', 'chania', 'naxos'],
  Germany: ['berlin', 'munich', 'hamburg', 'cologne'],
  Netherlands: ['amsterdam', 'rotterdam', 'utrecht', 'the-hague'],
  Austria: ['vienna', 'salzburg', 'hallstatt', 'innsbruck'],
  Switzerland: ['zurich', 'interlaken', 'lucerne', 'zermatt'],
  Belgium: ['brussels', 'bruges', 'ghent'],
  Ireland: ['dublin', 'galway', 'killarney', 'cork'],
  'United Kingdom': ['london', 'edinburgh', 'york', 'bath'],
  Croatia: ['dubrovnik', 'split', 'hvar', 'zagreb'],
  Poland: ['krakow', 'warsaw', 'gdansk', 'wroclaw'],
  Norway: ['oslo', 'bergen', 'tromso', 'lofoten'],
  Türkiye: ['istanbul', 'goreme', 'antalya', 'selcuk'],
  Morocco: ['marrakech', 'fez', 'essaouira', 'chefchaouen'],
  Egypt: ['cairo', 'luxor', 'aswan', 'hurghada'],
  Kenya: ['nairobi', 'maasai-mara', 'mombasa', 'lamu'],
  Tanzania: ['arusha', 'serengeti', 'zanzibar'],
  'South Africa': ['cape-town', 'kruger', 'johannesburg', 'knysna'],
  Thailand: ['bangkok', 'chiang-mai', 'phuket', 'krabi'],
  Vietnam: ['hanoi', 'hoi-an', 'ho-chi-minh-city', 'halong-bay'],
  Indonesia: ['ubud', 'bali', 'yogyakarta', 'lombok'],
  Malaysia: ['kuala-lumpur', 'penang', 'langkawi', 'malacca'],
  Philippines: ['manila', 'el-nido', 'cebu', 'boracay'],
  Cambodia: ['siem-reap', 'phnom-penh', 'kampot'],
  Laos: ['luang-prabang', 'vang-vieng', 'vientiane'],
  'South Korea': ['seoul', 'busan', 'gyeongju', 'jeju'],
  China: ['beijing', 'shanghai', 'xian', 'guilin'],
  India: ['delhi', 'agra', 'jaipur', 'udaipur'],
  'Sri Lanka': ['kandy', 'galle', 'ella', 'colombo'],
  Australia: ['sydney', 'melbourne', 'cairns', 'uluru'],
  'New Zealand': ['auckland', 'queenstown', 'rotorua', 'christchurch'],
  Canada: ['toronto', 'montreal', 'quebec-city', 'ottawa'],
  'United States': ['new-york', 'washington-dc', 'boston', 'philadelphia'],
  Mexico: ['mexico-city', 'oaxaca', 'merida', 'tulum'],
  'Costa Rica': ['la-fortuna', 'manuel-antonio', 'monteverde', 'san-jose-cr'],
  Peru: ['lima', 'cusco', 'arequipa', 'puno'],
  Colombia: ['bogota', 'cartagena', 'medellin', 'salento'],
  Ecuador: ['quito', 'cuenca', 'banos', 'galapagos'],
  Brazil: ['rio-de-janeiro', 'paraty', 'sao-paulo', 'salvador'],
  Argentina: ['buenos-aires', 'puerto-iguazu', 'el-calafate', 'mendoza'],
  Chile: ['santiago', 'san-pedro-de-atacama', 'valparaiso', 'puerto-natales'],
};
// Only Muslims may enter these, so they are never put in a route for you; they stay in the list.
const CN_ASK_FIRST = ['mecca', 'medina'];
let cnFor = '',
  cnIds = null,
  cnShown = 6;

// Best known first: the published tourism index where there is one, then readers.
function cnCities(country) {
  const rank = (c) => c.popularity?.tourism?.rank ?? 1e4;
  return CITIES.filter((c) => c.country === country).sort(
    (a, b) => rank(a) - rank(b) || cityReaders(b) - cityReaders(a),
  );
}
// Minutes between two cities, guessed from the distance when no ride is stored.
function cnMinutes(a, b) {
  const l = leg(a, b);
  return l.minutes || (l.distance > 700 ? 240 + l.distance / 12 : 45 + l.distance / 1.1);
}
// The cities for N days: another joins while each still gets about two and a half days (a day is
// kept for every move), or while there is more time than the ones chosen need.
function cnRoute(country, days) {
  const pool = cnCities(country).filter((c) => !CN_ASK_FIRST.includes(c.id)),
    queue = (CN_CLASSIC[country] || [])
      .map((id) => C[id])
      .filter((c) => c && c.country === country),
    ids = [];
  while (ids.length < pool.length) {
    const left = pool.filter((c) => !ids.includes(c.id)),
      far = (c) => Math.min(...ids.map((id) => cnMinutes(C[id], c))),
      next =
        queue.find((c) => !ids.includes(c.id)) ||
        (ids.length
          ? left
              .map((c) => ({ c, s: Math.log2(pool.indexOf(c) + 2) + far(c) / 75 }))
              .sort((a, b) => a.s - b.s)[0].c
          : left[0]);
    if (ids.length) {
      const k = ids.length + 1,
        stay = days - (k - 1),
        need = ids.reduce((s, id) => s + C[id].days, next.days);
      if (stay / k < 2.5 && need > stay) break;
    }
    ids.push(next.id);
  }
  return bestOrder(ids);
}
function cnDays(ids, days) {
  return tfSplit(Math.max(days, ids.length * 2 - 1), ids, ids.length - 1);
}
const cnLen = (d) => (CHOOSE_DAYS.some(([n]) => n === d) ? d : 7);
const cnDaysWord = (n) => `${n} day${n === 1 ? '' : 's'}`;

function renderCountry(slug, params) {
  headerActive('explore');
  const country = countryOf(slug);
  if (!country) return (location.hash = '#/');
  const all = cnCities(country),
    level = ADVISED[country] || 0,
    days = cnLen(Number(params?.get('d')) || B().days),
    key = slug + days;
  if (cnFor !== key) {
    cnFor = key;
    cnIds = null;
    cnShown = 6;
  }
  // Where the advice is not to go, the places are here to read about, without a plan to book.
  const plan = level < 3,
    ids = plan ? (cnIds ??= cnRoute(country, days)) : [],
    each = plan ? cnDays(ids, days) : {},
    total = plan ? Object.values(each).reduce((a, b) => a + b, ids.length - 1) : 0,
    est =
      plan && budgetOrigin()
        ? pick(templateCost({ cities: ids, days: ids.map((id) => each[id]) }).total) / S.people
        : 0,
    rest = all.filter((c) => !ids.includes(c.id)),
    row = (id, i) => {
      const c = C[id],
        l = i ? leg(C[ids[i - 1]], c) : null;
      return `${l ? `<li class="cn-ride">${icon(tvIcon(C[ids[i - 1]], c))}<span>${esc(l.mode)}${l.minutes ? ` · about ${durationLabel(l.minutes)}` : ''}</span></li>` : ''}<li class="cn-stop">${photoTag(id, '', true, true)}<a href="#/city/${id}"><b>${esc(shortName(c))}</b><small>${cnDaysWord(each[id])}</small></a>${ids.length > 1 ? `<button class="iconbtn" data-action="cn-out" data-id="${id}" aria-label="Leave out ${esc(c.name)}" title="Leave out">${icon('close')}</button>` : ''}</li>`;
    };
  $('#app').innerHTML =
    `<div class="wrap cnpage"><div class="backline"><a href="#/">${icon('left')} Explore</a></div><h1>${esc(country)}</h1>${
      plan
        ? `<div class="chips rowchips cn-len" role="group" aria-label="How long?">${CHOOSE_DAYS.map(([d, t]) => `<button class="chip ${d === days ? 'active' : ''}" data-action="cn-len" data-id="${d}" aria-pressed="${d === days}">${t}</button>`).join('')}</div><section class="cn-plan" aria-label="A plan for ${cnDaysWord(days)}"><ol>${ids.map(row).join('')}</ol><p class="cn-sum"><b>${cnDaysWord(total)}</b>${est ? ` · about ${cash(est)}${S.people > 1 ? ' each' : ''}` : ''}${total > days ? ` · ${total - days} more than you have` : ''}</p><button class="btn" data-action="cn-use">${S.trip.length ? 'Add to my trip' : 'Use this plan'} ${icon('arrow')}</button></section>`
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
function cnUse(days) {
  const fresh = !S.trip.length,
    split = cnDays(cnIds, days),
    was = { trip: [...S.trip], days: { ...S.days }, checklist: [...S.checklist], at: S.startDate };
  for (const id of cnIds)
    if (!inTrip(id)) {
      S.trip.push(id);
      S.days[id] = split[id];
    }
  if (fresh) {
    if (!S.checklist.includes('pl-days')) S.checklist.push('pl-days');
    psCarryMonth();
  }
  persist();
  tripTab = 'plan';
  location.hash = '#/trip';
  toast(fresh ? 'Your trip is planned.' : 'Added to your trip.', {
    label: 'Undo',
    run: () => {
      Object.assign(S, {
        trip: was.trip,
        days: was.days,
        checklist: was.checklist,
        startDate: was.at,
      });
      persist();
      route();
    },
  });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="cn-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id,
    slug = location.hash.split(/[/?]/)[2],
    days = cnLen(
      Number(new URLSearchParams(location.hash.split('?')[1] || '').get('d')) || B().days,
    );
  if (a === 'cn-len') {
    history.replaceState(history.state, '', `#/country/${slug}?d=${id}`);
    B().days = Number(id);
    persist();
  } else if (a === 'cn-out') cnIds = bestOrder(cnIds.filter((x) => x !== id));
  else if (a === 'cn-in') cnIds = bestOrder([...cnIds, id]);
  else if (a === 'cn-more') cnShown = 99;
  else if (a === 'cn-use') return cnUse(days);
  cnRedraw();
  if (a === 'cn-in') $('.cn-plan')?.scrollIntoView({ block: 'nearest', behavior: smoothly() });
});
