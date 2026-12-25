// When things open: "will anywhere feed us at 4 pm?" Lunch in Madrid is at 2 and dinner at 9;
// in Kyoto many restaurants shut 3–5 pm; in Melbourne cafés close mid-afternoon; small shops in
// southern Europe close for the afternoon. Turning up hungry to a shut door is a small stress
// that comes back every day of a trip.
//
// - Practical tab (Food and people): "When things open". A drawn two-lane road of the day from
//   6 am to midnight: the meals lane and the shops lane, open stretches filled, with a mark at
//   the hour it is there now. Tiles for breakfast, lunch, dinner and shops; when kitchens close
//   between lunch and dinner, what's open in between; one country line.
// - Today: before lunch ends where kitchens close after it, "Lunch by 3:30 pm" leads; in the
//   evening where dinner runs late or early, "Dinner from 9 pm" or "Kitchens close by 9 pm"
//   leads; otherwise the day's hours wait in More.
//
// Data: data/hours.json countries{name:{b,l,d:[from,to], k?, s:[open,close], g?, mid?, note?}}
// in decimal hours (24 = midnight), built in as const HOURS (small, late only).

const OH = typeof HOURS !== 'undefined' ? HOURS : { countries: {} };
const ohInfo = (c) => (c ? OH.countries[c.country] || null : null);

// "9 am", "3:30 pm", "noon", "midnight".
function ohClock(h, ampm = true) {
  const m = Math.round(h * 60),
    hh = Math.floor(m / 60) % 24,
    mm = m % 60;
  if (!mm && hh === 0) return 'midnight';
  if (!mm && hh === 12) return 'noon';
  return `${hh % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''}${ampm ? (hh < 12 ? ' am' : ' pm') : ''}`;
}
// "1–3:30 pm", "11:30 am–2 pm", "9 pm–midnight".
function ohRange([a, b]) {
  const pm = (h) => Math.floor(h) % 24 >= 12;
  const word = (h) => /noon|midnight/.test(ohClock(h));
  if (!word(a) && !word(b) && pm(a) === pm(b)) return `${ohClock(a, false)}–${ohClock(b)}`;
  return `${ohClock(a)}–${ohClock(b)}`;
}
const ohShops = (x) =>
  x.g ? `${ohRange([x.s[0], x.g[0]])}, ${ohRange([x.g[1], x.s[1]])}` : ohRange(x.s);
const ohLate = (x) => x.d[0] >= 20.5;
const ohEarly = (x) => x.d[1] <= 21;

// The day as a two-lane road, 6 am to midnight: meals above the dashes, shops below.
function ohRoad(c, x) {
  const X = (h) => 4 + (Math.min(24, Math.max(6, h)) - 6) * 17.33;
  const seg = (r, y, cls) =>
    r[1] > 6 && r[0] < 24
      ? `<rect class="${cls}" x="${X(r[0]).toFixed(1)}" y="${y}" width="${(X(r[1]) - X(r[0])).toFixed(1)}" height="14" rx="7"/>`
      : '';
  const shops = x.g
    ? [
        [x.s[0], x.g[0]],
        [x.g[1], x.s[1]],
      ]
    : [x.s];
  const ticks = [6, 9, 12, 15, 18, 21, 24]
    .map(
      (h) =>
        `<text x="${X(h).toFixed(1)}" y="64" text-anchor="${h === 6 ? 'start' : h === 24 ? 'end' : 'middle'}">${h === 12 ? 'noon' : h === 24 ? '12' : h % 12}</text>`,
    )
    .join('');
  let now = '';
  if (c.tz && typeof slMins === 'function') {
    const h = slMins(c, Date.now()) / 60;
    if (h >= 6)
      now = `<path class="oh-now" d="M${X(h).toFixed(1)} 2v46"/><circle class="oh-nowdot" cx="${X(h).toFixed(1)}" cy="2" r="2.6"/>`;
  }
  return `<div class="oh-road"><span class="oh-lanes" aria-hidden="true">${icon('food')}${icon('bag')}</span><svg viewBox="0 0 320 68" role="img" aria-label="Meals ${esc([x.b, x.l, x.d].map(ohRange).join(', '))}; shops ${esc(ohShops(x))}"><rect class="oh-tar" x="0" y="4" width="320" height="44" rx="12"/><path class="oh-dash" d="M10 26h300"/>${[x.b, x.l, x.d].map((r) => seg(r, 8, 'oh-eat')).join('')}${shops.map((r) => seg(r, 30, 'oh-shop')).join('')}${now}${ticks}</svg></div>`;
}

function ohTile(ico, title, note, warn) {
  return `<li class="oh-tile${warn ? ' oh-tw' : ''}">${icon(ico)}<b>${esc(title)}</b><small>${esc(note)}</small></li>`;
}

function hoursHtml(c) {
  const x = ohInfo(c);
  if (!x) return '';
  const tiles = [
    ohTile('cup', 'Breakfast', ohRange(x.b)),
    ohTile('food', 'Lunch', ohRange(x.l), x.k),
    ohTile('moon', 'Dinner', ohRange(x.d), ohLate(x) || ohEarly(x)),
    ohTile('bag', 'Shops', ohShops(x), Boolean(x.g)),
  ].join('');
  const gap = x.k
    ? `<p class="oh-line oh-gap">${icon('clock')}<span><b>Kitchens close ${esc(ohRange([x.l[1], x.d[0]]))}</b>${x.mid ? `<small>${esc(x.mid)}</small>` : ''}</span></p>`
    : '';
  const tip = ohLate(x)
    ? 'Dinner runs late here: a snack at 6 helps.'
    : ohEarly(x)
      ? 'Kitchens close early: sit down by 8.'
      : '';
  const lines = [tip, x.note]
    .filter(Boolean)
    .map((t) => `<p class="oh-line">${icon('info')}<span>${esc(t)}</span></p>`)
    .join('');
  return `<section class="ohcard" id="qg-hours" aria-labelledby="oh-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('clock')}</span><div><h3 id="oh-h-${c.id}">When things open</h3><p>Meals and shops in ${esc(c.country)}</p></div></header>${ohRoad(c, x)}<ul class="oh-tiles">${tiles}</ul>${gap}${lines}<p class="mv-fine">Usual hours; places vary. Checked ${esc(OH.checked || 'Dec 2026')}</p></section>`;
}

function ohFact(c) {
  const x = ohInfo(c);
  if (!x) return '';
  return prLines(`Lunch ${ohRange(x.l)}`, `Dinner ${ohRange(x.d)}`);
}

// Today: the meal that matters at this hour there. { lead, html }.
function ohToday(c) {
  const x = ohInfo(c);
  // The camp's kitchen, not the town's (src/safari.js).
  if (!x || c.safari) return { lead: false, html: '' };
  const h =
    typeof slMins === 'function' && c.tz ? slMins(c, Date.now()) / 60 : new Date().getHours();
  const line = (b, s) =>
    `<div class="rd-line tp-today oh-today">${icon('food')}<span><b>${esc(b)}</b><small>${esc(s)}</small></span></div>`;
  const shops = x.g && h < x.g[0] ? ` · small shops shut ${ohRange(x.g)}` : '';
  if (x.k && h >= x.l[0] - 1.5 && h < x.l[1])
    return {
      lead: true,
      html: line(
        `Lunch by ${ohClock(x.l[1] - 0.5)}`,
        `Kitchens close ${ohRange([x.l[1], x.d[0]])}${x.mid ? ` · ${x.mid.replace(/^In between: /, '')}` : ''}${shops}`,
      ),
    };
  if (h >= 16 && h < x.d[1] && (ohLate(x) || ohEarly(x)))
    return {
      lead: true,
      html: ohLate(x)
        ? line(`Dinner from ${ohClock(x.d[0])}`, 'A snack now keeps you going')
        : line(`Kitchens close by ${ohClock(x.d[1])}`, `Sit down by ${ohClock(x.d[1] - 1)}`),
    };
  return {
    lead: false,
    html: line(`Lunch ${ohRange(x.l)}`, `Dinner ${ohRange(x.d)}${shops}`),
  };
}
