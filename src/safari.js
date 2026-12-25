// Safari days. A park is not a city: nobody walks to the next stop, no car app comes, and the day has
// a shape of its own, out before the sun and home for a late breakfast. So in a safari park
// (data/safari.json) the app stops giving walks, taxis and transit, and says what a safari day is:
//   - Today: the day as one drawing, the car where the day is now (dawn drive, rest, late drive),
//     and after dark the one rule that matters, to wait for someone from camp
//   - Bring: a warm layer and binoculars for a drive, small cash for the village
//   - Pack: a soft bag small planes will take, clothes in the right colours, a fleece for dawn
//   - the day plan: meals are the camp's, a balloon is yours to choose, river crossings only show
//     in their months (06-trip.js cityAuto)
// Costs (the vehicle with its guide, the month's park fee) are in src/budget.js.

const SR_DAWN = 360; // about when the first drive goes out; the camp sets the time
const SR_FREE = 'One more drive, or a slow day in camp.';

// Whether a sight that only happens in some months is on while you are there.
function srInSeason(p) {
  const m = p.months && tripMonth(p.cityId);
  // Skiing the plan has not been asked for (data/ski.json `asked`) waits for a ski trip.
  return !p.ask && (!m || p.months.includes(m));
}
const srWalk = (p) => /\bwalk\b/i.test(p.name);
const srVillage = (p) => /\bvillage\b/i.test(p.name);

// What one outing asks for: [id, icon, words].
function srBring(p) {
  if (srVillage(p)) return [['smallcash', 'coin', 'Small cash for beadwork']];
  return [
    timeRank(p) <= 1 && ['warm', 'shirt', 'A warm layer: dawn is cold in an open car'],
    srWalk(p) && ['trail', 'walk', 'Closed shoes and long trousers'],
    ['binoculars', 'eye', 'Binoculars'],
    ['bottle', 'cup', 'Water'],
    ['sunhat', 'sun', 'Hat and sunscreen'],
  ].filter(Boolean);
}

// For the packing list.
function srPackRows(stops) {
  const parks = stops.filter((s) => s.c.safari);
  if (!parks.length) return [];
  const why = parks.map((s) => s.c.name),
    list = rdDayList(),
    kg = Math.min(...list.map((d) => (d.to && tvLeg(d.city, d.to)?.kg) || Infinity));
  return [
    kg < Infinity && {
      id: 'softbag',
      ico: 'bag',
      title: `A soft bag, ${kg} kg with your hand bag`,
      why: ['small planes'],
    },
    { id: 'binoculars', ico: 'eye', title: 'Binoculars, a pair each', why },
    {
      id: 'khaki',
      ico: 'shirt',
      title: 'Khaki, green or brown clothes: biting flies like blue and black',
      why,
    },
    { id: 'dawn', ico: 'shirt', title: 'A fleece for cold dawn drives', why },
  ].filter(Boolean);
}

// ---------------------------------------------------------------- the day, drawn
// Our own two-lane road from dawn to dusk with the car where the hour is; an acacia, a far hill, and
// at night the tents with their lamps.
const srTree = (x, y, k) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><path class="sr-trunk" d="M0 0c1-6 0-10-2-15M0-6c2-4 5-6 7-9"/><path class="sr-leaf" d="M-17-15c2-5 9-6 14-5 5-4 16-3 21 1 4 0 7 2 7 4-9 2-31 3-42 0z"/></g>`;
const srCar = (x) =>
  `<g transform="translate(${x} 0)"><g class="sr-car"><path class="sr-body" d="M-15 57v-8l5-1 3-7h17l5 7v9z"/><path class="sr-roof" d="M-8 38h19M-6 38v4M9 38v4"/><circle cx="-8" cy="58" r="3.6"/><circle cx="9" cy="58" r="3.6"/></g></g>`;
const SR_STARS = [
  [30, 14],
  [78, 24],
  [120, 9],
  [170, 20],
  [214, 10],
  [262, 24],
  [300, 12],
];
function srPic(mins) {
  const night = mins < 300 || mins >= 1110,
    // 6 am at the left end, 6:30 pm at the right.
    at = Math.max(0, Math.min(1, (mins - SR_DAWN) / 750)),
    x = Math.round(34 + at * 262),
    sun = Math.round(46 - Math.sin(at * Math.PI) * 32),
    sky = night
      ? `<g class="sr-stars">${SR_STARS.map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.4"/>`).join('')}</g>`
      : `<circle class="sr-sun" cx="${x + 26}" cy="${sun}" r="8"/>`,
    front = night
      ? '<path class="sr-tent" d="M140 60l17-22 17 22zM182 60l14-18 14 18z"/><path class="sr-lamp" d="M153 60l4-9 4 9zM193 60l3-8 3 8z"/>'
      : srCar(x);
  return `<svg class="sr-pic${night ? ' night' : ''}" viewBox="0 0 330 70" aria-hidden="true" focusable="false">${sky}<path class="sr-hill" d="M0 52c40-14 70-10 110-4s70-14 120-8 70 6 100 4v26H0z"/>${srTree(104, 57, 0.9)}${srTree(298, 57, 1)}<path class="sr-road" d="M0 62h330"/><path class="sr-line" d="M4 62h322"/>${front}</svg>`;
}

function srTodayHtml(c) {
  if (!c.safari) return '';
  const mins = nuMins(tlNow()),
    late = mins >= 1080 || mins < 300,
    part = mins < 660 ? 0 : mins < 900 ? 1 : 2,
    steps = [
      ['About 6 am', 'Dawn drive'],
      ['Midday', 'Rest in camp'],
      ['About 4 pm', 'Late drive'],
    ];
  const say = late
    ? `<p class="sr-say">${icon('moon')}<span><b>After dark, don’t walk alone</b><small>Someone from camp goes with you, even to your tent</small></span></p>`
    : `<ol class="sr-steps">${steps.map(([at, what], i) => `<li${i === part ? ' class="on" aria-current="step"' : ''}><small>${at}</small><b>${what}</b></li>`).join('')}</ol><p class="sr-fine">Your camp sets the times</p>`;
  return `<section class="sr-today" aria-label="A safari day">${srPic(mins)}${say}</section>`;
}
