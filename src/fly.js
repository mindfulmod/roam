// Airport, step by step. For a first trip abroad the airport is the scary part: in a survey of
// 1,720 UK flyers (Priority Pass, via ITIJ) the bag belt (49%), security (47%), changing planes
// (47%) and check-in (44%) were the most stressful steps of the whole holiday. Not knowing what
// comes next is most of it. So one sheet walks the day in order, two ways:
//   - Leaving: check in, bag drop, security, passport check, gate, boarding. With the flight time
//     (kept on this phone) each step gets its clock time.
//   - Landing: the plane, the signs, passport control with the trip's own answers to the usual
//     questions, the bag belt, customs, and the ride to town (Getting in, src/arrive.js).
// Opened from a Ready to go row (src/ready.js), and from Today on the first day and on a flying
// travel day. Words are few; each step is an icon on the road.
//
// Times follow CATSA (liquids 100 ml in one 1 L clear bag; laptops out unless the lane says not)
// and the usual airline cut-offs (bag drop about an hour before abroad, gates shut about 15 min
// before). They are rounded and marked "about".

const FL_SRC = 'https://www.catsa-acsta.gc.ca/en/liquids-non-solid-food-personal-items';
// No passport check on the way out: leaving these countries, the airline checks the passport.
const FL_NO_EXIT = new Set(['Canada', 'United States', 'United Kingdom', 'Ireland']);
// What the desk scans from visitors: normal there, not a sign of trouble. Japan, South Korea and
// China take fingers and a photo; the US photographs every non-citizen since 26 Dec 2025 (DHS
// final rule, Canadians included); Singapore uses face and eyes (ICA); Schengen countries take
// fingers and a photo on a first visit under the EES (fully running since 10 Apr 2026).
const FL_BIO = {
  Japan: 'Fingers and a photo',
  'South Korea': 'Fingers and a photo',
  China: 'Fingers and a photo',
  'United States': 'A photo, sometimes fingers',
  Singapore: 'A face and eye scan',
};
const flBio = (c) =>
  FL_BIO[c.country] || (c.entry?.zone === 'Schengen' ? 'Fingers and a photo (first visit)' : '');

let flSide = 'out',
  flCid = '',
  flFrom = '',
  flDate = '';

// Today's date on this phone, as Ready to go / Today count it.
const flToday = () => (typeof rdDates === 'function' ? rdDates()?.today : '') || '';
const flKey = () => `tr-flyout:${flDate || 'any'}:${flCid}`;
function flGet() {
  try {
    const v = localStorage.getItem(flKey()) || '';
    // Not typed: the ticket kept for that day, or for the evening before the trip.
    return /^\d{1,2}:\d{2}$/.test(v) ? v : flKept();
  } catch {
    return '';
  }
}
const flKept = () => (flDate && tkAt('flight', flDate)) || (flFrom ? '' : lmOut()[0]?.at || '');
function flSet(v) {
  lvSet(flKey(), v);
}
// "1:45 pm" from minutes after midnight (src/jetlag.js), with "about" kept short.
const flClock = (m) => jlHour((((m % 1440) + 1440) % 1440) / 60).replace(' ', ' ');

// Where the flight leaves from: the traveller's home for the first flight, else a trip city.
function flFromCountry() {
  return flFrom ? C[flFrom]?.country : enHome();
}
const flAbroad = () => {
  const c = C[flCid];
  return Boolean(c) && c.country !== flFromCountry();
};

// The steps out, each [icon, title, line, minutes before take-off or null].
function flOutSteps() {
  const abroad = flAbroad(),
    from = flFromCountry(),
    be = abroad ? 180 : 120;
  return [
    ['phone', 'Check in online', 'From 24 h before. Boarding pass on your phone', null],
    ['clock', 'At the airport', `${be / 60} h before take-off`, be, 'by'],
    ['bag', 'Bag drop', 'Desk with your airline’s name', abroad ? 60 : 45, 'shuts'],
    ['shield', 'Security', 'Liquids 100 ml in one clear bag. Laptop out', null],
    abroad && !FL_NO_EXIT.has(from)
      ? ['passport', 'Passport check', 'Show it, walk on', null]
      : null,
    ['sign', 'Find your gate', 'On the screens, by flight number. It can move', null],
    ['plane', 'Boarding', 'By the group on your pass', 15, 'gate shuts'],
  ].filter(Boolean);
}

// The steps in, for the city the flight lands in.
function flInSteps(c) {
  const abroad = flAbroad(),
    forms = abroad ? enForms(c.entry).filter((f) => !f.optional) : [],
    ride = typeof lvRide === 'function' ? lvRide(c) : null;
  return [
    [
      'plane',
      'On the plane',
      forms.length
        ? `Fill in ${listNames(forms.map((f) => f.name))} first`
        : abroad
          ? 'Water, a walk now and then. Fill any card they hand out'
          : 'Water, a walk now and then',
    ],
    [
      'sign',
      'Follow the signs',
      abroad ? 'Arrivals, then Passport control' : 'Baggage claim, then Exit',
    ],
    abroad && [
      'passport',
      'Passport control',
      flBio(c) ? `Visitors’ line. ${flBio(c)}: normal here` : 'Visitors’ line. A few questions',
    ],
    ['bag', 'Your bag', 'Screen shows your flight’s belt. 20–40 min'],
    abroad && ['check', 'Customs', 'Nothing to declare: green. Food or lots of cash: red'],
    [
      ride ? AR_ICON[ride.way.by] || 'route' : 'home',
      ride ? `Into ${c.name}` : `On to ${c.name}`,
      ride
        ? `${lvRides(c).length > 1 ? `${ride.hub.code || ride.hub.name}: ` : ''}${lvWay(ride)} · ${arTime(ride.min)}`
        : 'No airport here. Train or bus from the nearest one',
    ],
  ].filter(Boolean);
}

// The usual questions at the desk, answered from the trip.
function flAsk(c) {
  const x = (typeof enTripCountries === 'function' ? enTripCountries() : []).find(
      (t) => t.name === c.country,
    ),
    stay = S.stays[c.id];
  // A later country on the trip means the ticket out goes on, not home.
  const all = typeof enTripCountries === 'function' ? enTripCountries() : [],
    on = x && all.some((t) => t.first >= x.last && t.name !== x.name);
  // "Tourism": the word every desk knows, in any language's English.
  const qa = [
    ['Why are you here?', 'Tourism'],
    x?.days && ['How long?', `${x.days} day${x.days > 1 ? 's' : ''}`],
    ['Where are you staying?', stay ? stay.label : null],
    [on ? 'Onward ticket?' : 'Ticket home?', 'Yes, on my phone'],
  ].filter(Boolean);
  return `<div class="fl-ask"><h3>${icon('chat')}If they ask</h3><dl>${qa
    .map(
      ([q, a]) =>
        `<div><dt>${esc(q)}</dt><dd>${a ? esc(a) : `<button class="inline-link" data-action="edit-stay" data-id="${c.id}">Add my stay</button>`}</dd></div>`,
    )
    .join('')}</dl></div>`;
}

// A step's clock time ("by 9:30 am") with a flight time, else the rule ("Shuts about 60 min
// before"), so the road is useful either way.
function flAt(t, kind, at) {
  if (at != null)
    return `${kind === 'by' ? 'By' : enCap(kind)} ${flClock(at - t)}${at - t < 0 ? (flDate && flDate === flToday() ? ' tonight' : ', the night before') : ''}`;
  return kind === 'by' ? '' : `${enCap(kind)} about ${t} min before`;
}
function flRoad(steps, at = null) {
  return `<ol class="lv-road fl-road">${steps
    .map(([ico, a, b, t, kind]) => {
      const when = t ? flAt(t, kind, at) : '';
      return `<li>${icon(ico)}<b>${esc(a)}</b><small>${esc(b)}</small>${when ? `<small class="fl-at">${icon('clock')}${esc(when)}</small>` : ''}</li>`;
    })
    .join('')}</ol>`;
}
function flTakeoff() {
  const m = flGet().match(/^(\d{1,2}):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
}

// "What you're owed": the Flight late, bag lost sheet (src/delay.js) for this flight.
function flOwed(tab) {
  return `<div class="help-links"><button type="button" class="btn light small" data-action="dl-open" data-tab="${tab}" data-from="${esc(flFrom)}" data-to="${esc(flCid)}" data-back="1">${icon('shield')} What you’re owed</button></div>`;
}

function flSheet() {
  const c = C[flCid];
  if (!c) return '';
  const abroad = flAbroad(),
    from = flFrom ? C[flFrom]?.name : 'home',
    out = flSide === 'out',
    tabs = `<div class="fl-tabs" role="group" aria-label="Which part">${[
      ['out', `Leaving ${from}`],
      ['in', lvRide(c) ? `Landing in ${c.name}` : 'Landing'],
    ]
      .map(
        ([k, t]) =>
          `<button type="button" data-action="fl-side" data-id="${k}" aria-pressed="${flSide === k}"${flSide === k ? ' class="on"' : ''}>${icon(k === 'out' ? 'plane' : 'pin')}<span>${esc(t)}</span></button>`,
      )
      .join('')}</div>`;
  const body = out
    ? `<label class="lv-fly fl-fly">${icon('clock')}Take-off <input type="time" id="fl-fly" value="${esc(flGet())}"></label>${flRoad(flOutSteps(), flTakeoff())}<details class="lv-fold" data-keep="fl-tray"><summary>${icon('shield')}At the tray${icon('down')}</summary><ul class="lv-list">${[
        ['drop', 'Liquids', '100 ml each, one 1 L clear bag'],
        ['phone', 'Laptop, tablet', 'In a tray of their own, unless told'],
        ['coin', 'Pockets', 'Keys, coins, phone in your jacket'],
        ['health', 'Medicines', 'Can be bigger. Tell the officer'],
      ]
        .map(
          ([i, a, b]) => `<li>${icon(i)}<span><b>${esc(a)}</b><small>${esc(b)}</small></span></li>`,
        )
        .join(
          '',
        )}</ul></details><details class="lv-fold" data-keep="fl-late"><summary>${icon('clock')}Flight late or cancelled?${icon('down')}</summary><ul class="lv-list">${[
        ['phone', 'Rebook in the app', 'While you queue'],
        ['receipt', 'Keep receipts', 'Food, hotel, rides'],
      ]
        .map(
          ([i, a, b]) => `<li>${icon(i)}<span><b>${esc(a)}</b><small>${esc(b)}</small></span></li>`,
        )
        .join('')}</ul>${flOwed('flight')}</details>`
    : `${flRoad(flInSteps(c))}${abroad ? flAsk(c) : ''}${
        abroad && c.entry?.form
          ? `<ul class="en-tiles">${enForms(c.entry)
              .map((f) => enFormTile(f))
              .join('')}</ul>`
          : ''
      }${abroad && c.entry?.bring?.length ? `<details class="lv-fold" data-keep="fl-customs"><summary>${icon('ban')}Declare or leave home${icon('down')}</summary><ul class="en-bring">${c.entry.bring.map(([i, t]) => `<li>${icon(i)}<span>${esc(t)}</span></li>`).join('')}</ul></details>` : ''}<details class="lv-fold" data-keep="fl-lost"><summary>${icon('bag')}Bag not there?${icon('down')}</summary><ul class="lv-list">${[
        ['sign', 'Stay in the hall', 'Baggage desk, before you leave'],
        ['receipt', 'Keep the tag sticker', 'From check-in, on your pass'],
        ['home', 'They bring it to you', 'Give your stay’s address'],
        ['pencil', 'Write within 21 days', 'Broken bag: 7 days'],
      ]
        .map(
          ([i, a, b]) => `<li>${icon(i)}<span><b>${esc(a)}</b><small>${esc(b)}</small></span></li>`,
        )
        .join('')}</ul>${flOwed('bag')}</details>`;
  const change = `<details class="lv-fold" data-keep="fl-change"><summary>${icon('route')}Changing planes?${icon('down')}</summary><ul class="lv-list">${[
    ['sign', 'Follow Transfers', 'Not Exit, not Baggage'],
    ['list', 'Next gate on the screens', 'Your next flight number'],
    ['shield', 'Security again, sometimes', 'Keep liquids small'],
    ['chat', 'Tight on time?', 'Tell any airline staff'],
  ]
    .map(([i, a, b]) => `<li>${icon(i)}<span><b>${esc(a)}</b><small>${esc(b)}</small></span></li>`)
    .join('')}</ul></details>`;
  return `<div class="fl-sheet"><h2>Airport, step by step</h2>${tabs}<p class="fl-calm">${icon('friends')}Everyone follows the same signs. Staff in vests help.</p>${out && typeof rsOpen === 'function' ? `<button type="button" class="inline-link rs-nervous" data-action="rs-open" data-tab="plane">${icon('plane')}Nervous about the flight?</button>` : ''}${body}${change}<p class="pk-foot">Usual times, airlines differ · ${external(FL_SRC, 'CATSA ↗')}</p></div>`;
}

function flOpen(side = 'out', cid = S.trip[0], from = '', date = S.startDate || '') {
  if (!C[cid]) return;
  flSide = side === 'in' ? 'in' : 'out';
  flCid = cid;
  flFrom = from;
  flDate = date;
  showModal(flSheet(), 'Airport, step by step');
}
function flRedraw() {
  const s = $('.fl-sheet');
  if (!s) return;
  const open = [...s.querySelectorAll('details[open]')].map((x) => x.dataset.keep);
  s.outerHTML = flSheet();
  const n = $('.fl-sheet');
  for (const k of open) n.querySelector(`details[data-keep="${k}"]`)?.setAttribute('open', '');
}

// Ready to go: one row, opened before the first flight abroad.
function flReadyRow() {
  const c = C[S.trip[0]];
  if (!c || c.country === enHome() || gwLand() !== null) return null;
  return {
    id: 'airport',
    ico: 'plane',
    title: 'Airport steps',
    short: 'Leaving to landing, in order',
    more: `<ol class="fl-mini" aria-hidden="true">${['phone', 'bag', 'shield', 'plane', 'passport', 'home'].map((i) => `<li>${icon(i)}</li>`).join('')}</ol><button class="btn light small" data-action="fl-open" data-side="out" data-id="${c.id}">${icon('plane')} Walk me through</button>`,
  };
}

// Today: a button on the first day (landing) and on a flying travel day (leaving).
function flTodayButton(d, i) {
  const fly = d.to && /flight|plane/i.test(d.leg?.mode || '');
  // A small plane from an airstrip has no airport steps: the travel day says it all.
  const day1 = !d.to && (i === 0 || i === feLanding()?.off);
  if ((!day1 && !fly) || (d.to && tvLeg(d.city, d.to)?.kg)) return '';
  const c = d.to || d.city;
  if (day1 && (c.country === enHome() || gwLand() !== null)) return '';
  // Day 1 in the air: the airport is the one at home.
  const side = fly || d.day?.edge?.air || lmAtHome(c) ? 'out' : 'in',
    from = fly ? d.city.id : '';
  return `<button class="btn light small rd-staybtn" data-action="fl-open" data-side="${side}" data-id="${c.id}" data-from="${from}">${icon('plane')} Airport steps</button>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="fl-"]');
  if (!b) return;
  if (b.dataset.action === 'fl-open') {
    const day = $('.rd-today') ? rdDates()?.today : S.startDate;
    flOpen(b.dataset.side, b.dataset.id, b.dataset.from || '', day || '');
  } else if (b.dataset.action === 'fl-side') {
    flSide = b.dataset.id;
    flRedraw();
  }
});
document.addEventListener('change', (e) => {
  const x = e.target.closest?.('#fl-fly');
  if (!x) return;
  flSet(x.value);
  const road = $('.fl-sheet .fl-road'),
    t = document.createElement('div');
  t.innerHTML = flRoad(flOutSteps(), flTakeoff());
  road?.replaceWith(t.firstElementChild);
});
