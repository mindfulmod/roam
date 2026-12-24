// Adding a highlight photo while on the trip, in one or two taps, from Today (the Route tab) and
// from the log when no stop is open. Highlights only, picked with the phone's own picker: no bulk
// upload (AM's rule).
//   1. tap the camera tile, pick a photo
//   2. it finds its stop by the time it was taken (or by now, with no time in the file): the stop
//      open now, or one logged that day around that time. Nothing more to tap.
//   3. a photo that fits no stop asks "Where was this?" with today's places as pictures, one tap
//      each. Photos from several moments go to the log's catch up instead (src/tlcatch.js).
// Everything is kept on this phone first (IndexedDB + the log in localStorage), so it works with
// no signal. On a trip logged with friends the photos join the group's visits the same way, go
// out through the trip's send queue (tlsync.js), and any traveller can still hide one.
const SN_PICK = 10;
const SN_GRACE = 15;
// Photos added a moment ago, so they can land with a small pop where they appear.
const snNew = new Set();
let snWait = null,
  snHand = null;

// The log this works on: the open log page's own (this phone's or a shared trip's), or else the
// one kept on this phone.
const snLive = () => TL || null;
const snLog = () => snLive()?.log || tlRead();
// The shared trip under way today, which Today's photos go to, when signed in.
const snShared = () => (bkSignedIn() ? tgPickLog(null) : '');
const snNowMins = () => stMins(tlNow());

// The stop a photo belongs to: on its day, from 15 minutes before arriving to 15 after leaving
// (a stop still open runs until now). The latest such stop wins, and it needs room for one more.
// With room false it finds the stop even when full, so a photo taken there is left out, not
// asked about as if it were somewhere else.
function snCover(log, shot, add, room = true) {
  const t = stMins(shot.t),
    today = tlToday();
  return (
    log.stops.findLast((s) => {
      if (s.date !== shot.date || s.away) return false;
      if (room && s.photos.length + (add.get(s) || 0) >= TLP_MAX) return false;
      const end = s.out ? stMins(s.out) : s.date === today ? Math.max(snNowMins(), t) : 24 * 60;
      return t >= stMins(s.in) - SN_GRACE && t <= end + SN_GRACE;
    }) || null
  );
}
// Photos that fit no stop, in moments: a gap of 45 minutes (the catch up's rule) starts a new one.
function snMoments(shots) {
  const out = [];
  for (const x of [...shots].sort(
    (a, b) => a.date.localeCompare(b.date) || stMins(a.t) - stMins(b.t),
  )) {
    const g = out.at(-1),
      last = g?.at(-1);
    if (g && last.date === x.date && stMins(x.t) - stMins(last.t) <= TLC_GAP) g.push(x);
    else out.push([x]);
  }
  return out;
}

// Today's photos, newest first, each with its stop's name and city.
function snShots(trip, cityId) {
  const today = tlToday(),
    stops = trip ? tsVisits(trip)?.visits || [] : tlRead().stops;
  return stops
    .filter((s) => s.date === today)
    .flatMap((s) =>
      s.photos
        .filter((x) => !x.hidden)
        .map((x) => ({
          ...x,
          name: s.name,
          date: s.date,
          cityId: P[s.place]?.cityId || cityId,
        })),
    )
    .reverse();
}
// The ones a postcard may use: on a trip with friends only those you took.
const snOwn = (shots, trip) => shots.filter((x) => !trip || x.mine);
// The postcard sheet (src/postcard.js, in the keepsake's file).
async function snPostcard(row) {
  const { trip, city } = row.dataset;
  try {
    await keepsakeLoad();
  } catch {
    return toast('That did not load. Check your connection and try again.');
  }
  pcOpen(snOwn(snShots(trip, city), trip), trip);
}

// Today's photo row on the Today card: a camera tile, a postcard once there is a photo to send,
// then today's photos, newest first.
function snTodayHtml(cityId, ids) {
  const trip = snShared(),
    href = trip ? `#/log?trip=${trip}` : tpPhoneLog(),
    shots = snShots(trip, cityId),
    card = snOwn(shots, trip).length
      ? `<button type="button" class="sn-add sn-card" data-action="sn-card">${icon('postcard')}<span>Postcard</span></button>`
      : '';
  const add = `<label class="sn-add${shots.length ? '' : ' sn-first'}">${icon('camera')}<span>${shots.length ? 'Add' : 'Add a photo'}</span><input type="file" accept="image/*" multiple class="sn-pick" aria-label="Add a photo from today"></label>`;
  return `<div class="sn-row" data-city="${esc(cityId)}" data-places="${esc(ids.join(','))}" data-trip="${esc(trip)}">${add}${card}${shots
    .slice(0, 12)
    .map(
      (x) =>
        `<a class="sn-shot" href="${esc(href)}" aria-label="${esc(x.name)}">${tlpImg(x.id).replace('<img ', `<img data-trip="${esc(trip)}" `)}</a>`,
    )
    .join('')}</div>`;
}
// The camera on the log's "I'm here" card, while no stop is open.
const snLogButton = () =>
  `<label class="st-act sn-add sn-logadd">${icon('camera')}<span>Add a photo</span><input type="file" accept="image/*" multiple class="sn-pick" aria-label="Add a photo"></label>`;

// Fills in the photos of the row and lets new ones pop.
function snFill(root = document) {
  const row = root.querySelector?.('.sn-row') || $('.sn-row');
  if (row) tlpFill(row);
  setTimeout(() => {
    snNew.clear();
    $$('.sn-new').forEach((e) => e.classList.remove('sn-new'));
  }, 900);
}
function snRedraw() {
  if (snLive()) return tlShow();
  const row = $('.sn-row');
  if (!row) return;
  const ids = (row.dataset.places || '').split(',').filter(validPlace);
  row.outerHTML = snTodayHtml(row.dataset.city, ids);
  snFill();
}

// Picked: shown at once as soft placeholders, kept small on the phone, then placed.
async function snPicked(input) {
  const files = [...(input.files || [])].filter((f) => f.type.startsWith('image/')),
    row = input.closest('.sn-row'),
    places = (row?.dataset.places || '').split(',').filter(validPlace),
    city = row?.dataset.city || '',
    trip = row?.dataset.trip || '';
  input.value = '';
  if (!files.length) return;
  // Today, on a trip with friends: the group's log takes it from here, with the same files.
  if (row && trip && tsId(trip)) {
    snHand = { files, places, city };
    location.hash = `#/log?trip=${trip}`;
    return;
  }
  return snPlace(files, row, places, city);
}
async function snPlace(files, row, places, city) {
  const n = Math.min(files.length, SN_PICK);
  row
    ?.querySelector('.sn-add')
    ?.insertAdjacentHTML(
      'afterend',
      '<span class="sn-shot sn-wait" aria-hidden="true"></span>'.repeat(n),
    );
  if (!row) toast('Adding…', null, 20000);
  const kept = await tlpAdd(files, SN_PICK, snLive()?.shared || ''),
    today = tlToday(),
    now = tlNow();
  // A photo with no time in it (a screenshot, a saved image) is taken as just now: it was picked
  // from today's screen, and the file's own date is often the day it was copied.
  for (const x of kept) if (x.guess) Object.assign(x, { date: today, t: now, guess: false });
  $$('.sn-wait').forEach((e) => e.remove());
  if (!kept.length) return toast('That photo could not be added. Try another, or free some space.');
  $('.toast')?.remove();
  const log = snLog(),
    add = new Map(),
    placed = [],
    rest = [],
    full = [];
  for (const x of kept) {
    const s = snCover(log, x, add);
    if (s) {
      add.set(s, (add.get(s) || 0) + 1);
      placed.push([s.uid, x]);
    } else {
      const f = snCover(log, x, add, false);
      if (f) full.push(f);
      else rest.push(x);
    }
  }
  const extra = files.length - n + full.length,
    plan = { placed, extra, skipped: n - kept.length };
  // Every photo was taken at a place that already holds five: offer the swap there.
  if (!placed.length && !rest.length && full.length) return snFull(full[0]);
  if (!rest.length) return snCommit(plan);
  const moments = snMoments(rest);
  // Several moments, or one on another day: the catch up sorts them out, a place at a time.
  if (moments.length > 1 || moments[0][0].date !== today) return snToCatch(plan, rest);
  snWait = { ...plan, shots: rest, city, places };
  snAsk();
}

function snFull(stop) {
  toast(`${stop.name} has ${TLP_MAX} photos already.`, {
    label: 'Swap one',
    run() {
      if (snLive()) return tlFix(stop.uid);
      snHand = { fix: stop.uid };
      location.hash = snShared() ? `#/log?trip=${snShared()}` : tpPhoneLog();
    },
  });
}
// "Where was this?": the photo, and today's places as pictures. One tap logs it there.
function snOptions(city, places) {
  const live = snLive(),
    done = new Set(
      snLog()
        .stops.filter((s) => s.date === tlToday())
        .map((s) => s.place),
    ),
    pool = [
      ...(live ? [tlSuggest()?.p?.id] : []),
      ...places,
      ...(live
        ? tlCandidates().map((p) => p.id)
        : [
            ...S.saved.filter((id) => P[id]?.cityId === city),
            ...(C[city]?.items || [])
              .map((x) => P[x.id])
              .filter((p) => p?.kind === 'see')
              .sort((a, b) => (popularityRank(a) ?? 999) - (popularityRank(b) ?? 999))
              .map((p) => p.id),
          ]),
    ];
  return [...new Set(pool)]
    .filter((id) => validPlace(id) && P[id].lat && !done.has(id))
    .slice(0, 4);
}
function snAsk() {
  const w = snWait,
    opts = snOptions(w.city, w.places);
  showModal(
    `<div class="sn-where"><div class="sn-peek">${w.shots
      .slice(0, 3)
      .map((x) => tlpImg(x.id))
      .join(
        '',
      )}</div><h2 id="modal-heading">Where was this?</h2><div class="sn-opts">${opts.map((id) => `<button type="button" class="sn-opt" data-action="sn-at" data-id="${id}">${photoTag(id, '', true, true)}<span>${esc(P[id].name)}</span></button>`).join('')}<button type="button" class="sn-opt sn-else" data-action="sn-else">${icon('search')}<span>Somewhere else</span></button></div></div>`,
    'Where was this?',
  );
  tlpFill($('.sn-where'));
}
// Logged at the place picked. Photos from the last hour with nothing open mean you are still there,
// so the stop stays open, as "I'm here" would. Older ones get a short stop around them.
function snAt(id) {
  const w = snWait;
  if (!w || !validPlace(id)) return;
  snWait = null;
  closeModal('user');
  const a = stMins(w.shots[0].t),
    b = stMins(w.shots.at(-1).t),
    log = snLog(),
    open = log.stops.some((s) => s.date === tlToday() && !s.out && !s.away),
    still = !open && snNowMins() - b <= 60;
  const stop = tlClean({
    place: id,
    uid: tlUid(),
    date: w.shots[0].date,
    in: tlcRound(a - 5),
    out: still ? '' : tlcRound(w.shots.length > 1 ? b + 5 : a + 30, true),
    est: !still,
  });
  if (stop) snCommit({ ...w, stop, extra: w.extra });
}
// Somewhere else: the log's catch up takes the photos that fit no stop, already kept.
function snToCatch(plan, rest) {
  if (plan.placed.length) snCommit({ ...plan, quiet: true });
  if (snLive()) return snCatch(rest);
  snHand = { rest };
  closeModal();
  location.hash = tpPhoneLog();
}
function snCatch(rest) {
  closeModal('user');
  TL.catch = { step: 2, n: rest.length, skipped: 0, groups: tlcGroups(rest) };
  TL.day = TL.catch.groups[0].date;
  tlShow();
  if (stStacked()) window.scrollTo({ top: 0 });
}
// The log page asks for photos handed over from Today once it is drawn (triplog.js).
function snResume() {
  const h = snHand;
  snHand = null;
  if (!h || !snLive()) return;
  if (h.fix) tlFix(h.fix);
  else if (h.rest?.length) snCatch(h.rest);
  else if (h.files?.length) snPlace(h.files, null, h.places, h.city);
}

// Everything goes in as one change, with one Undo. On the log page that is the log's own change
// (tlChange: saved, or on a shared trip queued to send); on Today it is this phone's log.
function snCommit({ placed = [], stop = null, shots = [], extra = 0, skipped = 0, quiet = false }) {
  const live = snLive(),
    log = live ? live.log : tlRead(),
    today = tlToday(),
    find = (uid) => log.stops.find((y) => y.uid === uid),
    hits = placed.filter(([uid]) => find(uid)),
    own = stop ? shots.slice(0, TLP_MAX).map((x) => ({ id: x.id, t: x.t, caption: '' })) : [],
    n = hits.length + own.length;
  if (!n) return;
  const names = new Set([...hits.map(([uid]) => find(uid).name), ...(stop ? [stop.name] : [])]),
    first =
      (stop?.date === today || hits.some(([uid]) => find(uid).date === today)) &&
      !log.stops.some((s) => s.date === today && s.photos.length),
    where = names.size === 1 ? [...names][0] : `${names.size} places`,
    left = extra + skipped + (stop ? Math.max(0, shots.length - TLP_MAX) : 0),
    msg = quiet
      ? 'Added.'
      : (first
          ? `Today’s first photo, at ${where}.`
          : `${n === 1 ? 'Added' : `${n} added`} to ${where}.`) +
        (left ? ` ${left} left out: a place holds ${TLP_MAX}.` : '');
  const apply = () => {
    for (const [uid, x] of hits) find(uid).photos.push({ id: x.id, t: x.t, caption: '' });
    if (stop) {
      log.stops.push({ ...stop, photos: own });
      if (live) live.day = stop.date;
    }
  };
  [...hits.map(([, x]) => x.id), ...own.map((x) => x.id)].forEach((id) => snNew.add(id));
  navigator.vibrate?.(12);
  if (live) return tlChange(apply, msg);
  const before = JSON.stringify(log.stops);
  apply();
  tlSort(log.stops);
  if (!keepWrite(TL_KEY, JSON.stringify(log)))
    return toast('This phone would not save the photo. Free some space and try again.');
  snRedraw();
  if (quiet) return;
  toast(msg, {
    label: 'Undo',
    run() {
      localStorage.setItem(TL_KEY, JSON.stringify({ v: 1, stops: JSON.parse(before) }));
      snRedraw();
    },
  });
}

document.addEventListener('change', (ev) => {
  if (ev.target.matches?.('input.sn-pick')) snPicked(ev.target);
});
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-action^="sn-"]');
  if (!b) return;
  if (b.dataset.action === 'sn-card') snPostcard(b.closest('.sn-row'));
  else if (b.dataset.action === 'sn-at') snAt(b.dataset.id);
  else if (b.dataset.action === 'sn-else' && snWait) {
    const w = snWait;
    snWait = null;
    snToCatch(w, w.shots);
  }
});
