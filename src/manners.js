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
// - The quick guide's Manners row jumps to the card.
//
// Data: data/manners.json countries{name:{do:[[icon, title, tell]], dont:[...], at?:{kind:[steps]},
// sources?}}, cities{id:{do?, dont?}} put ahead of the country's tiles. build.mjs merges them into
// c.manners (CITY_DETAIL, so the offline trip copy keeps it).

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
const ET_HOLY = new Set(['shrine', 'mosque', 'church', 'temple', 'gurdwara', 'wall']);

function etKind(p, c) {
  const at = c?.manners?.at;
  if (!at) return '';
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

// Place sheet: the steps for this kind of place, at the gate.
function etPlaceHtml(p, c) {
  const k = etKind(p, c);
  if (!k) return '';
  const [ico, title] = ET_AT[k];
  return `<details class="et-place"><summary>${icon(ico)}<span><small>How to visit</small><b>${esc(title)}</b></span>${icon('down')}</summary>${etSteps(c.manners.at[k])}</details>`;
}

// Quick guide: the Manners row's way to the card.
function etJump(c) {
  const m = c.manners;
  if (!m) return '';
  return `<button class="btn light small" data-action="qg-jump" data-id="${c.id}" data-key="manners">${icon('hand')} Do and don’t (${m.do.length + m.dont.length})</button>`;
}
