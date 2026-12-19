// If the ground shakes: earthquakes, tsunamis and volcanoes worry people going to Japan, Taiwan,
// New Zealand, Chile, Mexico, Indonesia and more, often more than the odds warrant. Knowing the
// three moves, what the phone will do and where high ground is turns a fear into a plan. Said
// calmly, once, without daily reminders.
//
// - Practical tab (Help and going home): "If the ground shakes" (id qg-quake), only where quakes,
//   tsunamis or active volcanoes are part of the picture. How often it shakes there, Drop, Cover,
//   Hold on as three drawings, what to do after (shoes on, out of the way of walls and glass, go
//   high on the coast, volcano closures), how phones warn you there and a local app.
// - Ready to go: "If the ground shakes" for trips with strong-quake countries: turn on the phone's
//   emergency alerts, and the local app.
//
// Data: data/quake.json countries{name:{q 1-3, coast?, fire?, alert?, app? [name, url], note?,
// only? [city ids], skip? [city ids], cities? {id: changes}}}, built in as const QUAKE (small, so
// the trip's list works before city details load). `only` keeps the card to the cities where the
// risk is (the US West Coast, not New York; Mexico City, not Cancún); `cities` changes a few keys
// for one city (null removes one: no MyShake in Hawaii).

const QK = typeof QUAKE !== 'undefined' ? QUAKE : { countries: {}, sources: [] };
const QK_CHECKED = 'Dec 2026';
function qkInfo(c) {
  const x = c && QK.countries[c.country];
  if (!x || (x.only && !x.only.includes(c.id)) || x.skip?.includes(c.id)) return null;
  const o = x.cities?.[c.id];
  return o ? { ...x, ...o } : x;
}

const QK_LEVEL = [
  '',
  ['Felt now and then', 'In parts of the country'],
  ['Strong quakes happen', 'Rarely on any one trip'],
  ['Small shakes are common', 'Buildings are made for them'],
];
const qkSvg = (body) =>
  `<svg class="qk-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const QK_STEPS = [
  [
    qkSvg(
      '<circle cx="22" cy="11" r="4"/><path d="M22 16c-2 6-5 9-5 14h10l5 8M17 30l-5 8"/><path d="M6 42h36" class="qk-acc"/>',
    ),
    'Drop',
    'Down on hands and knees',
  ],
  [
    qkSvg(
      '<path d="M5 17h38M9 17v25M39 17v25" class="qk-acc"/><circle cx="20" cy="26" r="3.5"/><path d="M20 30c-1 3-3 6-2 10h12"/>',
    ),
    'Cover',
    'Under a table, or arms over your head',
  ],
  [
    qkSvg(
      '<path d="M5 12h38M33 12v30" class="qk-acc"/><path d="M12 28c6-2 13-3 21-3M12 33c6-1 13-2 21-2M12 28v5"/>',
    ),
    'Hold on',
    'Until the shaking stops',
  ],
];

function qkHtml(c) {
  const x = qkInfo(c);
  if (!x) return '';
  const [lt, ln] = QK_LEVEL[x.q];
  const dots = `<span class="qk-dots" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= x.q ? ' class="on"' : ''}></i>`).join('')}</span>`;
  const steps = QK_STEPS.map(
    ([pic, t, n]) => `<li class="qk-tile">${pic}<b>${esc(t)}</b><small>${esc(n)}</small></li>`,
  ).join('');
  const after = [
    ['shoe', 'Shoes on before you walk: there may be glass'],
    ['walk', 'Outside, keep clear of walls, glass and wires'],
    x.coast && ['wave', 'At the coast, a strong or long quake: go high now', 'qk-warn'],
    x.fire && ['peak', 'Near a volcano: follow closures and the local alert level'],
  ]
    .filter(Boolean)
    .map(
      ([ico, t, cls]) =>
        `<p class="qk-line${cls ? ` ${cls}` : ''}">${icon(ico)}<span>${esc(t)}</span></p>`,
    )
    .join('');
  const phone = `<p class="qk-line">${icon('phone')}<span>${esc(x.alert || 'Turn on emergency alerts in your phone’s settings')}</span></p>`;
  const app = x.app
    ? `<div class="fd-actions">${external(x.app[1], `${icon('download')} ${esc(x.app[0])} ↗`, 'btn small light')}</div>`
    : '';
  const src = c.entry?.src;
  return `<section class="qkcard" id="qg-quake" aria-labelledby="qk-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('shield')}</span><div><h3 id="qk-h-${c.id}">If the ground shakes</h3><p>Three moves, then calm steps</p></div></header><p class="qk-level">${dots}<span><b>${esc(lt)}</b><small>${esc(ln)}</small></span></p><ol class="qk-tiles">${steps}</ol><h4 class="mv-sub">After</h4>${after}${phone}${x.note ? `<p class="qk-line">${icon('info')}<span>${esc(x.note)}</span></p>` : ''}${app}<p class="mv-fine">${[`Checked ${esc(QK_CHECKED)}`, ...(QK.sources || []).map(([t, u]) => external(u, esc(t) + ' ↗')), src && external(src, 'travel.gc.ca ↗')].filter(Boolean).join(' · ')}</p></section>`;
}

function qkFact(c) {
  const x = qkInfo(c);
  return x ? prLines(QK_LEVEL[x.q][0], 'Drop, cover, hold on') : '';
}

// --------------------------------------------------------------------------- Ready to go
// Countries on the trip where strong quakes happen, each once, with the first city there.
function qkTrip() {
  const seen = new Map();
  for (const id of S.trip) {
    const c = C[id],
      x = qkInfo(c);
    if (x && x.q >= 2 && !seen.has(c.country)) seen.set(c.country, c);
  }
  return [...seen.values()];
}

function qkReadyRow() {
  const all = qkTrip();
  if (!all.length) return null;
  const apps = all.filter((c) => qkInfo(c).app);
  const short = apps.length
    ? `${qkInfo(apps[0]).app[0]} app, and phone alerts on`
    : 'Turn on your phone’s emergency alerts';
  const more = `<ul class="ez-rows qk-ready">${all
    .map((c) => {
      const x = qkInfo(c);
      return `<li><span class="sl-rc"><b>${esc(c.country)}</b><small>${esc([QK_LEVEL[x.q][0], x.app && `${x.app[0]} app`].filter(Boolean).join(' · '))}</small></span><button class="inline-link" data-action="qg-jump" data-id="${c.id}" data-key="quake">What to do</button></li>`;
    })
    .join(
      '',
    )}</ul><p class="rm-tip">${icon('phone')}<span>Phone settings: turn emergency alerts on</span></p>`;
  return { id: 'quake', ico: 'shield', title: 'If the ground shakes', short, more };
}
