// Your tickets, together. Tickets end up in email, screenshots, three booking apps and a friend's
// phone, and the hunt for one always happens at a gate. This is one place for them: a photo or a
// screenshot of each, the time it is for and its booking number, big on the screen in one tap.
//
//   - Today: the Next up line at the top (src/nextup.js), with the ticket itself when it is its turn.
//   - Ready to go: a row to gather them before leaving.
//
// Only yours, and only here: the list is in localStorage, the pictures in this browser's IndexedDB.
// Nothing is uploaded, no friend sees it, and it all opens with no signal. "Send" hands a friend
// their ticket through the phone's own share sheet.

const TK_KEY = 'tr-tickets';
const TK_DB = 'tandem-tickets';
const TK_IMGS = 6; // pictures on one ticket (there and back, or the children's too)
const TK_EDGE = 2200; // larger than a trip photo: small QR codes have to stay sharp
const TK_KINDS = {
  train: ['Train', 'train'],
  flight: ['Flight', 'plane'],
  stay: ['Stay', 'key'],
  sight: ['Entry', 'ticket'],
  food: ['Table', 'food'],
  other: ['Other', 'receipt'],
};
const tkUrls = {};
let tkOpenDb = null,
  tkDraft = null, // the ticket being added or changed: { id, kind, imgs, fresh: [new picture ids] }
  tkTidied = false,
  tkWake = null;

// ---------------------------------------------------------------- keeping them
function tkClean(t) {
  if (!t || typeof t !== 'object' || !/^t[a-z0-9]{6,30}$/.test(t.id)) return null;
  const title = tlStr(t.title, 120);
  if (!title) return null;
  return {
    id: t.id,
    title,
    kind: Object.hasOwn(TK_KINDS, t.kind) ? t.kind : 'other',
    day: validDate(t.day) ? t.day : '',
    at: tlTime(t.at),
    // The next plane after one over the date line: its time is on a clock far from the trip.
    ...(t.far === true ? { far: true } : {}),
    ref: tlStr(t.ref, 200),
    place: validPlace(t.place) ? t.place : '',
    // Somewhere that is not in the guide, found by its address: { label, address, lat, lon }.
    spot: validPlace(t.place) ? null : normalStay(t.spot),
    imgs: (Array.isArray(t.imgs) ? t.imgs : [])
      .filter((x) => typeof x === 'string' && /^t[a-z0-9]{6,30}$/.test(x))
      .slice(0, TK_IMGS),
  };
}
// Those of a surprise that is put away are left out, but never lost (src/app/09-hush.js).
const tkList = () => tkAll().filter((t) => !qtAwayTicket(t));
function tkAll() {
  let text = '';
  try {
    text = localStorage.getItem(TK_KEY) || '[]';
    const list = JSON.parse(text);
    return (Array.isArray(list) ? list : []).map(tkClean).filter(Boolean).sort(tkOrder);
  } catch {
    keepBad(TK_KEY, text);
    return [];
  }
}
// By day, then time; the ones with no day last.
const tkOrder = (a, b) =>
  (a.day || '9').localeCompare(b.day || '9') ||
  (a.far ? 1 : 0) - (b.far ? 1 : 0) ||
  (a.at || '99').localeCompare(b.at || '99');
function tkWrite(list) {
  const away = tkAll().filter((t) => qtAwayTicket(t) && !list.some((x) => x.id === t.id));
  if (keepWrite(TK_KEY, JSON.stringify([...list, ...away]))) return true;
  toast('This browser could not keep the ticket.');
  return false;
}
// When your train or flight goes on a day, by its ticket: "11:00", or ''.
const tkAt = (kind, day) =>
  tkList().find((t) => t.kind === kind && t.day === day && t.at && !t.far)?.at || '';
// A place you hold a ticket for goes on the ticket's day: the two guide days change places, so each
// keeps its stops together. A day the group set, or a trip of several days, stays as it is.
function tkDays(c, sch) {
  const from = S.startDate && tkFirstDay(c.id);
  if (!from) return sch;
  const set = tkList().filter(
      (t) => t.day && validPlace(t.place) && P[t.place].cityId === c.id && t.kind !== 'stay',
    ),
    bins = [...sch.bins],
    open = (b) => b && !b.agreed && !b.blockDays && !b.continuation && !b.rite,
    held = new Set();
  for (const t of set) {
    const to = tpDays(from, t.day),
      at = bins.findIndex((b) => b.items.some((p) => p.id === t.place));
    if (to === at || !open(bins[to]) || (at >= 0 && !open(bins[at]))) {
      if (to === at) held.add(to);
      continue;
    }
    // A ski day keeps its skiing: only the place with the ticket moves (src/ski.js).
    if (
      at >= 0 &&
      !held.has(at) &&
      !held.has(to) &&
      !P[t.place].night &&
      !bins[at].ski &&
      !bins[to].ski
    ) {
      [bins[at], bins[to]] = [bins[to], bins[at]];
    } else {
      // Its new day already holds another ticket: only this place moves.
      const p = P[t.place];
      if (at >= 0) bins[at] = { ...bins[at], items: bins[at].items.filter((x) => x.id !== p.id) };
      bins[to] = { ...bins[to], items: [...bins[to].items, p] };
    }
    held.add(to);
  }
  return held.size ? { ...sch, bins } : sch;
}
// The first full day in a city, as YYYY-MM-DD.
function tkFirstDay(id) {
  let n = 0;
  for (const x of S.trip) {
    if (x === id) break;
    n += (S.days[x] || C[x].days) + 1;
  }
  const d = new Date(S.startDate + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const TK_RIDES = ['train', 'flight'];

// ---------------------------------------------------------------- what they already settle
// A booking kept here is booked: the Book step, Ready to go and the day plan all ask these before
// saying "book it" (src/planstart.js, src/ready.js, src/bookwhen.js, src/app/06-trip.js).
// This trip's tickets: around its days when it has dates, else the ones still to come. An older
// trip's stay in the list, so its Colosseum ticket must not settle this one's.
function tkTrip() {
  const d = rdDates();
  return tkList().filter(
    (t) =>
      !t.day ||
      (d ? t.day >= tpShift(d.first, -1) && t.day <= tpShift(d.last, 1) : t.day >= tlToday()),
  );
}
// What a friend booked for all of you counts as booked too (src/plan.js, ticked as booked there).
const tkGroup = () => {
  const plan = geTrip() && plView(S.with);
  return plan
    ? plan.items.filter(
        (i) => i.kind === 'booking' && i.done && i.from && dyComing(plan, i).includes(plMe()),
      )
    : [];
};
const tkFor = (place) =>
  [...tkTrip(), ...chTickets()].find((t) => t.place === place && t.kind !== 'stay');
// Places that still need a booking: not held, and not shut for the whole stay (13-works.js).
const tkToBook = (places) => {
  const held = new Set([
    // Held for the old day: to change, not to book again (src/changed.js).
    ...[...tkTrip(), ...chTickets()].map((t) => t.place),
    ...tkGroup().map((b) => dyBookingPlace(b)?.id),
  ]);
  return places.filter((p) => !held.has(p.id) && !wkShutStay(p));
};
// Flights: 'both', 'there', 'home' or ''.
function tkFlights() {
  const d = rdDates(),
    list = d
      ? [...tkTrip(), ...tkGroup().map((b) => ({ day: b.from, kind: b.type }))].filter(
          (t) => t.day && (t.kind === 'flight' || (t.kind === 'train' && gwLand() !== null)),
        )
      : [],
    there = list.find((t) => t.day <= tpShift(d.first, 1)),
    home = list.find((t) => t !== there && t.day >= tpShift(d.last, -1));
  return there ? (home ? 'both' : 'there') : home ? 'home' : '';
}
const TK_FLIGHTS = {
  both: 'Both flights kept',
  there: 'Flight home still to book',
  home: 'Flight there still to book',
};
// The same for a trip by road or rail (src/weekend.js), where a train ticket is the way there.
const tkWay = () =>
  gwLand() === null
    ? TK_FLIGHTS
    : {
        both: 'Both tickets kept',
        there: 'Ticket home still to book',
        home: 'Ticket there still to book',
      };
// Where you sleep in a city: the stay set for it, else a stay ticket for one of its nights.
function tkBed(id) {
  if (S.stays[id]) return S.stays[id].label;
  if (!S.startDate || !S.trip.includes(id)) return '';
  const day = tkFirstDay(id),
    from = S.trip.indexOf(id) ? tpShift(day, -1) : day,
    to = tpShift(day, (S.days[id] || C[id].days) - 1);
  return tkList().find((t) => t.kind === 'stay' && t.day >= from && t.day <= to)?.title || '';
}
// The train ticket for a day between two cities.
const tkRide = (day, leg = null) => {
  const kind = leg?.by === 'flight' ? 'flight' : 'train';
  return Boolean(
    day &&
      (tkList().some((t) => t.kind === kind && t.day === day) ||
        tkGroup().some((b) => b.type === kind && b.from === day)),
  );
};
// How many of the trip's train rides are held, for the ones that need a ticket: { all, held }.
function tkRides() {
  const list = rdDayList()
    .map((d, i) => ({ ...d, day: S.startDate && tpShift(S.startDate, i) }))
    .filter(
      (d) =>
        (d.to || d.night) &&
        (tvFlies(d.city, d.to || d.night) || /train|rail|shinkansen/i.test(d.leg?.mode || '')) &&
        tvLeg(d.city, d.to || d.night)?.seat !== 'free',
    );
  return {
    all: list.length,
    planes: list.filter((d) => tvFlies(d.city, d.to || d.night)).length,
    held: list.filter((d) => tkRide(d.day, tvLeg(d.city, d.to || d.night))).length,
  };
}
// On the day plan: this day's tickets, each one tap from the ticket itself. `on` = the places the
// day already shows, whose ticket sits with them.
const tkPill = (t, name = '') =>
  `<button type="button" class="pill tk-pill" data-action="tk-show" data-id="${t.id}">${icon(tkIcon(t))}${esc([name, t.at ? tpClock(t.at) : name ? '' : 'Ticket'].filter(Boolean).join(' · '))}</button>`;
const tkOfDay = (day) => tkList().filter((t) => t.day === day && t.kind !== 'stay');
function tkDayHtml(day, on = []) {
  const list = tkOfDay(day).filter((t) => !on.some((p) => p.id === t.place));
  const pills = [
    ...list.map((t) => tkPill(t, t.title)),
    ...tkGroupDay(day)
      .filter((b) => !on.some((p) => p.id === b.place))
      .map(
        (b) =>
          `<a class="pill tk-pill" href="#/plan/${esc(S.with)}">${icon(b.ico)}${esc(`${b.title} · ${tpClock(b.at)}`)}</a>`,
      ),
  ];
  return pills.length ? `<p class="tk-day">${pills.join('')}</p>` : '';
}
// The group's bookings that day which this phone holds no ticket for: the same train or the same
// place is said once.
function tkGroupDay(day) {
  const own = tkOfDay(day).filter((t) => t.at);
  return dyBookings(day)
    .map((b) => ({
      title: b.title,
      at: b.time,
      ico: PL_TYPE_ICON[b.type] || 'receipt',
      place: dyBookingPlace(b)?.id,
    }))
    .filter((b) => !own.some((t) => t.at === b.at || (b.place && t.place === b.place)));
}
// The hour each of a day's places is booked for: { place: "13:00" }, by a ticket here or by a friend.
const tkTimes = (day) =>
  Object.fromEntries(
    [...tkGroupDay(day), ...tkOfDay(day)]
      .filter((t) => t.at && !t.far && validPlace(t.place))
      .map((t) => [t.place, t.at]),
  );
// The folded day says what is booked: "9:00 am Colosseum and Roman Forum".
const tkPeek = (day) =>
  [
    ...tkOfDay(day)
      .filter((t) => t.at)
      .map((t) => ({ ...t, ico: tkIcon(t) })),
    ...tkGroupDay(day),
  ]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, 2)
    .map(
      (t) =>
        `<small class="day-peek tk-peek">${icon(t.ico)}${esc(`${tpClock(t.at)} ${t.title}`)}</small>`,
    )
    .join('');
// Tickets have days before the trip does, or the trip was moved: the first night booked, else the
// first flight, is offered as the first day. Never set without a tap.
function tkStart() {
  if (!S.trip.length || S.hold) return null;
  const today = tlToday(),
    d = rdDates(),
    // The trip was moved away from these on purpose.
    next = tkList().filter((t) => t.day && t.day >= today && !S.loose[t.id]),
    t = next.find((t) => t.kind === 'stay') || next.find((t) => t.kind === 'flight');
  if (!t || (d && (d.last < today || d.first <= today))) return null;
  return d && t.day >= tpShift(d.first, -1) && t.day <= tpShift(d.last, 1) ? null : t;
}
function tkStartHtml() {
  const t = tkStart(),
    day = t && feTicketStart(t);
  return t
    ? `<div class="tk-start">${icon(tkIcon(t))}<span><b>Start your trip ${esc(psDay(day))}?</b><small>${day === t.day ? 'From' : 'You land that day,'} ${esc(t.title)}</small></span><button type="button" class="btn small" data-action="tk-start" data-id="${day}">Use this day</button></div>`
    : '';
}
// Its button and where a kept hotel goes; the rest of src/booking.js comes with the later script.
const cfButton = (cls = 'btn light') =>
  `<button type="button" class="${cls} cf-open" data-action="cf-open">${icon('receipt')} Paste a booking</button>`;
// A hotel found on the map, in a city with no stay yet, is where its days start from.
function cfBed(list) {
  let said = '';
  const dates = rdDates();
  for (const t of list) {
    const d = t.kind === 'stay' && t.spot && dates ? rdDayList()[tpDays(dates.first, t.day)] : null,
      c = d?.to || d?.city;
    if (!c || S.stays[c.id] || hav(c, t.spot) > 80) continue;
    S.stays[c.id] = normalStay({ ...t.spot, label: t.title });
    persist();
    if (typeof dyStayMoved === 'function') dyStayMoved(c.id);
    said = t.title;
  }
  return said;
}
function tkStartSet(day) {
  if (!validDate(day)) return;
  S.startDate = day;
  persist();
  // The tickets now have days to sit on: train times on their travel day, a hotel as its city's stay.
  for (const t of tkList()) tkTrain(t);
  cfBed(tkList());
  if ($('.tk-sheet')) tkPouch();
  tkChanged();
  toast(`Your trip starts ${psDay(day)}.`);
}
// ---------------------------------------------------------------- the day and time, for the others
// A ticket stays on its own phone, so whoever travels with you would not know when the train goes.
// One tap puts the day and time in the group's plan. Never the picture or the booking number.
const TK_GROUP = {
  train: 'train',
  flight: 'flight',
  sight: 'ticket',
  food: 'food',
  other: 'other',
};
function tkUntold() {
  const plan = geTrip() && plView(S.with);
  if (!plan) return [];
  const told = plan.items.filter((i) => i.kind === 'booking' && i.from && i.time);
  return tkTrip().filter(
    (t) =>
      TK_GROUP[t.kind] &&
      t.day >= tlToday() &&
      t.at &&
      !t.far &&
      !told.some((i) => i.from === t.day && Math.abs(nuMins(i.time) - nuMins(t.at)) <= 5),
  );
}
function tkTellHtml() {
  const n = tkUntold().length;
  if (!n) return '';
  const plan = plView(S.with),
    others = plActive(plan).filter((t) => t.id !== plMe());
  return `<div class="tk-start tk-tell">${icon('friends')}<span><b>Tell ${esc(others.length > 1 ? 'the group' : others[0].name)} ${n > 1 ? 'these times' : 'this time'}?</b><small>Day and time only, not the ticket or its number</small></span><button type="button" class="btn light small" data-action="tk-tell">Share</button></div>`;
}
function tkTell() {
  const list = tkUntold();
  if (!list.length) return;
  plQueue(
    S.with,
    list.flatMap((t) => {
      const id = tsUuid(),
        row = {
          id,
          kind: 'booking',
          title: t.title,
          booking_type: TK_GROUP[t.kind],
          city_id: validPlace(t.place) ? P[t.place].cityId : null,
          starts_on: t.day,
          starts_at: t.at,
        };
      // A ticket in hand is booked.
      return [
        { k: 'p:add', row },
        { k: 'p:edit', item: id, patch: { done: true } },
      ];
    }),
  );
  tkPouch();
  toast('Shared. It is under Together.');
}
// A ticket for a place that sits on another day. A day set by hand or shared does not move by
// itself (tkDays): one tap puts the place on its ticket's day, at its time, for everyone.
function tkMoveBtn(t, iso) {
  const city = validPlace(t.place) && P[t.place].cityId,
    n = city && S.trip.includes(city) && t.day ? tpDays(tkFirstDay(city), t.day) + 1 : 0;
  return iso && t.day !== iso && n >= 1 && n <= (S.days[city] || C[city].days)
    ? `<button type="button" class="btn light small tk-move" data-action="tk-move" data-id="${t.id}">${icon('calendar')} Move it to that day</button>`
    : '';
}
function tkMove(id) {
  const t = tkList().find((x) => x.id === id);
  if (!t || !validPlace(t.place)) return;
  const c = C[P[t.place].cityId],
    n = tpDays(tkFirstDay(c.id), t.day) + 1,
    bin = citySchedule(c).bins[n - 1];
  if (!bin) return;
  const stops = dyStops(bin).filter((s) => s[0] !== t.place);
  dySet(c.id, n, dyPlace([...stops, [t.place, t.at || '']], t.place));
  toast(`${P[t.place].name} is on ${dyWords(c.id, n)}.`);
}
const tkUid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function tkDb() {
  if (!tkOpenDb)
    tkOpenDb = new Promise((ok, no) => {
      if (!window.indexedDB) return no(new Error('no IndexedDB'));
      const r = indexedDB.open(TK_DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('imgs');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    }).catch((e) => {
      tkOpenDb = null;
      throw e;
    });
  return tkOpenDb;
}
async function tkTx(mode, fn) {
  const db = await tkDb();
  return new Promise((ok, no) => {
    const tx = db.transaction('imgs', mode),
      out = fn(tx.objectStore('imgs'));
    tx.oncomplete = () => ok(out?.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
const tkGet = async (id) => picOut(await tkTx('readonly', (s) => s.get(id)));
const tkKeep = (id, blob) => picPut((v) => tkTx('readwrite', (s) => s.put(v, id)), blob);
// Drawn again as a sharp picture: a ticket's codes need their edges, so it is larger than a trip
// photo and barely compressed. What was hidden in the file (where it was taken) is dropped.
async function tkShrink(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }),
    k = Math.min(1, TK_EDGE / Math.max(img.width, img.height)),
    c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const x = c.getContext('2d');
  // A see-through screenshot keeps a white ground, or a black code would sit on black.
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  img.close?.();
  return new Promise((ok, no) =>
    c.toBlob((b) => (b ? ok(b) : no(new Error('could not read'))), 'image/jpeg', 0.94),
  );
}
// Pictures no ticket points to any more go, once a visit, before anything is being added.
async function tkTidy() {
  if (tkTidied) return;
  tkTidied = true;
  try {
    const used = new Set(tkAll().flatMap((t) => t.imgs)),
      held = await kpHeld(),
      gone = (await tkTx('readonly', (s) => s.getAllKeys())).filter(
        (k) => !used.has(k) && !held.has(k) && kpOld(k),
      );
    if (gone.length) await tkTx('readwrite', (s) => gone.forEach((k) => s.delete(k)));
  } catch {
    // Nothing to tidy without IndexedDB.
  }
}
const tkImg = (id, alt) =>
  `<img class="tk-img" data-tkimg="${esc(id)}" alt="${esc(alt)}" decoding="async">`;
function tkFill(root = document) {
  root.querySelectorAll('img[data-tkimg]:not([src])').forEach(async (img) => {
    const id = img.dataset.tkimg;
    try {
      if (!tkUrls[id]) {
        const blob = await tkGet(id);
        if (!blob) throw new Error('gone');
        tkUrls[id] ||= URL.createObjectURL(blob);
      }
      img.src = tkUrls[id];
    } catch {
      img.classList.add('missing');
      img.alt = 'This picture is no longer on this phone';
    }
  });
}

// ---------------------------------------------------------------- words
function tkDayWord(day) {
  const n = day ? tpDays(tlToday(), day) : null;
  if (n === null) return '';
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  return dateGB(new Date(day + 'T12:00:00Z'), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}
const tkWhen = (t) => [tkDayWord(t.day), t.at && tpClock(t.at)].filter(Boolean).join(' · ');
const tkIcon = (t) => TK_KINDS[t.kind][1];

// ---------------------------------------------------------------- the pouch
function tkPouchHtml() {
  const list = tkList(),
    today = tlToday(),
    past = list.filter((t) => t.day && t.day < today),
    now = list.filter((t) => !past.includes(t));
  const row = (t) =>
    `<li><button type="button" class="tk-row${t.day === today ? ' today' : ''}" data-action="tk-show" data-id="${t.id}"><span class="tk-stub">${icon(tkIcon(t))}</span><span class="tk-t"><b>${esc(t.title)}</b><small>${esc(tkWhen(t) || TK_KINDS[t.kind][0])}</small></span>${t.imgs.length ? `<span class="tk-thumb">${tkImg(t.imgs[0], '')}</span>` : ''}</button></li>`;
  return `<div class="tk-sheet"><h2>${icon('ticket')} Tickets</h2>${tkStartHtml()}${
    now.length
      ? `<ul class="tk-list">${now.map(row).join('')}</ul>`
      : `${scene('case')}<p class="tk-empty">${icon('kept')}<span><b>All in one place, even with no signal</b><small>Paste the email, or add a screenshot of the QR code</small></span></p>`
  }${tkTellHtml()}<div class="tk-adds">${cfButton('btn tk-addbtn')}<button type="button" class="btn light tk-addbtn" data-action="tk-new">${icon('plus')} Add a ticket</button></div><p class="tk-fine">${icon('eyeoff')}Only on this phone</p>${
    past.length
      ? `<details class="tk-past"><summary>Used <small>${past.length}</small>${icon('down')}</summary><ul class="tk-list">${past.reverse().map(row).join('')}</ul></details>`
      : ''
  }</div>`;
}
// Put a view in the open sheet, or open one.
function tkPut(html, label) {
  const at = $('.tk-sheet');
  tkSleep();
  if (at) {
    at.outerHTML = html;
    const m = $('.modal');
    m.scrollTop = 0;
    m.setAttribute('aria-label', label);
    $('.tk-sheet h2')?.setAttribute('tabindex', '-1');
    $('.tk-sheet h2')?.focus({ preventScroll: true });
  } else showModal(html, label);
  tkFill($('.tk-sheet'));
}
function tkPouch() {
  tkDraft = null;
  tkPut(tkPouchHtml(), 'Tickets');
  tkTidy();
}

// ---------------------------------------------------------------- one ticket, big
function tkShow(id) {
  const t = tkList().find((x) => x.id === id);
  if (!t) return tkPouch();
  const p = validPlace(t.place) ? P[t.place] : t.spot;
  tkPut(
    `<div class="tk-sheet tk-big" data-id="${t.id}"><h2>${esc(t.title)}</h2>${tkWhen(t) ? `<p class="tk-when">${esc(tkWhen(t))}</p>` : ''}${t.imgs.length ? `<div class="tk-imgs">${t.imgs.map((x, i) => tkImg(x, `${t.title}, picture ${i + 1}`)).join('')}</div>` : ''}${t.ref ? `<p class="tk-ref"><small>Booking number or note</small><b>${esc(t.ref)}</b></p>` : ''}<div class="tk-acts"><button type="button" class="btn light small" data-action="tk-pouch">${icon('left')} All</button>${p ? external(mapsDirections([p], 'transit'), `${icon('route')} Go`, 'btn light small') : ''}${typeof navigator.share === 'function' ? `<button type="button" class="btn light small" data-action="tk-send" data-id="${t.id}">${icon('share')} Send</button>` : ''}<button type="button" class="btn light small" data-action="tk-edit" data-id="${t.id}">${icon('pencil')} Change</button></div>${wnMoveHtml(t)}</div>`,
    t.title,
  );
  tkStayLit();
}
// The screen stays on while a ticket is held out at a gate.
async function tkStayLit() {
  try {
    const lock = await navigator.wakeLock?.request('screen');
    if ($('.tk-big')) tkWake = lock;
    else lock?.release();
  } catch {
    // Not offered here, or the battery is low: the screen dims as usual.
  }
}
function tkSleep() {
  tkWake?.release?.().catch(() => {});
  tkWake = null;
}
async function tkSend(id) {
  const t = tkList().find((x) => x.id === id);
  if (!t) return;
  const text = [t.title, tkWhen(t), t.ref].filter(Boolean).join('\n');
  try {
    const files = [];
    for (const [i, x] of t.imgs.entries()) {
      const blob = await tkGet(x);
      if (blob) files.push(new File([blob], `ticket-${i + 1}.jpg`, { type: 'image/jpeg' }));
    }
    const withFiles = { text, files };
    await navigator.share(files.length && navigator.canShare?.(withFiles) ? withFiles : { text });
  } catch (e) {
    if (e?.name !== 'AbortError') toast('This phone could not share the ticket.');
  }
}

// ---------------------------------------------------------------- adding and changing
// The trip's own places, so a ticket for one of them knows where it is.
function tkPlaces() {
  const out = [];
  for (const d of rdDayList()) for (const p of d.items || []) if (validPlace(p.id)) out.push(p);
  return out;
}
function tkForm(id = '', from = null) {
  const t = tkList().find((x) => x.id === id),
    dates = rdDates();
  tkDraft = {
    id: t?.id || '',
    kind: t?.kind || from?.kind || 'train',
    imgs: [...(t?.imgs || [])],
    spot: t?.spot || null,
    found: [],
  };
  const day =
    t?.day ||
    from?.day ||
    (!t && dates
      ? dates.today >= dates.first && dates.today <= dates.last
        ? dates.today
        : dates.first
      : '');
  tkPut(
    `<div class="tk-sheet"><h2>${t ? 'Change ticket' : 'Add a ticket'}</h2>${t ? '' : cfButton('btn light tk-addbtn')}<form class="tk-form" autocomplete="off"><div class="tk-pics">${tkPicsHtml()}</div><div class="tk-kinds" role="group" aria-label="Kind of ticket">${tkKindsHtml()}</div><div class="field"><label for="tk-title">What is it for?</label><input id="tk-title" name="title" maxlength="120" required list="tk-places" placeholder="Train to Kyoto" value="${esc(t?.title || from?.title || '')}"><datalist id="tk-places">${tkPlaces()
      .map((p) => `<option value="${esc(p.name)}"></option>`)
      .join(
        '',
      )}</datalist></div>${tkWhereHtml(t)}<div class="tk-two"><div class="field"><label for="tk-day">Day</label><input id="tk-day" type="date" name="day" value="${esc(day)}"></div><div class="field"><label for="tk-at">Time</label><input id="tk-at" type="time" name="at" value="${esc(t?.at || from?.at || '')}"></div></div><div class="field"><label for="tk-ref">Booking number or note</label><input id="tk-ref" name="ref" maxlength="200" value="${esc(t?.ref || '')}"></div><div class="tk-acts"><button type="submit" class="btn">${t ? 'Save' : 'Keep it'}</button><button type="button" class="btn light" data-action="${t ? 'tk-show' : 'tk-pouch'}" data-id="${esc(id)}">Cancel</button>${t ? `<button type="button" class="btn text" data-action="tk-remove" data-id="${t.id}">${icon('trash')} Remove</button>` : ''}</div></form></div>`,
    t ? 'Change ticket' : 'Add a ticket',
  );
}
const tkKindsHtml = () =>
  Object.entries(TK_KINDS)
    .map(
      ([k, [label, ico]]) =>
        `<button type="button" class="tk-kind${tkDraft.kind === k ? ' on' : ''}" data-action="tk-kind" data-key="${k}" aria-pressed="${tkDraft.kind === k}">${icon(ico)}<span>${label}</span></button>`,
    )
    .join('');
const tkPicsHtml = () =>
  `${tkDraft.imgs
    .map(
      (x, i) =>
        `<span class="tk-pic">${tkImg(x, `Picture ${i + 1}`)}<button type="button" class="iconbtn" data-action="tk-unpic" data-key="${x}" aria-label="Remove picture ${i + 1}">${icon('close')}</button></span>`,
    )
    .join('')}${
    tkDraft.imgs.length < TK_IMGS
      ? `<label class="tk-pick${tkDraft.imgs.length ? ' small' : ''}">${icon('camera')}<span>${tkDraft.imgs.length ? 'Another' : 'Add a screenshot or photo'}</span><input type="file" accept="image/*" multiple class="tk-file" aria-label="Add a screenshot or photo"></label>`
      : ''
  }`;
function tkPicsDraw() {
  const box = $('.tk-pics');
  if (!box || !tkDraft) return;
  box.innerHTML = tkPicsHtml();
  tkFill(box);
}
async function tkPicked(input) {
  const draft = tkDraft,
    files = [...input.files].filter((f) => f.type.startsWith('image/'));
  input.value = '';
  if (!draft) return;
  navigator.storage?.persist?.().catch(() => {});
  let missed = 0;
  for (const f of files.slice(0, TK_IMGS - draft.imgs.length)) {
    try {
      const id = tkUid(),
        blob = await tkShrink(f);
      await tkKeep(id, blob);
      draft.imgs.push(id);
    } catch {
      missed++;
    }
  }
  if (missed) toast('That picture could not be kept on this phone.');
  if (draft === tkDraft) tkPicsDraw();
}
function tkSave(form) {
  const v = new FormData(form),
    title = tlStr(v.get('title'), 120);
  if (!tkDraft) return;
  if (!title) return toast('What is it for?');
  const place = tkPlaces().find((p) => p.name === title)?.id || '',
    was = tkList().find((x) => x.id === tkDraft.id),
    t = tkClean({
      id: tkDraft.id || tkUid(),
      title,
      kind: tkDraft.kind,
      day: String(v.get('day') || ''),
      at: String(v.get('at') || ''),
      ref: v.get('ref'),
      place,
      spot: ['train', 'flight'].includes(tkDraft.kind) ? null : tkDraft.spot,
      imgs: tkDraft.imgs,
    });
  if (!tkWrite([...tkList().filter((x) => x.id !== t.id), t])) return;
  tkDraft = null;
  tkTrain(t, was);
  tkPouch();
  tkChanged();
}
// A train ticket on a travel day also sets that day's "My train", when it has no time yet or still
// has this ticket's old one.
function tkTrain(t, was) {
  const dates = rdDates();
  if (t.kind !== 'train' || !t.day || !t.at || !dates) return;
  const d = rdDayList()[tpDays(dates.first, t.day)];
  const to = d?.to || d?.night;
  if (!to) return;
  // An evening ticket where a night ride goes is that ride.
  if (d.to && t.at >= '17:00') tvNightSet(nightKey(d.city, to), true);
  const key = tvTimeKey(t.day, d.city, to),
    now = lvGet(key);
  if (!now || (was?.day === t.day && now === was.at)) lvSet(key, t.at);
}

// ---------------------------------------------------------------- where it is
// A table or a show the guide does not know has no road to it, so no "leave by". Its address, found
// once on the map search the stay uses (one search a tap), gives it both.
const tkMoves = () => ['train', 'flight'].includes(tkDraft?.kind);
function tkWhereHtml(t) {
  const known = validPlace(t?.place);
  return `<div class="field tk-where"${tkMoves() || known ? ' hidden' : ''}><label for="tk-where">Where is it?</label><div class="tk-find"><input id="tk-where" maxlength="160" placeholder="Name or address" value="${esc(tkDraft.spot?.label || '')}"><button type="button" class="btn light" data-action="tk-find">${icon('search')} Find</button></div><div class="tk-found" role="status">${tkSpotHtml()}</div></div>`;
}
const tkSpotHtml = () =>
  tkDraft.spot
    ? `<p class="tk-spot">${icon('check')}<span>${esc(tkDraft.spot.address || tkDraft.spot.label)}</span></p>`
    : '';
async function tkFind() {
  const q = $('#tk-where')?.value.trim(),
    box = $('.tk-found'),
    draft = tkDraft;
  if (!q || !box || !draft) return;
  if (!navigator.onLine) return void (box.textContent = 'The map search needs signal.');
  const dates = rdDates(),
    day = $('#tk-day').value,
    d = dates && day ? rdDayList()[tpDays(dates.first, day)] : null,
    city = (d?.to || d?.city)?.id || S.trip[0];
  box.textContent = 'Looking…';
  let rows = null;
  try {
    rows = city ? await photonFind(q, city) : [];
  } catch {
    // Said below.
  }
  if (draft !== tkDraft || !box.isConnected) return;
  draft.found = rows || [];
  box.innerHTML = rows?.length
    ? rows
        .slice(0, 4)
        .map(
          (p, i) =>
            `<button type="button" data-action="tk-spot" data-key="${i}">${icon('pin')}<span><b>${esc(p.label)}</b><small>${esc(p.address)}</small></span></button>`,
        )
        .join('')
    : `<p>${rows ? 'Nothing found. Try the street address.' : 'The map search did not answer. Try again in a moment.'}</p>`;
}
function tkRemove(id) {
  const was = tkList();
  if (!tkWrite(was.filter((t) => t.id !== id))) return;
  tkPouch();
  tkChanged();
  toast('Ticket removed.', {
    label: 'Undo',
    run() {
      tkWrite(was);
      if ($('.tk-sheet')) tkPouch();
      tkChanged();
    },
  });
}
// What shows tickets elsewhere: the Next up line, the travel day's train and the Ready row.
function tkChanged() {
  if (location.hash.startsWith('#/trip')) rerenderTrip();
  huRefresh();
  brFlag();
}

// ---------------------------------------------------------------- where it is opened from
function tkReadyRow() {
  const n = tkList().filter((t) => !t.day || t.day >= tlToday()).length;
  return {
    id: 'tickets',
    ico: 'ticket',
    title: 'Your tickets',
    short: n ? `${n} kept on this phone` : 'QR codes and bookings in one place',
    more: `<p>A screenshot of each one, ready with no signal.${rdDayList().some((d) => d.to && tvLeg(d.city, d.to)?.opens === 'ex') ? ' On the Shinkansen, each of you needs your own.' : ''}</p><div class="fd-actions"><button type="button" class="btn light small" data-action="tk-pouch">${icon('ticket')} ${n ? 'Open my tickets' : 'Add a ticket'}</button></div>`,
  };
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="tk-"]');
  if (!b) return;
  const { action, id, key } = b.dataset;
  if (action === 'tk-pouch') tkPouch();
  else if (action === 'tk-new') tkForm();
  else if (action === 'tk-show') {
    e.preventDefault();
    tkShow(id);
  } else if (action === 'tk-start') tkStartSet(id);
  else if (action === 'tk-tell') tkTell();
  else if (action === 'tk-move') tkMove(id);
  else if (action === 'tk-edit') {
    tkForm(id);
    if (key === 'where') $('#tk-where')?.focus();
  } else if (action === 'tk-find') tkFind();
  else if (action === 'tk-spot' && tkDraft?.found[key]) {
    tkDraft.spot = tkDraft.found[key];
    $('#tk-where').value = tkDraft.spot.label;
    $('.tk-found').innerHTML = tkSpotHtml();
  } else if (action === 'tk-send') tkSend(id);
  else if (action === 'tk-remove') tkRemove(id);
  else if (action === 'tk-kind' && tkDraft) {
    tkDraft.kind = key;
    $('.tk-where').hidden = tkMoves();
    $('.tk-kinds').innerHTML = tkKindsHtml();
    $(`.tk-kind[data-key="${key}"]`)?.focus();
  } else if (action === 'tk-unpic' && tkDraft) {
    tkDraft.imgs = tkDraft.imgs.filter((x) => x !== key);
    tkPicsDraw();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.matches?.('.tk-file')) tkPicked(e.target);
});
// Typing another place lets go of the one found before; Enter searches instead of saving.
document.addEventListener('input', (e) => {
  if (e.target.id !== 'tk-where' || !tkDraft) return;
  tkDraft.spot = null;
  $('.tk-found').innerHTML = '';
});
document.addEventListener('keydown', (e) => {
  if (e.target.id !== 'tk-where' || e.key !== 'Enter') return;
  e.preventDefault();
  tkFind();
});
document.addEventListener('submit', (e) => {
  if (!e.target.matches?.('.tk-form')) return;
  e.preventDefault();
  tkSave(e.target);
});
