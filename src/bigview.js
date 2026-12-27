// The big view (#/now): Next up on the whole screen, to read at arm's length while you are out, the
// way glasses would one day show it. One thing at a time: when to leave, what for, which way and how
// far, the ticket once you are at the door, and anything missing.
//
//   - It asks nuPick (src/nextup.js) and brMissing (src/bring.js) and adds nothing of its own to the
//     plan, so it can't disagree with Today. The one thing it knows better is where you stand: when the
//     way from here is longer than the way the plan counted, the leave-by moves earlier and says so.
//   - Location is off until "Show me which way" is tapped. It is read only while this screen is open
//     and lit, kept in memory, never stored and never sent; the Directions link holds only the place.
//   - The arrow is a straight line, and says so. It hides while you walk: a phone is for a glance when
//     you stand still, not for crossing a street.
//   - No location, no compass, no signal: each only takes away its own part.
//   - The screen is not kept awake, so a phone put away stops the location too.
//
// How it fits together: docs/big-view.md.

const HU_LOC = 'tr-bigview-loc'; // "1" once "Show me which way" was tapped; never a position
const HU_HERE = 60; // metres: you are there
const HU_ROUGH = 120; // metres of doubt past which there is no arrow
const HU_WALK = 2.5; // km past which the arrow would point through the whole town
const HU_STALE = 90e3; // a position older than this is no longer where you are
const HU_STEP = 5000; // still "walking" for this long after the last step
const HU_GATE = 20; // minutes before its time, the ticket itself comes up
const HU_WINDS = 'north,north-east,east,south-east,south,south-west,west,north-west'.split(',');
let huTick = null,
  huWatch = null,
  huPos = null, // { lat, lon, acc, t }
  huFrom = null, // where the last step was counted from
  huMoved = 0,
  huStill = null,
  huState = 'off', // off, wait, on, lost, denied
  huHead = null, // degrees from north that the top of the phone points to
  huTurned = 0, // the arrow as drawn, so it never spins the long way round
  huDrawn = 0,
  huCompassTap = false, // an iPhone wants a tap of its own before the compass
  huLight = '', // 'day' or 'night' when chosen, for this visit
  huE = null; // what is on the screen now, from nuPick

const huOn = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] === 'now';

// ---------------------------------------------------------------- what to say
function huSpan(m) {
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`;
}
const huDist = (km) =>
  km < 0.995
    ? `${Math.max(10, Math.round(km * 100) * 10)} m`
    : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
const huBearing = (a, b) => {
  const r = Math.PI / 180,
    dn = (b.lon - a.lon) * r,
    y = Math.sin(dn) * Math.cos(b.lat * r),
    x =
      Math.cos(a.lat * r) * Math.sin(b.lat * r) -
      Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos(dn);
  return (Math.atan2(y, x) / r + 360) % 360;
};
const huWind = (deg) => HU_WINDS[Math.round(deg / 45) % 8];
const huSide = (deg) => {
  const d = ((deg % 360) + 540) % 360; // 180 = straight ahead
  if (Math.abs(d - 180) <= 25) return 'Straight ahead';
  if (d < 25 || d > 335) return 'Behind you';
  return d > 180 ? 'To your right' : 'To your left';
};
// The leave-by from where you stand, when that is clearly earlier than the plan's; else null.
function huSooner(e, here) {
  if (!huPos || !e.go || e.by == null || e.at >= 1440 || hav(huPos, e.go) > 100) return null;
  const by = nuBy(e.at - (e.wed ? WG_EARLY : 0), huPos, e.go, here);
  return by != null && nuFive(by) < e.by - 5
    ? { by: nuFive(by), ride: e.at - by - NU_SPARE }
    : null;
}
function huNear(e) {
  return Boolean(
    huPos &&
      e?.go &&
      !e.far &&
      !(e.at >= 1440) &&
      huPos.acc <= 100 &&
      hav(huPos, e.go) * 1000 <= HU_HERE + Math.min(huPos.acc, 40),
  );
}
// { tag, big, sub: [], hot } for one Next up line: the few words above and under its name.
function huSay(e, mins, here) {
  const far = e.far || e.at >= 1440,
    starts =
      e.at == null ? '' : `${e.verb || (nuRide(e) ? 'Leaves' : 'Starts')} at ${lvClock(e.at)}`;
  if (far) {
    const by = e.by ?? (e.leave == null ? null : e.leave + 1440);
    if (e.early)
      return {
        tag: 'Tomorrow',
        big: lvClock(e.at),
        sub: ['Too early from here. Go tonight, or ask for a later slot'],
      };
    if (by == null)
      return { tag: 'Tomorrow', big: e.at == null ? '' : lvClock(e.at), sub: [e.way] };
    return {
      tag: `Tomorrow, leave by${e.by == null ? ' about' : ''}`,
      big: lvClock(by),
      sub: [(nuUp(by - 1440) || '').replace(/^./, (c) => c.toUpperCase()), starts],
    };
  }
  if (huNear(e))
    return {
      tag: 'You’re here',
      sub: [e.at == null ? '' : e.at > mins ? `${starts}, in ${huSpan(e.at - mins)}` : starts],
    };
  if (e.now && e.until)
    return { tag: 'Until', big: lvClock(e.until), sub: [e.after && `Then ${e.after}`] };
  if (e.now)
    return {
      tag: 'Now',
      sub: [`Since ${lvClock(e.at)}`, mins < e.at + 60 && e.ticket && 'Late? Ask at the door'],
      hot: true,
    };
  if (e.asks) return { tag: 'Been here yet?', sub: [e.way] };
  if (e.at == null) {
    if (e.leave == null) return { tag: e.quiet ? '' : 'Next up', sub: [e.way] };
    const go = e.leave - mins;
    return {
      tag: go <= 0 ? 'Time to go' : 'Leave by about',
      big: go <= 0 ? '' : lvClock(e.leave),
      sub: [e.trip ? 'A day trip' : `There about ${lvClock(e.about)}`, e.way],
      hot: go <= 0,
    };
  }
  if (e.at <= mins) return { tag: 'Now', sub: [starts], hot: true };
  const soon = huSooner(e, here),
    by = soon?.by ?? e.by,
    left = by == null ? null : by - mins,
    late = nuLate(soon ? { ...e, ride: soon.ride } : e, mins),
    why = soon && 'From where you are now, not from your last stop';
  if (left == null)
    return e.gate != null
      ? { tag: 'Be at the airport by', big: lvClock(e.gate), sub: [starts], hot: e.gate <= mins }
      : {
          tag: e.verb ? 'There in' : nuRide(e) ? 'Leaves in' : 'Starts in',
          big: huSpan(e.at - mins),
          sub: [starts],
        };
  if (left <= 0)
    return {
      tag: 'Time to go',
      big: 'Go now',
      sub: [starts, late && `You’d be there about ${lvClock(late)}`, why],
      hot: true,
    };
  // Hours ahead a clock time is easier to hold on to than a countdown.
  return left > 90
    ? { tag: 'Leave by', big: lvClock(by), sub: [starts, e.way, why] }
    : {
        tag: 'Leave in',
        big: huSpan(left),
        sub: [`By ${lvClock(by)} · ${starts.toLowerCase()}`, e.way, why],
        hot: left <= 15,
      };
}
// The ticket for this line: its own, or one kept for the place with no time on it.
function huTicket(e, today) {
  return (
    e.ticket ||
    tkList().find((t) => t.place && t.place === nuPlace(e) && (!t.day || t.day === today)) ||
    null
  );
}

// ---------------------------------------------------------------- the screen
function huDark(c, date, mins) {
  if (huLight) return huLight === 'night';
  const rise = slSun(date, c.lat, c.lon, 90.833, true),
    set = slSun(date, c.lat, c.lon, 90.833, false);
  if (rise === Infinity) return false; // no night here now
  if (rise === -Infinity) return true;
  return mins < slMins(c, rise) || mins >= slMins(c, set);
}
function huWayHtml(e) {
  if (!e.go || e.far || e.at >= 1440 || huNear(e)) return '';
  const ask = (words, small) =>
    `<button type="button" class="hu-ask" data-action="hu-way">${icon('locate')}<span><b>${words}</b><small>${small}</small></span></button>`;
  if (huState === 'off') return ask('Show me which way', 'Your location stays on this phone');
  if (huState === 'denied')
    return ask('Location is off', 'Allow it in your phone’s settings, then tap to try again');
  if (huState === 'lost')
    return ask('Can’t find you right now', 'Indoors or underground? Try again outside');
  if (!huPos) return `<p class="hu-find">${icon('locate')}Finding you…</p>`;
  const km = hav(huPos, e.go),
    deg = huBearing(huPos, e.go),
    rough = huPos.acc > HU_ROUGH,
    walking = !rough && km <= HU_WALK && Date.now() - huMoved < HU_STEP,
    arrow = !walking && !rough && km <= HU_WALK && huHead !== null,
    where = walking
      ? 'Eyes up while you walk'
      : arrow
        ? huSide(deg - huHead)
        : rough && km * 1000 < huPos.acc * 2
          ? 'Close by'
          : `${huWind(deg)} of you`.replace(/^./, (c) => c.toUpperCase()),
    note = walking
      ? 'Stand still to see the arrow'
      : rough
        ? 'Your phone only knows roughly where you are'
        : 'Straight line, not the route';
  if (arrow) {
    // The short way round from how it is drawn now.
    const to = deg - huHead;
    huTurned += ((((to - huTurned) % 360) + 540) % 360) - 180;
  }
  return `<div class="hu-dir"><span class="hu-arrow${arrow ? '' : ' idle'}" aria-hidden="true">${
    arrow
      ? `<svg class="hu-point" viewBox="0 0 48 48" style="transform:rotate(${Math.round(huTurned)}deg)"><path d="M24 4 42 42 24 33 6 42Z"/></svg>`
      : icon(walking ? 'eye' : 'compass')
  }</span><span><b>${rough ? 'About ' : ''}${huDist(km)}</b><strong>${esc(where)}</strong></span><small>${esc(note)}</small>${
    huCompassTap && !walking && !rough && km <= HU_WALK
      ? `<button type="button" class="hu-text" data-action="hu-way">Turn on the arrow</button>`
      : ''
  }<button type="button" class="hu-text" data-action="hu-off">Stop locating</button></div>`;
}
function huBringHtml(e, say, mins, today) {
  const lost = brMissing();
  if (lost.length)
    return `<button type="button" class="hu-miss" data-action="br-sort">${icon('info')}<span><b>Missing: ${esc(listNames(lost.map((x) => x.t)))}</b><small>For ${esc(lost[0].for)}</small></span><i>Sort it</i></button>`;
  const by = e.by ?? e.leave ?? null;
  // Only while something can still be done about it: the last hour before the door.
  if (e.quiet || e.now || e.asks || e.far || e.at >= 1440 || say.tag === 'You’re here') return '';
  if (by !== null && by - mins > 60) return '';
  const left = brList(brOuting(e, today)).filter((x) => x.s === undefined);
  return left.length
    ? `<div class="hu-bring"><b>${icon('bag')}${left.length > 1 ? 'Got these?' : 'Got this?'}</b><ul>${left.map((x) => `<li>${icon(x.ico)}${esc(x.t)}</li>`).join('')}</ul><div><button type="button" class="hu-btn" data-action="hu-have">${icon('check')}${left.length > 1 ? 'Got them' : 'Got it'}</button><a class="hu-btn" href="#/trip">${left.length > 1 ? 'Not all' : 'Not yet'}</a></div></div>`
    : '';
}
function huHtml() {
  const dates = rdDates(),
    e = nuPick(dates),
    mins = nuMins(tlNow()),
    d = rdDayList()[tpDays(dates.first, dates.today)],
    here = d.to || d.city,
    dark = huDark(here, dates.today, mins);
  huE = e;
  document.documentElement.classList.toggle('hu-dark', dark);
  $('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#ffffff');
  const top = `<header class="hu-top"><a class="hu-back" href="#/trip">${icon('left')}Today</a><time>${lvClock(mins)}</time><button type="button" class="hu-light" data-action="hu-light" data-key="${dark ? 'day' : 'night'}">${icon(dark ? 'sun' : 'moon')}${dark ? 'Day' : 'Night'}</button></header>`,
    off = navigator.onLine
      ? ''
      : `<p class="hu-off">${icon('kept')}No signal. This screen and your tickets still work</p>`;
  if (!e)
    return `<div class="hu" id="hu">${top}<div class="hu-main">${scene('rest')}<h1 class="hu-title">Nothing next</h1><p class="hu-sub">The rest of today is yours</p>${hrBtn('hu-hear')}</div>${off}</div>`;
  const say = huSay(e, mins, here),
    far = e.far || e.at >= 1440,
    t = huTicket(e, dates.today),
    door =
      t && !far && (say.tag === 'You’re here' || e.now || (e.at != null && mins >= e.at - HU_GATE)),
    missed = e.missed || (nuRide(e) && nuTight(e, mins) ? e : null),
    how = nuHow(e, here),
    act = (action, id, ico, words, more = '') =>
      `<button type="button" class="hu-btn" data-action="${action}" data-id="${esc(id)}"${more}>${icon(ico)}${words}</button>`;
  const ticket = door
    ? `<button type="button" class="hu-ticket" data-action="tk-show" data-id="${t.id}" aria-label="Open the ticket for ${esc(t.title)}">${t.imgs.length ? tkImg(t.imgs[0], '') : ''}${t.ref ? `<b>${esc(t.ref)}</b>` : ''}<span>${icon('ticket')}${t.imgs.length > 1 ? `Open all ${t.imgs.length}` : 'Open ticket'}</span></button>`
    : '';
  const acts = [
    e.go && !far && say.tag !== 'You’re here'
      ? external(mapsDirections([e.go], how), `${icon('route')}Directions`, 'hu-btn')
      : '',
    e.set ? `<a class="hu-btn" href="#/trip">${icon('clock')}Add the time</a>` : '',
    e.lost ? act('tk-edit', e.ticket.id, 'pin', 'Where is it?', ' data-key="where"') : '',
    t && !door ? act('tk-show', t.id, 'ticket', 'Ticket') : '',
    missed ? act('nu-missed', '', 'clock', 'Missed it?') : '',
    e.asks ? act('nu-done', nuId(e), 'close', 'Skip it', ' data-key="skip"') : '',
    far || e.end ? '' : act('nu-done', nuId(e), 'check', 'Done'),
  ].join('');
  const then = e.then || (e.later && `${lvClock(e.later.at)} ${e.later.title}`);
  return `<div class="hu${door ? ' hu-door' : ''}" id="hu">${top}<div class="hu-main">${say.tag ? `<p class="hu-tag${say.hot ? ' hot' : ''}">${icon(e.ico)}${esc(say.tag)}</p>` : ''}${say.big ? `<p class="hu-big">${esc(say.big).replace(/ /g, '\u00a0')}</p>` : ''}<h1 class="hu-title">${esc(e.title)}</h1>${say.sub
    .filter(Boolean)
    .map((s) => `<p class="hu-sub">${esc(s)}</p>`)
    .join(
      '',
    )}${hrBtn('hu-hear')}</div>${ticket}${huBringHtml(e, say, mins, dates.today)}<div id="hu-way">${huWayHtml(e)}</div>${then ? `<p class="hu-then">Then ${esc(then)}</p>` : ''}${off}${acts ? `<div class="hu-acts">${acts}</div>` : ''}</div>`;
}
function renderBigView() {
  headerActive('trip');
  const wait = () => huOn() && !$('#hu') && ($('#app').innerHTML = loadingPage());
  if (!withCities(tripCities(), renderBigView, wait)) return;
  const dates = rdDates();
  // Only during the trip; any other day this link is the trip page.
  if (!dates || dates.today < dates.first || dates.today > dates.last)
    return location.replace('#/trip');
  document.documentElement.classList.add('hu-on');
  $('#app').innerHTML = huHtml();
  document.title = 'Next up · Tandem Roads';
  tkFill($('#hu'));
  huWait();
  huAgain();
}
function huWait() {
  clearTimeout(huTick);
  huTick = setTimeout(huRefresh, 60e3 - (Date.now() % 60e3) + 50);
}
// Drawn again each minute, and whenever a tick, a ticket or a missing thing changes.
function huRefresh() {
  if (!huOn() || !$('#hu')) return;
  const dates = rdDates();
  if (!dates || dates.today > dates.last) return location.replace('#/trip');
  if (huPos && Date.now() - huPos.t > HU_STALE) {
    huPos = null;
    huState = 'lost';
  }
  const a = document.activeElement,
    held = $('#hu').contains(a) && (a.dataset.action || a.className),
    name = $('.hu-title').textContent;
  $('#hu').outerHTML = huHtml();
  tkFill($('#hu'));
  huWait();
  // A train next, or tomorrow: nothing to point at, so nothing looks for you until there is.
  if (!huE?.go || huE.far || huE.at >= 1440) {
    huStop();
    huState = 'off';
  } else huAgain();
  if (!held) return;
  // The same button, or the new thing's name once it has moved on.
  const back = [...$$('#hu a, #hu button')].find((x) => (x.dataset.action || x.className) === held),
    h = $('.hu-title');
  h.tabIndex = -1;
  (back && h.textContent === name ? back : h).focus({ preventScroll: true });
}

// ---------------------------------------------------------------- where you are, and which way
// Only the direction moves, a few times a second at most.
function huPoint(now = false) {
  if (!huE?.go || !$('#hu-way') || (!now && Date.now() - huDrawn < 250)) return;
  huDrawn = Date.now();
  const box = $('#hu-way');
  const a = box.contains(document.activeElement) && document.activeElement.dataset.action,
    svg = box.querySelector('.hu-point'),
    next = document.createElement('div');
  next.innerHTML = huWayHtml(huE);
  const turn = next.querySelector('.hu-point')?.style.transform;
  // Still the same words: only turn the arrow, so it glides and nothing under a finger is replaced.
  if (svg && turn && next.textContent === box.textContent) svg.style.transform = turn;
  else {
    box.replaceChildren(...next.childNodes);
    if (a) box.querySelector(`[data-action="${a}"]`)?.focus({ preventScroll: true });
  }
}
function huSeen(pos) {
  const c = pos.coords,
    was = huPos,
    wasNear = huNear(huE);
  huPos = { lat: c.latitude, lon: c.longitude, acc: c.accuracy || 0, t: Date.now() };
  huState = 'on';
  huFrom ||= huPos;
  const gone = hav(huFrom, huPos) * 1000;
  // Phones that give no speed: a step is only one that is larger than the doubt.
  if (c.speed == null ? gone > Math.max(12, huPos.acc) : c.speed > 0.6) {
    huMoved = Date.now();
    clearTimeout(huStill);
    huStill = setTimeout(() => huPoint(true), HU_STEP + 100);
  }
  if (gone > Math.max(12, huPos.acc) || huPos.t - huFrom.t > 30e3) huFrom = huPos;
  // The first fix, getting there and leaving again change more than the arrow.
  if (!was || wasNear !== huNear(huE)) huRefresh();
  else huPoint(true);
}
function huTurn(ev) {
  let h = null;
  const r = Math.PI / 180,
    side = screen.orientation?.angle ?? window.orientation ?? 0;
  if (typeof ev.webkitCompassHeading === 'number') {
    if (ev.webkitCompassAccuracy >= 0 && ev.webkitCompassAccuracy <= 45)
      h = ev.webkitCompassHeading + side;
  } else if (ev.absolute && ev.alpha != null) {
    // The top of the screen plus the way its back faces: right both flat in the hand and held up.
    const [a, b, g] = [ev.alpha * r, (ev.beta || 0) * r, (ev.gamma || 0) * r],
      [ca, sa, cb, sb, cg, sg] = [a, b, g].flatMap((x) => [Math.cos(x), Math.sin(x)]),
      [cs, ss] = [Math.cos(side * r), Math.sin(side * r)],
      east = cs * -cb * sa + ss * (ca * cg - sa * sb * sg) - (ca * sg + cg * sa * sb),
      north = cs * ca * cb + ss * (cg * sa + ca * sb * sg) - (sa * sg - ca * cg * sb);
    h = Math.atan2(east, north) / r;
  }
  if (h === null) {
    if (ev.webkitCompassHeading === undefined) return;
    huHead = null;
  } else {
    h = (h + 360) % 360;
    huHead =
      huHead === null
        ? h
        : (huHead + (((((h - huHead) % 360) + 540) % 360) - 180) * 0.4 + 360) % 360;
    huCompassTap = false;
  }
  huPoint();
}
function huListen() {
  addEventListener('deviceorientationabsolute', huTurn);
  if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission)
    addEventListener('deviceorientation', huTurn);
}
// An iPhone asks once for the compass, and only in answer to a tap.
async function huCompass() {
  const ask = window.DeviceOrientationEvent?.requestPermission;
  if (ask) {
    try {
      huCompassTap = false;
      await ask.call(DeviceOrientationEvent);
    } catch {
      huCompassTap = huHead === null; // asked without a tap: offer one
    }
  }
  // Refused, nothing is heard, and the words (north-east of you) stay.
  if (huOn() && huWatch !== null) huListen();
  huPoint(true);
}
function huStart() {
  if (huWatch !== null || document.hidden || !huOn()) return;
  if (!navigator.geolocation) return toast('This browser cannot share your location.');
  huState = huPos ? 'on' : 'wait';
  huWatch = navigator.geolocation.watchPosition(
    huSeen,
    (err) => {
      if (err.code === 1) {
        huStop();
        huState = 'denied';
        lvSet(HU_LOC, '');
      } else if (!huPos || Date.now() - huPos.t > HU_STALE) {
        // A tunnel or thick walls: it keeps looking, and comes back by itself.
        huPos = null;
        huState = 'lost';
      } else return;
      huRefresh();
    },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 },
  );
}
function huStop() {
  if (huWatch !== null) navigator.geolocation.clearWatch(huWatch);
  huWatch = null;
  removeEventListener('deviceorientationabsolute', huTurn);
  removeEventListener('deviceorientation', huTurn);
  clearTimeout(huStill);
  huPos = huFrom = huHead = null;
  huMoved = 0;
}
// Switched on another day and still allowed: carry on without asking. Never a surprise question.
async function huAgain() {
  if (!lvGet(HU_LOC) || huWatch !== null) return;
  try {
    const p = await navigator.permissions.query({ name: 'geolocation' });
    if (p.state !== 'granted' || !huOn() || huWatch !== null) return;
  } catch {
    return;
  }
  huStart();
  huCompass();
  huPoint(true);
}
function huLeave() {
  if (huWatch !== null) huStop();
  clearTimeout(huTick);
  huState = 'off';
  huLight = '';
  huE = null;
  if (!document.documentElement.classList.contains('hu-on')) return;
  document.documentElement.classList.remove('hu-on', 'hu-dark');
  applyTheme();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="hu-"]');
  if (!b) return;
  const { action, key } = b.dataset;
  if (action === 'hu-light') {
    huLight = key;
    huRefresh();
  } else if (action === 'hu-way') {
    lvSet(HU_LOC, '1');
    // A watch that lost you is started again, so the tap does something.
    if (huState === 'lost' || huState === 'denied') huStop();
    huStart();
    huCompass();
    huRefresh();
  } else if (action === 'hu-off') {
    lvSet(HU_LOC, '');
    huStop();
    huState = 'off';
    huRefresh();
  } else if (action === 'hu-have') {
    // What the screen asked about, though a minute later the next thing may be another one.
    const dates = rdDates();
    if (!huE || !dates) return huRefresh();
    const o = brOuting(huE, dates.today),
      was = brDay(o.day),
      now = structuredClone(was);
    for (const x of brList(o))
      if (x.s === undefined)
        now.items[x.id] = {
          ...now.items[x.id],
          t: x.t,
          ico: x.ico,
          of: x.of || o.of,
          for: x.for || o.name,
          at: x.of ? x.at : o.at,
          s: BR_HAVE,
        };
    brWrite(o.day, now);
    brDraw();
    toast('All set.', {
      label: 'Undo',
      run() {
        brWrite(o.day, was);
        brDraw();
      },
    });
  }
});
// Put away, or another app: the location stops with the screen. Back again: the minute may have moved.
document.addEventListener('visibilitychange', () => {
  if (!huOn()) return;
  if (document.hidden) {
    const on = huWatch !== null;
    huStop();
    if (on) huState = 'paused';
    return;
  }
  if (huState === 'paused') {
    huState = 'off';
    huStart();
    huListen();
  }
  huRefresh();
});
window.addEventListener('online', huRefresh);
window.addEventListener('offline', huRefresh);
