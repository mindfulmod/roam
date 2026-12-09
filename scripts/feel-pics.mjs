// One picture per feel tag for a city (data/moods.json tags): the place whose photo best shows the
// thing. Shared by scripts/build.mjs (c.fp, c.fs). A place scores 4 when its photo's own title or
// file name names the thing, or its name does and the photo is its own (not a stand-in); 2 for a
// name with a stand-in photo; +1 when its summary does too; ties go to the better-ranked place.
// So "Glenelg" (summary: "...the beach...", photo: the town hall) loses to a beach, and Cologne
// Cathedral beats Aachen Cathedral further down. Food stops only picture food feels (a cocktail
// is no beach picture), shops only shopping ones, and moods.notPic lists places checked by eye
// whose photo shows something else.
export const FOOD_FEELS = new Set(
  'bbq beef beer cafes chocolate coffee curry dim-sum fine-dining food-halls markets night-markets paella pizza pubs ramen sake seafood spice street-food tapas tea tequila whisky wine'.split(
    ' ',
  ),
);
export const SHOP_FEELS = new Set(
  'crafts markets shopping chocolate design night-markets'.split(' '),
);
// Patterns match from the start of a word: "art" in "Art Gallery", not in "party" or "start".
export const feelRe = (find) => new RegExp(`(?:^|[^\\p{L}])(?:${find})`, 'iu');
// What the photo itself is of: its title and file name, and its caption and alt text unless those
// only repeat the place's name ("Skiing Whistler Blackcomb, Whistler" on a summer photo).
// The city's own name is left out: "Quinta_Avenida_-_Playa_del_Carmen.jpg" is no beach photo.
const photoText = (ph, p, c) =>
  [
    ph.title,
    ...[ph.caption, ph.alt].filter((t) => t && !t.startsWith(p.name)),
    (ph.data || '').split('/').pop(),
  ]
    .join(' ')
    .replace(/[_-]|%20/g, ' ')
    .replaceAll(c.name, ' ');
// Returns { fp: index in c.items per tag (-1 none), fs: bit i set when tag i's picture scored 4+
// (the surest pictures, which the home row prefers) }.
export function feelPics(c, tags, photos, moods) {
  let fs = 0;
  const fp = tags.map((tag, i) => {
    const re = feelRe(moods.tags[tag]?.find || '$^'),
      skip = new Set(moods.notPic?.[tag] || []);
    let best = -1,
      top = 0;
    c.items.forEach((p, k) => {
      const ph = photos[p.id];
      if (!ph || skip.has(p.id)) return;
      if ((p.kind === 'eat' && !FOOD_FEELS.has(tag)) || (p.kind === 'shop' && !SHOP_FEELS.has(tag)))
        return;
      const shot = re.test(photoText(ph, p, c)) ? 4 : 0,
        named = re.test(p.name) ? (ph.context ? 2 : 4) : 0,
        s = Math.max(shot, named) + (re.test(p.summary || '') ? 1 : 0);
      if (s > top) ((top = s), (best = k));
    });
    if (top >= 4) fs |= 1 << i;
    return best;
  });
  return { fp, fs };
}
