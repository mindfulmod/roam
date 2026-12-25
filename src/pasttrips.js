// Trips you took before the app: put on in a few taps, then something to look back on.
//   - The sheet (ptOpen, any [data-action="pt-add"]) takes a line of plain words, "Rome and
//     Florence, summer 2019", or taps on pictures and a year. A year alone is enough. A list
//     pasted in goes on a trip a line, and lines it could not read wait to be finished.
//   - They live in S.past beside the ones picked by days on the calendar. A trip whose days are
//     not known carries `rough`: 'year', a season, or 'month'; `from` and `to` are then the first
//     and last day it could have been, for sorting only, and are never shown as its days.
//   - "All" on the calendar (#/calendar/all) is every trip you took: the map filling in year by
//     year, and each one's ticket. Logged trips lead to their story; one put on by hand opens a
//     page of its own (ptSheet): a few photos picked by hand, the places you loved, one word.
//   - Links from elsewhere: a city you have been to says when, home remembers a trip from this
//     time of year, your own profile carries the map. Only you see any of it; the counts
//     describe your travels and are compared with nobody's.
const PT_PHOTOS = 6,
  PT_PLACES = 12,
  PT_FIRST = 1950;
// Seasons in months, as people at home say them: turned round south of the equator. Winter is the
// January and February of its year, so every trip sits inside one year.
const PT_SOUTH =
  /^(Australia\/|Pacific\/(Auckland|Chatham|Apia|Fiji|Tongatapu)|Africa\/(Johannesburg|Harare|Maputo|Windhoek|Gaborone|Maseru|Mbabane)|America\/(Argentina|Buenos_Aires|Santiago|Montevideo|Asuncion|Sao_Paulo))/;
const ptSeasons = (() => {
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    /* no zone: north */
  }
  return PT_SOUTH.test(zone)
    ? { summer: [1, 2], autumn: [3, 5], winter: [6, 8], spring: [9, 11] }
    : { winter: [1, 2], spring: [3, 5], summer: [6, 8], autumn: [9, 11] };
})();
const PT_ALIAS = {
  'new york': 'new-york',
  nyc: 'new-york',
  la: 'los-angeles',
  sf: 'san-francisco',
  vegas: 'las-vegas',
  dc: 'washington-dc',
  washington: 'washington-dc',
  rio: 'rio-de-janeiro',
  kl: 'kuala-lumpur',
  saigon: 'ho-chi-minh-city',
};

// ---------------------------------------------------------------- when it was
const ptCap = (s) => s[0].toUpperCase() + s.slice(1);
// "Summer 2019", "May 2019", "2019", or the days themselves.
function ptLabel(p) {
  const y = p.from.slice(0, 4);
  if (p.rough === 'year') return y;
  if (p.rough === 'month') return `${MONTHS_LONG[Number(p.from.slice(5, 7)) - 1]} ${y}`;
  return p.rough ? `${ptCap(p.rough)} ${y}` : tpRange(p.from, p.to);
}
// The same, short enough for a stamp or a stub.
const ptShort = (p) =>
  p.rough && p.rough !== 'month' ? ptLabel(p) : stDate(p.from, { month: 'short', year: 'numeric' });
// A year and a part of it ('year', a season, or a month's number) as { from, to, rough }, or null
// when it has not come yet. One still under way ends today.
function ptSpan(y, part = 'year', today = tlToday()) {
  const [a, b] = part === 'year' ? [1, 12] : ptSeasons[part] || [Number(part), Number(part)],
    from = clIso(y, a, 1),
    to = clIso(y, b, clLen(y, b));
  if (!(y >= PT_FIRST) || !(a >= 1 && a <= 12) || from > today) return null;
  return {
    from,
    to: to > today ? today : to,
    rough: ptSeasons[part] || part === 'year' ? part : 'month',
  };
}
const ptPart = (w) =>
  !w ? '' : w.rough === 'month' ? String(Number(w.from.slice(5, 7))) : w.rough || '';

// ---------------------------------------------------------------- reading a line
let ptNameList = null;
// Every way to write a city, longest first: its whole name, then each part of it.
function ptNames() {
  if (ptNameList) return ptNameList;
  const m = new Map(),
    add = (t, id) => {
      const k = plain(t || '');
      if (k.length > 1 && !m.has(k)) m.set(k, id);
    },
    order = pickOrder();
  for (const c of order) add(c.name, c.id);
  for (const [k, id] of Object.entries(PT_ALIAS)) if (validCity(id)) add(k, id);
  for (const c of order) for (const t of c.name.split(/ · | & |, | \(|\)/)) add(t, c.id);
  return (ptNameList = [...m].sort((a, b) => b[0].length - a[0].length));
}
let ptLandList = null;
function ptLands() {
  return (ptLandList ||= [
    ...new Map([
      ...CITIES.map((c) => [plain(c.country), c.country]),
      ...Object.entries(ASK_COUNTRY).filter(([k]) => k !== 'us'),
    ]),
  ].sort((a, b) => b[0].length - a[0].length));
}
const PT_FILL =
  /\b(last|this|early|late|mid|end|start|beginning|middle|days?|nights?|weeks?|couple|few|stayed|visited|went|again|then|plus|via|also|honeymoon|solo|road|roadtrip|birthday|work|business|wedding|mum|mom|dad|parents|kids|family|de|der|before|after|back|been|was)\b/g;
const PT_SEASON = 'spring|summer|autumn|fall|winter';
// The time in a line of plain words (already through plain()): { when, rest }. `when` is null with
// none in it, and `late` marks one that is still to come.
function ptWhenIn(text, today = tlToday()) {
  const now = Number(today.slice(0, 4)),
    mon = (w) => CF_MONTH.get(w),
    year = (y) => (y.length === 2 ? (Number(y) <= now % 100 ? 2000 : 1900) + Number(y) : Number(y)),
    season = (w) => (w === 'fall' ? 'autumn' : w),
    Y = '((?:19|20)\\d\\d)',
    D = '(\\d{1,2})(?:st|nd|rd|th)?',
    M = `(${CF_M})`,
    exact = (y, m1, d1, m2, d2) => {
      const from = cfIso(y, m1, d1);
      let to = cfIso(y, m2, d2);
      // "28 December to 4 January 2020": the year is the one it ended in.
      if (from && to && to < from) {
        const was = cfIso(y - 1, m1, d1);
        return was && was <= today ? { from: was, to } : null;
      }
      return from && to ? { from, to } : null;
    };
  const rules = [
    [
      `${Y} (\\d\\d) (\\d\\d)(?: (?:to )?${Y} (\\d\\d) (\\d\\d))?`,
      (m) => {
        const a = cfIso(+m[1], +m[2], +m[3]),
          b = m[4] ? cfIso(+m[4], +m[5], +m[6]) : a;
        return a && b && a <= b ? { from: a, to: b } : null;
      },
    ],
    [
      `${D} (?:of )?${M} (?:to )?${D} (?:of )?${M} ${Y}`,
      (m) => exact(+m[5], mon(m[2]), +m[1], mon(m[4]), +m[3]),
    ],
    [`${M} ${D} (?:to )?${M} ${D} ${Y}`, (m) => exact(+m[5], mon(m[1]), +m[2], mon(m[3]), +m[4])],
    [
      `${D} (?:to )?${D} (?:of )?${M} ${Y}`,
      (m) => exact(+m[4], mon(m[3]), +m[1], mon(m[3]), +m[2]),
    ],
    [`${M} ${D} (?:to )?${D} ${Y}`, (m) => exact(+m[4], mon(m[1]), +m[2], mon(m[1]), +m[3])],
    [`${D} (?:of )?${M} ${Y}`, (m) => exact(+m[3], mon(m[2]), +m[1], mon(m[2]), +m[1])],
    [`${M} ${D} ${Y}`, (m) => exact(+m[3], mon(m[1]), +m[2], mon(m[1]), +m[2])],
    // Winter 2018/19 is the one that ended in 2019.
    [`winter (?:of )?${Y} (\\d\\d(?:\\d\\d)?)`, (m) => ptSpan(year(m[2]), 'winter', today)],
    [`(${PT_SEASON}) (?:of |in )?${Y}`, (m) => ptSpan(+m[2], season(m[1]), today)],
    [`${Y} (${PT_SEASON})`, (m) => ptSpan(+m[1], season(m[2]), today)],
    [`(?:christmas|xmas) (?:of |in )?${Y}`, (m) => ptSpan(+m[1], '12', today)],
    [`new years? (?:eve )?(?:of |in )?${Y}`, (m) => ptSpan(+m[1], '1', today)],
    [`easter (?:of |in )?${Y}`, (m) => ptSpan(+m[1], '4', today)],
    [`${M} (?:of |in )?${Y}`, (m) => ptSpan(+m[2], String(mon(m[1])), today)],
    [`${Y} ${M}`, (m) => ptSpan(+m[1], String(mon(m[2])), today)],
    [
      `(last|this) (${PT_SEASON})`,
      (m) => {
        const s = season(m[2]),
          y = ptSpan(now, s, today);
        // Last summer, said in December, was this year's; said in July, the one before.
        return m[1] === 'last' && !(y && y.to < today) ? ptSpan(now - 1, s, today) : y;
      },
    ],
    [
      `last ${M}`,
      (m) => {
        const y = ptSpan(now, String(mon(m[1])), today);
        return y && y.to < today ? y : ptSpan(now - 1, String(mon(m[1])), today);
      },
    ],
    ['last year', () => ptSpan(now - 1, 'year', today)],
    ['this year', () => ptSpan(now, 'year', today)],
    [Y, (m) => ptSpan(+m[1], 'year', today)],
    [`(${PT_SEASON}) (\\d\\d)`, (m) => ptSpan(year(m[2]), season(m[1]), today)],
    [`${M} (\\d\\d)`, (m) => ptSpan(year(m[2]), String(mon(m[1])), today)],
  ];
  for (const [re, f] of rules) {
    const m = new RegExp(` ${re}(?= )`).exec(text);
    if (!m) continue;
    const when = f(m),
      ok = when && when.to <= today && when.from >= PT_FIRST + '-01-01';
    return {
      when: ok ? { rough: '', ...when } : null,
      late: !ok,
      rest: text.slice(0, m.index + 1) + ' ' + text.slice(m.index + m[0].length),
    };
  }
  return { when: null, late: false, rest: text };
}
// "Rome and Florence, summer 2019": { ids, land, when, late, rest }. Cities in the order written;
// `land` a country named with none of its cities; `rest` what could not be placed.
function ptRead(line) {
  let t = ` ${plain(line)} `;
  const at = [],
    take = (list, f) => {
      for (const [k, v] of list) {
        const w = ` ${k} `;
        for (let i; (i = t.indexOf(w)) >= 0; ) {
          f(v, i);
          // Same length, so the places of the rest still tell their order.
          t = t.slice(0, i + 1) + '.'.repeat(k.length) + t.slice(i + 1 + k.length);
        }
      }
    };
  take(ptNames(), (id, i) => at.push([i, id]));
  let land = '';
  take(ptLands(), (v) => (land ||= v));
  const ids = [...new Set(at.sort((a, b) => a[0] - b[0]).map((x) => x[1]))].slice(0, 12),
    { when, late, rest } = ptWhenIn(` ${t.replace(/\.+/g, ' ').replace(/\s+/g, ' ').trim()} `);
  if (ids.some((id) => C[id].country === land)) land = '';
  return {
    ids,
    land,
    when,
    late,
    rest: rest.replace(PT_FILL, ' ').replace(ASK_FILL, ' ').replace(/\s+/g, ' ').trim(),
  };
}

// ---------------------------------------------------------------- putting them on
// The open sheet: { ids, when, edit, done: ids put on since it opened, left: lines to finish }.
let ptNow = null;
function ptOpen(edit = '') {
  const p = S.past.find((x) => x.id === edit);
  ptNow = {
    ids: p ? [...p.cities] : [],
    when: p ? { from: p.from, to: p.to, rough: p.rough } : null,
    edit: p ? edit : '',
    done: [],
    left: [],
  };
  const now = Number(tlToday().slice(0, 4)),
    years = Array.from({ length: 41 }, (_, i) => now - i),
    chip = (k, v, label) =>
      `<button class="chip" data-action="pt-${k}" data-id="${v}" aria-pressed="false">${label}</button>`;
  showModal(
    `<div class="modalcontent cl-sheet pt-sheet"><h2 id="modal-heading">${p ? 'Change this trip' : 'Where have you been?'}</h2><div id="pt-done" aria-live="polite"></div><div id="pt-left"></div><label class="sr-only" for="pt-q">Cities and when</label><input id="pt-q" type="text" enterkeyhint="done" placeholder="Rome and Florence, summer 2019" autocomplete="off" autocapitalize="words" spellcheck="false"><div class="pt-row hrow" id="pt-years" role="group" aria-label="Year">${years.map((y) => chip('year', y, y)).join('')}</div><div class="pt-row hrow" id="pt-parts" role="group" aria-label="Time of year" hidden>${[
      chip('part', 'year', 'Any time'),
      ...Object.keys(ptSeasons).map((s) => chip('part', s, ptCap(s))),
      ...MONTHS_LONG.map((m, i) => chip('part', i + 1, m.slice(0, 3))),
    ].join('')}</div><div id="pt-go"></div><div id="pt-found" class="cl-found"></div></div>`,
    p ? 'A trip you took' : 'Trips you took',
  );
  ptDraw();
}
// What the taps and the words in the box say together.
function ptGot() {
  const r = ptRead($('#pt-q')?.value || '');
  return {
    ...r,
    ids: [...new Set([...ptNow.ids, ...r.ids])].slice(0, 12),
    when: r.when || (r.late ? null : ptNow.when),
  };
}
// Cities to tap: what is being typed, a country's own, those near the ones picked, else the most
// loved you have not been to.
function ptOffer(g) {
  const order = pickOrder();
  if (g.rest) {
    const hit = forgive(order, g.rest, 'pick', pickCityNames, pickCityMore);
    if (hit.length || !g.ids.length) return hit.slice(0, 12);
  }
  if (g.land) return order.filter((c) => c.country === g.land).slice(0, 24);
  if (g.ids.length) {
    const last = C[g.ids.at(-1)];
    return [
      ...g.ids.map((id) => C[id]),
      ...CITIES.filter((c) => !g.ids.includes(c.id))
        .map((c) => [c, hav(last, c) * (c.country === last.country ? 0.5 : 1)])
        .sort((a, b) => a[1] - b[1])
        .slice(0, 9)
        .map((x) => x[0]),
    ];
  }
  const been = new Set(S.past.flatMap((p) => p.cities));
  return order.filter((c) => !been.has(c.id)).slice(0, 12);
}
function ptDraw() {
  if (!ptNow || !$('#pt-found')) return;
  const g = ptGot(),
    y = g.when ? g.when.from.slice(0, 4) : '',
    part = ptPart(g.when),
    list = ptOffer(g);
  $$('#pt-years .chip').forEach((b) => ptOn(b, b.dataset.id === y));
  $('#pt-parts').hidden = !y;
  $$('#pt-parts .chip').forEach((b) => {
    ptOn(b, Boolean(y) && b.dataset.id === part);
    // A part of this year that has not come yet cannot be where you were.
    b.hidden = Boolean(y) && !ptSpan(Number(y), b.dataset.id);
  });
  ptReach('#pt-years');
  ptReach('#pt-parts');
  $('#pt-done').innerHTML = ptNow.done.length
    ? `<div class="pt-stamps">${ptNow.done
        .map((id) => S.past.find((p) => p.id === id))
        .filter(Boolean)
        .map(
          (p, i) =>
            `<button data-action="pt-redo" data-id="${esc(p.id)}" aria-label="Change ${esc(clNames(p.cities))}, ${esc(ptLabel(p))}">${stStamp(C[p.cities[0]], ptShort(p), i)}</button>`,
        )
        .join('')}</div>`
    : '';
  $('#pt-left').innerHTML = ptNow.left.length
    ? `<h3>Finish these</h3><ul class="pt-left">${ptNow.left
        .map(
          (t, i) =>
            `<li><button data-action="pt-fix" data-id="${i}">${icon('pencil')}<span>${esc(t)}</span></button><button class="iconbtn" data-action="pt-drop" data-id="${i}" aria-label="Leave out ${esc(t)}">${icon('close')}</button></li>`,
        )
        .join('')}</ul>`
    : '';
  const names = g.ids.length ? clNames(g.ids) : '',
    ready = names && g.when,
    ask = g.late
      ? 'That’s still to come'
      : names
        ? `${names}: which year?`
        : g.land
          ? `Where in ${g.land}?`
          : g.when
            ? `${ptLabel(g.when)}: which city?`
            : '';
  // Already logged in the app: the same trip twice would count twice on the map.
  const logged =
    ready &&
    !ptNow.edit &&
    clMine().find(
      (t) =>
        t.src?.run &&
        t.from <= g.when.to &&
        t.to >= g.when.from &&
        g.ids.every((id) => [...t.days.values()].some((x) => x.city === id)),
    );
  $('#pt-go').innerHTML = logged
    ? `<p class="pt-ask" role="status">${icon('check')} You logged this trip, it’s on your map</p>`
    : ready
      ? `<button class="btn cl-save" data-action="pt-save">${icon('check')}<span>${esc(names)} · ${esc(ptLabel(g.when))}</span></button>`
      : ask
        ? `<p class="pt-ask" role="status">${esc(ask)}</p>`
        : ptNow.done.length
          ? `<button class="btn cl-save" data-action="pt-end">See them on your map</button>`
          : '';
  $('#pt-found').innerHTML = list.length
    ? list
        .map((c) => {
          const on = g.ids.indexOf(c.id);
          return `<button class="cl-city${on >= 0 ? ' on' : ''}" data-action="pt-city" data-id="${c.id}" aria-pressed="${on >= 0}">${photoTag(c.id, '', true, true)}<span><strong>${esc(shortName(c))}</strong><small>${esc(c.country)}</small></span>${on >= 0 ? `<b>${on + 1}</b>` : ''}</button>`;
        })
        .join('')
    : '<p class="muted">Not in the guide yet. Try the nearest city.</p>';
}
// A year or month that was typed may be far along its row: bring it into view, once.
function ptReach(sel) {
  const row = $(sel),
    b = row.querySelector('.chip.active'),
    key = b?.dataset.id || '';
  if (row.dataset.at === key) return;
  row.dataset.at = key;
  if (b) row.scrollLeft = b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2;
}
function ptOn(b, on) {
  b.classList.toggle('active', on);
  b.setAttribute('aria-pressed', String(on));
}
// A tap takes over what the words said, so the box is free for the next city.
function ptTake() {
  const g = ptGot();
  Object.assign(ptNow, { ids: g.ids, when: g.when });
  $('#pt-q').value = '';
  return g;
}
// Puts a trip in S.past and gives its id; the same cities at the same time are only there once.
function ptPut({ ids, when, edit = '' }) {
  const same = S.past.find(
    (p) =>
      p.id !== edit &&
      p.from === when.from &&
      p.rough === when.rough &&
      p.cities.join() === ids.join(),
  );
  if (same) return same.id;
  const was = S.past.find((p) => p.id === edit);
  let id = edit;
  for (let n = Date.now(); !id || (!was && S.past.some((p) => p.id === id)); n++)
    id = n.toString(36);
  const p = {
    ...(was || { places: [], photos: [], word: '' }),
    id,
    cities: ids,
    from: when.from,
    to: when.to,
    rough: when.rough,
  };
  p.places = p.places.filter((x) => ids.includes(P[x]?.cityId));
  S.past = was ? S.past.map((x) => (x.id === id ? p : x)) : [...S.past, p].slice(-CL_PAST_MAX);
  return id;
}
function ptSave() {
  const g = ptTake(),
    edit = ptNow.edit;
  if (!g.ids.length || !g.when) return ptDraw();
  const id = ptPut({ ...g, edit });
  persist();
  Object.assign(ptNow, {
    ids: [],
    when: null,
    edit: '',
    done: [...ptNow.done.filter((x) => x !== id), id],
  });
  navigator.vibrate?.(18);
  clAgain();
  if (edit && ptNow.done.length === 1 && !ptNow.left.length) return ptSheet(id);
  ptDraw();
  const box = $('#pt-done .pt-stamps');
  if (box) box.scrollLeft = box.scrollWidth;
  box?.lastElementChild?.classList.add('fresh');
  $('#pt-q').focus({ preventScroll: true });
  $('.modal')?.scrollTo({ top: 0, behavior: 'instant' });
}
// A pasted list: a trip a line. What is understood goes on, the rest waits under "Finish these".
function ptPaste(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim().slice(0, 160))
    .filter((l) => /[\p{L}\p{N}]/u.test(l))
    .slice(0, CL_PAST_MAX);
  for (const l of lines) {
    const g = ptRead(l);
    if (!g.ids.length || !g.when) {
      ptNow.left.push(l);
      continue;
    }
    const id = ptPut(g);
    if (!ptNow.done.includes(id)) ptNow.done.push(id);
    // A town that was not recognised beside one that was: said, not swallowed.
    if (g.rest || g.land) ptNow.left.push(`${ptCap(g.rest || g.land)}, ${ptLabel(g.when)}`);
  }
  persist();
  clAgain();
  ptDraw();
}

// ---------------------------------------------------------------- every trip
const ptMine = () =>
  clMine().filter((t) => t.kind === 'story' && !t.bare && (t.cities.length || t.src));
// A trip in the shape the profile's map reads: one entry for each country it touched.
const ptHistory = (trips) =>
  trips.flatMap((t) =>
    [...new Set(t.cities.map((id) => C[id].country))].map((country) => ({
      year: Number(t.from.slice(0, 4)),
      country,
      cities: t.cities.filter((id) => C[id].country === country),
    })),
  );
let ptPlaying = 0;
// The map, its years and the counts, for the calendar and your own profile.
function ptMapHtml(trips) {
  const years = [...new Set(trips.map((t) => Number(t.from.slice(0, 4))))].sort((a, b) => a - b),
    last = years.at(-1),
    many = years.length > 1;
  return `<section class="soc-mapsec pt-map" aria-label="Your map"><div id="soc-pmap" class="soc-pmap"></div>${
    many
      ? `<div class="pt-time"><button class="pt-play" data-action="pt-play" aria-label="Play your years">${icon('car')}<span>Play</span></button><label class="sr-only" for="pt-year">Travels through</label><input type="range" id="pt-year" min="0" max="${years.length - 1}" value="${years.length - 1}" step="1" aria-valuetext="${last}" data-years="${years.join()}"></div>`
      : ''
  }<p class="pt-year"><b id="pt-year-n">${last}</b><span id="pt-year-t">${ptYearText(trips, last)}</span></p><p class="soc-counts" id="pt-counts">${ptCounts(trips)}</p></section>`;
}
const ptYearText = (trips, y) =>
  trips
    .filter((t) => Number(t.from.slice(0, 4)) === y)
    .sort((a, b) => a.from.localeCompare(b.from))
    .map((t) => esc(t.cities.length ? clNames(t.cities) : t.title))
    .join(' · ');
const ptCounts = (trips) =>
  [
    new Set(trips.flatMap((t) => t.cities.map((id) => C[id].country))).size,
    new Set(trips.flatMap((t) => t.cities)).size,
    trips.length,
  ]
    .map((n, i) => `<span>${socCount(n, i)}</span>`)
    .join('') + `<small>${icon('eyeoff')} Only you</small>`;
// Draws the map once its box is on the page, and lets the slider and the car drive the years.
function ptMapReady(trips) {
  clearInterval(ptPlaying);
  if (!$('.pt-map #soc-pmap')) return;
  const draw = socProfileMap({ history: ptHistory(trips) }),
    r = $('#pt-year');
  if (!r) return;
  const years = r.dataset.years.split(',').map(Number),
    show = () => {
      const y = years[Number(r.value)],
        sofar = trips.filter((t) => Number(t.from.slice(0, 4)) <= y);
      r.setAttribute('aria-valuetext', y);
      $('#pt-year-n').textContent = y;
      $('#pt-year-t').innerHTML = ptYearText(trips, y);
      $('#pt-counts').innerHTML = ptCounts(sofar);
      draw?.(y);
    };
  r.addEventListener('input', () => {
    ptStop();
    show();
  });
  $('.pt-play').addEventListener('click', () => {
    if ($('.pt-play').classList.contains('on')) return ptStop();
    $('.pt-play').classList.add('on');
    r.value = 0;
    show();
    ptPlaying = setInterval(() => {
      if (!r.isConnected) return clearInterval(ptPlaying);
      r.value = Number(r.value) + 1;
      show();
      if (Number(r.value) >= years.length - 1) ptStop();
    }, 1100);
  });
}
function ptStop() {
  clearInterval(ptPlaying);
  $('.pt-play')?.classList.remove('on');
}
const ptAddBtn = (label = 'Add trips you took', cls = '') =>
  `<button class="btn ${cls}" data-action="pt-add">${icon('plus')} ${label}</button>`;
// "All" on the calendar.
function ptAllHtml() {
  const trips = ptMine().sort((a, b) => b.from.localeCompare(a.from) || b.to.localeCompare(a.to));
  if (!trips.length)
    return `<div class="pt-none">${pspTile()}<h2>Trips you took, all in one place</h2><p>“Rome, summer 2019” is enough.</p>${ptAddBtn()}</div>`;
  const years = [...new Set(trips.map((t) => t.from.slice(0, 4)))];
  return `${ptMapHtml(trips)}${pspTile()}<div class="pt-more">${ptAddBtn('Add trips', 'small')}</div><div class="pt-list">${years
    .map(
      (y) =>
        `<section class="pt-yr" aria-label="${y}"><h2>${y}</h2><div class="pt-tickets">${trips
          .filter((t) => t.from.startsWith(y))
          .map(clTicketHtml)
          .join('')}</div></section>`,
    )
    .join('')}</div>`;
}

// ---------------------------------------------------------------- one trip, looked back on
// Its best places by fame, a few from each city in turn.
function ptPlacesOf(p) {
  const by = p.cities.map((id) => placesByFame().filter((x) => x.cityId === id && PHOTO[x.id])),
    out = [];
  for (let i = 0; out.length < PT_PLACES && by.some((l) => l[i]); i++)
    for (const l of by) if (l[i] && out.length < PT_PLACES) out.push(l[i].id);
  return [...new Set([...p.places, ...out])];
}
function ptPicsHtml(p) {
  const pics = [
    ...p.photos.map((id) => clShot({ id })),
    ...p.places.filter((id) => PHOTO[id]).map((id) => photoTag(id, '', true, true)),
  ].slice(0, 6);
  if (!pics.length)
    pics.push(
      ...p.cities
        .filter((id) => PHOTO[id])
        .slice(0, 3)
        .map((id) => photoTag(id, '', true, true)),
    );
  return pics.length ? `<div class="pt-pics n${pics.length}">${pics.join('')}</div>` : '';
}
function ptSheet(id) {
  const p = S.past.find((x) => x.id === id);
  if (!p) return;
  const room = PT_PHOTOS - p.photos.length;
  showModal(
    `<div class="modalcontent cl-sheet pt-trip" data-id="${esc(id)}"><div id="pt-pics">${ptPicsHtml(p)}</div><div class="pt-head"><div><h2 id="modal-heading">${esc(clNames(p.cities))}</h2><p>${esc(ptLabel(p))}</p></div>${stStamp(C[p.cities[0]], ptShort(p), 0)}</div><div class="pt-acts">${
      room > 0
        ? `<label class="btn small light pt-photo">${icon('camera')} Add a photo<input class="sr-only" type="file" accept="image/*" multiple data-pt-photos="${esc(id)}"></label>`
        : ''
    }${p.photos.length ? `<button class="btn small ghost" data-action="pt-photo-off" data-id="${esc(id)}">Remove last photo</button>` : ''}<button class="btn small ghost" data-action="keepsake" data-id="picture" data-past="${esc(id)}">${icon('download')} Make a picture</button></div><h3>In a word</h3><div class="pt-words" role="group" aria-label="In a word">${WU_FEELS.map((w) => `<button class="chip${p.word === w ? ' active' : ''}" data-action="pt-word" data-id="${w}" aria-pressed="${p.word === w}">${w}</button>`).join('')}</div><h3>What did you love?</h3><div class="cl-found pt-places">${ptPlacesOf(
      p,
    )
      .map((x) => {
        const on = p.places.includes(x);
        return `<button class="cl-city${on ? ' on' : ''}" data-action="pt-place" data-id="${x}" aria-pressed="${on}">${photoTag(x, '', true, true)}<span><strong>${esc(P[x].name)}</strong></span><b>${icon('heart')}</b></button>`;
      })
      .join(
        '',
      )}</div><details class="soft-fold pt-change"><summary>Change the trip</summary><form class="cl-hand" data-id="${esc(id)}"><label>From<input type="date" name="from" value="${p.rough ? '' : p.from}" max="${tlToday()}" required></label><label>To<input type="date" name="to" value="${p.rough ? '' : p.to}" max="${tlToday()}" required></label><button class="btn small" type="submit">Save dates</button></form><div class="actions"><button class="btn small ghost" data-action="cl-hand-cities" data-id="${esc(id)}">${icon('pin')} Change cities</button><button class="btn small ghost" data-action="cl-hand-off" data-id="${esc(id)}">${icon('trash')} Take it off</button></div></details></div>`,
    'A trip you took',
  );
  tlpFill($('.pt-trip'));
}
// Changes the open trip in place, so nothing moves under the finger.
function ptEdit(f) {
  const id = $('.pt-trip')?.dataset.id,
    p = S.past.find((x) => x.id === id);
  if (!p) return null;
  const next = { ...p, ...f(p) };
  S.past = S.past.map((x) => (x.id === id ? next : x));
  persist();
  $('#pt-pics').innerHTML = ptPicsHtml(next);
  tlpFill($('#pt-pics'));
  clAgain();
  return next;
}
async function ptPhotos(input) {
  const id = input.dataset.ptPhotos,
    files = [...(input.files || [])],
    p = S.past.find((x) => x.id === id);
  input.value = '';
  if (!p || !files.length) return;
  const room = PT_PHOTOS - p.photos.length;
  toast('Adding…', null, 20000);
  // Always this phone's own store: the trip is not one shared with friends.
  const kept = await tlpAdd(files, room, '');
  if (!kept.length) return toast('That photo could not be added. Try another, or free some space.');
  S.past = S.past.map((x) =>
    x.id === id ? { ...x, photos: [...x.photos, ...kept.map((k) => k.id)].slice(0, PT_PHOTOS) } : x,
  );
  persist();
  clAgain();
  if ($('.pt-trip')?.dataset.id === id) ptSheet(id);
  toast(
    files.length > room
      ? `A trip holds ${PT_PHOTOS} photos, so ${files.length - room} left out.`
      : `${kept.length} ${kept.length === 1 ? 'photo' : 'photos'} added.`,
  );
}

// ---------------------------------------------------------------- links from other pages
const ptHref = (t) => (t.hand ? `#/calendar/all?trip=${t.hand}` : t.href);
// On a city you have been to: its stamp, and when.
function ptCityHtml(id) {
  if (!codeDone) return '';
  const l = ptMine()
    .filter((t) => t.cities.includes(id))
    .sort((a, b) => b.from.localeCompare(a.from));
  if (!l.length) return '';
  const when = (t) => t.label || stDate(t.from, { month: 'long', year: 'numeric' });
  return `<a class="pt-been" href="${esc(ptHref(l[0]))}">${stStamp(C[id], l[0].short || stDate(l[0].from, { month: 'short', year: 'numeric' }), 0)}<span><strong>You were here</strong><small>${esc(listNames([...new Set(l.slice(0, 3).map(when))]))}</small></span>${icon('arrow')}</a>`;
}
// A trip from this week of the year, or this month of it when only the month is known. The oldest
// known days win over a month, and it is a different one each day when there are several.
function ptAgo(today = tlToday()) {
  const y = Number(today.slice(0, 4)),
    fits = ptMine().filter((t) => {
      const back = y - Number(t.from.slice(0, 4));
      if (back < 1 || !t.cities.length || (t.rough && t.rough !== 'month')) return false;
      const m = clMoveYear(today, -back);
      return t.rough
        ? t.from.slice(5, 7) === today.slice(5, 7)
        : m >= tpShift(t.from, -2) && m <= tpShift(t.to, 2);
    }),
    pool = fits.some((t) => !t.rough) ? fits.filter((t) => !t.rough) : fits;
  if (!pool.length) return null;
  const t = pool[Number(today.slice(8)) % pool.length],
    n = y - Number(t.from.slice(0, 4));
  return { t, text: `${clNames(t.cities.slice(0, 1))}, ${n === 1 ? 'a year' : `${n} years`} ago` };
}
// Your own map on your profile. Friends see none of it.
function ptProfileHtml() {
  const trips = ptMine();
  return trips.length
    ? `${ptMapHtml(trips)}${pspTile()}<p class="pt-more"><a class="btn small" href="#/calendar/all">${icon('calendar')} All your trips</a></p>`
    : `${pspTile()}<section class="soc-set pt-start"><h2>Trips you took</h2><p class="soc-set-note">${icon('eyeoff')} Only you</p>${ptAddBtn('Add them', 'small')}</section>`;
}

// ---------------------------------------------------------------- taps and typing
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="pt-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  if (a === 'pt-add') return ptOpen();
  if (a === 'pt-word') {
    const p = ptEdit((x) => ({ word: x.word === id ? '' : id }));
    $$('.pt-words .chip').forEach((x) => ptOn(x, x.dataset.id === p?.word));
  } else if (a === 'pt-place') {
    const p = ptEdit((x) => ({
      places: x.places.includes(id)
        ? x.places.filter((k) => k !== id)
        : [...x.places, id].slice(-PT_PLACES),
    }));
    $$('.pt-places .cl-city').forEach((x) => {
      const on = Boolean(p?.places.includes(x.dataset.id));
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', String(on));
    });
  } else if (a === 'pt-photo-off') {
    const p = S.past.find((x) => x.id === id),
      was = p?.photos;
    if (!was?.length) return;
    ptEdit(() => ({ photos: was.slice(0, -1) }));
    ptSheet(id);
    toast('Photo removed.', {
      label: 'Undo',
      run() {
        S.past = S.past.map((x) => (x.id === id ? { ...x, photos: was } : x));
        persist();
        clAgain();
        if ($('.pt-trip')?.dataset.id === id) ptSheet(id);
      },
    });
  }
  if (!ptNow || !$('#pt-q')) return;
  if (a === 'pt-year' || a === 'pt-part') {
    const g = ptTake(),
      y = a === 'pt-year' ? Number(id) : Number(g.when?.from.slice(0, 4)),
      part = a === 'pt-part' ? id : ptPart(g.when) || 'year';
    ptNow.when = ptSpan(y, part) || ptSpan(y);
    ptDraw();
  } else if (a === 'pt-city') {
    // A city the words already named is only confirmed by a tap; a picked one comes off.
    const had = ptNow.ids.includes(id);
    ptTake();
    ptNow.ids = had
      ? ptNow.ids.filter((x) => x !== id)
      : [...new Set([...ptNow.ids, id])].slice(0, 12);
    ptDraw();
    $(`#pt-found .cl-city[data-id="${id}"]`)?.focus({ preventScroll: true });
  } else if (a === 'pt-save') ptSave();
  else if (a === 'pt-end') {
    closeModal();
    if (/^#\/(calendar\/all|passport)/.test(location.hash)) clAgain();
    else location.hash = '#/calendar/all';
  } else if (a === 'pt-redo') {
    const p = S.past.find((x) => x.id === id);
    if (!p) return;
    Object.assign(ptNow, {
      ids: [...p.cities],
      when: { from: p.from, to: p.to, rough: p.rough },
      edit: id,
    });
    $('#pt-q').value = '';
    ptDraw();
  } else if (a === 'pt-fix') {
    Object.assign(ptNow, { ids: [], when: null, edit: '' });
    $('#pt-q').value = ptNow.left.splice(Number(id), 1)[0];
    ptDraw();
    $('#pt-q').focus();
  } else if (a === 'pt-drop') {
    ptNow.left.splice(Number(id), 1);
    ptDraw();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'pt-q') ptDraw();
});
document.addEventListener('change', (e) => {
  if (e.target.matches?.('[data-pt-photos]')) ptPhotos(e.target);
});
document.addEventListener('paste', (e) => {
  if (e.target.id !== 'pt-q') return;
  const text = e.clipboardData?.getData('text/plain') || '';
  if (!/\S\s*\n\s*\S/.test(text)) return;
  e.preventDefault();
  ptPaste(text);
});
document.addEventListener('keydown', (e) => {
  if (e.target.id !== 'pt-q' || e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  const g = ptGot();
  if (g.ids.length && g.when) return ptSave();
  // "lisb" and Enter: the first city on offer.
  const c = g.rest && !g.ids.length ? ptOffer(g)[0] : null;
  if (!c) return;
  ptTake();
  ptNow.ids = [c.id];
  ptDraw();
});
// "Change the trip": its days. The sheet opens on more pages than the calendar.
document.addEventListener('submit', (e) => {
  const f = e.target.closest?.('form.cl-hand');
  if (!f) return;
  e.preventDefault();
  const from = f.elements.from.value,
    to = f.elements.to.value;
  if (!validDate(from) || !validDate(to)) return;
  if (to < from) return toast('The last day is before the first.');
  S.past = S.past.map((p) => (p.id === f.dataset.id ? { ...p, from, to, rough: '' } : p));
  persist();
  closeModal();
  clAgain();
  document.dispatchEvent(new CustomEvent('trip-moved', { detail: from }));
});
