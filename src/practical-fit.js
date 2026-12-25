// What this trip needs from the Practical tab, so the board shows a handful of tiles and folds the
// rest into one "more topics" list (src/practical.js draws both). Nothing is dropped: a topic is
// either a tile, or a row in the list.
//
// - fitKeys(c, tiles, now): the tiles to show. A short core for the part of the trip you are in
//   (just looking, before, arriving, there, last day), plus topics this city or your trip makes
//   matter: kids along, a holiday on your dates, a car city, thin air, a wash day.
// - knowHtml(c, tiles, now): "Know first", the serious things (emergency number, visa, travel
//   advice, health, laws) in short lines above the tiles, whichever part their card is in. A tap
//   opens the card it came from. It only repeats what the cards already hold, so there is no data
//   of its own to keep in step.

// The core for each part of the trip, '' for a city you are only looking at.
const FIT_CORE = {
  '': ['guide', 'entry', 'wx', 'money', 'stay', 'around', 'eat', 'help'],
  before: ['guide', 'entry', 'wx', 'money', 'connect', 'arrive', 'stay', 'around', 'eat', 'help'],
  arrive: ['entry', 'arrive', 'stay', 'room', 'around', 'money', 'connect', 'eat', 'help'],
  days: ['around', 'eat', 'hours', 'loo', 'safe', 'money', 'manners', 'help'],
  leave: ['leave', 'around', 'eat', 'money', 'help'],
};
// Cities with no quick guide keep their older notes under these names.
const FIT_OLD = { around: 'oldaround', eat: 'oldfood', stay: 'oldbase', arrive: 'oldin' };

// Your months in this city, or the month picked on home; empty when neither is known.
function fitMonths(c) {
  const mine = hdTripDays()
    .filter((d) => d.city?.id === c.id)
    .map((d) => Number(d.date.slice(5, 7)));
  return [...new Set(mine.length ? mine : [budgetMonth()].filter(Boolean))];
}

// Topics that matter because of who is going, when, or what this city is like.
function fitExtras(c, now) {
  const ms = fitMonths(c),
    win = hdWindow(c),
    off = win.trip && hdFind(c, win.dates),
    beaches = bcBeaches(c).length,
    warm = ms.some((m) => c.climate?.hi?.[m - 1] >= 24);
  return Object.entries({
    kids: S.kids,
    legs: S.chair || S.gentle || S.kids === 'small',
    events: ms.some((m) => eventsIn(c, m).length),
    hol: off && off.days.length + off.seasons.length,
    high: hiLevel(hiCity(c) ?? 0) >= 1,
    drive: (dvCar(c) === 2 && c.country !== dvHome()) || wrMatters(c, ms),
    air: ms.some((m) => aqMonths(c)[m - 1]),
    beach: ms.length ? beaches && warm : beaches > 2,
    wild: wdList(c).length,
    strike: now && stInfo(c)?.often === 2,
    wash: cwDays().some((d) => d.c.id === c.id),
  })
    .filter(([, on]) => on)
    .map(([k]) => k);
}

function fitKeys(c, tiles, now) {
  const has = new Set(tiles.map((x) => x.key)),
    // On the last day the way out is what matters; the rest waits in the list.
    want = [...FIT_CORE[now], ...(now === 'leave' ? [] : fitExtras(c, now))];
  return new Set(want.map((k) => (has.has(k) ? k : FIT_OLD[k])).filter((k) => has.has(k)));
}

// The serious things, by kind. Each is [words, tile key, quick guide row it sits in].
function knowGroups(c, tiles, now) {
  const has = new Set(tiles.map((x) => x.key)),
    k = c.countryGuide || {},
    g = c.guide || {},
    e = has.has('entry') ? c.entry : null,
    ours = enOurs(),
    abroad = enHome() !== c.country,
    ms = fitMonths(c),
    bugs = bbInfo(c) || {},
    drink = dkInfo(c) || {},
    hazy = aqAreas(c).filter((a) => a.lvl >= 2 && (!ms.length || a.m.some((m) => ms.includes(m)))),
    // Once you are there the border is behind you.
    inside = now === 'days' || now === 'leave',
    fever = e && (EN_YF[e.yf] || enFever().some((x) => x.name === c.country)),
    noMeds =
      abroad && ['rx', 'adhd', 'pain', 'sleep', 'cold'].some((m) => mdRule(c.country, m).lvl === 4),
    rules = (g.rules || []).length + (k.rules || []).length,
    advice = k.advisory?.[0] || 0,
    watch = (g.watch || k.watch)?.[0];
  const border = !inside && [
    e && ours && e.need !== 'free' && [enCap(e.name || EN_NEED[e.need]?.[0] || 'Visa'), 'entry'],
    e && !ours && ['Check your visa', 'entry'],
    ...enForms(e)
      .filter((f) => !f.optional)
      .map((f) => [f.name, 'entry']),
    e && ours && e.pp?.[0] >= 3 && [`Passport: ${e.pp[0]} months to spare`, 'entry'],
    fever && ['Yellow fever card', 'entry'],
    (bgInfo(c)?.lvl || 0) >= 2 && ['Declare all food', 'bag'],
  ];
  const back = e && ours && e.back && enBackOn(e.back) && [e.back.title, 'entry'];
  const safety = [
    abroad && advice >= 3 && [QG.advisory[advice], 'guide', 'advisory'],
    watch === 3 && [QG_SHORT.watch[3], 'guide', 'watch'],
    c.safe?.night === 1 && [SF_NIGHT[1][1], 'safe'],
    (qkInfo(c)?.q || 0) >= 2 && ['Earthquakes happen', 'quake'],
    ...wdList(c)
      .slice(0, 1)
      .map(([kind, gap]) => [`${WD_KIND[kind][0]}${gap ? `: keep ${gap} away` : ''}`, 'wild']),
  ];
  const health = [
    back,
    !inside &&
      abroad &&
      /hepatitis|typhoid/i.test(`${g.health || ''} ${k.health || ''}`) && [
        'Ask about vaccines',
        'guide',
        'health',
      ],
    bugs.malaria ? ['Malaria in parts', 'bugs'] : bugs.mos === 2 && ['Dengue mosquitoes', 'bugs'],
    bugs.rabies && ['Don’t pet animals', 'bugs'],
    tmLevel(c) >= 3 && ['Bottled water only', 'tummy'],
    hiLevel(hiCity(c) ?? 0) >= 1 && [`Thin air: ${hiM(hiCity(c))}`, 'high'],
    hazy.length && [`Smoky ${aqSpan(hazy[0].m)}`, 'air'],
    drink.fake && ['Skip cheap spirits', 'drink'],
  ];
  const law = [
    noMeds && ['Some medicines banned', ...(rules ? ['guide', 'rules'] : ['entry'])],
    SM_VAPE[smInfo(c)?.vape]?.[2] && ['No vapes', 'smoke'],
    drInfo(c)?.d === 'no' && ['No drones', 'drone'],
    drink.law === 'none' && ['No alcohol', 'drink'],
    drink.law === 'resort' && ['Alcohol at resorts only', 'drink'],
    lqInfo(c)?.lvl >= 3 && ['Same-sex relations illegal', 'lgbtq'],
    e?.carry === 'orig' && ['Carry your passport', 'entry'],
    rules && ['Local rules', 'guide', 'rules'],
  ];
  return [
    ['passport', 'Border', border],
    ['shield', 'Safety', safety],
    ['health', 'Health', health],
    ['sign', 'Law', law],
  ]
    .map(([ico, name, xs]) => [ico, name, (xs || []).filter((x) => x && has.has(x[1]))])
    .filter(([, , xs]) => xs.length);
}

// One slim line a kind, all its words in view; a tap shows them as buttons to their cards. A kind
// with one thing to say goes straight to its card.
const knowGo = ([t, key, row], cls, body = esc(t)) =>
  `<button type="button" class="${cls}" data-action="pr-go" data-key="${key}"${row ? ` data-row="${row}"` : ''}>${body}</button>`;
function knowRow([ico, name, xs]) {
  const line = (end) =>
    `${icon(ico)}<span class="kf-words"><small>${name}</small><b>${xs.map(([t], i) => `<span>${esc(t)}${i < xs.length - 1 ? ' ·' : ''}</span>`).join(' ')}</b></span>${icon(end)}`;
  return `<li>${
    xs.length === 1
      ? knowGo(xs[0], 'kf-line', line('arrow'))
      : `<details class="kf-row"><summary class="kf-line">${line('down')}</summary><div class="kf-chips">${xs.map((x) => knowGo(x, 'kf-chip')).join('')}</div></details>`
  }</li>`;
}

function knowHtml(c, tiles, now) {
  const calls = rdCalls(c.countryGuide?.emergency || ''),
    rows = knowGroups(c, tiles, now).map(knowRow).join('');
  if (!calls && !rows) return '';
  return `<section class="kf" aria-labelledby="kf-h"><h3 class="pr-ph" id="kf-h">Know first</h3>${rows ? `<ul class="kf-rows">${rows}</ul>` : ''}${calls ? `<div class="kf-calls">${calls}</div>` : ''}</section>`;
}
