// A copy of your trip, bringing one back, and the earlier copies this phone keeps by itself.
// Everything planned here lives only in this browser until there is an account, and a browser can
// lose it: Safari clears a site left alone for seven days of use, phones get lost, tabs are private.
//
//   - Save a copy: one file with the plan, tickets and their pictures, notes and the log with its
//     photos. It goes wherever you send it and never through a server. Never the sign-in, nor what
//     friends wrote on a shared trip, which comes back with the account.
//   - Open a copy: adds what is missing and changes nothing that is here, or swaps the two. Either
//     way what was here is kept first as an earlier copy, so it can be undone.
//   - Earlier copies: the trip as it was on the last few days it was opened, on this phone only.
//   - One quiet reminder, once there is something to lose (kpOfferHtml).
//
// Two tabs, failed saves and what a version does not know are in src/app/00-keep.js. All of it is
// explained in docs/keeping-trips.md. The iPhone's home screen icon uses the same file and the same
// way in (src/homescreen.js).
const KP_CARRY = /^(tr-|roam-|rm-door:)[\w:.-]{0,80}$/;
// Only this browser's own business: marks of what it has fetched, asked or saved.
const KP_STAYS =
  /^tr-(homescreen|bigview-loc|hear-tip|offline-v1|home-visit|air-fc|wx-fc|kept|changed|bad:.*)$/;
const KP_NOTE = 'tr-kept'; // { at, worth, no, n }: the last copy saved, and "Not now"
const KP_DB = 'tandem-copies';
const KP_ID = /^t[a-z0-9]{6,30}$/;
const KP_DAY = 864e5;
let kpDbOpen = null,
  kpOut = null, // the file being made: { photos, blob, lost, done }
  kpIn = null; // a copy waiting for "Add" or "Swap"

function kpKeys() {
  try {
    return Object.keys(localStorage).filter((k) => KP_CARRY.test(k) && !KP_STAYS.test(k));
  } catch {
    return []; // storage is shut off here
  }
}
// What is kept, with what could not be saved laid over it from the screen.
function kpNow() {
  const keys = Object.fromEntries(kpKeys().map((k) => [k, localStorage.getItem(k)]));
  if (unsaved.has(STATE_KEY)) keys[STATE_KEY] = JSON.stringify(S);
  if (TL && !TL.shared && unsaved.has(TL_KEY)) keys[TL_KEY] = JSON.stringify(TL.log);
  return keys;
}
function kpRead(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
const kpList = (v) => (Array.isArray(v) ? v : []);
const kpSize = (n) =>
  n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`;
const kpWhen = (at) => stDate(tlToday(new Date(at)), { day: 'numeric', month: 'long' });
const kpN = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const kpHere = () => (hsPhone() ? 'phone' : 'computer');

// What a set of kept texts holds, in numbers and names.
function kpFacts(keys) {
  const s = cleanState(kpRead(keys[STATE_KEY] || 'null')),
    tickets = kpList(kpRead(keys[TK_KEY] || '[]'))
      .map(tkClean)
      .filter(Boolean),
    stops = kpList(kpRead(keys[TL_KEY] || '{}')?.stops)
      .map(tlClean)
      .filter(Boolean);
  return {
    s,
    tickets,
    stops,
    trip: s.hush.on ? 'A trip' : s.trip.length ? tpTitle(s.trip.map((id) => shortName(C[id]))) : '',
    saved: s.saved.length + s.shops.length,
    stays: Object.keys(s.stays).length,
    notes: Object.values(s.notes).filter(Boolean).length,
    photos: [...stops, ...s.past].reduce((n, x) => n + x.photos.length, 0),
  };
}
const kpAny = (f) =>
  Boolean(
    f.trip ||
      f.saved ||
      f.s.past.length ||
      f.s.aside.length ||
      f.stays ||
      f.notes ||
      f.tickets.length ||
      f.stops.length,
  );
// How much work is here, roughly: enough to tell "just looking" from "would hurt to lose".
const kpWorth = () =>
  S.trip.length +
  Object.keys(S.stays).length * 2 +
  Object.values(S.notes).filter(Boolean).length +
  tkList().length * 2 +
  S.past.length +
  S.aside.reduce((n, p) => n + p.trip.length + Object.keys(p.stays).length * 2, 0) +
  kpList(kpRead(lvGet(TL_KEY) || '{}')?.stops).length +
  Math.floor((S.saved.length + S.shops.length) / 4);
const kpFactsHtml = (f) =>
  `<ul class="kp-facts">${[
    ['route', f.trip],
    [
      'calendar',
      f.s.trip.length && f.s.startDate
        ? stDate(f.s.startDate, { day: 'numeric', month: 'long', year: 'numeric' })
        : '',
    ],
    ['calendar', f.s.aside.length && `${kpN(f.s.aside.length, 'other plan')} waiting`],
    ['globe', f.s.past.length && `${kpN(f.s.past.length, 'trip')} you took`],
    ['ticket', f.tickets.length && kpN(f.tickets.length, 'ticket')],
    ['heart', f.saved && kpN(f.saved, 'saved place')],
    ['key', f.stays && kpN(f.stays, 'place to sleep', 'places to sleep')],
    ['pencil', f.notes && kpN(f.notes, 'note')],
    ['pin', f.stops.length && `${kpN(f.stops.length, 'stop')} logged`],
    ['camera', f.photos && kpN(f.photos, 'trip photo')],
  ]
    .filter(([, t]) => t)
    .map(([i, t]) => `<li>${icon(i)}<span>${esc(t)}</span></li>`)
    .join('')}</ul>`;

// ---------------------------------------------------------------- making the file
// { app, schema: 2, at, keys, pics, photos }, written one picture to a line. It is ordinary JSON, but
// it can be made and read a picture at a time, so a long trip's photos never fill the phone's memory.
const kpData = (blob) =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
const kpBlob = (url) => {
  const m = /^data:(image\/[a-z+]{2,12});base64,([A-Za-z0-9+/=]+)$/.exec(url);
  try {
    return m && new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] });
  } catch {
    return null;
  }
};
async function kpPack(photos = true) {
  const keys = kpNow(),
    f = kpFacts(keys),
    at = new Date().toISOString(),
    head = {
      app: 'Tandem Roads',
      schema: 2,
      lines: 1,
      at,
      changed: lvGet('tr-changed') || at,
      keys,
    },
    parts = [JSON.stringify(head).slice(0, -1)];
  let lost = 0;
  const section = async (name, ids, get) => {
    parts.push(`,\n"${name}":{\n`);
    let first = true;
    for (const id of ids) {
      try {
        const line = `${first ? '' : ',\n'}${JSON.stringify(id)}:${JSON.stringify(await get(id))}`;
        parts.push(new Blob([line]));
        first = false;
      } catch {
        lost++; // said on the sheet: a copy must not claim a picture it does not hold
      }
    }
    parts.push('\n}');
  };
  await section('pics', [...new Set(f.tickets.flatMap((t) => t.imgs))], async (id) =>
    kpData(await tkGet(id)),
  );
  const own = [
    ...new Set([
      ...f.stops.flatMap((s) => s.photos.map((x) => x.id)),
      ...f.s.past.flatMap((p) => p.photos),
    ]),
  ].filter((id) => TLP_ID.test(id));
  await section('photos', photos ? own : [], async (id) => {
    const { blob, ...when } = await tlpGet(id);
    return { ...when, blob: await kpData(blob) };
  });
  parts.push('}\n');
  return { blob: new Blob(parts, { type: 'application/json' }), lost, f };
}
// To Files, Drive or a message on a phone; to the downloads elsewhere. '' when it was put off.
async function kpSend(blob, name) {
  const file = new File([blob], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'Saved';
    } catch (e) {
      if (e?.name === 'AbortError') return '';
    }
  }
  download(name, blob, 'application/json');
  return 'Saved to your downloads';
}
function kpNote(x) {
  const was = kpRead(lvGet(KP_NOTE) || 'null') || {};
  if (x) lvSet(KP_NOTE, JSON.stringify({ ...was, ...x }));
  return was;
}
const kpSaved = () => kpNote({ at: new Date().toISOString(), worth: kpWorth(), no: '', n: 0 });

// ---------------------------------------------------------------- the sheet
function kpSheetHtml() {
  const o = kpOut,
    f = o.f,
    at = kpNote().at;
  return `<div class="ca-sheet kp-sheet"><h2 tabindex="-1">${icon('shield')} Keep your trip safe</h2>${
    kpAny(f)
      ? `<p>It’s only in this ${hsApp() ? 'app' : 'browser'}, on this ${kpHere()}. A copy brings it back if either is lost.</p>${kpFactsHtml(f)}${f.photos ? `<label class="kp-pick"><input type="checkbox" data-kp-photos ${o.photos ? 'checked' : ''} ${o.done ? 'disabled' : ''}><span>With my trip photos</span></label>` : ''}${o.lost ? `<p class="ca-note">${icon('info')}<span>${kpN(o.lost, 'picture')} can’t be read here, so ${o.lost === 1 ? 'it isn’t' : 'they aren’t'} in the copy.</span></p>` : ''}${
          o.done
            ? `<p class="hs-ok" role="status">${icon('check')} ${o.done}</p><p>Keep it off this ${kpHere()} too: a cloud drive, or an email to yourself.</p>`
            : `<button type="button" class="btn" data-action="kp-save" ${o.blob ? '' : 'disabled'}>${icon('download')} Save a copy${o.blob ? ` · ${kpSize(o.blob.size)}` : ''}</button>`
        }<p class="ca-fine">${icon('shield')} Whoever opens it can read your booking numbers, addresses, door codes and notes. It isn’t locked.${S.with ? ' What you plan with friends stays with your account.' : ''}</p>${at && !o.done ? `<p class="ca-fine">Last copy: ${esc(kpWhen(at))}</p>` : ''}`
      : '<p>Nothing planned here yet. Have a copy from before?</p>'
  }<div class="kp-more"><button type="button" class="btn light small" data-action="import">${icon('upload')} Open a copy</button><button type="button" class="btn light small" data-action="kp-earlier">${icon('clock')} Earlier copies</button></div></div>`;
}
function kpDraw(html, label) {
  const at = $('.kp-sheet');
  if (!at) return showModal(html, label);
  at.outerHTML = html;
  $('.modal')?.setAttribute('aria-label', label);
  $('.kp-sheet h2')?.focus({ preventScroll: true });
}
const kpShow = () => kpDraw(kpSheetHtml(), 'Keep your trip safe');
// Made ready before the tap: Safari only shares what is there at that moment.
async function kpMake(photos) {
  const o = (kpOut = { photos, f: kpFacts(kpNow()) });
  kpShow();
  if (!kpAny(o.f)) return;
  try {
    Object.assign(o, await kpPack(photos));
  } catch {
    return toast('The copy could not be made here.');
  }
  if (kpOut === o && $('.kp-sheet')) kpShow();
}
const kpSheet = () => void kpMake(true);
async function kpSaveTap() {
  const o = kpOut;
  if (/Firefox/.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {});
  const done = await kpSend(o.blob, `Tandem-Roads-Trip-${tlToday()}.json`);
  if (!done) return;
  o.done = done;
  kpSaved();
  if ($('.kp-sheet')) kpShow();
}

// ---------------------------------------------------------------- opening a file
// { keys, at, changed, whole, pics }: pics(each) calls each(kind, id, value) for every picture.
async function kpOpen(file) {
  const head = await file.slice(0, 12e6).text(),
    one = head.indexOf('\n');
  // Our own, a picture to a line.
  if (one > 0 && head[one - 1] === ',' && /"lines":1[,}]/.test(head.slice(0, 200))) {
    const h = kpRead(head.slice(0, one - 1) + '}');
    if (!(await file.slice(-8).text()).endsWith('}\n'))
      throw Error('This copy is cut short. Download it again.');
    return kpCheck(h, (each) => kpLines(file, each));
  }
  if (file.size > 60e6) throw Error('That file is too large to be a trip.');
  return kpCheck(kpRead(await file.text()));
}
function kpCheck(got, pics) {
  if (!isMap(got) || !['Tandem Roads', 'Roam Atlas'].includes(got.app))
    throw Error('That is not a trip from this app.');
  // The plan alone: an older backup, or "Download everything".
  const plan = got.schema === 1 ? got.state : got.schema ? null : got.thisDevice?.trip || got.trip;
  if (isMap(plan))
    return {
      keys: { [STATE_KEY]: JSON.stringify(plan) },
      at: got.exportedAt || got.exported,
      pics: () => {},
    };
  if (got.schema !== 2 || !isMap(got.keys)) throw Error('That is not a trip from this app.');
  return {
    // Only what this app writes itself, in the shape it writes it.
    keys: Object.fromEntries(
      Object.entries(got.keys).filter(
        ([k, v]) => KP_CARRY.test(k) && !KP_STAYS.test(k) && typeof v === 'string',
      ),
    ),
    at: got.at,
    changed: got.changed,
    whole: true,
    pics:
      pics ||
      (async (each) => {
        for (const kind of ['pics', 'photos'])
          for (const [id, v] of Object.entries(isMap(got[kind]) ? got[kind] : {}))
            await each(kind, id, v);
      }),
  };
}
async function kpLines(file, each) {
  const words = new TextDecoder();
  let rest = '',
    kind = '';
  for (let at = 0; at < file.size; at += 4e6) {
    const lines = (
      rest + words.decode(await file.slice(at, at + 4e6).arrayBuffer(), { stream: true })
    ).split('\n');
    rest = lines.pop();
    for (const line of lines) {
      const open = /^"(pics|photos)":\{$/.exec(line);
      if (open) kind = open[1];
      else if (kind && line.startsWith('"')) {
        const [[id, v]] = Object.entries(kpRead(`{${line.replace(/,$/, '')}}`) || { '': 0 });
        await each(kind, id, v);
      }
    }
  }
}

// ---------------------------------------------------------------- two copies into one
// Here stays as it is; there fills the gaps.
function kpFill(here, there) {
  if (here === undefined || here === null || here === '') return there;
  if (Array.isArray(here) && Array.isArray(there)) {
    const name = (x) => (isMap(x) && (x.id || x.uid)) || JSON.stringify(x),
      left = new Map();
    here.forEach((x) => left.set(name(x), (left.get(name(x)) || 0) + 1));
    return [
      ...here,
      ...there.filter((x) => {
        const n = left.get(name(x)) || 0;
        left.set(name(x), n - 1);
        return n < 1;
      }),
    ];
  }
  if (isMap(here) && isMap(there))
    return Object.fromEntries(
      [...new Set([...Object.keys(here), ...Object.keys(there)])].map((k) => [
        k,
        Object.hasOwn(here, k) ? kpFill(here[k], there[k]) : there[k],
      ]),
    );
  return here;
}
const kpSame = (a, b) => a.trip.some((id) => b.trip.includes(id));
function kpFillState(here, there) {
  if (!here.trip.length) {
    // No plan here: theirs whole, with the hearts and notes of both.
    here = {
      ...there,
      saved: here.saved,
      shops: here.shops,
      visited: here.visited,
      past: here.past,
      notes: here.notes,
      stays: here.stays,
      checklist: here.checklist,
      aside: here.aside,
    };
  }
  const out = kpFill(here, there);
  for (const [id, t] of Object.entries(there.notes)) out.notes[id] = noteBoth(here.notes[id], t);
  // Another trip's dates and friends are not this one's.
  if (!kpSame(here, there)) Object.assign(out, { startDate: here.startDate, with: here.with });
  return cleanState(out);
}
function kpFillKeys(here, there) {
  const out = { ...here };
  for (const [k, v] of Object.entries(there)) {
    if (!here[k]) out[k] = v;
    else if (k === STATE_KEY)
      out[k] = JSON.stringify(kpFillState(cleanState(kpRead(here[k])), cleanState(kpRead(v))));
    else {
      const [a, b] = [kpRead(here[k]), kpRead(v)];
      if (a && b && typeof a === 'object') out[k] = JSON.stringify(kpFill(a, b));
    }
  }
  return out;
}

// ---------------------------------------------------------------- bringing it in
async function kpTake(got) {
  if (!kpAny(kpFacts(kpNow()))) return kpKeep(got, 'swap');
  kpIn = got;
  const f = kpFacts(got.keys),
    mine = lvGet('tr-changed'),
    theirs = got.changed || got.at,
    ours = kpFacts(kpNow()),
    other = f.trip && ours.trip && !kpSame(f.s, ours.s),
    newer = mine && theirs && Date.parse(mine) > Date.parse(theirs);
  kpDraw(
    `<div class="ca-sheet kp-sheet"><h2 tabindex="-1">${icon('route')} Bring this copy in?</h2>${Date.parse(got.at) ? `<p>Saved ${esc(kpWhen(got.at))}. ${!mine || mine === theirs ? '' : newer ? `<b>This ${kpHere()} has newer changes.</b>` : 'It is newer than what’s here.'}</p>` : ''}${kpFactsHtml(f)}<div class="kp-ways"><button type="button" class="btn" data-action="kp-add">Add what’s missing</button><small>${other ? `${esc(f.trip)} goes after ${esc(ours.trip)}.` : 'Nothing here changes. Things you took out come back.'}</small><button type="button" class="btn light" data-action="kp-swap">Use the copy instead</button><small>What’s here is kept as an earlier copy.</small></div></div>`,
    'Bring this copy in',
  );
}
// how: 'add' or 'swap'. All or nothing, and never without a way back to what was here.
async function kpKeep(got, how) {
  const before = kpNow(),
    had = kpAny(kpFacts(before)),
    next =
      how === 'add'
        ? kpFillKeys(before, got.keys)
        : got.whole
          ? got.keys
          : { ...before, ...got.keys },
    fresh = { pics: [], photos: [] };
  let back = '';
  if (had) {
    back = await kpCopy('before').catch(() => '');
    if (!back) return toast('No room to keep what’s here first. Save a copy, then try again.');
  }
  try {
    // Pictures first: with no room for them, nothing here has changed yet.
    await got.pics(async (kind, id, v) => {
      const pic = kind === 'pics',
        blob = (pic ? KP_ID : TLP_ID).test(id) && kpBlob(String((pic ? v : v?.blob) || ''));
      if (!blob) return;
      if (await (pic ? tkGet(id) : tlpGet(id))) return;
      if (pic) await tkKeep(id, blob);
      else await tlpPut(id, { blob, date: validDate(v.date) ? v.date : '', t: tlTime(v.t) });
      fresh[kind].push(id);
    });
    kpWrite(next);
  } catch {
    kpWrite(before);
    if (fresh.pics.length)
      tkTx('readwrite', (s) => fresh.pics.forEach((id) => s.delete(id))).catch(() => {});
    if (fresh.photos.length) tlpDel(fresh.photos).catch(() => {});
    return toast(`This ${kpHere()} had no room for it. Nothing changed.`);
  }
  kpReload(
    had
      ? { back, say: how === 'add' ? 'Added what was missing.' : 'Your copy is in.' }
      : { say: 'Your trip is here.' },
  );
}
function kpWrite(keys) {
  kpKeys().forEach((k) => Object.hasOwn(keys, k) || localStorage.removeItem(k));
  for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, v);
  localStorage.setItem('tr-changed', new Date().toISOString());
}
function kpReload(said) {
  unsaved.clear();
  try {
    sessionStorage.setItem('kp-said', JSON.stringify(said));
  } catch {}
  history.replaceState(null, '', '#/trip');
  location.reload();
}

// ---------------------------------------------------------------- earlier copies, on this phone
function kpDb() {
  kpDbOpen ||= new Promise((ok, no) => {
    if (!window.indexedDB) return no(new Error('no IndexedDB'));
    const r = indexedDB.open(KP_DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('copies');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }).catch((e) => {
    kpDbOpen = null;
    throw e;
  });
  return kpDbOpen;
}
async function kpTx(mode, fn) {
  const db = await kpDb();
  return new Promise((ok, no) => {
    const tx = db.transaction('copies', mode),
      out = fn(tx.objectStore('copies'));
    tx.oncomplete = () => ok(out?.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
// Newest first: { at, keys }.
const kpCopies = async () => (await kpTx('readonly', (s) => s.getAll())).reverse();
// The newest three, then one a day, ten at most and a month at the longest.
function kpSpare(list) {
  const days = new Set();
  let n = 0;
  return list.filter((c, i) => {
    const day = c.at.slice(0, 10),
      keep = i < 3 || (n < 10 && !days.has(day) && Date.now() - Date.parse(c.at) < 30 * KP_DAY);
    days.add(day);
    if (keep) n++;
    return !keep;
  });
}
// Keeps what is here now: 'before' a copy comes in always, otherwise at most every six hours, and
// on 'open' the plan as the app found it.
// Answers with the copy's time, which is its name.
async function kpCopy(why) {
  const keys = kpNow();
  if (why === 'open' && stateOpen && !stateBad) keys[STATE_KEY] = stateOpen;
  if (!kpAny(kpFacts(keys))) return '';
  const list = await kpCopies(),
    last = list[0];
  if (last && sameData(last.keys, keys)) return last.at;
  if (why !== 'before' && last && Date.now() - Date.parse(last.at) < KP_DAY / 4) return last.at;
  const at = new Date().toISOString(),
    gone = kpSpare([{ at }, ...list]);
  await kpTx('readwrite', (s) => {
    s.put({ at, keys }, at);
    gone.forEach((c) => s.delete(c.at));
  });
  return at;
}
// Pictures an earlier copy still points to stay, even when no ticket or stop here does.
async function kpHeld() {
  const ids = new Set();
  for (const { keys } of await kpCopies())
    for (const k of [TK_KEY, TL_KEY, STATE_KEY])
      for (const [id] of (keys[k] || '').matchAll(/\b[tu][a-z0-9]{6,30}\b/g)) ids.add(id);
  return ids;
}
// Old enough to be left over, and not something another tab is adding just now (the name starts with
// its time). Nothing is cleared away while a list could not be read.
const kpOld = (id) =>
  parseInt(id.slice(1, 9), 36) < Date.now() - KP_DAY &&
  !Object.keys(localStorage).some((k) => k.startsWith('tr-bad:'));

// One that holds a surprise says nothing while that is put away (src/app/09-hush.js).
const kpShown = async () =>
  (await kpCopies().catch(() => [])).filter((c) => !kpFacts(c.keys).s.trip.some(qtAwayCity));
let kpGone = null; // copies just deleted, while Undo shows
async function kpEarlier() {
  const list = await kpShown();
  kpDraw(
    `<div class="ca-sheet kp-sheet"><h2 tabindex="-1">${icon('clock')} Earlier copies</h2><p>${list.length ? 'Your trip as it was. Going back keeps today’s too.' : `None yet. This ${kpHere()} keeps one on the days you open your trip.`}</p>${
      list.length
        ? `<ul class="kp-list">${list
            .map((c) => {
              const f = kpFacts(c.keys),
                d = new Date(c.at);
              return `<li><p><b>${esc(kpWhen(c.at))}, ${esc(lvClock(d.getHours() * 60 + d.getMinutes()))}</b><small>${esc([f.trip || 'No trip', f.tickets.length && kpN(f.tickets.length, 'ticket'), f.saved && `${f.saved} saved`].filter(Boolean).join(' · '))}</small></p><button type="button" class="btn light small" data-action="kp-back" data-id="${esc(c.at)}" aria-label="Go back to ${esc(kpWhen(c.at))}">Go back</button></li>`;
            })
            .join(
              '',
            )}</ul><p class="ca-fine">Kept on this ${kpHere()} for about a month, with things you’ve since deleted. If it’s lost, they go too: save a copy as well.</p><div class="kp-more"><button type="button" class="btn light small" data-action="export">${icon('download')} Save a copy</button><button type="button" class="btn light small" data-action="kp-clear">${icon('trash')} Delete these</button></div>`
        : ''
    }</div>`,
    'Earlier copies',
  );
}
async function kpBack(at) {
  const c = (await kpCopies().catch(() => [])).find((x) => x.at === at);
  if (c) await kpKeep({ keys: c.keys, whole: true, pics: () => {} }, 'swap');
}
async function kpClear() {
  kpGone = await kpCopies();
  await kpTx('readwrite', (s) => s.clear());
  await kpEarlier();
  toast('Earlier copies deleted.', {
    label: 'Undo',
    async run() {
      await kpTx('readwrite', (s) => kpGone.forEach((c) => s.put(c, c.at)));
      if ($('.kp-sheet')) kpEarlier();
    },
  });
}

// ---------------------------------------------------------------- the quiet reminder
// Once a trip holds real work and no copy has it, or a lot was added since. Never on the trip's own
// days, never beside the offer of the icon, and "Not now" three times is no.
function kpOfferHtml(dates) {
  if (dates && dates.today >= dates.first && dates.today <= dates.last) return '';
  const k = kpNote(),
    worth = kpWorth(),
    since = (at) => (Date.now() - Date.parse(at)) / KP_DAY;
  if (worth < 8 || (k.n || 0) > 2 || (k.no && since(k.no) < 14 * k.n)) return '';
  if (k.at && (worth - (k.worth || 0) < 8 || since(k.at) < 14)) return '';
  return `<section class="hs-offer kp-offer" aria-label="Save a copy"><span class="hs-ico">${icon('shield')}</span><p><b>Save a copy of your trip</b><small>${
    hsIos() && !hsApp()
      ? 'Safari can clear it if you don’t open it for a week.'
      : k.at
        ? 'You’ve added a lot since the last one.'
        : `It’s only on this ${kpHere()}.`
  }</small></p><div class="hs-acts"><button type="button" class="btn small" data-action="export">Save a copy</button><button type="button" class="btn text small" data-action="kp-no">Not now</button></div></section>`;
}
// The Trip page with nothing on it, when this phone still has an earlier one: filled in once known.
const kpLastSlot = () => '<div class="kp-last" hidden></div>';
async function kpLastFill() {
  if (!$('.kp-last')) return;
  const c = (await kpShown()).find((x) => kpFacts(x.keys).trip),
    at = $('.kp-last');
  if (!c || !at) return;
  at.innerHTML = `<button type="button" class="inline-link" data-action="kp-earlier">${icon('clock')} Go back to ${esc(kpFacts(c.keys).trip)}</button>`;
  at.hidden = false;
}
// What the bar at the top opens while something could not be saved (src/bring.js).
function kpUnsavedSheet() {
  showModal(
    `<div class="ca-sheet kp-sheet"><h2 tabindex="-1">${icon('info')} Not saved yet</h2><p>This browser is full, or keeps nothing. Your last changes are only on this screen, so don’t close it yet.</p><ol class="hs-steps"><li><b>Free some space, then try again</b><button type="button" class="btn" data-action="kp-retry">Try again</button></li><li><b>Or save a copy</b><button type="button" class="btn light" data-action="export">${icon('download')} Save a copy</button></li></ol></div>`,
    'Not saved yet',
  );
}
function kpRetry() {
  persist();
  if (TL && !TL.shared) tlWrite();
  if (unsaved.has(STATE_KEY) || (TL && unsaved.has(TL_KEY))) return toast('Still no room.');
  unsaved.clear();
  brFlag();
  closeModal('user');
  toast('Saved.');
}
// ---------------------------------------------------------------- once the app is up
async function kpStart() {
  const said = kpRead(sessionStorage.getItem('kp-said') || 'null');
  if (said) {
    sessionStorage.removeItem('kp-said');
    toast(said.say, said.back ? { label: 'Undo', run: () => kpBack(said.back) } : null, 8000);
  } else if (stateBad)
    toast('Your plan could not be read.', { label: 'Get it back', run: kpEarlier }, 20000);
  const f = kpFacts(kpNow());
  if (!kpAny(f)) return;
  // Ask the browser to keep this. Chrome and Safari decide without a word; Firefox asks the person,
  // so there it waits for "Save a copy".
  if (!/Firefox/.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {});
  if (!stateBad) await kpCopy('open').catch(() => {});
}
// The app left open for days on end: a copy when it is picked up again.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) kpCopy('again').catch(() => {});
});
setTimeout(kpStart, 0);

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="kp-"]'),
    a = b?.dataset.action;
  if (a === 'kp-save') kpSaveTap();
  else if (a === 'kp-add' || a === 'kp-swap') {
    b.disabled = true;
    kpKeep(kpIn, a.slice(3)).finally(() => (b.disabled = false));
  } else if (a === 'kp-earlier') kpEarlier();
  else if (a === 'kp-back') kpBack(b.dataset.id);
  else if (a === 'kp-clear') kpClear();
  else if (a === 'kp-unsaved') kpUnsavedSheet();
  else if (a === 'kp-retry') kpRetry();
  else if (a === 'kp-no') {
    kpNote({ no: new Date().toISOString(), n: (kpNote().n || 0) + 1 });
    rerenderTrip();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.matches?.('[data-kp-photos]')) kpMake(e.target.checked);
});
