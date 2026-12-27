// Checking in: the stay itself holds small surprises that weigh on people before a trip. When can
// I get in? What if I land late and nobody is at the desk? What is this tax they want in cash?
// Why do they want my passport? Why is there no kettle, no washcloth, no air con? Most of it is
// normal for the country and known ahead, so it can be said once, calmly, before the trip.
//
// - Practical tab (Arriving, after Where to stay): the "Checking in" card (id qg-room). Usual
//   in and out hours, passport or ID at the desk, the city or tourist tax, what is normal in a
//   room there, finding the door (old towns, riads, steps), "Landing late?" and "Before you book".
// - Door notes: check-in time, door or key-box code, host's phone, a note. Kept on this phone
//   only (localStorage, not the plan, so a code never leaves the device or goes into a backup),
//   shown big in "My stay" and opened from the card, Ready to go and Today.
// - Ready to go: "Checking in" per trip city (hours, tax, door notes set or not).
// - Today, on the day you reach a city: when check-in opens and the code, one tap from the notes.
//
// Data: data/room.json, built in as const ROOM (small, so the trip's list works before city
// details load). countries{name:{in?, out? (hours, default 15 and 11), id? 'card', tax? 1 |
// {amt, per pp|room|pct|trip, how?, src, note?}, n?[keys of RM_NORM], stairs?, late?}},
// cities{id:{tax?, door?[[icon, title, sub]]}}.

const RM = typeof ROOM !== 'undefined' ? ROOM : { countries: {}, cities: {}, sources: [] };
const RM_CHECKED = 'Dec 2026';

// What is normal in a room there, each [icon, title, sub].
const RM_NORM = {
  plus: ['receipt', 'Prices with ++ add tax and service', 'About a fifth more on the bill'],
  hold: ['card', 'A hold on your card for extras', 'Use a credit card; it drops off after'],
  shoes: ['shoe', 'Shoes off at the room door', 'Slippers are left out for you'],
  kit: ['shirt', 'Pyjamas and slippers given', 'Toiletries too: pack light'],
  brush: ['drop', 'Bring a toothbrush', 'Free small toiletries are going away'],
  small: ['bag', 'Rooms are small', 'Room to open one case'],
  quiet: ['moon', 'Quiet after 10 pm', 'Sundays too, in flats'],
  beds: ['home', 'A double may be two beds side by side', 'Each with its own duvet'],
  kettle: ['cup', 'A kettle and tea in the room', ''],
  nokettle: ['cup', 'Often no kettle', 'Ask at the desk, or pack a small one'],
  air: ['sun', 'Air con is not a given', 'Check before you book a summer stay'],
  floor0: ['lift', 'The ground floor is 0', 'Floor 1 is one up'],
  cloth: ['drop', 'No washcloth', 'Pack one if you like one'],
};
// Before you book: the few things that save a bad surprise, each [icon, title].
const RM_BOOK = [
  ['receipt', 'The price with all taxes'],
  ['calendar', 'Free to cancel until when'],
  ['pin', 'The exact pin, not “near”'],
  ['clock', 'Desk hours, if you land late'],
];
// Landing late: four calm steps.
const RM_LATE = [
  ['chat', 'Message the stay your landing time', 'Rooms are held when they know'],
  ['key', 'Ask: a desk all night, or a code?', 'Flats often use a key box'],
  ['camera', 'Ask for a photo of the door', 'Old streets hide entrances'],
  ['phone', 'Keep the code and host’s number here', 'Kept on this phone, works offline'],
];
// "3 pm", "10 am", "noon".
const rmHour = (h) => (h === 12 ? 'noon' : jlHour(h));

// Everything for one city: the country's lines with the city's own over them. null without data.
function rmInfo(c) {
  const k = c && RM.countries[c.country];
  if (!k) return null;
  const own = RM.cities[c.id] || {},
    tax = own.tax || k.tax || null,
    norms = [...(k.n || [])];
  // Air con: the countries Sleep well knows have few (src/sleep.js), before the floor numbers.
  if (typeof SL !== 'undefined' && SL.noAir?.includes(c.country)) {
    const at = norms.findIndex((x) => ['floor0', 'cloth'].includes(x));
    norms.splice(at < 0 ? norms.length : at, 0, 'air');
  }
  return {
    c,
    in: k.in ?? 15,
    out: k.out ?? 11,
    card: k.id === 'card',
    tax,
    norms,
    stairs: Boolean(k.stairs),
    late: k.late || '',
    door: own.door || [],
    hold: norms.includes('hold'),
  };
}

// The tax, as [title, sub]; null when none is usual.
function rmTax(x) {
  const t = x.tax;
  if (!t) return null;
  if (t === 1) return ['A small city tax is usual', 'Often paid at the desk, not in the price'];
  const per = {
    pp: 'Each person, each night',
    room: 'Each room, each night',
    pct: 'Of the room price',
    trip: 'Once a trip',
  }[t.per];
  return [
    t.per === 'pct'
      ? `City tax ${t.amt}`
      : `${t.per === 'trip' ? 'Visitor levy' : 'City tax'} ${t.amt}`,
    [per, t.how === 'online' ? '' : 'often paid there'].filter(Boolean).join(' · '),
  ];
}

// --------------------------------------------------------------------------- door notes
const rmDoorKey = (cid) => `rm-door:${cid}`;
function rmDoor(cid) {
  try {
    const v = JSON.parse(localStorage.getItem(rmDoorKey(cid)) || 'null');
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}
function rmDoorSave(cid, v) {
  const keep = Object.fromEntries(
    Object.entries(v)
      .map(([k, s]) => [
        k,
        String(s || '')
          .trim()
          .slice(0, 200),
      ])
      .filter(([, s]) => s),
  );
  lvSet(rmDoorKey(cid), Object.keys(keep).length ? JSON.stringify(keep) : '');
  return Object.keys(keep).length ? keep : null;
}
// A phone number made callable: digits and a leading +.
const rmTel = (p) => String(p).replace(/[^\d+]/g, '');

// The notes, big: shown in My stay and at the top of the door sheet.
function rmDoorBig(cid) {
  const d = rmDoor(cid);
  if (!d) return '';
  return `<dl class="rm-big">${d.at ? `<div><dt>${icon('clock')}In from</dt><dd>${esc(d.at)}</dd></div>` : ''}${d.code ? `<div class="rm-code"><dt>${icon('key')}Door code</dt><dd>${esc(d.code)}</dd></div>` : ''}${d.phone ? `<div><dt>${icon('phone')}Host</dt><dd><a href="tel:${esc(rmTel(d.phone))}">${esc(d.phone)}</a></dd></div>` : ''}${d.note ? `<div><dt>${icon('info')}Note</dt><dd>${esc(d.note)}</dd></div>` : ''}</dl>`;
}

function rmDoorSheet(cid) {
  const c = C[cid],
    d = rmDoor(cid) || {},
    s = S.stays?.[cid],
    x = rmInfo(c);
  const f = (k, label, ico, attrs, ph) =>
    `<label class="rm-field">${icon(ico)}<span>${label}</span><input id="rm-${k}" ${attrs} value="${esc(d[k] || '')}" placeholder="${esc(ph)}"></label>`;
  return `<div class="fl-sheet rm-sheet"><span class="eyebrow">${esc(c.name)}${s ? ` · ${esc(s.label)}` : ''}</span><h2>Door notes</h2><p class="fl-calm">${icon('key')}Everything to get in, in one place. Kept on this phone only.</p><form class="rm-form" data-id="${cid}">${f('at', 'Check-in time', 'clock', 'maxlength="40" autocomplete="off"', x ? `From ${rmHour(x.in)}` : 'From 3 pm')}${f('code', 'Door or key box code', 'key', 'maxlength="60" autocomplete="off" inputmode="text"', '1234 · box by the gate')}${f('phone', 'Host or desk phone', 'phone', 'type="tel" maxlength="40" autocomplete="off"', '+81 …')}${f('note', 'Note', 'info', 'maxlength="200" autocomplete="off"', 'Blue door, 3rd floor')}<div class="actions"><button class="btn" type="submit">${icon('check')} Save</button>${s ? `<button class="btn light" type="button" data-action="rd-stay" data-id="${cid}">${icon('pin')} My stay</button>` : ''}</div></form></div>`;
}
function rmDoorOpen(cid) {
  if (!C[cid]) return;
  showModal(rmDoorSheet(cid), 'Door notes');
}

// ------------------------------------------------------------------------------- the card
const rmTile = (ico, b, s) =>
  `<li class="rm-tile">${icon(ico)}<b>${esc(b)}</b>${s ? `<small>${esc(s)}</small>` : ''}</li>`;
const rmRows = (rows) =>
  `<ul class="rm-rows">${rows.map(([i, b, s]) => `<li>${icon(i)}<span><b>${esc(b)}</b>${s ? `<small>${esc(s)}</small>` : ''}</span></li>`).join('')}</ul>`;

function roomHtml(c) {
  const x = rmInfo(c);
  if (!x) return '';
  const tax = rmTax(x),
    saved = rmDoor(c.id);
  const tiles = [
    rmTile('clock', `In ${rmHour(x.in)}`, 'Bags kept before'),
    rmTile('clock', `Out ${rmHour(x.out)}`, 'Bags kept after'),
    x.card
      ? rmTile('card', 'Photo ID and a card', 'At the desk')
      : rmTile('passport', 'Passport at the desk', 'Most copy it: that’s the law'),
    tax ? rmTile('receipt', ...tax) : '',
  ].join('');
  const norms = x.norms.slice(0, 5).map((k) => RM_NORM[k]);
  const book = [
    ...RM_BOOK,
    ...(S.chair
      ? whRoomRows()
      : S.gentle
        ? gnRoomRows()
        : [x.stairs && ['stairs', 'A lift, if bags are heavy']]),
    x.norms.includes('air') && ['sun', 'Air con, for summer'],
    x.hold && ['card', 'How big the card hold is'],
  ].filter(Boolean);
  const late = x.late ? [['moon', x.late, ''], ...RM_LATE] : RM_LATE;
  const t = x.tax && x.tax !== 1 ? x.tax : null;
  return `<section class="roomcard" id="qg-room" aria-labelledby="rm-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('key')}</span><div><h3 id="rm-h-${c.id}">Checking in</h3><p>Usual here, to check on your booking</p></div></header><ul class="rm-tiles">${tiles}</ul>${t?.note ? `<p class="rm-tnote">${icon('info')}<span>${esc(t.note)}</span></p>` : ''}${x.door.length ? `<h4 class="mv-sub">Finding the door</h4>${rmRows(x.door)}` : ''}${norms.length ? `<h4 class="mv-sub">Normal in rooms here</h4>${rmRows(norms)}` : ''}<details class="lv-fold rm-late" data-keep="rm-late"><summary>${icon('moon')}Landing late?${icon('down')}</summary>${rmRows(late)}</details><details class="lv-fold rm-book" data-keep="rm-book"><summary>${icon('search')}Before you book${icon('down')}</summary><ul class="dl-chips rm-chips">${book.map(([i, b]) => `<li>${icon(i)}<span><b>${esc(b)}</b></span></li>`).join('')}</ul></details><div class="fd-actions"><button type="button" class="btn small light" data-action="rm-door" data-id="${c.id}">${icon(saved ? 'check' : 'key')} Door notes</button></div><p class="mv-fine">${[`Checked ${esc(RM_CHECKED)}`, 'Your booking has the exact times', t?.src ? external(t.src, 'Tax ↗') : '', c.country === 'Japan' ? external(RM.sources?.[0]?.url || '', 'Passport rule ↗') : ''].filter(Boolean).join(' · ')}</p></section>`;
}

// The tile's fact on the Practical board.
function rmFact(c) {
  const x = rmInfo(c);
  if (!x) return '';
  const tax = rmTax(x),
    n = x.norms[0] && RM_NORM[x.norms[0]];
  return prLines(
    `In ${rmHour(x.in)} · out ${rmHour(x.out)}`,
    tax && x.tax !== 1 ? tax[0] : n ? n[0] : tax ? tax[0] : '',
  );
}

// --------------------------------------------------------------------------- Ready to go
const rmTripCities = () => [...new Set(S.trip)].map((id) => C[id]).filter((c) => c && rmInfo(c));

function rmReadyRow() {
  // A campsite has no front desk hours to know (src/van.js).
  const all = rmTripCities().filter((c) => !ltOpenStop(c.id) && !vnIn(c.id));
  if (!all.length) return null;
  const set = all.filter((c) => rmDoor(c.id)),
    taxed = all.filter((c) => rmInfo(c).tax),
    ask = 'Message each stay your arrival time';
  const short =
    set.length === all.length
      ? 'Door notes for every stay'
      : taxed.length
        ? `City tax in ${listNames(taxed.slice(0, 2).map((c) => c.name))}${taxed.length > 2 ? ` +${taxed.length - 2}` : ''}`
        : ask;
  // The same hours everywhere are said once, above the cities.
  const hours = (c) => `In ${rmHour(rmInfo(c).in)} · out ${rmHour(rmInfo(c).out)}`,
    same = all.length > 1 && new Set(all.map(hours)).size === 1;
  // The key is the city's door notes; the row's own line may be the arrival time already.
  const more = `${same ? `<p class="rm-tip">${icon('clock')}<span>${esc(hours(all[0]))}, in every city</span></p>` : ''}<h5 class="rd-lab">Door codes and notes</h5><ul class="ez-rows rm-ready">${all
    .map((c) => {
      const x = rmInfo(c),
        tax = rmTax(x),
        has = rmDoor(c.id);
      const say = [!same && hours(c), tax && x.tax !== 1 ? tax[0] : ''].filter(Boolean).join(' · ');
      return `<li><button type="button" class="rd-go" data-action="rm-door" data-id="${c.id}"><span class="sl-rc"><b>${esc(c.name)}</b>${say ? `<small>${esc(say)}</small>` : ''}</span>${icon(has ? 'check' : 'key')}</button></li>`;
    })
    .join(
      '',
    )}</ul>${short === ask ? '' : `<p class="rm-tip">${icon('chat')}<span>Landing late? Message the stay your time</span></p>`}`;
  return { id: 'room', ico: 'key', title: 'Checking in', short, more };
}

// ----------------------------------------------------------------------------------- Today
// The day you reach a city: when check-in opens, and the door code one tap away.
function rmTodayHtml(here) {
  const x = rmInfo(here);
  if (!x || vnTonight(tlToday()) || (vnIn(here.id) && !rmDoor(here.id))) return '';
  const d = rmDoor(here.id),
    tax = rmTax(x);
  const b = d?.at ? `Check in: ${d.at}` : `Check in from ${rmHour(x.in)}`;
  const s = d?.code
    ? `Code ${d.code}`
    : tax && x.tax !== 1
      ? tax[0]
      : d
        ? 'Door notes'
        : 'Add the door code and host’s number';
  return `<button type="button" class="rd-line rm-today" data-action="rm-door" data-id="${here.id}">${icon('key')}<span><b>${esc(b)}</b><small>${esc(s)}</small></span>${icon('arrow')}</button>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="rm-door"]');
  if (b) rmDoorOpen(b.dataset.id || '');
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest?.('.rm-form');
  if (!f) return;
  e.preventDefault();
  const cid = f.dataset.id,
    v = Object.fromEntries(['at', 'code', 'phone', 'note'].map((k) => [k, $(`#rm-${k}`)?.value]));
  const kept = rmDoorSave(cid, v);
  closeModal();
  toast(kept ? 'Door notes kept on this phone' : 'Door notes cleared');
  // Redraw what shows the notes: the trip's Today and Ready to go, or the city's card.
  if (location.hash.startsWith('#/trip')) renderTrip();
  else if (location.hash.startsWith('#/city/')) {
    const btn = $(`#qg-room [data-action="rm-door"]`);
    if (btn) btn.innerHTML = `${icon(kept ? 'check' : 'key')} Door notes`;
  }
});
