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
// - 13 to 17 is a teenager (S.kids 'teen'): the card, papers and packing change; see src/teens.js.
// - Under 2 is a baby (S.kids 'baby'): slow days, papers and an early vaccine to ask about, what to
//   ask airline and stay for, a baby bag. The rest is a sheet of its own (src/baby.js).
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
// With teenagers (src/teens.js): their own searches, and habits for an hour apart.
const KD_FIND_TEEN = [
  ['food', 'Food hall', 'food hall'],
  ['bag', 'Vintage shops', 'vintage clothes shop'],
  ['star', 'Arcade', 'games arcade'],
];
const KD_APART_TEEN = [
  ['pin', 'A place and a time to meet, set before you part'],
  ['phone', 'Phones charged, with data that works here'],
  ['home', 'A photo of the hotel’s address on theirs'],
];

// Three small faces, as many full as kids are easy there.
function kdFaces(n) {
  return `<span class="kd-faces" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
}

function kdSetHtml(c) {
  if (!S.trip.includes(c.id)) return '';
  const b = (v, label) =>
    `<button type="button" class="kd-set" data-action="kd-set" data-v="${v}" aria-pressed="${S.kids === v}">${label}</button>`;
  return `<div class="kd-along" role="group" aria-label="Kids on this trip"><span>${icon('calendar')}Kids along?</span>${b('baby', 'Under 2')}${b('small', '2 to 5')}${b('big', '6 to 12')}${b('teen', '13 to 17')}</div>`;
}

// The baby sheet, one tap away: `there` puts the city first.
const kdBabyBtn = (c, label, there = false) =>
  `<button type="button" class="btn small light" data-action="by-open" data-id="${c.id}"${there ? ' data-key="there"' : ''}>${icon('pram')} ${label}</button>`;
// What a baby changes at one place, '' where nothing is known.
const kdBabyNote = (p) => (S.kids === 'baby' && C[p?.cityId]?.kids?.baby?.places?.[p.id]) || '';
const kdCarrier = (p) =>
  S.kids === 'baby' && Boolean(C[p?.cityId]?.kids?.baby?.carrier?.includes(p.id));

function kidsHtml(c, legs) {
  const k = c.kids;
  if (!k) return '';
  const teen = S.kids === 'teen',
    pics = ((teen && k.teens) || k.places || [])
      .map((id) => P[id])
      .filter(Boolean)
      .slice(0, 4);
  const rides = teen && TEEN.rides[c.id];
  const facts = [
    ['food', 'Food', k.eat],
    !teen && ['drop', 'Loos', k.loo],
    (rides?.today || k.fare) && ['train', 'Fares', rides?.today || k.fare],
  ]
    .filter(Boolean)
    .map(
      ([ico, t, v]) =>
        `<li><span class="qg-ico">${icon(ico)}</span><span><small>${t}</small>${esc(v)}</span></li>`,
    )
    .join('');
  const tiles = pics.length
    ? `<h4 class="mv-sub">Good with ${teen ? 'teenagers' : 'kids'} here</h4><ul class="so-pics kd-pics">${pics
        .map(
          (p) =>
            `<li><button type="button" class="so-pic" data-action="place" data-id="${p.id}"><span class="so-ph">${visualTag(p.id, '', true, true)}</span><b>${esc(p.name)}</b></button></li>`,
        )
        .join('')}</ul>`
    : '';
  const q = (w) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${w} ${c.name} ${c.country}`)}`;
  const find = (teen ? KD_FIND_TEEN : KD_FIND)
    .map(
      ([ico, label, w]) =>
        `<a class="so-meet" href="${esc(q(w))}" target="_blank" rel="noopener noreferrer">${icon(ico)}<span>${esc(label)}</span></a>`,
    )
    .join('');
  const apart = `<details class="kd-apart"><summary>${icon('friends')}<span>If you get split up</span>${icon('down')}</summary><ul>${(teen ? KD_APART_TEEN : KD_APART).map(([ico, t]) => `<li>${icon(ico)}<span>${esc(t)}</span></li>`).join('')}</ul><div class="fd-actions"><button type="button" class="btn small light" data-action="help" data-id="${c.id}">${icon('shield')} Something wrong?</button></div></details>`;
  return `<section class="kidscard" id="qg-kids" aria-labelledby="kd-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('kids')}</span><div><h3 id="kd-h-${c.id}">With ${teen ? 'teenagers' : 'kids'}</h3><p>${teen ? '13 to 17' : 'Little ones along'}</p></div></header><p class="so-eat kd-wel kd-n${k.wel}">${kdFaces(k.wel)}<span class="so-eat-t"><b>${esc(KD_WEL[k.wel][0])}</b><small>${esc(k.note)}</small></span></p><ul class="kd-facts">${facts}</ul>${kdSetHtml(c)}${teen ? '' : `<div class="fd-actions">${kdBabyBtn(c, 'Bringing a baby?')}</div>`}${tiles}<h4 class="mv-sub">Find near you</h4><div class="so-meets">${find}</div>${apart}${legs && !teen ? `<div class="fd-actions"><button type="button" class="btn small light" data-action="qg-jump" data-id="${c.id}" data-key="legs">${icon('walk')} Prams and steps</button></div>` : ''}<p class="mv-fine">Checked ${esc(KD_CHECKED)} · ${external('https://en.wikivoyage.org/wiki/Travelling_with_children', 'Wikivoyage ↗')}</p></section>`;
}

// Ready to go (src/ready.js): each child's papers, when kids are along.
function kdReadyRow() {
  if (!S.kids) return null;
  if (S.kids === 'baby') return kdBabyPapers();
  // Inside your own country there is no border to show a passport at.
  if (budgetOrigin() && S.trip.every((id) => C[id]?.country === enHome()))
    return {
      id: 'kids',
      ico: 'kids',
      title: 'Kids’ papers',
      short: 'Their health cards',
      more: `<p>No passports needed inside ${esc(enHome())}.</p><p>Flying with a child under 2 on your lap? Bring something with their birth date.</p>`,
    };
  // Canada: from 16 it is an adult's passport, and a letter still helps up to 18 (canada.ca, travel.gc.ca).
  if (S.kids === 'teen')
    return {
      id: 'kids',
      ico: 'passport',
      title: 'Teenagers’ papers',
      short: 'A passport each, and any visa',
      more: `${enOurs() ? '<p>From 16 it is an adult passport, with their own form. Under 16, a parent applies.</p>' : '<p>Each needs their own passport.</p>'}<p>One parent staying home, or a friend along? Bring a signed consent letter${enOurs() ? ', until they are 19' : ''}.</p><p>${external('https://travel.gc.ca/travelling/children/consent-letter', 'Consent letter, travel.gc.ca ↗')}</p>`,
    };
  return {
    id: 'kids',
    ico: 'kids',
    title: 'Kids’ papers',
    short: 'A passport for each child',
    more: `<p>Every child needs their own passport, even a baby.</p><p>One parent staying home? Bring a signed consent letter from them.</p><p>${external('https://travel.gc.ca/travelling/children/consent-letter', 'Consent letter, travel.gc.ca ↗')}</p>`,
  };
}

const kdHome = () => budgetOrigin() && S.trip.every((id) => C[id]?.country === enHome());
// A baby's own passport, and how long one takes (canada.ca, Dec 2026).
function kdBabyPapers() {
  const ours = enOurs();
  if (kdHome())
    return {
      id: 'kids',
      ico: 'passport',
      title: 'Baby’s papers',
      short: 'Something with a birth date',
      more: '<p>No passport needed. The airline may ask to see that a baby on a lap is under 2.</p>',
    };
  return {
    id: 'kids',
    ico: 'passport',
    title: 'Baby’s passport',
    short: !ours
      ? 'Even a baby needs one'
      : lmClose()
        ? 'None yet? Go in person now'
        : 'Takes up to 4 weeks, plus mail',
    more: `${
      ours
        ? `<p>Every parent signs. Two photos of the baby.</p><p>${lmClose() ? 'Urgent service is ready by the end of the next business day, with proof that you travel.' : 'It takes 10 to 20 business days, plus the mail. Good for up to 5 years.'}</p>`
        : '<p>Every child needs their own, from birth.</p>'
    }<p>One parent staying home? Bring a signed consent letter from them.</p><p>${ours ? `${external('https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-passports/child-passport.html', 'Child passport, canada.ca ↗')} · ` : ''}${external('https://travel.gc.ca/travelling/children/consent-letter', 'Consent letter ↗')}</p>`,
  };
}
// Two more for a baby: the early vaccine to ask about, and what to ask airline and stay for.
function kdBabyRows() {
  if (S.kids !== 'baby') return [];
  const c = C[S.trip[0]],
    rows = [
      {
        id: 'askbaby',
        ico: 'cot',
        title: 'Ask ahead for the baby',
        short: gwLand() === null ? 'A bassinet on board, a cot in the room' : 'A cot in the room',
        more: `<p>Both are few, and asking is free. Ask the airline the day you book, and each stay again the week before.</p><p>${kdBabyBtn(c, 'Plane, stroller, taxis, sleep')}</p>`,
      },
    ];
  if (!kdHome())
    rows.unshift({
      id: 'babyjab',
      ico: 'health',
      title: 'Baby’s vaccines',
      short: lmLeft() !== null && lmLeft() < 35 ? 'Still worth a call' : 'Ask 6 weeks before',
      more: enOurs()
        ? `<p>From 6 months, Canada lets babies have a measles vaccine early when they travel where it is a concern. The two usual doses still follow after their first birthday.</p><p>Where that is changes. Ask your doctor or a travel clinic about your trip.</p><p>${external('https://travel.gc.ca/travelling/health-safety/travel-health-notices/504', 'Measles, travel.gc.ca ↗')}</p>`
        : '<p>Some can be given early to a baby who travels. Ask your doctor or a travel clinic about your trip.</p>',
    });
  return rows;
}

// The packing list (src/pack.js): a few things that calm the hard moments.
function kdPackRows() {
  if (!S.kids) return [];
  if (S.kids === 'baby')
    return [
      {
        id: 'kb-bag',
        ico: 'pram',
        title: 'In your hand bag: nappies for the way and a day more',
        why: [],
      },
      { id: 'kb-milk', ico: 'bottle', title: 'Milk, food and bottles for the whole way', why: [] },
      {
        id: 'kb-spare',
        ico: 'shirt',
        title: 'Two spare sets for the baby, one top for you',
        why: [],
      },
      { id: 'kb-carrier', ico: 'friends', title: 'A baby carrier, for stairs and queues', why: [] },
      { id: 'kb-sleep', ico: 'moon', title: 'What they sleep in at home', why: [] },
      {
        id: 'kb-plug',
        ico: 'plug',
        title: 'Bottle warmer or monitor: only if it says 100–240 V',
        why: [],
      },
    ];
  if (S.kids === 'teen')
    return [
      { id: 'kt-power', ico: 'plug', title: 'A power bank and a cable each', why: [] },
      {
        id: 'kt-card',
        ico: 'wallet',
        title: 'A bank card of their own that works abroad',
        why: [],
      },
    ];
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
  toast(
    S.kids === 'baby'
      ? 'Slow days in your plan, with a nap in between.'
      : S.kids === 'teen'
        ? 'Later starts, and one museum a day at most.'
        : S.kids
          ? 'Lighter days in your plan, made for kids.'
          : 'Days back to your usual pace.',
  );
});
