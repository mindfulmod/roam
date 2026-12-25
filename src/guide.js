// A traveller's quick guide for each city: the things people actually wonder before they go.
// Can I get around without a car? Do I watch my bag? Will people understand me? Can I drink the
// water? What do I pack? Any rules that could catch me out? Will I see views, or wildlife?
//
// Data: data/guide.json. `countries[country]` holds what is true country-wide (language, money,
// tipping, water, plugs, laws, dress, health, emergency numbers); `cities[id]` holds what changes
// city by city (getting around, pickpockets, views, wildlife, what to pack, local health notes).
// Both travel with the city's details (build.mjs). Views also list the city's own Viewpoint places.
//
// Scales are ours, written by our editors from the sources each country and city lists:
//   transit 1-5 (5 = no car needed), watch 1-3 (pickpockets and petty theft; 3 = keep a hand on
//   your bag), english 1-4 (4 = widely spoken), water 1-3 (1 = drink from the tap), pay 1-3
//   (1 = cards almost everywhere, 3 = mostly cash).
const QG = {
  transit: [
    '',
    'You will want a car or driver',
    'Limited: taxis, tours or a car help',
    'Fair: buses and taxis fill the gaps',
    'Good: transit and walking cover most of it',
    'Excellent: no car needed',
  ],
  watch: [
    '',
    'Low: ordinary care',
    'Some: watch your bag in crowds',
    'High: keep a hand on your bag',
  ],
  english: [
    '',
    'Little: bring a translation app',
    'Some, at hotels and big sights',
    'Common where visitors go',
    'Widely spoken',
  ],
  water: [
    '',
    'Drink from the tap',
    'Tap is treated, but most drink bottled',
    'Bottled or filtered only',
  ],
  pay: ['', 'Cards almost everywhere', 'Cards and cash both needed', 'Mostly cash'],
  // The Government of Canada's four advice levels, in its own words.
  advisory: [
    '',
    'Take normal security precautions',
    'Exercise a high degree of caution',
    'Avoid non-essential travel',
    'Avoid all travel',
  ],
};
// A short verdict for the stamps under the city's glance tiles.
const QG_SHORT = {
  transit: ['', 'Car needed', 'Taxis help', 'Transit: fair', 'Transit: good', 'Transit: great'],
  watch: ['', 'Pickpockets: low', 'Pickpockets: some', 'Pickpockets: high'],
  english: ['', 'English: little', 'English: some', 'English: common', 'English: wide'],
  water: ['', 'Tap water OK', 'Tap: bottled preferred', 'Bottled water'],
};

// A meter of road segments: each filled one is a dark lane and an orange lane side by side.
function qgMeter(n, of, label) {
  return `<span class="qg-meter" role="img" aria-label="${esc(label)}">${Array.from(
    { length: of },
    (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`,
  ).join('')}</span>`;
}
// One row: the icon, a short title, a meter where there is a scale and the verdict, all on one
// line. The detail opens on tap, so the guide reads as a list of answers, not a wall of text.
function qgRow(key, ico, title, verdict, note = '', meter = '', extra = '') {
  const body = `${note ? `<p>${note}</p>` : ''}${extra}`;
  const top = `<span class="qg-ico">${icon(ico)}</span><span class="qg-main"><span class="qg-top"><h4>${esc(title)}</h4>${meter}</span>${verdict ? `<strong class="qg-verdict">${esc(verdict)}</strong>` : ''}</span>`;
  return body
    ? `<details class="qg-row" id="qg-${key}"><summary>${top}${icon('down')}</summary><div class="qg-more">${body}</div></details>`
    : `<div class="qg-row" id="qg-${key}">${top}</div>`;
}
const qgList = (xs) =>
  xs?.length ? `<ul class="qg-list">${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';

// A second paragraph inside a row, for the city page's own note on the same topic.
const qgMore = (t) => (t ? `<p>${esc(t)}</p>` : '');

// The city's own places that are about the view, best ranked first.
function qgViewPlaces(c) {
  return c.items
    .map((x) => P[x.id])
    .filter((p) => p && (p.experienceTypes || []).includes('Viewpoint'))
    .sort(
      (a, b) =>
        (popularityRank(a) ?? 999) - (popularityRank(b) ?? 999) ||
        (a.priority || 9) - (b.priority || 9),
    )
    .slice(0, 5);
}

// Four stamps under the glance tiles; each opens its row in the Practical tab.
function guideStamps(c) {
  const g = c.guide || {},
    k = c.countryGuide || {},
    st = [
      ['transit', 'train', g.transit?.[0]],
      ['watch', 'shield', g.watch?.[0] ?? k.watch?.[0]],
      ['english', 'chat', k.english?.[0]],
      ['water', 'drop', k.water?.[0]],
    ].filter(([, , n]) => n);
  if (!st.length) return '';
  return `<section class="qg-stamps" aria-label="${esc(c.name)} at a glance">${st
    .map(
      ([key, ico, n]) =>
        `<button type="button" class="qg-stamp qg-${key}-${n}" data-action="qg-jump" data-id="${c.id}" data-key="${key}">${icon(ico)}<span>${esc(QG_SHORT[key][n])}</span></button>`,
    )
    .join(
      '',
    )}<button type="button" class="qg-stamp qg-more" data-action="qg-jump" data-id="${c.id}" data-key="top"><span>Quick guide</span>${icon('arrow')}</button></section>`;
}

// Is it all said already? Most of the words of `text` are in `said`, and every number is.
function qgSaid(text, said) {
  const words = (t) =>
      plain(t || '')
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 3 || /\d/.test(w))
        .map((w) => w.slice(0, 5)),
    have = new Set(words(said)),
    all = [...new Set(words(text))],
    kept = all.filter((w) => have.has(w));
  return kept.length >= all.length * 0.6 && all.every((w) => !/\d/.test(w) || have.has(w));
}

// "Without a car": the transit verdict, its meter and the city's note on getting around.
function qgTransit(c) {
  const t = c.guide?.transit,
    drive = c.countryGuide?.drive;
  if (!t)
    return c.gettingAround
      ? qgRow('transit', 'train', 'Without a car', '', esc(c.gettingAround))
      : '';
  return qgRow(
    'transit',
    'train',
    'Without a car',
    QG.transit[t[0]],
    esc(t[1]) +
      (t[0] <= 2 && drive ? ` Traffic drives on the ${drive === 'L' ? 'left' : 'right'}.` : ''),
    qgMeter(t[0], 5, `Getting around without a car: ${t[0]} of 5`),
    // The card's own tip, below, often says the same as this note.
    c.around && qgSaid(c.gettingAround, `${t[1]} ${c.around.tip || ''}`)
      ? ''
      : qgMore(c.gettingAround),
  );
}

// The quick guide: the first tile of the Practical tab (src/practical.js). Topics that have a
// card of their own (money and tipping, getting around, eating, manners, emergency numbers) are
// said in that card, not here too.
function cityGuide(c) {
  const g = c.guide,
    k = c.countryGuide;
  if (!g && !k) return '';
  const gg = g || {},
    kk = k || {},
    views = qgViewPlaces(c),
    rows = [];
  const watch = gg.watch || kk.watch;
  // Getting there and around. A city with a Getting around card (src/around.js) carries the
  // "Without a car" row there instead, so it is said once.
  if (gg.transit && !c.around) rows.push(['around', qgTransit(c)]);
  // The city page's older practical notes now live in the guide, each beside its own topic.
  // A city with a Getting in card (src/arrive.js) shows it right under the guide instead.
  if (c.arrival && !c.arrive)
    rows.push(['around', qgRow('arrival', 'train', 'Arriving', '', esc(c.arrival))]);
  if (c.baseArea && !c.stayAreas)
    rows.push(['around', qgRow('base', 'pin', 'Where to stay', '', esc(c.baseArea))]);
  // Staying safe and well
  if (kk.advisory) {
    const gc = (kk.sources || []).find((x) => x.url.includes('travel.gc.ca'));
    rows.push([
      'well',
      qgRow(
        'advisory',
        'info',
        'Travel advice',
        QG.advisory[kk.advisory[0]],
        `Government of Canada: level ${kk.advisory[0]} of 4, as of ${esc(dateGB(new Date(kk.advisory[1] + 'T12:00:00Z'), { day: 'numeric', month: 'long', year: 'numeric' }))}. Advice can change overnight, and some regions have their own level.${gc ? ' ' + external(gc.url, 'Read the current advice ↗') : ''}`,
        qgMeter(kk.advisory[0], 4, `Advice level ${kk.advisory[0]} of 4`),
      ),
    ]);
  }
  if (watch)
    rows.push([
      'well',
      qgRow(
        'watch',
        'shield',
        // A low crime rate must not read as "safe" where the advice is not to go.
        kk.advisory?.[0] >= 3 ? 'Street crime' : 'Safety',
        QG.watch[watch[0]],
        // A bare "Low." adds nothing to the verdict above it.
        /^(very )?low\.?$/i.test(watch[1]) ? '' : esc(watch[1]),
        qgMeter(watch[0], 3, `How much to watch your bag: ${watch[0]} of 3`),
      ),
    ]);
  if (kk.water)
    rows.push([
      'well',
      qgRow(
        'water',
        'drop',
        'Tap water',
        QG.water[kk.water[0]],
        esc(kk.water[1] || ''),
        qgMeter(4 - kk.water[0], 3, `Tap water: ${QG.water[kk.water[0]]}`),
      ),
    ]);
  if (kk.health || gg.health)
    rows.push([
      'well',
      qgRow(
        'health',
        'health',
        'Health',
        '',
        [gg.health, kk.health]
          .filter(Boolean)
          .map((x) => esc(x))
          .join(' '),
      ),
    ]);
  if (gg.pack?.length)
    rows.push(['well', qgRow('pack', 'bag', 'What to pack', '', '', '', qgList(gg.pack))]);
  // Fitting in
  if (kk.english)
    rows.push([
      'in',
      qgRow(
        'english',
        'chat',
        'English',
        QG.english[kk.english[0]],
        esc(gg.english || kk.english[1]),
        qgMeter(kk.english[0], 4, `English: ${kk.english[0]} of 4`),
        c.say?.length
          ? `<button class="btn light small" data-action="say" data-id="${c.id}">${icon('chat')} Say it in ${esc(c.say[0].name)}</button>`
          : '',
      ),
    ]);
  // Cash or card, cash a day and tipping are in the Money card (src/money.js).
  const rules = [...(gg.rules || []), ...(kk.rules || [])];
  if (rules.length)
    rows.push(['in', qgRow('rules', 'sign', 'Local rules', '', '', '', qgList(rules))]);
  // Dress is in the Local manners card where a city has one (src/manners.js).
  if (kk.dress && !c.manners)
    rows.push([
      'in',
      qgRow('dress', 'hand', 'Manners', '', esc(kk.dress || ''), '', etJump(c) || ''),
    ]);
  // Seeing
  if (gg.views || views.length)
    rows.push([
      'see',
      qgRow(
        'views',
        'eye',
        'Views',
        '',
        esc(gg.views || ''),
        '',
        views.length
          ? `<div class="qg-places">${views.map((p) => `<button type="button" class="qg-place" data-action="place" data-id="${p.id}">${icon('pin')}${esc(p.name)}</button>`).join('')}</div>`
          : '',
      ),
    ]);
  if (gg.wildlife) rows.push(['see', qgRow('wildlife', 'paw', 'Wildlife', '', esc(gg.wildlife))]);
  // What to eat sits in How eating works where a city has it (src/food.js).
  if (c.foodTip && !c.food)
    rows.push(['taste', qgRow('food', 'food', 'What to eat', '', esc(c.foodTip))]);
  if (c.buyTip) rows.push(['taste', qgRow('buy', 'bag', 'To bring home', '', esc(c.buyTip))]);
  const groups = [
    ['around', 'Getting around'],
    ['well', 'Staying safe and well'],
    ['in', 'Fitting in'],
    ['see', 'What you will see'],
    ['taste', 'Eating and shopping'],
  ];
  const tags = [
    // Sockets are drawn in Phone and power (src/connect.js) wherever that card shows them.
    kk.plugs && !(c.connect && cnHome().country !== c.country) && ['plug', 'Plugs', kk.plugs],
    // Emergency numbers are call buttons in "Something wrong?" (src/help.js). The side of the
    // road is drawn in Driving here (src/drive.js) wherever that card shows.
    kk.drive &&
      !(c.drive && typeof dvHome === 'function' && c.country !== dvHome()) && [
        'car',
        'Driving',
        kk.drive === 'L' ? 'On the left' : 'On the right',
      ],
  ].filter(Boolean);
  const srcs = [...(gg.sources || []), ...(kk.sources || [])];
  return `<section class="quickguide" id="city-guide"><header class="qg-head"><div><span class="eyebrow">Before you go</span><h3>${esc(c.name)} in a minute</h3></div><span class="qg-stub">${esc(c.country)}</span></header>${tags.length ? `<div class="qg-tags">${tags.map(([i, t, v]) => `<span class="qg-tag">${icon(i)}<small>${t}</small><b>${esc(v)}</b></span>`).join('')}</div>` : ''}<div class="qg-body">${groups
    .map(([gk, gt]) => {
      const rs = rows.filter(([x]) => x === gk).map(([, h]) => h);
      return rs.length
        ? `<div class="qg-group"><h4 class="qg-gh">${gt}</h4>${rs.join('')}</div>`
        : '';
    })
    .join(
      '',
    )}</div><footer class="qg-foot"><p>${gg.checked || kk.checked ? `Checked ${esc(gg.checked || kk.checked)}. ` : ''}Rules change: check before you go.</p>${srcs.length ? `<p class="qg-src">${srcs.map((s) => external(s.url, esc(s.title) + ' ↗')).join(' · ')}</p>` : ''}</footer></section>`;
}

// Stamp taps land on their row in the Practical tab, with a short highlight.
let qgJump = '';
function qgJumpTo(id, key) {
  qgJump = key;
  const target = '#/city/' + id + '?tab=arrival';
  if (location.hash === target) qgAfterRender();
  else location.hash = target;
}
function qgAfterRender() {
  if (!qgJump) return;
  const key = qgJump;
  qgJump = '';
  requestAnimationFrame(() => {
    // A Where to stay area (ws-<city>-<i>) is opened by its own id (src/solo.js).
    const el =
      key === 'top'
        ? $('#city-guide')
        : $('#qg-' + key) || (/^ws-[\w-]+$/.test(key) && $('#' + key)) || $('#city-guide');
    if (!el) return;
    // The row may sit inside a folded tile of the Practical board (src/practical.js).
    prOpenFor(el);
    if (el.tagName === 'DETAILS') el.open = true;
    el.scrollIntoView({ block: key === 'top' ? 'start' : 'center', behavior: 'instant' });
    if (key !== 'top') {
      el.classList.remove('qg-flash');
      void el.offsetWidth;
      el.classList.add('qg-flash');
    }
  });
}
