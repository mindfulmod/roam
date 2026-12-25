// Adding a trip taken before the app, in plain words, and changing one (pt-add). What other pages
// read of past trips is in src/pasttrips.js.
// Part of the last script (TAP_FILES in scripts/app-files.mjs).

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
