// "Pack for this trip": one list made from where and when you go, so packing stops being a guess.
// Packing is the part of a trip most people find hard (65% in a OnePoll survey of 2,000
// Americans), overpacking is the mistake seasoned travellers repeat most (38%, Global Rescue
// 2026), and weather is the top reason people buy clothes once they are there (50%). So:
//   - the usual weather in each city for the trip's own month (data/climate.json, NASA POWER;
//     rain days from the nearest NOAA GHCN-Daily rain gauge where there is one)
//   - what that weather asks for, with the cities it applies to
//   - clothes counted for at most a week, washed once, never one outfit per day
//   - what the trip's own places ask for (temples, trails, beaches) and the cities' own notes
// Ticks are kept with the plan (S.checklist, ids start "pk-"). Opens from the Ready to go row.
// "Today" shows the day's usual weather from the same data.

const PK_MONTH = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const PK_WEEK = 7; // clothes for a week at most; past that, wash
let pkPickMonth = 0; // month picked in the sheet when the plan has no dates yet

// Each city of the trip with the months its days fall in (1-12), from the start date.
function pkStops() {
  const out = new Map(),
    first = S.startDate ? new Date(S.startDate + 'T12:00:00Z') : null;
  rdDayList().forEach((d, i) => {
    if (d.to) return;
    const c = d.city;
    if (!out.has(c.id)) out.set(c.id, { c, months: new Set(), days: 0 });
    const s = out.get(c.id);
    s.days++;
    if (first) {
      const t = new Date(first);
      t.setUTCDate(t.getUTCDate() + i);
      s.months.add(t.getUTCMonth() + 1);
    } else if (pkPickMonth) s.months.add(pkPickMonth);
  });
  return [...out.values()];
}

// The usual weather for a city over some months: the warmest high, coolest low, wettest month.
function pkWeather(c, months) {
  const w = c.climate;
  if (!w || !months.size) return null;
  const ms = [...months].map((m) => m - 1);
  const pick = (k, f) => f(...ms.map((m) => w[k][m]));
  return {
    hi: pick('hi', Math.max),
    lo: pick('lo', Math.min),
    coolHi: pick('hi', Math.min),
    wet: pick('wet', Math.max),
    rh: w.rh ? pick('rh', Math.max) : 0,
    months: ms,
  };
}

// Sun, cloud, rain or snow for a tile. Rain days are weather-service days with 1 mm or more
// (about 8 a month in London, 12 in Tokyo's rainy season, 19 in Bangkok's September).
function pkSky(w) {
  if (w.lo <= 0 && w.wet >= 5) return ['snow', 'Snow likely'];
  if (w.wet >= 12) return ['umbrella', 'Rain often'];
  if (w.hi >= 24 && w.wet < 8) return ['sun', 'Mostly dry'];
  if (w.wet >= 8) return ['umbrella', 'Some rain'];
  return ['cloud', 'Mostly dry'];
}

// Weather the item answers, for the cities it answers it in.
const PK_RULES = [
  ['hot', 'shirt', 'Light, airy clothes', (w) => w.hi >= 28],
  ['sticky', 'drop', 'Quick-dry tops', (w) => w.hi >= 28 && w.rh >= 70],
  ['sunhat', 'sun', 'Sun hat and sunglasses', (w) => w.hi >= 26],
  ['sunscreen', 'sun', 'Sunscreen', (w) => w.hi >= 22],
  ['bottle', 'cup', 'Refillable bottle', (w) => w.hi >= 26],
  ['evening', 'shirt', 'A light jacket for evenings', (w) => w.lo <= 15 && w.lo > 5 && w.hi >= 15],
  ['layers', 'shirt', 'Layers to take off by noon', (w) => w.hi - w.lo >= 12],
  ['jumper', 'shirt', 'A warm jumper', (w) => w.coolHi <= 17 && w.coolHi > 9],
  ['coat', 'shirt', 'A warm coat', (w) => w.coolHi <= 9],
  ['woolly', 'shirt', 'Hat, gloves and scarf', (w) => w.lo <= 2],
  ['thermals', 'shirt', 'A thermal layer', (w) => w.coolHi <= 2],
  ['umbrella', 'umbrella', 'Folding umbrella', (w) => w.wet >= 7],
  ['rainjacket', 'umbrella', 'Rain jacket', (w) => w.wet >= 12 || (w.wet >= 8 && w.coolHi <= 15)],
  ['dryshoes', 'walk', 'Shoes that dry fast', (w) => w.wet >= 14],
  ['grip', 'walk', 'Shoes with grip for ice', (w) => w.lo <= -2],
];
// City notes already covered by a weather row above, so the list never says it twice.
const PK_SAME =
  /^(reef-safe )?sunscreen|^sun (hat|protection)|^layers$|^warm layers$|^rain (jacket|gear)$|^waterproof|^light clothes|^sunglasses$|^water$|^lots of water/i;

// What the trip's own places ask for.
function pkPlaceRows(places) {
  const rows = [],
    names = (ps) => [...new Set(ps.map((p) => p.where))],
    // A place's own dress rule when the manners data knows its kind (a Japanese shrine asks no
    // covered shoulders; a Thai temple does), else any holy place (src/manners.js).
    wear = (p) => (p._c?.manners ? etWear(P[p.id] || p, p._c) : null),
    holy = places.filter((p) => {
      const w = wear(p);
      return w
        ? w.includes('cover') || w.includes('long')
        : (p.experienceTypes || []).includes('Spiritual');
    }),
    scarf = places.filter((p) => wear(p)?.includes('scarf')),
    trail = places.filter(
      (p) =>
        // A bakery "before hikes" is no hike.
        p.kind !== 'eat' &&
        !p.night &&
        !(p._c?.safari && !srWalk(p)) &&
        ((p.experienceTypes || []).includes('Adventure') ||
          /\b(hike|hiking|trail|trek|summit|climb)/i.test(`${p.name} ${p.summary || ''}`)),
    ),
    stairs = (p) =>
      !(p.experienceTypes || []).includes('Adventure') &&
      /\b(dome|tower|cathedral|basilica|church|belfry|minaret)\b/i.test(p.name),
    beach = places.filter(
      (p) =>
        !BC.noswim?.includes(p.id) &&
        // In the cold a beach is for looking at; a warm lagoon is still a swim.
        (p.cold ? /\blagoon/i : /\b(beach|snorkel|lagoon|swim)/i).test(
          `${p.name} ${p.summary || ''}`,
        ),
    );
  if (holy.length)
    rows.push({
      id: 'cover',
      ico: 'shirt',
      title: 'Clothes that cover shoulders and knees',
      why: names(holy),
    });
  if (scarf.length)
    rows.push({
      id: 'scarf',
      ico: 'shirt',
      title: 'A scarf to cover your hair',
      why: names(scarf),
    });
  if (trail.length)
    rows.push({
      id: 'trail',
      ico: 'walk',
      // Up a dome or a tower is stairs, not a trail.
      title: trail.every(stairs) ? 'Comfy shoes for the stairs' : 'Shoes for trails',
      why: names(trail),
    });
  if (beach.length) rows.push({ id: 'swim', ico: 'drop', title: 'Swimwear', why: names(beach) });
  return rows;
}

const PK_NOTES = 4; // city notes shown before the fold
const PK_MONTHS = [
  /\bjan(uary)?\b/i,
  /\bfeb(ruary)?\b/i,
  /\bmar(ch)?\b/i,
  /\bapr(il)?\b/i,
  /\bmay\b/i,
  /\bjune?\b/i,
  /\bjuly?\b/i,
  /\baug(ust)?\b/i,
  /\bsep(tember)?\b/i,
  /\boct(ober)?\b/i,
  /\bnov(ember)?\b/i,
  /\bdec(ember)?\b/i,
];
// A city note that names a season or months only counts when the trip is in them.
function pkInSeason(t, w) {
  const named = PK_MONTHS.map((r, i) => (r.test(t) ? i : -1)).filter((i) => i >= 0);
  if (named.length && !named.some((m) => w.months.includes(m))) return false;
  if (/\bsummer\b/i.test(t) && w.hi < 25) return false;
  if (/\bwinter\b/i.test(t) && w.coolHi > 10) return false;
  return true;
}
// The words that matter in a note, to spot the same advice worded twice.
const pkKey = (t) =>
  new Set(
    t
      .split(':')[0]
      .toLowerCase()
      .match(/[a-z]{4,}/g)
      ?.filter((x) => !/^(with|that|your|from|some|good|easy|they|them|there|this|for)$/.test(x)) ||
      [],
  );

const pkSlug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

// The whole list: { stops, clothes, groups: [[title, rows]] }.
function pkList() {
  const stops = pkStops().map((s) => ({ ...s, w: pkWeather(s.c, s.months) }));
  const total = stops.reduce((a, s) => a + s.days, 0),
    wear = Math.max(1, Math.min(total, PK_WEEK)),
    wash = total > PK_WEEK + 1;
  const cold = stops.some((s) => s.w && s.w.coolHi <= 12);
  const clothes = [
    ['tops', wear, 'Tops'],
    ['bottoms', Math.max(1, Math.ceil(wear / 3)), cold ? 'Trousers' : 'Bottoms'],
    ['under', wear, 'Underwear'],
    ['socks', wear, 'Socks'],
    ['sleep', 1, 'Something to sleep in'],
  ];
  const weather = [];
  const dated = stops.filter((s) => s.w);
  for (const [id, ico, title, test] of PK_RULES) {
    const where = dated.filter((s) => test(s.w)).map((s) => s.c.name);
    if (where.length)
      weather.push({ id, ico, title, why: where.length < dated.length ? where : [] });
  }
  const has = new Set(weather.map((r) => r.id));
  // A rain jacket covers an umbrella in the same cities; a coat covers a jumper.
  if (has.has('rainjacket') && has.has('umbrella'))
    weather.splice(
      weather.findIndex((r) => r.id === 'umbrella'),
      1,
    );
  if (has.has('coat') && has.has('jumper'))
    weather.splice(
      weather.findIndex((r) => r.id === 'jumper'),
      1,
    );
  const places = rdDayList().flatMap((d) =>
    (d.items || []).map((p) => ({
      ...p,
      where: d.city.name,
      _c: d.city,
      cold: stops.find((s) => s.c === d.city)?.w?.hi <= 8,
    })),
  );
  const theirs = pkPlaceRows(places).map((r) =>
    r.why.length >= stops.length ? { ...r, why: [] } : r,
  );
  const notes = [];
  for (const s of stops)
    for (const raw of s.c.guide?.pack || []) {
      if (dated.length && PK_SAME.test(raw)) continue;
      if (s.w && !pkInSeason(raw, s.w)) continue;
      const t = raw
        .replace(/^in (summer|winter)\s*:\s*/i, '')
        .replace(/^./, (x) => x.toUpperCase());
      const k = pkKey(t),
        same = notes.find(
          (n) => [...k].every((x) => n.k.has(x)) || [...n.k].every((x) => k.has(x)),
        );
      if (same) {
        if (!same.why.includes(s.c.name)) same.why.push(s.c.name);
        if (t.length < same.title.length) same.title = t;
      } else notes.push({ id: 'n-' + pkSlug(t), ico: 'bag', title: t, why: [s.c.name], k });
    }
  // The shortest few city notes stay in the list; the rest wait in a fold.
  notes.sort((a, b) => b.why.length - a.why.length || a.title.length - b.title.length);
  const local = notes.map(({ k, ...r }) => ({
    ...r,
    why: r.why.length < stops.length ? r.why : [],
  }));
  // Safari camps on the trip: bag, colours, binoculars (src/safari.js).
  theirs.push(...srPackRows(stops), ...swPackRows(stops));
  const mine = [...theirs, ...local],
    keep = Math.max(theirs.length, PK_NOTES);
  const always = [
    { id: 'shoes', ico: 'walk', title: 'Shoes you have already walked in', why: [] },
    { id: 'charger', ico: 'phone', title: 'Charger, and a power bank for carry-on', why: [] },
  ];
  // Flying abroad: what a late bag can't take from you, and what finds it (src/delay.js).
  const first = C[S.trip[0]];
  if (first && typeof enHome === 'function' && first.country !== enHome())
    always.push(
      {
        id: 'carryon',
        ico: 'health',
        title: 'In your hand bag: medicines, one change, papers',
        why: [],
      },
      { id: 'bagphoto', ico: 'camera', title: 'A photo of your bag, your name inside', why: [] },
    );
  // The plug adapter, when a country on the trip needs one (src/connect.js).
  const adapter = cnPackRow();
  if (adapter) always.push(adapter);
  // The driving licence and IDP, for a trip city where a car helps (src/drive.js).
  const drive = typeof dvPackRow === 'function' ? dvPackRow() : null;
  if (drive) always.push(drive);
  // A boat that rocks or a bendy road on the trip (src/ride.js).
  const ride = typeof rsPackRow === 'function' ? rsPackRow() : null;
  if (ride) always.push(ride);
  // A doctor's note and prescription copies, when a medicine needs them there (src/meds.js).
  const meds = typeof mdPackRow === 'function' ? mdPackRow() : null;
  if (meds) always.push(meds);
  // Earplugs and an eye mask, for early light or loud nights on the trip (src/sleep.js).
  const sleep = typeof slPackRow === 'function' ? slPackRow() : null;
  if (sleep) always.push(sleep);
  // Wash sheets and a bag, when the trip has a wash day (src/wash.js).
  const washKit = typeof cwPackRow === 'function' ? cwPackRow() : null;
  if (washKit) always.push(washKit);
  // Repellent, long sleeves for dusk, a tick remover (src/bugs.js).
  if (typeof bbPackRows === 'function') always.push(...bbPackRows());
  // Mineral sunscreen where the common kind is banned (src/beach.js).
  const reef = typeof bcPackRow === 'function' ? bcPackRow() : null;
  if (reef) always.push(reef);
  // N95 or KN95 masks where the trip's dates meet a smoky season (src/air.js).
  if (typeof aqPackRows === 'function') always.push(...aqPackRows());
  // Hay fever tablets when the trip meets a pollen season (src/pollen.js).
  if (typeof poPackRows === 'function') always.push(...poPackRows());
  // Rehydration salts and hand gel where the water needs care (src/tummy.js).
  if (typeof tmPackRows === 'function') always.push(...tmPackRows());
  // Bear spray in grizzly country, bought there (src/wild.js).
  if (typeof wdPackRows === 'function') always.push(...wdPackRows());
  // Kids along (src/kids.js): snacks, a spare set, something new for the plane.
  if (typeof kdPackRows === 'function') always.push(...kdPackRows());
  // Older parents or slower walkers (src/gentle.js): worn-in shoes, a cushion for long rides.
  if (typeof gnPackRows === 'function') always.push(...gnPackRows());
  // A wheelchair (src/chair.js): proof for tickets, tools, its charger.
  always.push(...whPackRows());
  // Here for work (src/busy.js).
  always.push(...bzPackRows());
  // A wedding (src/bigday.js).
  always.push(...wgPackRows());
  return {
    stops,
    dated: dated.length > 0,
    total,
    wear,
    wash,
    clothes,
    groups: [
      ['For the weather', weather],
      ['For your places', mine.slice(0, keep), mine.slice(keep)],
      ['Every trip', always],
    ].filter(([, rows]) => rows.length),
  };
}

const pkTicked = (id) => S.checklist.includes('pk-' + id);
function pkCount() {
  const l = pkList(),
    ids = [
      ...l.clothes.map(([id]) => id),
      ...l.groups.flatMap(([, rows]) => rows.map((r) => r.id)),
    ];
  return { done: ids.filter(pkTicked).length, all: ids.length, l };
}

// The Ready to go row's short line: "Warm, some rain · 5 of 14 packed".
function pkShort() {
  const { done, all, l } = pkCount();
  if (!l.dated || !S.startDate) return done ? `${done} of ${all} packed` : 'A list for this trip';
  const hi = Math.max(...l.stops.filter((s) => s.w).map((s) => s.w.hi)),
    lo = Math.min(...l.stops.filter((s) => s.w).map((s) => s.w.lo));
  return `${lo}–${hi}° · ${done} of ${all} packed`;
}
const pkDone = () => {
  const { done, all } = pkCount();
  return all > 0 && done === all;
};

function pkTile(s) {
  if (!s.w)
    return `<li class="pk-tile none"><span class="pk-city">${esc(s.c.name)}</span>${icon('cloud')}<small>No weather yet</small></li>`;
  const [ico, say] = pkSky(s.w),
    when = [...s.months]
      .sort((a, b) => a - b)
      .map((m) => PK_MONTH[m - 1])
      .join('–');
  return `<li class="pk-tile sky-${ico}"><span class="pk-city">${esc(s.c.name)}</span><span class="pk-sky" role="img" aria-label="${say}">${icon(ico)}</span><span class="pk-temp" aria-label="Highs about ${s.w.hi}°C, lows about ${s.w.lo}°C"><b>${s.w.hi}°</b><small>${s.w.lo}°</small></span><span class="pk-rain" aria-label="Rain on about ${s.w.wet} days a month">${icon('drop')}${s.w.wet} day${s.w.wet === 1 ? '' : 's'}</span><small class="pk-when">${when}</small></li>`;
}

function pkRow(r) {
  const on = pkTicked(r.id);
  return `<li class="pk-row${on ? ' done' : ''}"><label><input type="checkbox" data-checklist="pk-${r.id}" ${on ? 'checked' : ''}><span class="pk-box" aria-hidden="true">${icon('check')}</span><span class="pk-ico">${icon(r.ico)}</span><span class="pk-what">${esc(r.title)}${r.why.length ? `<small>${esc(listNames(r.why.slice(0, 3)))}${r.why.length > 3 ? ' +' + (r.why.length - 3) : ''}</small>` : ''}</span></label></li>`;
}

function pkSheet() {
  const l = pkList();
  const months = S.startDate
    ? ''
    : `<div class="pk-months" role="group" aria-label="Month you go">${PK_MONTH.map((m, i) => `<button type="button" data-action="pk-month" data-id="${i + 1}" aria-pressed="${pkPickMonth === i + 1}"${pkPickMonth === i + 1 ? ' class="on"' : ''}>${m}</button>`).join('')}</div>`;
  const clothes = `<section class="pk-group"><h3>${icon('shirt')}Clothes for ${l.wear} day${l.wear > 1 ? 's' : ''}${l.wash ? `<small>${esc((typeof cwPackWhen === 'function' && cwPackWhen()) || 'then wash once')}</small>` : ''}</h3><ul class="pk-clothes">${l.clothes
    .map(([id, n, t]) => {
      const on = pkTicked(id);
      return `<li class="${on ? 'done' : ''}"><label><input type="checkbox" data-checklist="pk-${id}" ${on ? 'checked' : ''}><b>${n}</b><span>${esc(t)}</span></label></li>`;
    })
    .join('')}</ul></section>`;
  const groups = l.groups
    .map(
      ([t, rows, more = []]) =>
        `<section class="pk-group"><h3>${esc(t)}</h3><ul class="pk-rows">${rows.map(pkRow).join('')}</ul>${more.length ? `<details class="pk-more"><summary>${more.length} more idea${more.length > 1 ? 's' : ''}${icon('down')}</summary><ul class="pk-rows">${more.map(pkRow).join('')}</ul></details>` : ''}</section>`,
    )
    .join('');
  return `<div class="pk-sheet"><h2>Pack for this trip</h2>${months}<ul class="pk-tiles" aria-label="Usual weather">${l.stops.map(pkTile).join('')}</ul>${clothes}${groups}<p class="pk-tip">${icon('bag')}Lay it all out, then put a third back.</p><p class="pk-foot">Usual weather, not a forecast · <a href="https://power.larc.nasa.gov/" target="_blank" rel="noopener">NASA POWER</a> · rain days from <a href="https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily" target="_blank" rel="noopener">NOAA</a> weather stations</p></div>`;
}

function pkOpen() {
  if (!S.trip.length) return;
  if (!S.startDate && !pkPickMonth) pkPickMonth = new Date().getMonth() + 1;
  showModal(pkSheet(), 'Pack for this trip');
}
function pkRedraw() {
  const s = $('.pk-sheet');
  if (s) s.outerHTML = pkSheet();
}

// Today: the city's usual weather for this month, one quiet line.
function pkTodayHtml(c, dateStr) {
  const w = c?.climate;
  if (!w) return '';
  const m = Number(dateStr.slice(5, 7)) - 1,
    day = { hi: w.hi[m], lo: w.lo[m], coolHi: w.hi[m], wet: w.wet[m], rh: w.rh?.[m] || 0 },
    [ico, say] = pkSky(day);
  return `<p class="rd-line pk-today">${icon(ico)}<span>Usually <b>${day.hi}°</b> / ${day.lo}°${day.wet >= 8 ? ` · ${esc(say.toLowerCase())}` : ''}</span></p>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="pk-"]');
  if (!b) return;
  if (b.dataset.action === 'pk-open') pkOpen();
  else if (b.dataset.action === 'pk-month') {
    pkPickMonth = Number(b.dataset.id);
    pkRedraw();
  }
});
// Ticks inside the sheet: the shared checklist handler saves them; this marks the row.
document.addEventListener('change', (e) => {
  const x = e.target.closest('.pk-sheet input[data-checklist]');
  if (!x) return;
  x.closest('li')?.classList.toggle('done', x.checked);
  const short = $('#rd-rows [data-keep="rd-pack"] .rd-short');
  if (short) short.textContent = pkShort();
});
