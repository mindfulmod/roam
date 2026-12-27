'use strict';
// Share a trip as a link. The whole plan (cities, days, dates, pace, travellers and the saved
// places in those cities) is packed into the URL after #/t/, so there is no server and nothing
// to sign up for. Notes, hotel addresses and budgets stay on the device.
// Loaded before the files in src/app/: top-level code only defines functions.
const SHARE_HOME = 'https://tandemroads.com/';

function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
function unb64url(str) {
  const s = atob(str.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
async function streamBytes(bytes, stream) {
  return new Uint8Array(
    await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer(),
  );
}
// "z" + deflated JSON where the browser can compress, "j" + plain JSON otherwise.
async function packShare(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream === 'function') {
    try {
      return 'z' + b64url(await streamBytes(raw, new CompressionStream('deflate-raw')));
    } catch (e) {}
  }
  return 'j' + b64url(raw);
}
async function unpackShare(code) {
  const kind = code[0],
    bytes = unb64url(code.slice(1));
  const raw =
    kind === 'z'
      ? await streamBytes(bytes, new DecompressionStream('deflate-raw'))
      : kind === 'j'
        ? bytes
        : null;
  if (!raw) throw Error('Unknown link format');
  return JSON.parse(new TextDecoder().decode(raw));
}
// How it is travelled: the ship and its ports (not what it cost), the camper van, night trains, ski days.
// Without them a week at sea would open as eight days in Barcelona. The wedding stays private.
function shareWays() {
  const { nights, wheels, ski, cruise, van } = plWaysOfPhone() || {},
    w = { nights, wheels, ski, cruise, van };
  return Object.values(w).some(Boolean) ? w : undefined;
}
const SHARE_WAYS = ['nights', 'wheels', 'ski', 'cruise', 'van'];
function tripPayload() {
  const days = {};
  for (const id of S.trip) days[id] = S.days[id] || C[id].days;
  return {
    v: 1,
    t: S.trip,
    d: days,
    s: S.saved.filter((id) => S.trip.includes(P[id]?.cityId)),
    sd: S.startDate || undefined,
    p: S.people > 1 ? S.people : undefined,
    b: backOf(S) || undefined,
    w: shareWays(),
    pc: S.pace !== 'balanced' ? S.pace : undefined,
  };
}
function sharedWays(w) {
  if (!w || typeof w !== 'object') return {};
  const on = (v) => (v && typeof v === 'object' ? { ...v, on: true } : undefined);
  return {
    nights: w.nights,
    wheels: w.wheels,
    ski: on(w.ski),
    cruise: on(w.cruise),
    van: on(w.van),
  };
}
// Back to a clean, validated plan; anything unknown is dropped.
function cleanShared(x) {
  if (!x || x.v !== 1 || !Array.isArray(x.t)) throw Error('Not a Tandem Roads trip link');
  const st = cleanState({
    trip: x.t,
    days: x.d,
    saved: x.s,
    startDate: x.sd,
    people: x.p,
    pace: x.pc,
    back: x.b,
    walks: [],
    ...sharedWays(x.w),
  });
  if (!st.trip.length) throw Error('This trip link has no destinations');
  return st;
}
// A link made to be sent goes by a page of its own (scripts/pictures/links.mjs), so the chat it lands in
// shows a picture drawn for it: `at` is join, choose, trip or trip/<country>.
function linkTo(at, hash) {
  const home = /^https?:$/.test(location.protocol)
    ? location.origin + location.pathname.replace(/[^/]*$/, '')
    : SHARE_HOME;
  return `${home}${at}/${hash}`;
}
// A trip in one country shows that country; one across borders, a road past several.
function tripLinkAt(ids) {
  const lands = [...new Set(ids.map((id) => C[id].country))];
  return lands.length === 1 ? 'trip/' + countrySlug(lands[0]) : 'trip';
}
function tripTitle(ids) {
  const names = ids.map((id) => C[id].name);
  if (names.length <= 3)
    return names.length > 1 ? `${names.slice(0, -1).join(', ')} & ${names.at(-1)}` : names[0];
  return `${names.slice(0, 2).join(', ')} & ${names.length - 2} more`;
}
function tripLength(st) {
  return (
    st.trip.reduce((t, id) => t + (st.days[id] || C[id].days), 0) +
    Math.max(0, st.trip.length - 1) +
    (backOf(st) ? 2 : 0)
  );
}
function shortDate(d) {
  return dateGB(d, { day: 'numeric', month: 'short', year: 'numeric' });
}
async function shareTrip() {
  if (!S.trip.length) {
    toast('Add a destination first, then share the trip.');
    return;
  }
  const url = linkTo(tripLinkAt(S.trip), '#/t/' + (await packShare(tripPayload()))),
    title = `${tripTitle(S.trip)} · ${tripLength(S)} days`,
    text = `Here’s my trip plan: ${title}`;
  // Phones get the system share sheet (Messages, WhatsApp, email…); everyone else a copy box.
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  showModal(
    `<div class="modalcontent share-modal"><span class="eyebrow">Share your trip</span><h2>${esc(title)}</h2><p class="muted">Anyone with the link sees your route, dates and places.</p><div class="share-line"><input id="share-url" readonly value="${esc(url)}" aria-label="Trip link"><button class="btn" data-action="share-copy">${icon('link')} Copy link</button></div><p class="filter-note">Notes, hotels and budget stay private.</p></div>`,
    'Share trip',
  );
  $('#share-url')?.select();
}
document.addEventListener('focusin', (e) => {
  if (e.target.id === 'share-url') e.target.select();
});
async function copyShareUrl() {
  const input = $('#share-url');
  if (!input) return;
  try {
    await navigator.clipboard.writeText(input.value);
  } catch (e) {
    input.select();
    document.execCommand?.('copy');
  }
  toast('Link copied. Paste it into a message.');
}

// ---------- The page a shared link opens ----------
let sharedTrip = null;
async function renderShared(code) {
  headerActive('trip');
  $('#app').innerHTML =
    '<div class="wrap"><p class="muted" style="padding:40px 0">Opening the trip…</p></div>';
  try {
    sharedTrip = cleanShared(await unpackShare(code));
  } catch (e) {
    sharedTrip = null;
    $('#app').innerHTML =
      `<div class="wrap">${stillBox('lost', 'This trip link doesn’t open.', 'Part of it was cut off. Ask for it again.', `<a href="#/" class="btn">Start exploring ${icon('arrow')}</a>`)}${footer()}</div>`;
    return;
  }
  // The places in the link are named by its own cities.
  const at = location.hash;
  if (!placesDone) {
    try {
      await loadCities(sharedTrip.trip);
    } catch {
      if (location.hash === at) $('#app').innerHTML = loadFailed();
      return;
    }
    if (location.hash !== at) return;
    sharedTrip.saved = sharedTrip.saved.filter(validPlace);
  }
  await loadCore().catch(() => {});
  if (location.hash !== at) return;
  // Checked in full only now that the code for it is here (cleanState).
  sharedTrip.cruise = cleanCruise(sharedTrip.cruise) || { on: false };
  const st = sharedTrip,
    start = st.startDate ? new Date(st.startDate + 'T12:00:00') : null,
    total = tripLength(st);
  let offset = 0;
  const stops = st.trip
    .map((id, i) => {
      const c = C[id],
        days = st.days[id] || c.days,
        arrive = start && new Date(start.getTime() + offset * 864e5),
        picks = st.saved.filter((p) => P[p].cityId === id);
      offset += days + 1;
      return `<article class="shared-stop"><button class="shared-photo" data-action="city" data-id="${id}" aria-label="Explore ${esc(c.name)}">${photoTag(id)}<span class="route-number">${i + 1}</span></button><div class="shared-body"><h3><a href="#/city/${id}">${esc(c.name)}</a></h3><p>${esc(c.country)} · ${days} day${days > 1 ? 's' : ''}${arrive ? ` · from ${dateGB(arrive, { day: 'numeric', month: 'short' })}` : ''}</p>${picks.length ? `<div class="shared-picks">${picks.map((p) => `<button class="chip" data-action="place" data-id="${p}">${icon('heart')} ${esc(P[p].name)}</button>`).join('')}</div>` : `<p class="muted shared-tag">${esc(c.tagline)}</p>`}</div></article>`;
    })
    .join('');
  const meta = [
    `${total} days`,
    `${st.trip.length} stop${st.trip.length > 1 ? 's' : ''}`,
    start ? `from ${shortDate(start)}` : '',
    st.people > 1 ? `${st.people} travellers` : '',
    st.cruise.on ? 'a cruise' : '',
    st.van.on ? 'by camper van' : '',
  ].filter(Boolean);
  $('#app').innerHTML =
    `<div class="wrap shared-page"><section class="shared-hero">${coreDone ? poTag(poSpec({ key: 'shared', cities: poPlanCities(st.trip, st.days), from: st.startDate, more: st.people }), 'land', photoTag(st.trip[0], '', false)) : photoTag(st.trip[0], '', false)}<div class="shared-hero-copy">${landHtml(st.trip.map((id) => C[id].country))}<span class="eyebrow">A trip shared with you</span><h1>${esc(tripTitle(st.trip))}</h1><p>${meta.join(' · ')}</p><div class="actions"><button class="btn" data-action="shared-take">${icon('plus')} Make this my trip</button><a class="btn light" href="#/map">${icon('map')} Browse the map</a></div></div></section><div class="trip-layout"><section class="shared-stops">${stops}</section><aside>${sharedCost(st)}</aside></div>${footer()}</div>`;
}
// What the shared trip would cost the person viewing it, from their own home city.
function sharedCost(st) {
  const keep = {
    trip: S.trip,
    days: S.days,
    startDate: S.startDate,
    back: S.back,
    people: S.people,
    lodging: S.lodging,
    extra: S.extra,
    walks: S.walks,
    wed: S.wed,
    work: S.work,
    ...Object.fromEntries(SHARE_WAYS.map((k) => [k, S[k]])),
  };
  try {
    Object.assign(S, {
      trip: st.trip,
      days: { ...S.days, ...st.days },
      startDate: st.startDate,
      back: st.back,
      people: st.people,
      lodging: {},
      extra: {},
      walks: [],
      wed: { on: false },
      work: { on: false, days: {}, pays: [] },
      ...Object.fromEntries(SHARE_WAYS.map((k) => [k, st[k]])),
    });
    return tripReceipt();
  } finally {
    Object.assign(S, keep);
  }
}
function takeSharedTrip(mode) {
  const st = sharedTrip;
  if (!st) return;
  if (!mode && S.trip.length) {
    showModal(
      `<div class="modalcontent"><h2>You already have a trip planned.</h2><p class="muted">Your trip has ${S.trip.length} destination${S.trip.length > 1 ? 's' : ''}. Keep both, or add these cities to the end of yours?</p><div class="actions"><button class="btn" data-action="shared-take" data-mode="replace">Keep both</button><button class="btn light" data-action="shared-take" data-mode="add">Add to my trip</button></div><p class="filter-note">Either way, your saved places and notes stay.</p></div>`,
      'Use this trip',
    );
    return;
  }
  const add = mode === 'add',
    was = JSON.stringify(S),
    waits = asWaits(),
    kept = !add && asPut();
  S.trip = add ? [...new Set([...S.trip, ...st.trip])] : [...st.trip];
  Object.assign(S.days, st.days);
  S.saved = [...new Set([...S.saved, ...st.saved])];
  S.nights = [...new Set([...S.nights, ...st.nights])];
  S.wheels = [...new Set([...S.wheels, ...st.wheels])];
  for (const k of ['ski', 'cruise', 'van']) if (st[k].on && (!add || !S[k].on)) S[k] = st[k];
  if (!add) {
    S.startDate = st.startDate;
    S.back = st.back;
    S.pace = st.pace;
    S.people = st.people;
    // Someone else's plan is a different trip from the one with friends yours was for.
    S.with = '';
    S.agreed = {};
  }
  persist();
  closeModal();
  location.hash = '#/trip';
  toast(
    add ? 'Added to your trip.' : `This is now your trip. ${kept ? waits : 'Make it your own.'}`,
    {
      label: 'Undo',
      run() {
        Object.assign(S, cleanState(JSON.parse(was)));
        persist();
        route();
      },
    },
  );
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action]');
  if (!t) return;
  const a = t.dataset.action;
  if (a === 'share') shareTrip();
  else if (a === 'share-copy') copyShareUrl();
  else if (a === 'shared-take') takeSharedTrip(t.dataset.mode || '');
  else if (a === 'theme') cycleTheme();
});
