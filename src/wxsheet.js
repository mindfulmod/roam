// The storm and season sheet (wx-open). The card, the season tables and Ready to go are in src/wx.js.
// Part of the last script (TAP_FILES in scripts/app-files.mjs).

// Hours of daylight in the middle of a month (1-12): sunrise to sunset with the usual 0.833°
// for refraction and the sun's disc. 0 = polar night, 24 = midnight sun.
function wxLight(c, m) {
  if (!Number.isFinite(c?.lat)) return null;
  const rad = Math.PI / 180,
    n = Math.round(15 + 30.44 * (m - 1)),
    dec = 23.44 * Math.sin((2 * Math.PI * (284 + n)) / 365) * rad,
    lat = c.lat * rad,
    x = (Math.sin(-0.833 * rad) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec));
  if (x >= 1) return 0;
  if (x <= -1) return 24;
  return (2 * Math.acos(x)) / rad / 15;
}
// "About 7 h of light", "No sunrise" or nothing when days are long enough not to matter.
function wxLightStep(c, m) {
  const h = wxLight(c, m);
  if (h == null || h >= 10) return null;
  if (h < 0.5)
    return ['moon', 'No sunrise this month', 'Blue twilight at midday; city lights after'];
  return ['sun', `About ${Math.round(h)} h of daylight`, 'Outdoor sights around midday'];
}
const wxLink = (l, pre) =>
  l
    ? `<p class="wx-link">${icon('eye')}<span>${pre} ${external(l[1], esc(l[0]) + ' ↗')}</span></p>`
    : '';
// The sheet: each city's months, then what to do on the day for each kind that is coming.
// fc: a forecast heatwave or cold snap from Today ({ kind, c, t, day, usual }), which brings its
// fold in even outside the usual season.
function wxSheet(stops, focus, fc) {
  const what = wxWhat(stops),
    firsts = stops.map((s) => s.c),
    trip = stops.some((s) => s.trip),
    folds = [];
  if (fc?.kind === 'heat') what.heat = [fc.c.name, ...what.heat.filter((n) => n !== fc.c.name)];
  if (fc?.kind === 'cold') {
    what.cold = [fc.c.name, ...what.cold.filter((n) => n !== fc.c.name)];
    what.coldM[fc.c.name] ??= Number(fc.day.slice(5, 7));
    if (fc.t <= -15) what.cold2 = true;
  }
  if (fc?.kind === 'heat' && fc.t >= 38) what.hot2 = true;
  if (fc && !firsts.includes(fc.c)) firsts.unshift(fc.c);
  const near = (names) => firsts.find((c) => names.includes(c.name)) || firsts[0];
  if (what.heat.length) {
    const c = near(what.heat),
      x = c.wx || {},
      n = wxAmbulance(c);
    folds.push(
      wxFold(
        'heat',
        'thermo',
        what.hot2 ? 'A very hot day' : 'A hot day',
        `<ol class="wx-steps">${[
          ['sun', 'Out early', 'Outdoor sights before 10'],
          ['home', 'Inside from 11 to 4', 'Museums, shops, a long lunch, a nap'],
          ['cup', 'Drink before you’re thirsty', 'Water, and something salty'],
          ['walk', 'Shade side, slow pace', 'Hat on, rest every hour'],
          [
            'health',
            'Dizzy, sick, stopped sweating?',
            `Into the cool, sip water, wet the skin.${n ? ` Confused or fainting: call ${n}.` : ''}`,
          ],
        ]
          .map(wxStep)
          .join(
            '',
          )}</ol>${x.hot ? `<p class="wx-local">${icon('pin')}<span>${esc(x.hot)}</span></p>` : ''}${wxLink(x.heat, 'Alerts:')}${wxCoolHtml(c, stops.find((s) => s.c === c)?.ids || [], `Cool places in ${c.name}`)}`,
        focus === 'heat',
      ),
    );
  }
  if (what.cold.length) {
    const c = near(what.cold),
      x = c.wx || {},
      n = wxAmbulance(c),
      light = wxLightStep(c, what.coldM[c.name] || 1);
    folds.push(
      wxFold(
        'cold',
        'snow',
        what.cold2 ? 'A very cold day' : 'A freezing day',
        `<ol class="wx-steps">${[
          ['shirt', 'Loose layers, hat, mittens', 'Scarf over the face. Stay dry: sweat chills.'],
          ['walk', 'Icy paths: small, flat steps', 'Shoes with grip; slip-on spikes help'],
          light,
          ['cup', 'Warm up every hour or two', 'A café, a museum, a station'],
          [
            'health',
            'Numb, white or waxy skin?',
            `Indoors, warm water (not hot), don’t rub. Shivering hard, confused or drowsy${n ? `: call ${n}` : ': get help'}.`,
          ],
        ]
          .filter(Boolean)
          .map(wxStep)
          .join(
            '',
          )}</ol>${x.cold ? `<p class="wx-local">${icon('pin')}<span>${esc(x.cold)}</span></p>` : ''}${wxLink(x.chill, 'Alerts:')}${what.heat.length ? '' : wxCoolHtml(c, stops.find((s) => s.c === c)?.ids || [], `Warm places in ${c.name}`)}`,
        focus === 'cold',
      ),
    );
  }
  if (what.wet.length) {
    const c = near(what.wet),
      name = c.wx?.wet?.name || 'Rainy season';
    folds.push(
      wxFold(
        'wet',
        'umbrella',
        `${name.replace(/ \(.*\)$/, '').replace(/^Long and short rains$/, 'Rainy')} days`,
        `<ol class="wx-steps">${[
          ['umbrella', 'Rain most days, often in bursts', 'Wait twenty minutes; it often stops'],
          ['home', 'Keep one dry plan a day', '“What now?” has a Raining switch'],
          ['walk', 'Shoes that dry fast', 'And a spare pair of socks'],
        ]
          .map(wxStep)
          .join(
            '',
          )}</ol>${what.heat.length || what.cold.length ? '' : wxCoolHtml(c, stops.find((s) => s.c === c)?.ids || [], `Under a roof in ${c.name}`)}`,
        focus === 'wet',
      ),
    );
  }
  for (const [kind, names] of Object.entries(what.storm)) {
    const c = near(names),
      x = c.wx || {};
    const steps =
      kind === 'flash'
        ? [
            ['clock', 'Storms build after noon', 'Hike and drive early'],
            ['eye', 'Ask before slot canyons', 'Rain far away can flood them'],
            ['up', 'Water rising or muddy?', 'Climb up. Never cross running water.'],
          ]
        : kind === 'winter'
          ? [
              ['eye', 'Roads and weather, every morning', 'And again before you set off'],
              ['ban', 'A closed road stays closed', 'Roads can shut with little warning'],
              what.cold.length
                ? null
                : wxLightStep(
                    c,
                    stops.find((s) => s.c === c)?.trip
                      ? [...stops.find((s) => s.c === c).months][0]
                      : 1,
                  ),
              ['calendar', 'Keep days easy to swap', 'A long drive can wait for a calm one'],
              ['home', 'Stay in while it passes', 'Tours often move or refund'],
            ].filter(Boolean)
          : [
              ['calendar', 'Leave a spare day', 'Not right before your flight home'],
              ['eye', 'Check the night before', 'Storms are tracked days ahead'],
              ['train', 'Trains, ferries, flights may stop', 'Free changes are usual'],
              ['home', 'Stay in while it passes', 'Phone charged, water and snacks in'],
              ['coin', 'Ask for refunds after', 'Keep tickets and receipts'],
            ];
    folds.push(
      wxFold(
        kind,
        'storm',
        WX_STORM[kind][2],
        `<ol class="wx-steps">${steps.map(wxStep).join('')}</ol>${x.trains ? `<p class="wx-local">${icon('train')}<span>${esc(x.trains)}</span></p>` : ''}${wxLink(x.warn, 'Warnings:')}${wxLink(c.winter?.map, 'Roads:')}`,
        focus === kind,
      ),
    );
  }
  if (folds.length && !folds.some((f) => f.includes(' open>')))
    folds[0] = folds[0].replace('>', ' open>');
  const rows = stops
    .map((s) =>
      trip
        ? `<div class="wx-city mini"><b>${esc(s.c.name)}<small>${esc(fc?.c === s.c && wxSay(s.c, s.months) === 'Calm' ? (fc.kind === 'heat' ? 'Heatwave due' : 'Cold snap due') : wxSay(s.c, s.months))}</small></b>${wxStrip(s.c, s.months, true)}</div>`
        : `<section class="wx-city"><h3>${esc(s.c.name)}</h3>${wxStrip(s.c)}</section>`,
    )
    .join('');
  const title = wxTitle(what),
    fcLine = fc
      ? `<p class="wx-fcline">${icon(fc.kind === 'heat' ? 'thermo' : 'snow')}<span><b>${wxDeg(fc.t)}</b> ${esc(wxDayWord(fc.day))} in ${esc(fc.c.name)}<small>${wxUsual(fc)}</small></span></p>`
      : '';
  return `<div class="wx-sheet"><h2>${title}</h2>${fcLine}${rows}${trip ? '' : wxKey(stops.map((s) => ({ c: s.c })))}${folds.join('') || `<p class="wx-calm">${icon('sun')}No heat, cold or storm season${trip ? ' on your dates' : ''}.</p>`}<p class="pk-foot">${fc ? `Forecast by ${external('https://open-meteo.com/', 'Open-Meteo ↗')} (CC BY 4.0) · ` : ''}Usual seasons, not a forecast · ${external('https://en.wikivoyage.org/wiki/Tropical_cyclones', 'Wikivoyage ↗')}</p></div>`;
}
function wxOpen(id, focus, fcCity) {
  const stops = id === 'trip' ? wxTripStops() : C[id] ? wxCityStops(C[id]) : [],
    fc = fcCity && C[fcCity] ? wxFcAlert(C[fcCity], wxIso(new Date())) : null;
  if (!stops.length && !fc) return;
  const html = wxSheet(stops, fc?.kind || focus, fc);
  showModal(html, html.match(/<h2>(.*?)<\/h2>/)[1]);
}

function wxFold(key, ico, title, body, open) {
  return `<details class="help-fold wx-fold" data-wx="${key}"${open ? ' open' : ''}><summary>${icon(ico)}<span>${esc(title)}</span>${icon('down')}</summary><div class="help-body">${body}</div></details>`;
}
