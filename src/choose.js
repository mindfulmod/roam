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
      used = new Set();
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
// Warm: a usual daytime high from here up. With no month said, the city's average over the year.
const WARM = 25;
function warmHigh(c, m) {
  const hi = [...(WARM_HI[c.id] || '')].map((x) => x.charCodeAt(0) - 65);
  if (!hi.length) return 0;
  return m ? hi[m - 1] : Math.round(hi.reduce((a, b) => a + b, 0) / 12);
}
// Every city scored against the answers, best fit first, each with its reasons.
function chooseRank() {
  const o = budgetOrigin(),
    m = budgetMonth(),
    days = B().days,
    cap = budgetUSD(),
    ms = moodScores(),
    { ideas, area } = B(),
    near = area ? areaHas(area) : () => true,
    here = CITIES.filter(near),
    fits = ideas.length ? here.filter((c) => ideas.some((k) => ideaFits(c, k, m) > 0)) : here;
  // Fewer than three that suit: those first, then the best of the rest nearby.
  const list = (fits.length < 3 ? here : fits)
    .map((c) => {
      const why = [];
      let score = -(c.popularity?.tourism?.rank ?? 150) / 1000,
        est = null,
        st = '';
      if (o) {
        est = pick(cityCost(c, days).total);
        if (cap) {
          st = fitState(est, cap);
          const diff = cash(Math.abs(cap - est) / S.people);
          if (st === 'fit') {
            score += 3;
            why.push(`${diff} under your budget`);
          } else if (st === 'stretch') {
            score += 1;
            why.push(`A stretch, ${diff} over`);
          } else {
            score -= 3 * (est / cap);
            why.push(`${diff} over your budget`);
          }
        }
      } else if (cap) {
        // No home city yet, so no fare: go by what a stay costs once you are there.
        const g = cityCostThere(c, days);
        score += g > cap ? -3 : 0.6 * (1 - g / cap);
        why.push(`About ${cash(g / S.people)} there, before flights`);
      }
      if ((ADVISED[c.country] || 0) >= 3) score -= 6;
      for (const k of ideas) {
        const fit = ideaFits(c, k, m);
        score += 2 * fit;
        if (fit >= 1) why.push(ideaWhy(c, k));
      }
      if (B().cool) {
        const hi = warmHigh(c, m);
        score += (hi <= 22 ? 1.5 : -6) + (Math.abs(c.lat) > 45 ? 1 : 0);
        if (hi <= 22)
          why.push(m ? `Around ${hi}° by day in ${MONTHS_LONG[m - 1]}` : `Around ${hi}° by day`);
      }
      // A beach in a month too cool to swim is no beach trip.
      if (m && S.moods.includes('beach') && !B().cool && warmHigh(c, m) < 22) score -= 3;
      if (B().warm) {
        const hi = warmHigh(c, m);
        if (hi >= WARM) {
          score += 1.5;
          why.push(m ? `Around ${hi}° by day in ${MONTHS_LONG[m - 1]}` : `Around ${hi}° by day`);
        } else score -= 6;
      }
      if (m) {
        if (bestIn(c, m)) {
          score += 2;
          why.push(`At its best in ${MONTHS_LONG[m - 1]}`);
        } else score -= 1;
      }
      for (const k of S.moods) {
        score += 2.5 * ms[c.id][k];
        if (ms[c.id][k] >= 0.6) why.push(`Strong for ${MOOD_WORD[k]}`);
      }
      if (c.days <= days) score += 0.5;
      else score -= 0.5;
      if (why.length < 2)
        why.push(
          c.days <= days
            ? `${c.days} day${c.days > 1 ? 's cover' : ' covers'} it`
            : `Best with ${c.days} days`,
        );
      return { c, est, st, why, score };
    })
    .sort((a, b) => b.score - a.score);
  // Three picks, three countries: the next best from somewhere else beats a second of the same.
  const top = [];
  for (const x of list.slice(0, 40))
    if (top.length < 3 && !top.some((t) => t.c.country === x.c.country)) top.push(x);
  return [...top, ...list.filter((x) => !top.includes(x))];
}
function pickCard(x) {
  const c = x.c;
  return `<article class="pickcard" data-action="city" data-id="${c.id}"><div class="pk-photo">${photoTag(c.id)}${x.est !== null ? `<span class="pk-price ${x.st}">≈ ${cash(x.est / S.people)}${S.people > 1 ? ' each' : ''}</span>` : ''}</div><div class="pk-body"><h3><button type="button" class="cardlink" aria-label="Explore ${esc(c.name)}">${esc(c.name)}</button></h3><span class="citycountry">${esc(c.country)}</span><ul class="pk-why">${x.why
    .slice(0, 3)
    .map((w) => `<li>${icon('check')}${esc(w)}</li>`)
    .join(
      '',
    )}</ul><div class="actions">${cityAdd(c.id, false, true)}<button class="cmpbtn ${compareIds.includes(c.id) ? 'on' : ''}" data-action="cmp" data-id="${c.id}" aria-pressed="${compareIds.includes(c.id)}">${icon(compareIds.includes(c.id) ? 'check' : 'plus')} Compare</button></div></div></article>`;
}
function chooseFix(list) {
  const b = B(),
    cap = budgetUSD();
  if (!cap || !budgetOrigin() || list.some((x) => x.st === 'fit')) return '';
  const fits = (days) => CITIES.filter((c) => pick(cityCost(c, days).total) <= cap).length,
    d = CHOOSE_DAYS.map(([n]) => n)
      .filter((n) => n < b.days)
      .reverse()
      .find((n) => fits(n)),
    up = bandsUSD().find(
      (u) => u > cap / S.people && CITIES.some((c) => pick(cityCost(c).total) <= u * S.people),
    );
  return `<div class="choosefix"><strong>Nothing fits all of that yet, so these are the closest.</strong>${d ? ` <button class="inline-link" data-action="ch-days" data-id="${d}">Try ${d} days (${fits(d)} fit)</button>` : ''}${up ? ` <button class="inline-link" data-action="ch-band" data-id="${up}">Try up to ${cash(up)}</button>` : ''}</div>`;
}
function renderChooseResults() {
  const el = $('#choose-results');
  if (!el) return;
  const list = chooseRank(),
    shown = list.slice(0, chooseShown),
    o = budgetOrigin();
  choosePicks = list.slice(0, 3).map((x) => x.c.id);
  if (chooseMap) {
    chooseMap.remove();
    chooseMap = null;
  }
  el.innerHTML = `<div class="rowhead choosehead"><h2>${chooseAnswered() ? 'Three picks for you' : 'Three to start with'}</h2><div class="viewtoggle" role="group" aria-label="Show picks as"><button class="${chooseView === 'list' ? 'active' : ''}" data-action="ch-view" data-id="list">${icon('list')} List</button><button class="${chooseView === 'map' ? 'active' : ''}" data-action="ch-view" data-id="map">${icon('map')} Map</button></div></div>${chooseQuick ? choosePills() : o && !ideaChips() ? '' : `<div class="ch-pills">${ideaChips()}${o ? '' : chooseFromPill()}</div>`}${chooseFix(list)}${
    chooseView === 'map'
      ? '<div id="choose-map" aria-label="Picks on a map"></div>'
      : `<div class="pickgrid">${shown.map(pickCard).join('')}</div>`
  }<div class="actions chooseactions">${chooseView === 'list' && chooseShown < list.length ? `<button class="btn light" data-action="ch-more">Show more</button>` : ''}<a class="btn light" href="#/duel">${icon('fork')} This or that</a><button class="btn light" data-action="ch-surprise">${icon('shuffle')} Surprise me</button><button class="btn" data-action="ch-send">${icon('share')} Send these three to friends</button></div>${chooseView !== 'list' ? '' : chooseQuick ? `<button class="inline-link ch-all" data-action="ch-all">${icon('sliders')} All the questions</button>` : chooseFeels(list, B().month || ideaMonth())}`;
  if (chooseView === 'map') initChooseMap(list.slice(0, Math.max(12, chooseShown)));
}
// Beside the picks, the answers that shape them: each a small menu that says what it is set to.
// Coming from a picture or a search the picks are the page, and these stand in for the questions.
const choosePillHtml = (id, ico, label, opts, on) =>
  `<label class="ch-pill${on ? ' on' : ''}">${icon(ico)}<select id="${id}" aria-label="${label}">${opts}</select></label>`;
const chooseOpts = (list, now) =>
  list
    .map(([v, t]) => `<option value="${v}" ${v === now ? 'selected' : ''}>${esc(t)}</option>`)
    .join('');
const chooseFromPill = () =>
  `<span class="ch-pill ch-from">${icon('plane')}${originSelect('ch-from', 'Leaving from')}</span>`;
function choosePills() {
  const b = B(),
    band = chooseBand(),
    bands = bandsUSD().map((u) => [u, cash(u)]);
  if (b.amount && !band) bands.unshift([-1, cash(budgetUSD() / S.people)]);
  return `<div class="ch-pills" role="group" aria-label="Your answers">${ideaChips()}${choosePillHtml(
    'ch-when',
    'calendar',
    'When?',
    chooseOpts([[0, 'Any time'], ...MONTHS_LONG.map((t, i) => [i + 1, t])], b.month),
    b.month,
  )}${choosePillHtml('ch-long', 'clock', 'How long?', chooseOpts(CHOOSE_DAYS, b.days), false)}${choosePillHtml(
    'ch-spend',
    'coin',
    'Budget for each person',
    chooseOpts([[0, 'Any budget'], ...bands], b.amount ? band || -1 : 0),
    b.amount,
  )}${chooseFromPill()}${warmChip()}</div>`;
}
const warmChip = () =>
  `<button class="chip ch-warm ${B().warm ? 'active' : ''}" data-action="ch-warm" aria-pressed="${B().warm}">${icon('sun')} Somewhere warm</button>`;
function initChooseMap(list) {
  if (typeof L === 'undefined') return;
  chooseMap = L.map('choose-map', {
    zoomControl: !isMobile(),
    minZoom: 1,
    maxZoom: 8,
    scrollWheelZoom: false,
    worldCopyJump: true,
  });
  chooseMap.createPane('offline-outline');
  chooseMap.getPane('offline-outline').style.zIndex = '150';
  worldOutline({
    pane: 'offline-outline',
    style: outlineStyle(),
    interactive: false,
  }).addTo(chooseMap);
  chooseMap.attributionControl.setPrefix(false);
  chooseMap.attributionControl.addAttribution(
    'Outline: <a href="https://www.naturalearthdata.com/">Natural Earth</a>',
  );
  foldCredit(chooseMap);
  list.forEach((x, i) =>
    L.marker([x.c.lat, x.c.lon], {
      icon: L.divIcon({
        className: 'price-pin-wrap',
        html: `<span class="price-pin ${i < 3 ? 'top' : ''} ${x.st}" title="${esc(x.c.name)}">${i < 3 || x.est === null ? esc(shortName(x.c)) : ''}${i < 3 && x.est !== null ? ' · ' : ''}${x.est !== null ? cash(x.est / S.people) : ''}</span>`,
        iconSize: [0, 0],
      }),
      zIndexOffset: i < 3 ? 500 : 0,
      keyboard: false,
    })
      .on('click', () => (location.hash = '#/city/' + x.c.id))
      .addTo(chooseMap),
  );
  chooseMap.fitBounds(
    list.map((x) => [x.c.lat, x.c.lon]),
    { padding: [40, 40], maxZoom: 5 },
  );
  chooseMap.on('moveend resize', choosePins);
  choosePins();
  setTimeout(() => chooseMap?.invalidateSize(), 100);
}
// The price tags are wide and the world is small on a phone. Each keeps inside the map and off
// the ones before it, best picks first; a lesser one with no room waits until you zoom in.
function choosePins() {
  const box = $('#choose-map')?.getBoundingClientRect();
  if (!box) return;
  const kept = [],
    clash = (a, b) =>
      a.left < b.right + 2 && a.right > b.left - 2 && a.top < b.bottom + 2 && a.bottom > b.top - 2;
  for (const pin of $$('#choose-map .price-pin')) {
    pin.style.margin = '';
    pin.style.visibility = '';
    const r = pin.getBoundingClientRect(),
      mid = r.left + r.width / 2;
    if (mid < box.left || mid > box.right || r.top < box.top || r.bottom > box.bottom) continue;
    const x = Math.max(0, box.left + 6 - r.left) - Math.max(0, r.right - box.right + 6),
      at = (y) => ({
        left: r.left + x,
        right: r.right + x,
        top: r.top + y,
        bottom: r.bottom + y,
      }),
      y = [0, -32, 32, -64, 64].find((d) => !kept.some((k) => clash(at(d), k)));
    if (y === undefined && !pin.classList.contains('top')) {
      pin.style.visibility = 'hidden';
      continue;
    }
    pin.style.margin = `${y || 0}px 0 0 ${x}px`;
    kept.push(at(y || 0));
  }
}
function originSelect(id, none = 'Choose a city') {
  const byCountry = ORIGINS.reduce((m, o) => ((m[o.country] ??= []).push(o), m), {});
  return `<select id="${id}" aria-label="Leaving from"><option value="">${none}</option>${Object.entries(
    byCountry,
  )
    .map(
      ([country, list]) =>
        `<optgroup label="${esc(country)}">${list.map((o) => `<option value="${o.id}" ${o.id === B().origin ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</optgroup>`,
    )
    .join('')}</select>`;
}
function renderChoose(params) {
  headerActive('explore');
  if (chooseLanding) chooseQuick = true;
  chooseLanding = false;
  if (!B().origin) {
    B().origin = guessOrigin();
    if (B().origin) persist();
  }
  const b = B(),
    band = chooseBand(),
    now = new Date().getMonth(),
    months = MONTHS.map((_, i) => (now + i) % 12),
    shared = (params?.get('pick') || '').split(',').filter(validCity).slice(0, 3),
    chip = (on, action, id, label) =>
      `<button class="chip ${on ? 'active' : ''}" data-action="${action}" data-id="${id}" aria-pressed="${on}">${label}</button>`;
  if (chooseQuick && !shared.length) {
    $('#app').innerHTML =
      `<div class="wrap choosepage ch-quick"><div class="backline"><a href="#/">${icon('left')} Explore</a></div><h1 class="visually-hidden">Picks for you</h1><div id="choose-results"></div>${footer()}</div>`;
    return renderChooseResults();
  }
  $('#app').innerHTML =
    `<div class="wrap choosepage"><div class="backline"><a href="#/">${icon('left')} Explore</a></div><div class="choose-head"><h1>Help me choose</h1><p>Tap what you know. Skip the rest.</p><div class="home-more">${duelLink()}${weekendLink()}${whereToLink()}</div></div>${
      shared.length
        ? `<section class="sharedpicks"><div class="rowhead"><h2>A friend sent you these</h2></div><div class="pickgrid">${chooseRank()
            .filter((x) => shared.includes(x.c.id))
            .map(pickCard)
            .join('')}</div></section>`
        : ''
    }<section class="cq"><h2>When?</h2><div class="chips rowchips" id="ch-months">${chip(!b.month, 'ch-month', 0, 'Any time')}${months.map((i) => chip(b.month === i + 1, 'ch-month', i + 1, MONTHS_LONG[i])).join('')}</div>${warmChip()}<h2>How long?</h2><div class="chips rowchips">${CHOOSE_DAYS.map(([d, l]) => chip(b.days === d, 'ch-days', d, l)).join('')}</div></section><section class="cq"><h2>Budget for each person</h2><p class="cq-note">The whole trip: flights, hotel, food and fun.</p><div class="chips rowchips">${chip(!b.amount, 'ch-band', 0, 'Any budget')}${bandsUSD()
      .map((u) => chip(band === u, 'ch-band', u, 'Up to ' + cash(u)))
      .join(
        '',
      )}${b.amount && !band ? chip(true, 'bud-edit', '', cash(budgetUSD() / S.people) + ' each') : ''}</div><div class="cq-from"><label>From ${originSelect('ch-origin')}</label><div class="stepper"><button data-action="ch-people" data-dir="-1" aria-label="Fewer travellers">${icon('minus')}</button><strong>${S.people} traveller${S.people > 1 ? 's' : ''}</strong><button data-action="ch-people" data-dir="1" aria-label="More travellers">${icon('plus')}</button></div></div></section><section class="cq"><h2>In the mood for?</h2><p class="cq-note">Pick up to two.</p><div class="moodgrid">${MOODS.map(([k, l]) => `<button class="moodtile ${S.moods.includes(k) ? 'active' : ''}" data-action="ch-mood" data-id="${k}" aria-pressed="${S.moods.includes(k)}">${photoTag(moodCover(k))}<span>${l}</span>${icon('check')}</button>`).join('')}</div></section><div id="choose-results"></div>${footer()}</div>`;
  renderChooseResults();
  $$('.cq .rowchips').forEach((r) => rowPickIntoView(r.querySelector('.active')));
}
function rerenderChoose() {
  const y = window.scrollY,
    rows = $$('.cq .rowchips').map((r) => r.scrollLeft);
  persist();
  renderChoose(new URLSearchParams(location.hash.split('?')[1] || ''));
  // The rows stay where the thumb left them, so the answer just tapped is still in view.
  // It moves on only as far as it takes to clear the fade at the row's edge.
  $$('.cq .rowchips').forEach((r, i) => {
    r.scrollLeft = rows[i] || 0;
    const pick = r.querySelector('.active')?.getBoundingClientRect(),
      over =
        pick && pick.left < r.getBoundingClientRect().right
          ? pick.right + 36 - r.getBoundingClientRect().right
          : 0;
    if (over > 0) r.scrollLeft += over;
  });
  window.scrollTo({ top: y, behavior: 'instant' });
  if (chooseQuick) return;
  const said = chooseSummary();
  answerPeek(
    '#choose-results',
    choosePicks,
    listNames(choosePicks.map((id) => shortName(C[id]))),
    said[0].toUpperCase() + said.slice(1),
  );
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
// A city within the answers, shown with its best photos only.
function chooseSurprise() {
  const list = chooseRank(),
    fits = list.filter((x) => x.st === 'fit'),
    pool = (fits.length >= 3 ? fits : list.slice(0, 12)).filter(
      (x) => !surpriseSeen.includes(x.c.id),
    );
  if (!pool.length) {
    surpriseSeen = [];
    return chooseSurprise();
  }
  const x = pool[Math.floor(Math.random() * Math.min(pool.length, 8))],
    c = x.c;
  surpriseSeen.push(c.id);
  const shots = topFive(c.id)
    .filter((p) => !leadsWithArt(p.id) && PHOTO[p.id])
    .slice(0, 3);
  showModal(
    `<div class="surprise"><div class="sp-main">${photoTag(c.id, '', false)}</div><div class="sp-row">${shots.map((p) => `<figure>${photoTag(p.id)}<figcaption>${esc(p.name)}</figcaption></figure>`).join('')}</div><div class="modalcontent"><span class="eyebrow">How about</span><h2>${esc(c.name)}</h2><p class="lead">${esc(c.tagline)}</p><ul class="pk-why">${x.why
      .slice(0, 3)
      .map((w) => `<li>${icon('check')}${esc(w)}</li>`)
      .join(
        '',
      )}</ul></div></div><div class="sheet-actions"><button class="btn ghost" data-action="ch-surprise">${icon('shuffle')} Not this, another</button><a class="btn" href="#/city/${c.id}">Explore ${esc(c.name)} ${icon('arrow')}</a></div>`,
    `Surprise: ${c.name}`,
  );
}
async function chooseSend() {
  const names = choosePicks.map((id) => C[id].name),
    url = linkTo('choose', '#/choose?pick=' + choosePicks.join(',')),
    text = `Where should we go? ${listNames(names).replace(' and ', ' or ')}?`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: 'Where should we go?', text, url });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast('Link copied. Paste it to your friends.');
  } catch (e) {
    showModal(
      `<div class="modalcontent"><h2>Send these three</h2><p class="muted">Copy this link and send it to your friends.</p><textarea class="sharelink" readonly rows="3">${esc(text + ' ' + url)}</textarea></div>`,
      'Send to friends',
    );
  }
}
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
  return `<section class="home-start" aria-labelledby="home-start-h"><div class="rowhead"><h2 id="home-start-h">What sounds good?</h2><a class="inline-link" href="#/choose">More ways ${icon('arrow')}</a></div><div class="moodgrid mood-row">${MOODS.map(([k, l]) => `<button class="moodtile" data-action="home-mood" data-id="${k}">${photoTag(moodCover(k), '', true, true)}<span>${l}</span></button>`).join('')}</div><div class="home-more${tile ? '' : ' one'}">${duelLink()}${weekendLink()}${whereToLink()}${tile ? `<div class="home-quick one">${tile}</div>` : ''}</div></section>`;
}
// Too many places to pick from: a game of two pictures at a time (src/duel.js).
function duelLink() {
  return `<a class="duel-link" href="#/duel">${icon('fork')}<span>Can't decide?</span><b>This or that</b></a>`;
}
// Two to four days close to home (src/weekend.js).
function weekendLink() {
  return `<a class="duel-link" href="#/weekend">${icon('car')}<span>Close to home?</span><b>A weekend away</b></a>`;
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
// How long was said, in days: "two weeks", "10 days".
function routeDays(q) {
  const m = ` ${q} `.match(/ (\d{1,2}|a|one|two|three|four|five|six) (weeks?|days?|nights?) /),
    n = m ? Number(m[1]) || ASK_NUM.indexOf(m[1]) + 1 || 1 : 0;
  return !m ? (/ fortnight /.test(` ${q} `) ? 14 : 0) : m[2].startsWith('week') ? n * 7 : n;
}
function routeGo(ids, q) {
  const was = { trip: [...S.trip], days: { ...S.days }, checklist: [...S.checklist] },
    fresh = !S.trip.length,
    news = ids.filter((id) => !inTrip(id)),
    // A day on the way between two cities, and the rest shared as each city suggests.
    want = fresh ? routeDays(q) - (ids.length - 1) : 0,
    days = Object.fromEntries(news.map((id) => [id, C[id].days])),
    sum = () => news.reduce((a, id) => a + days[id], 0);
  if (want >= news.length)
    for (let i = 0; sum() !== want && i < 200; i++) {
      const id = news[i % news.length];
      if (sum() < want) days[id]++;
      else if (days[id] > 1) days[id]--;
    }
  S.trip.push(...news);
  for (const id of news) S.days[id] = days[id];
  if (fresh && want > 0 && !S.checklist.includes('pl-days')) S.checklist.push('pl-days');
  persist();
  tripTab = 'plan';
  location.hash = '#/trip';
  toast(
    news.length ? 'Added to your trip.' : 'Already in your trip.',
    news.length && {
      label: 'Undo',
      run: () => {
        Object.assign(S, was);
        persist();
        route();
      },
    },
  );
}
function searchSuggest(query) {
  const q = plain(query);
  if (q.length < 2) return [];
  searchIndex ??= buildSearchIndex();
  // "Weekend", "weekend from London": places close to home (src/weekend.js).
  // "Lisbon friday 5 days": that plan, ready to open (src/soon.js), then the city.
  const soon = lmAsk(q);
  if (soon) return [soon, ...searchSuggest(C[soon.pic].name).slice(0, 1)];
  const near = gwAsk(q) || wtSaid(q);
  if (near) return [near];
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
      ? doors +
        list
          .map(
            (e) =>
              `<button role="option" data-action="${e.kind === 'mood' ? 'home-mood' : e.kind === 'region' ? 'region' : 'sg'}"${e.kind === 'region' ? ' data-jump' : ''} data-kind="${e.kind}" data-id="${e.id}">${e.pic ? visualTag(e.pic) : e.kind === 'mood' ? visualTag(moodCover(e.id)) : e.kind === 'city' ? photoTag(e.id) : visualTag(e.id)}<span><strong>${esc(e.label)}</strong><small>${e.fuzzy ? 'Did you mean this? ' : ''}${esc(e.sub)}</small></span>${icon('arrow')}</button>`,
          )
          .join('')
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
  } else if (a === 'ch-surprise') chooseSurprise();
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
    const q = plain($('#browse-search').value),
      ask = /^(ask|country)$/.test(t.dataset.kind) && searchAsk(q);
    // "Paris with a wheelchair" opens Paris, and is remembered for its plan.
    if (!ask && wishChairSaid(q)) wishChairOn();
    if (ask) {
      askGo(ask);
      if (ask.country) location.hash = '#/country/' + id;
    } else if (t.dataset.kind === 'route') routeGo(id.split(','), q);
    else if (t.dataset.kind === 'foodcard') foodOpen(id);
    else if (t.dataset.kind === 'soon') lmGo(id);
    else if (t.dataset.kind === 'weekend') location.hash = '#/weekend' + id;
    else if (t.dataset.kind === 'whereto') location.hash = '#/whereto';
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
