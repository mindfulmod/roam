// The page of one feel (#/feel/<tag>), and the surprise pick. The feels on home and city pages are
// in src/ideas.js.

// One city on a path: the tag's own picture, the city, and the place it shows.
function feelCard(c, tag, m) {
  const pic = feelPic(c, tag),
    good = feelGood(c, tag, m),
    // Cities good that month sit under a heading that says so; the rest show when to go, short.
    // A feel with its own season (whales, festivals) always shows it: the window is the point.
    s = seasonShort(feelSeason(c, tag)),
    best = s ? `Best ${s}` : good ? '' : bestLabel(c, 0),
    when = best.replace(/^Best (in )?/, '');
  return `<article class="feelcard${good ? ' good' : ''}"><a class="fc-photo" href="#/city/${c.id}" aria-label="${esc(c.name)}, ${esc(c.country)}">${photoTag(pic, '', true)}${when ? `<span class="city-rankpill bestmark" title="${best}">${icon('sun')} ${when}</span>` : ''}</a>${cityAdd(c.id, true)}<div class="fc-body"><a class="fc-city" href="#/city/${c.id}">${esc(c.name)}</a><span class="fc-country">${esc(c.country)}</span>${P[pic] && pic !== c.id ? `<button class="fc-place" data-action="place" data-id="${pic}">${icon('pin')}${esc(P[pic]?.name || '')}</button>` : ''}</div></article>`;
}
// Tags that often go with this one, for "Close to this".
function feelNear(tag, n = 6) {
  const count = {};
  for (const c of feelCities(tag))
    for (const t of c.feel) if (t !== tag) count[t] = (count[t] || 0) + 1;
  return Object.entries(count)
    .filter(([t]) => feelCities(t).length >= 3)
    .sort((a, b) => b[1] - a[1] || feelCities(b[0]).length - feelCities(a[0]).length)
    .slice(0, n)
    .map(([t]) => t);
}
function feelCardsHtml(list, tag, m) {
  const shown = list.slice(0, ideaShown);
  return (
    shown.map((c) => feelCard(c, tag, m)).join('') +
    (list.length > shown.length
      ? `<button class="btn light fp-more" data-action="feel-more">Show ${list.length - shown.length} more</button>`
      : '')
  );
}
// #/feel/<tag>?m=<month>: the path itself, with a month row to see it another time of year.
function renderFeel(tag, params, keep = false) {
  headerActive('explore');
  if (!DATA.feel?.[tag]) return (location.hash = '#/');
  const m = Number(params?.get('m')) || ideaMonth();
  if (!keep && ideaFor !== tag + m) ideaShown = IDEA_STEP;
  ideaFor = tag + m;
  const list = feelPath(tag, m),
    good = list.filter((c) => feelGood(c, tag, m)),
    later = list.filter((c) => !feelGood(c, tag, m)),
    near = feelNear(tag),
    used = new Set();
  const nearTiles = near.map((t) => {
    const c = feelPath(t, m).find((x) => !used.has(x.id)) || feelCities(t)[0];
    used.add(c.id);
    return feelTile({ tag: t, pic: feelPic(c, t) }, m);
  });
  $('#app').innerHTML =
    `<div class="wrap feelpage"><div class="backline"><a href="#/">${icon('left')} Explore</a></div><header class="fp-head"><h1>${esc(feelLabel(tag))}</h1><button class="btn light small fp-surprise" data-action="feel-surprise">${icon('shuffle')} Surprise me</button><p>${list.length} cities${good.length ? ` · ${icon('sun')} ${good.length} at their best in ${MONTHS_LONG[m - 1]}` : ` · Not the season in ${MONTHS_LONG[m - 1]}${seasonShort(DATA.feel[tag].months) ? `, best ${seasonShort(DATA.feel[tag].months)}` : ''}`}</p></header><div class="chips rowchips fp-months" aria-label="Month">${MONTHS.map((t, i) => `<button class="chip ${i + 1 === m ? 'active' : ''}" data-action="feel-month" data-id="${i + 1}" aria-pressed="${i + 1 === m}">${t}</button>`).join('')}</div>` +
    ((tag === 'pilgrimage' && typeof jnDoors === 'function' && jnDoors()) || '') +
    kindDoor(tag) +
    (good.length
      ? `<div class="fp-grid">${feelCardsHtml(good, tag, m)}</div>${later.length ? `<h2 class="fp-later">Better another time</h2><div class="fp-grid fp-grid-later">${feelCardsHtml(later, tag, m)}</div>` : ''}`
      : `<div class="fp-grid">${feelCardsHtml(list, tag, m)}</div>`) +
    (nearTiles.length
      ? `<section class="feelrow fp-near"><div class="rowhead"><h2>Close to this</h2></div><div class="hrow feeltiles">${nearTiles.join('')}</div></section>`
      : '') +
    `${footer()}</div>`;
  rowPickIntoView($('.fp-months .active'));
}
function feelSurprise(tag, m) {
  const list = feelPath(tag, m),
    good = list.filter((c) => feelGood(c, tag, m)),
    seen = (feelSeen[tag] ??= []);
  let pool = (good.length >= 3 ? good : list).filter((c) => !seen.includes(c.id));
  if (!pool.length) {
    seen.length = 0;
    pool = good.length >= 3 ? good : list;
  }
  const c = pool[Math.floor(Math.random() * pool.length)],
    pic = feelPic(c, tag),
    s = seasonShort(feelSeason(c, tag)),
    when = feelGood(c, tag, m)
      ? `At its best in ${MONTHS_LONG[m - 1]}`
      : s
        ? `Best ${s}`
        : bestLabel(c, 0);
  seen.push(c.id);
  const others = c.feel.filter((t) => t !== tag);
  showModal(
    `<div class="surprise feelsurprise"><div class="sp-main">${photoTag(pic, '', false)}<span class="fs-tag">${esc(feelLabel(tag))}</span></div><div class="sp-row">${others.map((t) => `<a href="#/feel/${t}?m=${m}"><figure>${photoTag(feelPic(c, t))}<figcaption>${esc(feelLabel(t))}</figcaption></figure></a>`).join('')}</div><div class="modalcontent"><span class="eyebrow">How about</span><h2>${esc(c.name)}</h2><p class="fs-where">${esc(c.country)}${P[pic] && pic !== c.id ? ` · ${esc(P[pic].name)}` : ''}</p>${when ? `<p class="fs-when">${icon('sun')} ${esc(when.replace(/^Best (in )?/, 'Best '))}</p>` : ''}</div></div><div class="sheet-actions"><button class="btn ghost" data-action="feel-surprise" data-tag="${tag}" data-m="${m}">${icon('shuffle')} Another</button><a class="btn" href="#/city/${c.id}">Explore ${esc(c.name)} ${icon('arrow')}</a></div>`,
    `${feelLabel(tag)}: ${c.name}`,
  );
}
