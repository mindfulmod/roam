// Ideas by feel: picture-led paths through every city that shares a feel tag (data/moods.json,
// "Temples", "Street food", "Viewpoints"...), ordered for the month you are going, and "More like
// this" on each city page. Pictures come from the city's own place for that tag (c.fp, picked in
// scripts/build.mjs), so a path reads as photos of the thing itself rather than skylines.
const IDEA_STEP = 12;
let feelIndex = null,
  ideaShown = IDEA_STEP,
  // The path the shown count is for: coming back to it (Back from a city) keeps what you had
  // opened with Show more, so your place in the page is still there.
  ideaFor = '';
const feelTileCache = {};

// Cities by tag, each list in data order.
function feelCities(tag) {
  if (!feelIndex) {
    feelIndex = {};
    for (const c of CITIES) for (const t of c.feel || []) (feelIndex[t] ??= []).push(c);
  }
  return feelIndex[tag] || [];
}
const feelLabel = (tag) => DATA.feel?.[tag]?.label || tag;
// The feel's own picture ("sapporo~snow", a winter shot), else the city's own place picture for
// the tag, else its cover.
function feelPic(c, tag) {
  const k = c.fp?.[(c.feel || []).indexOf(tag)];
  if (typeof k === 'string') return k;
  return k >= 0 && c.items[k] ? c.items[k].id : c.id;
}
// The photo itself is of the thing (its caption names it), not just a place that has it.
const feelSure = (c, tag) => (c.fs >> (c.feel || []).indexOf(tag)) & 1;
// When a feel happens: this city's own season for it (whales off Maui Dec–Apr, off Hermanus
// Jun–Nov), else the tag's season (northern lights, snow), else none.
const feelSeason = (c, tag) => c.sn?.[tag] || DATA.feel?.[tag]?.months;
// Good that month: in the feel's season where it has one, else in the city's best months.
function feelGood(c, tag, m) {
  const s = feelSeason(c, tag);
  return s ? s.includes(m) : bestIn(c, m);
}
// A season as short months, runs joined: [12,1,2,3,4] "Dec–Apr", [2,12] "Feb · Dec", all "".
function seasonShort(s) {
  if (!s?.length || s.length >= 12) return '';
  const on = new Set(s),
    start = s.filter((m) => !on.has(m === 1 ? 12 : m - 1)),
    runs = start.map((a) => {
      let b = a;
      while (on.has((b % 12) + 1) && (b % 12) + 1 !== a) b = (b % 12) + 1;
      return a === b ? MONTHS[a - 1] : `${MONTHS[a - 1]}–${MONTHS[b - 1]}`;
    });
  return runs.join(' · ');
}
// The month ideas are for: the one you picked, else next month (people plan ahead).
function ideaMonth() {
  return budgetMonth() || ((new Date().getMonth() + 1) % 12) + 1;
}
// A path in order: good that month first, then cities where the tag is strongest, then most loved.
function feelPath(tag, m) {
  const rank = (c) => cityRanking(c, 'tourism')?.rank ?? 1e4;
  return [...feelCities(tag)].sort(
    (a, b) =>
      feelGood(b, tag, m) - feelGood(a, tag, m) ||
      a.feel.indexOf(tag) - b.feel.indexOf(tag) ||
      rank(a) - rank(b),
  );
}
// The tags worth a path this month: at least four cities, most of them at their best then. Feels
// with a season of their own (northern lights, snow, whales) lead while it is on: that month is the
// reason to go. Each tile shows a different city, its surest picture first, so the row never
// repeats a picture.
function feelTiles(m, n = 12) {
  if (feelTileCache[m + '/' + n]) return feelTileCache[m + '/' + n];
  const used = new Set();
  return (feelTileCache[m + '/' + n] = Object.keys(DATA.feel || {})
    .map((tag) => {
      const list = feelCities(tag),
        good = list.filter((c) => feelGood(c, tag, m)).length;
      // In season somewhere: the tag's own season, or a city's (whales off Maui in February).
      const own = list.some((c) => {
        const s = feelSeason(c, tag);
        return s && s.length < 12 && s.includes(m);
      })
        ? 2
        : 1;
      return { tag, n: list.length, good, score: (own * good) / Math.sqrt(list.length || 1) };
    })
    .filter((x) => x.n >= 4 && x.good >= 2)
    .sort((a, b) => b.score - a.score || b.n - a.n)
    .slice(0, n)
    .map((x) => {
      const path = feelPath(x.tag, m),
        c =
          path.find((c) => !used.has(c.id) && feelSure(c, x.tag)) ||
          path.find((c) => !used.has(c.id) && feelPic(c, x.tag) !== c.id) ||
          path.find((c) => !used.has(c.id)) ||
          path[0];
      used.add(c.id);
      return { ...x, pic: feelPic(c, x.tag) };
    }));
}
function feelTile(x, m) {
  return `<a class="feeltile" href="#/feel/${x.tag}?m=${m}">${photoTag(x.pic, '', true, true)}<span>${esc(feelLabel(x.tag))}</span></a>`;
}
// Home: a row of picture tiles, one per feel, for the month.
// `turn`: a return visit starts the row further along each day, so home does not open on the
// same pictures every time (homenow.js hnTurn).
let feelTurn = 0;
function feelSection(turn = 0) {
  feelTurn = turn;
  const m = ideaMonth(),
    all = feelTiles(m),
    k = all.length ? turn % all.length : 0,
    tiles = [...all.slice(k), ...all.slice(0, k)];
  if (!tiles.length) return '';
  return `<section class="feelrow" data-m="${m}" aria-labelledby="feel-h"><div class="rowhead"><h2 id="feel-h">Ideas for ${MONTHS_LONG[m - 1]}</h2></div><div class="hrow feeltiles">${tiles.map((x) => feelTile(x, m)).join('')}</div></section>`;
}

// City page: its three feels as small picture links into their paths.
function cityFeels(c) {
  if (!c.feel?.length) return '';
  const m = ideaMonth();
  return `<nav class="cityfeels" aria-label="${esc(c.name)} is known for">${c.feel.map((t) => `<a href="#/feel/${t}?m=${m}">${photoTag(feelPic(c, t), '', true, true)}<span>${esc(feelLabel(t))}</span></a>`).join('')}</nav>`;
}
// "More like Kyoto": cities anywhere that share its feels (strongest tags count most), then its
// moods. At most two from one country, so the row travels.
function likeCities(c, n = 8, not = []) {
  const mine = c.feel || [],
    mv = c.mood || [],
    norm = (v) => Math.hypot(...v) || 1,
    perCountry = {};
  return CITIES.filter((x) => x.id !== c.id && x.feel && !not.includes(x))
    .map((x) => {
      const shared = x.feel.filter((t) => mine.includes(t)),
        tagScore = shared.reduce((s, t) => s + 3 - (mine.indexOf(t) + x.feel.indexOf(t)) / 2, 0),
        mood =
          x.mood && mv.length
            ? mv.reduce((s, v, i) => s + v * x.mood[i], 0) / (norm(mv) * norm(x.mood))
            : 0;
      return { x, shared, score: tagScore + 2 * mood };
    })
    .filter((o) => o.shared.length)
    .sort((a, b) => b.score - a.score)
    .filter((o) => (perCountry[o.x.country] = (perCountry[o.x.country] || 0) + 1) <= 2)
    .slice(0, n);
}
function moreLikeThis(c) {
  const like = likeCities(c, 8, [...cpNear(c), ...S.trip.map((id) => C[id])]);
  if (like.length < 3) return '';
  return `<section class="feelrow likerow" aria-labelledby="like-h"><div class="rowhead"><h2 id="like-h">More like ${esc(c.name)}</h2></div><div class="hrow feeltiles liketiles">${like
    .map(
      ({ x, shared }) =>
        `<a class="feeltile" href="#/city/${x.id}">${photoTag(feelPic(x, shared[0]), '', true, true)}<span>${esc(x.name)}<small>${esc(shared.map(feelLabel).join(' · '))}</small></span></a>`,
    )
    .join('')}</div></section>`;
}

// "Surprise me" on a path: one city for this feel, picked from those good in the month, shown as
// the feel's picture with the city's other two feels beside it. Never the same city twice running.
const feelSeen = {};

// Help me choose: below the picks, the feels the best matches share, as picture paths for the month
// asked about. Each tile shows a different matching city.
function chooseFeels(list, m) {
  const weight = {},
    top = list.slice(0, 12);
  top.forEach((x, i) =>
    (x.c.feel || []).forEach(
      (t, j) => (weight[t] = (weight[t] || 0) + (12 - i) * (3 - j) * (feelCities(t).length >= 4)),
    ),
  );
  const used = new Set(),
    tiles = Object.entries(weight)
      .filter(([, w]) => w > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag]) => {
        const c =
          top.map((x) => x.c).find((c) => c.feel?.includes(tag) && !used.has(c.id)) ||
          feelPath(tag, m).find((c) => !used.has(c.id)) ||
          feelCities(tag)[0];
        used.add(c.id);
        return feelTile({ tag, pic: feelPic(c, tag) }, m);
      });
  if (tiles.length < 3) return '';
  return `<section class="feelrow choosefeels" aria-labelledby="chf-h"><div class="rowhead"><h2 id="chf-h">Or follow a feel</h2></div><div class="hrow feeltiles">${tiles.join('')}</div></section>`;
}

document.addEventListener('click', (e) => {
  const sp = e.target.closest('[data-action="feel-surprise"]');
  if (sp) {
    const [, t] = location.hash.split('?')[0].match(/^#\/feel\/([\w-]+)/) || [],
      tag = sp.dataset.tag || t;
    if (!DATA.feel?.[tag]) return;
    const m =
      Number(sp.dataset.m) ||
      Number(new URLSearchParams(location.hash.split('?')[1] || '').get('m')) ||
      ideaMonth();
    return withTap(() => feelSurprise(tag, m));
  }
  const b = e.target.closest('[data-action="feel-month"], [data-action="feel-more"]');
  if (!b) return;
  const [, tag] = location.hash.split('?')[0].match(/^#\/feel\/([\w-]+)/) || [];
  if (!tag) return;
  if (b.dataset.action === 'feel-more') {
    ideaShown += 24;
    const y = scrollY;
    renderFeel(tag, new URLSearchParams(location.hash.split('?')[1] || ''), true);
    scrollTo({ top: y, behavior: 'instant' });
    return;
  }
  ideaShown = IDEA_STEP;
  history.replaceState(null, '', `#/feel/${tag}?m=${b.dataset.id}`);
  const y = scrollY;
  renderFeel(tag, new URLSearchParams('m=' + b.dataset.id), true);
  scrollTo({ top: Math.min(y, $('.fp-months')?.offsetTop ?? y), behavior: 'instant' });
});
