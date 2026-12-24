// With kids: the worries that make family trips feel hard. Surveys of parents put keeping kids
// busy and happy first (Talker Research for Welch's, 2,000 US parents, Nov 2024: 64%; AA Travel
// Insurance NZ, 2026: 37%, with 67% calling family travel stressful), then meltdowns (46%),
// finding toilets (43%), a child getting sick, and bags and gear. What helps: snacks (83%),
// flexibility, fewer things a day. Getting around with a pram or tired legs has its own card
// (the tired legs card, key 'legs'); feeling unwell and emergency numbers live in Something wrong? (src/help.js).
//
// One card on the Practical tab, mostly pictures:
// - How welcome kids are in the country (three small faces) and one line on why.
// - Three facts: what kids eat there, loos and changing, child fares (only where well known).
// - Good with kids here: the city's own sights kids enjoy, as photo tiles.
// - Find near you: playground, pool, zoo or aquarium as map searches.
// - Kids along? Sets the trip's kids (Trip settings has it too): lighter days in the plan, a
//   Kids' papers row in Ready to go, and a few kid things in the packing list.
// - If you get split up: three habits, and the Something wrong? card.
//
// Data: data/kids.json countries{name:{wel 1-3, note, eat, loo, fare?}}, places{cityId:[ids]};
// build.mjs merges them into c.kids {wel, note, eat, loo, fare?, places}.

const KD_CHECKED = 'Dec 2026';
const KD_WEL = [
  '',
  ['Bring what little ones need', 'Bring what they need'],
  ['Fine with a little planning', 'Fine with planning'],
  ['Kids welcome almost everywhere', 'Kids welcome'],
];
// Map searches near the city; nothing is sold here.
const KD_FIND = [
  ['star', 'Playground', 'playground'],
  ['drop', 'Pool', 'family swimming pool'],
  ['paw', 'Zoo or aquarium', 'zoo or aquarium'],
];
const KD_APART = [
  ['camera', 'A photo of them each morning, clothes and all'],
  ['phone', 'Your number on them: a wristband or a pocket card'],
  ['pin', 'A meeting spot at every big place'],
];

// Three small faces, as many full as kids are easy there.
function kdFaces(n) {
  return `<span class="kd-faces" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
}

function kdSetHtml(c) {
  if (!S.trip.includes(c.id)) return '';
  const b = (v, label) =>
    `<button type="button" class="kd-set" data-action="kd-set" data-v="${v}" aria-pressed="${S.kids === v}">${label}</button>`;
  return `<div class="kd-along" role="group" aria-label="Kids on this trip"><span>${icon('calendar')}Kids along?</span>${b('small', 'Under 6')}${b('big', '6 to 12')}</div>`;
}

function kidsHtml(c, legs) {
  const k = c.kids;
  if (!k) return '';
  const pics = (k.places || [])
    .map((id) => P[id])
    .filter(Boolean)
    .slice(0, 4);
  const facts = [
    ['food', 'Food', k.eat],
    ['drop', 'Loos', k.loo],
    k.fare && ['train', 'Fares', k.fare],
  ]
    .filter(Boolean)
    .map(
      ([ico, t, v]) =>
        `<li><span class="qg-ico">${icon(ico)}</span><span><small>${t}</small>${esc(v)}</span></li>`,
    )
    .join('');
  const tiles = pics.length
    ? `<h4 class="mv-sub">Good with kids here</h4><ul class="so-pics kd-pics">${pics
        .map(
          (p) =>
            `<li><button type="button" class="so-pic" data-action="place" data-id="${p.id}"><span class="so-ph">${visualTag(p.id, '', true, true)}</span><b>${esc(p.name)}</b></button></li>`,
        )
        .join('')}</ul>`
    : '';
  const q = (w) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${w} ${c.name} ${c.country}`)}`;
  const find = KD_FIND.map(
    ([ico, label, w]) =>
      `<a class="so-meet" href="${esc(q(w))}" target="_blank" rel="noopener noreferrer">${icon(ico)}<span>${esc(label)}</span></a>`,
  ).join('');
  const apart = `<details class="kd-apart"><summary>${icon('friends')}<span>If you get split up</span>${icon('down')}</summary><ul>${KD_APART.map(([ico, t]) => `<li>${icon(ico)}<span>${esc(t)}</span></li>`).join('')}</ul><div class="fd-actions"><button type="button" class="btn small light" data-action="help" data-id="${c.id}">${icon('shield')} Something wrong?</button></div></details>`;
  return `<section class="kidscard" id="qg-kids" aria-labelledby="kd-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('kids')}</span><div><h3 id="kd-h-${c.id}">With kids</h3><p>Little ones along</p></div></header><p class="so-eat kd-wel kd-n${k.wel}">${kdFaces(k.wel)}<span class="so-eat-t"><b>${esc(KD_WEL[k.wel][0])}</b><small>${esc(k.note)}</small></span></p><ul class="kd-facts">${facts}</ul>${kdSetHtml(c)}${tiles}<h4 class="mv-sub">Find near you</h4><div class="so-meets">${find}</div>${apart}${legs ? `<div class="fd-actions"><button type="button" class="btn small light" data-action="qg-jump" data-id="${c.id}" data-key="legs">${icon('walk')} Prams and steps</button></div>` : ''}<p class="mv-fine">Checked ${esc(KD_CHECKED)} · ${external('https://en.wikivoyage.org/wiki/Travelling_with_children', 'Wikivoyage ↗')}</p></section>`;
}

// Ready to go (src/ready.js): each child's papers, when kids are along.
function kdReadyRow() {
  if (!S.kids) return null;
  // Inside your own country there is no border to show a passport at.
  if (budgetOrigin() && S.trip.every((id) => C[id]?.country === enHome()))
    return {
      id: 'kids',
      ico: 'kids',
      title: 'Kids’ papers',
      short: 'Their health cards',
      more: `<p>No passports needed inside ${esc(enHome())}.</p><p>Flying with a child under 2 on your lap? Bring something with their birth date.</p>`,
    };
  return {
    id: 'kids',
    ico: 'kids',
    title: 'Kids’ papers',
    short: 'A passport for each child',
    more: `<p>Every child needs their own passport, even a baby.</p><p>One parent staying home? Bring a signed consent letter from them.</p><p>${external('https://travel.gc.ca/travelling/children/consent-letter', 'Consent letter, travel.gc.ca ↗')}</p>`,
  };
}

// The packing list (src/pack.js): a few things that calm the hard moments.
function kdPackRows() {
  if (!S.kids) return [];
  return [
    { id: 'kd-snacks', ico: 'food', title: 'Snacks that don’t squash or spill', why: [] },
    { id: 'kd-change', ico: 'shirt', title: 'Wipes and a spare set of clothes in reach', why: [] },
    { id: 'kd-new', ico: 'star', title: 'One small new toy or book for the plane', why: [] },
  ];
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="kd-set"]');
  if (!b) return;
  S.kids = S.kids === b.dataset.v ? '' : b.dataset.v;
  persist();
  for (const x of $$('.kd-set')) x.setAttribute('aria-pressed', String(S.kids === x.dataset.v));
  toast(S.kids ? 'Lighter days in your plan, made for kids.' : 'Days back to your usual pace.');
});
