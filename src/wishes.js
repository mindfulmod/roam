// Plain wishes that are not a place, a month or a budget: "beach with kids", "honeymoon", "ski
// trip", "Christmas markets". searchAsk (src/choose.js) reads them from the home search, and
// Help me choose then picks from the places that suit, still by month, budget and distance.
//
// An idea is a list written by hand, or a feel ("wine", "hot springs") that cities are already
// tagged with. `plan` ideas say who is going, so with a country they still mean its ready week.
const IDEAS = {
  kids: {
    label: 'With kids',
    why: 'Easy with kids',
    plan: true,
    words: [
      'family friendly',
      'family',
      'families',
      'kids',
      'kid',
      'children',
      'child',
      'toddler',
      'toddlers',
      'baby',
      'infant',
      'newborn',
    ],
    ids: 'copenhagen orlando san-diego singapore barcelona lisbon rome london vancouver sydney honolulu maui bali phuket koh-samui punta-cana san-juan rhodes chania lagos palma tenerife la-fortuna manuel-antonio dubai gold-coast cairns playa-del-carmen paphos interlaken munich amsterdam osaka nara cape-town',
  },
  couple: {
    label: 'For two',
    why: 'Lovely for two',
    plan: true,
    words: [
      'honeymoon',
      'romantic',
      'romance',
      'anniversary',
      'couple',
      'couples',
      'valentines',
      'babymoon',
    ],
    ids: 'venice paris santorini bora-bora maldives ubud kyoto mauritius seychelles prague bruges lake-como florence udaipur cape-town amalfi seville zanzibar maui queenstown vienna hvar',
  },
  solo: {
    label: 'On my own',
    why: 'Easy on your own',
    plan: true,
    words: ['trip alone', 'alone', 'solo', 'by myself', 'on my own', 'single'],
    ids: 'tokyo lisbon copenhagen singapore taipei seoul dublin edinburgh reykjavik melbourne vancouver amsterdam chiang-mai hoi-an porto queenstown berlin kyoto montreal ljubljana',
  },
  friends: {
    label: 'With friends',
    why: 'Great with a group',
    plan: true,
    words: [
      'girls trip',
      'girls weekend',
      'guys trip',
      'lads trip',
      'bachelorette party',
      'bachelorette',
      'bachelor party',
      'bachelor',
      'hen party',
      'stag party',
      'stag do',
      'hen do',
      'group trip',
      'birthday',
    ],
    ids: 'barcelona lisbon las-vegas nashville miami new-orleans berlin krakow budapest mexico-city ibiza amsterdam dublin cancun bangkok split',
  },
  nomad: {
    label: 'Working away',
    why: 'Good cafés and long stays',
    words: ['digital nomad', 'digital nomads', 'remote work', 'working remotely', 'workation'],
    ids: 'lisbon chiang-mai ubud mexico-city medellin budapest tbilisi taipei split cape-town kuala-lumpur',
  },
  yoga: {
    label: 'Yoga and rest',
    why: 'Known for yoga and retreats',
    words: ['yoga retreat', 'yoga', 'wellness', 'retreat', 'meditation'],
    ids: 'rishikesh ubud koh-samui koh-phangan goa kandy la-fortuna tulum chiang-mai',
  },
  easy: {
    label: 'First big trip',
    why: 'Easy for a first trip',
    plan: true,
    words: ['first trip', 'first time', 'first big trip', 'easy', 'beginner', 'never travelled'],
    ids: 'london paris lisbon rome barcelona dublin amsterdam tokyo singapore copenhagen vancouver new-york sydney madrid edinburgh vienna',
  },
  parents: {
    label: 'With parents',
    why: 'Gentle days, good transport',
    plan: true,
    words: ['parents', 'grandparents', 'mom', 'mum', 'dad', 'seniors', 'elderly', 'older parents'],
    ids: 'vienna kyoto florence victoria salzburg copenhagen bath quebec-city lucerne singapore amsterdam bruges funchal honolulu seville',
  },
  reunion: {
    label: 'Family reunion',
    why: 'Room and easy days for all ages',
    plan: true,
    words: [
      'family reunion',
      'family gathering',
      'reunion',
      'big family',
      'whole family',
      'extended family',
      'multi generational',
      'multigenerational',
      'three generations',
    ],
    ids: 'puerto-vallarta punta-cana lagos palma honolulu orlando playa-del-carmen rhodes san-diego funchal phuket gold-coast tenerife seville',
  },
  chair: {
    label: 'With a wheelchair',
    why: 'Lifts at most stations, few hills',
    plan: true,
    words: [
      'wheelchair',
      'wheelchairs',
      'wheelchair user',
      'wheelchair friendly',
      'wheelchair accessible',
      'accessible',
      'step free',
      'disabled',
      'disability',
    ],
    // Every one of them has lifts at most stations or better in data/legs.json, and no steep hills.
    ids: 'barcelona singapore vienna copenhagen vancouver london washington-dc berlin tokyo munich amsterdam osaka taipei helsinki toronto',
  },
  train: {
    label: 'By train',
    why: 'Great by train',
    plan: true,
    words: ['by train', 'train trip', 'train', 'trains', 'rail'],
    ids: 'lucerne interlaken zermatt vienna paris kyoto florence amsterdam edinburgh milan prague salzburg tokyo barcelona',
  },
  road: {
    label: 'Road trip',
    why: 'A great road trip starts here',
    plan: true,
    words: ['road trip', 'roadtrip', 'driving', 'drive', 'campervan'],
    ids: 'queenstown reykjavik las-vegas inverness killarney cape-town banff springdale san-francisco lofoten seville catania hobart chania split flagstaff',
  },
  novisa: {
    label: 'No visa',
    why: 'No visa on a Canadian passport',
    words: ['no visa', 'visa free', 'without a visa', 'without visa'],
    lands: () => EASY_ENTRY,
  },
  christmas: {
    label: 'Christmas markets',
    why: 'Known for its Christmas market',
    month: 12,
    words: ['christmas markets', 'christmas market', 'christmas', 'xmas'],
    ids: 'strasbourg vienna nuremberg cologne prague colmar krakow budapest tallinn dresden munich brussels salzburg copenhagen zagreb riga',
  },
  newyear: {
    label: 'New Year',
    why: 'Big New Year’s Eve',
    month: 12,
    words: ['new years eve', 'new year s eve', 'new years', 'new year', 'nye'],
    ids: 'sydney edinburgh new-york rio-de-janeiro reykjavik london dubai berlin bangkok funchal hong-kong lisbon',
  },
  blossom: {
    label: 'Cherry blossom',
    why: 'Blossom, late March to early April',
    month: 4,
    words: ['cherry blossoms', 'cherry blossom', 'sakura', 'blossom'],
    ids: 'kyoto tokyo osaka nara yokohama nagoya kanazawa seoul gyeongju busan washington-dc',
  },
  ski: {
    label: 'Skiing',
    why: 'Lifts, lessons and easy runs',
    words: [
      'learn to ski',
      'learning to ski',
      'ski for the first time',
      'ski holiday',
      'ski vacation',
      'ski resorts',
      'ski resort',
      'ski week',
      'ski trip',
      'skiing',
      'ski',
      'snowboarding',
      'snowboard',
    ],
    ids: 'whistler banff chamonix mont-tremblant zermatt lake-tahoe almaty wanaka bariloche',
  },
  halal: {
    label: 'Halal food',
    why: 'Halal food is easy to find',
    words: ['muslim friendly', 'halal friendly', 'halal food', 'halal trip', 'halal'],
    // Countries where data/food.json has halal at its easiest.
    ids: 'istanbul kuala-lumpur dubai abu-dhabi marrakech singapore penang cairo cape-town delhi london berlin toronto jakarta fez antalya amsterdam langkawi',
  },
  veggie: {
    label: 'Vegan and veggie',
    why: 'Easy to eat vegan',
    words: ['vegan food', 'vegetarian food', 'vegan', 'vegetarian', 'veggie', 'plant based'],
    ids: 'berlin london taipei chiang-mai udaipur los-angeles portland ubud amsterdam singapore jaipur copenhagen warsaw lisbon',
  },
};
// "ski canada", "learn to ski in the alps", "aspen": a ski week in each town with lifts there, or an
// honest "not here yet" beside the ones there are.
const SW_WORD = new RegExp(` (?:${IDEAS.ski.words.join('|')}) `),
  SW_ELSE =
    / (furano|aspen|vail|breckenridge|park city|jackson hole|telluride|mammoth|big sky|courchevel|meribel|val thorens|val d isere|tignes|verbier|st moritz|davos|st anton|kitzbuhel|ischgl|cervinia|cortina|big white|sun peaks|revelstoke|fernie|blue mountain|collingwood) /;
function swAsk(q) {
  const t = ` ${q} `,
    gone = t.match(SW_ELSE)?.[1];
  if (!gone && !SW_WORD.test(t)) return null;
  const ask = searchAsk(
    gone ? `ski ${t.replace(SW_ELSE, ' ').replace(SW_WORD, ' ').trim()}`.trim() : q,
  );
  if (!ask || !ask.ideas.includes('ski')) return null;
  const land = ask.country || ask.area,
    towns = (land ? cnCities(land) : []).filter((c) => ideaFits(c, 'ski', ask.month));
  if (!gone && towns.length)
    return towns.slice(0, 5).map((c) => ({
      kind: 'soon',
      id: String(
        new URLSearchParams({
          c: c.id,
          d: ask.days || 7,
          s: 1,
          ...(ask.people && { p: ask.people }),
        }),
      ),
      pic: c.id,
      label: `Ski week in ${shortName(c)}`,
      sub: 'Ski days, lessons and an easy day, easy to change',
    }));
  const name = gone ? gone.replace(/\b[a-z]/g, (x) => x.toUpperCase()) : land;
  return [
    {
      ...askRow({ ...ask, country: '', area: '', ideas: ['ski'] }),
      ...(name && {
        label: gone ? `${name} isn’t here yet` : `No ski towns in ${name} here yet`,
        sub: 'See the ski towns we know',
      }),
    },
  ];
}
// "Wedding in Tuscany", "friend's wedding Italy": the towns there to sleep in. A bare "wedding" goes
// onto the trip there is (src/bigday.js).
function wgAsk(q) {
  const t = ` ${q} `;
  if (!LM_WED.test(t)) return null;
  const rest = t.replace(LM_WED, ' ').trim(),
    ask = rest && searchAsk(rest),
    land = ask && (ask.area || ask.country);
  // Nowhere said, and no trip yet: the places weddings go to.
  if (land || (!rest && !S.trip.length))
    return (land ? cnCities(land) : Object.keys(LM_WED_NEAR).map((id) => C[id]))
      .slice(0, 5)
      .map((c) => ({
        kind: 'soon',
        id: String(
          new URLSearchParams({
            c: c.id,
            d: (land && ask.days) || 5,
            g: 1,
            ...(land && ask.people && { p: ask.people }),
          }),
        ),
        pic: c.id,
        label: `A wedding near ${shortName(c)}`,
        sub: 'The days planned around it, easy to change',
      }));
  if (rest) return null;
  return [
    {
      kind: 'wed',
      id: '',
      pic: S.trip[0],
      label: 'Add a wedding to your trip',
      sub: rdListWords(S.trip.map((id) => shortName(C[id]))),
    },
  ];
}
// "Cruise from Barcelona May 8 7 nights", "7 night cruise from Rome", "Mediterranean cruise": the port
// it leaves from, a night there first (src/cruise.js). "Halong Bay cruise" is a boat trip, and stays one.
const CZ_WORDS = / (?:cruises?|cruise ships?)(?= )/g,
  CZ_LINES =
    / (?:msc|royal caribbean|norwegian|ncl|celebrity|princess|carnival|costa|holland america|disney|cunard|virgin voyages)(?= )/g,
  CZ_SEAS = [
    [
      / (?:western |eastern |southern |the )?(?:caribbean|bahamas|bermuda|mexico) /,
      ['miami', 'orlando', 'san-juan'],
    ],
    [/ alaskan? /, ['vancouver', 'seattle']],
    [/ (?:greek islands?|greece|aegean) /, ['athens']],
    [/ (?:norway|norwegian fjords|fjords?|baltic|scandinavia) /, ['copenhagen', 'stockholm']],
    [/ (?:western |eastern |the )?(?:mediterranean|med|europe) /, ['barcelona', 'rome', 'athens']],
  ];
function czAsk(q) {
  const t = ` ${q} `;
  if (!/ cruise/.test(t)) return null;
  // "For 2" with nothing else said is still two.
  const people = t.match(/ for (\d)(?= )/)?.[1],
    bare = / \d.* for \d | for \d.* \d/.test(t) ? t : t.replace(/ for \d(?= )/, ' '),
    words = bare.replace(CZ_LINES, ' ').replace(CZ_WORDS, ' ').replace(/ +/g, ' '),
    // "To Seward", "Barcelona to Rome": where it ends, once something else says where it starts.
    ends = Object.entries(COSTS.ports)
      .filter(([, p]) => p.c.length)
      .flatMap(([k, p]) => [
        [k, plain(p.n)],
        [k, plain(shortName(C[p.c[0]]))],
      ])
      .find(([, n]) => words.includes(` to ${n} `)),
    all = ends ? words.replace(` to ${ends[1]} `, ' ') : words,
    // "From Fort Lauderdale": a port by its own name, and the city its days are spent in.
    port = Object.entries(COSTS.ports).find(
      ([, p]) =>
        p.c.length &&
        all.includes(` from ${plain(p.n)} `) &&
        plain(p.n) !== plain(shortName(C[p.c[0]])),
    ),
    said = port
      ? all.replace(` ${plain(port[1].n)} `, ` ${plain(shortName(C[port[1].c[0]]))} `)
      : all,
    sea = CZ_SEAS.find(([re]) => re.test(said)),
    // "Caribbean cruise from Miami": the sea is only where to, once a city is named.
    past = sea ? said.replace(sea[0], ' ') : said,
    FROM = / (?:from|out of|leaving) /,
    // A week, unless a length was said.
    long = (x) => (/ (?:day|night|week)s? /.test(t) ? Math.max(3, Number(x.get('d')) || 8) : 8),
    seaOnly = sea && !(FROM.test(past) || lmAsk(past.trim())),
    rest = seaOnly ? said : past,
    end = (id) => ends && !COSTS.ports[ends[0]].c.includes(id),
    row = (id, x = {}) => ({
      kind: 'soon',
      id: String(
        new URLSearchParams({
          c: id,
          d: x.d || 8,
          z: port?.[0] || 1,
          ...(end(id) && { e: ends[0], t: COSTS.ports[ends[0]].c[0], td: 1 }),
          ...(x.on && { on: x.on }),
          ...(x.p && { p: x.p }),
        }),
      ),
      pic: id,
      label: `A cruise from ${port?.[1].n || shortName(C[id])}${end(id) ? ` to ${plain(COSTS.ports[ends[0]].n) === ends[1] ? COSTS.ports[ends[0]].n : shortName(C[COSTS.ports[ends[0]].c[0]])}` : ''}${x.on ? `, ${psDay(x.on)}` : ''}`,
      sub: 'Days planned around the ship',
    }),
    starts = new Set([
      ...CZ_SEAS.flatMap(([, l]) => l),
      ...Object.values(COSTS.ports).flatMap((p) => p.c),
    ]);
  if (seaOnly)
    return sea[1]
      .filter((id) => C[id])
      .map((id) => {
        // "Alaska cruise june 5 for 2": its day and who comes, if that is all that was said.
        const x = new URLSearchParams(lmAsk(`${plain(C[id].name)} ${past.trim()}`)?.id);
        return row(id, {
          d: x.get('on') && long(x),
          on: x.get('on'),
          p: x.get('p') || people,
        });
      });
  if (!rest.trim() && ends) return null;
  if (!rest.trim()) return ['barcelona', 'rome', 'athens'].map((id) => row(id));
  const from = FROM.test(rest) || Boolean(ends),
    plan = lmAsk(rest.replace(FROM, ' ').trim()),
    x = plan && new URLSearchParams(plan.id),
    id =
      x?.get('c') ||
      (from &&
        CITIES.find(
          (c) =>
            rest.trim().replace(/^.*?(?:from|out of|leaving) |^\d+ (?:day|night)s? /g, '') ===
            plain(shortName(c)),
        )?.id);
  return id && starts.has(id) && (from || x)
    ? [
        row(id, {
          ...(x && { d: long(x), on: x.get('on') }),
          p: x?.get('p') || people,
        }),
        { kind: 'city', id, label: C[id].name, sub: `City in ${C[id].country}` },
      ]
    : null;
}
// "usj", "tokyo disney", "theme parks in japan", "roller coasters": the parks (data/parks.json).
const FW_NICK = {
  'osaka-usj': /^(usj|universal (studios )?(japan|osaka))$/,
  'tokyo-disneyland': /^(tdl|tdr|(tokyo )?disney( land| resort)?|disney (tokyo|japan))$/,
  'tokyo-disneysea': /^(tds|tdr|(tokyo )?disney( sea| resort)?|disney (tokyo|japan))$/,
};
const FW_WORD = /\b((theme|amusement) parks?|roller ?coasters?|universal studios)\b/;
function fwAsk(q) {
  const all = Object.entries(COSTS.parks).flatMap(([c, l]) =>
      Object.keys(l).map((id) => [C[c], id]),
    ),
    row = ([c, id]) => ({ kind: 'place', id, label: P[id].name, sub: `Theme park in ${c.name}` });
  const nick = all.filter(([, id]) => FW_NICK[id]?.test(q));
  if (nick.length)
    return [
      ...nick,
      ...(q === 'disney'
        ? all.filter((x) => /disney|epcot|magic/.test(x[1]) && !nick.includes(x))
        : []),
    ]
      .map(row)
      .slice(0, 7);
  if (!FW_WORD.test(q)) return null;
  const where = q
      .replace(FW_WORD, ' ')
      .replace(/\b(in|near|the|best)\b/g, ' ')
      .replace(/ +/g, ' ')
      .trim(),
    uni = /universal/.test(q),
    hits = all.filter(
      ([c, id]) =>
        (!uni || /universal|usj/.test(id)) &&
        (!where || plain(`${c.name} ${c.country}`).includes(where)),
    );
  // For coasters, the parks with the big ones.
  const fast = /coaster/.test(q)
    ? [
        ...(!where || /japan|fuji/.test(where)
          ? [[C['fuji-five-lakes'], 'fuji-five-lakes-fuji-q-highland']]
          : []),
        ...hits.filter(([, id]) => /universal|usj/.test(id)),
      ]
    : [];
  return hits.length ? (fast.length ? fast : hits).map(row).slice(0, 7) : null;
}
// The kinds of trip whose name alone is no place and no plan yet ("sleeper trains", "work trip"), and
// "types of trip" itself: their page of drawings (src/kinds.js).
const KN_ALL = {
    kind: 'kinds',
    id: '',
    pic: 'queenstown',
    label: 'Every kind of trip',
    sub: 'Cruise, ski week, wedding, with a baby…',
  },
  KN_SAID = [
    [
      /^(?:(?:every |all |different )?(?:kinds?|types?|sorts?|ideas?) (?:of|for) (?:a )?(?:trips?|travel|holidays?|vacations?)|trip (?:ideas?|types?|kinds?))$/,
      KN_ALL,
    ],
    [
      /^(?:(?:the )?(?:sleeper|night|overnight|sleeping)(?: cars?)? trains?|sleepers?)(?: trips?)?(?: in europe| in asia)?$/,
      {
        id: 'sleeper',
        pic: 'vienna',
        label: 'Sleeper trains',
        sub: 'Fall asleep in one city, wake in the next',
      },
    ],
    [
      /^(?:a )?surprise (?:trips?|holidays?|vacations?|getaways?|weekends?)?(?: ?(?:for|with) .+)?$|^surprise (?:my|for) .+$/,
      {
        id: 'surprise',
        pic: 'paris',
        label: 'A surprise trip',
        sub: 'Planned in secret, opened from an envelope',
      },
    ],
    [
      /^(?:(?:a )?(?:family )?(?:trips?|holidays?|vacations?|travel(?:l?ing)?|where to go|places to go|ideas)? ?(?:with|for) )?(?:my |our |two |2 )*(?:teens?|teenagers?|teenaged? (?:kids?|children))$/,
      {
        id: 'teens',
        pic: 'london',
        label: 'A trip with teenagers',
        sub: 'Later starts, fewer museums, time apart',
      },
    ],
    [
      /^(?:a )?(?:work|business)(?: (?:trips?|travel))?$/,
      {
        id: 'work',
        pic: 'singapore',
        label: 'Work trip',
        sub: 'Evenings and free days around your hours',
      },
    ],
    [
      /^(?:a )?(?:long(?:er)? (?:trips?|travels?)|sabbatical|career break|months away|round the world)$/,
      {
        id: 'months',
        pic: 'cusco',
        label: 'Months away',
        sub: 'Fix the first weeks, decide the rest later',
      },
    ],
  ];
function knAsk(q) {
  const hit = KN_SAID.find(([re]) => re.test(q))?.[1];
  if (!hit) return null;
  const row = { ...KN_ALL, ...hit };
  // "Surprise trip" may also mean: pick one for me.
  return /^(?:a )?surprise \S+$/.test(q) ? [row, askRow(searchAsk('surprise me'))] : [row];
}
// Feels, by the words people use for them.
const IDEA_FEEL = {
  snow: ['snow', 'snowy'],
  'northern-lights': ['northern lights', 'aurora'],
  safari: ['great migration', 'game drives', 'game drive', 'safari', 'safaris', 'big five'],
  wildlife: ['wildlife', 'animals'],
  whales: ['whale watching', 'whales'],
  'hot-springs': ['hot springs', 'hot spring', 'onsen', 'thermal baths', 'spa'],
  wine: ['wine', 'wineries', 'wine tasting', 'vineyards'],
  beer: ['beer'],
  hiking: ['hiking', 'hike', 'hikes', 'trekking', 'walking'],
  diving: ['diving', 'scuba', 'snorkelling', 'snorkeling'],
  surf: ['surfing', 'surf'],
  temples: ['temples', 'temple'],
  castles: ['castles'],
  art: ['art'],
  museums: ['museums'],
  islands: ['island hopping'],
  festivals: ['festivals', 'festival', 'carnival'],
  adventure: ['adventure', 'adventures', 'adrenaline'],
  desert: ['desert'],
  jungle: ['jungle', 'rainforest'],
  lakes: ['lakes', 'lake'],
  volcanoes: ['volcanoes', 'volcano'],
  waterfalls: ['waterfalls'],
  stargazing: ['stargazing', 'stars'],
  'theme-parks': ['theme parks', 'theme park'],
  shopping: ['shopping'],
  nightlife: ['party', 'partying', 'clubbing'],
  'live-music': ['live music'],
};
// Where the snow is while the north has summer.
const SOUTH_SNOW = ['queenstown', 'wanaka', 'bariloche'];
const ideaLabel = (k) => IDEAS[k]?.label || feelLabel(k);
let ideaWords = null;
// Every phrase, longest first, so "christmas markets" is read before "christmas".
const ideaPhrases = () =>
  (ideaWords ??= [
    ...Object.entries(IDEAS).flatMap(([k, x]) => x.words.map((w) => [w, k])),
    ...Object.entries(IDEA_FEEL).flatMap(([k, l]) => l.map((w) => [w, k])),
  ].sort((a, b) => b[0].length - a[0].length));
// How well a city suits an idea in a month: 0 not at all, 1 yes, up to 2 when it is known for it.
function ideaFits(c, k, m) {
  const x = IDEAS[k];
  // Towns with lifts, in the months they run (data/ski.json).
  if (k === 'ski') return Number(Boolean(swOf(c)) && (!m || swOf(c).m.includes(m)));
  if (x)
    return x.lands
      ? Number(x.lands().includes(c.country))
      : Number(` ${x.ids} `.includes(` ${c.id} `));
  if (k === 'snow' && SOUTH_SNOW.includes(c.id)) return [6, 7, 8, 9].includes(m) ? 2 : 0;
  const at = (c.feel || []).indexOf(k);
  if (at < 0) return 0;
  const s = feelSeason(c, k);
  return m && s && !s.includes(m) ? 0.2 : 2 - Math.min(at, 5) / 5;
}

// ---------- Asking in plain words ----------
// "italy", "a week in italy", "somewhere warm in february, not expensive": a country, a month, a
// length, warm or cheap, in any order. Anything else left in the line and it is a name to look
// up, not an ask.
const ASK_COUNTRY = {
  usa: 'United States',
  us: 'United States',
  america: 'United States',
  uk: 'United Kingdom',
  england: 'United Kingdom',
  britain: 'United Kingdom',
  'great britain': 'United Kingdom',
  turkey: 'Türkiye',
  holland: 'Netherlands',
  korea: 'South Korea',
  uae: 'United Arab Emirates',
  'czech republic': 'Czechia',
  bosnia: 'Bosnia and Herzegovina',
};
const ASK_PEOPLE = new RegExp(
  ` (?:(?:for|group of|party of|family of) (\\d{1,2}|${ASK_NUM.slice(1).join('|')})(?: people| persons| adults| travell?ers| friends| of us)?|(\\d{1,2}|${ASK_NUM.slice(1).join('|')}) (?:people|persons|travell?ers|friends|of us))(?= (?!days?|nights?|weeks?|months?|dollars|cad|usd|euros?))`,
);
// Kenya, Tanzania, their parks and Zanzibar said together are one trip, not a choice between them:
// a safari, then the beach. "Safari and beach" with no place named means the same.
const ASK_SAFARI =
  / (kenya|tanzania|zanzibar|serengeti|ma?asai mara|nairobi|arusha|ngorongoro)(?= )/g;
const ASK_BUSH_BEACH =
  / (?:safari (?:(?:and|then|with|plus) )?(?:a |the )?beach(?:es)?|beach(?:es)? (?:(?:and|then|with|plus) )?(?:a |the )?safari) /;
function askSafari(t) {
  if (new Set(t.match(ASK_SAFARI)).size > 1)
    return t.replace(ASK_SAFARI, ' ').replace(/ safari /, ' ') + 'east africa ';
  const rest = t.replace(ASK_BUSH_BEACH, ' ');
  return rest !== t && !askAlias().some(([n]) => rest.includes(` ${n} `))
    ? `${rest}east africa `
    : t;
}
let askCountries = null;
// Countries with at least two cities here or a route of their own, and the regions there is a
// route for (src/routes.js), by the plain spelling of the name.
function countryNames() {
  if (askCountries) return askCountries;
  const n = {};
  for (const c of CITIES) n[c.country] = (n[c.country] || 0) + 1;
  return (askCountries = new Map(
    [...new Set([...Object.keys(n).filter((k) => n[k] > 1), ...Object.keys(ROUTES)])].map((k) => [
      plain(k),
      k,
    ]),
  ));
}
// "japan-and-south-korea" is both: the plan covers the two.
function countryOf(slug) {
  const t = plain(slug || ''),
    one = countryNames().get(t);
  if (one) return one;
  const two = t.split(' and ').map((x) => countryNames().get(x));
  return two.length === 2 && two[0] && two[1] && two[0] !== two[1] ? two.join(' and ') : undefined;
}
const askAlias = () => [
  ...countryNames(),
  ...Object.entries(ASK_COUNTRY),
  ...Object.entries(REGION_ALIAS).flatMap(([k, l]) => l.map((w) => [w, k])),
];
// Months a season means, north of the equator; south of it they turn round.
const ASK_SEASON = { spring: 5, summer: 7, autumn: 10, fall: 10, winter: 1 };
function searchAsk(q) {
  const out = {
    country: '',
    month: 0,
    days: 0,
    cap: 0,
    warm: false,
    cool: false,
    cheap: false,
    surprise: false,
    area: '',
    moods: [],
    ideas: [],
    people: 0,
  };
  // "With a 10 month old": a child along, not a trip of ten months.
  const aged = lmKids(` ${q} `);
  const along = aged.kids && (aged.kids === 'teen' || / olds? /.test(` ${q} `));
  let t = askSafari(along ? aged.rest : ` ${q} `),
    season = '';
  const take = (re, f) => {
    t = t.replace(re, (...m) => (f(...m), ' '));
  };
  if (along) out.ideas.push('kids');
  take(/ (?:surprise me|surprise|anywhere|no idea|i don t know|don t know|idk) /, () => {
    out.surprise = true;
  });
  // Places first: "New Zealand" before "new year", "Northern Ireland" before a season.
  const names = askAlias().sort((a, b) => b[0].length - a[0].length),
    named = [];
  for (const [n, k] of names)
    if (named.length < 2 && t.includes(` ${n} `)) {
      named.push([t.indexOf(` ${n} `), n, k]);
      t = t.replace(` ${n} `, '  ');
    }
  named.sort((a, b) => a[0] - b[0]);
  t = t.replace(/ +/g, ' ');
  take(
    / (?:not|isn t|nothing|without)(?: too| very| so)? (?:expensive|pricey) /,
    () => (out.cheap = true),
  );
  take(
    / (?:cheap|cheaper|cheaply|affordable|inexpensive|low cost|low budget|on a budget|budget) /g,
    () => (out.cheap = true),
  );
  take(
    / (?:under|below|less than|up to|max|for) (\d{3,5})(?: dollars| cad| usd| euros?)? /,
    (_, n) => {
      out.cap = Number(n);
    },
  );
  // "for ten people", "for 10", "a group of eight", "ten of us"; not "for 10 days".
  take(ASK_PEOPLE, (_, a, b) => {
    const w = a || b,
      n = Number(w) || ASK_NUM.indexOf(w) + 1;
    if (n > 1 && n <= 20) out.people = n;
  });
  const quiet = () => {
    if (!out.moods.includes('quiet')) out.moods.push('quiet');
  };
  take(
    / (?:(?:not|isn t|nothing|without)(?: too| very| so| the)? (?:crowded|crowds|busy|touristy|tourists)|(?:few|fewer|less|no|avoid|away from)(?: the)? (?:crowds|tourists|people)|off the beaten (?:path|track)|hidden gems?|uncrowded) /,
    quiet,
  );
  take(/ tropical /, () => {
    out.warm = true;
    out.moods.push('beach');
  });
  take(/ spring break /, () => {
    out.warm = true;
    out.month = 3;
    out.moods.push('beach');
  });
  take(/ (?:backpacking|backpacker|backpackers|gap year) /, () => {
    out.cheap = true;
    out.ideas.push('solo');
  });
  take(/ winter sun /, () => {
    out.warm = true;
    out.month = 1;
  });
  for (const [w, k] of ideaPhrases())
    if (out.ideas.length < 2 && !out.ideas.includes(k) && t.includes(` ${w} `)) {
      out.ideas.push(k);
      t = t.replace(` ${w} `, ' ');
    }
  take(
    / (?:(?:not|isn t|nothing)(?: too| very| so)? hot|cool|cooler|cold|mild|escape the heat) /g,
    () => (out.cool = true),
  );
  take(/ (?:warm|warmer|hot|sunny|sunshine) /g, () => (out.warm = true));
  // "Three months", "90 days", "12 weeks", "a gap year": the lengths a long route is written for.
  const long = (n) => {
    out.days = CN_LONG.map(([d]) => d).reduce((a, b) =>
      Math.abs(b - n) < Math.abs(a - n) ? b : a,
    );
  };
  take(new RegExp(` (\\d{1,2}|${ASK_NUM.slice(1).join('|')}) (weeks|months) `), (_, a, w) => {
    const n = (Number(a) || ASK_NUM.indexOf(a) + 1) * (w === 'months' ? 30 : 7);
    n < 25 ? (out.days = 14) : long(n);
  });
  take(/ fortnight /, () => (out.days = 14));
  take(/ (?:a|one|1) month /, () => long(30));
  take(/ (?:long )?weekend | short (?:trip|break) /, () => (out.days = 3));
  take(/ (?:a )?few days /, () => (out.days = 5));
  take(/ (?:a|one|1) week /, () => (out.days = 7));
  take(/ (\d{1,3}) (?:days?|nights?) /, (_, n) => {
    if (n >= 25) return long(n);
    out.days = CHOOSE_DAYS.map(([d]) => d).reduce((a, b) =>
      Math.abs(b - n) < Math.abs(a - n) ? b : a,
    );
  });
  const now = new Date().getMonth();
  take(/ (?:last minute|this month|next week|soon) /, (w) => {
    out.month = now + 1;
    out.soon = !w.includes('month');
  });
  take(/ next month /, () => (out.month = ((now + 1) % 12) + 1));
  MONTHS_LONG.forEach((name, i) =>
    take(
      new RegExp(` (?:${name.toLowerCase()}|${MONTHS[i].toLowerCase()}) `),
      () => (out.month = i + 1),
    ),
  );
  take(/ easter /, () => (out.month = 4));
  take(/ (spring|summer|autumn|fall|winter) /, (_, s) => (season = s));
  if (named.length) out.country = named[0][2];
  if (named.length > 1 && named[1][2] !== out.country) {
    // Two names: a pair with its own route, or two countries; else the smaller place is meant
    // ("Rockies, Canada").
    const pair =
      countryOf(named.map((x) => x[2]).join(' and ')) ||
      countryOf(
        named
          .map((x) => x[2])
          .reverse()
          .join(' and '),
      );
    if (pair && named.every((x) => !cnIsRegion(x[2]))) out.country = pair;
    else out.country = (named.find((x) => cnIsRegion(x[2])) || named[0])[2];
  }
  if (season) {
    const south = out.country && !cnPair(out.country) && cnCities(out.country)[0]?.lat < -10;
    out.month = ((ASK_SEASON[season] - 1 + (south ? 6 : 0)) % 12) + 1;
  }
  if (!out.month) out.month = out.ideas.map((k) => IDEAS[k]?.month).find(Boolean) || 0;
  for (const [k, words] of Object.entries(MOOD_SEARCH))
    for (const w of words)
      if (out.moods.length < 2 && !out.moods.includes(k) && t.includes(` ${w} `)) {
        out.moods.push(k);
        t = t.replace(` ${w} `, ' ');
      }
  const things = out.moods.length || out.ideas.some((k) => !IDEAS[k]?.plan);
  if (out.country && !cnPair(out.country) && cnIsRegion(out.country)) {
    // "cheap city break in Europe": picks, kept to that part of the world.
    if (things || out.cheap || out.cap || out.warm || out.cool || out.ideas.length) {
      out.area = REGIONS.find((r) => plain(r) === named[0][1]) || out.country;
      out.country = '';
    }
  }
  // "beach thailand" asks for places in it, which the place search answers.
  if (out.country && things) out.within = true;
  // Weeks on end only where a route is written for it; elsewhere two weeks is the longest there is.
  if (out.days > 14 && !cnLens(out.country).some(([d]) => d === out.days)) out.days = 14;
  if (out.country === 'United States' && out.ideas.includes('road'))
    out.country = 'American Southwest';
  const rest = t.replace(ASK_FILL, ' ').trim();
  // Still typing the country: "ital", "new z".
  if (rest && !out.country && rest.length > 3) {
    const near = names.findLast(([n]) => n.startsWith(rest));
    if (near) return { ...out, country: near[1] };
  }
  // "Where should we go?": nothing to go on yet, so three to start with.
  if (!rest && q.split(' ').length > 2) out.open = true;
  const said = Object.values(out).some((v) => (Array.isArray(v) ? v.length : v));
  return rest || !said ? null : out;
}
function askRow(ask) {
  const len = [...CHOOSE_DAYS, ...CN_LONG].find(([d]) => d === ask.days)?.[1].toLowerCase();
  if (ask.surprise)
    return {
      kind: 'ask',
      id: '',
      pic: moodCover('nature'),
      ask,
      label: 'Surprise me',
      sub: 'One place at a time, until one feels right',
    };
  if (ask.country) {
    const q = new URLSearchParams();
    if (ask.days) q.set('d', ask.days);
    return {
      kind: 'country',
      id: `${countrySlug(ask.country)}${ask.days ? '?' + q : ''}`,
      pic: cnCities(ask.country)[0].id,
      ask,
      label: `Plan ${ask.country.replace(/^The /, 'the ')}: ${len || '1 week'}`,
      sub:
        ask.people > 2
          ? `A route for ${ask.people}, easy to change`
          : 'A route made for you, easy to change',
    };
  }
  const words = [
    ...ask.ideas.map(ideaLabel),
    ask.warm && 'somewhere warm',
    ask.cool && 'somewhere cool',
    ...ask.moods.map((m) => MOOD_WORD[m]),
    ask.area,
    ask.cap ? `up to ${cash(askBand(ask))}` : ask.cheap && 'low cost',
    ask.soon ? 'leaving soon' : ask.month && MONTHS_LONG[ask.month - 1],
    len,
    ask.people > 2 && `${ask.people} people`,
  ].filter(Boolean);
  const label = words.join(' · ') || 'three places to start with';
  return {
    kind: 'ask',
    id: '',
    pic: askPic(ask),
    ask,
    label: label[0].toUpperCase() + label.slice(1),
    sub: 'Three cities that fit, picked for you',
  };
}
// A picture of the wish itself where there is one: snow for snow, a beach for warm.
function askPic(ask) {
  const k = ask.ideas[0];
  if (IDEAS[k]?.ids) return IDEAS[k].ids.split(' ')[0];
  const c = k && !IDEAS[k] && feelCities(k).find((x) => feelSure(x, k));
  if (c) return feelPic(c, k);
  return moodCover(ask.moods[0] || (ask.warm ? 'beach' : ask.cool ? 'nature' : 'bigcity'));
}
// The money step nearest to the amount typed.
const askBand = (ask) =>
  bandsUSD().reduce((a, b) => (Math.abs(b - ask.cap) < Math.abs(a - ask.cap) ? b : a));
let wishKids = { kids: '', said: false }; // who is along, said in the search (lmKids in src/soon.js)
let wishSlow = false; // "with older parents": the plan made next has gentle days (src/gentle.js)
// "With a wheelchair" said in the search: plans look for step-free ways in from here on (src/chair.js).
const wishChairSaid = (q) => IDEAS.chair.words.some((w) => ` ${q} `.includes(` ${w} `));
function wishChairOn() {
  if (S.chair) return;
  S.chair = true;
  persist();
  toast('Planning around step-free ways in', {
    label: 'Undo',
    run: () => {
      S.chair = false;
      persist();
      route();
    },
  });
}
// The ask becomes the answers on Help me choose; what was not said goes back to open.
function askGo(ask) {
  if (ask.surprise) return withTap(chooseSurprise);
  const b = B();
  wishSlow = ask.ideas.some((k) => k === 'parents' || k === 'reunion');
  if (ask.ideas.includes('chair')) wishChairOn();
  b.month = ask.month;
  if (ask.people) {
    S.people = ask.people;
    persist();
  }
  if (ask.days || !ask.country) b.days = ask.days || 7;
  if (ask.country) return persist();
  b.warm = ask.warm;
  b.cool = ask.cool;
  b.ideas = ask.ideas;
  b.area = ask.area;
  S.moods = ask.moods.slice(0, 2);
  if (!b.origin) b.origin = guessOrigin();
  setBand(ask.cap ? askBand(ask) : ask.cheap ? bandsUSD()[1] : 0);
  persist();
  chooseLanding = true;
  location.hash = '#/choose';
}
