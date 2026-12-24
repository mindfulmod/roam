// Pick together (#/whereto): two to six friends agree on where to go by passing one phone around,
// before any trip or account exists. Each picks alone (what sounds good, places from the same
// twelve pictures, and what they would rather not), then everyone sees three places that suit all.
//
// What keeps it kind:
//   - Nobody is named, and a screen between two people hides what was picked.
//   - Everyone's picks are added up once, after the last person, and then thrown away: only the
//     places that came out are kept (WT_KEY, for this tab), so there is nothing to look back at.
//   - The page never says how many liked a place, whose budget was the lowest or that anyone gave
//     one up. It says what is true for all of them, and shows the same facts on every card.
//   - A place counts for as much as it suits the person it suits least, so two people who love it
//     don't outvote a third who would not enjoy it.
const WT_KEY = 'tr-whereto',
  WT_DECK = 12,
  // What people would rather not have, each with when it is true of a place.
  WT_SKIPS = [
    ['far', 'plane', 'Long flights'],
    ['hot', 'thermo', 'Big heat'],
    ['cold', 'snow', 'Real cold'],
    ['crowd', 'queue', 'Big crowds'],
  ];
let wt = null,
  wtSeen = [];

const wtNew = () => ({
  step: 'start', // start, turn, pass, ready, done
  n: Math.min(6, Math.max(2, S.people)),
  days: CHOOSE_DAYS.some(([d]) => d === B().days) ? B().days : 7,
  month: B().month,
  who: 0,
  part: 0,
  deck: [],
  mine: wtMine(),
  all: [],
  out: null,
  short: null,
  at: 0,
  road: '',
});
const wtMine = () => ({ moods: [], places: [], cap: 0, skips: [] });
// A phone that ran short of memory closes the page behind your back; the turn is still there.
function wtKeep() {
  try {
    sessionStorage.setItem(WT_KEY, JSON.stringify({ day: tlToday(), wt }));
  } catch {}
}
function wtBack() {
  try {
    const kept = JSON.parse(sessionStorage.getItem(WT_KEY) || 'null'),
      x = kept?.day === tlToday() && kept.wt,
      ids = x && [...x.deck, ...[x.out, x.short?.list].flatMap((l) => l || []).map((p) => p.id)];
    if (x && ids.every(validCity)) return x;
  } catch {}
  return null;
}

// ---------------------------------------------------------------- the places
const wtAsk = (c) => (ADVISED[c.country] || 0) >= 3 || CN_ASK_FIRST.includes(c.id);
// The trip a place would be: the place alone, or for a longer trip the ready route that goes
// through it (its country's, else a region's), as [[city, days]].
function wtTrip(c, days, month) {
  if (days <= c.days + 2) return [[c.id, days]];
  const regions = Object.keys(ROUTES).filter((r) => r !== c.country && cnIsRegion(r));
  for (const name of [c.country, ...regions]) {
    // Most routes don't touch the place: only those that name it are read.
    if (!ROUTES[name]?.some((line) => line.split(' ').includes(c.id))) continue;
    const r = routeLine(name, days, month);
    if (r?.stops.some(([id]) => id === c.id)) return r.stops;
  }
  return [[c.id, c.days + 1]];
}
// What a trip costs each, way there included when home is known.
function wtCost(stops, month) {
  const o = budgetOrigin(),
    n = wt.n,
    all = stops.reduce((sum, [id, d], i) => {
      const nights = d + (i ? 1 : 0);
      if (!o) return sum + cityCostThere(C[id], nights, n, month);
      const { parts } = cityCost(C[id], nights, n, o, month);
      return (
        sum +
        ['stay', 'daily', 'car', ...(i ? [] : ['travel'])].reduce((s, p) => s + pick(parts[p]), 0)
      );
    }, 0);
  return all / n + pick(COSTS.leg) * (stops.length - 1);
}
const wtFly = (c) => {
  const f = flightHours(c);
  return f && !f.ground ? f.h : 0;
};
// What is true of a place whoever goes: 0 to about 0.3, less where it is a poor fit for the dates.
function wtBase(c, days, month) {
  const far = wtFly(c);
  let s = 0.18 * (1 - Math.min(150, c.popularity?.tourism?.rank ?? 150) / 150);
  if (month) s += bestIn(c, month) ? 0.14 : -0.06;
  if (c.days > days + 1) s -= 0.1;
  // A weekend is no time for a night flight each way.
  if (far > days * 1.7) s -= 0.4;
  if (days < 5) s -= 0.08 * far;
  return s;
}
// Twelve places for everyone to look at: two for each mood, a country each, unlike each other.
function wtDeck() {
  const ms = moodScores(),
    { days, month } = wt,
    list = CITIES.filter((c) => PHOTO[c.id] && !wtAsk(c) && !wtSeen.includes(c.id)).map((c) => ({
      c,
      s: wtBase(c, days, month),
    })),
    out = [],
    lands = new Set(),
    feels = {};
  for (let round = 0; round < WT_DECK / MOODS.length; round++)
    for (const [k] of MOODS) {
      const cool = (c) => k === 'beach' && month && warmHigh(c, month) < 22,
        score = ({ c, s }) =>
          ms[c.id][k] +
          2 * s -
          0.12 * (c.feel || []).filter((t) => feels[t]).length -
          (cool(c) ? 1 : 0),
        best = list
          .filter((x) => !lands.has(x.c.country))
          .reduce((a, b) => (a && score(a) >= score(b) ? a : b), null);
      if (!best) continue;
      out.push(best.c.id);
      lands.add(best.c.country);
      (best.c.feel || []).forEach((t) => (feels[t] = 1));
    }
  return out;
}
// Each person gets the pictures in their own order, so the first one is not everyone's first.
function wtDeal(ids) {
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------------------------------------------------------------- what suits everyone
// How alike two places are: their moods and the feels they share.
function wtLike(a, b) {
  const ms = moodScores(),
    off = MOODS.reduce((s, [k]) => s + Math.abs(ms[a.id][k] - ms[b.id][k]), 0) / MOODS.length,
    same = (a.feel || []).filter((t) => b.feel?.includes(t)).length;
  return 0.6 * (1 - off) + 0.4 * Math.min(1, same / 2);
}
// How much one person would like a place, 0 to 1.
function wtFit(p, c, deck) {
  if (p.places.includes(c.id)) return 1;
  const ms = moodScores()[c.id],
    moods = p.moods.map((k) => ms[k]),
    says = [];
  if (moods.length)
    says.push(0.5 * Math.max(...moods) + (0.5 * moods.reduce((a, b) => a + b, 0)) / moods.length);
  if (p.places.length) says.push(Math.max(...p.places.map((id) => wtLike(C[id], c))));
  const t = says.length ? says.reduce((a, b) => a + b, 0) / says.length : 0.6;
  // Seen and passed over is not a no, but it is no yes either.
  return 0.9 * t * (deck.includes(c.id) && p.places.length ? 0.6 : 1);
}
// Facts of a place that someone may rather not have.
function wtIs(c, month) {
  const hi = warmHigh(c, month);
  return {
    far: wtFly(c) > 8,
    hot: hi >= (month ? 31 : 30),
    cold: hi <= (month ? 7 : 11),
    crowd: Boolean(month) && COSTS.seasons?.[c.id]?.[month - 1] === 'P',
  };
}
function wtRank(all, days, month, deck) {
  const caps = all.map((p) => p.cap).filter(Boolean),
    cap = caps.length ? Math.min(...caps) : 0,
    skips = [...new Set(all.flatMap((p) => p.skips))],
    // A mood that everyone tapped can be said out loud; so can one place holding all of them.
    shared = MOODS.map(([k]) => k).filter((k) => all.every((p) => p.moods.includes(k))),
    wanted = MOODS.map(([k]) => k).filter((k) => all.some((p) => p.moods.includes(k))),
    ms = moodScores();
  const list = CITIES.filter((c) => PHOTO[c.id] && !wtAsk(c))
    .map((c) => {
      const fits = all.map((p) => wtFit(p, c, deck)),
        trip = wtTrip(c, days, month),
        cost = wtCost(trip, month),
        is = wtIs(c, month),
        over = cap && cost > cap ? cost / cap : 0,
        loved = all.every((p) => p.places.includes(c.id)),
        why = [];
      let s =
        0.65 * Math.min(...fits) +
        (0.35 * fits.reduce((a, b) => a + b, 0)) / fits.length +
        wtBase(c, days, month) -
        // The place everyone tapped leads, whatever they said in general about heat or crowds. Only
        // a budget it breaks can move it.
        (loved ? -0.5 : 0.5 * skips.filter((k) => is[k]).length);
      // Three days' worth of place is thin for ten days away.
      if (trip.reduce((n, [, d]) => n + d, trip.length - 1) < 0.7 * days) s -= 0.12;
      if (over) s -= 0.5 * Math.min(2, over);
      if (month && wanted.includes('beach') && warmHigh(c, month) < 22) s -= 0.15;
      if (loved) why.push(['heart', `${wt.n === 2 ? 'Both' : 'All'} of you picked it`]);
      const has = shared.filter((k) => ms[c.id][k] >= 0.6);
      if (has.length)
        why.push([
          'check',
          `${cap1(listNames(has.map((k) => MOOD_WORD[k])))} for ${wt.n === 2 ? 'both' : 'all'} of you`,
        ]);
      else if (wanted.length > 1 && wanted.length < 5 && wanted.every((k) => ms[c.id][k] >= 0.6))
        why.push(['check', `${cap1(listNames(wanted.map((k) => MOOD_WORD[k])))} in one place`]);
      if (cap && !over) why.push(['wallet', 'Fits every budget']);
      if (month && bestIn(c, month)) why.push(['sun', `At its best in ${MONTHS_LONG[month - 1]}`]);
      if (!why.length) {
        const feel = (c.feel || []).map((t) => FEEL[t]?.label).filter(Boolean);
        if (feel.length) why.push(['star', feel.slice(0, 2).join(' · ')]);
      }
      return {
        id: c.id,
        s,
        trip,
        cost,
        over: Boolean(over),
        why: why.slice(0, 3),
        fly: wtFly(c),
        hi: warmHigh(c, month),
      };
    })
    .sort((a, b) => b.s - a.s);
  // Every three from three countries, and no two of the nine alike in name only: one per country
  // until the countries run out.
  const lands = new Set(),
    top = [];
  for (const x of list) {
    if (top.length === 9) break;
    if (lands.has(C[x.id].country)) continue;
    lands.add(C[x.id].country);
    delete x.s;
    top.push(x);
  }
  return top;
}
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
// The last person is done: add everything up, then let it go.
function wtAddUp() {
  const { all, days, month, deck } = wt;
  wt.out = wtRank(all, days, month, deck);
  wt.short = null;
  // Too dear for someone: a shorter trip that is not, if there is one.
  if (wt.out[0].over)
    for (const [d] of [...CHOOSE_DAYS].reverse()) {
      if (d >= days) continue;
      const list = wtRank(all, d, month, deck);
      if (list.slice(0, 3).some((x) => x.over)) continue;
      wt.short = { days: d, list };
      break;
    }
  Object.assign(wt, { all: [], mine: wtMine(), deck: [], at: 0, road: '', step: 'ready' });
}

// ---------------------------------------------------------------- the pages
// Everyone round the table as stops on a road: done, now, still to come.
function wtRoad(done, now) {
  return `<ol class="wt-road" role="img" aria-label="${done} of ${wt.n} done">${Array.from({ length: wt.n }, (_, i) => `<li class="${i < done ? 'on' : i === now ? 'now' : ''}">${icon(i < done ? 'check' : 'solo')}</li>`).join('')}</ol>`;
}
function wtStart() {
  return `<h1>Where shall we go?</h1><p class="wt-lead">Pass one phone around. Everyone picks alone, then you see what suits you all.</p><h2 class="wt-q">How many of you?</h2><div class="chips wt-n" role="group" aria-label="How many of you?">${[2, 3, 4, 5, 6].map((n) => `<button class="chip ${n === wt.n ? 'active' : ''}" data-action="wt-n" data-id="${n}" aria-pressed="${n === wt.n}">${n}</button>`).join('')}</div><div class="ch-pills wt-pills">${choosePillHtml('wt-when', 'calendar', 'When?', chooseOpts([[0, 'Any time'], ...MONTHS_LONG.map((t, i) => [i + 1, t])], wt.month), wt.month)}${choosePillHtml('wt-long', 'clock', 'How long?', chooseOpts(CHOOSE_DAYS, wt.days), false)}<span class="ch-pill ch-from">${icon('plane')}${originSelect('wt-from', 'Home city')}</span></div><button class="btn wt-go" data-action="wt-go">Start ${icon('arrow')}</button><p class="wt-hush">${icon('eyeoff')}Nobody sees what you picked, and it is not kept.</p>`;
}
const wtTile = (key, id, label, on, pic, small = '') =>
  `<button class="moodtile${on ? ' active' : ''}" data-action="wt-tap" data-key="${key}" data-id="${id}" aria-pressed="${on}">${photoTag(pic, '', false)}<span>${esc(label)}${small ? `<small>${esc(small)}</small>` : ''}</span>${icon('check')}</button>`;
const wtChip = (key, id, label, on, ico = '') =>
  `<button class="chip ${on ? 'active' : ''}" data-action="wt-tap" data-key="${key}" data-id="${id}" aria-pressed="${on}">${ico ? icon(ico) : ''}${esc(label)}</button>`;
function wtTurn() {
  const p = wt.mine,
    head = (t, sub) =>
      `<div class="wt-top"><small>${wt.who + 1} of ${wt.n}</small><span class="wt-parts" role="img" aria-label="Step ${wt.part + 1} of 3">${[0, 1, 2].map((i) => `<i class="${i <= wt.part ? 'on' : ''}"></i>`).join('')}</span></div><h1>${t}</h1><p class="wt-lead">${sub}</p>`,
    foot = `<div class="wt-foot">${wt.part ? `<button class="iconbtn" data-action="wt-prev" aria-label="Back">${icon('left')}</button>` : ''}<button class="btn" data-action="wt-next">${wt.part === 2 ? `${icon('check')} Done` : `Next ${icon('arrow')}`}</button></div>`;
  if (!wt.part)
    return `${head('What sounds good?', 'Tap all you like.')}<div class="moodgrid wt-moods">${MOODS.map(([k, l]) => wtTile('moods', k, l, p.moods.includes(k), moodCover(k))).join('')}</div>${foot}`;
  if (wt.part === 1)
    return `${head('Where would you love to go?', 'Tap all you like.')}<div class="moodgrid wt-deck">${wt.deck
      .map((id) => {
        const name = cpName(C[id]);
        return wtTile(
          'places',
          id,
          name,
          p.places.includes(id),
          id,
          C[id].country === name ? '' : C[id].country,
        );
      })
      .join('')}</div>${foot}`;
  return `${head('Just between us', 'Nobody else sees this. Skip what you like.')}<h2 class="wt-q">${budgetOrigin() ? 'Most you would spend' : 'Most you would spend there'}</h2><div class="chips" role="group" aria-label="Most you would spend">${[...bandsUSD().map((u) => [u, cash(u)]), [0, 'Any']].map(([u, t]) => wtChip('cap', u, t, p.cap === u)).join('')}</div><h2 class="wt-q">Rather not</h2><div class="chips wt-skips" role="group" aria-label="Rather not">${WT_SKIPS.filter(
    ([k]) => (k === 'far' ? budgetOrigin() : k !== 'crowd' || wt.month),
  )
    .map(([k, ico, t]) => wtChip('skips', k, t, p.skips.includes(k), ico))
    .join('')}</div>${foot}`;
}
// Between two people, and before the answer: nothing of what was picked is on the page.
function wtCover(h, sub, btn) {
  const done = wt.step === 'ready' ? wt.n : wt.who;
  return `<section class="wt-cover">${wtRoad(done, done)}<h1>${h}</h1><p>${sub}</p><button class="btn" data-action="wt-on">${btn}</button></section>`;
}
// Said in a word: the daytime highs are a rough guide, and a number would sound surer than that.
const wtFeels = (t) =>
  t >= 31 ? 'Hot' : t >= 24 ? 'Warm' : t >= 16 ? 'Mild' : t >= 8 ? 'Cool' : 'Cold';
const wtDaysOf = (x) => x.trip.reduce((s, [, d]) => s + d, x.trip.length - 1);
function wtCard(x) {
  const c = C[x.id],
    o = budgetOrigin(),
    stops = x.trip.length > 1 ? x.trip.map(([id]) => cpName(C[id])).join(' · ') : '',
    facts = [
      ['coin', `${cash(x.cost)} each${o ? '' : ' there'}`],
      o && (x.fly ? ['plane', `${x.fly} h`] : ['train', 'No flight']),
      [x.hi < 8 ? 'snow' : 'sun', wtFeels(x.hi)],
    ].filter(Boolean);
  return `<article class="pickcard wt-card${wt.road === x.id ? ' picked' : ''}" data-action="city" data-id="${x.id}"><div class="pk-photo">${photoTag(x.id, '', false)}${wt.road === x.id ? `<b class="wt-this">${icon('fork')} This one</b>` : ''}</div><div class="pk-body"><h3><button type="button" class="cardlink" aria-label="Explore ${esc(c.name)}">${esc(cpName(c))}</button></h3><span class="citycountry">${esc(c.country)}</span><p class="wt-facts">${facts.map(([i, t]) => `<span>${icon(i)}${esc(t)}</span>`).join('')}</p><ul class="pk-why">${x.why.map(([i, t]) => `<li>${icon(i)}${esc(t)}</li>`).join('')}${stops ? `<li>${icon('route')}${wtDaysOf(x)} days: ${esc(stops)}</li>` : ''}</ul><button class="btn" data-action="wt-plan" data-id="${x.id}" aria-label="Plan ${esc(c.name)}">Plan this ${icon('arrow')}</button></div></article>`;
}
const wtShown = () => wt.out.slice(wt.at, wt.at + 3);
function wtDone() {
  const list = wtShown(),
    ids = list.map((x) => x.id),
    over = list.every((x) => x.over);
  return `<h1>${wt.at ? 'Three more for you all' : 'These suit you all'}</h1><p class="wt-lead">${wt.month ? `${MONTHS_LONG[wt.month - 1]} · ` : ''}${CHOOSE_DAYS.find(([d]) => d === wt.days)[1]}</p>${
    over
      ? `<p class="choosefix wt-over"><strong>Nothing fits every budget for this long. These come closest.</strong>${wt.short ? ` <button class="inline-link" data-action="wt-short">See ${wt.short.days} days, which does</button>` : ''}</p>`
      : ''
  }<div class="pickgrid">${list.map(wtCard).join('')}</div><div class="actions chooseactions wt-more"><button class="btn light" data-action="wt-spin">${icon('fork')} Let the road pick</button><a class="btn light" href="#/compare/${ids.join(',')}">${icon('grid')} Side by side</a><button class="btn light" data-action="wt-send">${icon('share')} Send to all</button><button class="btn light" data-action="wt-others">${icon('shuffle')} ${wt.at + 3 < wt.out.length ? 'Three more' : 'The first three'}</button></div><button class="inline-link wt-again" data-action="wt-again">${icon('friends')} Start again</button>`;
}
function renderWhereTo() {
  headerActive('explore');
  if (!wt) {
    wt = wtBack() || wtNew();
    // Opened again halfway: whoever holds the phone now says so first.
    if (wt.step === 'turn') wt.step = 'pass';
  }
  const page =
    wt.step === 'start'
      ? wtStart()
      : wt.step === 'turn'
        ? wtTurn()
        : wt.step === 'pass'
          ? wtCover(
              wt.who ? 'Pass it on' : 'Your turn',
              wt.who ? 'What was picked is out of sight.' : 'Pick what you like. Nobody sees it.',
              "I've got it",
            )
          : wt.step === 'ready'
            ? wtCover("That's everyone", 'Gather round.', `Show us ${icon('arrow')}`)
            : wtDone();
  $('#app').innerHTML =
    `<div class="wrap wtpage wt-${wt.step}">${/start|done/.test(wt.step) ? `<div class="backline"><a href="#/choose">${icon('left')} Choose</a></div>` : ''}${page}${wt.step === 'done' ? footer() : ''}</div>`;
}
function wtDraw() {
  wtKeep();
  renderWhereTo();
  window.scrollTo({ top: 0, behavior: 'instant' });
  const h = $('.wtpage h1');
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- taps
function wtTap(b) {
  const { key, id } = b.dataset,
    p = wt.mine;
  if (key === 'cap') p.cap = Number(id);
  else p[key] = p[key].includes(id) ? p[key].filter((x) => x !== id) : [...p[key], id];
  for (const x of $$(`[data-action="wt-tap"][data-key="${key}"]`)) {
    const on = key === 'cap' ? Number(x.dataset.id) === p.cap : p[key].includes(x.dataset.id);
    x.classList.toggle('active', on);
    x.setAttribute('aria-pressed', on);
  }
  wtKeep();
}
function wtNext() {
  if (wt.part < 2) wt.part++;
  else {
    wt.all.push(wt.mine);
    wt.mine = wtMine();
    wt.part = 0;
    wt.who++;
    wt.deck = wtDeal(wt.deck);
    if (wt.who === wt.n) wtAddUp();
    else wt.step = 'pass';
  }
  wtDraw();
}
// Three good places and nobody wants to be the one to say: a light runs over them and stops.
function wtSpin() {
  const cards = $$('.wt-card'),
    at = Math.floor(Math.random() * cards.length),
    stop = () => {
      if (!cards[at].isConnected) return;
      wt.road = cards[at].dataset.id;
      wtKeep();
      renderWhereTo();
      $('.wt-card.picked').scrollIntoView({ block: 'center', behavior: smoothly() });
      $('.wt-card.picked [data-action="wt-plan"]').focus({ preventScroll: true });
    };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return stop();
  cards[0].parentElement.scrollIntoView({ block: 'nearest', behavior: smoothly() });
  const steps = cards.length * 3 + at;
  let i = 0;
  const go = () => {
    if (!cards[at].isConnected) return;
    cards.forEach((c, j) => c.classList.toggle('lit', j === i % cards.length));
    if (i === steps) return setTimeout(stop, 350);
    i++;
    setTimeout(go, 70 + i * i * 2.2);
  };
  go();
}
function wtPlan(id) {
  const x = wt.out.find((y) => y.id === id),
    when = wt.month && psMonthList().find(({ m }) => m === wt.month),
    plan = {
      trip: x.trip.map(([c]) => c),
      days: Object.fromEntries(x.trip),
      people: wt.n,
      checklist: ['pl-days'],
    };
  if (when) {
    // The day comes from the month alone, not from the plan that is open now.
    const was = S.startDate;
    S.startDate = '';
    plan.startDate = psMonthDay(when.y, when.m);
    S.startDate = was;
    psOpen = 'dates';
  }
  asStart(plan, `${tpCities(plan.trip)}, for ${wt.n}.`);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="wt-"]');
  if (!b || !wt) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  if (a === 'wt-tap') return wtTap(b);
  if (a === 'wt-next') return wtNext();
  if (a === 'wt-spin') return wtSpin();
  if (a === 'wt-plan') return wtPlan(id);
  if (a === 'wt-send') {
    choosePicks = wtShown().map((x) => x.id);
    return chooseSend();
  }
  if (a === 'wt-n') {
    wt.n = Number(id);
    wtKeep();
    renderWhereTo();
    return $(`[data-action="wt-n"][data-id="${id}"]`).focus({ preventScroll: true });
  }
  if (a === 'wt-go') {
    wt.deck = wtDeck();
    wtSeen.push(...wt.deck);
    wt.deck = wtDeal(wt.deck);
    wt.step = 'turn';
  } else if (a === 'wt-prev') wt.part--;
  else if (a === 'wt-on') wt.step = wt.step === 'ready' ? 'done' : 'turn';
  else if (a === 'wt-short') {
    Object.assign(wt, { out: wt.short.list, days: wt.short.days, short: null, at: 0, road: '' });
  } else if (a === 'wt-others') {
    wt.at = wt.at + 3 < wt.out.length ? wt.at + 3 : 0;
    wt.road = '';
  } else if (a === 'wt-again') {
    const { n, days, month } = wt;
    if (wtSeen.length > 60) wtSeen = [];
    wt = { ...wtNew(), n, days, month };
  }
  wtDraw();
});
document.addEventListener('change', (e) => {
  const { id, value } = e.target;
  if (!/^wt-(when|long|from)$/.test(id)) return;
  if (id === 'wt-when') wt.month = Number(value);
  else if (id === 'wt-long') wt.days = Number(value);
  else {
    B().origin = value;
    persist();
  }
  wtKeep();
  renderWhereTo();
  $('#' + id).focus({ preventScroll: true });
});

// The search box: "where should we go", "group trip". The row that opens the page, or null.
const WT_SAID =
  /^(?:where (?:should|shall|can|do|could) (?:we|us)(?: all)? go|(?:pick|choose|decide) together|(?:a )?(?:group|friends) (?:trip|holiday|vacation)|(?:a )?(?:trip|holiday|vacation) with (?:my )?friends)$/;
// A function, not a const: the search box is there before this file is.
function wtSaid(q) {
  return WT_SAID.test(q)
    ? {
        kind: 'whereto',
        id: '',
        pic: moodCover('bigcity'),
        label: 'Pick together',
        sub: 'One phone, two to six of you',
      }
    : null;
}
