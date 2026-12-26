// What to bring for the next outing. Not the suitcase list (src/pack.js): the few things this one
// stop needs, asked just before leaving. Each is "Have it" or "Don't". A "don't" becomes a bar
// under the header on every screen until it is sorted out, so it can't be forgotten by tapping on
// to something else.
//
//   - Shown under Next up on Today (src/nextup.js), at most five, plus your own.
//   - What a place asks for: the ticket when it has to be booked, what to wear (src/manners.js),
//     swimwear and trail shoes (src/pack.js), travel sickness pills (src/ride.js), then sun or rain.
//   - Marks are for the day, so a hat you have at the first stop is still a hat at the second.
//
// Kept on this phone only, and dropped once the day is over.

const BR_KEY = 'tr-bring'; // { "2027-07-11": { items: { id: { s, t, ico, of, for, at } }, own: { of: [id] } } }
const BR_MAX = 5;
const BR_HAVE = 1;
const BR_MISSING = 0;
const BR_WITHOUT = 2; // decided to go without it

function brAll() {
  try {
    const all = JSON.parse(localStorage.getItem(BR_KEY) || '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}
function brDay(day) {
  const d = brAll()[day];
  return {
    items: d?.items && typeof d.items === 'object' ? d.items : {},
    own: d?.own && typeof d.own === 'object' ? d.own : {},
  };
}
function brWrite(day, d) {
  const today = tlToday(),
    all = Object.fromEntries(Object.entries(brAll()).filter(([k]) => k >= today));
  all[day] = d;
  lvSet(BR_KEY, JSON.stringify(all));
}

// Which outing a Next up line is about: its id, day, place and name.
function brOuting(e, today) {
  const far = e.far || e.at >= 1440,
    next = new Date(today + 'T12:00:00Z');
  next.setUTCDate(next.getUTCDate() + 1);
  const place = e.fw || e.place || e.ticket?.place || '';
  return {
    of: place || nuId(e),
    day: far ? next.toISOString().slice(0, 10) : today,
    place: validPlace(place) ? P[place] : null,
    name: e.title,
    ico: e.ico,
    ticket: e.ticket || null,
    needs: e.needs || null, // a rite brings its own list (src/journey.js)
    at: e.at == null ? null : e.at % 1440,
  };
}
// What today's later stops can't do without. You go from one to the next, not back to the stay, so
// their tickets and what to wear are asked for before the first: [{ id, ico, t, of, for, at }].
function brLater(o) {
  const dates = rdDates();
  if (!dates || o.day !== dates.today) return [];
  const d = rdDayList()[tpDays(dates.first, o.day)],
    been = nuBeen(o.day),
    mins = nuMins(tlNow()),
    out = [];
  for (const p of d?.items || []) {
    const at = d.day?.at?.[p.id] ? nuMins(d.day.at[p.id]) : null;
    if (p.id === o.of || been.has(p.id) || crShutOn(p, o.day)) continue;
    if (at !== null && at < mins - NU_OVER) continue;
    const more = { of: p.id, for: p.name, at };
    if (rdMust(p))
      out.push({ id: `ticket-${p.id}`, ico: 'ticket', t: `Ticket, ${p.name}`, ...more });
    if (C[p.cityId]?.manners)
      for (const w of etWear(p, C[p.cityId]))
        out.push({ id: w, ico: ET_WEAR[w][0], t: ET_WEAR[w][1], ...more });
  }
  return out;
}
// The travel day this outing sets off on: its facts, and whether it crosses a border.
function brMove(o) {
  const dates = rdDates(),
    d = dates && rdDayList()[tpDays(dates.first, o.day)],
    to = d?.to || d?.night;
  return to ? [d.city, to] : null;
}
const brLeg = (o) => brMove(o) && tvLeg(...brMove(o));
const brBorder = (o) => {
  const m = brMove(o);
  return Boolean(m && m[0].country !== m[1].country);
};
// The things one outing asks for, the ones you can't get in without first: [{ id, ico, t }].
function brNeeds(o) {
  if (o.needs) return o.needs;
  const out = [],
    add = (id, ico, t, more) => out.some((x) => x.id === id) || out.push({ id, ico, t, ...more }),
    later = () => brLater(o).forEach(({ id, ico, t, ...more }) => add(id, ico, t, more));
  // Parting for a while: what you can't borrow from the others.
  if (splPick(splToday(gePlan())) || gnApart()) {
    add('staykey', 'key', 'A way into the stay');
    add('battery', 'phone', 'Phone charged');
  }
  if (o.ico === 'plane') {
    // No border on this trip: a photo card will do.
    if (S.trip.every((id) => C[id]?.country === enHome())) add('photoid', 'passport', 'Photo ID');
    else add('passport', 'passport', S.kids === 'baby' ? 'Passports, the baby’s too' : 'Passport');
    if (S.kids === 'baby') add('babyway', 'bottle', 'Milk and nappies for the way');
    // Small planes weigh every bag (data/moves.json).
    const kg = brLeg(o)?.kg;
    if (kg) add('kg', 'bag', `Bags under ${kg} kg, soft ones`);
    add('charger', 'plug', 'Chargers and cables');
    // Leaving home, there is no room to hand back.
    if (o.day > (S.startDate || '') && !czAt(o.day) && !vnTonight(tpShift(o.day, -1)))
      add('roomkey', 'key', 'Room key, to hand back');
    return out;
  }
  // A medicine that falls due while you are out goes in the day bag, not only in the suitcase.
  const pill = mdDue(o);
  if (pill) add('meds', 'pill', `Medicine, for ${lvClock(pill)}`);
  if (!o.place) {
    if (o.ico === 'car') {
      add('fuel', 'car', 'A full tank');
      add('snacks', 'cup', 'Water and snacks');
      add('offmap', 'map', 'Map saved for no signal');
    }
    if (!o.ticket && ['train', 'bus', 'ship'].includes(o.ico))
      add(`ticket-${o.of}`, 'ticket', 'Your ticket');
    if (['train', 'bus', 'ship', 'car'].includes(o.ico)) {
      if (brBorder(o)) add('passport', 'passport', 'Passport, for the border');
      add('bags', 'bag', 'All your bags');
      if (o.ico !== 'car') add('charger', 'plug', 'Chargers and cables');
      if (!vnTonight(tpShift(tlToday(), -1))) add('roomkey', 'key', 'Room key, to hand back');
    } else if (o.ico !== 'key') later();
    return out.slice(0, BR_MAX);
  }
  const p = o.place,
    c = C[p.cityId];
  if (!c) return out;
  if (kdCarrier(p)) add('carrier', 'pram', 'Baby carrier: strollers wait outside');
  if (S.kids === 'baby') add('babybag', 'bottle', 'Baby bag: nappies, wipes, a snack');
  if (rdMust(p) && !o.ticket) add(`ticket-${p.id}`, 'ticket', 'Your ticket');
  // The over-65 price is asked for with a photo ID (src/senior.js).
  if (snNeedsId(p)) add('seniorid', 'passport', 'Photo ID, for the over-65 price');
  if (c.manners) for (const w of etWear(p, c)) add(w, ...ET_WEAR[w]);
  const w = pkWeather(c, new Set([Number(o.day.slice(5, 7))])),
    ice = w?.lo <= -2 && p.roof !== 'in';
  // A game drive: cold before the sun is up, dust and light after (src/safari.js).
  if (c.safari) {
    for (const [id, ico, t] of srBring(p)) add(id, ico, t);
    later();
    return out.slice(0, BR_MAX);
  }
  // On the lifts: the pass, the helmet, gloves (src/ski.js).
  if (swIs(p)) {
    for (const [id, ico, t] of SW_BRING) add(id, ico, t);
    later();
    return out.slice(0, BR_MAX);
  }
  // A park: nothing there works without the phone (src/parks.js).
  if (fwIs(p) && p.fw) {
    for (const [id, ico, t] of FW_BRING) add(id, ico, t);
    if (w?.hi >= 28) add('sunhat', 'sun', 'Hat and sunscreen');
    if (w?.wet >= 10) add('poncho', 'umbrella', 'A rain poncho, easier than an umbrella');
    later();
    return out.slice(0, BR_MAX);
  }
  // On ice, the shoes with grip below are the ones to wear.
  for (const r of pkPlaceRows([{ ...p, where: c.name, _c: c, cold: w?.hi <= 8 }]))
    if (r.id === 'trail' ? !ice : r.id === 'swim' || !c.manners) add(r.id, r.ico, r.title);
  if (rsBumpy([rsPlace(p)].filter(Boolean)).length)
    add('ride', 'tummy', 'Travel sickness pills or ginger');
  later();
  // Nobody needs a sunhat for the evening.
  const dusk =
    timeRank(p) >= 5 || (o.day === tlToday() && Math.max(nuMins(tlNow()), o.at ?? 0) >= 16.5 * 60);
  // Out in the snow an umbrella is no help.
  const snow = w && w.lo <= 0 && w.hi <= 4;
  if (snow && p.roof !== 'in') {
    add('warm', 'shirt', p.night ? 'Your warmest layers' : 'Hat, gloves and a warm layer');
    if (w.lo <= -2) add('grips', 'walk', 'Shoes with grip for ice');
  }
  if (w?.wet >= 12 && !snow && p.roof !== 'in') add('umbrella', 'umbrella', 'Umbrella');
  if (w?.hi >= 28 && p.roof !== 'in' && !dusk) {
    add('bottle', 'cup', 'Water');
    add('sunhat', 'sun', 'Hat and sunscreen');
  }
  return out.slice(0, BR_MAX);
}
// Those, plus your own for this outing, each with its mark: 1, 0, 2 or undefined.
function brList(o) {
  const d = brDay(o.day),
    own = (Array.isArray(d.own[o.of]) ? d.own[o.of] : [])
      .filter((id) => d.items[id])
      .map((id) => ({ id, ico: 'bag', t: tlStr(d.items[id].t, 60), own: true }));
  return [...brNeeds(o), ...own].map((x) => {
    // A ticket already in the pouch for this place and day answers for itself.
    const kept =
      x.id.startsWith('ticket-') &&
      tkList().some((t) => t.place === x.id.slice(7) && (!t.day || t.day === o.day));
    return { ...x, s: kept ? BR_HAVE : d.items[x.id]?.s };
  });
}

// Whether the list under Next up already asks for all of today's temple and pool things.
function brWears(here, d) {
  const dates = rdDates(),
    e = dates && nuPick(dates);
  if (!e || e.quiet) return false;
  const o = brOuting(e, dates.today),
    asks = new Set(o.day === dates.today ? brNeeds(o).map((x) => x.id) : []);
  return (d.items || []).every((p) => etWear(p, here).every((w) => asks.has(w)));
}

// ---------------------------------------------------------------- under Next up
let brNow = null,
  brAdding = false;
function brHtml(e, today) {
  // On the train, or on the way back to bed: nothing to gather.
  if (e.quiet) return '';
  brNow = brOuting(e, today);
  const list = brList(brNow),
    left = list.filter((x) => x.s === undefined).length,
    missing = list.filter((x) => x.s === BR_MISSING).length;
  const add = brAdding
    ? `<form class="br-form"><input name="t" maxlength="60" aria-label="Something else to bring" placeholder="Something else" autocomplete="off"><button type="submit" class="btn small">Add</button></form>`
    : `<button type="button" class="br-more" data-action="br-add">${icon('plus')}${list.length ? 'Add your own' : 'Anything to bring?'}</button>`;
  // A bag already packed is one tap, not one a line.
  const all =
    left > 1 && !brAdding
      ? `<button type="button" class="br-more br-all" data-action="br-all">${icon('check')}Have it all</button>`
      : '';
  if (!list.length) return `<div class="br">${add}</div>`;
  const rows = list
    .map(
      (x) =>
        `<li class="br-row${x.s === BR_HAVE ? ' have' : x.s === BR_MISSING ? ' missing' : x.s === BR_WITHOUT ? ' without' : ''}">${icon(x.ico)}<span>${esc(x.t)}</span><span class="br-ask" role="group" aria-label="${esc(x.t)}"><button type="button" data-action="br-mark" data-id="${esc(x.id)}" data-key="${BR_HAVE}" aria-pressed="${x.s === BR_HAVE}">${icon('check')}Have</button><button type="button" data-action="br-mark" data-id="${esc(x.id)}" data-key="${BR_MISSING}" aria-pressed="${x.s === BR_MISSING}">${icon('close')}Don’t</button></span></li>`,
    )
    .join('');
  const say = missing
    ? `${missing} missing`
    : left
      ? left === list.length
        ? `${left} thing${left > 1 ? 's' : ''}`
        : `${left} to check`
      : 'All set';
  // Asked "Been here yet?", the first thing is the answer: the list waits folded. The same once
  // the stop has most likely begun.
  const open = missing || brAdding || (left && !e.asks && !e.begun);
  return `<details class="br${missing ? ' bad' : left ? '' : ' ok'}" data-keep="bring"${open ? ' open' : ''}><summary>${icon(missing ? 'info' : left ? 'bag' : 'check')}<b>Bring</b><small>${say}</small>${icon('down')}</summary><ul class="br-list">${rows}</ul>${all ? `<div class="br-foot">${add}${all}</div>` : add}</details>`;
}
function brMark(day, id, s, more = {}) {
  const d = brDay(day),
    was = d.items[id];
  if (s === was?.s) delete d.items[id].s;
  else d.items[id] = { ...was, ...more, s };
  brWrite(day, d);
  brDraw();
}
function brDraw() {
  nuRefresh();
  huRefresh();
  brFlag();
}

// ---------------------------------------------------------------- the bar on every screen
// What is missing for today's or tomorrow's outings that aren't behind you.
function brMissing() {
  if (!S.trip.length || !S.startDate) return [];
  const today = tlToday(),
    mins = nuMins(tlNow()),
    out = [];
  for (const [day, d] of Object.entries(brAll())) {
    if (day < today || !d?.items || typeof d.items !== 'object') continue;
    const done = day === today ? new Set(nuDone(day)) : new Set();
    for (const [id, x] of Object.entries(d.items)) {
      if (x?.s !== BR_MISSING || done.has(x.of) || S.visited.includes(x.of)) continue;
      // Too late to matter: an hour after it began, or the end of the day for a stop with no time.
      if (day === today && mins > (Number.isFinite(x.at) ? x.at + 60 : 21 * 60)) continue;
      const kept =
        id === `ticket-${x.of}` &&
        tkList().some((t) => t.place === x.of && (!t.day || t.day === day));
      if (!kept)
        out.push({
          day,
          id,
          t: tlStr(x.t, 60),
          ico: x.ico,
          for: tlStr(x.for, 120),
          of: x.of,
          own: Object.values(d.own || {})
            .flat()
            .includes(id),
        });
    }
  }
  return out;
}
// The same bar says when it is time to leave for something, away from Today, which says it itself.
function brFlag() {
  const list = brMissing(),
    go = location.hash.startsWith('#/trip') ? null : nuGoing(),
    lost = unsaved.size > 0, // something could not be saved: before anything else (src/keep.js)
    top = $('.topbar');
  let bar = $('#br-flag');
  document.documentElement.classList.toggle('br-on', Boolean(lost || list.length || go));
  if ((!lost && !list.length && !go) || !top) return bar?.remove();
  if (!bar) {
    bar = document.createElement('button');
    bar.type = 'button';
    bar.id = 'br-flag';
    bar.className = 'br-flag no-print';
    top.append(bar);
  }
  bar.dataset.action = lost ? 'kp-unsaved' : list.length ? 'br-sort' : 'br-go';
  if (lost) {
    bar.innerHTML = `${icon('info')}<span><b>Not saved</b><small>Your last changes are only on this screen</small></span><i>Fix it</i>`;
    return;
  }
  if (!list.length) {
    bar.innerHTML = `${icon(go.ico)}<span><b>${esc(go.words)}</b><small>${esc(go.title)}</small></span><i>Open</i>`;
    return;
  }
  const names = listNames(list.map((x) => x.t));
  bar.innerHTML = `${icon('info')}<span><b>Missing: ${esc(names)}</b><small>${esc(`${go ? `${go.words} · f` : 'F'}or ${list[0].for}`)}</small></span><i>Sort it</i>`;
}
// The words a shop near you is found by.
const BR_SHOP = {
  cover: 'clothing store',
  long: 'clothing store',
  scarf: 'clothing store',
  shoes: 'shoe store',
  socks: 'socks',
  towel: 'convenience store',
  coins: 'ATM',
  swim: 'swimwear store',
  trail: 'outdoor store',
  ride: 'pharmacy',
  fuel: 'gas station',
  snacks: 'grocery store',
  umbrella: 'convenience store',
  bottle: 'convenience store',
  sunhat: 'pharmacy',
  charger: 'electronics store',
};
const BR_NO_SHOP =
  /^(roomkey|staykey|battery|meds|bags|passport|offmap|rk-(passport|permit|card|stones\d+|meet)|ck-credencial)$/;
function brSortHtml() {
  const list = brMissing(),
    today = tlToday(),
    btn = (x, s, cls, words) =>
      `<button type="button" class="btn ${cls}small" data-action="br-fix" data-id="${esc(x.id)}" data-day="${esc(x.day)}" data-key="${s}">${words}</button>`;
  return `<div class="br-sheet"><h2 tabindex="-1">Still missing</h2><ul>${list
    .map((x) => {
      const find = x.id.startsWith('ticket-')
        ? `<button type="button" class="btn light small" data-action="br-ticket">${icon('ticket')} Add it</button>`
        : BR_NO_SHOP.test(x.id)
          ? ''
          : external(
              `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${BR_SHOP[x.id] || jnShop(x.id) || x.t} near me`)}`,
              `${icon('search')} Buy nearby`,
              'btn light small',
            );
      return `<li><b>${icon(x.ico)}${esc(x.t)}</b><small>For ${esc(x.for)}${x.day > today ? ', tomorrow' : ''}</small><div class="br-acts">${btn(x, BR_HAVE, '', `${icon('check')} Got it`)}${find}${btn(x, BR_WITHOUT, 'light ', 'Go without')}</div></li>`;
    })
    .join('')}</ul></div>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="br-"]');
  if (!b) return;
  const { action, id, day, key } = b.dataset;
  if (action === 'br-mark' && brNow) {
    const x = brList(brNow).find((i) => i.id === id);
    if (!x) return;
    brMark(brNow.day, id, Number(key), {
      t: x.t,
      ico: x.ico,
      of: x.of || brNow.of,
      for: x.for || brNow.name,
      at: x.of ? x.at : brNow.at,
    });
    $(`#nu [data-action="br-mark"][data-id="${CSS.escape(id)}"][data-key="${key}"]`)?.focus({
      preventScroll: true,
    });
  } else if (action === 'br-all' && brNow) {
    const d = brDay(brNow.day);
    for (const x of brList(brNow))
      if (x.s === undefined)
        d.items[x.id] = {
          ...d.items[x.id],
          t: x.t,
          ico: x.ico,
          of: x.of || brNow.of,
          for: x.for || brNow.name,
          at: x.of ? x.at : brNow.at,
          s: BR_HAVE,
        };
    brWrite(brNow.day, d);
    brDraw();
    $('#nu .br summary')?.focus({ preventScroll: true });
  } else if (action === 'br-add') {
    brAdding = true;
    nuRefresh();
    $('.br-form input')?.focus({ preventScroll: true });
  } else if (action === 'br-sort') showModal(brSortHtml(), 'Still missing');
  else if (action === 'br-go') {
    location.hash = '#/trip';
    scrollTo(0, 0);
  } else if (action === 'br-ticket') {
    closeModal();
    withTap(() => tkForm());
  } else if (action === 'br-fix') {
    brMark(day, id, Number(key));
    if (!brMissing().length) return closeModal('user');
    $('.br-sheet').outerHTML = brSortHtml();
    $('.br-sheet h2')?.focus({ preventScroll: true });
  }
});
document.addEventListener('submit', (e) => {
  if (!e.target.matches?.('.br-form')) return;
  e.preventDefault();
  const t = tlStr(new FormData(e.target).get('t'), 60);
  brAdding = false;
  e.target.reset();
  if (t && brNow) {
    const d = brDay(brNow.day),
      id = tkUid();
    d.items[id] = { t, ico: 'bag', of: brNow.of, for: brNow.name, at: brNow.at };
    d.own[brNow.of] = [...(d.own[brNow.of] || []), id].slice(-8);
    brWrite(brNow.day, d);
  }
  brDraw();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) brFlag();
});
// Another tab, or the day moving on while the app stays open.
window.addEventListener('storage', (e) => e.key === BR_KEY && brDraw());
window.addEventListener('hashchange', brFlag);
setInterval(() => document.hidden || brFlag(), 60e3);
setTimeout(brFlag, 0);
