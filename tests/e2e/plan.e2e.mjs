// Planning a trip together, end to end on a real local Supabase, through the same API calls the
// phones make: the group's route, items sent twice (as a phone resending after a lost answer
// does), shared work changed by someone else, a poll with names, a secret budget poll, private
// packing ticks, replies, Needs you, and what a viewer-to-be and a stranger can fetch.
// Run by .github/workflows/accounts.yml; not part of `npm test`.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql, rest, rpc, signIn } from './supabase.mjs';

const FOUNDER = 'alex.plan@example.test';
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const who = {};
let trip;

before(async () => {
  sql(
    `insert into public.places (id, kind, name) values ('kyoto-fushimi-inari', 'guide', 'Fushimi Inari') on conflict (id) do nothing`,
  );
  sql(
    `insert into private.settings (key, value) values ('founder_email', '${FOUNDER}') on conflict (key) do update set value = excluded.value`,
  );
  const alex = await signIn(FOUNDER);
  assert.equal((await rpc('finish_sign_in', { p_name: 'Alex' }, alex.access_token)).status, 200);
  who.alex = { token: alex.access_token, id: alex.user.id };
  for (const name of ['Sam', 'Noor', 'Maya']) {
    const code = (await rpc('create_friend_invite', {}, who.alex.token)).json;
    const s = await signIn(name.toLowerCase() + '.plan@example.test', { invite: code });
    const r = await rpc(
      'finish_sign_in',
      { p_invite: code, p_name: name, p_age_band: '18+' },
      s.access_token,
    );
    assert.equal(r.json?.invite, 'ok', r.text);
    who[name.toLowerCase()] = { token: s.access_token, id: s.user.id };
  }
  const made = await rpc(
    'create_trip',
    { p_title: 'Japan, summer', p_starts_on: day(200), p_ends_on: day(214) },
    who.alex.token,
  );
  assert.equal(made.status, 200, made.text);
  trip = made.json;
  for (const p of ['sam', 'noor']) {
    const r = await rest('trip_travellers', {
      method: 'POST',
      token: who.alex.token,
      body: { trip_id: trip, account_id: who[p].id, status: 'invited', invited_by: who.alex.id },
    });
    assert.equal(r.status, 201, r.text);
  }
  // Sam joins first, then says yes to Noor, who can then join too.
  assert.equal((await rpc('accept_trip_invite', { p_trip: trip }, who.sam.token)).status, 204);
  const yes = await rest('trip_traveller_approvals', {
    method: 'POST',
    token: who.sam.token,
    body: { trip_id: trip, invitee_id: who.noor.id, traveller_id: who.sam.id },
  });
  assert.equal(yes.status, 201, yes.text);
  assert.equal((await rpc('accept_trip_invite', { p_trip: trip }, who.noor.token)).status, 204);
});

const add = (table, body, p, conflict = 'id') =>
  rest(`${table}?on_conflict=${conflict}`, {
    method: 'POST',
    body,
    token: who[p].token,
    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
  });
const change = (table, filter, body, p) =>
  rest(`${table}?${filter}`, {
    method: 'PATCH',
    body,
    token: who[p].token,
    headers: { Prefer: 'return=representation' },
  });
const plan = async (p, version) =>
  (await rpc('trip_plan', { p_trip: trip, p_version: version ?? null }, who[p].token)).json;

test('the route is the group’s, and the last change stands', async () => {
  const a = await rpc(
    'set_trip_route',
    {
      p_trip: trip,
      p_cities: [
        { city: 'tokyo', days: 4 },
        { city: 'kyoto', days: 3 },
      ],
      p_starts_on: day(200),
    },
    who.alex.token,
  );
  assert.equal(a.status, 200, a.text);
  const b = await rpc(
    'set_trip_route',
    {
      p_trip: trip,
      p_cities: [
        { city: 'tokyo', days: 4 },
        { city: 'kyoto', days: 3 },
        { city: 'osaka', days: 2 },
      ],
      p_starts_on: day(200),
    },
    who.sam.token,
  );
  assert.equal(b.json, 2);
  const seen = await plan('noor');
  assert.deepEqual(
    seen.route.cities.map((c) => c.city),
    ['tokyo', 'kyoto', 'osaka'],
  );
  assert.equal(seen.route.by, who.sam.id);
  const bad = await rpc(
    'set_trip_route',
    { p_trip: trip, p_cities: [{ city: 'tokyo', days: 99 }] },
    who.alex.token,
  );
  assert.equal(bad.status, 400, bad.text);
});

test('how the route is travelled goes with it, and an older app leaves it be', async () => {
  const p_cities = [
      { city: 'tokyo', days: 4 },
      { city: 'kyoto', days: 3 },
      { city: 'osaka', days: 2 },
    ],
    send = (more) =>
      rpc(
        'set_trip_route',
        { p_trip: trip, p_cities, p_starts_on: day(200), ...more },
        who.sam.token,
      );
  assert.equal((await plan('noor')).ways, null);
  const r = await send({ p_ways: { back: true, wheels: ['osaka'] } });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual((await plan('noor')).ways, { back: true, wheels: ['osaka'] });
  assert.equal((await send({})).status, 200);
  assert.equal((await plan('noor')).ways.back, true);
  assert.equal((await send({ p_ways: { why: 'x' } })).status, 400);
});

test('what Noor can’t eat is Noor’s to tell, for the travellers alone', async () => {
  const food = { dont: [], allergic: ['peanut'], pen: true },
    row = { trip_id: trip, account_id: who.noor.id, food, work: null, pace: null },
    post = (p) => add('trip_tells', row, p, 'trip_id,account_id');
  assert.ok(!(await post('sam')).ok, 'nobody tells it for Noor');
  const r = await post('noor');
  assert.ok(r.ok, r.text);
  assert.deepEqual((await plan('sam')).tells, [{ who: who.noor.id, food, work: null, pace: null }]);
  assert.deepEqual(
    (await rest(`trip_tells?trip_id=eq.${trip}`, { token: who.maya.token })).json,
    [],
  );
  const mine = `trip_id=eq.${trip}&account_id=eq.${who.noor.id}`,
    off = await change('trip_tells', mine, { food: null }, 'noor');
  assert.ok(off.ok, off.text);
  assert.deepEqual((await plan('sam')).tells, []);
});

test('items sent twice arrive once, and shared work is anyone’s to change', async () => {
  const booking = {
    id: randomUUID(),
    trip_id: trip,
    kind: 'booking',
    added_by: who.alex.id,
    title: 'Ryokan in Kyoto',
    booking_type: 'stay',
    due_on: day(30),
    amount: 480,
    currency: 'CAD',
  };
  for (let i = 0; i < 2; i++) assert.ok((await add('trip_plan_items', booking, 'alex')).ok);
  const note = {
    id: randomUUID(),
    trip_id: trip,
    kind: 'note',
    added_by: who.alex.id,
    title: 'Suica',
    body: 'On your phone before you fly.',
  };
  assert.ok((await add('trip_plan_items', note, 'alex')).ok);
  assert.equal((await plan('sam')).items.length, 2);

  const took = await change(
    'trip_plan_items',
    `id=eq.${booking.id}`,
    { owner_id: who.sam.id },
    'sam',
  );
  assert.equal(took.json?.length, 1, took.text);
  const rewrite = await change('trip_plan_items', `id=eq.${note.id}`, { body: 'Mine now' }, 'sam');
  assert.equal(rewrite.ok, false, 'Sam cannot rewrite Alex’s note');
  const needs = (await rpc('trip_needs', {}, who.sam.token)).json;
  assert.deepEqual(
    needs.due.map((d) => d.what),
    [],
  );
  await change('trip_plan_items', `id=eq.${booking.id}`, { due_on: day(3) }, 'noor');
  const soon = (await rpc('trip_needs', {}, who.sam.token)).json;
  assert.deepEqual(
    soon.due.map((d) => d.what),
    ['Ryokan in Kyoto'],
  );

  const reply = { id: randomUUID(), trip_id: trip, item_id: note.id, author_id: who.noor.id };
  for (let i = 0; i < 2; i++)
    assert.ok((await add('trip_plan_replies', { ...reply, body: 'Done!' }, 'noor')).ok);
  assert.equal((await plan('alex')).replies.length, 1);
});

test('a poll shows names; a secret one shows only who answered and the lowest answer', async () => {
  const open = {
    id: randomUUID(),
    trip_id: trip,
    kind: 'poll',
    added_by: who.alex.id,
    title: 'Two nights in Osaka?',
    closes_at: new Date(Date.now() + 3 * 864e5).toISOString(),
  };
  assert.ok((await add('trip_plan_items', open, 'alex')).ok);
  const yes = { id: randomUUID(), trip_id: trip, item_id: open.id, label: 'Yes', position: 0 };
  assert.ok((await add('trip_plan_options', yes, 'alex')).ok);
  const theirs = await add(
    'trip_plan_options',
    { id: randomUUID(), trip_id: trip, item_id: open.id, label: 'No' },
    'sam',
  );
  assert.equal(theirs.ok, false, 'only the asker adds options');
  assert.equal(
    (await rpc('trip_needs', {}, who.sam.token)).json.polls.length,
    1,
    'the poll waits for Sam',
  );
  const vote = { trip_id: trip, item_id: open.id, account_id: who.sam.id, option_id: yes.id };
  for (let i = 0; i < 2; i++)
    assert.ok((await add('trip_plan_votes', vote, 'sam', 'item_id,account_id')).ok);
  assert.equal((await rpc('trip_needs', {}, who.sam.token)).json.polls.length, 0);
  assert.deepEqual(
    (await plan('noor')).votes.filter((v) => v.item === open.id).map((v) => v.who),
    [who.sam.id],
  );

  const secret = { ...open, id: randomUUID(), title: 'Hotel per night, each', secret: true };
  assert.ok((await add('trip_plan_items', secret, 'alex')).ok);
  const opts = ['Under $80', '$80 to $150', 'Over $150'].map((label, position) => ({
    id: randomUUID(),
    trip_id: trip,
    item_id: secret.id,
    label,
    position,
  }));
  for (const o of opts) assert.ok((await add('trip_plan_options', o, 'alex')).ok);
  const answer = (p, o) =>
    add(
      'trip_plan_votes',
      { trip_id: trip, item_id: secret.id, account_id: who[p].id, option_id: opts[o].id },
      p,
      'item_id,account_id',
    );
  assert.ok((await answer('alex', 2)).ok);
  assert.ok((await answer('sam', 0)).ok);
  let seen = await plan('noor');
  assert.equal(seen.votes.filter((v) => v.item === secret.id).length, 0);
  assert.equal(seen.secret[0].answered.length, 2);
  assert.equal(seen.secret[0].lowest, null, 'no result while Noor has still to answer');
  assert.ok((await answer('noor', 1)).ok);
  seen = await plan('alex');
  assert.equal(seen.secret[0].lowest, opts[0].id);
  assert.deepEqual(
    seen.votes.filter((v) => v.item === secret.id).map((v) => v.who),
    [who.alex.id],
    'Alex sees only their own answer',
  );
  const opened = await change('trip_plan_items', `id=eq.${secret.id}`, { secret: false }, 'alex');
  assert.equal(opened.ok, false, 'a secret poll stays secret');
});

test('packing ticks are your own', async () => {
  const item = {
    id: randomUUID(),
    trip_id: trip,
    kind: 'pack',
    added_by: who.noor.id,
    title: 'Plug adapter',
    everyone: true,
  };
  assert.ok((await add('trip_plan_items', item, 'noor')).ok);
  assert.ok(
    (
      await add(
        'trip_plan_ticks',
        { trip_id: trip, item_id: item.id, account_id: who.noor.id },
        'noor',
        'item_id,account_id',
      )
    ).ok,
  );
  assert.deepEqual((await plan('noor')).ticks, [item.id]);
  assert.deepEqual((await plan('sam')).ticks, []);
});

test('a place saved on a phone goes to the plan as an idea, as the app sends it', async () => {
  // The trips saving offers: only those you travel on, never one you are not on.
  const mine = (p) => rpc('my_trips', {}, who[p].token).then((r) => r.json.map((t) => t.id));
  assert.ok((await mine('sam')).includes(trip));
  assert.ok(!(await mine('maya')).includes(trip));
  // What plSuggest queues: the idea with its place and city, then Sam's "I'd go", each sent
  // twice as a phone resending after a lost answer does.
  const idea = {
    id: randomUUID(),
    trip_id: trip,
    kind: 'idea',
    added_by: who.sam.id,
    title: 'Fushimi Inari',
    place_id: 'kyoto-fushimi-inari',
    city_id: 'kyoto',
  };
  const go = { trip_id: trip, item_id: idea.id, account_id: who.sam.id, option_id: null };
  for (let i = 0; i < 2; i++) {
    assert.ok((await add('trip_plan_items', idea, 'sam')).ok);
    assert.ok((await add('trip_plan_votes', go, 'sam', 'item_id,account_id')).ok);
  }
  const seen = (await plan('noor')).items.filter((i) => i.place === 'kyoto-fushimi-inari');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].city, 'kyoto');
  assert.equal((await plan('noor')).votes.filter((v) => v.item === idea.id).length, 1);
  // Someone not on the trip cannot put an idea on it.
  const outside = await add(
    'trip_plan_items',
    { ...idea, id: randomUUID(), added_by: who.maya.id },
    'maya',
  );
  assert.equal(outside.ok, false, outside.text);
  // Undo: the idea comes off the plan, and its "I'd go" with it.
  const off = await rest(`trip_plan_items?id=eq.${idea.id}`, {
    method: 'DELETE',
    token: who.sam.token,
  });
  assert.equal(off.status, 204, off.text);
  const after = await plan('alex');
  assert.equal(
    after.items.some((i) => i.id === idea.id),
    false,
  );
  assert.equal(
    after.votes.some((v) => v.item === idea.id),
    false,
  );
});

test('nobody off the trip sees the plan, and an unchanged plan costs a few bytes', async () => {
  assert.equal(await plan('maya'), null);
  const rows = await rest(`trip_plan_items?trip_id=eq.${trip}`, { token: who.maya.token });
  assert.deepEqual(rows.json, []);
  const routes = await rest(`trip_routes?trip_id=eq.${trip}`, { token: who.maya.token });
  assert.deepEqual(routes.json, []);
  const v = (await plan('alex')).version;
  assert.deepEqual(await plan('alex', v), { version: v, same: true });
});

test('leaving takes your part, and shared work stays with the group', async () => {
  const before = await plan('alex');
  const left = await rest(`trip_travellers?trip_id=eq.${trip}&account_id=eq.${who.alex.id}`, {
    method: 'DELETE',
    token: who.alex.token,
  });
  assert.equal(left.status, 204, left.text);
  const after = await plan('sam');
  assert.equal(
    after.items.some((i) => i.kind === 'note'),
    false,
    'Alex’s note went with them',
  );
  const booking = after.items.find((i) => i.kind === 'booking');
  assert.equal(booking.by, null, 'the booking stays, with no name');
  assert.equal(after.secret[0].answered.length, 2, 'Alex’s secret answer went too');
  assert.ok(after.version > before.version);
});
