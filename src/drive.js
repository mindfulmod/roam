// Driving here: the worry of taking the wheel abroad. A survey of 2,000 UK car hirers
// (iCarhireinsurance) found over a third dislike driving abroad; their top fears were the other
// side of the road (53%), aggressive local drivers, accidents and foreign road signs. Before the
// trip the questions are always the same: does my licence work, do I need an international
// driving permit (IDP), and is a car even worth it here?
//
// - Practical tab (Out and about): the card (id qg-drive). A drawn two-lane road from above with
//   the car in its lane (keep left or right), three tiles (licence, speed signs, drinks), tolls
//   and the country's few surprising rules, whether a car helps in this city, and for a first
//   time on the other side, four short habits.
// - Ready to go: a Driving row when a trip city is one where a car helps (licence + IDP, CAA).
// - Pack list: the licence and the IDP, when that row shows.
// - Today: where cars keep the other side from home, "Look right first" (or left) when crossing.
//
// Data: data/drive.json countries{name:{side L|R, p 0-3, hire?, note?, u? mph, sp? [town, fastest],
// bac? 0-2, toll? 0-3, rules?[]}}, cities{id:{car? 0-2, carNote?}}; build.mjs merges them into
// c.drive. Licence levels from each country's Government of Canada travel advice page
// (scripts/drive-check.mjs prints them), so they hold for Canadian licences.

const DV_CHECKED = 'Dec 2026';
const DV_IDP = 'https://www.caa.ca/idp';
// What a Canadian licence does there.
const DV_LIC = [
  ['Your licence works', 'Carry it with your passport'],
  ['Bring an IDP', 'Rental desks and police may ask'],
  ['IDP needed', 'With your own licence'],
  ['Local licence', ''],
];
// Drink-drive limits, in three bands: about zero, lower than most of Canada, about the same.
const DV_BAC = [
  ['Not one drink', 'The limit is about zero'],
  ['Best none', 'A lower limit than home'],
  ['Best none', 'About the same limit as home'],
];
const DV_TOLL = [
  '',
  'Motorway tolls at booths: cards work',
  'Buy a vignette before the motorway',
  'Tolls are by camera: the rental bills you',
];
// Whether a car helps in this city.
const DV_CAR = [
  ['Skip the car', 'Trains, buses and walking do it'],
  ['Only for day trips', 'Not needed in town'],
  ['A car helps here', 'Things are spread out'],
];
// First time on the other side: four habits, by the side cars keep here.
const DV_SWAP = {
  L: [
    ['car', 'You sit on the right: keep the centre line by your shoulder'],
    ['route', 'Roundabouts go clockwise: give way to the right'],
    ['sliders', 'Ask for an automatic: one less thing to think about'],
    ['walk', 'On foot, look right first'],
  ],
  R: [
    ['car', 'You sit on the left: keep the centre line by your shoulder'],
    ['route', 'Roundabouts go anticlockwise: give way to the left'],
    ['sliders', 'Ask for an automatic: one less thing to think about'],
    ['walk', 'On foot, look left first'],
  ],
};

// The traveller's home: Canada unless they set another (src/entry.js).
const dvHome = () => (typeof enHome === 'function' ? enHome() : 'Canada');
const dvOurs = () => dvHome() === 'Canada';
// Which side cars keep at home, from the quick guide; Canada's when we don't know.
function dvHomeSide() {
  return (typeof budgetOrigin === 'function' && budgetOrigin()?.drive) || 'R';
}
// Home's drink-drive band (see DV_BAC); most of Canada's when we don't know.
const dvHomeBac = () => (typeof budgetOrigin === 'function' && budgetOrigin()?.bac) ?? 2;

// Does a car help in this city? The city's own word, else the quick guide's transit level and line.
function dvCar(c) {
  const own = c.drive?.car;
  if (own !== undefined) return own;
  const t = c.guide?.transit;
  if (!t) return null;
  if (/no (roads or )?cars|car-free|too narrow for cars/i.test(t[1])) return 0;
  if (t[0] >= 3) return 0;
  return t[0] === 1 && /\b(a car|rent a car|rental cars?|self-drive|4x4)\b/i.test(t[1]) ? 2 : 1;
}

// A drawn road from above: two lanes, the centre line, the car in the lane it keeps.
function dvRoad(side) {
  const x = side === 'L' ? 38 : 82;
  return `<svg class="dv-road" viewBox="0 0 120 96" aria-hidden="true" focusable="false"><path class="dv-tar" d="M20 0h80v96H20z"/><path class="dv-edge" d="M24 0v96M96 0v96"/><path class="dv-mid" d="M60 4v14M60 30v14M60 56v14M60 82v10"/><g transform="translate(${x - 12} 30)"><rect class="dv-car" width="24" height="40" rx="7"/><path class="dv-glass" d="M5 9h14l-2 7H7z"/><path class="dv-glass" d="M6 30h12l1 4H5z"/></g><path class="dv-way" d="M${x} 84v-8m-5 5 5-5 5 5"/></svg>`;
}

function dvTile(ico, title, note) {
  return `<li class="dv-tile">${icon(ico)}<b>${esc(title)}</b>${note ? `<small>${esc(note)}</small>` : ''}</li>`;
}

function dvLicence(d) {
  if (!dvOurs())
    return d.p === 3 ? DV_LIC[3] : ['Check your licence', 'Many places ask for an IDP'];
  const [t, n] = DV_LIC[d.p];
  return [t, d.note || n];
}

function dvBac(d) {
  const home = dvHomeBac();
  if (d.bac === 0) return DV_BAC[0];
  return [DV_BAC[1][0], d.bac < home ? DV_BAC[1][1] : DV_BAC[2][1]];
}

function driveHtml(c) {
  const d = c.drive;
  if (!d || c.country === dvHome()) return '';
  const home = dvHomeSide(),
    swap = d.side !== home;
  const [lt, ln] = dvLicence(d);
  const unit = d.u || 'km/h',
    car = dvCar(c),
    hire = d.hire && car > 0;
  const tiles = [
    // The line above already says it where the advice is to hire a driver.
    dvTile('passport', lt, hire && d.p !== 3 && ln === d.note ? '' : ln),
    d.sp
      ? dvTile('clock', `${d.sp[0]} · ${d.sp[1]} ${unit}`, 'Town · fastest road')
      : dvTile('clock', `Signs in ${unit}`, unit === 'mph' ? 'Miles, not km' : ''),
    d.bac !== undefined ? dvTile('cup', ...dvBac(d)) : '',
  ].join('');
  const rules = d.rules || [];
  const toll = d.toll && !rules.some((r) => /toll|vignette|camera/i.test(r)) ? DV_TOLL[d.toll] : '';
  const lines = [toll, ...rules]
    .filter(Boolean)
    .map((r) => `<li>${icon('info')}<span>${esc(r)}</span></li>`)
    .join('');
  const carLine =
    car === null
      ? ''
      : hire
        ? `<p class="dv-need dv-need-2">${icon('taxi')}<span><b>Hire a driver</b><small>${esc(d.note && d.p !== 3 ? d.note : 'Easier than driving yourself')}</small></span></p>`
        : `<p class="dv-need dv-need-${car}">${icon(car ? 'car' : 'train')}<span><b>${esc(DV_CAR[car][0])}</b><small>${esc(c.drive.carNote || DV_CAR[car][1])}</small></span></p>`;
  const habits = swap
    ? `<details class="lv-fold dv-swap" data-keep="dv-swap"${car === 2 ? ' open' : ''}><summary>${icon('shuffle')}First time on the ${d.side === 'L' ? 'left' : 'right'}?${icon('down')}</summary><ul class="dv-habits">${DV_SWAP[
        d.side
      ]
        .map(([i, t]) => `<li>${icon(i)}<span>${esc(t)}</span></li>`)
        .join('')}</ul></details>`
    : '';
  const idp =
    dvOurs() && (d.p === 1 || d.p === 2)
      ? `<p class="dv-idp">${icon('passport')}<span>IDP: CAA, about $32, under an hour in store</span>${external(DV_IDP, 'CAA ↗')}</p>`
      : '';
  const src = (c.countryGuide?.sources || []).find((s) => s.url.includes('travel.gc.ca'));
  return `<section class="drivecard" id="qg-drive" aria-labelledby="dv-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('car')}</span><div><h3 id="dv-h-${c.id}">Driving here</h3><p>If you take the wheel</p></div></header>${carLine}<div class="dv-side">${dvRoad(d.side)}<p><b>Keep ${d.side === 'L' ? 'left' : 'right'}</b>${swap ? '<small class="dv-flip">Opposite to home</small>' : '<small>Same as home</small>'}</p></div>${d.cross ? `<p class="dv-need dv-cross">${icon('walk')}<span><b>Crossing the street</b><small>${esc(d.cross)}</small></span></p>` : ''}<ul class="dv-tiles">${tiles}</ul>${idp}${lines ? `<ul class="dv-rules">${lines}</ul>` : ''}${habits}<p class="mv-fine">${[`Checked ${esc(DV_CHECKED)}`, src ? external(src.url + '#transport', 'Canada travel advice ↗') : '', external(DV_IDP, 'CAA ↗')].filter(Boolean).join(' · ')}</p></section>`;
}

// The Practical board's one line: the side, then the licence.
function dvFact(c) {
  const d = c.drive;
  if (!d) return '';
  return prLines(`Keep ${d.side === 'L' ? 'left' : 'right'}`, dvLicence(d)[0]);
}

// Today, where cars keep the other side from home: which way to look when crossing.
function dvTodayHtml(c) {
  const d = c?.drive;
  if (!d || c.safari || c.country === dvHome()) return '';
  const way = d.side === 'L' ? 'right' : 'left';
  // Where traffic doesn't stop (scooter cities), how to cross; on the other side, which way first.
  if (d.cross)
    return `<button type="button" class="dv-today" data-action="qg-jump" data-id="${c.id}" data-key="drive" aria-label="Crossing the street in ${esc(c.name)}: ${esc(d.cross)}">${icon('walk')}<span><b>${d.side === dvHomeSide() ? 'Crossing the street' : `Look ${way} first`}</b><small>${esc(d.cross)}</small></span>${icon('arrow')}</button>`;
  if (d.side === dvHomeSide()) return '';
  return `<button type="button" class="dv-today" data-action="qg-jump" data-id="${c.id}" data-key="drive" aria-label="Crossing the street in ${esc(c.name)}: cars come from the ${way}, look ${way} first">${icon('walk')}<span><b>Look ${way} first</b><small>Cars keep ${d.side === 'L' ? 'left' : 'right'} here</small></span>${icon('arrow')}</button>`;
}

// The trip's cities abroad where a car helps, with their country's driving facts loaded.
function dvTripCars() {
  return [...new Set(S.trip)]
    .map((id) => C[id])
    .filter(
      (c) => c?.drive && c.country !== dvHome() && (dvCar(c) === 2 || wnRents(c)) && !c.drive.hire,
    );
}

// Ready to go: "Driving" with the licence for each country where the trip has a car city.
function dvReadyRow() {
  const cars = dvTripCars();
  if (!cars.length) return null;
  const byCountry = new Map();
  for (const c of cars) byCountry.set(c.country, [...(byCountry.get(c.country) || []), c]);
  const list = [...byCountry.entries()];
  const need = list.filter(([, cs]) => cs[0].drive.p === 1 || cs[0].drive.p === 2);
  const local = list.filter(([, cs]) => cs[0].drive.p === 3);
  const short = !dvOurs()
    ? 'Check what your licence needs'
    : local.length
      ? `${listNames(local.map(([n]) => n))}: local licence needed`
      : need.length
        ? 'Bring an IDP (CAA, about $32)'
        : 'Your licence works';
  const home = dvHomeSide();
  const more = `<ul class="ez-rows dv-ready">${list
    .map(([n, cs]) => {
      const d = cs[0].drive;
      return `<li><span class="sl-rc"><b>${esc(n)}</b><small>${esc([`Keep ${d.side === 'L' ? 'left' : 'right'}${d.side !== home ? ' (opposite to home)' : ''}`, dvLicence(d)[0]].join(' · '))}</small><small>${esc(listNames(cs.map((c) => c.name)))}</small></span><button class="inline-link" data-action="qg-jump" data-id="${cs[0].id}" data-key="drive">Driving here</button></li>`;
    })
    .join(
      '',
    )}</ul>${need.length && dvOurs() ? `<p class="dv-idp">${icon('passport')}<span>Under an hour at a CAA store; lasts a year</span>${external(DV_IDP, 'CAA ↗')}</p>` : ''}`;
  return {
    id: 'drive',
    ico: 'car',
    title: 'Driving',
    short,
    more,
    auto: dvOurs() && !need.length && !local.length,
  };
}

// Pack list: the licence, and the IDP where the trip's car cities ask for one.
function dvPackRow() {
  const cars = dvTripCars();
  if (!cars.length) return null;
  const idp = cars.some((c) => c.drive.p === 1 || c.drive.p === 2);
  return {
    id: idp ? 'licence-idp' : 'licence',
    ico: 'car',
    title: idp ? 'Driving licence and IDP' : 'Driving licence',
    why: cars.map((c) => c.name),
  };
}
