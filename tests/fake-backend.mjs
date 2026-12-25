// A stand-in for the accounts project, for browser tests of the sign-in, invite and friends
// screens, and of logging a trip together. It answers the calls the app makes the way
// Supabase's sign-in service, database API and file storage do, from a small model kept in
// memory. The real rules are tested elsewhere: in supabase/tests (npm run test:db) and on a real
// local Supabase (tests/e2e, Accounts check).
import { randomUUID, randomBytes } from 'node:crypto';

export const FAKE_URL = 'https://backend.test';
export const FAKE_KEY = 'sb_publishable_test_0123456789';
const INVITE_ONLY =
  'Tandem Roads is invite-only for now. Ask a friend who uses it to send you an invite link.';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'apikey, authorization, content-type, prefer, x-client-info',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
};

// `at` is the server's clock (milliseconds), for tests whose phones run on a trip's dates.
export function fakeBackend({ founder = 'am@example.test', at = () => Date.now() } = {}) {
  const users = new Map(), // email -> { id, email }
    profiles = new Map(), // id -> row
    priv = new Map(), // id -> { travel_style, delete_after, age_band }
    admins = new Set(),
    friendships = [],
    invites = [],
    blocks = [],
    reports = [],
    codes = new Map(), // email -> the latest code sent
    access = new Map(), // access token -> user id
    refresh = new Map(), // refresh token -> user id
    calls = [];
  // Trips logged together (supabase/migrations/20261128000200_trip_log_sync.sql).
  const trips = new Map(), // id -> { id, title, starts_on, ends_on, log_version, created_at }
    travellers = [], // { trip_id, account_id, status, invited_by, created_at }
    approvals = [], // { trip_id, invitee_id, traveller_id }
    places = new Map(), // places members added: id -> row
    stops = new Map(), // id -> row
    photos = new Map(), // id -> row
    hides = [], // { photo_id, hidden_by }
    fixes = new Map(), // suggested corrections: id -> row
    absences = [], // { trip_id, stop_id, account_id }
    files = new Map(), // 'trip/photo.jpg' in the trip-photos bucket -> { body, type, owner }
    // Friends who did not travel (supabase/migrations/20261128000300_viewers.sql).
    settings = new Map(), // 'trip:account' -> sharing choice; none = 'travellers'
    viewers = [], // { trip_id, viewer_id, invited_by, created_at }
    viewerYes = [], // { trip_id, viewer_id, traveller_id, created_at }
    loves = [], // { trip_id, stop_id, account_id, created_at }
    comments = new Map(), // id -> { id, trip_id, stop_id, author_id, body, created_at }
    saves = [], // { trip_id, stop_id, account_id, created_at }
    // Planning together (supabase/migrations/20261128000400_trip_plan.sql).
    routes = new Map(), // trip -> { cities, starts_on, rev, updated_by, updated_at }
    items = new Map(), // id -> trip_plan_items row
    options = new Map(), // id -> { id, trip_id, item_id, label, position, created_at }
    votes = [], // { trip_id, item_id, account_id, option_id, created_at }
    ticks = [], // { trip_id, item_id, account_id }
    replies = new Map(), // id -> { id, trip_id, item_id, author_id, body, created_at }
    // Easing a trip with friends (supabase/migrations/20261206000100_group_ease.sql).
    energy = [], // { trip_id, account_id, day, level }
    meets = new Map(), // id -> { id, trip_id, added_by, day, at, place_id, label, lat, lng }
    marks = [], // { trip_id, meet_id, account_id, state, late_min, updated_at }
    spends = new Map(), // id -> { id, trip_id, added_by, paid_by, shared_by, amount, ... }
    // One shared day (supabase/migrations/20261223000100_shared_days.sql).
    days = new Map(), // 'trip:city:n' -> { trip_id, city_id, n, stops, updated_by, updated_at }
    stays = new Map(), // 'trip:city' -> { trip_id, city_id, label, address, lat, lng, updated_by }
    // Splitting up (supabase/migrations/20261223000200_split_and_regroup.sql).
    splits = new Map(), // id -> { id, trip_id, meet_id, day, starts_at, otherwise, ended_at }
    sides = new Map(), // id -> { id, trip_id, split_id, label, place_id, position }
    picks = [], // { trip_id, split_id, account_id, state, side_id }
    // Coming and going (supabase/migrations/20261225000100_come_and_go.sql).
    parties = [], // { trip_id, account_id, arrives_on, arrives_at, leaves_on, leaves_at, adults, kids }
    // What one of you told the group (supabase/migrations/20261225000200_shared_ways_and_tells.sql).
    tells = [], // { trip_id, account_id, food, work, pace }
    offline = { on: false }, // while on, every call fails as if there were no signal
    lose = { n: 0, path: '', method: '' }; // the next n matching calls lose their answer
  const now = () => new Date(at()).toISOString();
  const byId = (id) => [...users.values()].find((u) => u.id === id);
  const isMember = (id) => profiles.has(id);
  const leaving = (id) => Boolean(priv.get(id)?.delete_after);
  const blocked = (a, b) =>
    blocks.some(
      (x) =>
        (x.blocker_id === a && x.blocked_id === b) || (x.blocker_id === b && x.blocked_id === a),
    );
  const hasBlocked = (blocker, other) =>
    blocks.some((x) => x.blocker_id === blocker && x.blocked_id === other);
  const pair = (a, b) =>
    friendships.find(
      (f) =>
        (f.requester_id === a && f.addressee_id === b) ||
        (f.requester_id === b && f.addressee_id === a),
    );
  const friends = (a, b) => pair(a, b)?.status === 'accepted';
  const sees = (me, id) =>
    me === id || (!leaving(id) && (friends(me, id) || pair(me, id)?.addressee_id === me));
  const inviteFor = (code) => invites.find((i) => i.code === code);
  const inviteWorks = (i) =>
    i && !i.used_at && Date.parse(i.expires_at) > Date.now() && !leaving(i.inviter_id);

  function makeMember(id, name, band) {
    profiles.set(id, {
      id,
      display_name: name,
      home_city: null,
      bio: null,
      face: null,
      created_at: now(),
    });
    priv.set(id, { travel_style: [], delete_after: null, age_band: band });
  }
  function session(id) {
    const a = 'at-' + randomBytes(9).toString('hex'),
      r = 'rt-' + randomBytes(9).toString('hex');
    access.set(a, id);
    refresh.set(r, id);
    return {
      access_token: a,
      refresh_token: r,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id, email: byId(id).email },
    };
  }
  const eq = (q, k) => q.get(k)?.replace(/^eq\./, '');

  // ---------------------------------------------------------------- trips
  const traveller = (me, trip) =>
    travellers.some((t) => t.trip_id === trip && t.account_id === me && t.status === 'active');
  // The viewer rule, as private.is_viewer has it: listed, a yes from every traveller, and every
  // traveller's choice lets viewers in now ("after" once the end date has passed).
  const ORDER = ['travellers', 'viewers_after', 'viewers_live'];
  const choice = (trip, id) => settings.get(trip + ':' + id) || 'travellers';
  const actives = (trip) => travellers.filter((x) => x.trip_id === trip && x.status === 'active');
  const openOf = (trip) =>
    ORDER[Math.min(...actives(trip).map((x) => ORDER.indexOf(choice(trip, x.account_id))), 2)];
  const over = (trip) => {
    // As private.trip_over has it: the end date and the last day with a stop have both passed,
    // where the day ends last.
    const e = trips.get(trip)?.ends_on,
      day = (h) => new Date(at() + h * 36e5).toISOString().slice(0, 10),
      last = day(-12);
    return (
      Boolean(e) &&
      e < last &&
      ![...stops.values()].some((s) => s.trip_id === trip && s.day >= last && s.day <= day(24))
    );
  };
  const lettingIn = (trip) =>
    openOf(trip) === 'viewers_live' || (openOf(trip) === 'viewers_after' && over(trip));
  const isViewer = (me, trip) =>
    viewers.some((v) => v.trip_id === trip && v.viewer_id === me) &&
    actives(trip).length > 0 &&
    actives(trip).every((x) =>
      viewerYes.some(
        (a) => a.trip_id === trip && a.viewer_id === me && a.traveller_id === x.account_id,
      ),
    ) &&
    lettingIn(trip);
  const canSee = (me, trip) => traveller(me, trip) || isViewer(me, trip);
  const shows = (me, id) => !leaving(id) && !hasBlocked(me, id);
  const hidden = (photo) => hides.some((h) => h.photo_id === photo);
  // A viewer removed takes their part with them, unless they are now on the trip.
  function unview(trip, who) {
    for (let i = viewers.length - 1; i >= 0; i--)
      if (viewers[i].trip_id === trip && viewers[i].viewer_id === who) viewers.splice(i, 1);
    for (let i = viewerYes.length - 1; i >= 0; i--)
      if (viewerYes[i].trip_id === trip && viewerYes[i].viewer_id === who) viewerYes.splice(i, 1);
    if (travellers.some((x) => x.trip_id === trip && x.account_id === who)) return;
    talkGone(trip, who, true);
  }
  function talkGone(trip, who, withSaves) {
    for (const list of withSaves ? [loves, saves] : [loves])
      for (let i = list.length - 1; i >= 0; i--)
        if (list[i].trip_id === trip && list[i].account_id === who) list.splice(i, 1);
    for (const [k, c] of comments)
      if (c.trip_id === trip && c.author_id === who) comments.delete(k);
  }
  const bump = (trip) => {
    if (!trips.has(trip)) return;
    trips.get(trip).log_version++;
    trips.get(trip).plan_version = (trips.get(trip).plan_version || 0) + 1;
  };
  const planBump = (trip) =>
    trips.has(trip) && (trips.get(trip).plan_version = (trips.get(trip).plan_version || 0) + 1);
  const name = (id) => profiles.get(id)?.display_name || null;
  const refused = (table) => [
    403,
    { code: '42501', message: `new row violates row-level security policy for table "${table}"` },
  ];
  const plain = (v, lines = false) =>
    v == null ||
    !(lines ? /[\x01-\x09\x0b-\x1f\x7f-\x9f‪-‮⁦-⁩﻿]/ : /[\x01-\x1f\x7f-\x9f‪-‮⁦-⁩﻿]/).test(v);
  const unplain = (table, check) => [
    400,
    {
      code: '23514',
      message: `new row for relation "${table}" violates check constraint "${check}"`,
    },
  ];
  const hm = (t) => (t ? String(t).slice(0, 5) : null);
  const later = (a, b) => !a || !b || hm(b) > hm(a);
  function dropStop(id) {
    const s = stops.get(id);
    stops.delete(id);
    for (const p of photos.values()) if (p.stop_id === id) p.stop_id = null;
    for (const [k, c] of fixes) if (c.stop_id === id) fixes.delete(k);
    for (let i = absences.length - 1; i >= 0; i--)
      if (absences[i].stop_id === id) absences.splice(i, 1);
    return s;
  }
  // Leaving takes your part with you: photos, notes, suggestions and "I wasn't there" go, your
  // name comes off your stops, the places stay. Files are left for the daily sweep.
  function leave(trip, id) {
    for (const [k, p] of photos)
      if (p.trip_id === trip && p.added_by === id) {
        photos.delete(k);
        for (let i = hides.length - 1; i >= 0; i--) if (hides[i].photo_id === k) hides.splice(i, 1);
      }
    for (const s of stops.values())
      if (s.trip_id === trip && s.logged_by === id)
        Object.assign(s, { logged_by: null, note: null });
    for (const [k, c] of fixes) if (c.trip_id === trip && c.proposed_by === id) fixes.delete(k);
    for (let i = absences.length - 1; i >= 0; i--)
      if (absences[i].trip_id === trip && absences[i].account_id === id) absences.splice(i, 1);
    for (let i = hides.length - 1; i >= 0; i--)
      if (hides[i].hidden_by === id && photos.get(hides[i].photo_id)?.trip_id === trip)
        hides.splice(i, 1);
    talkGone(trip, id, false);
    planGone(trip, id);
    settings.delete(trip + ':' + id);
    for (let i = viewerYes.length - 1; i >= 0; i--)
      if (viewerYes[i].trip_id === trip && viewerYes[i].traveller_id === id) viewerYes.splice(i, 1);
  }
  // Leaving takes your votes, ticks, replies, notes and ideas; shared work stays with no name.
  function planGone(trip, id) {
    for (let i = votes.length - 1; i >= 0; i--)
      if (votes[i].trip_id === trip && votes[i].account_id === id) votes.splice(i, 1);
    for (let i = ticks.length - 1; i >= 0; i--)
      if (ticks[i].trip_id === trip && ticks[i].account_id === id) ticks.splice(i, 1);
    for (const [k, r] of replies) if (r.trip_id === trip && r.author_id === id) replies.delete(k);
    for (const [k, it] of items) {
      if (it.trip_id !== trip) continue;
      if (it.added_by === id && ['note', 'idea'].includes(it.kind)) {
        items.delete(k);
        continue;
      }
      for (const f of ['added_by', 'owner_id', 'done_by']) if (it[f] === id) it[f] = null;
    }
    if (routes.get(trip)?.updated_by === id) routes.get(trip).updated_by = null;
    for (const list of [energy, marks, picks])
      for (let i = list.length - 1; i >= 0; i--)
        if (list[i].trip_id === trip && list[i].account_id === id) list.splice(i, 1);
    for (const m of [...meets.values(), ...spends.values()])
      if (m.trip_id === trip && m.added_by === id) m.added_by = null;
    for (const d of [...days.values(), ...stays.values()])
      if (d.trip_id === trip && d.updated_by === id) d.updated_by = null;
    for (const i of items.values())
      if (i.trip_id === trip && i.who) i.who = i.who.filter((x) => x !== id);
  }
  const isOpenPoll = (it) => it?.kind === 'poll' && Date.parse(it.closes_at) > at();
  const secretResults = (trip) =>
    [...items.values()]
      .filter((i) => i.trip_id === trip && i.kind === 'poll' && i.secret)
      .map((i) => {
        const vs = votes.filter((v) => v.item_id === i.id),
          all = actives(trip).every((x) => vs.some((v) => v.account_id === x.account_id)),
          opts = [...options.values()]
            .filter((o) => o.item_id === i.id)
            .sort((a, b) => a.position - b.position);
        return {
          item: i.id,
          answered: vs.map((v) => v.account_id).sort(),
          lowest:
            (vs.length >= 2 && all) || (vs.length >= 3 && !isOpenPoll(i))
              ? opts.find((o) => vs.some((v) => v.option_id === o.id))?.id || null
              : null,
        };
      });
  function tripPlan(me, trip) {
    const t = trips.get(trip),
      r = routes.get(trip),
      mine = (list) => list.filter((x) => x.trip_id === trip);
    return {
      version: t.plan_version || 0,
      trip: { id: t.id, title: t.title, starts_on: t.starts_on, ends_on: t.ends_on },
      travellers: travellers
        .filter((x) => x.trip_id === trip)
        .map((x) => ({
          id: x.account_id,
          name: name(x.account_id) || 'Someone',
          status: x.status,
        })),
      route: r
        ? {
            cities: r.cities,
            starts_on: r.starts_on,
            rev: r.rev,
            by: r.updated_by,
            at: r.updated_at,
          }
        : null,
      ways: r?.ways ?? null,
      tells: mine(tells)
        .filter((x) => (x.food || x.work || x.pace) && (x.account_id === me || !over(t)))
        .map((x) => ({ who: x.account_id, food: x.food, work: x.work, pace: x.pace })),
      items: mine([...items.values()]).map((i) => ({
        id: i.id,
        kind: i.kind,
        by: i.added_by,
        title: i.title,
        body: i.body,
        place: i.place_id,
        city: i.city_id,
        due: i.due_on,
        from: i.starts_on,
        to: i.ends_on,
        type: i.booking_type,
        owner: i.owner_id,
        done: i.done,
        done_by: i.done_by,
        amount: i.amount,
        currency: i.currency,
        per_person: i.per_person,
        everyone: i.everyone,
        secret: i.secret,
        closes: i.closes_at,
        decided: i.decided,
        at: i.created_at,
      })),
      options: mine([...options.values()]).map((o) => ({
        id: o.id,
        item: o.item_id,
        label: o.label,
        pos: o.position,
      })),
      votes: mine(votes)
        .filter((v) => v.account_id === me || !items.get(v.item_id)?.secret)
        .map((v) => ({ item: v.item_id, who: v.account_id, option: v.option_id })),
      secret: secretResults(trip),
      ticks: mine(ticks)
        .filter((k) => k.account_id === me)
        .map((k) => k.item_id),
      replies: mine([...replies.values()]).map((x) => ({
        id: x.id,
        item: x.item_id,
        by: x.author_id,
        body: x.body,
        at: x.created_at,
      })),
      energy_mine: mine(energy)
        .filter((e) => e.account_id === me)
        .map((e) => ({ day: e.day, level: e.level })),
      energy: [...new Set(mine(energy).map((e) => e.day))].sort().map((day) => {
        const of = mine(energy).filter((e) => e.day === day),
          all = travellers
            .filter((x) => x.trip_id === trip && x.status === 'active')
            .every(
              (x) =>
                of.some((e) => e.account_id === x.account_id) || awayOn(trip, x.account_id, day),
            );
        return {
          day,
          answered: of.map((e) => e.account_id).sort(),
          lowest: of.length >= 2 && all ? Math.min(...of.map((e) => e.level)) : null,
        };
      }),
      meets: mine([...meets.values()]).map((m) => ({
        id: m.id,
        by: m.added_by,
        day: m.day,
        at: hm(m.at),
        place: m.place_id || null,
        label: m.label,
        lat: m.lat ?? null,
        lng: m.lng ?? null,
        made: m.created_at,
      })),
      marks: mine(marks).map((k) => ({
        meet: k.meet_id,
        who: k.account_id,
        state: k.state,
        late: k.late_min ?? null,
        at: k.updated_at,
      })),
      days: mine([...days.values()]).map((d) => ({
        city: d.city_id,
        n: d.n,
        stops: d.stops,
        by: d.updated_by,
        at: d.updated_at,
      })),
      stays: mine([...stays.values()]).map((s) => ({
        city: s.city_id,
        label: s.label,
        address: s.address,
        lat: s.lat,
        lng: s.lng,
        by: s.updated_by,
      })),
      splits: mine([...splits.values()])
        .filter((s) => meets.has(s.meet_id))
        .map((s) => ({
          id: s.id,
          meet: s.meet_id,
          by: s.added_by,
          day: s.day,
          from: hm(s.starts_at),
          otherwise: s.otherwise,
          ended: Boolean(s.ended_at),
          sides: [...sides.values()]
            .filter((x) => x.split_id === s.id)
            .sort((a, b) => a.position - b.position)
            .map((x) => ({ id: x.id, label: x.label, place: x.place_id || null })),
          picks: picks
            .filter((k) => k.split_id === s.id)
            .map((k) => ({ who: k.account_id, state: k.state, side: k.side_id || null })),
        })),
      parties: mine(parties).map((x) => ({
        who: x.account_id,
        from: x.arrives_on,
        from_at: hm(x.arrives_at),
        from_via: x.arrives_via || null,
        to: x.leaves_on,
        to_at: hm(x.leaves_at),
        to_via: x.leaves_via || null,
        adults: x.adults,
        kids: x.kids,
      })),
      shares: mine([...spends.values()])
        .filter((x) => x.shares)
        .map((x) => ({ spend: x.id, shares: x.shares })),
      booked: mine([...items.values()])
        .filter((i) => i.starts_at || i.who)
        .map((i) => ({ item: i.id, time: hm(i.starts_at), who: i.who || null })),
      spends: mine([...spends.values()]).map((x) => ({
        id: x.id,
        by: x.added_by,
        paid: x.paid_by,
        for: x.shared_by,
        amount: x.amount,
        currency: x.currency,
        what: x.what,
        note: x.note || null,
        day: x.day,
        at: x.created_at,
      })),
    };
  }
  const ITEM_EDIT = [
    'title',
    'body',
    'place_id',
    'city_id',
    'due_on',
    'starts_on',
    'ends_on',
    'booking_type',
    'owner_id',
    'starts_at',
    'who',
    'done',
    'amount',
    'currency',
    'per_person',
    'everyone',
    'secret',
    'closes_at',
    'decided',
  ];
  function planRest(me, method, table, q, body) {
    const again = Boolean(q.get('on_conflict'));
    const no = (message, code = '23514') => [400, { code, message }];
    if (table === 'trip_plan_items' && method === 'POST') {
      if (body.added_by !== me || !traveller(me, body.trip_id)) return refused(table);
      if (items.has(body.id))
        return again ? [201, null] : [409, { code: '23505', message: 'duplicate key' }];
      if (!plain(body.title) || !/\S/.test(body.title || '') || !plain(body.body, true))
        return unplain(table, 'trip_plan_items_title');
      if (body.owner_id && !traveller(body.owner_id, body.trip_id))
        return no('Only someone on the trip can take this on');
      if (body.kind === 'poll' && !(Date.parse(body.closes_at) > at()))
        return no('A poll closes within 60 days');
      items.set(body.id, {
        body: null,
        place_id: null,
        city_id: null,
        due_on: null,
        starts_on: null,
        ends_on: null,
        booking_type: null,
        owner_id: null,
        done: false,
        amount: null,
        currency: null,
        per_person: true,
        everyone: false,
        secret: false,
        closes_at: null,
        decided: null,
        ...body,
        done_by: body.done ? me : null,
        created_at: now(),
      });
      planBump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_plan_items' && (method === 'PATCH' || method === 'DELETE')) {
      const it = items.get(eq(q, 'id'));
      if (!it || !traveller(me, it.trip_id)) return [200, []];
      const own = !it.added_by || it.added_by === me;
      if (method === 'DELETE') {
        if (!own) return [200, []];
        items.delete(it.id);
        for (const [k, o] of options) if (o.item_id === it.id) options.delete(k);
        for (const list of [votes, ticks])
          for (let i = list.length - 1; i >= 0; i--)
            if (list[i].item_id === it.id) list.splice(i, 1);
        for (const [k, r] of replies) if (r.item_id === it.id) replies.delete(k);
        planBump(it.trip_id);
        return [200, [it]];
      }
      for (const k of Object.keys(body))
        if (!ITEM_EDIT.includes(k))
          return [401, { code: '42501', message: 'permission denied for table trip_plan_items' }];
      const said = ['idea', 'note', 'poll', 'question'].includes(it.kind);
      if (!own && said && !(it.kind === 'question' && Object.keys(body).every((k) => k === 'done')))
        return [403, { code: '42501', message: 'Only whoever added this can change it' }];
      if (it.secret && body.secret === false) return no('A secret poll stays secret');
      if (it.secret && 'closes_at' in body && !isOpenPoll(it))
        return no('A secret poll that has closed stays closed. Ask a new one instead');
      if (body.owner_id && !traveller(body.owner_id, it.trip_id))
        return no('Only someone on the trip can take this on');
      if (body.decided && isOpenPoll({ ...it, ...body }))
        return no('A poll is decided once it has closed');
      if ('done' in body) it.done_by = body.done ? me : null;
      Object.assign(it, body);
      planBump(it.trip_id);
      return [200, [it]];
    }
    if (table === 'trip_plan_options' && method === 'POST') {
      const it = items.get(body.item_id);
      if (!it || !traveller(me, body.trip_id) || (it.added_by && it.added_by !== me))
        return refused(table);
      if (options.has(body.id))
        return again ? [201, null] : [409, { code: '23505', message: 'duplicate key' }];
      if (!isOpenPoll(it)) return no('This poll has closed');
      options.set(body.id, { position: 0, ...body, created_at: now() });
      planBump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_plan_votes' && method === 'POST') {
      const it = items.get(body.item_id);
      if (body.account_id !== me || !it || !traveller(me, body.trip_id)) return refused(table);
      if (votes.some((v) => v.item_id === it.id && v.account_id === me))
        return again ? [201, null] : [409, { code: '23505', message: 'duplicate key' }];
      if (it.kind === 'poll' && (!isOpenPoll(it) || options.get(body.option_id)?.item_id !== it.id))
        return no('This poll has closed');
      if (it.kind !== 'poll' && (it.kind !== 'idea' || body.option_id))
        return no('That is not something to vote on');
      votes.push({ option_id: null, ...body, created_at: now() });
      planBump(it.trip_id);
      return [201, null];
    }
    if (table === 'trip_plan_votes' && (method === 'PATCH' || method === 'DELETE')) {
      const v = votes.find((x) => x.item_id === eq(q, 'item_id') && x.account_id === me);
      if (!v || eq(q, 'account_id') !== me) return [200, []];
      const it = items.get(v.item_id);
      if (it.kind === 'poll' && !isOpenPoll(it)) return no('This poll has closed');
      if (method === 'DELETE') votes.splice(votes.indexOf(v), 1);
      else v.option_id = body.option_id;
      planBump(v.trip_id);
      return [200, [v]];
    }
    if (table === 'trip_plan_ticks' && method === 'POST') {
      const it = items.get(body.item_id);
      if (body.account_id !== me || !traveller(me, body.trip_id)) return refused(table);
      if (!it?.everyone) return no('That is not on everyone’s packing list');
      if (!ticks.some((k) => k.item_id === it.id && k.account_id === me)) ticks.push({ ...body });
      planBump(it.trip_id);
      return [201, null];
    }
    if (table === 'trip_plan_ticks' && method === 'DELETE') {
      const i = ticks.findIndex((k) => k.item_id === eq(q, 'item_id') && k.account_id === me);
      if (i < 0) return [200, []];
      const [k] = ticks.splice(i, 1);
      planBump(k.trip_id);
      return [200, [k]];
    }
    if (table === 'trip_plan_replies' && method === 'POST') {
      if (body.author_id !== me || !traveller(me, body.trip_id) || !items.has(body.item_id))
        return refused(table);
      if (replies.has(body.id))
        return again ? [201, null] : [409, { code: '23505', message: 'duplicate key' }];
      if (!plain(body.body, true) || !/\S/.test(body.body || ''))
        return unplain(table, 'trip_plan_replies_body');
      replies.set(body.id, { ...body, created_at: now() });
      planBump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_plan_replies' && method === 'DELETE') {
      const r = replies.get(eq(q, 'id'));
      if (!r || r.author_id !== me) return [200, []];
      replies.delete(r.id);
      planBump(r.trip_id);
      return [200, [r]];
    }
    return easeRest(me, method, table, q, body, again, no);
  }
  function easeRest(me, method, table, q, body, again, no) {
    const dup = () => (again ? [201, null] : [409, { code: '23505', message: 'duplicate key' }]);
    if (table === 'trip_energy' && method === 'POST') {
      if (body.account_id !== me || !traveller(me, body.trip_id)) return refused(table);
      if (!(body.level >= 1 && body.level <= 3)) return no('level');
      const e = energy.find(
        (x) => x.trip_id === body.trip_id && x.account_id === me && x.day === body.day,
      );
      if (e) return dup();
      energy.push({ ...body });
      planBump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_energy' && method === 'PATCH') {
      const e = energy.find(
        (x) => x.trip_id === eq(q, 'trip_id') && x.account_id === me && x.day === eq(q, 'day'),
      );
      if (!e || eq(q, 'account_id') !== me) return [200, []];
      e.level = body.level;
      planBump(e.trip_id);
      return [200, [e]];
    }
    if (table === 'trip_tells') {
      const x = { ...body },
        trip = x.trip_id || eq(q, 'trip_id'),
        have = tells.find((p) => p.trip_id === trip && p.account_id === me);
      if ((x.account_id || eq(q, 'account_id')) !== me)
        return method === 'POST' ? refused(table) : [200, []];
      if (!traveller(me, trip)) return method === 'POST' ? refused(table) : [200, []];
      if (x.pace && !['chair', 'gentle'].includes(x.pace)) return no('pace');
      if (method === 'POST') {
        if (have) return dup();
        tells.push({ food: null, work: null, pace: null, ...x });
        planBump(trip);
        return [201, null];
      }
      if (!have) return [200, []];
      Object.assign(have, x);
      planBump(trip);
      return [200, [have]];
    }
    if (table === 'trip_parties') {
      const x = { ...body },
        have = parties.find(
          (p) => p.trip_id === (x.trip_id || eq(q, 'trip_id')) && p.account_id === me,
        );
      if ((x.account_id || eq(q, 'account_id')) !== me)
        return method === 'POST' ? refused(table) : [200, []];
      if (x.arrives_on && x.leaves_on && x.arrives_on > x.leaves_on) return no('order');
      if ((x.arrives_at && !x.arrives_on) || (x.leaves_at && !x.leaves_on)) return no('times');
      if (method === 'POST') {
        if (!traveller(me, x.trip_id)) return refused(table);
        if (have) return dup();
        parties.push(x);
        planBump(x.trip_id);
        return [201, null];
      }
      if (!have) return [200, []];
      Object.assign(have, x);
      planBump(have.trip_id);
      return [200, [have]];
    }
    if (table === 'trip_meets' && method === 'POST') {
      if (body.added_by !== me || !traveller(me, body.trip_id)) return refused(table);
      if (meets.has(body.id)) return dup();
      if (!plain(body.label) || !/\S/.test(body.label || ''))
        return unplain(table, 'trip_meets_label');
      meets.set(body.id, { ...body, created_at: now() });
      planBump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_meets' && method === 'DELETE') {
      const m = meets.get(eq(q, 'id'));
      if (!m || !traveller(me, m.trip_id) || (m.added_by && m.added_by !== me)) return [200, []];
      meets.delete(m.id);
      for (let i = marks.length - 1; i >= 0; i--) if (marks[i].meet_id === m.id) marks.splice(i, 1);
      planBump(m.trip_id);
      return [200, [m]];
    }
    if (table === 'trip_splits' && method === 'POST') {
      if (body.added_by !== me || !traveller(me, body.trip_id) || !meets.has(body.meet_id))
        return refused(table);
      if (splits.has(body.id)) return dup();
      splits.set(body.id, { ...body, ended_at: null });
      planBump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_splits' && method === 'PATCH') {
      const s = splits.get(eq(q, 'id'));
      if (!s || !traveller(me, s.trip_id)) return [200, []];
      if (Object.keys(body).some((k) => k !== 'ended_at')) return refused(table);
      s.ended_at ||= now();
      planBump(s.trip_id);
      return [200, [s]];
    }
    if (table === 'trip_split_sides' && method === 'POST') {
      if (body.added_by !== me || !traveller(me, body.trip_id) || !splits.has(body.split_id))
        return refused(table);
      if (sides.has(body.id)) return dup();
      if (!plain(body.label) || !/\S/.test(body.label || ''))
        return unplain(table, 'trip_split_sides_label');
      sides.set(body.id, { ...body });
      planBump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_split_picks' && method === 'POST') {
      if (body.account_id !== me || !traveller(me, body.trip_id) || !splits.has(body.split_id))
        return refused(table);
      if (picks.some((k) => k.split_id === body.split_id && k.account_id === me)) return dup();
      if ((body.state === 'side') !== Boolean(body.side_id)) return no('A half is an option');
      picks.push({ ...body });
      planBump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_split_picks' && (method === 'PATCH' || method === 'DELETE')) {
      const k = picks.find((x) => x.split_id === eq(q, 'split_id') && x.account_id === me);
      if (!k || eq(q, 'account_id') !== me) return [200, []];
      if (method === 'DELETE') picks.splice(picks.indexOf(k), 1);
      else Object.assign(k, body);
      planBump(k.trip_id);
      return [200, [k]];
    }
    if (table === 'trip_meet_marks' && method === 'POST') {
      if (body.account_id !== me || !traveller(me, body.trip_id) || !meets.has(body.meet_id))
        return refused(table);
      if (marks.some((k) => k.meet_id === body.meet_id && k.account_id === me)) return dup();
      marks.push({ late_min: null, ...body, updated_at: now() });
      planBump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_meet_marks' && (method === 'PATCH' || method === 'DELETE')) {
      const k = marks.find((x) => x.meet_id === eq(q, 'meet_id') && x.account_id === me);
      if (!k || eq(q, 'account_id') !== me) return [200, []];
      if (method === 'DELETE') marks.splice(marks.indexOf(k), 1);
      else Object.assign(k, body, { updated_at: now() });
      planBump(k.trip_id);
      return [200, [k]];
    }
    if (table === 'trip_spends' && method === 'POST') {
      if (body.added_by !== me || !traveller(me, body.trip_id)) return refused(table);
      if (spends.has(body.id)) return dup();
      const on = (id) => traveller(id, body.trip_id);
      if (!on(body.paid_by)) return no('Whoever paid is on the trip');
      const ids = body.shared_by || [];
      if (!ids.length || !ids.every(on) || new Set(ids).size !== ids.length)
        return no('A cost is shared by people on the trip, each once');
      if (!(body.amount > 0)) return no('amount');
      if (
        body.shares &&
        (body.shares.length !== ids.length || body.shares.some((n) => !(n >= 1 && n <= 99)))
      )
        return no('shares');
      if (body.what === 'back' && (ids.length !== 1 || ids[0] === body.paid_by))
        return unplain(table, 'trip_spends_back');
      spends.set(body.id, { note: null, ...body, created_at: now() });
      planBump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_spends' && method === 'DELETE') {
      const x = spends.get(eq(q, 'id'));
      if (!x || !traveller(me, x.trip_id)) return [200, []];
      if (x.added_by && x.added_by !== me && x.paid_by !== me) return [200, []];
      spends.delete(x.id);
      planBump(x.trip_id);
      return [200, [x]];
    }
    return null;
  }
  function awayOn(trip, id, day) {
    const x = parties.find((p) => p.trip_id === trip && p.account_id === id);
    return Boolean(
      x && ((x.arrives_on && x.arrives_on >= day) || (x.leaves_on && x.leaves_on <= day)),
    );
  }
  function makeTrip(title, starts, ends, who) {
    const id = randomUUID();
    trips.set(id, {
      id,
      title,
      starts_on: starts || null,
      ends_on: ends || null,
      log_version: 0,
      created_at: now(),
    });
    travellers.push({
      trip_id: id,
      account_id: who,
      status: 'active',
      invited_by: null,
      created_at: now(),
    });
    return id;
  }
  function tripLog(me, trip) {
    const t = trips.get(trip),
      on = traveller(me, trip),
      mine = (list) => list.filter((x) => x.trip_id === trip);
    const used = new Set([
      ...mine([...stops.values()]).map((s) => s.place_id),
      ...mine([...fixes.values()])
        .filter((c) => c.status === 'open' && c.place_id)
        .map((c) => c.place_id),
    ]);
    return {
      version: t.log_version,
      trip: { id: t.id, title: t.title, starts_on: t.starts_on, ends_on: t.ends_on },
      role: on ? 'traveller' : 'viewer',
      travellers: mine(travellers)
        .filter((x) => on || x.status === 'active')
        .map((x) => ({
          id: x.account_id,
          name: name(x.account_id),
          status: x.status,
        })),
      stops: mine([...stops.values()])
        .sort(
          (a, b) =>
            a.day.localeCompare(b.day) ||
            hm(a.arrived_at).localeCompare(hm(b.arrived_at)) ||
            a.created_at.localeCompare(b.created_at),
        )
        .map((s) => ({
          id: s.id,
          place: s.place_id,
          day: s.day,
          in: hm(s.arrived_at),
          out: hm(s.left_at),
          est: s.est === true,
          note: s.note,
          by: s.logged_by,
          at: s.created_at,
        })),
      places: [...places.values()]
        .filter((p) => used.has(p.id))
        .map((p) => ({
          id: p.id,
          name: p.name,
          local: p.local_name,
          lat: p.lat,
          lon: p.lon,
          city: p.city_id,
          osm: p.osm_ref,
          by: p.created_by,
        })),
      photos: mine([...photos.values()])
        .filter((p) => on || !hidden(p.id))
        .map((p) => ({
          id: p.id,
          stop: p.stop_id,
          by: p.added_by,
          caption: p.caption,
          taken: p.taken_at ? String(p.taken_at).slice(0, 16) : null,
          w: p.width,
          h: p.height,
          hidden: hides.some((h) => h.photo_id === p.id),
          hidden_by_me: hides.some((h) => h.photo_id === p.id && h.hidden_by === me),
        })),
      corrections: on
        ? mine([...fixes.values()]).map((c) => ({
            id: c.id,
            stop: c.stop_id,
            by: c.proposed_by,
            place: c.place_id,
            day: c.day,
            in: hm(c.arrived_at),
            out: hm(c.left_at),
            remove: c.remove === true,
            reason: c.reason,
            status: c.status,
            at: c.created_at,
          }))
        : [],
      absences: on ? mine(absences).map((a) => ({ stop: a.stop_id, who: a.account_id })) : [],
    };
  }

  const rpc = {
    finish_sign_in(me, a) {
      const code = a.p_invite || null;
      let created = false,
        outcome = null,
        friend = null,
        trip = null;
      const i = code ? inviteFor(code) : null;
      // In the same order as the real finish_sign_in(). A link from someone who blocked you, or
      // who is leaving, looks expired, as a stopped link does, so a block never shows.
      if (code) {
        if (!i) outcome = 'unknown';
        else if (i.inviter_id === me) outcome = 'own';
        else if (i.used_at) outcome = i.used_by === me ? 'already_friends' : 'used';
        else if (Date.parse(i.expires_at) <= Date.now()) outcome = 'expired';
        else if (blocked(i.inviter_id, me) || leaving(i.inviter_id)) outcome = 'expired';
        else outcome = 'ok';
      }
      if (!isMember(me)) {
        if (byId(me).email === founder) {
          makeMember(me, (a.p_name || '').trim() || 'Traveller', a.p_age_band || null);
          admins.add(me);
          created = true;
        } else if (outcome === 'ok') {
          if (!(a.p_name || '').trim())
            return [400, { code: '23514', message: 'Add your name first' }];
          if (!['16-17', '18+'].includes(a.p_age_band))
            return [400, { code: '23514', message: 'Tandem Roads is for people 16 and over' }];
          makeMember(me, a.p_name.trim(), a.p_age_band);
          created = true;
        } else return [200, { member: false, created: false, invite: outcome }];
      }
      if (outcome === 'ok') {
        const f = pair(i.inviter_id, me);
        if (f) f.status = 'accepted';
        else
          friendships.push({
            requester_id: i.inviter_id,
            addressee_id: me,
            status: 'accepted',
            created_at: now(),
          });
        i.used_by = me;
        i.used_at = now();
        // A link made for a trip also invites you onto it, while its maker is still on it.
        if (
          i.trip_id &&
          traveller(i.inviter_id, i.trip_id) &&
          !travellers.some((x) => x.trip_id === i.trip_id && x.account_id === me)
        ) {
          travellers.push({
            trip_id: i.trip_id,
            account_id: me,
            status: 'invited',
            invited_by: i.inviter_id,
            created_at: now(),
          });
          approvals.push({ trip_id: i.trip_id, invitee_id: me, traveller_id: i.inviter_id });
          bump(i.trip_id);
          trip = { id: i.trip_id, title: trips.get(i.trip_id).title };
        }
      }
      if (outcome === 'ok' || outcome === 'already_friends') {
        const p = profiles.get(i.inviter_id);
        friend = { id: p.id, name: p.display_name };
      }
      return [
        200,
        {
          member: true,
          created,
          admin: admins.has(me),
          invite: outcome,
          friend,
          trip,
          leaving: priv.get(me)?.delete_after || null,
        },
      ];
    },
    my_people(me) {
      const rows = [];
      for (const f of friendships) {
        if (![f.requester_id, f.addressee_id].includes(me)) continue;
        const id = f.requester_id === me ? f.addressee_id : f.requester_id,
          p = profiles.get(id);
        if (!p || leaving(id)) continue;
        // A request from someone you blocked waits unseen, so the block never shows to them.
        if (f.addressee_id === me && hasBlocked(me, id)) continue;
        const open = f.status === 'accepted' || f.addressee_id === me;
        rows.push({
          id,
          name: p.display_name,
          home: open ? p.home_city : null,
          line: open ? p.bio : null,
          joined: open ? p.created_at : null,
          relation:
            f.status === 'accepted' ? 'friend' : f.addressee_id === me ? 'asks_you' : 'you_asked',
          since: f.created_at,
        });
      }
      for (const b of blocks)
        if (b.blocker_id === me && profiles.get(b.blocked_id))
          rows.push({
            id: b.blocked_id,
            name: profiles.get(b.blocked_id).display_name,
            home: null,
            line: null,
            joined: null,
            relation: 'blocked',
            since: b.created_at,
          });
      return [200, rows];
    },
    create_friend_invite(me, a) {
      if (!isMember(me)) return [403, { code: '42501', message: 'Members only' }];
      if (a.p_trip && !traveller(me, a.p_trip))
        return [403, { code: '42501', message: 'Only someone travelling on the trip can invite' }];
      const code = randomBytes(16).toString('base64url').slice(0, 22);
      invites.push({
        id: randomUUID(),
        code,
        inviter_id: me,
        note: a.p_note || null,
        trip_id: a.p_trip || null,
        created_at: now(),
        expires_at: new Date(Date.now() + 14 * 864e5).toISOString(),
        used_by: null,
        used_at: null,
      });
      return [200, code];
    },
    cancel_friend_invite(me, a) {
      const i = invites.find((x) => x.id === a.p_invite && x.inviter_id === me && !x.used_at);
      if (i) i.expires_at = now();
      return [204, null];
    },
    request_account_deletion(me) {
      const p = priv.get(me);
      p.delete_after ||= new Date(Date.now() + 30 * 864e5).toISOString();
      for (const i of invites) if (i.inviter_id === me && !i.used_at) i.expires_at = now();
      return [200, p.delete_after];
    },
    cancel_account_deletion(me) {
      priv.get(me).delete_after = null;
      return [204, null];
    },
    delete_account_now(me) {
      if (!leaving(me))
        return [403, { code: '42501', message: 'Ask to delete your account first' }];
      const email = byId(me).email;
      users.delete(email);
      profiles.delete(me);
      priv.delete(me);
      for (let k = friendships.length - 1; k >= 0; k--)
        if ([friendships[k].requester_id, friendships[k].addressee_id].includes(me))
          friendships.splice(k, 1);
      return [204, null];
    },
    export_my_data(me) {
      return [
        200,
        {
          profile: profiles.get(me),
          private: { travel_style: priv.get(me).travel_style },
          people: rpc.my_people(me)[1],
          trips: [],
        },
      ];
    },
    admin_reports(me, a) {
      if (!admins.has(me)) return [403, { code: '42501', message: 'Admins only' }];
      return [
        200,
        reports
          .filter((r) => r.status === (a.p_status || 'open'))
          .map((r) => ({
            ...r,
            reporter_name: profiles.get(r.reporter_id)?.display_name,
            about_name: profiles.get(r.about_account)?.display_name,
          })),
      ];
    },
    create_trip(me, a) {
      if (!isMember(me)) return [403, { code: '42501', message: 'Sign in first' }];
      return [200, makeTrip(a.p_title, a.p_starts_on, a.p_ends_on, me)];
    },
    my_trips(me) {
      return [
        200,
        [...trips.values()]
          .filter((t) => traveller(me, t.id))
          .sort((a, b) => String(b.starts_on).localeCompare(String(a.starts_on)))
          .map((t) => ({
            id: t.id,
            title: t.title,
            starts_on: t.starts_on,
            ends_on: t.ends_on,
            version: t.log_version,
            travellers: travellers.filter((x) => x.trip_id === t.id && x.status === 'active')
              .length,
          })),
      ];
    },
    trip_plan(me, a) {
      const t = trips.get(a.p_trip);
      if (!t || !traveller(me, t.id)) return [200, null];
      if (a.p_version != null && Number(a.p_version) === (t.plan_version || 0))
        return [200, { version: t.plan_version || 0, same: true }];
      return [200, tripPlan(me, t.id)];
    },
    set_trip_day(me, a) {
      if (!traveller(me, a.p_trip))
        return [403, { code: '42501', message: 'That trip is not one of yours' }];
      const ok =
        Array.isArray(a.p_stops) &&
        a.p_stops.length <= 20 &&
        a.p_n >= 1 &&
        a.p_n <= 60 &&
        a.p_stops.every(
          (s) =>
            /^[a-z0-9-]{1,120}$/.test(s?.p || '') &&
            (s.at == null || /^([01]\d|2[0-3]):[0-5]\d$/.test(s.at)) &&
            Object.keys(s).every((k) => k === 'p' || k === 'at'),
        );
      if (!ok) return [400, { code: '23514', message: 'Each stop is a place and a time' }];
      days.set(`${a.p_trip}:${a.p_city}:${a.p_n}`, {
        trip_id: a.p_trip,
        city_id: a.p_city,
        n: a.p_n,
        stops: a.p_stops,
        updated_by: me,
        updated_at: now(),
      });
      planBump(a.p_trip);
      return [200, null];
    },
    set_trip_stay(me, a) {
      if (!traveller(me, a.p_trip))
        return [403, { code: '42501', message: 'That trip is not one of yours' }];
      const key = `${a.p_trip}:${a.p_city}`;
      if (a.p_label == null) stays.delete(key);
      else if (!/\S/.test(a.p_label) || a.p_lat == null || a.p_lng == null)
        return [400, { code: '23514', message: 'A stay is a point on the map' }];
      else
        stays.set(key, {
          trip_id: a.p_trip,
          city_id: a.p_city,
          label: a.p_label,
          address: a.p_address || null,
          lat: a.p_lat,
          lng: a.p_lng,
          updated_by: me,
        });
      planBump(a.p_trip);
      return [200, null];
    },
    set_trip_route(me, a) {
      if (!traveller(me, a.p_trip))
        return [403, { code: '42501', message: 'That trip is not one of yours' }];
      const cities = Array.isArray(a.p_cities) ? a.p_cities : null;
      if (
        !cities ||
        cities.length > 40 ||
        cities.some(
          (c) => !/^[a-z0-9-]{1,80}$/.test(c?.city || '') || !(c.days >= 1 && c.days <= 60),
        )
      )
        return [400, { code: '23514', message: 'Each city in a route has an id and 1 to 60 days' }];
      const was = routes.get(a.p_trip);
      routes.set(a.p_trip, {
        cities,
        starts_on: a.p_starts_on || null,
        ways: a.p_ways ?? was?.ways ?? null,
        rev: (was?.rev || 0) + 1,
        updated_by: me,
        updated_at: now(),
      });
      planBump(a.p_trip);
      return [200, routes.get(a.p_trip).rev];
    },
    trip_log(me, a) {
      const t = trips.get(a.p_trip);
      if (!t || !canSee(me, t.id)) return [200, null];
      if (a.p_version != null && Number(a.p_version) === t.log_version)
        return [200, { version: t.log_version, same: true }];
      return [200, tripLog(me, t.id)];
    },
    trip_needs(me) {
      const ready = (trip, who) =>
        travellers
          .filter((x) => x.trip_id === trip && x.status === 'active')
          .every((x) =>
            approvals.some(
              (p) => p.trip_id === trip && p.invitee_id === who && p.traveller_id === x.account_id,
            ),
          );
      return [
        200,
        {
          invites: travellers
            .filter(
              (x) => x.account_id === me && x.status === 'invited' && !hasBlocked(me, x.invited_by),
            )
            .map((x) => ({
              trip: x.trip_id,
              title: trips.get(x.trip_id).title,
              by: name(x.invited_by),
              ready: ready(x.trip_id, me),
            })),
          approvals: travellers
            .filter(
              (x) =>
                x.status === 'invited' &&
                traveller(me, x.trip_id) &&
                !approvals.some(
                  (p) =>
                    p.trip_id === x.trip_id &&
                    p.invitee_id === x.account_id &&
                    p.traveller_id === me,
                ),
            )
            .map((x) => ({
              trip: x.trip_id,
              title: trips.get(x.trip_id).title,
              id: x.account_id,
              name: name(x.account_id),
              by: name(x.invited_by),
            })),
          viewers: viewers
            .filter(
              (v) =>
                traveller(me, v.trip_id) &&
                !viewerYes.some(
                  (a) =>
                    a.trip_id === v.trip_id && a.viewer_id === v.viewer_id && a.traveller_id === me,
                ),
            )
            .map((v) => ({
              trip: v.trip_id,
              title: trips.get(v.trip_id).title,
              id: v.viewer_id,
              name: name(v.viewer_id),
              by: name(v.invited_by),
            })),
          corrections: [...fixes.values()]
            .filter((c) => {
              const s = stops.get(c.stop_id);
              return (
                c.status === 'open' &&
                c.proposed_by !== me &&
                s &&
                traveller(me, c.trip_id) &&
                (s.logged_by === me || !s.logged_by)
              );
            })
            .map((c) => ({
              id: c.id,
              trip: c.trip_id,
              title: trips.get(c.trip_id).title,
              stop: c.stop_id,
              by: name(c.proposed_by),
            })),
          polls: [...items.values()]
            .filter(
              (i) =>
                isOpenPoll(i) &&
                traveller(me, i.trip_id) &&
                !votes.some((v) => v.item_id === i.id && v.account_id === me),
            )
            .map((i) => ({
              id: i.id,
              trip: i.trip_id,
              title: trips.get(i.trip_id).title,
              question: i.title,
              closes: i.closes_at,
            })),
          due: [...items.values()]
            .filter(
              (i) =>
                i.owner_id === me &&
                !i.done &&
                i.due_on &&
                i.due_on <= new Date(at() + 7 * 864e5).toISOString().slice(0, 10) &&
                traveller(me, i.trip_id),
            )
            .map((i) => ({
              id: i.id,
              trip: i.trip_id,
              title: trips.get(i.trip_id).title,
              kind: i.kind,
              what: i.title,
              due: i.due_on,
            })),
        },
      ];
    },
    accept_trip_invite(me, a) {
      const x = travellers.find(
        (t) => t.trip_id === a.p_trip && t.account_id === me && t.status === 'invited',
      );
      if (!x || hasBlocked(me, x.invited_by))
        return [403, { code: '42501', message: 'No invite to accept' }];
      if (!rpc.trip_needs(me)[1].invites.find((i) => i.trip === a.p_trip).ready)
        return [
          403,
          { code: '42501', message: 'Not every traveller has approved this invite yet' },
        ];
      x.status = 'active';
      unview(a.p_trip, me);
      for (let i = approvals.length - 1; i >= 0; i--)
        if (approvals[i].trip_id === a.p_trip && approvals[i].invitee_id === me)
          approvals.splice(i, 1);
      bump(a.p_trip);
      return [204, null];
    },
    close_stop(me, a) {
      const s = stops.get(a.p_stop);
      if (!s || !traveller(me, s.trip_id))
        return [403, { code: '42501', message: 'That stop is not on any of your trips' }];
      if (s.left_at) return [200, false];
      if (!a.p_left || hm(a.p_left) <= hm(s.arrived_at))
        return [400, { code: '23514', message: 'The leaving time has to be after the arrival' }];
      s.left_at = hm(a.p_left);
      bump(s.trip_id);
      return [200, true];
    },
    answer_stop_correction(me, a) {
      const c = fixes.get(a.p_correction);
      if (!c || !traveller(me, c.trip_id))
        return [403, { code: '42501', message: 'That suggestion is no longer there' }];
      const s = stops.get(c.stop_id);
      if (s.logged_by && s.logged_by !== me)
        return [403, { code: '42501', message: 'Only the person who logged this stop can answer' }];
      if (c.status !== 'open') return [200, c.status];
      if (a.p_accept && c.remove) {
        dropStop(s.id);
        bump(c.trip_id);
        return [200, 'removed'];
      }
      if (a.p_accept && !later(c.arrived_at || s.arrived_at, c.left_at || s.left_at))
        return [
          400,
          {
            code: '23514',
            message: 'With that change the stop would end before it starts. Fix the times instead',
          },
        ];
      if (a.p_accept) {
        s.place_id = c.place_id || s.place_id;
        s.day = c.day || s.day;
        s.arrived_at = c.arrived_at || s.arrived_at;
        s.left_at = c.left_at || s.left_at;
        if (c.arrived_at || c.left_at) s.est = false;
      }
      c.status = a.p_accept ? 'accepted' : 'declined';
      c.answered_at = now();
      bump(c.trip_id);
      return [200, c.status];
    },
    shared_with_me(me) {
      const out = viewers
        .filter(
          (v) =>
            v.viewer_id === me &&
            isViewer(me, v.trip_id) &&
            !travellers.some((x) => x.trip_id === v.trip_id && x.account_id === me),
        )
        .map((v) => {
          const t = trips.get(v.trip_id),
            shots = [...photos.values()].filter((p) => p.trip_id === t.id && !hidden(p.id));
          return {
            id: t.id,
            title: t.title,
            starts_on: t.starts_on,
            ends_on: t.ends_on,
            version: t.log_version,
            travellers: actives(t.id).map((x) => name(x.account_id) || 'Someone'),
            cover: shots[0]?.id || null,
          };
        })
        .sort((a, b) => String(b.ends_on || '').localeCompare(String(a.ends_on || '')));
      return [200, out];
    },
    trip_sharing(me, a) {
      const trip = a.p_trip;
      if (!traveller(me, trip)) return [200, null];
      return [
        200,
        {
          trip,
          ends_on: trips.get(trip).ends_on,
          over: over(trip),
          open: openOf(trip),
          letting_in: lettingIn(trip),
          choices: actives(trip).map((x) => ({
            id: x.account_id,
            name: name(x.account_id) || 'Someone',
            choice: choice(trip, x.account_id),
          })),
          viewers: viewers
            .filter((v) => v.trip_id === trip && !leaving(v.viewer_id))
            .map((v) => ({
              id: v.viewer_id,
              name: name(v.viewer_id) || 'Someone',
              by: v.invited_by,
              at: v.created_at,
              yes: viewerYes
                .filter(
                  (y) =>
                    y.trip_id === trip &&
                    y.viewer_id === v.viewer_id &&
                    traveller(y.traveller_id, trip),
                )
                .map((y) => y.traveller_id),
            })),
        },
      ];
    },
    trip_talk(me, a) {
      const trip = a.p_trip;
      if (!canSee(me, trip)) return [200, null];
      const on = traveller(me, trip);
      return [
        200,
        {
          loves: loves
            .filter((l) => l.trip_id === trip && shows(me, l.account_id))
            .map((l) => ({ stop: l.stop_id, who: l.account_id, name: name(l.account_id) })),
          comments: [...comments.values()]
            .filter((c) => c.trip_id === trip && shows(me, c.author_id))
            .sort((x, y) => x.created_at.localeCompare(y.created_at))
            .map((c) => ({
              id: c.id,
              stop: c.stop_id,
              by: c.author_id,
              name: name(c.author_id),
              body: c.body,
              at: c.created_at,
            })),
          saves: saves
            .filter(
              (x) => x.trip_id === trip && (x.account_id === me || (on && shows(me, x.account_id))),
            )
            .map((x) => ({
              stop: x.stop_id,
              who: x.account_id,
              name: name(x.account_id),
              at: x.created_at,
            })),
        },
      ];
    },
    admin_close_report(me, a) {
      if (!admins.has(me)) return [403, { code: '42501', message: 'Admins only' }];
      const r = reports.find((x) => x.id === a.p_report);
      if (!r) return [400, { code: 'P0002', message: 'No report with that id' }];
      r.status = 'closed';
      return [204, null];
    },
  };

  function rest(me, method, table, q, body) {
    if (table === 'profiles' && method === 'GET') {
      const id = eq(q, 'id'),
        p = profiles.get(id);
      // Everyone's avatars at once: the profiles you may see that have one.
      if (!id) return [200, [...profiles.values()].filter((x) => x.face && sees(me, x.id))];
      return [200, p && sees(me, id) ? [p] : []];
    }
    if (table === 'profiles' && method === 'PATCH') {
      const id = eq(q, 'id'),
        p = profiles.get(id);
      if (!p || id !== me) return [200, []];
      for (const [k, v] of Object.entries(body)) {
        if (!['display_name', 'home_city', 'bio', 'face'].includes(k))
          return [401, { code: '42501', message: 'permission denied for table profiles' }];
        if (typeof v === 'string' && /[\x00-\x1f‪-‮]/.test(v))
          return [
            400,
            {
              code: '23514',
              message:
                'new row for relation "profiles" violates check constraint "profiles_plain_text"',
            },
          ];
        p[k] = v;
      }
      return [200, [p]];
    }
    if (table === 'account_private' && method === 'GET') {
      const id = eq(q, 'id');
      return [200, id === me && priv.get(id) ? [priv.get(id)] : []];
    }
    if (table === 'account_private' && method === 'PATCH') {
      const id = eq(q, 'id');
      if (id !== me || !priv.get(id)) return [200, []];
      priv.get(id).travel_style = body.travel_style;
      return [200, [priv.get(id)]];
    }
    if (table === 'friend_invites' && method === 'GET')
      return [
        200,
        invites
          .filter((i) => i.inviter_id === me)
          .reverse()
          .map(({ code: _code, ...i }) => i),
      ];
    if (table === 'friendships' && (method === 'PATCH' || method === 'DELETE')) {
      let hit;
      if (q.get('or')) {
        const ids = [...q.get('or').matchAll(/[0-9a-f-]{36}/g)].map((m) => m[0]);
        hit = friendships.filter(
          (f) =>
            ids.includes(f.requester_id) &&
            ids.includes(f.addressee_id) &&
            [f.requester_id, f.addressee_id].includes(me),
        );
      } else {
        const r = eq(q, 'requester_id'),
          a = eq(q, 'addressee_id');
        hit = friendships.filter(
          (f) =>
            f.requester_id === r &&
            f.addressee_id === a &&
            (method === 'DELETE' ? [r, a].includes(me) : a === me && !hasBlocked(a, r)),
        );
      }
      for (const f of hit)
        if (method === 'PATCH') Object.assign(f, body);
        else friendships.splice(friendships.indexOf(f), 1);
      return [200, hit];
    }
    if (table === 'blocks' && method === 'POST') {
      if (body.blocker_id !== me || !(sees(me, body.blocked_id) || pair(me, body.blocked_id)))
        return [403, { code: '42501', message: 'new row violates row-level security policy' }];
      blocks.push({ ...body, created_at: now() });
      const f = pair(body.blocker_id, body.blocked_id);
      if (f) friendships.splice(friendships.indexOf(f), 1);
      for (const v of [...viewers])
        if (v.viewer_id === body.blocked_id && traveller(me, v.trip_id))
          unview(v.trip_id, v.viewer_id);
      for (let i = approvals.length - 1; i >= 0; i--)
        if (approvals[i].traveller_id === me && approvals[i].invitee_id === body.blocked_id)
          approvals.splice(i, 1);
      for (let i = travellers.length - 1; i >= 0; i--) {
        const x = travellers[i];
        if (x.status === 'invited' && x.invited_by === me && x.account_id === body.blocked_id)
          travellers.splice(i, 1);
      }
      return [201, null];
    }
    if (table === 'blocks' && method === 'DELETE') {
      const k = blocks.findIndex(
        (b) =>
          b.blocker_id === me &&
          b.blocker_id === eq(q, 'blocker_id') &&
          b.blocked_id === eq(q, 'blocked_id'),
      );
      const gone = k < 0 ? [] : blocks.splice(k, 1);
      return [200, gone];
    }
    if (table === 'reports' && method === 'POST') {
      if (body.reporter_id !== me || !body.reason)
        return [403, { code: '42501', message: 'new row violates row-level security policy' }];
      reports.push({ id: randomUUID(), status: 'open', created_at: now(), ...body });
      return [201, null];
    }
    const t = tripRest(me, method, table, q, body) || planRest(me, method, table, q, body);
    if (t) return t;
    return [404, { message: `fake backend: no ${method} ${table}` }];
  }

  // The trip tables. A row sent again with ?on_conflict=id and "ignore duplicates" changes
  // nothing, as in PostgREST. Rows the rules hide are simply not there for a change.
  function tripRest(me, method, table, q, body) {
    const again = (q.get('on_conflict') || '') && true;
    if (table === 'trip_travellers' && method === 'POST') {
      if (
        body.status !== 'invited' ||
        body.invited_by !== me ||
        !traveller(me, body.trip_id) ||
        !friends(me, body.account_id)
      )
        return refused(table);
      if (travellers.some((x) => x.trip_id === body.trip_id && x.account_id === body.account_id))
        return [409, { code: '23505', message: 'duplicate key value violates unique constraint' }];
      travellers.push({ ...body, created_at: now() });
      // Whoever sends an invite has approved it.
      approvals.push({ trip_id: body.trip_id, invitee_id: body.account_id, traveller_id: me });
      bump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_travellers' && method === 'DELETE') {
      const trip = eq(q, 'trip_id'),
        who = eq(q, 'account_id'),
        x = travellers.find((r) => r.trip_id === trip && r.account_id === who);
      if (!x || !(who === me || (x.status === 'invited' && traveller(me, trip)))) return [200, []];
      if (x.status === 'active') leave(trip, who);
      travellers.splice(travellers.indexOf(x), 1);
      for (let i = approvals.length - 1; i >= 0; i--)
        if (approvals[i].trip_id === trip && approvals[i].invitee_id === who)
          approvals.splice(i, 1);
      bump(trip);
      return [200, [x]];
    }
    if (table === 'trip_traveller_approvals' && method === 'POST') {
      if (body.traveller_id !== me || !traveller(me, body.trip_id)) return refused(table);
      if (
        approvals.some(
          (p) =>
            p.trip_id === body.trip_id && p.invitee_id === body.invitee_id && p.traveller_id === me,
        )
      )
        return [409, { code: '23505', message: 'duplicate key value violates unique constraint' }];
      approvals.push({ ...body });
      return [201, null];
    }
    if (table === 'trip_traveller_settings' && method === 'PATCH') {
      const trip = eq(q, 'trip_id'),
        who = eq(q, 'account_id');
      if (who !== me || !traveller(me, trip) || !ORDER.includes(body?.audience_choice))
        return [200, []];
      settings.set(trip + ':' + me, body.audience_choice);
      return [200, [{ trip_id: trip, account_id: me, audience_choice: body.audience_choice }]];
    }
    if (table === 'trips' && method === 'PATCH') {
      const t = trips.get(eq(q, 'id'));
      if (!t || !traveller(me, t.id)) return [200, []];
      for (const k of ['title', 'starts_on', 'ends_on']) if (k in body) t[k] = body[k];
      return [200, [{ ...t }]];
    }
    if (table === 'trip_viewers' && method === 'POST') {
      if (
        body.invited_by !== me ||
        !traveller(me, body.trip_id) ||
        !friends(me, body.viewer_id) ||
        travellers.some((x) => x.trip_id === body.trip_id && x.account_id === body.viewer_id)
      )
        return refused(table);
      if (viewers.some((v) => v.trip_id === body.trip_id && v.viewer_id === body.viewer_id))
        return [409, { code: '23505', message: 'duplicate key value violates unique constraint' }];
      viewers.push({ ...body, created_at: now() });
      viewerYes.push({
        trip_id: body.trip_id,
        viewer_id: body.viewer_id,
        traveller_id: me,
        created_at: now(),
      });
      return [201, null];
    }
    if (table === 'trip_viewers' && method === 'DELETE') {
      const trip = eq(q, 'trip_id'),
        who = eq(q, 'viewer_id'),
        v = viewers.find((r) => r.trip_id === trip && r.viewer_id === who);
      if (!v || !(traveller(me, trip) || (who === me && isViewer(me, trip)))) return [200, []];
      unview(trip, who);
      return [200, [v]];
    }
    if (table === 'trip_viewer_approvals' && method === 'POST') {
      if (body.traveller_id !== me || !traveller(me, body.trip_id)) return refused(table);
      if (
        viewerYes.some(
          (y) =>
            y.trip_id === body.trip_id && y.viewer_id === body.viewer_id && y.traveller_id === me,
        )
      )
        return [409, { code: '23505', message: 'duplicate key value violates unique constraint' }];
      if (!viewers.some((v) => v.trip_id === body.trip_id && v.viewer_id === body.viewer_id))
        return [
          409,
          { code: '23503', message: 'insert or update violates foreign key constraint' },
        ];
      viewerYes.push({ ...body, created_at: now() });
      return [201, null];
    }
    if (table === 'trip_viewer_approvals' && method === 'DELETE') {
      const trip = eq(q, 'trip_id'),
        who = eq(q, 'viewer_id'),
        i = viewerYes.findIndex(
          (y) => y.trip_id === trip && y.viewer_id === who && y.traveller_id === me,
        );
      if (i < 0 || eq(q, 'traveller_id') !== me) return [200, []];
      return [200, viewerYes.splice(i, 1)];
    }
    if ((table === 'trip_loves' || table === 'trip_saves') && method === 'POST') {
      const list = table === 'trip_loves' ? loves : saves,
        stop = stops.get(body.stop_id);
      if (
        body.account_id !== me ||
        !stop ||
        stop.trip_id !== body.trip_id ||
        !(table === 'trip_loves' ? canSee(me, body.trip_id) : isViewer(me, body.trip_id))
      )
        return refused(table);
      if (list.some((x) => x.stop_id === body.stop_id && x.account_id === me))
        return again
          ? [201, null]
          : [409, { code: '23505', message: 'duplicate key value violates unique constraint' }];
      list.push({ ...body, created_at: now() });
      return [201, null];
    }
    if ((table === 'trip_loves' || table === 'trip_saves') && method === 'DELETE') {
      const list = table === 'trip_loves' ? loves : saves,
        i = list.findIndex(
          (x) =>
            x.stop_id === eq(q, 'stop_id') && x.account_id === me && eq(q, 'account_id') === me,
        );
      return [200, i < 0 ? [] : list.splice(i, 1)];
    }
    if (table === 'trip_comments' && method === 'POST') {
      const stop = stops.get(body.stop_id),
        text = String(body.body || '');
      if (
        body.author_id !== me ||
        !stop ||
        stop.trip_id !== body.trip_id ||
        !canSee(me, body.trip_id)
      )
        return refused(table);
      if (!/\S/.test(text) || text.length > 500) return unplain(table, 'trip_comments_length');
      if (!plain(text, true)) return unplain(table, 'trip_comments_plain');
      const id = body.id || randomUUID();
      if (comments.has(id))
        return again
          ? [201, null]
          : [409, { code: '23505', message: 'duplicate key value violates unique constraint' }];
      comments.set(id, { ...body, id, created_at: now() });
      return [201, null];
    }
    if (table === 'trip_comments' && method === 'DELETE') {
      const c = comments.get(eq(q, 'id'));
      if (!c || !(c.author_id === me || traveller(me, c.trip_id))) return [200, []];
      comments.delete(c.id);
      return [200, [c]];
    }
    if (table === 'places' && method === 'POST') {
      if (body.created_by !== me || !/^u-/.test(body.id || '')) return refused(table);
      if (!plain(body.name) || !plain(body.local_name)) return unplain(table, 'places_plain_text');
      if (!places.has(body.id)) places.set(body.id, { ...body });
      return [201, null];
    }
    if (table === 'trip_stops' && method === 'POST') {
      if (body.logged_by !== me || !traveller(me, body.trip_id)) return refused(table);
      if (stops.has(body.id) && again) return [201, null];
      if (/^u-/.test(body.place_id) && !places.has(body.place_id))
        return [
          409,
          {
            code: '23503',
            message: 'insert or update on table "trip_stops" violates foreign key constraint',
          },
        ];
      if (!plain(body.note, true)) return unplain(table, 'trip_stops_plain_note');
      if (!later(body.arrived_at, body.left_at)) return unplain(table, 'trip_stops_times');
      stops.set(body.id, {
        est: false,
        note: null,
        left_at: null,
        ...body,
        arrived_at: hm(body.arrived_at),
        left_at: hm(body.left_at),
        created_at: now(),
      });
      bump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_stops' && (method === 'PATCH' || method === 'DELETE')) {
      const s = stops.get(eq(q, 'id'));
      if (!s || !traveller(me, s.trip_id) || (s.logged_by && s.logged_by !== me)) return [200, []];
      if (method === 'DELETE') {
        dropStop(s.id);
        bump(s.trip_id);
        return [200, [s]];
      }
      const next = { ...s };
      for (const [k, v] of Object.entries(body)) {
        if (!['place_id', 'day', 'arrived_at', 'left_at', 'note', 'est'].includes(k))
          return [401, { code: '42501', message: 'permission denied for table trip_stops' }];
        next[k] = ['arrived_at', 'left_at'].includes(k) ? hm(v) : v;
      }
      if (!plain(next.note, true)) return unplain(table, 'trip_stops_plain_note');
      if (!later(next.arrived_at, next.left_at)) return unplain(table, 'trip_stops_times');
      Object.assign(s, next);
      bump(s.trip_id);
      return [200, [s]];
    }
    if (table === 'photos' && method === 'POST') {
      if (body.added_by !== me || !traveller(me, body.trip_id)) return refused(table);
      if (photos.has(body.id) && again) return [201, null];
      if (body.stop_id && stops.get(body.stop_id)?.trip_id !== body.trip_id)
        return [
          409,
          {
            code: '23503',
            message:
              'insert or update on table "photos" violates foreign key constraint "photos_trip_id_stop_id_fkey"',
          },
        ];
      if (!plain(body.caption)) return unplain(table, 'photos_plain_caption');
      if ([...photos.values()].filter((p) => p.trip_id === body.trip_id).length >= 300)
        return [400, { code: '23514', message: 'This trip already has 300 photos' }];
      photos.set(body.id, { caption: null, stop_id: null, ...body, created_at: now() });
      bump(body.trip_id);
      return [201, null];
    }
    if (table === 'photos' && (method === 'PATCH' || method === 'DELETE')) {
      const p = photos.get(eq(q, 'id'));
      if (!p || p.added_by !== me) return [200, []];
      if (method === 'DELETE') {
        photos.delete(p.id);
        for (let i = hides.length - 1; i >= 0; i--)
          if (hides[i].photo_id === p.id) hides.splice(i, 1);
      } else Object.assign(p, body);
      bump(p.trip_id);
      return [200, [p]];
    }
    if (table === 'photo_hides' && method === 'POST') {
      const p = photos.get(body.photo_id);
      if (body.hidden_by !== me || !p || !traveller(me, p.trip_id)) return refused(table);
      if (!hides.some((h) => h.photo_id === p.id && h.hidden_by === me)) {
        hides.push({ photo_id: p.id, hidden_by: me });
        bump(p.trip_id);
      }
      return [201, null];
    }
    if (table === 'photo_hides' && method === 'DELETE') {
      const i = hides.findIndex(
        (h) => h.photo_id === eq(q, 'photo_id') && h.hidden_by === me && eq(q, 'hidden_by') === me,
      );
      if (i < 0) return [200, []];
      const [h] = hides.splice(i, 1);
      bump(photos.get(h.photo_id)?.trip_id);
      return [200, [h]];
    }
    if (table === 'trip_stop_corrections' && method === 'POST') {
      const s = stops.get(body.stop_id);
      if (
        body.proposed_by !== me ||
        !traveller(me, body.trip_id) ||
        !s ||
        s.trip_id !== body.trip_id ||
        !s.logged_by ||
        s.logged_by === me
      )
        return refused(table);
      if (fixes.has(body.id) && again) return [201, null];
      if (!plain(body.reason)) return unplain(table, 'trip_stop_corrections_reason_check');
      fixes.set(body.id, {
        place_id: null,
        day: null,
        arrived_at: null,
        left_at: null,
        remove: false,
        reason: null,
        ...body,
        arrived_at: hm(body.arrived_at),
        left_at: hm(body.left_at),
        status: 'open',
        created_at: now(),
      });
      bump(body.trip_id);
      return [201, null];
    }
    if (table === 'trip_stop_corrections' && method === 'DELETE') {
      const c = fixes.get(eq(q, 'id'));
      if (!c || c.proposed_by !== me || c.status !== 'open') return [200, []];
      fixes.delete(c.id);
      bump(c.trip_id);
      return [200, [c]];
    }
    if (table === 'trip_stop_absences' && method === 'POST') {
      const s = stops.get(body.stop_id);
      if (body.account_id !== me || !traveller(me, body.trip_id) || s?.logged_by === me)
        return refused(table);
      if (!s || s.trip_id !== body.trip_id)
        return [
          409,
          {
            code: '23503',
            message:
              'insert or update on table "trip_stop_absences" violates foreign key constraint',
          },
        ];
      if (!absences.some((a) => a.stop_id === s.id && a.account_id === me)) {
        absences.push({ trip_id: s.trip_id, stop_id: s.id, account_id: me });
        bump(s.trip_id);
      }
      return [201, null];
    }
    if (table === 'trip_stop_absences' && method === 'DELETE') {
      const i = absences.findIndex(
        (a) => a.stop_id === eq(q, 'stop_id') && a.account_id === me && eq(q, 'account_id') === me,
      );
      if (i < 0) return [200, []];
      const [a] = absences.splice(i, 1);
      bump(a.trip_id);
      return [200, [a]];
    }
    return null;
  }

  // The private trip-photos bucket: <trip>/<photo>.jpg, travellers only, no links.
  function storage(me, method, p, req) {
    const m = p.match(
      /^\/storage\/v1\/object\/(authenticated\/)?trip-photos\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.jpg$/,
    );
    const no = (code, error, message) => [400, { statusCode: String(code), error, message }];
    if (!m) return no(404, 'not_found', 'Object not found');
    const [, auth, trip, id] = m,
      key = `${trip}/${id}.jpg`;
    if (method === 'POST' && !auth) {
      if (!traveller(me, trip))
        return no(403, 'Unauthorized', 'new row violates row-level security policy');
      if (files.has(key)) return no(409, 'Duplicate', 'The resource already exists');
      const bytes = req.postDataBuffer() || Buffer.alloc(0),
        type = req.headers()['content-type'] || '';
      if (bytes.length > 1.5 * 1024 * 1024)
        return no(413, 'Payload too large', 'The object exceeded the maximum allowed size');
      if (!/^image\/(jpeg|png|webp)$/.test(type))
        return no(415, 'invalid_mime_type', `mime type ${type} is not supported`);
      files.set(key, { body: bytes, type, owner: me });
      return [200, { Key: 'trip-photos/' + key, Id: randomUUID() }];
    }
    if (method === 'GET' && auth) {
      const f = files.get(key);
      if (!f || !(traveller(me, trip) || (isViewer(me, trip) && !hidden(id))))
        return no(404, 'not_found', 'Object not found');
      return { file: f };
    }
    if (method === 'DELETE' && !auth) {
      const f = files.get(key);
      if (!f || f.owner !== me) return [200, []];
      files.delete(key);
      return [200, [{ name: key }]];
    }
    return no(400, 'invalid', 'Not supported here');
  }

  async function handle(route) {
    const req = route.request(),
      url = new URL(req.url()),
      method = req.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    // No signal: the request never arrives.
    if (offline.on) return route.abort('internetdisconnected');
    let body = null;
    try {
      body = req.postData() ? JSON.parse(req.postData()) : null;
    } catch {}
    calls.push({ method, path: url.pathname + url.search, body });
    // A lost answer: the request is carried out, then the signal drops before the reply.
    const lost =
      lose.n > 0 && method === (lose.method || method) && url.pathname.startsWith(lose.path || '/');
    if (lost) lose.n--;
    const send = (status, data) =>
      lost
        ? route.abort('connectionreset')
        : route.fulfill({
            status,
            headers: { ...CORS, 'content-type': 'application/json' },
            body: data === null || status === 204 ? '' : JSON.stringify(data),
          });
    if (req.headers().apikey !== FAKE_KEY) return send(401, { message: 'No API key found' });
    const p = url.pathname;
    if (p === '/auth/v1/otp') {
      const email = String(body?.email || '').toLowerCase();
      if (!users.has(email)) {
        const i = inviteFor(body?.data?.invite);
        if (email !== founder && !inviteWorks(i))
          return send(403, { code: 403, error_code: 'unexpected_failure', msg: INVITE_ONLY });
        users.set(email, { id: randomUUID(), email });
      }
      codes.set(email, String(100000 + Math.floor(Math.random() * 900000)));
      return send(200, {});
    }
    if (p === '/auth/v1/verify') {
      const email = String(body?.email || '').toLowerCase();
      if (!codes.get(email) || codes.get(email) !== body?.token)
        return send(403, {
          code: 403,
          error_code: 'otp_expired',
          msg: 'Token has expired or is invalid',
        });
      codes.delete(email);
      return send(200, session(users.get(email).id));
    }
    if (p === '/auth/v1/token') {
      const id = refresh.get(body?.refresh_token);
      if (!id || !byId(id))
        return send(400, {
          code: 400,
          error_code: 'refresh_token_not_found',
          msg: 'Invalid Refresh Token: Refresh Token Not Found',
        });
      refresh.delete(body.refresh_token);
      return send(200, session(id));
    }
    const token = (req.headers().authorization || '').replace(/^Bearer /, ''),
      me = access.get(token);
    if (p === '/auth/v1/logout') {
      access.delete(token);
      if (url.searchParams.get('scope') === 'global')
        for (const list of [access, refresh])
          for (const [k, id] of list) if (id === me) list.delete(k);
      return send(204, null);
    }
    if (!me || !byId(me)) return send(401, { code: 'PGRST301', message: 'JWT expired' });
    if (p.startsWith('/storage/v1/')) {
      const r = storage(me, method, p, req);
      if (r.file)
        return route.fulfill({
          status: 200,
          headers: { ...CORS, 'content-type': r.file.type },
          body: r.file.body,
        });
      return send(...r);
    }
    const m = p.match(/^\/rest\/v1\/rpc\/(\w+)$/);
    if (m) {
      if (!rpc[m[1]]) return send(404, { message: 'no such function' });
      return send(...rpc[m[1]](me, body || {}));
    }
    const t = p.match(/^\/rest\/v1\/(\w+)$/);
    if (t) return send(...rest(me, method, t[1], url.searchParams, body));
    return send(404, { message: 'not found' });
  }

  return {
    url: FAKE_URL,
    key: FAKE_KEY,
    founder,
    handle,
    calls,
    codes,
    profiles,
    friendships,
    invites,
    blocks,
    reports,
    priv,
    users,
    admins,
    access,
    refresh,
    trips,
    travellers,
    approvals,
    places,
    stops,
    photos,
    hides,
    fixes,
    absences,
    files,
    settings,
    viewers,
    viewerYes,
    loves,
    comments,
    saves,
    routes,
    items,
    options,
    votes,
    ticks,
    replies,
    energy,
    meets,
    splits,
    sides,
    picks,
    parties,
    tells,
    marks,
    spends,
    days,
    stays,
    offline,
    lose,
    // A trip made directly, with these members already travelling on it. Returns its id.
    trip(title, starts, ends, ids) {
      const id = makeTrip(title, starts, ends, ids[0]);
      for (const who of ids.slice(1))
        travellers.push({
          trip_id: id,
          account_id: who,
          status: 'active',
          invited_by: ids[0],
          created_at: now(),
        });
      return id;
    },
    // A member made directly, for tests that start with people already in place.
    member(name, email = name.toLowerCase() + '@example.test') {
      const id = randomUUID();
      users.set(email, { id, email });
      makeMember(id, name, '18+');
      return id;
    },
    // An invite link made by a member, onto one of their trips if given. Returns its code.
    invite(from, note = null, trip = null) {
      return rpc.create_friend_invite(from, { p_note: note, p_trip: trip })[1];
    },
    // A trip shared with these viewers: every traveller says yes and picks "after the trip".
    share(trip, ids, live = false) {
      for (const x of actives(trip))
        settings.set(trip + ':' + x.account_id, live ? 'viewers_live' : 'viewers_after');
      for (const v of ids) {
        viewers.push({
          trip_id: trip,
          viewer_id: v,
          invited_by: actives(trip)[0].account_id,
          created_at: now(),
        });
        for (const x of actives(trip))
          viewerYes.push({
            trip_id: trip,
            viewer_id: v,
            traveller_id: x.account_id,
            created_at: now(),
          });
      }
    },
    befriend(a, b) {
      friendships.push({ requester_id: a, addressee_id: b, status: 'accepted', created_at: now() });
    },
    ask(from, to) {
      friendships.push({
        requester_id: from,
        addressee_id: to,
        status: 'pending',
        created_at: now(),
      });
    },
    // A session for a member, in the shape the app keeps, to start a test signed in.
    sessionFor(id) {
      const s = session(id);
      return { ...s, user: { id, email: byId(id).email } };
    },
  };
}

// Points a browser context's app at the stand-in: the data file gets its address and key, and
// its requests are answered from memory. Call before the page opens.
export async function useBackend(context, fake) {
  await context.route(/\/data\.[0-9a-f]+\.js$/, async (r) => {
    const res = await r.fetch();
    const text = await res.text();
    if (!text.includes('"backend":{}')) throw new Error('data file has no empty backend to fill');
    await r.fulfill({
      response: res,
      body: text.replace(
        '"backend":{}',
        '"backend":' + JSON.stringify({ url: fake.url, key: fake.key }),
      ),
    });
  });
  await context.route(
    (u) => u.origin === fake.url,
    (r) => fake.handle(r),
  );
}
