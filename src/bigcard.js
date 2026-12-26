// A wedding on the trip, as it shows: the line over the days, the day's own card, Today, Ready to go
// and the suitcase. What it does to the days and to Next up is in src/bigday.js.

const wgTime = (m) => lvClock(m).replace(' ', '\u00a0');
// The day as a road of milestones: [[minutes, icon, words, id]].
function wgSteps() {
  const by = wgBy(),
    end = wgEnd(),
    back = WG_BACK[S.wed.ride];
  return [
    [nuFive(wgDress()), 'shirt', 'Get ready'],
    by != null && S.wed.ride !== 'sleep' && [by, 'route', 'Leave'],
    [wgAt(), 'rings', S.wed.at ? 'It starts' : 'It starts, we think'],
    [end ?? 1440, 'moon', back ? back[1] : 'No way back yet', !back],
  ].filter(Boolean);
}
const wgRoad = (now = -1) =>
  `<ol class="wg-road">${wgSteps()
    .map(
      ([m, ico, t, open]) =>
        `<li class="${m <= now ? 'past' : ''}${open ? ' open' : ''}"><i>${icon(ico)}</i><time>${m === 1440 && !S.wed.to ? 'Late' : esc(wgTime(m))}</time><span>${esc(t)}</span></li>`,
    )
    .join('')}</ol>`;
const wgSort = () =>
  S.wed.ride
    ? ''
    : `<button type="button" class="btn light small" data-action="wg-open" data-id="back">${icon('taxi')} Sort the ride back</button>`;

// Over the days: which day it is, and what doesn't fit, each with one tap to put it right.
const WG_FIX = { start: 'Move the trip', sooner: 'Come a day sooner', longer: 'Stay a day longer' };
function wgPaceHtml() {
  if (!S.wed.on) return '';
  const w = wgOn(),
    warn = wgWarn().slice(0, 2);
  return `<button type="button" class="kd-pace bz-pace wg-pace" data-action="wg-open">${icon('rings')}<span><b>${esc(wgName())}</b>${w ? `, ${esc(psDay(w.day))}${w.at ? `, ${esc(wgTime(wgAt()))}` : ''}` : ''}</span><small>${w ? 'Change' : 'Add the day'}</small></button>${
    warn.length
      ? `<ul class="wg-warn">${warn
          .map(
            (x) =>
              `<li>${icon('info')}<span>${esc(x.say)}</span>${x.fix ? `<button type="button" class="btn light small" data-action="wg-fix" data-id="${x.fix}">${WG_FIX[x.fix]}</button>` : ''}</li>`,
          )
          .join('')}</ul>`
      : ''
  }`;
}
// In the day's card on the Trip page.
function wgPeek(win) {
  const say = {
    day: () => `${wgName()}, ${lvClock(wgAt())}`,
    eve: () => `Dinner the night before, ${lvClock(nuMins(S.wed.eve))}`,
    after: () => 'A slow morning',
  }[win?.wed];
  return say
    ? `<small class="day-peek">${icon(win.wed === 'day' ? 'rings' : win.wed === 'eve' ? 'food' : 'moon')}${esc(say())}</small>`
    : '';
}
const wgDayHtml = (day) =>
  !day.edge?.wed
    ? ''
    : `${day.edge.wed === 'day' ? `<div class="wg-day">${wgRoad()}${wgSort()}</div>` : ''}${day.over && !day.edge.land && !day.edge.leave ? '<p class="fe-said">This day holds more than fits around the wedding.</p>' : ''}`;

// ---------------------------------------------------------------- Today
const WG_CYPRESS = new Set([
  'Italy',
  'Greece',
  'Spain',
  'Portugal',
  'France',
  'Croatia',
  'Türkiye',
]);
// Our own hill: the table under a string of lamps that light up at seven, the arch, and the tandem
// that leaves it with cans on a string.
function wgPic(mins, land) {
  const night = mins >= 1170 || mins < 330,
    lit = mins >= 1080 || mins < 330,
    sun = Math.round(40 + Math.max(0, Math.min(1, (mins - 420) / 750)) * 240),
    tree = WG_CYPRESS.has(land)
      ? (x, y, s) =>
          `<path class="wg-tree" d="M${x} ${y}c-${6 * s} -${8 * s} -${5 * s} -${24 * s} 0 -${36 * s}c${5 * s} ${12 * s} ${6 * s} ${28 * s} 0 ${36 * s}Z"/>`
      : (x, y, s) =>
          `<path class="wg-tree" d="M${x - 1} ${y}v-${12 * s}c-${12 * s} 0 -${12 * s} -${20 * s} 1 -${21 * s}c${13 * s} 1 ${13 * s} ${21 * s} 1 ${21 * s}v${12 * s}Z"/>`,
    lamp = [
      [118, 45],
      [140, 51],
      [163, 53],
      [186, 51],
      [208, 45],
    ],
    wheel = (x) => `<circle cx="${x}" cy="88" r="8"/>`;
  return `<svg class="wg-pic${night ? ' night' : ''}${lit ? ' lit' : ''}" viewBox="0 0 330 112" aria-hidden="true" focusable="false">${
    night
      ? '<g class="wg-stars"><circle cx="26" cy="16" r="1.3"/><circle cx="78" cy="9" r="1.3"/><circle cx="148" cy="18" r="1.3"/><circle cx="222" cy="10" r="1.3"/><circle cx="300" cy="26" r="1.3"/></g><path class="wg-moon" d="M272 14a11 11 0 1 0 10 16 9 9 0 0 1-10-16Z"/>'
      : `<circle class="wg-sun" cx="${sun}" cy="${Math.round(18 + Math.abs(sun - 160) / 9)}" r="9"/>`
  }<path class="wg-far" d="M0 62c40-20 76-18 116-4s74 6 112-8 72-4 102 8v54H0Z"/><path class="wg-hill" d="M0 84c52-22 118-24 176-14s104 8 154-4v46H0Z"/>${tree(30, 78, 1)}${tree(46, 74, 0.8)}${tree(286, 71, 1)}${tree(302, 70, 0.75)}<path class="wg-house" d="M58 76V60l13-8 13 8v16Z"/><path class="wg-roof" d="m55 61 16-11 16 11"/><path class="wg-win" d="M67 64h7v7h-7Z"/><path class="wg-post" d="M108 78V38M218 78V38"/><path class="wg-string" d="M108 40q55 26 110 0"/><g class="wg-lamps">${lamp.map(([x, y]) => `<circle cx="${x}" cy="${y + 3}" r="3"/>`).join('')}</g><path class="wg-table" d="M128 68h48M134 68v10M170 68v10"/><path class="wg-cup" d="M138 62v6M147 62v6M156 62v6M165 62v6"/><path class="wg-arch" d="M190 80V63a10 10 0 0 1 20 0v17"/><g class="wg-bloom"><circle cx="190" cy="63" r="3"/><circle cx="194" cy="55" r="3"/><circle cx="201" cy="52" r="3.4"/><circle cx="207" cy="56" r="3"/><circle cx="210" cy="64" r="3"/></g><path class="wg-lane" d="M196 80c-8 12 14 18 134 16"/><g class="wg-bike">${wheel(240)}${wheel(276)}<path d="M240 88l9-12h14l10-3M249 76l5 12h9l0-12M273 70l3 18M247 73h6M260 73h6M271 69l6-1"/></g><path class="wg-tow" d="M232 88q-8 5-14 4M232 90q-9 9-19 7"/><path class="wg-can" d="M211 89h6v5h-6ZM206 95h6v5h-6Z"/></svg>`;
}
function wgTodayHtml(here, date) {
  const w = wgOn();
  if (!w) return '';
  const mins = nuMins(tlNow());
  if (date === w.day)
    return `<section class="wg-today" aria-label="${esc(wgName())}">${wgPic(mins, here.country)}${wgRoad(mins)}${wgSort()}${here.country === 'Italy' ? `<p class="wg-say">${icon('chat')}<span>To the couple: <b lang="it">Auguri!</b></span></p>` : ''}</section>`;
  if (date === tpShift(w.day, -1) && mins >= 900)
    return `<section class="wg-today" aria-label="Before the wedding"><p class="wg-say">${icon('rings')}<span><b>Tomorrow, ${esc(wgName())}</b><small>Hang up the clothes. Agree when to leave.</small></span></p>${wgRoad()}${wgSort()}</section>`;
  // Past midnight you may still be there: the pictures can wait for the morning.
  if (wgAfter(date) && mins >= 480)
    return `<section class="wg-today" aria-label="After the wedding"><p class="wg-say">${icon('camera')}<span><b>Add last night while it’s fresh</b><small>Your photos become part of the trip’s story</small></span></p><a class="btn light small" href="${esc(snShared() ? `#/log/${w.day}?trip=${snShared()}` : `#/log/${w.day}`)}">${icon('camera')} Add photos</a></section>`;
  return '';
}

// ---------------------------------------------------------------- Ready to go, and the suitcase
function wgReadyRow() {
  if (!S.wed.on) return null;
  const w = wgOn();
  return {
    id: 'wed',
    ico: 'rings',
    title: wgName(),
    short: !w
      ? 'Which day is it?'
      : !w.spot
        ? 'Add where it is, to see when to leave'
        : !w.ride
          ? 'The ride back isn’t sorted'
          : 'Gift, clothes, ride back',
    due: 60,
    more: `<button type="button" class="btn light small" data-action="wg-open">${icon('rings')} Open the wedding</button>`,
  };
}
const wgPackRows = () =>
  S.wed.on
    ? [
        { id: 'wg-wear', ico: 'rings', title: 'Wedding clothes, in your hand bag', why: [] },
        { id: 'wg-shoes', ico: 'walk', title: 'Shoes for grass, and flat ones to dance', why: [] },
        { id: 'wg-wrap', ico: 'shirt', title: 'A wrap or a jacket for church and later', why: [] },
        { id: 'wg-gift', ico: 'gift', title: 'Card and gift, not wrapped yet', why: [] },
      ]
    : [];
