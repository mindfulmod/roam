// Logging a trip together: this phone's copy of each shared trip, the changes waiting to be
// sent, and the photo files. The screens are in triplog.js and tlgroup.js; the reasons for each
// choice are in docs/trip-sync.md.
//   - Every change is kept on the phone first (localStorage, one store per account) and sent in
//     order, one at a time, whenever there is signal. Rows carry ids made here, so sending again
//     after a lost answer changes nothing.
//   - A trip's log comes back whole from trip_log(trip, version), or in a few bytes when nothing
//     changed. What is shown is that copy with the changes not yet sent laid on top.
//   - Each stop belongs to whoever logged it. Two taps at one place within the hour show as one
//     visit, with both names; a stop ends when the next one its logger was at begins, unless
//     someone said "we've left".
//   - Photos are fetched with your own sign-in, never through a link, and kept in IndexedDB
//     while you are signed in. Signing out keeps only what you have not sent yet.
const TS_KEY = 'tandem-trips-v1:';
const TS_FILES = 'tandem-trip-files';
const TS_EVERY = 30e3;
const TS_MERGE = 60;
let TS = null,
  tsPushing = null,
  tsRetryAt = 0,
  tsRetryWait = 0,
  tsTick = 0,
  tsSeen = '';
// Details of photos added on this phone, until they are in the queue: { id: { date, t, w, h } }.
const tsNew = {};

const tsUuid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
        (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16),
      );
const tsBlank = () => ({
  v: 1,
  trips: {},
  list: [],
  seen: [],
  needs: null,
  outbox: [],
  stuck: [],
  pick: '',
});
const tsTime = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
const tsText = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const tsId = (v) => (BK_UUID.test(v || '') ? v : '');

// ---------------------------------------------------------------- the store
function tsLoad(id = bkMyId()) {
  if (!id) return null;
  let d = null;
  try {
    d = JSON.parse(localStorage.getItem(TS_KEY + id) || 'null');
  } catch {}
  if (!d || d.v !== 1) d = tsBlank();
  for (const k of ['outbox', 'stuck', 'list', 'seen']) if (!Array.isArray(d[k])) d[k] = [];
  if (!d.trips || typeof d.trips !== 'object') d.trips = {};
  TS = { id, d };
  return d;
}
const tsStore = () => (TS && TS.id === bkMyId() ? TS.d : tsLoad());
// Read, change and write back in one go, so two open tabs never undo each other.
function tsEdit(fn) {
  const id = bkMyId(),
    d = tsLoad(id);
  if (!d) return false;
  const out = fn(d);
  try {
    localStorage.setItem(TS_KEY + id, JSON.stringify(d));
  } catch {
    TS = null;
    toast('This phone would not save the change. Free some space and try again.');
    return false;
  }
  return out === undefined ? true : out;
}
// Off a trip, or signed out: where your friends sleep goes from this phone's plan (dayplan.js put
// it there and noted what it took). A stay you set or changed yourself is yours, and stays. Called
// only when you left or the database said you are not on it, never when a copy is just tidied away.
function tsOffTrip(trip, t, left = true) {
  let changed = false;
  for (const [city, sig] of Object.entries(t?.stayTook || {}))
    if (S.stays[city] && JSON.stringify(S.stays[city]) === sig) {
      delete S.stays[city];
      changed = true;
    }
  if (left && S.with === trip) {
    S.with = '';
    changed = true;
  }
  if (changed) persist();
}
addEventListener('storage', (e) => {
  if (e.key && e.key === TS_KEY + bkMyId()) {
    TS = null;
    tsChanged();
  }
});
// One planned as a surprise is left out while it is put away.
const tsTrips = () => (tsStore()?.list || []).filter((t) => !qtAwayTrip(t.id));
const tsTrip = (id) => tsTrips().find((t) => t.id === id) || null;
const tsWaiting = (trip) =>
  (tsStore()?.outbox || []).filter((o) => !trip || o.trip === trip).length;
const tsStuck = (trip) => (tsStore()?.stuck || []).filter((s) => !trip || s.op.trip === trip);
function tsPick(trip) {
  tsEdit((d) => {
    d.pick = trip;
  });
}

// ---------------------------------------------------------------- what the database sent
// Only the shapes this app expects are kept, and every text is cut to its length.
function tsCleanLog(j) {
  const arr = (v) => (Array.isArray(v) ? v : []);
  return {
    version: Number(j.version) || 0,
    trip: {
      id: tsId(j.trip?.id),
      title: tsText(j.trip?.title, 80),
      starts: validDate(j.trip?.starts_on) ? j.trip.starts_on : '',
      ends: validDate(j.trip?.ends_on) ? j.trip.ends_on : '',
    },
    role: j.role === 'traveller' ? 'traveller' : 'viewer',
    travellers: arr(j.travellers)
      .filter((t) => tsId(t?.id))
      .map((t) => ({
        id: t.id,
        name: tsText(t.name, 40) || 'Someone',
        status: t.status === 'active' ? 'active' : 'invited',
      })),
    stops: arr(j.stops)
      .filter((s) => tsId(s?.id) && typeof s.place === 'string' && validDate(s.day) && tsTime(s.in))
      .map((s) => ({
        id: s.id,
        place: tsText(s.place, 120),
        day: s.day,
        in: s.in,
        out: tsTime(s.out),
        est: s.est === true,
        note: tsText(s.note, 1000),
        by: tsId(s.by),
        at: tsText(s.at, 40),
      })),
    places: arr(j.places)
      .filter((p) => typeof p?.id === 'string' && /^u-[0-9a-f-]{36}$/.test(p.id))
      .map((p) => ({
        id: p.id,
        name: tsText(p.name, 120) || 'A place',
        local: tsText(p.local, 120),
        lat: Number.isFinite(p.lat) ? p.lat : null,
        lon: Number.isFinite(p.lon) ? p.lon : null,
        city: validCity(p.city) ? p.city : '',
        osm: /^(node|way|relation)\/\d{1,12}$/.test(p.osm || '') ? p.osm : '',
        by: tsId(p.by),
      })),
    photos: arr(j.photos)
      .filter((p) => tsId(p?.id))
      .map((p) => ({
        id: p.id,
        stop: tsId(p.stop),
        by: tsId(p.by),
        caption: tsText(p.caption, 200),
        taken: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(p.taken || '') ? p.taken : '',
        w: Number(p.w) || 0,
        h: Number(p.h) || 0,
        hidden: p.hidden === true,
        mine: p.hidden_by_me === true,
      })),
    corrections: arr(j.corrections)
      .filter((c) => tsId(c?.id) && tsId(c.stop))
      .map((c) => ({
        id: c.id,
        stop: c.stop,
        by: tsId(c.by),
        place: typeof c.place === 'string' ? tsText(c.place, 120) : '',
        day: validDate(c.day) ? c.day : '',
        in: tsTime(c.in),
        out: tsTime(c.out),
        remove: c.remove === true,
        reason: tsText(c.reason, 200),
        status: ['open', 'accepted', 'declined'].includes(c.status) ? c.status : 'open',
        at: tsText(c.at, 40),
      })),
    absences: arr(j.absences)
      .filter((a) => tsId(a?.stop) && tsId(a.who))
      .map((a) => ({ stop: a.stop, who: a.who })),
  };
}
function tsCleanNeeds(j) {
  const arr = (v) => (Array.isArray(v) ? v : []),
    who = (t) => tsText(t, 40) || 'Someone';
  return {
    invites: arr(j?.invites)
      .filter((i) => tsId(i?.trip))
      .map((i) => ({
        trip: i.trip,
        title: tsText(i.title, 80),
        by: who(i.by),
        ready: i.ready === true,
      })),
    approvals: arr(j?.approvals)
      .filter((a) => tsId(a?.trip) && tsId(a.id))
      .map((a) => ({
        trip: a.trip,
        title: tsText(a.title, 80),
        id: a.id,
        name: who(a.name),
        by: who(a.by),
      })),
    viewers: arr(j?.viewers)
      .filter((a) => tsId(a?.trip) && tsId(a.id))
      .map((a) => ({
        trip: a.trip,
        title: tsText(a.title, 80),
        id: a.id,
        name: who(a.name),
        by: who(a.by),
      })),
    corrections: arr(j?.corrections)
      .filter((c) => tsId(c?.id) && tsId(c.trip))
      .map((c) => ({
        id: c.id,
        trip: c.trip,
        title: tsText(c.title, 80),
        stop: tsId(c.stop),
        by: who(c.by),
      })),
    // The plan (plan.js): polls waiting for your answer, and what you took on that is due soon.
    polls: arr(j?.polls)
      .filter((p) => tsId(p?.id) && tsId(p.trip))
      .map((p) => ({
        id: p.id,
        trip: p.trip,
        title: tsText(p.title, 80),
        question: tsText(p.question, 200),
        closes: tsText(p.closes, 40),
      })),
    due: arr(j?.due)
      .filter((p) => tsId(p?.id) && tsId(p.trip) && validDate(p.due))
      .map((p) => ({
        id: p.id,
        trip: p.trip,
        title: tsText(p.title, 80),
        kind: p.kind === 'booking' ? 'booking' : p.kind === 'pack' ? 'pack' : 'todo',
        what: tsText(p.what, 200),
        due: p.due,
      })),
  };
}
const tsNeeds = () => tsStore()?.needs || null;
const tsNeedCount = () => {
  const n = tsNeeds();
  return n
    ? n.invites.length +
        n.approvals.length +
        n.viewers.length +
        n.corrections.length +
        (n.polls?.length || 0) +
        (n.due?.length || 0)
    : 0;
};

// ---------------------------------------------------------------- getting news
async function tsPullTrips() {
  const r = await bkRpcOnce('my_trips');
  if (!r.ok || !Array.isArray(r.data)) return false;
  const off = [];
  tsEdit((d) => {
    d.list = r.data
      .filter((t) => tsId(t?.id))
      .map((t) => ({
        id: t.id,
        title: tsText(t.title, 80) || 'A trip',
        starts: validDate(t.starts_on) ? t.starts_on : '',
        ends: validDate(t.ends_on) ? t.ends_on : '',
        version: Number(t.version) || 0,
        n: Number(t.travellers) || 1,
      }));
    // Friends' stories shared with you (viewers.js) are kept too.
    const on = new Set([...d.list.map((t) => t.id), ...(d.seen || []).map((t) => t.id)]);
    for (const id of Object.keys(d.trips))
      if (!on.has(id) && !d.trips[id].fresh) {
        off.push([id, d.trips[id]]);
        delete d.trips[id];
      }
    if (d.pick && d.pick !== 'phone' && !on.has(d.pick) && !d.trips[d.pick]) d.pick = '';
  });
  for (const [id, t] of off) tsOffTrip(id, t);
  return true;
}
async function tsPullNeeds() {
  const r = await bkRpc('trip_needs');
  if (!r.ok || !r.data) return false;
  tsEdit((d) => {
    d.needs = tsCleanNeeds(r.data);
  });
  tgNeedsChanged();
  return true;
}
// On a poor signal two questions can be answered out of order. An answer to an older question never
// replaces a newer one's: it would take back what a friend just added until the next look.
let tsAsks = 0;
const tsAnswered = {};
function tsInOrder(key, ask) {
  if (tsAnswered[key] > ask) return false;
  tsAnswered[key] = ask;
  return true;
}
async function tsPullLog(trip) {
  const have = tsStore()?.trips[trip]?.log,
    t0 = Date.now(),
    ask = ++tsAsks,
    r = await bkRpc('trip_log', { p_trip: trip, p_version: have ? have.version : null });
  if (!r.ok) return false;
  if (!tsInOrder('log:' + trip, ask)) return true;
  const j = r.data,
    was = tsStore()?.trips[trip];
  let before = null;
  tsEdit((d) => {
    if (j === null) {
      // No longer on the trip (you left on another phone, or it was deleted).
      delete d.trips[trip];
      d.list = d.list.filter((t) => t.id !== trip);
      if (d.pick === trip) d.pick = '';
      return;
    }
    const t = (d.trips[trip] ||= { sent: [] });
    // Everything sent before this question is in its answer.
    t.sent = (t.sent || []).filter((o) => o.sentAt >= t0);
    t.at = Date.now();
    delete t.fresh;
    if (j.same) return;
    before = t.log || null;
    t.log = tsCleanLog(j);
    const row = d.list.find((x) => x.id === trip);
    if (row) Object.assign(row, { title: t.log.trip.title, version: t.log.version });
  });
  if (j === null) tsOffTrip(trip, was);
  if (before) tsNews(before, tsStore()?.trips[trip]?.log);
  splAway(trip);
  return true;
}
// A word when a suggestion of yours was answered, or a new one waits for you.
function tsNews(a, b) {
  const me = bkMyId();
  if (!a || !b) return;
  const was = new Map(a.corrections.map((c) => [c.id, c])),
    name = (id) => b.travellers.find((t) => t.id === id)?.name || 'Someone';
  for (const c of b.corrections) {
    const old = was.get(c.id);
    if (c.by === me && old?.status === 'open' && c.status !== 'open') {
      const s = b.stops.find((x) => x.id === c.stop) || a.stops.find((x) => x.id === c.stop),
        who = s ? name(s.by) : 'They';
      toast(
        c.status === 'accepted'
          ? `${who} took your suggestion.`
          : `${who} kept their version of the stop.`,
      );
    }
  }
}

// ---------------------------------------------------------------- sending
const tsIns = (table, body, conflict = 'id') =>
  bkAuthed(`/rest/v1/${table}?on_conflict=${conflict}`, {
    method: 'POST',
    body,
    prefer: 'resolution=ignore-duplicates,return=minimal',
  });
const tsFilePath = (trip, id) => `/storage/v1/object/trip-photos/${trip}/${id}.jpg`;
// Queue changes for a trip. Some cancel out changes not sent yet (a stop added then removed
// before there was signal never leaves the phone).
function tsQueue(trip, ops) {
  if (!ops.length) return true;
  const ok = tsEdit((d) => {
    for (const op of ops) tsFold(d.outbox, { ...op, trip, id: tsUuid(), at: Date.now() });
  });
  if (ok) tsKick();
  return ok;
}
function tsFold(box, op) {
  const open = (o) => !o.sending || Date.now() - o.sending > 60e3,
    find = (k, f) => box.findIndex((o) => o.k === k && o.trip === op.trip && open(o) && f(o)),
    drop = (f) => {
      for (let i = box.length - 1; i >= 0; i--) if (open(box[i]) && f(box[i])) box.splice(i, 1);
    };
  // The plan (plan.js): the last route sent stands, and so does your last answer to a poll.
  if (op.k === 'p:route') drop((o) => o.k === 'p:route' && o.trip === op.trip);
  else if (op.k === 'p:day')
    drop((o) => o.k === 'p:day' && o.trip === op.trip && o.city === op.city && o.n === op.n);
  else if (op.k === 'p:stay')
    drop((o) => o.k === 'p:stay' && o.trip === op.trip && o.city === op.city);
  else if (op.k === 'p:vote' || op.k === 'p:unvote')
    drop(
      (o) => (o.k === 'p:vote' || o.k === 'p:unvote') && o.trip === op.trip && o.item === op.item,
    );
  // Easing the trip (groupease.js): your last energy answer for a day and your last mark at a
  // meeting point stand; a meeting point or cost removed before it was sent never leaves.
  else if (op.k === 'p:genergy')
    drop((o) => o.k === 'p:genergy' && o.trip === op.trip && o.day === op.day);
  else if (op.k === 'p:gmark')
    drop((o) => o.k === 'p:gmark' && o.trip === op.trip && o.meet === op.meet);
  else if (op.k === 'p:gparty' || op.k === 'p:gtell')
    drop((o) => o.k === op.k && o.trip === op.trip);
  else if (op.k === 'p:gpick')
    drop((o) => o.k === 'p:gpick' && o.trip === op.trip && o.split === op.split);
  else if (op.k === 'p:gunmeet' || op.k === 'p:gunspend') {
    const add = op.k === 'p:gunmeet' ? 'p:gmeet' : 'p:gspend',
      id = op.meet || op.spend,
      i = find(add, (o) => o.row.id === id);
    if (i >= 0) {
      box.splice(i, 1);
      const split = box.find((o) => o.k === 'p:gsplit' && o.row.meet_id === id)?.row.id;
      drop((o) => o.meet === id || o.row?.meet_id === id);
      if (split) drop((o) => o.split === split || o.row?.split_id === split);
      return;
    }
  } else if (op.k === 'p:del') {
    const i = find('p:add', (o) => o.row.id === op.item);
    if (i >= 0) {
      box.splice(i, 1);
      drop((o) => o.item === op.item || o.row?.item_id === op.item);
      return;
    }
  }
  if (op.k === 'unstop') {
    const i = find('stop', (o) => o.row.id === op.stop);
    drop(
      (o) => (o.stop === op.stop && ['edit', 'close'].includes(o.k)) || o.row?.stop_id === op.stop,
    );
    if (i >= 0) {
      const j = box.findIndex((o) => o.k === 'stop' && o.row.id === op.stop);
      if (j >= 0) box.splice(j, 1);
      drop((o) => o.stop === op.stop);
      return;
    }
  } else if (op.k === 'edit') {
    const i = find('stop', (o) => o.row.id === op.stop);
    if (i >= 0) return Object.assign(box[i].row, op.patch);
    const j = find('edit', (o) => o.stop === op.stop);
    if (j >= 0) {
      box[j].patch = { ...box[j].patch, ...op.patch };
      box[j].prev = { ...op.prev, ...box[j].prev };
      return;
    }
  } else if (op.k === 'unphoto') {
    const i = find('photo', (o) => o.row.id === op.photo);
    if (i >= 0) {
      box.splice(i, 1);
      drop((o) => o.photo === op.photo);
      return;
    }
  } else if (op.k === 'rephoto') {
    const i = find('photo', (o) => o.row.id === op.photo);
    if (i >= 0) return Object.assign(box[i].row, op.patch);
  } else if (op.k === 'unfix') {
    const i = find('fix', (o) => o.row.id === op.fix);
    if (i >= 0) return void box.splice(i, 1);
  } else if (['away', 'back', 'hide', 'show'].includes(op.k)) {
    const other = { away: 'back', back: 'away', hide: 'show', show: 'hide' }[op.k],
      key = op.k === 'away' || op.k === 'back' ? 'stop' : 'photo',
      i = find(other, (o) => o[key] === op[key]);
    if (i >= 0) return void box.splice(i, 1);
  }
  box.push(op);
}
// The opposite of each change, newest first, for Undo.
function tsInvert(ops) {
  const back = {
    stop: (o) => ({ k: 'unstop', stop: o.row.id, row: o.row }),
    unstop: (o) => o.row && { k: 'stop', row: o.row },
    edit: (o) => ({ k: 'edit', stop: o.stop, patch: o.prev, prev: o.patch }),
    photo: (o) => ({ k: 'unphoto', photo: o.row.id, row: o.row }),
    unphoto: (o) => o.row && { k: 'photo', row: o.row },
    rephoto: (o) => ({ k: 'rephoto', photo: o.photo, patch: o.prev, prev: o.patch }),
    fix: (o) => ({ k: 'unfix', fix: o.row.id, row: o.row }),
    unfix: (o) => o.row && { k: 'fix', row: o.row },
    away: (o) => ({ k: 'back', stop: o.stop }),
    back: (o) => ({ k: 'away', stop: o.stop }),
    hide: (o) => ({ k: 'show', photo: o.photo }),
    show: (o) => ({ k: 'hide', photo: o.photo }),
  };
  return ops
    .map((o) => back[o.k]?.(o))
    .filter(Boolean)
    .reverse();
}
function tsKick(wait = 0) {
  clearTimeout(tsKick.t);
  tsKick.t = setTimeout(() => tsSync().catch(() => {}), wait);
}
async function tsSync() {
  if (!bkSignedIn()) return;
  await tsPush();
  const trip = TL?.shared;
  if (trip && navigator.onLine) await tsPullLog(trip);
  if (PL?.trip && navigator.onLine) await plPull(PL.trip);
  tsChanged(trip);
}
async function tsPush() {
  if (tsPushing) return tsPushing;
  const me = bkMyId();
  if (!me || !navigator.onLine) return;
  // Too soon after a failed try. The caller's kick replaced the retry's own timer, so set it again.
  if (Date.now() < tsRetryAt) return tsKick(tsRetryAt - Date.now() + 50);
  const run = async () => {
    for (let n = 0; n < 500; n++) {
      const op = tsLoad(me)?.outbox[0];
      if (!op || bkMyId() !== me) return;
      tsEdit((d) => {
        const o = d.outbox.find((x) => x.id === op.id);
        if (o) o.sending = Date.now();
      });
      const res = await tsSend(op, me);
      if (bkMyId() !== me) return;
      if (res === 'later') {
        tsRetryWait = Math.min(300e3, Math.max(4e3, tsRetryWait * 2));
        tsRetryAt = Date.now() + tsRetryWait;
        tsEdit((d) => {
          const o = d.outbox.find((x) => x.id === op.id);
          if (o) delete o.sending;
        });
        tsKick(tsRetryWait + 50);
        return;
      }
      tsRetryWait = 0;
      tsEdit((d) => {
        d.outbox = d.outbox.filter((x) => x.id !== op.id);
        if (res.why)
          d.stuck.push({ op: { ...op, sending: undefined }, why: res.why, at: Date.now() });
        else if (d.trips[op.trip])
          (d.trips[op.trip].sent ||= []).push({ ...op, sentAt: Date.now() });
      });
      tsChanged(op.trip);
    }
  };
  tsPushing = (
    navigator.locks?.request
      ? navigator.locks.request('tandem-outbox:' + me, { ifAvailable: true }, (l) => l && run())
      : run()
  )
    .catch(() => {})
    .finally(() => (tsPushing = null));
  return tsPushing;
}
// One change to the database. Returns { ok }, { why } (turned down: shown, never dropped
// silently) or 'later' (no signal, or the service is busy).
async function tsSend(op, me) {
  const t = op.trip;
  let r;
  if (op.k === 'place') r = await tsIns('places', { ...op.row, created_by: me });
  else if (op.k === 'stop') r = await tsIns('trip_stops', { ...op.row, trip_id: t, logged_by: me });
  else if (op.k === 'edit') r = await bkChange('trip_stops', `id=eq.${op.stop}`, op.patch);
  else if (op.k === 'close') r = await bkRpc('close_stop', { p_stop: op.stop, p_left: op.left });
  else if (op.k === 'unstop') r = await bkRemove('trip_stops', `id=eq.${op.stop}`);
  else if (op.k === 'photo') return tsSendPhoto(op, me);
  else if (op.k === 'rephoto') r = await bkChange('photos', `id=eq.${op.photo}`, op.patch);
  else if (op.k === 'unphoto') {
    r = await bkRemove('photos', `id=eq.${op.photo}`);
    // The file goes too. If that fails, the daily sweep removes it.
    if (r.ok) await bkAuthed(tsFilePath(t, op.photo), { method: 'DELETE' });
  } else if (op.k === 'hide')
    r = await tsIns('photo_hides', { photo_id: op.photo, hidden_by: me }, 'photo_id,hidden_by');
  else if (op.k === 'show')
    r = await bkRemove('photo_hides', `photo_id=eq.${op.photo}&hidden_by=eq.${me}`);
  else if (op.k === 'fix')
    r = await tsIns('trip_stop_corrections', { ...op.row, trip_id: t, proposed_by: me });
  else if (op.k === 'unfix') r = await bkRemove('trip_stop_corrections', `id=eq.${op.fix}`);
  else if (op.k === 'answer')
    r = await bkRpc('answer_stop_correction', { p_correction: op.fix, p_accept: op.accept });
  else if (op.k === 'away')
    r = await tsIns(
      'trip_stop_absences',
      { trip_id: t, stop_id: op.stop, account_id: me },
      'stop_id,account_id',
    );
  else if (op.k === 'back')
    r = await bkRemove('trip_stop_absences', `stop_id=eq.${op.stop}&account_id=eq.${me}`);
  else if (op.k.startsWith('p:')) return plSend(op, me);
  else return { why: 'This change is from a newer version of the app.' };
  return tsOutcome(r, op);
}
function tsOutcome(r, op) {
  if (r.ok) return { ok: true };
  if (!r.status || r.status >= 500 || r.status === 429 || r.status === 408 || r.status === 401)
    return 'later';
  // A stop or photo that went while a change to it waited has nothing left to change.
  if (r.data?.code === '23503' && ['edit', 'fix', 'away'].includes(op.k)) return { ok: true };
  if (r.status === 403 && ['close', 'hide'].includes(op.k)) return { ok: true };
  if (r.status === 403 && op.k === 'fix')
    return { why: 'The stop was removed, or changed hands, before your suggestion arrived.' };
  return { why: bkProblem(r) };
}
async function tsSendPhoto(op, me) {
  const rec = await tsFileGet(op.row.id).catch(() => null);
  if (!rec?.blob) return { why: 'That photo is no longer on this phone.' };
  if (!rec.sent) {
    const up = await bkAuthed(tsFilePath(op.trip, op.row.id), {
      method: 'POST',
      file: rec.blob,
      wait: 120e3,
    });
    // Already there: the answer to an earlier try was lost.
    const said = JSON.stringify(up.data || ''),
      there = up.status === 409 || /duplicate|already exists/i.test(said);
    if (!up.ok && !there) {
      if (up.status === 400 && /row-level security|unauthorized/i.test(said))
        return { why: 'Only people on the trip can add photos to it.' };
      if (up.status === 413 || /too large|maximum allowed size/i.test(said))
        return { why: 'That photo is too big to send.' };
      return tsOutcome(up, op);
    }
    await tsFilePut(op.row.id, { ...rec, sent: true }).catch(() => {});
  }
  let r = await tsIns('photos', { ...op.row, trip_id: op.trip, added_by: me });
  // The stop was removed meanwhile: the photo stays on the trip.
  if (!r.ok && r.data?.code === '23503' && op.row.stop_id)
    r = await tsIns('photos', { ...op.row, stop_id: null, trip_id: op.trip, added_by: me });
  return tsOutcome(r, op);
}
// A change that was turned down: send it again, or let it go.
function tsRetry(at) {
  tsEdit((d) => {
    const s = d.stuck.find((x) => x.at === at);
    if (!s) return;
    d.stuck = d.stuck.filter((x) => x !== s);
    d.outbox.push({ ...s.op, id: tsUuid() });
  });
  tsRetryAt = 0;
  tsKick();
}
function tsDrop(at) {
  tsEdit((d) => {
    d.stuck = d.stuck.filter((x) => x.at !== at);
  });
}

// ---------------------------------------------------------------- what is shown
const tsMe = () => bkMyId();
function tsApply(log, op, me) {
  const stop = (id) => log.stops.find((s) => s.id === id),
    photo = (id) => log.photos.find((p) => p.id === id),
    patch = (s, p) => {
      if ('day' in p) s.day = p.day;
      if ('arrived_at' in p) s.in = p.arrived_at;
      if ('left_at' in p) s.out = p.left_at || '';
      if ('place_id' in p) s.place = p.place_id;
      if ('est' in p) s.est = p.est;
      if ('note' in p) s.note = p.note || '';
    };
  if (op.k === 'place' && !log.places.some((p) => p.id === op.row.id))
    log.places.push({
      id: op.row.id,
      name: op.row.name,
      local: op.row.local_name || '',
      lat: op.row.lat,
      lon: op.row.lon,
      city: op.row.city_id || '',
      osm: op.row.osm_ref || '',
      by: me,
    });
  else if (op.k === 'stop' && !stop(op.row.id)) {
    const s = { id: op.row.id, place: '', day: '', in: '', out: '', est: false, note: '', by: me };
    patch(s, op.row);
    log.stops.push({ ...s, at: new Date(op.at).toISOString() });
  } else if (op.k === 'edit' && stop(op.stop)) patch(stop(op.stop), op.patch);
  else if (op.k === 'close') {
    const s = stop(op.stop);
    if (s && !s.out && op.left > s.in) s.out = op.left;
  } else if (op.k === 'unstop') {
    log.stops = log.stops.filter((s) => s.id !== op.stop);
    for (const p of log.photos) if (p.stop === op.stop) p.stop = '';
    log.corrections = log.corrections.filter((c) => c.stop !== op.stop);
    log.absences = log.absences.filter((a) => a.stop !== op.stop);
  } else if (op.k === 'photo' && !photo(op.row.id))
    log.photos.push({
      id: op.row.id,
      stop: op.row.stop_id || '',
      by: me,
      caption: op.row.caption || '',
      taken: (op.row.taken_at || '').slice(0, 16),
      w: op.row.width || 0,
      h: op.row.height || 0,
      hidden: false,
      mine: false,
    });
  else if (op.k === 'rephoto' && photo(op.photo)) {
    if ('caption' in op.patch) photo(op.photo).caption = op.patch.caption || '';
    if ('stop_id' in op.patch) photo(op.photo).stop = op.patch.stop_id || '';
  } else if (op.k === 'unphoto') log.photos = log.photos.filter((p) => p.id !== op.photo);
  else if (op.k === 'hide' && photo(op.photo))
    Object.assign(photo(op.photo), { hidden: true, mine: true });
  else if (op.k === 'show' && photo(op.photo))
    Object.assign(photo(op.photo), { hidden: false, mine: false });
  else if (op.k === 'fix' && !log.corrections.some((c) => c.id === op.row.id))
    log.corrections.push({
      id: op.row.id,
      stop: op.row.stop_id,
      by: me,
      place: op.row.place_id || '',
      day: op.row.day || '',
      in: op.row.arrived_at || '',
      out: op.row.left_at || '',
      remove: op.row.remove === true,
      reason: op.row.reason || '',
      status: 'open',
      at: new Date(op.at).toISOString(),
    });
  else if (op.k === 'unfix') log.corrections = log.corrections.filter((c) => c.id !== op.fix);
  else if (op.k === 'answer') {
    const c = log.corrections.find((x) => x.id === op.fix);
    if (!c || c.status !== 'open') return;
    c.status = op.accept ? 'accepted' : 'declined';
    if (!op.accept) return;
    if (c.remove) return tsApply(log, { k: 'unstop', stop: c.stop }, me);
    const s = stop(c.stop);
    if (!s) return;
    if (c.place) s.place = c.place;
    if (c.day) s.day = c.day;
    if (c.in) s.in = c.in;
    if (c.out) s.out = c.out;
    if (c.in || c.out) s.est = false;
  } else if (op.k === 'away' && !log.absences.some((a) => a.stop === op.stop && a.who === me))
    log.absences.push({ stop: op.stop, who: me });
  else if (op.k === 'back')
    log.absences = log.absences.filter((a) => !(a.stop === op.stop && a.who === me));
}
// The log as the database last sent it, with every change not yet confirmed laid on top.
function tsLog(trip) {
  const d = tsStore(),
    t = d?.trips[trip] || (tsTrip(trip) ? { sent: [] } : null),
    me = tsMe();
  if (!t) return null;
  const base = t.log || {
    version: 0,
    trip: { id: trip, title: tsTrip(trip)?.title || 'Our trip', starts: '', ends: '' },
    role: 'traveller',
    travellers: [{ id: me, name: ACCT?.me?.name || 'You', status: 'active' }],
    stops: [],
    places: [],
    photos: [],
    corrections: [],
    absences: [],
  };
  const log = JSON.parse(JSON.stringify(base));
  for (const op of [...(t.sent || []), ...d.outbox.filter((o) => o.trip === trip)])
    tsApply(log, op, me);
  return log;
}
// Where a stop is: a guide place, or one a member added.
function tsPlace(log, id) {
  const p = P[id];
  if (p)
    return {
      place: id,
      pid: id,
      name: p.name,
      area: p.area || '',
      city: p.cityId,
      lat: p.lat,
      lon: p.lon,
      osm: '',
      local: '',
    };
  const m = log.places.find((x) => x.id === id);
  if (!m || m.lat === null || m.lon === null) return null;
  const by = log.travellers.find((t) => t.id === m.by);
  return {
    place: '',
    pid: id,
    name: m.name,
    area: by ? (m.by === tsMe() ? 'Added by you' : `Added by ${by.name}`) : 'Added by the group',
    city: m.city,
    lat: m.lat,
    lon: m.lon,
    osm: m.osm,
    local: m.local,
  };
}
// The trip's visits, in the shape the log page draws (see tlClean in triplog.js), plus who
// logged them, who was there, suggestions, and the database rows behind each one.
function tsVisits(trip) {
  const log = tsLog(trip);
  if (!log) return null;
  const me = tsMe(),
    today = tlToday(),
    active = log.travellers.filter((t) => t.status === 'active').map((t) => t.id),
    rows = log.stops
      .map((s) => ({ ...s, at: s.at || '' }))
      .sort(
        (a, b) =>
          a.day.localeCompare(b.day) ||
          stMins(a.in) - stMins(b.in) ||
          a.at.localeCompare(b.at) ||
          a.id.localeCompare(b.id),
      ),
    groups = [];
  // Taps at the same place on the same day, while the first is still on and nobody has logged
  // anywhere else in between, are one visit.
  for (const r of rows) {
    const g = groups[groups.length - 1];
    if (g && g.day === r.day && g.place === r.place && stMins(r.in) <= g.end) {
      g.rows.push(r);
      g.end = Math.max(g.end, r.out ? stMins(r.out) : stMins(r.in) + TS_MERGE);
    } else
      groups.push({
        day: r.day,
        place: r.place,
        rows: [r],
        end: r.out ? stMins(r.out) : stMins(r.in) + TS_MERGE,
      });
  }
  const out = [];
  for (const g of groups) {
    const where = tsPlace(log, g.place);
    if (!where) continue;
    const ids = new Set(g.rows.map((r) => r.id)),
      loggers = [...new Set(g.rows.map((r) => r.by || ''))],
      away = new Set(log.absences.filter((a) => ids.has(a.stop)).map((a) => a.who)),
      people = active.filter((id) => loggers.includes(id) || !away.has(id)),
      mine = g.rows.find((r) => r.by === me),
      shut = g.rows
        .map((r) => r.out)
        .filter(Boolean)
        .sort(),
      photos = log.photos
        .filter((p) => ids.has(p.stop))
        .sort((a, b) => (a.taken || '').localeCompare(b.taken || ''))
        .map((p) => ({
          id: p.id,
          t: (p.taken || '').slice(11, 16),
          caption: p.caption,
          by: p.by,
          stop: p.stop,
          mine: p.by === me,
          hidden: p.hidden,
          hiddenByMe: p.mine,
          w: p.w,
          h: p.h,
          taken: p.taken,
        }));
    out.push({
      uid: g.rows[0].id,
      ...where,
      date: g.day,
      in: g.rows[0].in,
      out: shut.length ? shut[shut.length - 1] : '',
      left: shut.length > 0,
      est: g.rows.every((r) => r.est),
      note: mine ? mine.note : g.rows.length === 1 && !g.rows[0].by ? g.rows[0].note : '',
      notes: g.rows.filter((r) => r.note).map((r) => ({ by: r.by, text: r.note })),
      photos,
      rows: g.rows.map((r) => ({
        id: r.id,
        by: r.by,
        in: r.in,
        out: r.out,
        note: r.note,
        est: r.est,
      })),
      by: g.rows[0].by,
      loggers,
      mine: mine?.id || '',
      group: g.rows.some((r) => !r.by),
      people,
      away: !people.includes(me),
      fixes: log.corrections.filter((c) => ids.has(c.stop)),
    });
  }
  // A visit with no leaving time ends when the next one its logger was at begins; one left open
  // on an earlier day gets an hour, marked "about"; one still open today is where you are.
  for (let i = 0; i < out.length; i++) {
    const v = out[i];
    if (v.out) continue;
    const next = out.find(
      (w, j) =>
        j > i &&
        w.date === v.date &&
        stMins(w.in) > stMins(v.in) &&
        (v.group || v.loggers.some((id) => w.people.includes(id))),
    );
    if (next) v.out = next.in;
    else if (v.date < today) {
      v.out = tlT(Math.min(stMins(v.in) + 60, 23 * 60 + 59));
      v.est = true;
    }
  }
  return { log, visits: out, loose: log.photos.filter((p) => !p.stop), me };
}

// The place id for a stop: a guide place, or a member's place. A place someone on the trip
// already added (the same map entry, or the same name a few steps away) is used again, so two
// taps there are one visit; otherwise a new one is added to `ops`.
function tsPlaceFor(log, v, ops) {
  if (v.place && P[v.place]) return v.place;
  if (v.pid && !P[v.pid]) return v.pid;
  const made = ops.filter((o) => o.k === 'place').map((o) => ({ ...o.row, osm: o.row.osm_ref })),
    same = [...log.places, ...made].find(
      (m) =>
        (v.osm && m.osm === v.osm) || (tlPlain(m.name) === tlPlain(v.name) && stKm(m, v) < 0.15),
    );
  if (same) return same.id;
  const id = 'u-' + tsUuid();
  ops.push({
    k: 'place',
    row: {
      id,
      name: String(v.name || 'A place').slice(0, 120),
      local_name: v.local || null,
      lat: v.lat,
      lon: v.lon,
      city_id: v.city || null,
      country: C[v.city]?.country || null,
      osm_ref: v.osm || null,
    },
  });
  return id;
}
// The changes one edit on the log page makes, worked out by comparing the visits before and
// after it (triplog.js changes its list of stops the same way for both kinds of log).
function tsDiff(log, before, after) {
  const me = tsMe(),
    ops = [],
    B = new Map(before.map((v) => [v.uid, v])),
    A = new Map(after.map((v) => [v.uid, v])),
    can = (r) => r.by === me || !r.by,
    photoRow = (p, stop) => {
      const n = tsNew[p.id] || {};
      const date = n.date || p.taken?.slice(0, 10) || '',
        t = n.t || p.t || '';
      return {
        id: p.id,
        stop_id: stop || null,
        caption: p.caption || null,
        taken_at: validDate(date) && tsTime(t) ? `${date}T${t}:00` : null,
        width: n.w || p.w || null,
        height: n.h || p.h || null,
      };
    },
    placeFor = (v) => tsPlaceFor(log, v, ops);
  // Removed: your own rows (or the group's) go, with your photos on them.
  for (const v of before) {
    if (A.has(v.uid) || !v.rows) continue;
    for (const r of v.rows) {
      if (!can(r)) continue;
      for (const p of v.photos)
        if (p.mine && p.stop === r.id)
          ops.push({ k: 'unphoto', photo: p.id, row: photoRow(p, r.id) });
      ops.push({
        k: 'unstop',
        stop: r.id,
        row: {
          id: r.id,
          place_id: v.pid || v.place,
          day: v.date,
          arrived_at: r.in,
          left_at: r.out || null,
          est: r.est,
          note: r.note || null,
        },
      });
    }
  }
  for (const v of after) {
    const b = B.get(v.uid);
    // New: logged on this phone just now.
    if (!b) {
      if (v.rows) continue;
      const id = BK_UUID.test(v.uid) ? v.uid : tsUuid();
      ops.push({
        k: 'stop',
        row: {
          id,
          place_id: placeFor(v),
          day: v.date,
          arrived_at: v.in,
          left_at: v.out && (v.left || v.est) ? v.out : null,
          est: v.est === true,
          note: v.note || null,
        },
      });
      for (const p of v.photos) ops.push({ k: 'photo', row: photoRow(p, id) });
      continue;
    }
    if (!v.rows) continue;
    const target = v.rows.find((r) => r.by === me) || v.rows.find((r) => !r.by) || null,
      patch = {},
      prev = {};
    const put = (k, val, old) => {
      patch[k] = val;
      prev[k] = old;
    };
    if (target) {
      if (v.date !== b.date) put('day', v.date, b.date);
      if (v.in !== b.in) put('arrived_at', v.in, target.in);
      // A leaving time that was only a guess is kept once you save it.
      if (v.out !== b.out || (v.out && b.est && !b.left && !v.est))
        put('left_at', v.out || null, target.out || null);
      if (v.est !== b.est) put('est', v.est === true, target.est);
      if ((v.note || '') !== (b.note || '')) put('note', v.note || null, target.note || null);
      if (v.place !== b.place || (!v.place && v.name !== b.name))
        put('place_id', placeFor(v), b.pid || b.place);
      if (Object.keys(patch).length) ops.push({ k: 'edit', stop: target.id, patch, prev });
    } else {
      // Someone else's stop: anyone on the trip can say when it ended, and the first time stands.
      if (v.out && !b.left && (v.out !== b.out || (b.est && !v.est)))
        for (const r of v.rows) if (!r.out) ops.push({ k: 'close', stop: r.id, left: v.out });
      // A note of your own goes on a stop of your own at the same place, which shows as one.
      if ((v.note || '') !== (b.note || '') && v.note)
        ops.push({
          k: 'stop',
          row: {
            id: tsUuid(),
            place_id: b.pid || b.place,
            day: b.date,
            arrived_at: b.in,
            left_at: null,
            est: b.est === true,
            note: v.note,
          },
        });
    }
    const was = new Map(b.photos.map((p) => [p.id, p])),
      now = new Set(v.photos.map((p) => p.id));
    for (const p of v.photos) {
      const q = was.get(p.id);
      if (!q) ops.push({ k: 'photo', row: photoRow(p, target?.id || v.uid) });
      else if (q.mine && (p.caption || '') !== (q.caption || ''))
        ops.push({
          k: 'rephoto',
          photo: p.id,
          patch: { caption: p.caption || null },
          prev: { caption: q.caption || null },
        });
    }
    for (const q of b.photos)
      if (!now.has(q.id) && q.mine)
        ops.push({ k: 'unphoto', photo: q.id, row: photoRow(q, q.stop) });
  }
  return ops;
}

// ---------------------------------------------------------------- photo files
let tsDbOpen = null;
function tsDb() {
  if (!tsDbOpen)
    tsDbOpen = new Promise((ok, no) => {
      if (!window.indexedDB) return no(new Error('no IndexedDB'));
      const r = indexedDB.open(TS_FILES, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    }).catch((e) => {
      tsDbOpen = null;
      throw e;
    });
  return tsDbOpen;
}
async function tsTx(mode, fn) {
  const db = await tsDb();
  return new Promise((ok, no) => {
    const tx = db.transaction('files', mode),
      out = fn(tx.objectStore('files'));
    tx.oncomplete = () => ok(out?.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
const tsFileGet = async (id) => picOut(await tsTx('readonly', (s) => s.get(id)));
const tsFilePut = (id, rec) => picPut((v) => tsTx('readwrite', (s) => s.put(v, id)), rec);
const tsFileDel = (ids) => tsTx('readwrite', (s) => ids.forEach((id) => s.delete(id)));
async function tsFileAll() {
  const [keys, vals] = await Promise.all([
    tsTx('readonly', (s) => s.getAllKeys()),
    tsTx('readonly', (s) => s.getAll()),
  ]);
  return keys.map((k, i) => [k, picOut(vals[i])]);
}
// Someone else's photo: fetched with your own sign-in, three at a time, and kept for the trip.
const tsGetting = new Map();
let tsGettingN = 0;
function tsFetchPhoto(trip, id) {
  if (tsGetting.has(id)) return tsGetting.get(id);
  const job = (async () => {
    while (tsGettingN >= 3) await new Promise((r) => setTimeout(r, 150));
    tsGettingN++;
    try {
      const r = await bkAuthed(tsFilePath(trip, id).replace('/object/', '/object/authenticated/'), {
        blob: true,
        wait: 60e3,
      });
      if (!r.ok || !(r.data instanceof Blob) || !/^image\//.test(r.data.type)) return null;
      const rec = { blob: r.data, trip, who: tsMe(), mine: false, sent: true, added: Date.now() };
      await tsFilePut(id, rec).catch(() => {});
      return rec;
    } finally {
      tsGettingN--;
    }
  })().finally(() => tsGetting.delete(id));
  tsGetting.set(id, job);
  return job;
}
// A photo picked on this phone for a shared trip: kept here until it is sent, and after.
async function tsKeepPhoto(blob, when, trip = TL?.shared || '') {
  const id = tsUuid();
  let w = 0,
    h = 0;
  try {
    const img = await createImageBitmap(blob);
    [w, h] = [img.width, img.height];
    img.close?.();
  } catch {}
  await tsFilePut(id, {
    blob,
    trip,
    who: tsMe(),
    mine: true,
    sent: false,
    ...when,
    w,
    h,
    added: Date.now(),
  });
  tsNew[id] = { date: when.date, t: when.t, w, h };
  return id;
}

// Files this phone no longer needs: photos picked and then not used (a catch-up cancelled, a
// photo removed long ago) and others' photos that left the trip. A day's grace covers Undo.
async function tsTidyFiles() {
  const me = tsMe(),
    d = tsStore();
  if (!me || !d) return;
  const used = new Set(Object.keys(tsNew));
  for (const t of Object.values(d.trips)) {
    for (const p of t.log?.photos || []) used.add(p.id);
    for (const o of t.sent || []) if (o.row?.id) used.add(o.row.id);
  }
  for (const o of [...d.outbox, ...d.stuck.map((x) => x.op)]) if (o.row?.id) used.add(o.row.id);
  try {
    const old = Date.now() - 864e5,
      gone = (await tsFileAll())
        .filter(([k, r]) => r?.who === me && !used.has(k) && !((r.added || 0) > old))
        .map(([k]) => k);
    if (gone.length) await tsFileDel(gone);
  } catch {
    // Nothing to tidy without IndexedDB.
  }
}

// ---------------------------------------------------------------- moving the phone's log in
// The stops logged on this phone, as changes to a shared trip. Their photos are copied across
// before the phone's own log is cleared, so nothing is lost if it stops halfway.
// Moves `stops` from this phone's own log into shared trip `trip`. The rest of the phone's log,
// such as earlier trips, stays where it is.
async function tsBringLocal(trip, stops) {
  const me = tsMe(),
    log = tsLog(trip) || { places: [] },
    ops = [];
  if (!stops.length) return 0;
  for (const s of stops) {
    const id = tsUuid(),
      pid = tsPlaceFor(log, s, ops);
    ops.push({
      k: 'stop',
      row: {
        id,
        place_id: pid,
        day: s.date,
        arrived_at: s.in,
        left_at: s.out && (s.left || s.est) ? s.out : null,
        est: s.est,
        note: s.note || null,
      },
    });
    for (const x of s.photos) {
      const rec = await tlpGet(x.id).catch(() => null);
      if (!rec?.blob) continue;
      const pidPhoto = await tsKeepPhoto(
        rec.blob,
        { date: rec.date || s.date, t: x.t || rec.t || s.in },
        trip,
      );
      const n = tsNew[pidPhoto];
      ops.push({
        k: 'photo',
        row: {
          id: pidPhoto,
          stop_id: id,
          caption: x.caption || null,
          taken_at: `${n.date}T${n.t}:00`,
          width: n.w || null,
          height: n.h || null,
        },
      });
    }
  }
  if (!me || !tsQueue(trip, ops)) return -1;
  const moved = new Set(stops.map((s) => s.uid)),
    keep = tlRead().stops.filter((s) => !moved.has(s.uid));
  try {
    if (keep.length) localStorage.setItem(TL_KEY, JSON.stringify({ v: 1, stops: keep }));
    else localStorage.removeItem(TL_KEY);
  } catch {}
  tlpTidy(keep);
  return stops.length;
}

// ---------------------------------------------------------------- signing out, and the page
// Signing out keeps only what you have not sent yet; everyone else's photos and words go.
function tsSignedOut(id) {
  try {
    const d = tsLoad(id);
    for (const [trip, t] of Object.entries(d?.trips || {})) tsOffTrip(trip, t, false);
    if (d && (d.outbox.length || d.stuck.length))
      localStorage.setItem(
        TS_KEY + id,
        JSON.stringify({ ...tsBlank(), outbox: d.outbox, stuck: d.stuck }),
      );
    else localStorage.removeItem(TS_KEY + id);
  } catch {}
  TS = null;
  tsSeen = '';
  for (const k of Object.keys(tlpUrls))
    if (BK_UUID.test(k)) {
      URL.revokeObjectURL(tlpUrls[k]);
      delete tlpUrls[k];
    }
  tsFileAll()
    .then((all) =>
      tsFileDel(all.filter(([, r]) => r?.who === id && !(r.mine && !r.sent)).map(([k]) => k)),
    )
    .catch(() => {});
}
// Something arrived or was sent: draw the open log again, unless a sheet is open over it.
function tsChanged(trip) {
  plChanged(trip);
  if (!TL?.shared || (trip && trip !== TL.shared) || TL.catch || $('.modal-backdrop')) return;
  const v = tsVisits(TL.shared);
  if (!v) return renderTripLog(TL.day);
  if (tsSeenKey(v) === tsSeen) return tgSyncLine();
  tsShow(v);
}
const tsSeenKey = (v) =>
  JSON.stringify([
    v.visits,
    v.loose,
    tsWaiting(TL.shared),
    tsStuck(TL.shared).length,
    v.log.travellers,
    v.log.trip,
  ]);
// Draws the shared log from a fresh set of visits.
function tsShow(v) {
  tsSeen = tsSeenKey(v);
  TL.view = v;
  TL.log.stops = v.visits;
  tlShow();
}
// While a shared log is open: news every half minute, and at once when signal returns.
function tsWatch(on) {
  clearInterval(tsTick);
  if (!on) return;
  tsTick = setInterval(() => {
    if (document.visibilityState === 'visible' && navigator.onLine) tsSync().catch(() => {});
  }, TS_EVERY);
}
addEventListener('online', () => {
  // The tries that failed did so without signal: start afresh.
  tsRetryAt = tsRetryWait = 0;
  if (bkSignedIn()) tsKick(300);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && bkSignedIn() && TL?.shared) tsKick(200);
});
// Anything still waiting from before is sent as soon as the app opens with signal.
if (bkSignedIn() && tsWaiting()) setTimeout(() => tsKick(), 1500);
