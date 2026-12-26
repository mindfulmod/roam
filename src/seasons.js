// What a city's streets look like in a given month, for its drawn skyline (src/skyline.js, served in
// the same file): snow on the roofs, bare or green or golden trees, blossom, the rainy season, great
// heat, and the light of the far north. It has to be true for that city and that month, so it is
// worked out from the city's own usual weather (data/climate.json: highs, lows, rainy days, mm) and
// how far north or south it lies. What weather can't tell is written down in data/seasons.json: which
// mountain stands behind the city, and which trees and flowers it is known for, and when.

const SE_BLOOM = {
  cherry: ['Cherry blossom', 'pink'],
  apple: ['Apple blossom', 'pink'],
  almond: ['Almond blossom', 'pink'],
  apricot: ['Apricot blossom', 'pink'],
  orange: ['Orange blossom', 'white'],
  jacaranda: ['Jacaranda in bloom', 'violet'],
  golden: ['Golden shower trees', 'yellow'],
  flame: ['Flame trees in bloom', 'red'],
  tulips: ['Tulips', 'field'],
  lavender: ['Lavender', 'field'],
  lupins: ['Lupins', 'field'],
  bluebonnets: ['Bluebonnets', 'field'],
};

// Snow lying on the ground in the middle of each month, in mm of water, and the days it snows. Days
// scatter around the month's mean; snow falls on the cold ones and melts on the mild ones, and what
// is left carries over to the next month (Leh is white all winter on very little snow).
function seSnow(w) {
  const mean = w.hi.map((h, i) => (h + w.lo[i]) / 2),
    share = (z) => 1 / (1 + Math.exp(-1.7 * z)),
    out = [];
  let lying = 0;
  for (let i = 0; i < 24; i++) {
    const m = i % 12,
      cold = share((1 - mean[m]) / 3.5),
      z = mean[m] / 3,
      thaw = (3 * Math.exp((-z * z) / 2)) / 2.507 + mean[m] * share(z),
      was = lying,
      fell = w.mm[m] * cold;
    lying = Math.max(0, lying + fell - Math.max(0, thaw) * 60);
    out[m] = { lying: (was + lying) / 2, days: Math.round(w.wet[m] * cold), fell };
  }
  return out;
}

// Where the sun is in the middle of a month: hours of daylight, and the midnight sun and polar night.
function seLight(lat, m) {
  const rad = Math.PI / 180,
    dec = -23.44 * Math.cos((2 * Math.PI * (30.4 * (m - 1) + 25)) / 365),
    x = -Math.tan(lat * rad) * Math.tan(dec * rad),
    noon = 90 - Math.abs(lat - dec),
    midnight = Math.abs(lat + dec) - 90;
  if (midnight > -0.8) return { sun: 'midnight', hours: 24 };
  if (noon < -0.6) return { sun: 'polar', hours: 0 };
  const hours = (24 / Math.PI) * Math.acos(Math.max(-1, Math.min(1, x)));
  return { sun: hours >= 18 ? 'long' : hours <= 6.6 ? 'short' : '', hours };
}

// c: a city with its details; m: 1 to 12. Null when its weather isn't known.
function citySeason(c, m) {
  const w = c?.climate,
    own = c?.skyline?.se || {};
  if (!w || !(m >= 1 && m <= 12)) return null;
  const i = m - 1,
    mean = w.hi.map((h, k) => (h + w.lo[k]) / 2),
    t = mean[i],
    lat = c.lat,
    lo = Math.min(...mean),
    hi = Math.max(...mean),
    year = w.mm.reduce((a, b) => a + b, 0),
    snowed = seSnow(w)[i],
    light = seLight(lat, m),
    se = {
      m,
      lat,
      light: light.sun,
      hours: light.hours,
      snow: 0,
      falls: '',
      tree: '',
      bloom: '',
      heat: false,
      cap: 0,
    };

  // Snow: lying in the streets (2), or some of the time (1).
  if (!own.mild) {
    if (snowed.lying >= 12 && t <= 2.5) se.snow = 2;
    else if ((snowed.days >= 4 || snowed.fell >= 30) && t <= 2) se.snow = 1;
  }
  // How far down the mountain it is white: the height where it stays near freezing, a month behind
  // the air, as a share of the drawn mountain from its top.
  if (own.peak) {
    const [top, ice = 0] = own.peak,
      base = c.height ?? 0,
      felt = (t + mean[(i + 11) % 12]) / 2,
      line = base + ((felt - 1) * 1000) / 6,
      part = (top - line) / Math.max(1, top - base);
    se.cap = Math.min(0.85, Math.max(ice, part < 0.05 ? 0 : part));
  }

  // Trees that turn with the year: a real winter and a real summer, enough rain, away from the
  // tropics. k counts months from the city's own January, half a year off south of the line.
  const k = (i + (lat < 0 ? 6 : 0)) % 12;
  if (
    own.autumn ||
    (!own.bare && Math.abs(lat) >= 23 && lo <= 10 && hi >= 11 && hi - lo >= 8 && year >= 200)
  ) {
    const before = mean[(i + 11) % 12];
    const turning = own.autumn
      ? own.autumn.includes(m)
      : t >= 5.5 &&
        ((k === 8 && t <= 11) ||
          ((k === 9 || k === 10) && t <= 14.5) ||
          (k === 11 && t >= 6.5 && before >= 12));
    if (turning) se.tree = 'gold';
    else if (k >= 10 || k <= 1 || t < (k === 2 ? 10 : 8.4)) se.tree = 'bare';
    else if (k <= 4 && t < 15) se.tree = 'fresh';
    else se.tree = 'green';
  }
  const out = (own.bloom || []).find(([, months]) => months.includes(m));
  if (out) se.bloom = out[0];
  // A city known for its flowering trees has them all year, in leaf.
  if (!se.tree && (own.bloom || []).some(([b]) => SE_BLOOM[b][1] !== 'field')) se.tree = 'green';
  if (se.bloom && SE_BLOOM[se.bloom][1] !== 'field') se.tree = SE_BLOOM[se.bloom][1];

  // The rainy season: rain most days, or a warm month's downpours.
  if (
    !se.snow &&
    t > 2 &&
    ((w.wet[i] >= 15 && w.mm[i] >= 100) || (w.wet[i] >= 9 && w.mm[i] >= 170 && t >= 20))
  )
    se.falls = 'rain';
  else if (se.snow) se.falls = 'snow';
  se.heat = !own.cool && w.hi[i] >= 36 && w.wet[i] <= 5;
  // Northern (or southern) lights: under the ring they dance in, while the days are short.
  se.aurora = Math.abs(lat) >= 63 && light.hours <= 8;

  const names = [
    light.sun === 'polar' && 'Polar night',
    light.sun === 'midnight' && 'Midnight sun',
    se.bloom && SE_BLOOM[se.bloom][0],
    se.snow === 2 && 'Snow',
    se.tree === 'gold' && 'Autumn leaves',
    se.snow === 1 && 'Some snow',
    light.sun === 'short' && 'Short days',
    se.heat && (w.rh[i] < 50 ? 'Dry heat' : 'Great heat'),
    se.falls === 'rain' && 'Often rainy',
    light.sun === 'long' && 'Long light',
  ];
  se.word = names.find(Boolean) || '';
  return se;
}
