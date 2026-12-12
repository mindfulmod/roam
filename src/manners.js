// Local manners: the worry of being rude without knowing it. Most visitors who get it wrong never
// meant to: shoes on past the step, a call on a quiet train, bare shoulders at a temple door. So
// this card is pictures first: a few "do" and "don't" tiles per country, each a drawn icon with a
// stamp and a few words, then short step-by-step folds for the places where it matters most (at a
// shrine, a mosque, an onsen, a church, in a home).
//
// - Practical tab: the card (id qg-manners), after Fair prices.
// - Place sheet: a holy place, an onsen or a bathhouse gets its "How to visit" steps inline, from
//   the country's fold that fits the place (a Bhutan monastery reads as a temple, a Greek one as a
//   church), so the steps are there at the gate.
//   A famous sight with its own rules (no photos in the Sistine Chapel, bow at Gobyōbashi, shoes
//   off in Nijō's palace) shows them first, with what to wear or bring as small chips.
// - Today: on a day with a holy place or an onsen, one "Wear today" line in the morning.
// - The quick guide's Manners row jumps to the card.
//
// Data: data/manners.json countries{name:{do:[[icon, title, tell]], dont:[...], at?:{kind:[steps]},
// wear?:{kind:[wear]}, sources?}}, cities{id:{do?, dont?}} put ahead of the country's tiles, and
// places{id:{w:[[icon, title, tell]], k?: kind, wear?: [wear], src?}}. build.mjs merges the
// country and city into c.manners (CITY_DETAIL, so the offline trip copy keeps it) and puts a
// place's own entry on p.et (k "none": not a kind its name suggests, like a pagoda viewpoint).

const ET_CHECKED = 'Dec 2026';
// Each fold: its icon and title.
const ET_AT = {
  shrine: ['torii', 'At a shrine'],
  temple: ['temple', 'At a temple'],
  mosque: ['dome', 'At a mosque'],
  church: ['dome', 'At a church'],
  gurdwara: ['temple', 'At a gurdwara'],
  wall: ['pin', 'At the Western Wall'],
  onsen: ['onsen', 'At an onsen'],
  bath: ['onsen', 'At a bathhouse'],
  sauna: ['onsen', 'In a sauna'],
  home: ['home', 'In someone’s home'],
  village: ['home', 'In a village'],
  marae: ['home', 'On a marae'],
};
// Which fold a place calls for, by its names. A place can match more than one (a monastery);
// the first its country has a fold for wins.
const ET_KINDS = [
  ['onsen', /onsen|hot spring|温泉/],
  ['bath', /hammam|hamam|thermal bath|bathhouse|fürdő/],
  ['sauna', /sauna/],
  ['wall', /western wall|kotel/],
  ['gurdwara', /gurdwara|harmandir|golden temple/],
  ['shrine', /shrine|jinja|taisha|jingu|jingū|神社|大社|神宮/],
  ['mosque', /mosque|masjid|camii|\bcami\b|džamija/],
  [
    'church',
    /church|cathedral|basilica|chapel|monaster|abbey|duomo|sagrada|kirche|église|iglesia|catedral|chiesa|lavra|sobor/,
  ],
  [
    'temple',
    /temple|\bwat\b|pagoda|stupa|-ji\b|\bdera\b|dzong|kovil|mandir|vihara|gompa|lhakhang|taktsang|monaster|chedi|\bpura\b|candi|borobudur|angkor|寺/,
  ],
];
// What to wear or bring, as a chip each. A country can say its own per kind (Japan: no shoulder
// rule, but shoes come off and a coin goes in the box); otherwise these.
const ET_WEAR = {
  cover: ['shirt', 'Shoulders and knees covered'],
  long: ['shirt', 'Long, loose clothes'],
  scarf: ['shirt', 'A scarf for your hair'],
  shoes: ['shoe', 'Shoes that slip off'],
  socks: ['shoe', 'Easy shoes, clean socks'],
  coins: ['coin', 'A few coins to offer'],
  towel: ['onsen', 'A small towel'],
};
const ET_WEAR_KIND = {
  shrine: ['cover'],
  temple: ['cover', 'shoes'],
  mosque: ['long', 'scarf', 'shoes'],
  church: ['cover'],
  gurdwara: ['scarf', 'shoes'],
  wall: ['cover'],
  onsen: ['towel'],
  bath: ['towel'],
};
const ET_HOLY = new Set(['shrine', 'mosque', 'church', 'temple', 'gurdwara', 'wall']);

function etKind(p, c) {
  const at = c?.manners?.at;
  if (!at) return '';
  if (p.et?.k === 'none') return '';
  if (p.et?.k && at[p.et.k]) return p.et.k;
  const t = `${p.name} ${p.wiki || ''} ${p.local?.name || ''}`.toLowerCase(),
    holy = (p.experienceTypes || []).includes('Spiritual');
  for (const [k, re] of ET_KINDS) if (at[k] && (holy || !ET_HOLY.has(k)) && re.test(t)) return k;
  return '';
}

function etTile(side, [ico, title, tell], i) {
  const no = side === 'dont';
  return `<li class="et-t et-${side}${i ? '' : ' et-first'}"><span class="et-pic" aria-hidden="true">${icon(ico)}<i class="et-mark">${icon(no ? 'ban' : 'check')}</i></span><span class="et-stamp">${no ? 'Don’t' : 'Do'}</span><b>${esc(title)}</b>${tell ? `<small>${esc(tell)}</small>` : ''}</li>`;
}

function etSteps(steps) {
  return `<ol class="fr-steps et-steps">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
}

function etFold(c, k, steps, open = false) {
  const [ico, title] = ET_AT[k] || ['pin', k];
  return `<details class="help-fold et-at" id="et-${k}-${c.id}"${open ? ' open' : ''}><summary>${icon(ico)}<span>${esc(title)}</span>${icon('down')}</summary><div class="help-body">${etSteps(steps)}</div></details>`;
}

// The city's card on the Practical tab.
function mannersHtml(c) {
  const m = c.manners;
  if (!m) return '';
  const tiles = [
    ...m.do.map((x, i) => etTile('do', x, i)),
    ...m.dont.map((x, i) => etTile('dont', x, i)),
  ];
  const folds = Object.entries(m.at || {})
    .map(([k, steps]) => etFold(c, k, steps))
    .join('');
  const gac = (c.countryGuide?.sources || []).find((s) => /travel\.gc\.ca/.test(s.url));
  const srcs = [
    ...(m.sources || []),
    gac && { title: 'Government of Canada: laws and culture', url: gac.url + '#laws' },
  ].filter(Boolean);
  return `<section class="etcard" id="qg-manners" aria-labelledby="et-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('hand')}</span><div><h3 id="et-h-${c.id}">Local manners</h3><p>Small things people notice</p></div></header><ul class="et-tiles">${tiles.join('')}</ul>${folds ? `<h4 class="mv-sub">Where it matters most</h4>${folds}` : ''}${c.countryGuide?.dress ? `<div class="mv-tip et-dress">${icon('shirt')}<div>${foldText(c.countryGuide.dress)}</div></div>` : ''}<p class="mv-fine">${[`Checked ${esc(ET_CHECKED)}`, ...srcs.map((s) => external(s.url, esc(s.title) + ' ↗'))].join(' · ')}</p></section>`;
}

// What a place asks you to wear or bring: its kind's list (the country's own, else the usual),
// plus the place's own. Long clothes say more than covered shoulders; socks more than shoes.
function etWear(p, c) {
  const k = etKind(p, c),
    w = new Set([
      ...((k && (c.manners.wear?.[k] ?? ET_WEAR_KIND[k])) || []),
      ...(p.et?.wear || []),
    ]);
  if (w.has('long')) w.delete('cover');
  if (w.has('socks')) w.delete('shoes');
  return Object.keys(ET_WEAR).filter((x) => w.has(x));
}
function etChips(wear) {
  return wear
    .map((x) => `<span class="et-chip">${icon(ET_WEAR[x][0])}${esc(ET_WEAR[x][1])}</span>`)
    .join('');
}

// Place sheet: this sight's own rules and what to wear, then the steps for its kind, at the gate.
function etPlaceHtml(p, c) {
  const k = etKind(p, c),
    w = p.et?.w || [],
    wear = c?.manners ? etWear(p, c) : [];
  const here =
    w.length || wear.length
      ? `<section class="et-here" aria-label="Visiting here">${w.length ? `<ul class="et-lines">${w.map(([ico, title, tell]) => `<li><span class="et-pic" aria-hidden="true">${icon(ico)}</span><span><b>${esc(title)}</b><small>${esc(tell)}</small></span></li>`).join('')}</ul>` : ''}${wear.length ? `<p class="et-wear"><span class="et-wear-h">Wear or bring</span>${etChips(wear)}</p>` : ''}${p.et?.src ? `<p class="et-src">${external(p.et.src, `Rules: ${esc(new URL(p.et.src).hostname.replace(/^www\./, ''))} ↗`)}</p>` : ''}</section>`
      : '';
  if (!k) return here;
  const [ico, title] = ET_AT[k];
  return `${here}<details class="et-place"><summary>${icon(ico)}<span><small>How to visit</small><b>${esc(title)}</b></span>${icon('down')}</summary>${etSteps(c.manners.at[k])}</details>`;
}

// Today: what to wear or bring for today's holy places and baths, in one line, so it is on before
// leaving the stay. The place names say why; tapping opens the first one.
function etTodayHtml(here, d) {
  if (d?.to || !here?.manners) return '';
  const list = (d?.items || []).map((x) => P[x.id] || x).filter((p) => p && etWear(p, here).length);
  if (!list.length) return '';
  const wear = etWear({ name: '', et: { wear: list.flatMap((p) => etWear(p, here)) } }, here),
    names = list.slice(0, 2).map((p) => esc(p.name));
  return `<button type="button" class="rd-line et-today" data-action="place" data-id="${esc(list[0].id)}">${icon('shirt')}<span><b>Wear today</b><span class="et-wear">${etChips(wear)}</span><small>For ${names.join(', ')}${list.length > 2 ? ` +${list.length - 2}` : ''}</small></span></button>`;
}

// Quick guide: the Manners row's way to the card.
function etJump(c) {
  const m = c.manners;
  if (!m) return '';
  return `<button class="btn light small" data-action="qg-jump" data-id="${c.id}" data-key="manners">${icon('hand')} Do and don’t (${m.do.length + m.dont.length})</button>`;
}
