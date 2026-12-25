// Saving up for the trip. "We'd love to go" stalls on one number: the whole price at once. So the
// Cost tab turns the estimate into a small amount at a time, before the trip starts:
//   - how much a week, two weeks or a month, from today to the first day; flights are paid months
//     earlier than the rest, so until they are booked the amount is what gets them paid in time
//   - what is paid when: flights, stays, trains, and the days there
//   - gentle ways to make it lighter: a cheaper month, simpler stays, a day less
//   - with no dates yet, the other way round: pick an amount that feels easy, see when you could go
//
// The city at the top comes into colour as the pot grows. Nothing counts missed weeks: when one is
// skipped, the rest is simply shared out again over the time left.
//
// Private: the pot is S.saveup, on this device only. It is never part of a shared trip or a link,
// and on a trip with friends only your own share is shown. The numbers are the same estimates as
// the receipt (tripCost in src/budget.js), not financial advice, and no bank is involved.
const SU_EVERY = {
  week: [7, 'a week', 'Week'],
  two: [14, 'every 2 weeks', '2 weeks'],
  month: [30.44, 'a month', 'Month'],
};
// Less than a month to go, "a month" is the whole price at once again, so it is counted by the week.
const suSoon = () => Boolean(S.startDate) && tpDays(tlToday(), S.startDate) < 31;
const suBy = () => (S.saveup.by === 'month' && suSoon() ? 'week' : S.saveup.by);
let suEasy = null; // the amount on the slider when there are no dates yet, in USD

const suHave = () => toUSD(S.saveup.have, S.saveup.cur || budgetCurrency());
// Everyone's money only when you chose it, and never on a trip with friends.
const suAll = () => S.people > 1 && !S.with && S.saveup.all;
// The amount as it is said, and as it is added with one tap.
const suRound = (usd) => niceRound(fromUSD(usd)) || Math.ceil(fromUSD(usd));

// The trip's cost for one person (or all), by what it is for, in USD.
function suCost() {
  const { lines, est, o } = tripCost(),
    k = suAll() ? 1 : 1 / S.people,
    part = {};
  for (const l of lines) if (l.part) part[l.part] = (part[l.part] || 0) + pick(l.r) * k;
  const own = toUSD(S.saveup.goal, S.saveup.cur || budgetCurrency());
  return { o, part, est: est * k, goal: own || est * k, own: own > 0 };
}
// Flights, or the train or drive that takes their place on a trip close to home (gwRow).
const suFlown = () => psSteps().find((s) => s.key === 'book').book[0].done;

// How much at a time for the dates in S.startDate: { now, then, until, left, ... }.
function suPlan(flown = suFlown()) {
  const cost = suCost(),
    today = tlToday(),
    [every] = SU_EVERY[suBy()],
    flights = Math.min(cost.part.travel || 0, cost.goal),
    // Booked flights are money already found, whatever the pot says.
    have = Math.max(suHave(), flown ? flights : 0),
    left = Math.max(0, cost.goal - have),
    due = S.saveup.last ? tpShift(S.saveup.last, Math.round(every)) : today,
    next = due > today ? due : today,
    // Times to put something aside from the next one up to a day.
    times = (day) => (day < next ? 0 : 1 + Math.floor(tpDays(next, day) / every)),
    all = Math.max(1, times(S.startDate)),
    by = bwBy('rd-flights'),
    first = flown ? 0 : times(by),
    soon = Math.max(0, flights - have);
  const plan = { ...cost, have, left, flown, by, now: left / all, then: 0, until: '', times: all };
  if (first && first < all && soon / first > plan.now * 1.05)
    Object.assign(plan, { now: soon / first, then: (left - soon) / (all - first), until: by });
  return plan;
}
// The plan if something about the trip were different; nothing is changed.
function suIf(change, flown) {
  const was = { startDate: S.startDate, days: S.days, budget: S.budget };
  Object.assign(S, change);
  try {
    return suPlan(flown);
  } finally {
    Object.assign(S, was);
  }
}

// ---------------------------------------------------------------- lighter
// Up to three changes, each with what it takes off. A trip with friends is everyone's, so its dates
// and days are only named there.
function suIdeas(p) {
  if (p.own || !p.left) return [];
  const out = [],
    fixed = p.flown || tkTrip().some((t) => t.day);
  const add = (x) => {
    const less = p.est - x.plan.est;
    if (less > p.est * 0.02) out.push({ ...x, less });
  };
  if (!fixed) {
    const best = psMonthList()
      .filter(({ y, m }) => {
        const w = psMonthInfo(m);
        return (
          `${y}-${String(m).padStart(2, '0')}` > S.startDate.slice(0, 7) &&
          !w.say.some((s) => /storm|very hot|freezing/.test(s))
        );
      })
      .map(({ y, m }) => {
        const day = psMonthDay(y, m);
        return { id: 'su-month', arg: day, m, y, plan: suIf({ startDate: day }, p.flown) };
      })
      .sort((a, b) => a.plan.est - b.plan.est)[0];
    if (best)
      add({ ...best, ico: 'calendar', text: `Go in ${MONTHS_LONG[best.m - 1]}`, group: true });
  }
  if (B().style === 'comfort')
    add({
      id: 'su-style',
      ico: 'moon',
      text: 'Simpler stays and meals',
      plan: suIf({ budget: { ...B(), style: 'thrifty' } }),
    });
  if (S.people === 1 && B().style === 'thrifty')
    add({
      id: 'su-bed',
      ico: 'moon',
      text: 'Hostel beds, not your own room',
      plan: suIf({ budget: { ...B(), style: 'hostel' } }),
    });
  const long = [...S.trip].sort((a, b) => tfDays(b) - tfDays(a))[0];
  if (!fixed && tfDays(long) > 2)
    add({
      id: 'su-day',
      arg: long,
      ico: 'clock',
      text: `A day less in ${shortName(C[long])}`,
      plan: suIf({ days: { ...S.days, [long]: tfDays(long) - 1 } }),
      group: true,
    });
  return out.sort((a, b) => b.less - a.less);
}
function suIdeasHtml(p) {
  const list = suIdeas(p);
  if (!list.length) return '';
  return `<details class="soft-fold su-ideas" data-keep="su-ideas"><summary>Make it lighter</summary><h3 class="su-h">Make it lighter</h3><ul>${list
    .map(
      (x) =>
        `<li>${icon(x.ico)}<span><b>${esc(x.text)}</b><small>About ${cash(x.less)} less</small></span>${
          x.group && S.with
            ? '<small class="su-ask">Ask the group</small>'
            : `<button type="button" class="btn light small" data-action="${x.id}" data-id="${esc(x.arg || '')}" aria-label="${esc(x.text)}, about ${cash(x.less)} less">Try it</button>`
        }</li>`,
    )
    .join('')}</ul></details>`;
}

// ---------------------------------------------------------------- what is paid when
function suWhenHtml(p) {
  const row = (ico, name, usd, when, done) =>
    `<li${done ? ' class="done"' : ''}>${icon(done ? 'check' : ico)}<span><b>${name}</b><small>${esc(when)}</small></span><strong>${usd ? cash(usd) : ''}</strong></li>`;
  const { part } = p,
    way = psSteps().find((s) => s.key === 'book').book[0],
    there =
      (part.daily || 0) +
      (part.ski || 0) +
      (part.safari || 0) +
      (part.car || 0) +
      (part.pass || 0) +
      (part.extra || 0);
  return `<h3 class="su-h">What is paid when</h3><ul class="su-when">${
    p.o
      ? row(
          way.ico,
          esc(way.label),
          part.travel,
          p.flown ? 'Booked' : way.kept || bwWhen('rd-flights') || way.when,
          p.flown,
        )
      : `<li>${icon('plane')}<span><b>Flights</b><small>Not in yet</small></span><button type="button" class="btn light small" data-action="bud-edit">Add your city</button></li>`
  }${row('moon', 'Stays', part.stay, 'Many let you pay when you arrive')}${
    part.hops ? row('train', 'Between cities', part.hops, 'A few weeks before') : ''
  }${part.parks ? row('ticket', 'Park tickets', part.parks, 'When they open, often two months before') : ''}${row('food', 'Your days there', there, 'As you go')}</ul>`;
}

// ---------------------------------------------------------------- the card
const suSky = (share) => {
  const c = S.trip.map((id) => C[id]).find((x) => x?.skyline);
  if (!c) return '';
  skylineLoad();
  const pct = Math.round(Math.min(1, share) * 100);
  return `<div class="su-sky" role="img" aria-label="${pct}% put aside"><div class="su-grey" aria-hidden="true">${citySkyline(c)}</div><div class="su-lit" aria-hidden="true" style="clip-path:inset(0 ${100 - pct}% 0 0)">${citySkyline(c)}</div></div>`;
};
const suEveryHtml = () =>
  `<div class="su-every" role="group" aria-label="How often">${Object.entries(SU_EVERY)
    .filter(([k]) => k !== 'month' || !suSoon())
    .map(
      ([k, [, , label]]) =>
        `<button type="button" class="chip${suBy() === k ? ' active' : ''}" data-action="su-by" data-id="${k}" aria-pressed="${suBy() === k}">${label}</button>`,
    )
    .join('')}</div>`;

function suCardHtml() {
  if (!S.trip.length) return '';
  const dates = rdDates();
  if ((dates && dates.today >= dates.first) || suPast()) return '';
  const pot = S.saveup,
    old = pot.have > 0 && pot.end && pot.end < tlToday(),
    p = dates ? suPlan() : { ...suCost(), have: suHave() },
    left = Math.max(0, p.goal - p.have),
    amount = dates ? suRound(p.now) : 0,
    word = SU_EVERY[suBy()][1];
  let body;
  if (old)
    body = `<div class="su-old"><p><b>${cash(suHave())}</b> is here from your last trip.</p><button type="button" class="btn small" data-action="su-keep">Use it for this one</button><button type="button" class="btn light small" data-action="su-zero">Start again</button></div>`;
  else if (left < 1)
    body = `<p class="su-big"><b>You have enough</b><small>Enjoy the looking forward.</small></p><div class="su-acts"><button type="button" class="btn light small" data-action="su-edit">${icon('pencil')} Change</button></div>${dates ? suWhenHtml(p) : ''}`;
  else if (!dates) body = suEasyHtml();
  else
    body = `<p class="su-big"><b>${cash(p.now)} ${word}</b><small>${
      p.until
        ? `until ${esc(bwFmt(p.until))} for ${gwLand() === null ? 'flights' : 'getting there'}, then ${cash(p.then)}`
        : `until you go, ${esc(bwFmt(S.startDate))}`
    }</small></p>${suEveryHtml()}<div class="su-acts"><button type="button" class="btn small" data-action="su-add" data-id="${Math.min(amount, Math.ceil(fromUSD(left)))}">${icon('plus')} I put ${cash(Math.min(p.now, left))} aside</button><button type="button" class="btn light small" data-action="su-edit">${icon('pencil')} Change</button></div>${suWhenHtml(p)}${suIdeasHtml(p)}`;
  return `<section class="su-card" id="saveup" aria-labelledby="su-h"><header><h2 id="su-h">Save up for it</h2><span class="su-own">${icon('eyeoff')}Only you see this</span></header>${old ? '' : `${suSky(p.goal ? p.have / p.goal : 0)}<p class="su-of"><b>${cash(p.have)}</b> of about ${cash(p.goal)}${S.people > 1 ? (suAll() ? ` for all ${S.people}` : ', your share') : ''}</p>`}${body}<p class="su-fine">${p.own ? 'From your own total.' : 'A rough estimate, from the trip cost below. Shopping and insurance are extra.'}</p></section>`;
}

// ---------------------------------------------------------------- no dates yet
// The first month, in the next three years, whose own estimate this amount covers in time.
function suWhenAble(usd) {
  const now = tlToday(),
    flown = suFlown();
  let y = +now.slice(0, 4),
    m = +now.slice(5, 7);
  for (let i = 0; i < 36; i++) {
    if (++m > 12) ((m = 1), y++);
    const day = psMonthDay(y, m);
    if (suIf({ startDate: day }, flown).now <= usd * 1.001) return { y, m, day };
  }
  return null;
}
function suSaysHtml(usd) {
  const at = suWhenAble(usd);
  return `<p class="su-big"><b>${cash(usd)} ${SU_EVERY[S.saveup.by][1]}</b><small>${at ? `You could go in ${MONTHS_LONG[at.m - 1]} ${at.y}` : 'A little over three years'}</small></p>${at ? `<button type="button" class="btn small" data-action="su-month" data-id="${at.day}">${icon('calendar')} Plan for ${MONTHS_LONG[at.m - 1]}</button>` : ''}`;
}
function suEasyHtml() {
  const left = Math.max(1, suCost().goal - suHave()),
    year = (left * SU_EVERY[S.saveup.by][0]) / 365,
    lo = suRound(year / 2) || 1,
    hi = Math.max(lo + 1, suRound(year * 3)),
    step = Math.max(1, niceRound((hi - lo) / 40) || 1),
    at = Math.min(hi, Math.max(lo, suRound(suEasy ?? year)));
  return `<label class="su-ask-l" for="su-range">What feels easy to put aside?</label><input type="range" id="su-range" min="${lo}" max="${hi}" step="${step}" value="${at}" aria-valuetext="${esc(cash(toUSD(at, budgetCurrency())))}">${suEveryHtml()}<div class="su-says" aria-live="polite">${suSaysHtml(toUSD(at, budgetCurrency()))}</div><div class="su-acts"><button type="button" class="btn light small" data-action="su-edit">${icon('wallet')} I have some already</button></div>`;
}

// ---------------------------------------------------------------- elsewhere
// In the Book step of the plan: a way to the card.
// Close to the day there is nothing left to spread out: only a pot already begun still shows.
const suPast = () => lmClose() && !(suHave() > 0);
function suLinkHtml() {
  if (suPast()) return '';
  return `<button type="button" class="inline-link su-link" data-action="su-open">${icon('wallet')} Save up for it, a little at a time</button>`;
}
// On a city page, under the estimate for one person.
function suCityHtml(usd) {
  // Not while you are away: the trip is paid for, and nobody saves up from the piazza.
  return usd / 12 < 20 || lmClose() || tpOfPlan()?.now === 'log'
    ? ''
    : `<p class="su-city">${icon('wallet')}<span>About <b>${cash(usd / 12)} a month</b> for a year${S.people > 1 ? ', each' : ''}</span></p>`;
}

// ---------------------------------------------------------------- changing it
function suEdit() {
  const pot = S.saveup,
    cur = budgetCurrency(),
    show = (n) => (n ? Math.round(fromUSD(toUSD(n, pot.cur || cur))) : ''),
    box = (id, name, label, value, hint) =>
      `<div class="field"><label for="${id}">${label} <small>${esc(cur)}</small></label><input id="${id}" name="${name}" type="number" inputmode="decimal" min="0" step="any" value="${value}" placeholder="${esc(hint)}"></div>`;
  showModal(
    `<form class="modalcontent su-form" novalidate><h2>Your savings</h2>${box('su-have', 'have', 'Put aside or paid so far', show(pot.have), '0')}${box('su-goal', 'goal', 'Your own total, if you have one', show(pot.goal), String(Math.round(suRound(suCost().est))))}${
      S.people > 1 && !S.with
        ? `<div class="su-who" role="radiogroup" aria-label="Who it is for"><label class="chip-radio"><input type="radio" name="all" value="" ${pot.all ? '' : 'checked'}><span>${icon('solo')}My share</span></label><label class="chip-radio"><input type="radio" name="all" value="1" ${pot.all ? 'checked' : ''}><span>${icon('friends')}All ${S.people} of us</span></label></div>`
        : ''
    }<button class="btn" type="submit">${icon('check')} Save</button><p class="su-fine">${icon('eyeoff')} Kept on this device. Friends on the trip never see it.</p></form>`,
    'Your savings',
  );
}
// Writes the pot in today's home currency, for the trip as it is now.
function suSet(change) {
  const cur = budgetCurrency(),
    pot = S.saveup,
    from = pot.cur || cur,
    now = (n) => (from === cur ? n : Math.round(fromUSD(toUSD(n, from))));
  S.saveup = cleanSaveup({
    ...pot,
    have: now(pot.have),
    goal: now(pot.goal),
    cur,
    end: rdDates()?.last || '',
    ...change,
  });
  persist();
}
function suRedraw(focus) {
  if (!location.hash.startsWith('#/trip')) return;
  rerenderTrip();
  if (focus) $(focus)?.focus({ preventScroll: true });
}
// A change with a way back.
function suChange(said, run, focus) {
  const was = { startDate: S.startDate, days: { ...S.days }, budget: { ...B() }, saveup: S.saveup };
  run();
  persist();
  suRedraw(focus);
  toast(said, {
    label: 'Undo',
    run: () => {
      Object.assign(S, was);
      persist();
      suRedraw(focus);
    },
  });
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="su-"]');
  if (!b) return;
  const { action: a, id } = b.dataset;
  if (a === 'su-by') {
    suSet({ by: id });
    suEasy = null;
    suRedraw(`[data-action="su-by"][data-id="${id}"]`);
  } else if (a === 'su-add') {
    const n = Number(id);
    suChange(
      `${cash(toUSD(n, budgetCurrency()))} closer.`,
      () => {
        suSet({});
        suSet({ have: S.saveup.have + n, last: tlToday() });
      },
      '[data-action="su-add"], [data-action="su-edit"]',
    );
  } else if (a === 'su-edit') suEdit();
  else if (a === 'su-keep') {
    suSet({ last: '' });
    suRedraw('[data-action="su-edit"]');
  } else if (a === 'su-zero')
    suChange('Starting again.', () => suSet({ have: 0, goal: 0, last: '' }));
  else if (a === 'su-month')
    suChange(`Your trip starts ${psDay(id)}.`, () => {
      S.startDate = id;
    });
  else if (a === 'su-style')
    suChange('Priced with simpler stays.', () => {
      B().style = 'thrifty';
    });
  else if (a === 'su-bed')
    suChange('Priced with hostel beds.', () => {
      B().style = 'hostel';
    });
  else if (a === 'su-day')
    suChange(`A day less in ${shortName(C[id])}.`, () => {
      S.days[id] = Math.max(1, tfDays(id) - 1);
    });
  else if (a === 'su-open') {
    tripTab = 'cost';
    renderTrip();
    $('#saveup')?.scrollIntoView({ block: 'start' });
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id !== 'su-range') return;
  suEasy = toUSD(Number(e.target.value), budgetCurrency());
  e.target.setAttribute('aria-valuetext', cash(suEasy));
  $('.su-says').innerHTML = suSaysHtml(suEasy);
});
document.addEventListener('submit', (e) => {
  if (!e.target.matches?.('.su-form')) return;
  e.preventDefault();
  const f = new FormData(e.target),
    n = (k) => Number(String(f.get(k) || '').replace(',', '.')) || 0;
  suSet({
    have: n('have'),
    goal: n('goal'),
    all: f.has('all') ? f.get('all') === '1' : S.saveup.all,
  });
  suEasy = null;
  closeModal();
  suRedraw('[data-action="su-edit"]');
});
