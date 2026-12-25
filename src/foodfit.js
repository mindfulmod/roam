// What you and the people you eat with can't have, and which places are known to clash with it.
// The card itself is in src/food.js; this part is shared by the day plan, What now? and place pages.
//
// Two rules, because a wrong word here can hurt someone:
// - We only ever say what we know is there ("Usually has peanuts", "Pork dish"). A place with no
//   mark is not a safe place, and nothing here says it is.
// - A halal claim is always somebody's: the certifier's or the restaurant's own, never ours.
//
// Kept on this phone, and told to the people on your trip only if you say so (src/tells.js): localStorage 'tr-food' {dont, allergic, pen, v, also:
// [{name, dont, allergic, pen}]}. `pen` is an adrenaline pen (EpiPen); `also` are friends at the
// same table. `v` 2 has the halal item: before that, pork and alcohol together meant Halal.

const FD_DONT = [
  'meat',
  'halal',
  'pork',
  'beef',
  'fish',
  'shell',
  'stock',
  'egg',
  'milk',
  'wheat',
  'alcohol',
];
const FD_ALLERGY = ['peanut', 'nuts', 'shell', 'fish', 'egg', 'milk', 'wheat', 'sesame', 'soy'];
const FD_EN = {
  meat: 'Meat',
  halal: 'Meat that isn’t halal',
  pork: 'Pork',
  beef: 'Beef',
  fish: 'Fish',
  shell: 'Shrimp, crab, shellfish',
  stock: 'Meat or fish stock',
  egg: 'Eggs',
  milk: 'Milk, butter, cheese',
  wheat: 'Wheat (gluten)',
  peanut: 'Peanuts',
  nuts: 'Tree nuts',
  sesame: 'Sesame',
  soy: 'Soy',
  alcohol: 'Alcohol',
};
const FD_KEY = 'tr-food';
const FD_ALSO_MAX = 3;

let fdRead = { raw: null, val: null };
function fdStored() {
  let raw = '';
  try {
    raw = localStorage.getItem(FD_KEY) || '';
  } catch {
    // No storage: nothing picked.
  }
  if (fdRead.raw === raw && fdRead.val) return fdRead.val;
  let s = {};
  try {
    s = JSON.parse(raw || '{}') || {};
  } catch {
    // Unreadable: start again.
  }
  const ok = (xs, allowed) =>
      [...new Set(Array.isArray(xs) ? xs : [])].filter((x) => allowed.includes(x)),
    one = (x) => {
      const dont = ok(x?.dont, FD_DONT);
      if (s.v !== 2 && ['pork', 'alcohol'].every((k) => dont.includes(k)) && !dont.includes('meat'))
        dont.push('halal');
      return { dont, allergic: ok(x?.allergic, FD_ALLERGY), pen: x?.pen === true };
    };
  const val = {
    ...one(s),
    also: (Array.isArray(s.also) ? s.also : []).slice(0, FD_ALSO_MAX).map((x) => ({
      name: String(x?.name || '').slice(0, 20),
      ...one(x),
    })),
  };
  fdRead = { raw, val };
  return val;
}
// One person's picks: 0 is you, 1 and up the friends whose cards you keep. Always a fresh copy.
function fdMine(who = 0) {
  const s = fdStored(),
    x = who ? s.also[who - 1] : s;
  return {
    dont: [...(x?.dont || [])],
    allergic: [...(x?.allergic || [])],
    pen: Boolean(x?.pen && x.allergic.length),
  };
}
const fdAny = (m = fdTable()) => m.dont.length + m.allergic.length > 0;
// Whether there is a card of your own to show.
const fdOwn = () => fdAny(fdTable(false));
// Everyone at the table together: what menus, places and days look out for. On a trip with friends
// that takes in what they told the group; `group` false is only the cards kept here.
function fdTable(group = true) {
  const s = fdStored(),
    all = [s, ...s.also, ...(group ? gkOthers().flatMap((x) => x.food || []) : [])],
    join = (k) => [...new Set(all.flatMap((x) => x[k]))];
  return {
    dont: join('dont'),
    allergic: join('allergic'),
    pen: all.some((x) => x.pen && x.allergic.length),
    many: s.also.some((x) => x.dont.length + x.allergic.length > 0),
  };
}

// Words that name an ingredient, or a dish that has it in the usual recipe.
const FD_WORDS = {
  pork: /\bpork\b|\bbacon\b|\bham\b|prosciutto|jam[oó]n\b|\bchorizo|\blard\b|samgyeopsal|char siu|tonkatsu|tonkotsu|b[uú]n ch[aả]|cochinita|carnitas|porchetta|guanciale|pancetta|carbonara|\bsuckling pig\b|\bbabi\b/i,
  peanut:
    /peanut|groundnut|\bsatay\b|\bsate\b|pad[ -]thai|phat thai|mass?aman|matsaman|som tam|papaya salad|gado|kung pao|gong ?bao|g[oỏ]i cu[oố]n|summer rolls?|fresh rolls?|\bmaa?fe\b|domoda|gua bao|nasi lemak|\bpecel\b|hotteok|b[uú]n b[oò] nam b/i,
  nuts: /cashew|almond|pistachio|walnut|hazelnut|pecan|macadamia|pine nut|praline|gianduja|marzipan|nougat|\bturr[oó]n|baklava|pesto|frangipane|\bmacarons?\b|amaretti|cantucci|knafeh|kunafa|pastilla|\bnuts\b/i,
  shell:
    /shrimp|prawn|\bcrabs?\b|lobster|oyster|\bclams?\b|mussel|scallop|shellfish|crayfish|langoust|seafood/i,
  fish: /\bfish\b|sushi|sashimi|ceviche|salmon|\btuna\b|anchov|seafood|\beels?\b/i,
};
const FD_FREE =
  /\b(?:no|without|instead of|free of) (?:pork|peanuts?|nuts)|pork[ -]free|nut[ -]free/gi;
const FD_CLASH = {
  pork: 'Pork dish',
  halal: 'Not halal',
  meat: 'Meat dishes',
  peanut: 'Usually has peanuts',
  nuts: 'Usually has nuts',
  shell: 'Shellfish dish',
  fish: 'Fish dish',
};
const fdSaysHalal = (p) => ['certified', 'operator-stated'].includes(p?.dietary?.halal);
const fdMeatless = (p) => ['vegan', 'fully-vegetarian'].includes(p?.dietary?.vegetarian);
// A dish named in words that usually has something the table is allergic to.
const fdHas = (words) => fdTable().allergic.some((k) => FD_WORDS[k]?.test(words));
// What at this food stop is known to clash with the table's picks: { k, main }, `main` when it is
// what the place is for, not one stall among many. Allergies first. Null is "not known", never "fine".
function fdClash(p, t = fdTable()) {
  if (p?.kind !== 'eat') return null;
  if (!fdAny(t)) return null;
  const clean = (xs) => xs.filter(Boolean).join(' · ').replace(FD_FREE, ' '),
    main = clean([p.name, p.cuisine, ...(p.mustOrder || [])]),
    all = clean([main, p.summary]),
    hit = (k) =>
      FD_WORDS[k].test(main) ? { k, main: true } : FD_WORDS[k].test(all) ? { k } : null;
  for (const k of ['peanut', 'nuts', 'shell', 'fish'])
    if (t.allergic.includes(k) && hit(k)) return hit(k);
  if (t.dont.includes('halal') && p.dietary?.halal === 'none') {
    const pork = hit('pork');
    return { k: pork ? 'pork' : 'halal', main: true };
  }
  if ((t.dont.includes('pork') || t.dont.includes('meat')) && !fdSaysHalal(p) && !fdMeatless(p)) {
    const pork = hit('pork');
    if (pork) return pork;
  }
  if (t.dont.includes('meat') && p.dietary?.vegetarian === 'none') return { k: 'meat', main: true };
  for (const k of ['shell', 'fish'])
    if (t.dont.includes(k) && !fdMeatless(p) && hit(k)) return hit(k);
  return null;
}
// "Halal, they say": whose word it is, when the table eats halal.
function fdHalalSay(p) {
  if (p?.kind !== 'eat' || !fdTable().dont.includes('halal')) return '';
  return (
    {
      certified: 'Halal certified',
      'operator-stated': 'Halal, they say',
      options: 'Some halal dishes',
    }[p.dietary?.halal] || ''
  );
}
// Never picked for a day by the app; a place you saved yourself stays.
const fdSkip = (p) => Boolean(fdClash(p)?.main);
