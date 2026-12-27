// Crowds and queues at busy sights (data/crowd.json, attached by build.mjs as p.crowd): how packed
// a place gets, its calmest time, the weekdays it is usually shut, and a calmer place nearby.
// Shown as two tiles and one "Calmer nearby" button on the place sheet, a "Shut" pill in the day
// plan, and in Today: shut stops go last and the busiest early stop goes first.
const CR_CALM = {
  early: 'Before 8 am',
  open: 'At opening',
  mid: 'Around midday',
  pm: 'Afternoon',
  late: 'Last hours',
  eve: 'Evening',
};
const CR_BUSY = ['', 'Some crowds', 'Busy', 'Very busy'];
const CR_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CR_DAYS = [
  'Sundays',
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
];
// Weekday (0 Sunday) of a YYYY-MM-DD date.
const crWeekday = (date) => new Date(date + 'T12:00:00Z').getUTCDay();
function crShutOn(p, date) {
  return !!(date && (p?.crowd?.shut?.includes(crWeekday(date)) || wkShutOn(p, date)));
}
// A day the app filled by itself moves off the weekday its places are shut (the Vatican Museums on a
// Sunday): it swaps with the nearest other day where fewer doors are closed. Days set by hand, days
// that run on from the one before, and the gentle first day after a long flight stay put.
function crOpenDays(c, sch) {
  const from = S.startDate && tkFirstDay(c.id);
  if (!from) return sch;
  const bins = [...sch.bins],
    open = (b) => b.items.length && !b.agreed && !b.blockDays && !b.easy && !b.ski,
    shut = (b, i) => b.items.filter((p) => crShutOn(p, tpShift(from, i))).length;
  bins.forEach((_, i) => {
    if (!open(bins[i]) || !shut(bins[i], i)) return;
    let best = null;
    bins.forEach((b, j) => {
      if (j === i || !open(b)) return;
      const less = shut(bins[i], i) + shut(b, j) - shut(bins[i], j) - shut(b, i),
        off = Math.abs(j - i);
      if (less > 0 && (!best || less > best.less || (less === best.less && off < best.off)))
        best = { j, less, off };
    });
    if (best) [bins[i], bins[best.j]] = [bins[best.j], bins[i]];
  });
  return { ...sch, bins };
}
// "Mondays", "Mon & Fri", or, when it is shut more than it is open, the open days in week order
// from Monday ("Fri–Sun" when they run together).
function crShutWords(p) {
  const s = p?.crowd?.shut || [];
  if (!s.length) return '';
  if (s.length === 1) return CR_DAYS[s[0]];
  if (s.length < 4) return listNames(s.map((d) => CR_DAY[d])).replace(/ and /g, ' & ');
  const open = [1, 2, 3, 4, 5, 6, 0].filter((d) => !s.includes(d)),
    run = open.every((d, i) => !i || d === (open[i - 1] + 1) % 7);
  return open.length > 2 && run
    ? CR_DAY[open[0]] + '–' + CR_DAY[open.at(-1)]
    : listNames(open.map((d) => CR_DAY[d])).replace(/ and /g, ' & ');
}
// Busy places worth reaching first thing.
// A place the plan saves for the evening only (Shibuya's lights, a sunset deck) keeps its evening:
// the crowd tip never pulls it to the morning. "Early morning or evening" still gets the tip.
const crLate = (p) =>
  /evening|night|sunset|dusk|after dark|dinner/i.test(p?.bestTime || '') &&
  !/morning|sunrise|opening|first|lunch|breakfast/i.test(p.bestTime);
const crEarly = (p) =>
  (p?.crowd?.busy || 0) >= 2 && ['early', 'open'].includes(p.crowd.calm) && !crLate(p);
// Order key inside a day: busy early places first, places calmest late in the day last.
function crRank(p) {
  const k = p?.crowd;
  if (!k || k.busy < 2 || (crLate(p) && ['early', 'open'].includes(k.calm))) return null;
  return { early: 0, open: 0, late: 4, eve: 5 }[k.calm] ?? null;
}

// Place sheet: Crowds (bars, word, calmest time) and Closed tiles.
function crTilesHtml(p) {
  const k = p.crowd;
  if (!k) return '';
  const shut = crShutWords(p);
  return `<div class="g-tile g-crowd"><label>${icon('friends')}Crowds</label><div class="meter cr-meter" role="img" aria-label="${CR_BUSY[k.busy]}">${[1, 2, 3].map((i) => `<i class="${i <= k.busy ? 'on' : ''}"></i>`).join('')}</div><strong>${CR_BUSY[k.busy]}</strong><small>${icon('clock')}Calmest: ${CR_CALM[k.calm].toLowerCase()}${k.wd === false ? '' : ', weekdays'}</small></div>${shut ? `<div class="g-tile g-shut"><label>${icon('calendar')}${k.shut.length < 4 ? 'Closed' : 'Open'}</label><strong>${shut}</strong><small>Holidays can move it</small></div>` : ''}`;
}
// A calmer place nearby with a similar feel, one tap away.
function crAltHtml(p) {
  const alt = P[p.crowd?.alt];
  if (!alt) return '';
  return `<button class="cr-alt" data-action="place" data-id="${alt.id}">${photoTag(alt.id)}<span><small>${icon('friends')}Calmer nearby</small><b>${esc(alt.name)}</b></span>${icon('arrow')}</button>`;
}

// Today: stops that are open come first, the busiest early one leads and the evening ones close;
// shut ones wait at the end.
function crTodayOrder(items, date) {
  const open = items.filter((p) => !crShutOn(p, date)),
    shut = items.filter((p) => crShutOn(p, date)),
    lead = open.filter(crEarly).sort((a, b) => b.crowd.busy - a.crowd.busy)[0],
    // An evening walk waits for the evening, whatever order the guide lists the day in.
    late = open.filter((p) => p !== lead && crLate(p)),
    rest = open.filter((p) => p !== lead && !late.includes(p));
  return [...(lead ? [lead] : []), ...rest, ...late, ...shut];
}
// One line each, only when it matters: a stop that is shut today, and when to beat the crowds.
// `timed` places have a time of their own, so nobody is told to come at another.
function crTodayHtml(items, date, timed = {}) {
  const shut = items.filter((p) => crShutOn(p, date)),
    // Nobody asks older parents to be out before 8 (src/gentle.js); at opening is soon enough.
    lead = items.find(
      (p) =>
        crEarly(p) &&
        !crShutOn(p, date) &&
        !timed[p.id] &&
        // Nor teenagers at opening (src/teens.js).
        S.kids !== 'teen' &&
        !(p.crowd.calm === 'early' && (S.gentle || new Date().getHours() >= 8)),
    );
  return (
    (shut.length
      ? `<p class="rd-line cr-line cr-shut">${icon('calendar')}Shut today: ${esc(listNames(shut.map((p) => p.name)))}</p>`
      : '') +
    (lead
      ? `<p class="rd-line cr-line">${icon('clock')}Beat the crowds: ${esc(lead.name)} ${CR_CALM[lead.crowd.calm].toLowerCase().replace(/ /g, '\u00a0')}</p>`
      : '')
  );
}
