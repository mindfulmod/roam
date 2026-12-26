// Phone and power: once papers and money are sorted, the next quiet worry is the phone. Will it
// work when I land, what will data cost, will my charger fit the wall, and which apps do people
// there use? So each country gets a calm card on the Practical tab (plugs drawn as the socket you
// will see, a three-way choice for data, how easy free wifi is, the apps locals use, anything
// blocked), and a planned trip's Ready to go list gets real Plug and Phone data rows from it. The
// packing list adds the adapter when the trip needs one.
//
// Data: data/connect.json countries{name:{wifi 1-3, eu?, chat?, map?, pay?, calls? 'blocked'|
// 'patchy', block?, sim?, plug?, fly?, src?[]}}, attached as c.connect by build.mjs (CITY_DETAIL).
// Plug types and volts come from the quick guide (c.countryGuide.plugs). Home plugs ride on each
// home city in COSTS.origins (o.plug, from the same guide). Day pass prices are for Canadian
// carriers, read Dec 2026.

const CN_CHECKED = 'Dec 2026';
const CN_FOR = 'Canada';
// Canadian carriers' daily roaming (Rogers, Bell, Telus and their brands), CAD a day.
const CN_ROAM = {
  us: [13, 16],
  intl: [16, 18],
  src: 'https://www.plangenius.ca/cell-phones/cheapest-roaming-plans-by-carrier/',
};
// About how much data a day of maps, chat and a few photos uses; trips get a round pack size.
const CN_GB_DAY = 0.7;
const CN_PACKS = [1, 3, 5, 10, 20, 50];
const CN_WIFI = {
  3: 'Free almost everywhere',
  2: 'At stays and many cafés',
  1: 'Patchy: count on data',
};

// Each socket face on a 40 grid: slots as short bands, round holes as rings, pins as dots.
const CN_SLOT = (x1, y1, x2, y2) => `<path class="cn-slot" d="M${x1} ${y1}L${x2} ${y2}"/>`;
const CN_HOLE = (x, y, r = 2.6) => `<circle class="cn-hole" cx="${x}" cy="${y}" r="${r}"/>`;
const CN_PIN = (x, y) => `<circle class="cn-pin" cx="${x}" cy="${y}" r="1.9"/>`;
const CN_FACE = {
  A: CN_SLOT(15, 14, 15, 25) + CN_SLOT(25, 14, 25, 25),
  B: CN_SLOT(15, 11, 15, 21) + CN_SLOT(25, 11, 25, 21) + CN_HOLE(20, 29),
  C: CN_HOLE(14, 20) + CN_HOLE(26, 20),
  D: CN_HOLE(13, 25) + CN_HOLE(27, 25) + CN_HOLE(20, 13, 3.4),
  E: CN_HOLE(14, 21) + CN_HOLE(26, 21) + CN_PIN(20, 12),
  F: CN_HOLE(14, 20) + CN_HOLE(26, 20) + CN_SLOT(20, 6.5, 20, 9) + CN_SLOT(20, 31, 20, 33.5),
  G: CN_SLOT(20, 9, 20, 17) + CN_SLOT(11, 27, 17, 27) + CN_SLOT(23, 27, 29, 27),
  H: CN_SLOT(13, 15, 16, 21) + CN_SLOT(27, 15, 24, 21) + CN_SLOT(20, 25, 20, 31),
  I: CN_SLOT(13, 13, 16, 19) + CN_SLOT(27, 13, 24, 19) + CN_SLOT(20, 24, 20, 31),
  J: CN_HOLE(13, 17) + CN_HOLE(27, 17) + CN_HOLE(18, 27),
  K: CN_HOLE(14, 17) + CN_HOLE(26, 17) + `<path class="cn-slot" d="M17 26a3 3 0 0 0 6 0"/>`,
  L: CN_HOLE(11, 20) + CN_HOLE(20, 20) + CN_HOLE(29, 20),
  M: CN_HOLE(12, 26, 3) + CN_HOLE(28, 26, 3) + CN_HOLE(20, 12, 3.8),
  N: CN_HOLE(14, 23) + CN_HOLE(26, 23) + CN_HOLE(20, 14),
  O: CN_HOLE(14, 16) + CN_HOLE(26, 16) + CN_HOLE(20, 27),
};
// Which socket a plug from home goes into without an adapter.
function cnFits(plug, socket) {
  if (plug === socket) return true;
  if (plug === 'A') return socket === 'B';
  if (plug === 'C') return 'EFHJKLNO'.includes(socket);
  if (plug === 'E' || plug === 'F') return 'EF'.includes(socket);
  if (plug === 'D') return socket === 'M';
  return false;
}
// "C, F · 230 V" -> { types: ['C','F'], volts: [230] }
function cnPlugs(s) {
  if (!s) return null;
  const [t, v = ''] = s.split('·');
  return {
    types: t
      .split(',')
      .map((x) => x.trim())
      .filter((x) => /^[A-O]$/.test(x)),
    volts: (v.match(/\d{3}/g) || []).map(Number),
  };
}
function cnHome() {
  const o =
    (typeof budgetOrigin === 'function' && budgetOrigin()) ||
    ORIGINS.find((x) => x.country === CN_FOR);
  return { country: o?.country || CN_FOR, plug: cnPlugs(o?.plug) };
}
// What this country asks of a plug from home: an adapter or not, and a word on volts.
function cnPower(g) {
  const p = cnPlugs(g?.plugs),
    home = cnHome().plug;
  if (!p?.types.length) return null;
  const fits = home ? p.types.filter((s) => home.types.some((h) => cnFits(h, s))) : [];
  const hv = home?.volts[0],
    gap = hv ? p.volts.some((v) => Math.abs(v - hv) > 40) : false;
  return { ...p, fits, adapter: !fits.length, gap, low: gap && p.volts.some((v) => v < hv) };
}
// The one type to buy an adapter for: the small round two-pin (C) fits most round sockets.
const cnBuyType = (pw) => (pw.types.includes('C') ? 'C' : pw.types[0]);
function cnFace(t, fits) {
  return `<li class="cn-face${fits ? ' fits' : ''}"><svg viewBox="0 0 40 40" aria-hidden="true"><rect class="cn-plate" x="2.5" y="2.5" width="35" height="35" rx="10"/>${CN_FACE[t] || ''}</svg><b>${t}</b>${fits ? `<small>${icon('check')}Fits</small>` : ''}</li>`;
}
function cnFacesHtml(pw) {
  return `<ul class="cn-faces" aria-label="Plug types ${esc(pw.types.join(', '))}${pw.fits.length ? `; your plug fits type ${esc(pw.fits.join(', '))}` : ''}">${pw.types.map((t) => cnFace(t, pw.fits.includes(t))).join('')}</ul>`;
}
const cnHairTag = (pw) =>
  pw.gap
    ? `<li class="warn">${icon('info')}<span>${pw.low ? 'Hair tools from home run weak' : 'Hair tools: only if they say 100–240 V'}</span></li>`
    : '';
const cnAdapterTag = (pw) =>
  `<li class="${pw.adapter ? 'warn' : 'ok'}">${icon(pw.adapter ? 'plug' : 'check')}<span>${pw.adapter ? `Adapter: type ${esc(cnBuyType(pw))}` : 'No adapter needed'}</span></li>`;
// Two small tags under the sockets: adapter or none, and the volts with what that means. `said`:
// the row above already says adapter or none (Ready to go, one country), so it isn't said twice.
function cnPowerTags(pw, said = false) {
  const v = pw.volts.length ? `${pw.volts.join(' or ')} V` : '';
  return `<ul class="cn-tags">${said ? '' : cnAdapterTag(pw)}${v ? `<li>${icon('phone')}<span>${esc(v)} · phone and laptop chargers fine</span></li>` : ''}${cnHairTag(pw)}</ul>`;
}

// The three ways to stay online, as tickets. Day pass prices only where we know the carriers.
// `short`: the easiest way only, the others in a fold (Ready to go).
function cnWays(k, days, home, country, short = false) {
  const ours = home === CN_FOR,
    us = country === 'United States',
    pass = us ? CN_ROAM.us : CN_ROAM.intl,
    best = days > 3 ? 'esim' : 'pass';
  const ways = [
    [
      'esim',
      'phone',
      'Travel eSIM',
      'Set up at home, on when you land',
      days > 3 ? 'A week often costs less than one day pass' : '',
    ],
    [
      'pass',
      'globe',
      'Day pass',
      ours ? `About $${pass[0]}–${pass[1]} a day` : 'From your carrier',
      ours && us ? 'Some plans already include the US' : 'Your number, nothing to set up',
    ],
    ['sim', 'sign', 'Local SIM', k?.sim || 'Cheapest for long stays · bring your passport', ''],
  ];
  const html = (list) =>
    `<ul class="cn-ways">${list
      .map(
        ([id, ico, name, line, small]) =>
          `<li class="cn-way${id === best ? ' best' : ''}">${icon(ico)}<span><b>${esc(name)}</b>${id === best ? '<em>Easiest</em>' : ''}<span>${esc(line)}</span>${small ? `<small>${esc(small)}</small>` : ''}</span></li>`,
      )
      .join('')}</ul>`;
  if (!short) return html(ways);
  return `${html(ways.filter(([id]) => id === best))}<details class="lv-fold cn-other" data-keep="cn-other"><summary>${icon('sign')}Other ways${icon('down')}</summary>${html(ways.filter(([id]) => id !== best))}</details>`;
}
function cnWifi(n) {
  return `<p class="cn-wifi" aria-label="Free wifi: ${esc(CN_WIFI[n])}">${icon('wifi')}<span class="cn-bars" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span><span>Free wifi · ${esc(CN_WIFI[n])}</span></p>`;
}
// Apps people there use, only where they differ from WhatsApp and Google Maps.
function cnApps(k) {
  const a = [
    k?.chat && ['chat', 'Chat', k.chat],
    k?.map && ['map', 'Maps', k.map],
    k?.pay && ['wallet', 'Pay', k.pay],
  ].filter(Boolean);
  return a.length
    ? `<ul class="cn-apps">${a.map(([ico, what, name]) => `<li>${icon(ico)}<small>${what}</small><b>${esc(name)}</b></li>`).join('')}</ul>`
    : '';
}
function cnBlock(k) {
  const t =
    k?.block ||
    (k?.calls === 'patchy' ? 'WhatsApp and FaceTime calls can drop. Messages work.' : '');
  return t ? `<p class="en-note cn-block">${icon('ban')}<span>${esc(t)}</span></p>` : '';
}
const CN_POWERBANK = 'Power bank: carry-on only, up to 100 Wh (about 27,000 mAh)';

// The country's card on the Practical tab.
function connectHtml(c) {
  const k = c.connect,
    g = c.countryGuide;
  if (!k || !g) return '';
  const home = cnHome(),
    there = home.country === c.country,
    pw = there ? null : cnPower(g),
    apps = cnApps(k);
  const src = [...(k.src || []), ...(there ? [] : [CN_ROAM.src])];
  return `<section class="connectcard" id="qg-connect" aria-labelledby="cn-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('wifi')}</span><div><h3 id="cn-h-${c.id}">Phone and power</h3><p>Staying online in ${esc(c.country)}</p></div></header>${
    pw
      ? `<h4 class="mv-sub">Sockets</h4>${cnFacesHtml(pw)}${cnPowerTags(pw)}${k.plug ? `<p class="cn-small">${esc(k.plug)}</p>` : ''}`
      : ''
  }${there ? '' : `<h4 class="mv-sub">Data</h4>${cnWays(k, 7, home.country, c.country)}`}${k.eu && !there ? `<p class="cn-small">${icon('globe')}One EU eSIM covers every EU country, plus Iceland and Norway.</p>` : ''}${cnWifi(k.wifi)}${apps ? `<h4 class="mv-sub">Apps people use</h4>${apps}` : ''}${cnBlock(k)}<p class="cn-small">${icon('plug')}${esc(CN_POWERBANK)}${k.fly ? `. ${esc(k.fly)}.` : '.'}</p><p class="mv-fine">Checked ${esc(CN_CHECKED)}${src.map((u, i) => ` · ${external(u, `Source ${src.length > 1 ? i + 1 + ' ' : ''}↗`)}`).join('')}</p></section>`;
}

// ---------- Ready to go and the packing list ----------

// Each country on the trip away from home, with its days, guide and phone facts.
function cnTrip() {
  const home = cnHome().country,
    out = new Map();
  for (const d of rdDayList()) {
    const c = d.city;
    if (!c || c.country === home || !c.countryGuide) continue;
    const x = out.get(c.country) || { name: c.country, c, days: 0, cities: [] };
    // Travel days need data too (maps, tickets, the next stay's address).
    x.days++;
    if (!x.cities.includes(c.name)) x.cities.push(c.name);
    out.set(c.country, x);
  }
  return [...out.values()];
}
// Countries that need an adapter, with the types to bring.
function cnAdapters(trip = cnTrip()) {
  return trip.map((x) => ({ ...x, pw: cnPower(x.c.countryGuide) })).filter((x) => x.pw?.adapter);
}

// The Plug row: "No adapter needed" ticks itself; otherwise the types and the sockets drawn.
function cnPlugRow() {
  const trip = cnTrip()
    .map((x) => ({ ...x, pw: cnPower(x.c.countryGuide) }))
    .filter((x) => x.pw);
  if (!trip.length) return null;
  const need = trip.filter((x) => x.pw.adapter),
    types = [...new Set(need.map((x) => cnBuyType(x.pw)))];
  const many = trip.length > 1,
    mixed = types.length > 1 || (need.length && need.length < trip.length);
  // True in every country: said once, under them all.
  const hair = trip.length > 1 && trip.every((x) => x.pw.gap && x.pw.low === trip[0].pw.low);
  // Countries with the same sockets are drawn once.
  const same = new Map();
  for (const x of trip) {
    const key = [x.pw.types, x.pw.gap, x.pw.low, x.c.connect?.plug || ''].join('|');
    same.set(key, [...(same.get(key) || []), x]);
  }
  const list = [...same.values()]
    .map(([x, ...rest]) => {
      const tags = many
        ? `${mixed ? cnAdapterTag(x.pw) : ''}${hair ? '' : cnHairTag(x.pw)}`
        : cnPowerTags(x.pw, true);
      return `<div class="cn-ready-plug">${many ? `<b>${esc(listNames([x, ...rest].map((y) => y.name)))}</b>` : ''}${cnFacesHtml(x.pw)}${many && tags ? `<ul class="cn-tags">${tags}</ul>` : tags}${x.c.connect?.plug ? `<p class="cn-small">${esc(x.c.connect.plug)}</p>` : ''}</div>`;
    })
    .join('');
  const more = `${list}${many ? `<ul class="cn-tags cn-hair"><li>${icon('phone')}<span>Phone and laptop chargers fine</span></li>${hair ? cnHairTag(trip[0].pw) : ''}</ul>` : ''}`;
  return {
    title: 'Plug adapter',
    short: need.length ? `Type ${listNames(types)}` : 'No adapter needed',
    more,
    auto: !need.length,
  };
}

// Data for the whole trip: how many GB, and the easiest way for its length.
function cnDataRow() {
  const trip = cnTrip();
  if (!trip.length) return null;
  const home = cnHome().country,
    days = trip.reduce((n, x) => n + x.days, 0) || 1,
    gb = CN_PACKS.find((p) => p >= days * CN_GB_DAY) || CN_PACKS.at(-1),
    one = trip.length === 1 ? trip[0] : null,
    eu = trip.every((x) => x.c.connect?.eu);
  const apps = trip.flatMap((x) =>
    [x.c.connect?.chat, x.c.connect?.map, x.c.connect?.pay]
      .filter((a) => a && a !== 'Texts')
      .map((a) => [x.name, a]),
  );
  const blocks = trip.filter((x) => x.c.connect?.block || x.c.connect?.calls);
  const more = `${cnWays(one?.c.connect, days, home, one ? one.name : '', true)}${
    days > 3
      ? `<p class="cn-small">${icon('phone')}${trip.length > 1 ? (eu ? 'One EU eSIM for all of it. ' : `One eSIM that covers ${esc(listNames(trip.map((x) => x.name)))}. `) : ''}Turn data roaming off on your home line.</p>`
      : ''
  }${apps.length ? `<h4 class="mv-sub">Apps to get</h4><ul class="cn-apps mini">${apps.map(([n, a]) => `<li>${icon('download')}<small>${esc(n)}</small><b>${esc(a)}</b></li>`).join('')}</ul>` : ''}${blocks.map((x) => cnBlock(x.c.connect)).join('')}`;
  return {
    title: 'Phone data',
    short:
      days > 3 ? `Travel eSIM · about ${gb} GB` : `Day pass · ${days} day${days > 1 ? 's' : ''}`,
    more,
    warn: false,
  };
}

// The packing list's adapter row, with the cities it is for.
function cnPackRow() {
  const need = cnAdapters();
  if (!need.length) return null;
  const types = [...new Set(need.map((x) => cnBuyType(x.pw)))];
  return {
    id: 'adapter-' + types.join('').toLowerCase(),
    ico: 'plug',
    title: `Plug adapter, type ${listNames(types)}`,
    why: need.flatMap((x) => x.cities),
  };
}
