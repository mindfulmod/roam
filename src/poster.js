// A trip's own poster: its cities on the hills one behind the other, the two-lane road winding from
// the travellers' milestones at the front to the last city, under the sky of the season they go in.
// Everything in it is true of the trip. The towns are the cities' drawn skylines (src/skyline.js) in
// the month of arrival, each hill is printed with its country's pattern (scripts/patterns), and the
// stones by the road are the travellers' avatars (src/faces.js). What is left to choose (which side the
// road starts, where the sun stands, which of a season's inks, how the light is cut) is dealt out by
// the trip itself, so the same trip always gets the same poster and no two trips share one.
// Served with the skylines (SKY_SRC in scripts/build.mjs). Who asks for one, and where the finished
// picture is kept, is in src/posters.js.
const PO_INK = '#2a2724',
  PO_PAPER = '#fbf3e4',
  PO_ORANGE = '#c8501f';
// The inks of a poster: sky far from the sun, sky round the sun, sun, far hills, near hills, houses.
const PO_INKS = {
  blossom: ['#e9b3b4', '#fdeee4', '#d8593a', '#c9c79a', '#87976a', '#dba58f'],
  blossomdusk: ['#b98aa6', '#fbd9c5', '#e0603a', '#b7a3a3', '#75866b', '#d08f80'],
  jacaranda: ['#a795c9', '#fbe6d3', '#e0703a', '#b3ab9c', '#7f8a5c', '#d9a58a'],
  fresh: ['#a9cfc6', '#fbf0cf', '#e7863f', '#bccb93', '#7f9c5a', '#dfb08c'],
  dawn: ['#f0b79a', '#fdeccb', '#d8492a', '#c0b48c', '#7c8a5b', '#cf9674'],
  noon: ['#7db4bf', '#f7ecca', '#e7863f', '#a8b987', '#617f55', '#e0ae88'],
  gold: ['#eebd62', '#fdedbd', '#d8552a', '#c4ad68', '#86854a', '#d08f62'],
  dusk: ['#a4606a', '#f8bd87', '#f5e3b8', '#a27a6c', '#5d6152', '#c67b5c'],
  lagoon: ['#5aa9ad', '#f8efc9', '#ec7f45', '#8dbb95', '#40806c', '#e6b48b'],
  palm: ['#efa878', '#fdeabb', '#cf4327', '#7fae8c', '#3f7561', '#dd9d73'],
  monsoon: ['#7f9d9c', '#dfe6d2', '#e08d5a', '#8fae93', '#4c7564', '#cfa283'],
  drizzle: ['#93a7b0', '#ebe7da', '#d98458', '#a3b097', '#667d62', '#cba189'],
  leaves: ['#e0a878', '#fdebc4', '#c8411f', '#cf9152', '#9b5a33', '#d6a67d'],
  leavesblue: ['#8fb1b6', '#fbeac6', '#d8552a', '#d39b56', '#a8623a', '#dcae88'],
  heat: ['#dd8a55', '#fbdc9d', '#fff0c8', '#d99f63', '#ab6a41', '#e4b383'],
  sand: ['#d9ae7e', '#fcecc6', '#c8411f', '#dbb381', '#b07f51', '#dba678'],
  snow: ['#9dbccb', '#f6efe2', '#d8593a', '#d3e0e5', '#eef3f3', '#b98d79'],
  snowdusk: ['#8b90b3', '#fad9c8', '#e0633c', '#c3cbdd', '#e9ecf2', '#a97f7b'],
  night: ['#33485f', '#d99b7c', '#fbeecb', '#566879', '#3d5254', '#b57f6a'],
  polar: ['#27394f', '#6f8f9a', '#fbeecb', '#8ea5b4', '#dfe8ec', '#9c7a72'],
};
// Which inks a month in a place can have; the trip's own number picks one of them.
function poInks(se, c) {
  if (!se) return ['noon', 'gold', 'dawn', 'fresh', 'dusk'];
  const low = c.climate ? Math.min(...c.climate.lo) : 0;
  if (se.light === 'polar' || (se.aurora && se.snow)) return ['polar'];
  if (se.aurora || se.light === 'short') return se.snow ? ['snowdusk', 'polar'] : ['night'];
  if (se.snow) return ['snow', 'snowdusk'];
  if (['pink', 'white'].includes(se.tree)) return ['blossom', 'blossomdusk'];
  if (se.tree === 'violet') return ['jacaranda'];
  if (se.falls === 'rain') return low >= 18 ? ['monsoon', 'palm'] : ['drizzle'];
  if (se.tree === 'gold') return ['leaves', 'leavesblue'];
  if (se.heat) return ['heat', 'sand'];
  if (low >= 18) return ['lagoon', 'palm', 'dusk'];
  if (c.climate && c.climate.mm.reduce((a, b) => a + b, 0) < 200) return ['sand', 'dusk'];
  if (se.tree === 'fresh') return ['fresh', 'dawn'];
  if (se.tree === 'bare') return ['drizzle', 'dawn', 'dusk'];
  return ['noon', 'gold', 'dusk', 'dawn'];
}
const poMix = (a, b, t) =>
  '#' +
  [1, 3, 5]
    .map((i) => {
      const [x, y] = [a, b].map((h) => parseInt(h.slice(i, i + 2), 16));
      return Math.round(x + (y - x) * t)
        .toString(16)
        .padStart(2, '0');
    })
    .join('');

// The colours of the skylines' parts, as in src/look.css and src/seasons.css: a picture made from an
// SVG sees no style from the page. Each town sets its own, paler the further off it stands.
const PO_CSS =
  '.sk-l0{fill:var(--l0)}.sk-l1{fill:var(--l1)}.sk-back{fill:var(--bk)}.sk-mid{fill:var(--md)}' +
  '.sk-front{fill:var(--f)}.sk-acc{fill:var(--a)}.sk-own path{fill:currentColor}' +
  '.sk-own .sk-ln{fill:none;stroke:currentColor;stroke-linejoin:round}' +
  '.sk-tf,.sk-to{color:var(--f)}.sk-ts{color:var(--s)}.sk-tl{color:var(--p)}.sk-tw{color:var(--w)}' +
  '.sk-ta{color:var(--a)}.sk-ty{color:var(--y)}.sk-te{color:var(--e)}.sk-tb{color:var(--b)}.sk-tk{color:var(--k)}' +
  '.sk-th{color:var(--h)}.sk-own .sk-to:not(.sk-ln){fill:var(--h);stroke:currentColor;stroke-width:1.5;stroke-linejoin:round}' +
  '.sk-snow,.sk-cap{fill:#f7fafa}.sk-iced path,.sk-iced .sk-to:not(.sk-ln){color:#f7fafa!important;fill:#f7fafa!important}' +
  '.sk-iced .sk-ln{fill:none!important}.sk-wood,.sk-stem{fill:none;stroke-linecap:round;stroke-linejoin:round}' +
  '.sk-wood{stroke:var(--s)}.sk-stem{stroke:var(--e)}.sk-fresh{fill:#a9b876}.sk-green,.sk-yellow-lit{fill:var(--g)}' +
  '.sk-pink,.sk-fl-p{fill:#e98fa1}.sk-pink-lit{fill:#fbd5da}.sk-white{fill:var(--g)}.sk-white-lit{fill:#fff}' +
  '.sk-violet,.sk-fl-v{fill:#8f6fba}.sk-red,.sk-gold2{fill:#c9402a}.sk-lamps,.sk-yellow,.sk-gold1,.sk-fl-y{fill:#e5a832}' +
  '.sk-gold,.sk-fl-a{fill:#e7764b}.sk-fl-b{fill:#3f6d8c}' +
  '.sk-fresh-lit,.sk-green-lit,.sk-violet-lit,.sk-red-lit,.sk-gold-lit{fill:#fff;opacity:.22}';
const PO_DAY_CSS = '.sk-night{display:none}',
  PO_NIGHT_CSS =
    '.sk-lit{fill:#f2b84f!important}.sk-lamps{fill:#f2b84f}.sk-snow,.sk-cap{fill:#a9b8c2}.sk-iced path,.sk-iced .sk-to:not(.sk-ln){color:#a9b8c2!important;fill:#a9b8c2!important}.sk-iced .sk-ln{fill:none!important}';
// The same poster after sunset, for dark mode: every ink keeps a trace of itself, so a trip under the
// blossom and one in the desert still differ.
const poNight = ([out, near, , hill0, hill1, house], pale) => [
  poMix(out, '#17120f', 0.8),
  poMix(poMix(near, '#c2602f', 0.6), '#2a1a13', 0.5),
  '#f6e7c6',
  poMix(hill0, '#1d1713', pale ? 0.62 : 0.74),
  poMix(hill1, '#14100e', pale ? 0.66 : 0.78),
  poMix(house, '#2a1d17', 0.6),
];
function poTown(far, [out, near, , hill0, hill1, house], night) {
  const sky = poMix(out, near, 0.7),
    t = far * 0.42,
    v = {
      l0: poMix(hill0, sky, 0.45),
      l1: poMix(poMix(hill0, hill1, 0.35), sky, 0.25 + t * 0.5),
      bk: poMix(house, sky, 0.5 + t * 0.3),
      md: poMix(house, sky, t * 0.7),
      f: poMix(night ? '#e9dfd0' : PO_INK, sky, t * 0.75),
      s: poMix(night ? '#a18d7f' : '#6f5a4e', sky, t * 0.8),
      w: poMix(poMix(house, PO_INK, 0.12), sky, t * 0.7),
      p: poMix(night ? '#2b1d15' : PO_PAPER, sky, t * 0.4),
      // Black is black at any hour: the Kaaba.
      k: poMix(night ? '#100d0b' : PO_INK, sky, t * 0.75),
      h: poMix(night ? '#75767b' : PO_PAPER, sky, t * 0.4),
      a: poMix(PO_ORANGE, sky, t * 0.6),
      y: poMix('#d99a2b', sky, t * 0.6),
      e: poMix('#4d6b4a', sky, t * 0.8),
      b: poMix('#3f6d8c', sky, t * 0.7),
      g: poMix('#6f8a60', sky, t * 0.6),
    };
  return Object.entries(v)
    .map(([k, x]) => `--${k}:${x}`)
    .join(';');
}
// How wide a stretch has to be to show what the city is known by whole.
function poLead({ m = [], d }) {
  const [k, , s = 1] = m[0] || [];
  return d?.[k] ? Math.min(560, skDraw(d[k]).half * s * 2.04) : 0;
}
// The stretch of a city's strip, `u` wide, with the most of its landmarks in it.
function poStretch(spec, u) {
  const marks = (spec.m || []).map(([k, x, s = 1], i) => {
    const own = spec.d?.[k] && skDraw(spec.d[k]),
      // The first one named is what the city is known by.
      lead = [4, 1.3][i] || 1;
    return {
      x: x * SKY_W,
      r: own ? own.half * s : 26 * s,
      v: (own ? own.top * s + 60 : 30 * s) * lead,
    };
  });
  if (!marks.length) return [600 - u / 2, 600 + u / 2];
  let best = -1,
    mid = 600;
  // It may reach a little past the strip, for a landmark that stands at its end.
  for (let x = u / 2 - 160; x <= SKY_W - u / 2 + 161; x += 10) {
    let v = 0;
    for (const m of marks) {
      const room = u / 2 - m.r * 0.94 - Math.abs(m.x - x);
      // Whole ones count, a cut one does not; close to the middle counts a little more.
      v += room >= 0 ? m.v * (1 + room / u / 4) : room > -m.r * 0.6 ? m.v * 0.12 : 0;
    }
    if (v > best) ((best = v), (mid = x));
  }
  // Too wide for the stretch: the biggest one, in the middle.
  return [mid - u / 2, mid + u / 2];
}

const poPt = (x, y) => `${skN(x)} ${skN(y)}`;
const poArch = (x, y, w, h) =>
  `M${poPt(x, y + h)}V${skN(y + w * 0.46)}C${poPt(x, y + w * 0.12)} ${poPt(x + w * 0.2, y)} ${poPt(x + w / 2, y)}C${poPt(x + w * 0.8, y)} ${poPt(x + w, y + w * 0.12)} ${poPt(x + w, y + w * 0.46)}V${skN(y + h)}Z`;

// The poster. `trip`: { seed, ids: every city's id, cities: up to six, [{ c, m, main }] (m: month there, 0
// none; main: the longest stay, whose season is the sky's), who: [{ pic, color }] }; `lands`: each country's pattern as SVG text, where it is to hand. w x h in the drawing's
// own units: 1200 x 800 for a cover, 1200 x 1500 for one to send, 600 x 600 for a small ticket.
let poSeq = 0;
function posterSvg(trip, lands = {}, w = 1200, h = 800, evening = false) {
  const small = w <= 600,
    uid = 'po' + poSeq++,
    rnd = skRand('poster' + trip.seed + trip.ids.join()),
    deal = Array.from({ length: 12 }, rnd),
    main = trip.cities.find((x) => x.main) || trip.cities[0],
    list = small ? [main] : trip.cities,
    n = list.length,
    seasons = new Map(list.map((x) => [x, x.m ? citySeason(x.c, x.m) : null])),
    lead = seasons.get(main) || null,
    choice = poInks(lead, main.c),
    inkName = choice[Math.floor(deal[0] * choice.length)],
    // Where the sun hardly sets, the evening looks like the day.
    night = evening && !['midnight', 'long'].includes(lead?.light),
    inks = night ? poNight(PO_INKS[inkName], lead?.snow > 0) : PO_INKS[inkName],
    [out, near, sunInk, hill0, hill1] = inks,
    dark = night || inkName === 'night' || inkName === 'polar',
    flip = deal[1] < 0.5,
    X = (x) => (flip ? w - x : x),
    tall = h > w,
    unit = small ? 2 : 1;

  // Where each town stands: the first in front, the last on the horizon, left and right in turn.
  const yFront = h * (n === 1 ? (small ? 0.84 : 0.72) : tall ? 0.79 : 0.765),
    yBack = h * (tall ? (n > 3 ? 0.4 : 0.47) : n > 3 ? 0.42 : 0.47),
    big = small ? 2.15 : n === 1 ? (tall ? 1.75 : 1.8) : { 2: 1.32, 3: 1.12, 4: 0.98 }[n] || 0.86,
    towns = list.map((x, i) => {
      const far = n > 1 ? i / (n - 1) : 0,
        full = big * (1 - far * (n === 2 ? 0.3 : 0.4)) * (tall && n > 1 ? 1.12 : 1),
        side = i % 2 ? 0.725 : 0.285,
        cx = X(w * (n === 1 ? (small ? 0.5 : 0.54) : side + (deal[2 + (i % 6)] - 0.5) * 0.05)),
        room = w * (n === 1 ? (small ? 0.96 : 0.86) : n === 2 ? 0.54 : 0.52),
        u = Math.min(1100, Math.max(room / full, poLead(x.c.skyline))),
        s = Math.min(full, room / u),
        y = yFront + (yBack - yFront) * Math.pow(far, 0.85);
      return { ...x, i, far, s, cx, y, u, half: (u * s) / 2, se: seasons.get(x) };
    });

  // ---- the sky ----
  const last = towns[n - 1],
    sea = list.filter((x) => x.c.skyline.se?.sea).length * 2 >= n,
    // The sun stands over the lower side, away from the last town.
    sx = n === 1 ? X(w * (0.2 + deal[8] * 0.12)) : w - last.cx + (deal[8] - 0.5) * w * 0.12,
    sy = h * (tall ? 0.29 : 0.24) + (deal[9] - 0.5) * h * 0.08,
    sr = Math.min(w, h) * (small ? 0.12 : 0.085) * (lead?.heat ? 1.3 : 1),
    line = yBack + 6;
  let art = `<rect width="${w}" height="${h}" fill="${out}"/>`;
  const cut = small ? 0 : Math.floor(deal[10] * 3),
    reach = Math.hypot(w, h) * 0.8;
  if (cut === 1 && !dark && lead?.falls !== 'rain') {
    // Rays, each a wedge from the sun.
    let d = '';
    const rays = 14 + Math.floor(deal[11] * 5) * 2;
    for (let i = 0; i < rays; i++) {
      const a = ((i + deal[3] * 0.5) / rays) * 2 * Math.PI,
        b = a + Math.PI / rays;
      d += `M${poPt(sx, sy)}L${poPt(sx + reach * 1.6 * Math.cos(a), sy + reach * 1.6 * Math.sin(a))}L${poPt(sx + reach * 1.6 * Math.cos(b), sy + reach * 1.6 * Math.sin(b))}Z`;
    }
    art +=
      `<rect width="${w}" height="${h}" fill="${poMix(out, near, 0.18)}"/>` +
      `<path d="${d}" fill="${near}" opacity=".42"/><circle cx="${skN(sx)}" cy="${skN(sy)}" r="${skN(sr * 2.1)}" fill="${near}"/>`;
  } else if (cut === 2) {
    // Long flat bands, lighter towards the horizon.
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const y = line * (i / (steps + 0.6)),
        a = h * 0.02 * (1 + deal[4]);
      art += `<path d="M0 ${skN(y)}C${poPt(w * 0.25, y - a)} ${poPt(w * 0.4, y + a)} ${poPt(w * 0.6, y)}S${poPt(w * 0.9, y - a)} ${poPt(w, y + a * 0.6)}V${h}H0Z" fill="${poMix(out, near, i / steps)}"/>`;
    }
  } else
    // Rings of light round the sun.
    for (const [i, r] of [1, 0.74, 0.54, 0.38, 0.25, 0.15].entries())
      art += `<circle cx="${skN(sx)}" cy="${skN(sy)}" r="${skN(reach * r)}" fill="${poMix(out, near, (i + 1) / 6)}"/>`;
  if ((dark && !(night && lead?.falls === 'rain')) || lead?.aurora) {
    let d = '';
    for (let i = 0; i < (small ? 14 : 46); i++) {
      const x = rnd() * w,
        y = rnd() * yBack * 0.72,
        r = (1.6 + rnd() * 2.4) * unit;
      if (Math.hypot(x - sx, y - sy) < sr * 2) continue;
      d += `M${poPt(x, y - 2 * r)}L${poPt(x + r * 0.5, y - r * 0.5)}L${poPt(x + 2 * r, y)}L${poPt(x + r * 0.5, y + r * 0.5)}L${poPt(x, y + 2 * r)}L${poPt(x - r * 0.5, y + r * 0.5)}L${poPt(x - 2 * r, y)}L${poPt(x - r * 0.5, y - r * 0.5)}Z`;
    }
    art += `<path d="${d}" fill="${PO_PAPER}"/>`;
  }
  if (lead?.aurora)
    for (const [k, tone] of ['#7fcba6', '#5fa5b4', '#a6dcae'].entries()) {
      const pts = [];
      for (let x = -w / 9; x <= w * 1.13; x += w / 9)
        pts.push([
          x,
          h * (0.12 + k * 0.075) + h * 0.035 * Math.sin(x / (w * 0.13) + k * 2 + deal[5] * 6),
        ]);
      const foot = pts
        .map(([x, y], i) => [x, y + h * (0.075 + 0.03 * Math.sin(i * 1.7 + k))])
        .reverse();
      art += `<path d="${skSmooth(pts)}L${skSmooth(foot).slice(1)}Z" fill="${tone}" opacity=".5"/>`;
    }
  if (lead?.light !== 'polar' && !(night && lead?.falls === 'rain')) {
    // The sun, cut by three lines as over every skyline; a moon in the dark months is whole.
    let gaps = '';
    if (!dark)
      for (const [y, t] of [
        [0.27, 0.07],
        [0.5, 0.09],
        [0.75, 0.11],
      ])
        gaps += skRect(sx - sr - 2, sy + y * sr, 2 * sr + 4, t * sr);
    if (night) {
      // A young moon, leaning as it does over that city.
      const r = sr * 0.8;
      art += `<path transform="translate(${poPt(sx, sy)}) rotate(${skN(90 - main.c.lat)})" d="M0 ${skN(-r)}A${skN(r)} ${skN(r)} 0 0 1 0 ${skN(r)}A${skN(r * 1.26)} ${skN(r * 1.26)} 0 0 0 0 ${skN(-r)}Z" fill="${sunInk}"/>`;
    } else
      art += `<mask id="${uid}s"><rect width="${w}" height="${h}" fill="#fff"/><path d="${gaps}"/></mask><circle cx="${skN(sx)}" cy="${skN(sy)}" r="${skN(sr)}" fill="${sunInk}" mask="url(#${uid}s)"/>`;
  }
  if (lead?.falls === 'rain' || (!dark && !small && deal[6] < 0.45 && cut !== 2)) {
    // Clouds as the skylines cut them; a dry month has a few, a wet one a skyful.
    const wet = lead?.falls === 'rain';
    let d = '';
    for (let i = 0; i < (wet ? 5 : 3); i++) {
      const s = (wet ? 2.1 : 1.5) * (0.7 + rnd() * 0.7) * (w / 1200),
        x = ((i + 0.2 + rnd() * 0.6) / (wet ? 5 : 3)) * w,
        y = h * (0.09 + rnd() * 0.16);
      if (!wet && Math.abs(x - sx) < sr + 60 * s) continue;
      d += `M${poPt(x - 44 * s, y)}a${skN(13 * s)} ${skN(13 * s)} 0 0 1 ${poPt(9 * s, -24 * s)}a${skN(20 * s)} ${skN(20 * s)} 0 0 1 ${poPt(37 * s, -9 * s)}a${skN(17 * s)} ${skN(17 * s)} 0 0 1 ${poPt(30 * s, 10 * s)}a${skN(12 * s)} ${skN(12 * s)} 0 0 1 ${poPt(8 * s, 23 * s)}Z`;
    }
    art += `<path d="${d}" fill="${night ? poMix(near, '#6d7780', 0.6) : poMix(near, '#ffffff', 0.45)}" opacity=".92"/>`;
  }

  // ---- the far land: the sea where the trip keeps to the coast, else pale ranges ----
  if (sea) {
    const blue = poMix(poMix(out, night ? '#25424d' : '#3f7f92', 0.6), near, 0.15),
      y0 = yBack - h * 0.02;
    let glint = '';
    for (let i = 0; i < 9; i++) {
      const y = y0 + 6 * unit + i * h * 0.017,
        r = sr * (0.9 - i * 0.05) * (0.6 + rnd() * 0.7);
      glint += skRect(sx - r, y, 2 * r, 2.4 * unit + i * 0.4);
      const a = rnd() * w;
      glint += skRect(a, y + 4, 30 + rnd() * 70, 2);
    }
    art += `<rect y="${skN(y0)}" width="${w}" height="${skN(h - y0)}" fill="${blue}"/><path d="${glint}" fill="${near}" opacity=".75"/>`;
  } else
    for (let k = 0; k < 2; k++) {
      const pts = [];
      for (let x = -w * 0.05; x <= w * 1.06; x += w * 0.1)
        pts.push([x, yBack - h * (k ? 0.03 : 0.075) + (rnd() - 0.5) * h * (k ? 0.05 : 0.08)]);
      art += `<path d="${skSmooth(pts)}V${h}H0Z" fill="${poMix(hill0, poMix(out, near, 0.6), k ? 0.4 : 0.66)}"/>`;
    }

  // ---- hills, towns and the road, from the back to the front ----
  const crest = towns.map((t) => {
      // Flat under its town, then falling away with a roll of its own.
      const a = rnd() * 6,
        fall = h * (n === 1 ? 0.05 : 0.055) * (1 - t.far * 0.45);
      return (x) => {
        const d = Math.max(0, Math.abs(x - t.cx) - t.half * 0.8) / (w * 0.5);
        return t.y + fall * Math.min(1.35, d * 1.5) + d * h * 0.02 * Math.sin(x / (w * 0.09) + a);
      };
    }),
    // Where the road goes over each hill: beside its town, on the inner side.
    over = towns.map((t) => {
      if (n === 1) return t.cx + (flip ? 1 : -1) * t.half * (0.5 + deal[7] * 0.2);
      const inward = Math.sign(w / 2 - t.cx) || 1;
      return t.cx + inward * Math.min(t.half * 0.86, w * 0.27);
    }),
    wide = (y) => {
      const top = n === 1 ? yFront : yBack,
        t = Math.max(0, (y - top) / (h - top));
      return (small ? 0.2 : 0.012 + 0.125 * Math.pow(t, 1.35)) * (small ? h * 0.35 : w);
    };
  const defs = [],
    shapes = [],
    drawn = new Set(),
    pale = lead?.snow > 0;
  const hills = towns.map((t, i) => {
    const pts = [];
    for (let k = 0; k <= 24; k++) {
      const x = -10 + ((w + 20) * k) / 24;
      pts.push([x, crest[i](x)]);
    }
    const d = `${skSmooth(pts)}V${h + 4}H-10Z`,
      tone = poMix(hill1, hill0, t.far * 0.9),
      src = lands[t.c.country];
    let print = '';
    shapes[i] = d;
    if (src) {
      const size = /width="([\d.]+)" height="([\d.]+)"/.exec(src),
        k = (small ? 2.6 : 1.7) * (1 - t.far * 0.45),
        pen = night
          ? poMix(tone, PO_PAPER, 0.3)
          : poMix(tone, pale || dark ? PO_INK : PO_PAPER, pale ? 0.3 : 0.55),
        lines = `${uid}l${countrySlug(t.c.country)}`;
      // Two cities of one country share its lines.
      if (!drawn.has(lines))
        defs.push(
          `<g id="${lines}">${src
            .replace(/^<svg[^>]*>|<\/svg>\s*$/g, '')
            .replace(/(stroke|fill)="#[\da-f]+"/gi, '$1="currentColor"')}</g>`,
        );
      drawn.add(lines);
      defs.push(
        `<pattern id="${uid}p${i}" width="${size[1]}" height="${size[2]}" patternUnits="userSpaceOnUse" patternTransform="translate(${skN(t.cx)} ${skN(t.y)}) scale(${skN(k * 100) / 100} ${skN(k * 62) / 100})" color="${pen}" fill="none" stroke-width=".8" stroke-linejoin="round"><use href="#${lines}"/></pattern>`,
      );
      print = `<path d="${d}" fill="url(#${uid}p${i})" opacity=".36"/>`;
    }
    return `<path d="${d}" fill="${tone}"/>${print}`;
  });
  for (let i = n - 1; i >= 0; i--) {
    const t = towns[i],
      a = poStretch(t.c.skyline, t.u);
    // The town first, its foot behind the hill.
    art += `<g style="${poTown(t.far, inks, night)}"><g class="${t.se?.snow === 2 ? 'sk-deep' : ''}" transform="translate(${skN(t.cx - (a[0] + t.u / 2) * t.s)} ${skN(t.y + 3 - SKY_G * t.s)}) scale(${skN(t.s * 1000) / 1000})">${skylineSvg(t.c.id, t.c.skyline, '', t.se, a).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></g>`;
    art += hills[i];
    // The road down this hill, from its top to behind the next one (or the foot of the poster).
    const x1 = over[i],
      y1 = crest[i](x1) - 3,
      x0 = i ? over[i - 1] : X(w * (small ? 0.3 : n === 1 ? 0.62 : 0.66)),
      y0 = i ? crest[i - 1](x0) + h * 0.05 : h + h * 0.04,
      swing = i ? (t.cx - (x0 + x1) / 2) * 0.55 : X(w * (small ? 0.75 : 0.86)) - x1;
    if (!small)
      art += `<clipPath id="${uid}h${i}"><path d="${shapes[i]}"/></clipPath><g clip-path="url(#${uid}h${i})">${poRoad([x0, y0], [x1, y1], swing, wide, night)}</g>`;
  }
  if (small) art += poRoad([X(-30), h * 0.99], [X(w + 30), h * 0.89], 0, () => h * 0.085, night);

  // ---- the travellers' milestones by the road ----
  const who = small ? [] : trip.who.slice(0, 8);
  if (who.length) {
    const sw = (tall ? 104 : 92) * (who.length > 5 ? 0.82 : 1),
      sh = sw * 1.12,
      gap = sw * 0.16,
      y = h - sh - h * 0.028;
    who.forEach((p, i) => {
      const x = flip ? w - w * 0.035 - sw - i * (sw + gap) : w * 0.035 + i * (sw + gap),
        d = poArch(x, y, sw, sh);
      defs.push(`<clipPath id="${uid}w${i}"><path d="${d}"/></clipPath>`);
      art +=
        `<path d="${skRect(x - sw * 0.12, y + sh - 2, sw * 1.24, h * 0.012)}" fill="${PO_INK}"/>` +
        `<g clip-path="url(#${uid}w${i})"><rect x="${skN(x)}" y="${skN(y)}" width="${sw}" height="${sh}" fill="${p.color}"/>` +
        `<svg x="${skN(x)}" y="${skN(y + sh - sw)}" width="${sw}" height="${sw}" viewBox="0 0 100 100">${p.pic}</svg></g>` +
        `<path d="${d}" fill="none" stroke="${PO_PAPER}" stroke-width="9"/><path d="${d}" fill="none" stroke="${PO_INK}" stroke-width="3.4"/>`;
    });
  }

  // ---- what is in the air ----
  const air = poAir(lead, rnd, w, h, unit);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><style>${PO_CSS}${night ? PO_NIGHT_CSS : PO_DAY_CSS}</style><defs>${defs.join('')}</defs>${art}${air}</svg>`;
}
// Two dark lanes, the pale gap and the orange dashes between them, narrowing as they go.
function poRoad([x0, y0], [x1, y1], swing, wide, night) {
  const at = [],
    N = 40;
  for (let k = 0; k <= N; k++) {
    const t = k / N,
      u = 1 - t;
    // A bend out to the side and back, then over the top of the hill.
    at.push([
      u * u * u * x0 +
        3 * u * u * t * (x0 + swing * 0.9) +
        3 * u * t * t * (x1 + swing) +
        t * t * t * x1,
      u * u * u * y0 +
        3 * u * u * t * (y0 + (y1 - y0) * 0.45) +
        3 * u * t * t * (y0 + (y1 - y0) * 0.72) +
        t * t * t * y1,
    ]);
  }
  const band = (share, from = 0, to = N) => {
    const l = [],
      r = [];
    for (let k = from; k <= to; k++) {
      const p = at[Math.max(0, k - 1)],
        q = at[Math.min(N, k + 1)],
        dx = q[0] - p[0],
        dy = (q[1] - p[1]) * 2.2,
        len = Math.hypot(dx, dy) || 1,
        half = (wide(at[k][1]) * share) / 2;
      // Seen low over the ground, a road going sideways looks thinner than one going away.
      l.push([at[k][0] - (dy / len) * half, at[k][1] + (dx / len) * half * 0.45]);
      r.push([at[k][0] + (dy / len) * half, at[k][1] - (dx / len) * half * 0.45]);
    }
    return `M${l.map((v) => poPt(...v)).join('L')}L${r
      .reverse()
      .map((v) => poPt(...v))
      .join('L')}Z`;
  };
  let dash = '';
  for (let k = 1; k < N; k += 4) dash += band(0.1, k, k + 2);
  const edge = night ? '#b5a48e' : PO_PAPER;
  return `<path d="${band(1.14)}" fill="${edge}"/><path d="${band(1)}" fill="${PO_INK}"/><path d="${band(0.2)}" fill="${edge}"/><path d="${dash}" fill="${PO_ORANGE}"/>`;
}
// Snow, rain and petals, over everything but few enough to see through.
function poAir(se, rnd, w, h, unit) {
  let d = '';
  const many = unit > 1 ? 16 : 1;
  if (se?.falls === 'snow') {
    for (let i = 0; i < 110 / Math.sqrt(many); i++)
      d += skCirc(rnd() * w, rnd() * h * 0.8, (2 + rnd() * 3.4) * unit);
    return `<path d="${d}" fill="#fff"/>`;
  }
  if (se?.falls === 'rain') {
    for (let i = 0; i < 90 / Math.sqrt(many); i++) {
      const l = (16 + rnd() * 22) * unit;
      d += `M${poPt(rnd() * w, rnd() * h * 0.62)}l${poPt(-l * 0.32, l)}`;
    }
    return `<path d="${d}" fill="none" stroke="${PO_PAPER}" stroke-width="${2.4 * unit}" stroke-linecap="round" opacity=".8"/>`;
  }
  const leaf = {
    pink: '#e98fa1',
    white: '#fff',
    violet: '#8f6fba',
    yellow: '#e5a832',
    red: '#c9402a',
    gold: '#c9552a',
  }[se?.tree];
  if (!leaf) return '';
  for (let i = 0; i < 46 / Math.sqrt(many); i++) {
    const a = (4 + rnd() * 5) * unit,
      b = i % 2 ? 1 : -1,
      x = rnd() * w,
      y = h * (0.1 + rnd() * 0.72);
    d += `M${poPt(x - a * 1.3, y)}q${poPt(a, -a * 1.3 * b)} ${poPt(a * 2.6, b * 2)}q${poPt(-a, a * 1.5 * b)} ${poPt(-a * 2.6, -b * 2)}Z`;
  }
  return `<path d="${d}" fill="${leaf}"/>`;
}

// ---------------------------------------------------------------- onto a canvas
// Draws a poster onto a canvas, `px` wide.
async function poCanvas(
  spec,
  shape,
  px = PO_SHAPES[shape][2] || PO_SHAPES[shape][0],
  night = false,
) {
  const [w, h] = PO_SHAPES[shape],
    small = shape === 'small',
    list = small ? spec.cities.filter((x) => x.id === spec.main) : spec.cities,
    lands = {};
  let plain = false;
  await Promise.all([
    ...list.map((x) => loadCity(x.id)),
    ...[...new Set(list.filter((x) => !PO_HOLY.includes(x.id)).map((x) => C[x.id].country))].map(
      (land) =>
        poLand(landUrl(land)).then(
          (svg) => (lands[land] = svg),
          () => (plain = true), // plain hills with no signal
        ),
    ),
  ]);
  if (list.some((x) => !C[x.id].skyline)) throw new Error('no skyline');
  // The page's own work goes first.
  await new Promise((ok) =>
    window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 400 }) : setTimeout(ok, 30),
  );
  const svg = posterSvg(
      {
        seed: spec.seed,
        ids: spec.ids,
        cities: list.map((x) => ({ c: C[x.id], m: x.m, main: x.id === spec.main })),
        who: spec.who.map((p) => ({ color: p.c, pic: poStone(p) })),
      },
      lands,
      w,
      h,
      night,
    ),
    img = new Image(),
    cv = document.createElement('canvas');
  await new Promise((ok, no) => {
    img.onload = ok;
    img.onerror = no;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
  cv.plain = plain;
  cv.width = px;
  cv.height = Math.round((px * h) / w);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return cv;
}
// The single-file build has the patterns inside it.
const poLand = async (url) =>
  url.startsWith('data:')
    ? decodeURIComponent(url.slice(url.indexOf(',') + 1))
    : fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(r.status)));
const poStone = (p) =>
  (p.f ? fcPic(p.f) : fcStoneShape(p.c)).replace(/^<svg[^>]*>|<\/svg>$/g, '') +
  (p.i
    ? `<text x="50" y="86" text-anchor="middle" font-size="42" font-weight="700" fill="${fcInk}" font-family="system-ui,sans-serif">${esc(p.i)}</text>`
    : '');
