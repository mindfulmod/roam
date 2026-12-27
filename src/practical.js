// The Practical tab as a calm board of picture tiles. Each card (quick guide, border, weather,
// phone and power, getting in, where to stay, getting around, eating, money, fair prices, manners, legs, after dark,
// on your own, help, going home, festivals) folds into one tile: a drawn badge or a photo, a name
// and one fact. A tap opens the whole card across the row; nothing is left out, only folded.
//
// Three parts, top to bottom (which topic goes where is src/practical-fit.js):
// 1. "Know first": emergency numbers and the serious things in short lines.
// 2. The handful of tiles this trip needs now, the part of the trip you are in first.
// 3. "N more topics": every other card as a slim row, by part of the trip, folded.
//
// Links in: ?tab=arrival&card=<key> opens one tile (card=all opens every tile), and the quick
// guide's stamps and the Today chips (data-action qg-jump) open the tile that holds their row.

const PR_PHASES = [
  ['before', 'Before you go'],
  ['arrive', 'Arriving'],
  ['days', 'Out and about'],
  ['eat', 'Food and people'],
  ['leave', 'Help and going home'],
];
// Phases that lead together: while you are there, both day-to-day groups come first.
const PR_WITH = { days: ['days', 'eat'] };
const PR_NOW = {
  before: 'Your trip is coming',
  arrive: 'You arrive soon',
  days: 'You are here',
  leave: 'Your last day',
};

// You are in this city today, on the trip planned on this phone.
function prHere(c) {
  const dates = S.trip.includes(c.id) && typeof rdDates === 'function' ? rdDates() : null,
    d = dates && dates.today >= dates.first ? rdDayList()[tpDays(dates.first, dates.today)] : null;
  return (d?.to || d?.city)?.id === c.id;
}
// Where this city sits in your trip today: the part of the board to lead with, or ''.
function prNow(c) {
  if (!S.trip.includes(c.id) || typeof rdDates !== 'function') return '';
  const dates = rdDates();
  if (!dates || dates.today < dates.first) return 'before';
  if (dates.today > dates.last) return '';
  const list = rdDayList(),
    i = tpDays(dates.first, dates.today),
    d = list[i];
  if (!d) return '';
  const here = d.to || d.city;
  if (here.id !== c.id) {
    // Still to come on this trip: how to get in leads; already left: no lead.
    const later = list.slice(i + 1).some((x) => (x.to || x.city).id === c.id);
    return later ? 'arrive' : '';
  }
  if (d.to || i === 0 || list[i - 1].night) return 'arrive';
  if (i === list.length - 1) return 'leave';
  return 'days';
}

// The open tile's bar says its card's subtitle only where that is a fact: the currency's name. The
// rest ("Getting into Japan" under At the border) said the title twice.
const prSub = (x) =>
  x.key === 'money'
    ? x.html.match(/^<section[^>]*><header[^>]*>[\s\S]*?<\/h3><p[^>]*>(.*?)<\/p>/)?.[1] || ''
    : '';
// Short facts, one a line (a "· x" left at a line start reads as a stray dot).
const prLines = (...xs) =>
  xs
    .filter(Boolean)
    .map((x) => `<span class="pr-line">${esc(x)}</span>`)
    .join('');
// Text back out of a card's HTML, to be escaped once more by prLines.
const prText = (h) =>
  h &&
  h.replace(
    /&(amp|lt|gt|quot|#39);/g,
    (m, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[k],
  );
// The next festival from this month (or the trip's month): "Sanja Matsuri, May".
function prNextEvent(c) {
  const ev = c.events || [];
  if (!ev.length) return '';
  // One held while you are there comes before the calendar.
  const day = hdWindow(c).trip && hdWindow(c).dates.find((x) => hdFest(c, x));
  if (day) {
    const f = hdFest(c, day);
    return prLines(`${f.name}, ${hdDate(f.from > day ? f.from : day)}`, 'On your dates');
  }
  const from = budgetMonth() || new Date().getMonth() + 1,
    gap = (e) => Math.min(...e.months.map((x) => (x - from + 12) % 12)),
    e = [...ev].sort((a, b) => gap(a) - gap(b))[0],
    mo = e.months.find((x) => (x - from + 12) % 12 === gap(e));
  return prLines(`${e.name}, ${MONTHS[mo - 1]}`, ev.length > 1 && `+${ev.length - 1} more`);
}
// Going home at a glance: when to be at the airport, and the tax back threshold.
function prLeaveFact(c) {
  if (typeof lvBeThere !== 'function') return '';
  // The card always says when to be at the airport, so the tile does too. Only the first word
  // goes lower case: "from A$300", not "from a$300".
  const t = c.leave?.tax;
  return prLines(
    `Airport ${lvBeThere(c) / 60} h before`,
    t &&
      t.how !== 'none' &&
      lvAbroad(c) &&
      `Tax back: ${lvMin(t).replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())}`,
  );
}
// The board's running order: a trip from start to end, and a day from morning to night.
const PR_ORDER = [
  'guide',
  'entry',
  'wx',
  'events',
  'hol',
  'money',
  'oldcash',
  'connect',
  'bag',
  'arrive',
  'oldin',
  'stay',
  'oldbase',
  'room',
  'sleep',
  'high',
  'around',
  'oldaround',
  'drive',
  'strike',
  'loo',
  'wash',
  'bugs',
  'beach',
  'air',
  'legs',
  'smoke',
  'drone',
  'wild',
  'safe',
  'eat',
  'hours',
  'oldfood',
  'fair',
  'manners',
  'tummy',
  'drink',
  'solo',
  'lgbtq',
  'kids',
  'help',
  'care',
  'quake',
  'leave',
  'oldbuy',
];

// Every tile this city has, in board order within each phase.
function prTiles(c) {
  const g = c.guide || {},
    k = c.countryGuide || {},
    t = [];
  const add = (key, phase, title, html, fact = '', pic = '') =>
    html && t.push({ key, phase, title, html, fact, pic });
  const guide = cityGuide(c);
  add(
    'guide',
    'before',
    `${c.name} in a minute`,
    guide,
    // Before you are there, the stamps above the tabs say how safe and how much English (guideStamps
    // in src/guide.js), so the tile says what else is inside. There, they are gone: it says them.
    (!prHere(c)
      ? [
          (g.rules || k.rules)?.length && 'Local rules',
          g.pack?.length && 'What to pack',
          g.views && 'Best views',
          g.wildlife && 'Wildlife',
        ]
          .filter(Boolean)
          .slice(0, 2)
      : [
          // High is already up in Know first.
          (g.watch || k.watch) &&
            (g.watch || k.watch)[0] !== 3 &&
            QG_SHORT.watch[(g.watch || k.watch)[0]],
          k.english && QG_SHORT.english[k.english[0]],
        ]
    )
      .filter(Boolean)
      // One fact a line: a "· English" left at the start of a line reads as a stray dot.
      .map((x) => `<span class="pr-line">${esc(x)}</span>`)
      .join(''),
    icon('compass'),
  );
  const entry = entryHtml(c);
  add(
    'entry',
    'before',
    'At the border',
    entry,
    prLines(
      prText(entry.match(/<small>Visa<\/small><b>(.*?)<\/b>/)?.[1]),
      prText(entry.match(/<small>Stay up to<\/small><b>(.*?)<\/b>/)?.[1])?.replace(/^/, 'Up to '),
    ),
    icon('passport'),
  );
  // Weather by month carries the city's "when to go" note, so the two never sit apart.
  let wx = wxCityHtml(c);
  const when = c.seasonNote
    ? `<div class="pr-when"><h4 class="mv-sub">When to go</h4>${foldText(c.seasonNote)}</div>`
    : '';
  if (wx) wx = wx.replace(/<p class="mv-fine">/, `${when}<p class="mv-fine">`);
  else if (when) wx = `<section class="infocard pr-legacy">${when}</section>`;
  const m = cityMonth(c),
    hi = m ? c.climate?.hi?.[m - 1] : null;
  add(
    'wx',
    'before',
    wxCityHtml(c) ? 'Weather' : 'When to go',
    wx,
    Number.isFinite(hi)
      ? `${MONTHS[m - 1]}: ${Math.round(hi)}° highs`
      : c.climate
        ? `Highs ${Math.round(Math.min(...c.climate.hi))}° to ${Math.round(Math.max(...c.climate.hi))}°`
        : 'Month by month',
    icon('sun'),
  );
  add(
    'money',
    'before',
    'Money',
    cityMoney(c),
    // What a day costs stands above the tabs; here, how you pay and whether you tip.
    prLines(
      ['', 'Card is fine', 'Card and cash', 'Mostly cash'][k.pay?.[0]],
      c.money?.tip && (c.money.tip[0] ? `Tip: ${c.money.tip[1]}` : c.money.tip[1]),
    ) || (c.dailyBudget ? `${mnRange(c.dailyBudget, c.currency)} a day` : ''),
    icon('wallet'),
  );
  // Phone and power: the adapter to pack is the fact; at home, how easy free wifi is.
  const pw = c.connect && cnHome().country !== c.country ? cnPower(c.countryGuide) : null;
  add(
    'connect',
    'before',
    'Phone and power',
    connectHtml(c),
    pw
      ? pw.adapter
        ? `Adapter: type ${cnBuyType(pw)}`
        : 'No adapter needed'
      : c.connect
        ? ['', 'Wifi patchy, use data', 'Wifi at stays and cafés', 'Free wifi almost everywhere'][
            c.connect.wifi
          ]
        : '',
    icon('plug'),
  );
  const ev = cityEvents(c);
  add('events', 'before', 'Festivals', ev, prNextEvent(c), icon('star'));
  // Holidays and days off (src/holidays.js): shut doors and full trains, on your dates.
  add('hol', 'before', 'Holidays and days off', holidaysHtml(c), hdFact(c), icon('calendar'));
  // Arriving
  // Food in your bag (src/bag.js): meat, cheese, fruit at the border; declare it all where strict.
  add('bag', 'arrive', 'Food in your bag', bagHtml(c), bgFact(c), icon('bag'));
  const arr = arriveHtml(c);
  add(
    'arrive',
    'arrive',
    'Getting in',
    arr,
    (() => {
      const hubs = c.arrive?.hubs || [],
        codes = hubs.map((h) => h.code).filter(Boolean);
      // Airport codes read short; a city of stations names its first.
      return codes.length ? codes.slice(0, 3).join(' · ') : hubs[0]?.name || '';
    })(),
    icon('plane'),
  );
  const area = c.stayAreas?.areas?.[0];
  add(
    'stay',
    'arrive',
    'Where to stay',
    cityStayAreas(c),
    c.stayAreas
      ? esc(
          c.stayAreas.areas.length > 1
            ? `${c.stayAreas.areas[0].name} +${c.stayAreas.areas.length - 1}`
            : c.stayAreas.areas[0].name,
        )
      : '',
    area ? visualTag(area.photo, '', true, true) : icon('pin'),
  );
  // Checking in (src/room.js): hours, passport, city tax, room norms, the door, landing late.
  add('room', 'arrive', 'Checking in', roomHtml(c), rmFact(c), icon('key'));
  // Sleep well (src/sleep.js): light, warm nights, sounds, quieter areas, what to ask.
  add('sleep', 'arrive', 'Sleeping well', sleepHtml(c), slFact(c), icon('moon'));
  // Day to day
  add(
    'around',
    'days',
    'Getting around',
    aroundHtml(c),
    // How good it is stands above the tabs; here, what to pay with.
    c.around?.pay?.[0] ? esc(c.around.pay[0][1]) : g.transit ? QG_SHORT.transit[g.transit[0]] : '',
    icon('route'),
  );
  const food = c.items
    .map((x) => P[x.id])
    .find((p) => p && p.kind === 'eat' && PHOTO[p.id] && !PHOTO[p.id].context);
  add(
    'eat',
    'eat',
    'Eating',
    eatHtml(c),
    c.food ? `Street food: ${FD_STREET[c.food.street[0]].toLowerCase()}` : '',
    food ? photoTag(food.id, '', true, true) : icon('food'),
  );
  add(
    'fair',
    'eat',
    'Fair prices',
    fairHtml(c),
    c.fair
      ? prLines(
          FR_HAGGLE[c.fair.haggle]?.[0],
          FR_TAXI[c.fair.taxi] && `Taxi: ${FR_TAXI[c.fair.taxi][0].toLowerCase()}`,
        )
      : '',
    icon('receipt'),
  );
  add(
    'manners',
    'eat',
    'Manners',
    mannersHtml(c) || '',
    // The first "do" says more at a glance than a count of them; tipping is Money's to say.
    c.manners
      ? esc(
          c.manners.do.find(([, t]) => !/^tip\b/i.test(t))?.[1] ||
            `${c.manners.dont.length} don’ts`,
        )
      : '',
    icon('hand'),
  );
  add('legs', 'days', 'Easy on the legs', legsHtml(c), ezFact(c), icon('stairs'));
  // If there's a strike (src/strike.js): how often, the day-before check, what runs, refunds.
  add('strike', 'days', 'If there’s a strike', strikeHtml(c), stFact(c), icon('megaphone'));
  // Animals around (src/wild.js): bears, bison, monkeys, deer: the distance to keep, one do.
  add('wild', 'days', 'Animals around', wildHtml(c), wdFact(c), icon('paw'));
  // Smoking and vapes (src/smoke.js): vape bans, marked smoking spots, flying with a vape.
  add('smoke', 'days', 'Smoking and vapes', smokeHtml(c), smFact(c), icon('smoke'));
  // Flying a drone (src/drone.js): customs, permits, sign-ups and parks, every country.
  add('drone', 'days', 'Flying a drone', droneHtml(c), drFact(c), icon('drone'));
  // Up high (src/high.js): a city at 1,500 m or more, or one with sights high above it.
  add('high', 'arrive', 'Up high', highHtml(c), hiFact(c), icon('peak'));
  add(
    'safe',
    'days',
    'After dark',
    safeHtml(c),
    c.safe ? SF_NIGHT[c.safe.night][1] : '',
    icon('moon'),
  );
  add('solo', 'eat', 'On your own', soloHtml(c), c.solo ? SO_EAT[c.solo.eat][1] : '', icon('solo'));
  // Happy tummy (src/tummy.js): water, ice, fruit, street food, and what to do if it happens.
  // When things open (src/hours.js): meal hours, the kitchen gap, shop hours, on a drawn day.
  // Pharmacy and doctor (src/care.js): the sign to look for, the pharmacist, late, a doctor.
  add('care', 'leave', 'Pharmacy and doctor', careHtml(c), phFact(c), icon('pill'));
  add('hours', 'eat', 'When things open', hoursHtml(c), ohFact(c), icon('clock'));
  add('tummy', 'eat', 'Happy tummy', tummyHtml(c), tmFact(c), icon('tummy'));
  // A drink here (src/drink.js): age, where, the street, buying it; or against the law.
  add('drink', 'eat', 'A drink here', drinkHtml(c), dkFact(c), icon('glass'));
  // LGBTQ+ travellers (src/lgbtq.js): how open you can be, hands, one bed, apps, the law.
  add('lgbtq', 'eat', 'LGBTQ+ travellers', lgbtqHtml(c), lqFact(c), icon('heart'));
  // Driving here (src/drive.js): the side of the road, the licence, whether a car helps.
  // At home only the winter part is news (src/winroads.js).
  const dv = driveHtml(c);
  add(
    'drive',
    'days',
    dv ? 'Driving' : 'Winter roads',
    dv + winroadsHtml(c),
    dv ? dvFact(c) : wrFact(c),
    icon(dv ? 'car' : 'snow'),
  );
  add(
    'loo',
    'days',
    'Toilets and water',
    looHtml(c),
    c.loo ? prLines(LO_PAY[c.loo.pay], c.loo.bin ? 'Paper in the bin' : LO_SEAT[c.loo.seat]) : '',
    icon('drop'),
  );
  // Clean clothes (src/wash.js): the usual way to wash, drying, a sink wash, your wash day.
  add('wash', 'days', 'Clean clothes', washHtml(c), cwFact(c), icon('shirt'));
  // Bites and bugs (src/bugs.js): mosquito months, malaria, ticks, animals, the bed.
  add('bugs', 'days', 'Bites and bugs', bugsHtml(c), bbFact(c), icon('shield'));
  // At the beach (src/beach.js): only where beaches are among the places.
  const sea = bcBeaches(c)[0];
  add(
    'beach',
    'days',
    'At the beach',
    beachHtml(c),
    bcFact(c),
    sea && PHOTO[sea.id] ? visualTag(sea.id, '', true, true) : icon('wave'),
  );
  // Hazy air (src/air.js): smoke, smog and dust seasons, and what helps on a hazy day.
  add('air', 'days', 'Hazy air', airHtml(c), aqFact(c), icon('cloud'));
  // With kids: a sight kids enjoy as the picture; jumps to the tired legs card for prams.
  const teens = S.kids === 'teen',
    kid = ((teens && c.kids?.teens) || c.kids?.places || [])
      .map((id) => P[id])
      .find((p) => p && PHOTO[p.id]);
  add(
    'kids',
    'eat',
    teens ? 'With teenagers' : 'With kids',
    kidsHtml(
      c,
      t.some((x) => x.key === 'legs'),
    ),
    c.kids ? KD_WEL[c.kids.wel][1] : '',
    kid ? visualTag(kid.id, '', true, true) : icon('kids'),
  );
  add(
    'help',
    'leave',
    'Something wrong?',
    helpCard(c),
    // The numbers themselves are call buttons in Know first.
    'Sick, robbed, lost passport',
    icon('shield'),
  );
  // Leaving
  // If the ground shakes (src/quake.js): only where quakes, tsunamis or volcanoes matter.
  add('quake', 'leave', 'If the ground shakes', qkHtml(c), qkFact(c), icon('wave'));
  add('leave', 'leave', 'Going home', leaveHtml(c), prLeaveFact(c), icon('home'));
  // Cities without a quick guide keep their older notes, each as its own tile.
  if (!guide) {
    const old = [
      !c.arrive && ['oldin', 'arrive', 'From the airport', 'train', c.arrival],
      ['oldaround', 'days', 'Getting around', 'route', c.gettingAround],
      !c.stayAreas && ['oldbase', 'arrive', 'Where to stay', 'pin', c.baseArea],
      c.cashTip && [
        'oldcash',
        'before',
        'Cash to carry',
        'wallet',
        c.cashTip +
          (c.cashPerDay
            ? ` Carry about ${range(c.cashPerDay, c.currency)} per person a day; it is part of your spending budget, not extra.`
            : ''),
      ],
      ['oldfood', 'eat', 'What to eat', 'food', c.foodTip],
      ['oldbuy', 'leave', 'To bring home', 'bag', c.buyTip],
    ].filter((x) => x && x[4]);
    for (const [key, phase, title, ico, body] of old)
      add(
        key,
        phase,
        title,
        `<section class="infocard pr-legacy"><h3>${icon(ico)}${esc(title)}</h3>${foldText(body)}</section>`,
        '',
        icon(ico),
      );
  }
  const at = (x) => (PR_ORDER.includes(x.key) ? PR_ORDER.indexOf(x.key) : 99);
  return t.sort((a, b) => at(a) - at(b));
}

function prTileHtml(x, open) {
  const sub = prSub(x);
  return `<details class="pr-tile pr-${x.key}" id="pr-${x.key}" data-key="${x.key}"${open ? ' open' : ''}><summary><span class="pr-pic${/<img|<svg class="art/.test(x.pic) ? ' photo' : ''}" aria-hidden="true">${x.pic}</span><span class="pr-words"><b>${esc(x.title)}</b>${x.fact ? `<small class="pr-fact">${x.fact}</small>` : ''}${sub ? `<small class="pr-sub">${sub}</small>` : ''}</span>${icon('down')}</summary><div class="pr-body">${x.html}</div></details>`;
}

// The whole tab.
function practicalHtml(c) {
  const tiles = prTiles(c),
    now = prNow(c),
    want = new URLSearchParams(location.hash.split('?')[1] || '').get('card') || '',
    lead = PR_WITH[now] || [now],
    order = now
      ? [
          ...PR_PHASES.filter((p) => lead.includes(p[0])),
          ...PR_PHASES.filter((p) => !lead.includes(p[0])),
        ]
      : PR_PHASES;
  const tile = (x) => prTileHtml(x, want === 'all' || want === x.key),
    keys = fitKeys(c, tiles, now),
    // The shown tiles run in trip order too, the part you are in first.
    shown = order.flatMap(([ph]) => tiles.filter((x) => x.phase === ph && keys.has(x.key))),
    rest = tiles.filter((x) => !keys.has(x.key));
  const phases = order
    .map(([ph, name]) => {
      const xs = rest.filter((x) => x.phase === ph);
      return xs.length
        ? `<section class="pr-phase" aria-labelledby="pr-h-${ph}"><h4 class="pr-ph" id="pr-h-${ph}">${esc(name)}</h4><div class="pr-grid">${xs.map(tile).join('')}</div></section>`
        : '';
    })
    .join('');
  const more = rest.length
    ? `<details class="pr-more"${want === 'all' || rest.some((x) => x.key === want) ? ' open' : ''}><summary>${icon('list')}<span><b>${rest.length} more topic${rest.length > 1 ? 's' : ''}</b><small>${esc(prPeek(rest))}</small></span>${icon('down')}</summary>${phases}</details>`
    : '';
  const title = now ? 'For your trip' : 'The basics';
  return `<div class="pr-board" data-city="${c.id}">${knowHtml(c, tiles, now)}<section class="pr-main" aria-labelledby="pr-h-main"><h3 class="pr-ph" id="pr-h-main">${title}${now ? `<span class="pr-nowtag">${icon('calendar')}${esc(PR_NOW[now])}</span>` : ''}</h3><div class="pr-grid">${shown.map(tile).join('')}</div></section>${more}<div class="pr-foot"><button type="button" class="btn small light" data-action="pr-all">${icon('list')} <span>Open all</span></button></div></div>`;
}

// A taste of what the folded list holds: "Festivals, driving, clean clothes…".
function prPeek(rest) {
  const first = [...new Set(rest.map((x) => x.phase))].map((ph) =>
    rest.find((x) => x.phase === ph),
  );
  const names = first
    .slice(0, 3)
    .map((x, i) => (i ? x.title.replace(/^[A-Z](?=[a-z])/, (l) => l.toLowerCase()) : x.title));
  return names.join(', ') + (rest.length > names.length ? '…' : '');
}

// Open the tile that holds an element (a row the quick guide stamps jump to, a card).
function prOpenFor(el) {
  const t = el?.closest?.('details.pr-tile');
  if (t && !t.open) t.open = true;
  // The tile may itself wait in the "more topics" list.
  const more = t?.closest('details.pr-more');
  if (more) more.open = true;
  return t;
}
// Draw the board again in place (another month picked), with what was open still open.
function prRedraw(c) {
  const open = new Set($$('.pr-board .pr-tile[open]').map((d) => d.id)),
    more = Boolean($('.pr-more')?.open);
  $('.pr-board').outerHTML = practicalHtml(c);
  if ($('.pr-more')) $('.pr-more').open = more;
  for (const d of $$('.pr-board .pr-tile')) {
    d.open = open.has(d.id);
    if (d.open) prOpenFor(d);
  }
  wsAfterRender();
}
// After the tab draws: open and show the tile a link asked for.
function prAfterRender() {
  const want = new URLSearchParams(location.hash.split('?')[1] || '').get('card');
  if (!want || want === 'all') return;
  const t = $('#pr-' + want);
  if (t) requestAnimationFrame(() => t.scrollIntoView({ block: 'start', behavior: 'instant' }));
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="pr-all"]');
  if (!b) return;
  const tiles = $$('.pr-board details.pr-tile'),
    more = $('.pr-board details.pr-more'),
    open = !(tiles.every((d) => d.open) && (!more || more.open));
  tiles.forEach((d) => (d.open = open));
  if (more) more.open = open;
  b.querySelector('span').textContent = open ? 'Fold all' : 'Open all';
});
// A "Know first" line or chip: open its card, or the quick guide row it came from, and show it.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="pr-go"]');
  if (!b) return;
  const tile = $('#pr-' + b.dataset.key),
    row = b.dataset.row && $('#qg-' + b.dataset.row),
    el = row || tile;
  if (!el) return;
  prOpenFor(el);
  if (row?.tagName === 'DETAILS') row.open = true;
  el.scrollIntoView({ block: row ? 'center' : 'start', behavior: smoothly() });
  el.classList.remove('qg-flash');
  void el.offsetWidth;
  el.classList.add('qg-flash');
  tile.querySelector('summary').focus({ preventScroll: true });
});
// A tile opened by tap: keep its bar in view (it may have moved down a row).
document.addEventListener('click', (e) => {
  const sum = e.target.closest('.pr-tile > summary');
  if (!sum) return;
  const d = sum.parentElement;
  setTimeout(() => {
    if (!d.open) return;
    const r = d.getBoundingClientRect();
    if (r.top < 60 || r.top > innerHeight - 160)
      d.scrollIntoView({ block: 'start', behavior: smoothly() });
  }, 30);
});
