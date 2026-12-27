// A trip decided a few days before it starts, and the evening you fly out.
//
// Most advice counts from months ahead: save a little a week, book by April, hold the mail a week
// before. Two days before, that only says "you are late". So the rows that help ask here:
//   - lmLeft(): days to go. Inside two weeks the booking rows say what comes first, not by when.
//   - lmLate(): the dates themselves were picked in the last days. Then nothing is "Already done?":
//     flights, a bed and tickets lead Ready to go, and what can wait or be skipped says so.
//   - lmNight(): a night flight lands the day after. Asked once the dates are picked, or the first
//     day is planned for a city you are not in yet.
//   - lmFly(): the flight out, when it leaves the evening before the trip's first day. The trip
//     has not begun, but that is the evening with a time to keep (Next up, home, the calendar).
//
// When the dates were picked is kept on this phone only, by first day: { "2027-04-16": "2027-04-14" }.
const LM_KEY = 'tr-dated',
  LM_CLOSE = 14, // days: too near for "book by" dates
  LM_LATE = 7, // days before the first day that a late trip's list is short
  LM_PICKED = 10; // picked this close to the first day, the trip is a late one

const lmLeft = () => (S.startDate ? tpDays(tlToday(), S.startDate) : null);
const lmClose = () => lmLeft() !== null && lmLeft() >= 0 && lmLeft() <= LM_CLOSE;

function lmDates() {
  try {
    const all = JSON.parse(lvGet(LM_KEY) || '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}
// Called by persist(), with the first day as it was saved before. A date from before this was kept
// has no known day, and a first day moved a little is still the same trip.
function lmDated(was) {
  const at = S.startDate;
  if (!at || at === was) return;
  const all = lmDates();
  if (Object.hasOwn(all, at)) return;
  const same = was && Math.abs(tpDays(was, at)) <= 3;
  all[at] = same ? all[was] || '' : tlToday();
  lvSet(LM_KEY, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-8))));
}
function lmLate() {
  const left = lmLeft(),
    on = lmDates()[S.startDate];
  return (
    left !== null &&
    left >= 0 &&
    left <= LM_LATE &&
    Boolean(on) &&
    tpDays(on, S.startDate) <= LM_PICKED
  );
}
// What a late trip can leave for later, for the airport, or out. The last day brings back what
// takes a minute at home: the tickets together, and the copy for no signal.
const LM_WAIT = new Set('away tickets offline cash plug data ride'.split(' '));
const lmWaits = (r) =>
  lmLate() && LM_WAIT.has(r.id) && !(lmLeft() < 2 && /^(tickets|offline)$/.test(r.id));

// What the Book step says beside each row, when "By 26 Apr" has long gone (src/planstart.js).
const LM_BOOK = {
  'rd-flights': 'Book these first',
  'rd-stays': 'Then a bed, before the sights',
  'rd-book': 'See which times are left',
  'pl-trains': 'See which seats are left',
};
const lmBook = (id) =>
  lmClose() && !(id === 'rd-flights' && gwLand() !== null) ? LM_BOOK[id] || '' : '';

// ---------------------------------------------------------------- the night flight
// From Montréal to Lisbon a night flight lands the next morning, a day flight the same evening.
// The day it lands, or '' where it makes no difference, or the flight is already known.
const LM_LAND = 'tr-landday'; // the first day, once "I land then" was tapped
function lmNight() {
  const c = C[S.trip[0]],
    o = budgetOrigin();
  if (!c || !o?.zone || !S.startDate || lmLeft() < 0 || gwLand() !== null) return '';
  if (lvGet(LM_LAND) === S.startDate || feFlyDay() || tkFlights() || jlLand()) return '';
  if ((S.days[c.id] || c.days) < 2 || lmLater()) return '';
  const night = feLandsAt(c, o, S.startDate, '21:00'),
    day = feLandsAt(c, o, S.startDate, '09:00');
  return night >= 28 && night < 40 && day >= 17 && day < 26 ? tpShift(S.startDate, 1) : '';
}
function lmNightHtml() {
  const day = lmNight();
  return day
    ? `<p class="lm-night">${icon('moon')}<span><b>Night flight?</b> You land ${esc(psDay(day))}</span>${geTrip() ? feMoveHtml('') : '<button type="button" class="btn light small" data-action="fe-move">Start then</button>'}</p>`
    : '';
}

// ---------------------------------------------------------------- the evening you fly out
// Your own first day: on a trip with friends some come later, or a day early (src/comego.js).
const lmFirst = (dates) => cgMine()?.from || dates.first;
const lmLater = () => (cgMine()?.from || '') > S.startDate;
// Where you land then.
function lmTo(dates) {
  const d = rdDayList()[tpDays(dates.first, lmFirst(dates))];
  return d ? d.to || d.city : C[S.trip[0]];
}
// Flights kept here for the evening before the first day, first to last.
const lmOut = (dates = rdDates()) =>
  dates && gwLand() === null
    ? tkList().filter((t) => t.kind === 'flight' && t.at && t.day === tpShift(lmFirst(dates), -1))
    : [];
// When to be at the airport for a flight from home. Which door you leave from, nobody told us.
const lmGate = (at, dates = rdDates()) => at - (lvAbroad(lmTo(dates)) ? 180 : 120);
// Next up on that day, in the shape src/nextup.js draws; null on any other.
function lmFly(dates = rdDates(), now = new Date()) {
  const list = dates && dates.today === tpShift(lmFirst(dates), -1) ? lmOut(dates) : [];
  if (!list.length) return null;
  const mins = now.getHours() * 60 + now.getMinutes(),
    done = nuDone(dates.today),
    t = list.find((x) => nuMins(x.at) + NU_GRACE > mins && !done.includes(x.id));
  if (t)
    return {
      at: nuMins(t.at),
      title: t.title,
      ico: 'plane',
      ticket: t,
      ...(t === list[0] ? { gate: lmGate(nuMins(t.at)) } : { way: 'change planes' }),
    };
  const joins = lmFirst(dates) !== dates.first,
    at = joins && cgMine().fromAt,
    land = !joins && feLanding();
  return {
    id: `out-${dates.today}`,
    title: `On the way to ${shortName(lmTo(dates))}`,
    ico: 'plane',
    way: land
      ? `${feLandWords(land)}, tomorrow`
      : at
        ? `You get there ${geClock(at)}, tomorrow`
        : 'Sleep if you can',
    quiet: true,
    end: true,
  };
}
function lmFlyHtml(dates) {
  const e = lmFly(dates);
  if (!e) return '';
  const c = lmTo(dates);
  return `<section class="rd-card rd-today lm-fly" aria-label="Today"><div class="rd-head"><span class="rd-ring rd-idle" aria-hidden="true">${icon('plane')}</span><span class="rd-title"><span class="eyebrow">Today</span><h2>Fly to ${esc(shortName(c))}</h2></span>${offSlot()}</div>${nuHtml()}<div class="rd-tools">${flOutButton(c)}</div></section>`;
}
const flOutButton = (c) =>
  `<button type="button" class="btn light small rd-staybtn" data-action="fl-open" data-side="out" data-id="${c.id}">${icon('plane')} Airport steps</button>`;

// ---------------------------------------------------------------- still at home on day 1
// The phone's clock is still home's, and that is not the clock of the first city.
function lmAtHome(c) {
  const o = budgetOrigin(),
    now = Date.now(),
    here = -new Date().getTimezoneOffset();
  return Boolean(
    o?.zone &&
      c?.tz &&
      gwLand() === null &&
      jlOffset(o.zone, now) === here &&
      jlOffset(c.tz, now) !== here,
  );
}

// ---------------------------------------------------------------- asking for it
// "lisbon friday 5 days", "5 days in lisbon", "montreal to lisbon tomorrow for two": one city, with
// a day or a length or both, is a plan ready to open. Anything left over and it is not this.
const LM_WEEK = 'sunday monday tuesday wednesday thursday friday saturday'.split(' ');
const LM_FILL =
  / (?:a|an|the|to|in|on|for|of|from|and|with|at|me|my|us|we|i|go|going|fly|flying|flights?|leave|leaving|trips?|visit|visiting|travel|plan|holiday|vacation|last minute|this|starting) /;
// "singapore for work", "business trip to london", "conference in berlin 3 days" (src/busy.js).
const LM_WORK =
  / (?:(?:for|on|a|an|my) )*(?:(?:work|business)(?: (?:trip|travel|meetings?|conference))?|conference|meetings)(?= )/;
// "Whistler ski feb 6 7 days, 2 beginners and one who doesn't ski" (src/ski.js).
const LM_FIRST = new RegExp(
    ` (?:(?:with|and) )?(\\d|${ASK_NUM.join('|')}|an?)(?: of us)?(?: are)? (?:beginners?|first timers?|(?:is )?learning(?: to ski)?)(?= )`,
  ),
  LM_NONE = new RegExp(
    ` (?:(?:with|and) )?(\\d|${ASK_NUM.join('|')}|an?)?(?: of us)? ?(?:non skiers?|(?:who )?(?:do(?:es)?n t|do(?:es)? not|not) ski(?:ing)?)(?= )`,
  ),
  LM_SKI =
    / (?:(?:for|on|a|an|to) )*(?:learn(?:ing)? to )?(?:ski(?:ing)?|snowboard(?:ing)?)(?: (week|trip|holiday|vacation|days))?(?= )/;
// "Siena wedding june 19", "my friend's wedding in tuscany" (src/bigday.js).
const LM_WED =
  / (?:(?:for|to|at|in|on|a|an|the|my|our|of|friends?|best|s|cousins?|brothers?|sisters?|sons?|daughters?|family|destination|go|going|attend|attending) )*weddings?(?: (?:trip|guests?|abroad))?(?= )/;
// Where weddings are held, by the city here you would sleep in.
const LM_WED_NEAR = {
  amalfi: 'ravello|positano',
  siena: 'chianti|montalcino|montepulciano|val d orcia|san gimignano',
  'lake-como': 'bellagio|varenna|como',
  santorini: 'oia|imerovigli',
};
// "With a baby", "with our 10 month old", "with two kids": who is along, for the plan's pace
// (S.kids), how many, and the words without it. No age given is planned for the youngest who can walk.
const LM_KIDS = new RegExp(
  ` (?:(?:with|and|plus|my|our|the|a|an) )*(?:(\\d{1,2}|${ASK_NUM.join('|')}) (month|mo|week|year|yr)s? olds?(?: baby| infant| toddler| child| kid| son| daughter| girl| boy)?|(baby|babies|infants?|newborn)|(?:(?:one|two|three|small|young|little|[123]) )*(toddlers?|kids?|child|children))(?= )`,
);
// "With teenagers", "two teens"; and more than one age: "a 13 and a 16 year old", "kids 8 and 11".
const LM_TEENS = new RegExp(
    ` (?:(?:with|and|plus|my|our|the|a|an) )*(?:(\\d|${ASK_NUM.join('|')}) )?(?:teens?|teenagers?|teenaged? (?:kids?|children|sons?|daughters?|boys?|girls?))(?: (?:aged? )?(\\d{1,2})(?: and (\\d{1,2}))?(?= (?!days?|nights?|weeks?)))?(?= )`,
  ),
  LM_KIN = '(?:kids?|child|children|sons?|daughters?|boys?|girls?)',
  LM_AGES = new RegExp(
    ` (?:(?:with|plus|my|our|the|a|an|two|2|aged?|ages|${LM_KIN}) )*(\\d{1,2})(?: (?:year|yr)s? olds?)?(?: ${LM_KIN})?(?: and)?(?: (?:a|an|my|our))? (\\d{1,2})(?: (?:year|yr)s? olds?)?(?: ${LM_KIN})?(?= )`,
  );
const lmBand = (age) =>
  age < 2 ? 'baby' : age < 6 ? 'small' : age < 13 ? 'big' : age < 18 ? 'teen' : '';
// `n`: how many of them, for the party; two for "kids". A baby takes no seat, so it is not counted.
function lmKids(t) {
  const two = t.match(LM_AGES);
  if (two && /old|age|kid|child|son|daughter|boy|girl/.test(two[0]) && two[1] < 18 && two[2] < 18)
    // The days suit the youngest.
    return {
      kids: lmBand(Math.min(two[1], two[2])),
      n: [two[1], two[2]].filter((x) => x > 1).length,
      rest: t.replace(LM_AGES, ' '),
      said: true,
    };
  const teen = t.match(LM_TEENS);
  if (teen)
    return {
      kids: 'teen',
      n:
        Number(teen[1]) ||
        ASK_NUM.indexOf(teen[1]) + 1 ||
        (/ (?:teen|teenager|teenaged? (?:kid|son|daughter|boy|girl))(?: |$)/.test(teen[0]) ? 1 : 2),
      rest: t.replace(LM_TEENS, ' '),
      said: true,
    };
  const m = t.match(LM_KIDS);
  if (!m) return { kids: '', n: 0, rest: t, said: false };
  const n = Number(m[1]) || ASK_NUM.indexOf(m[1]) + 1,
    years = m[2] ? (/^y/.test(m[2]) ? n : 0) : m[3] ? 0 : 3,
    // "18 month old" is a baby, "30 month old" is not.
    age = m[2]?.startsWith('mo') ? Math.floor(n / 12) : years,
    many = m[0].match(/ (one|two|three|[123]) /)?.[1],
    one = / (?:kid|child|toddler)$/.test(m[0]);
  return {
    kids: lmBand(age),
    n: age < 2 ? 0 : m[2] ? 1 : Number(many) || ASK_NUM.indexOf(many) + 1 || (one ? 1 : 2),
    rest: t.replace(LM_KIDS, ' '),
    // An age or a baby was said, not only "kids".
    said: !/^(kids?|child|children)$/.test(m[4] || ''),
  };
}
// "Vienna with my parents", "lisbon 5 days with older parents": gentle days (src/gentle.js).
const LM_SLOW =
  / with (?:(?:my|our|the|two|both|older|elderly|aging|ageing) )*(?:parents|grandparents|mom|mum|dad|mother|father|grandma|grandpa|seniors)(?: and (?:mom|mum|dad))?(?= )/;
let lmNames = null;
function lmAsk(q) {
  if (
    !/\d|day|week|night|tomorrow|today|tonight/.test(q) &&
    !LM_WORK.test(` ${q} `) &&
    !LM_SKI.test(` ${q} `) &&
    lmKids(` ${q} `).rest === ` ${q} ` &&
    !LM_WED.test(` ${q} `) &&
    !LM_SLOW.test(` ${q} `)
  )
    return null;
  lmNames ??= CITIES.flatMap((c) =>
    [...new Set([plain(c.name), plain(shortName(c)), plain(c.id)])].map((n) => [n, c]),
  ).sort((a, b) => b[0].length - a[0].length);
  let t = ` ${q} `,
    on = '',
    days = 0,
    people = 0,
    ski = null,
    wed = LM_WED.test(t),
    work = false,
    slow = false;
  const take = (re, f) => {
      const was = t;
      t = t.replace(re, (...m) => (f(...m), ' '));
      return t !== was;
    },
    num = (w) => Number(w) || ASK_NUM.indexOf(w) + 1,
    today = tlToday(),
    dow = new Date(today + 'T12:00:00Z').getUTCDay(),
    N = `(\\d{1,2}|${ASK_NUM.join('|')}|an?)`,
    M = MONTHS_LONG.map((m) => m.toLowerCase());
  if (wed) {
    t = t.replace(LM_WED, ' ');
    for (const [id, near] of Object.entries(LM_WED_NEAR))
      if (C[id]) t = t.replace(new RegExp(` (?:${near}) `), ` ${plain(C[id].name)} `);
  }
  // Home may be named too: "montreal to lisbon". What is left is where to.
  const found = [];
  for (const [n, c] of lmNames)
    if (t.includes(` ${n} `)) {
      t = t.replace(` ${n} `, '  ');
      found.push(c);
    }
  const home = plain(budgetOrigin()?.name || ''),
    to = found.length > 1 ? found.filter((c) => plain(c.name) !== home) : found;
  // Beginners and non skiers are said of a ski trip, whether or not the word is.
  const skis = [LM_SKI, LM_NONE, LM_FIRST].some((re) => re.test(t));
  // "Tokyo and Hakuba, ten days, two beginners": a few days in the city, the rest on the mountain.
  const both = to.length === 2 && to.filter(swOf).length === 1 && skis,
    c = both ? to.find(swOf) : to[0],
    plus = both ? to.find((x) => x !== c) : null;
  if (to.length !== 1 && !both) return null;
  t = t.replace(/ +/g, ' ');
  take(LM_WORK, () => (work = true));
  take(LM_SLOW, () => (slow = true));
  // Before the length: "a 10 month old" is not ten months away.
  const { kids, n: young, rest } = lmKids(t);
  t = rest;
  if (skis) {
    if (!swOf(c)) return null;
    ski = { f: 0, x: 0 };
    take(LM_NONE, (_, n) => (ski.x = num(n || 'a') || 1));
    take(LM_FIRST, (_, n) => (ski.f = num(n) || 1));
    take(LM_SKI, () => {});
    take(/ week (?!\d)/, () => (days = 7));
  }
  const date = (d, m) => {
    const i = M.findIndex((x) => x.startsWith(m)),
      y = Number(today.slice(0, 4)),
      at = (yy) => new Date(Date.UTC(yy, i, Number(d), 12)).toISOString().slice(0, 10);
    if (Number(d) > 0 && Number(d) < 32) on = at(y) < today ? at(y + 1) : at(y);
  };
  const mon = `(${M.map((m) => `${m}|${m.slice(0, 3)}`).join('|')})`;
  take(new RegExp(` (\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${mon}(?= )`), (_, d, m) => date(d, m));
  take(
    new RegExp(` ${mon} (\\d{1,2})(?:st|nd|rd|th)?(?= (?!days? |nights? |weeks? ))`),
    (_, m, d) => date(d, m),
  );
  take(/ (?:today|tonight)(?= )/, () => (on = today));
  take(/ tomorrow(?: night)?(?= )/, () => (on = tpShift(today, 1)));
  take(/ this weekend(?= )/, () => {
    // From Friday; on a Saturday or a Sunday, the one after.
    on = tpShift(today, (5 - dow + 7) % 7);
    days = 3;
  });
  take(new RegExp(` (next |this )?(${LM_WEEK.join('|')})(?: night)?(?= )`), (_, next, w) => {
    const n = (LM_WEEK.indexOf(w) - dow + 7) % 7;
    on = tpShift(today, next === 'next ' && n < 5 ? n + 7 : n);
  });
  // "in two days" is when; "two days in Lisbon" is how long.
  // As it was typed: "in Berlin 3 days" is how long too.
  const when = new RegExp(` in ${N} days?(?= )`);
  if (!on && when.test(` ${q} `)) take(when, (_, n) => (on = tpShift(today, num(n) || 1)));
  take(new RegExp(` ${N} (day|night|week)s?(?= )`), (_, n, w) => {
    const k = num(n) || 1;
    days = w === 'week' ? k * 7 : w === 'night' ? k + 1 : k;
  });
  // "february 7 days": its first Saturday, said on the row and easy to change.
  if (!on && (days || ski))
    take(new RegExp(` ${mon}(?= )`), (_, m) => {
      date(1, m);
      on = tpShift(on, (6 - new Date(on + 'T12:00:00Z').getUTCDay() + 7) % 7);
    });
  take(ASK_PEOPLE, (_, a, b) => (people = num(a || b)));
  // "Family of four" counts everyone; "two adults" does not count the children.
  const all = people;
  take(new RegExp(` ${N} (?:adults?|parents|grown ups?)(?= )`), (_, n) => (people = num(n) || 1));
  if (young && !people && / (?:me|i) and /.test(` ${q} `)) people = 1;
  take(
    / with (?:a|my) (?:friend|partner|husband|wife|girlfriend|boyfriend)(?= )/,
    () => (people = 2),
  );
  if (young && !all) people = (people || 2) + young;
  if (young) take(/ things to do(?= )/, () => {});
  while (LM_FILL.test(t)) t = t.replace(LM_FILL, ' ');
  if (t.trim() || !(on || days || work || kids || ski || wed || slow) || days > 30 || people > 12)
    return null;
  // A length alone, for a city that is a country too, stays the country's own plan.
  if (!on && !work && !slow && countryNames().has(plain(c.name))) return null;
  // Out of season it is a summer in the mountains.
  if (ski && on && !swOf(c).m.includes(Number(on.slice(5, 7)))) ski = null;
  if (ski) people = Math.max(people, ski.f + ski.x);
  // In a city and on a mountain: about a third of the days in the city, four at most, and one between.
  const n = days || (both ? 10 : ski ? 7 : work || wed ? 5 : c.days),
    town = plus && ski && n > 4 ? Math.min(4, Math.max(2, Math.round(n / 3))) : 0,
    first = plus && q.indexOf(plain(shortName(plus))) < q.indexOf(plain(shortName(c)));
  if (both && !town) return null;
  const id = new URLSearchParams({
    c: c.id,
    d: town ? n - town - 1 : n,
    ...(town && { t: plus.id, td: town, ...(first && { tf: 1 }) }),
    ...(on && { on }),
    ...(people && { p: people }),
    ...(work && { w: 1 }),
    ...(wed && { g: 1 }),
    ...(ski && { s: 1, ...(ski.f && { f: ski.f }), ...(ski.x && { x: ski.x }) }),
    ...(kids && { k: kids }),
    ...(slow && { n: 1 }),
  });
  return {
    kind: 'soon',
    id: String(id),
    pic: c.id,
    label: `${wed ? 'A wedding near' : 'Plan'} ${town ? rdListWords((first ? [plus, c] : [c, plus]).map(shortName)) : shortName(c)}: ${on ? `${psDay(on)}, ` : ''}${n} day${n > 1 ? 's' : ''}`,
    sub: ski
      ? 'Ski days, lessons and an easy day, easy to change'
      : wed
        ? 'The days planned around it, easy to change'
        : work
          ? 'Evenings and free days planned around work'
          : kids === 'baby'
            ? 'Slow days with a baby, easy to change'
            : kids === 'teen'
              ? `Later starts${people ? `, for ${people} of you` : ''}, easy to change`
              : kids
                ? `Lighter days with kids${people ? `, for ${people} of you` : ''}, easy to change`
                : slow
                  ? 'Gentle days with a rest after lunch, easy to change'
                  : `A day by day plan${people > 1 ? ` for ${people}` : ''}, easy to change`,
  };
}
function lmGo(id) {
  const x = new URLSearchParams(id);
  if (x.get('v')) return vnGo(x);
  const c = C[x.get('c')],
    day = x.get('on') || '',
    wed = x.get('g') === '1',
    sail = x.get('z'),
    // Two nights there before a wedding: a late flight or bag is not the end of it.
    early =
      day && (wed ? tpShift(day, -Math.min(2, Number(x.get('d')) - 1)) : sail && tpShift(day, -1)),
    on = early ? (early < tlToday() ? tlToday() : early) : day;
  if (!c) return;
  const plus = C[x.get('t')];
  if (x.get('n')) ezSetEasy(true);
  asStart(
    {
      trip: !plus ? [c.id] : x.get('tf') ? [plus.id, c.id] : [c.id, plus.id],
      days: {
        [c.id]: Number(x.get('d')) + (sail && !x.get('e') ? 1 : 0),
        ...(plus && { [plus.id]: Number(x.get('td')) }),
      },
      startDate: on,
      checklist: ['pl-days'],
      ...(x.get('p') && { people: Number(x.get('p')) }),
      // Someone holds the baby, most often two of you; a baby is not counted.
      ...(x.get('k') && { kids: x.get('k'), people: Number(x.get('p')) || 2 }),
      ...(x.get('s') && {
        ski: { on: true, first: Number(x.get('f')) || 0, none: Number(x.get('x')) || 0, days: {} },
      }),
      ...(wed && { wed: cleanWed({ on: true, day }) }),
      // Its ports come from the booking (src/cruisesheet.js).
      ...(sail && {
        cruise: cleanCruise({
          on: true,
          city: c.id,
          p: czPort(sail) ? sail : czPortOf(c.id),
          end: x.get('e'),
          day,
        }),
      }),
      // Older or slower walkers, and a wheelchair; a night train between the two cities.
      ...(x.get('n') && { gentle: true }),
      ...(x.get('h') && { chair: true }),
      ...(plus && x.get('y') && { nights: [x.get('tf') ? nightKey(plus, c) : nightKey(c, plus)] }),
      ...(x.get('w') && { work: { on: true, days: {}, pays: ['travel', 'stay'] } }),
    },
    `${shortName(c)}${on ? `, from ${psDay(on)}` : ''}.`,
  );
}
