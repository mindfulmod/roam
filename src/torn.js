// What a city page and the pages for choosing share: feel icons and pictures, and "Torn between?",
// the way into side by side (the page itself is src/compare.js, which only it waits for).

// A column is narrow on a phone: the name without its region or park note
// ("Sequoia and Kings Canyon (Three Rivers)" -> "Sequoia and Kings Canyon").
const cpName = (c) => shortName(c).replace(/\s*\([^)]*\)$/, '') || c.name;

const FEEL = DATA.feel || {};
// A tag no place pictures gets a drawn icon near its meaning.
const FEEL_ICON = [
  [/beach|surf|island|resort|lagoon|sunset|diving|cenote/, 'sun'],
  [/boat|whale|harbour|fjord|canal/, 'ship'],
  [/wildlife|bird|safari|camel/, 'paw'],
  [
    /food|dining|tapas|curry|bbq|beef|ramen|pizza|paella|seafood|dim-sum|spice|chocolate|market/,
    'food',
  ],
  [/cafe|coffee|tea|wine|beer|pub|sake|whisky|tequila/, 'cup'],
  [/night|stargaz|northern|live-music|casino|show|theatre|opera|film|dance|flamenco/, 'moon'],
  [
    /hik|mountain|volcano|glacier|canyon|cliff|desert|dune|cave|climb|forest|jungle|waterfall|lake|river|boulder|adventure|paraglid|balloon/,
    'walk',
  ],
  [/snow/, 'snow'],
  [/hot-spring|sauna|wellness/, 'drop'],
  [/train|tram/, 'train'],
  [/cycl/, 'route'],
  [/craft|shopping/, 'bag'],
  [/skyline|viewpoint|design|tech|art|mural/, 'eye'],
  [
    /castle|ruin|temple|church|palace|old-town|museum|monaster|mosque|shrine|pilgrim|colonial|college|monument|peace|indigenous|bridge/,
    'book',
  ],
];
const feelIcon = (tag) => FEEL_ICON.find(([re]) => re.test(tag))?.[1] || 'compass';
// The city's own picture for the tag (c.fp, picked at build by scripts/feel-pics.mjs, the same one
// its feel path shows); a city's first feel falls back on its cover, others on an icon.
function feelPhoto(c, tag) {
  if (!FEEL[tag]) return null;
  const pic = feelPic(c, tag);
  return pic !== c.id ? pic : c.feel?.[0] === tag && PHOTO[c.id] ? c.id : null;
}

// On a city page: "Torn between?" with the nearby cities most like it, one tap to side by side.
// Like = shares feel tags (then one of its two strongest moods); nearby first among equals, as
// that is the choice people weigh.
function cpTop(id) {
  const ms = moodScores()[id] || {};
  return MOODS.map(([k]) => k)
    .sort((a, b) => (ms[b] || 0) - (ms[a] || 0))
    .slice(0, 2);
}
// The cities offered there, so "More like" just below offers others.
function cpNear(c) {
  const mine = cpTop(c.id),
    near = CITIES.filter((x) => x.id !== c.id && !inTrip(x.id))
      .map((x) => ({
        x,
        km: hav(c, x),
        like:
          2 * (x.feel || []).filter((t) => c.feel?.includes(t)).length +
          cpTop(x.id).filter((k) => mine.includes(k)).length,
      }))
      .filter((o) => o.km < 2500)
      .sort((a, b) => b.like - a.like || a.km - b.km)
      .slice(0, 3)
      .map((o) => o.x);
  return near.length < 2 ? [] : near;
}
function cpSuggest(c) {
  const near = cpNear(c);
  if (!near.length) return '';
  return `<section class="cp-torn" aria-labelledby="cp-torn-h"><h2 id="cp-torn-h">${icon('shuffle')}Torn between?</h2><div class="cp-torn-row">${near.map((x) => `<a href="#/compare/${c.id},${x.id}" aria-label="${esc(c.name)} or ${esc(x.name)}, side by side">${photoTag(x.id, '', true, true)}<span><small>or</small> ${esc(cpName(x))}</span></a>`).join('')}</div></section>`;
}
