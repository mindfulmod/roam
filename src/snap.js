// Adding a highlight photo while on the trip, in one or two taps, from Today (the Route tab) and
// from the log when no stop is open. Highlights only, picked with the phone's own picker: no bulk
// upload (AM's rule).
//   1. tap the camera tile, pick a photo
//   2. it finds its stop by the time it was taken (or by now, with no time in the file): the stop
//      open now, or one logged that day around that time. Nothing more to tap.
//   3. a photo that fits no stop asks "Where was this?" with today's places as pictures, one tap
//      each. Photos from several moments go to the log's catch up instead (src/tlcatch.js).
// Everything is kept on this phone first (IndexedDB + the log in localStorage), so it works with
// no signal. A trip logged with friends keeps its own photo button on the open stop (tlgroup.js).
const SN_PICK = 10;
const SN_GRACE = 15;
// Photos added a moment ago, so they can land with a small pop where they appear.
const snNew = new Set();
let snWait = null,
  snHand = null;

// The log this works on: the open log page's own (not a shared trip), or the one on this phone.
const snLive = () => (TL && !TL.shared ? TL : null);
const snLog = () => snLive()?.log || tlRead();
const snNowMins = () => stMins(tlNow());

// The stop a photo belongs to: on its day, from 15 minutes before arriving to 15 after leaving
// (a stop still open runs until now). The latest such stop wins, and it needs room for one more.
function snCover(log, shot, add) {
  const t = stMins(shot.t),
    today = tlToday();
  return (
    log.stops.findLast((s) => {
      if (s.date !== shot.date || s.photos.length + (add.get(s) || 0) >= TLP_MAX) return false;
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

// Today's photo row on the Today card: a camera tile, then today's photos, newest first.
function snTodayHtml(cityId, ids) {
  const today = tlToday(),
    shots = tlRead()
      .stops.filter((s) => s.date === today)
      .flatMap((s) => s.photos.map((x) => ({ ...x, name: s.name })))
      .reverse();
  const add = `<label class="sn-add${shots.length ? '' : ' sn-first'}">${icon('camera')}<span>${shots.length ? 'Add' : 'Add a photo'}</span><input type="file" accept="image/*" multiple class="sn-pick" aria-label="Add a photo from today"></label>`;
  return `<div class="sn-row" data-city="${esc(cityId)}" data-places="${esc(ids.join(','))}">${add}${shots
    .slice(0, 12)
    .map(
      (x) =>
        `<a class="sn-shot" href="${esc(tpPhoneLog())}" aria-label="${esc(x.name)}">${tlpImg(x.id)}</a>`,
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
    city = row?.dataset.city || '';
  input.value = '';
  if (!files.length) return;
  const n = Math.min(files.length, SN_PICK);
  row
    ?.querySelector('.sn-add')
    ?.insertAdjacentHTML(
      'afterend',
      '<span class="sn-shot sn-wait" aria-hidden="true"></span>'.repeat(n),
    );
  if (!row) toast('Adding…', null, 20000);
  const kept = await tlpAdd(files, SN_PICK, ''),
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
    rest = [];
  for (const x of kept) {
    const s = snCover(log, x, add);
    if (s) {
      add.set(s, (add.get(s) || 0) + 1);
      placed.push([s.uid, x]);
    } else rest.push(x);
  }
  const extra = files.length - n,
    plan = { placed, extra, skipped: n - kept.length };
  if (!rest.length) return snCommit(plan);
  const moments = snMoments(rest);
  // Several moments, or one on another day: the catch up sorts them out, a place at a time.
  if (moments.length > 1 || moments[0][0].date !== today) return snToCatch(plan, rest);
  snWait = { ...plan, shots: rest, city, places };
  snAsk();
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
  snHand = rest;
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
  const rest = snHand;
  snHand = null;
  if (rest?.length && snLive()) snCatch(rest);
}

// Everything goes in as one change, with one Undo.
function snCommit({ placed = [], stop = null, shots = [], extra = 0, skipped = 0, quiet = false }) {
  const live = snLive(),
    log = live ? live.log : tlRead(),
    before = JSON.stringify(log.stops),
    today = tlToday(),
    hadToday = log.stops.some((s) => s.date === today && s.photos.length);
  const names = new Set();
  for (const [uid, x] of placed) {
    const s = log.stops.find((y) => y.uid === uid);
    if (!s) continue;
    s.photos.push({ id: x.id, t: x.t, caption: '' });
    names.add(s.name);
  }
  if (stop) {
    stop.photos = shots.slice(0, TLP_MAX).map((x) => ({ id: x.id, t: x.t, caption: '' }));
    extra += Math.max(0, shots.length - TLP_MAX);
    log.stops.push(stop);
    names.add(stop.name);
  }
  tlSort(log.stops);
  const n = placed.length + (stop ? stop.photos.length : 0);
  if (!n) return;
  try {
    localStorage.setItem(TL_KEY, JSON.stringify(log));
  } catch {
    log.stops = JSON.parse(before);
    return toast('This phone would not save the photo. Free some space and try again.');
  }
  [...placed.map(([, x]) => x.id), ...(stop?.photos || []).map((x) => x.id)].forEach((id) =>
    snNew.add(id),
  );
  if (live && stop) live.day = stop.date;
  snRedraw();
  navigator.vibrate?.(12);
  if (quiet) return;
  const first = !hadToday && log.stops.some((s) => s.date === today && s.photos.length),
    where = names.size === 1 ? [...names][0] : `${names.size} places`,
    left = extra + skipped;
  toast(
    (first
      ? `Today’s first photo, at ${where}.`
      : `${n === 1 ? 'Added' : `${n} added`} to ${where}.`) +
      (left ? ` ${left} left out: a place holds ${TLP_MAX}.` : ''),
    {
      label: 'Undo',
      run() {
        const l = snLive() ? TL.log : null;
        if (l) l.stops = JSON.parse(before);
        localStorage.setItem(TL_KEY, JSON.stringify({ v: 1, stops: JSON.parse(before) }));
        snRedraw();
      },
    },
  );
}

document.addEventListener('change', (ev) => {
  if (ev.target.matches?.('input.sn-pick')) snPicked(ev.target);
});
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-action^="sn-"]');
  if (!b) return;
  if (b.dataset.action === 'sn-at') snAt(b.dataset.id);
  else if (b.dataset.action === 'sn-else' && snWait) {
    const w = snWait;
    snWait = null;
    snToCatch(w, w.shots);
  }
});
