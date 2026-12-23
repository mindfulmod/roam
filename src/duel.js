// This or that (#/duel): pick a place to go by tapping one of two pictures, seven times.
// Looking at 549 cities, or even a ranked list of twenty, is where people stall. Choosing between
// two is easy, and a short knockout of small choices leads to a pick people feel surer of than
// one choice among many (Besedeš et al. 2015, "Reducing choice overload without reducing
// choices"). So:
//   - eight cities that fit the Help me choose answers (if any), spread out: one per country,
//     few shared feels, so every pair is a real choice
//   - two big pictures at a time, a tap picks; "Neither" swaps both for fresh ones
//   - a road of seven short lanes shows how far along you are
//   - the end: the city you kept, why it fits, the close second, and the moods your picks lean
//     to, which can become your Help me choose answers in one tap
// Words are kept to names and short feel labels.

const DUEL_SIZE = 8;
let duel = null,
  duelSeen = [];

// The cities to play with, best fit first, spread over countries and feels.
function duelPool(skip = []) {
  const ranked = chooseRank().filter((x) => PHOTO[x.c.id] && !skip.includes(x.c.id)),
    out = [],
    countries = new Set(),
    feels = {};
  for (const x of ranked.slice(0, 80)) {
    if (out.length >= DUEL_SIZE + 6) break;
    const c = x.c,
      overlap = (c.feel || []).filter((t) => feels[t]).length;
    if (countries.has(c.country) || overlap > 1) continue;
    out.push(x);
    countries.add(c.country);
    (c.feel || []).forEach((t) => (feels[t] = 1));
  }
  // Few cities fit the answers: fill up with the next best, spread or not.
  for (const x of ranked) {
    if (out.length >= DUEL_SIZE + 2) break;
    if (!out.includes(x)) out.push(x);
  }
  return out;
}

function duelStart() {
  let pool = duelPool(duelSeen);
  // Played them all through: start over from the best fits.
  if (pool.length < DUEL_SIZE) {
    duelSeen = [];
    pool = duelPool();
  }
  const ids = pool.map((x) => x.c.id),
    first = ids.slice(0, DUEL_SIZE),
    // Seed 1 meets 5, 2 meets 6 and so on: the strongest fits do not knock each other out early.
    half = DUEL_SIZE / 2,
    round = [];
  for (let i = 0; i < half; i++) round.push(first[i], first[i + half]);
  duel = {
    round,
    next: [],
    spare: ids.slice(DUEL_SIZE),
    why: Object.fromEntries(pool.map((x) => [x.c.id, x.why])),
    lean: {},
    done: 0,
    key: chooseSummary(),
    winner: '',
    second: '',
  };
  duelSeen.push(...first);
}

// Each pick says a little about what you like: the moods the picked city has more of.
function duelLearn(win, lose) {
  const ms = moodScores();
  for (const [k] of MOODS) duel.lean[k] = (duel.lean[k] || 0) + (ms[win][k] - ms[lose][k]);
}
function duelLeans() {
  return Object.entries(duel.lean)
    .filter(([, v]) => v > 0.5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k]) => k);
}

function duelPick(id) {
  const [a, b] = duel.round;
  if (id !== a && id !== b) return;
  duelLearn(id, id === a ? b : a);
  duel.next.push(id);
  duel.round = duel.round.slice(2);
  duel.done++;
  if (!duel.round.length) {
    if (duel.next.length === 1) {
      duel.winner = id;
      duel.second = id === a ? b : a;
    } else {
      duel.round = duel.next;
      duel.next = [];
    }
  }
}

// Neither: both of these go, two new ones take their place (while there are spares).
// Only in the first round: later pairs are cities you already picked.
const duelCanSwap = () => duel.done < DUEL_SIZE / 2 && duel.spare.length >= 2;
function duelSwap() {
  if (!duelCanSwap()) return false;
  const fresh = duel.spare.splice(0, 2);
  duel.round.splice(0, 2, ...fresh);
  duelSeen.push(...fresh);
  return true;
}

const DUEL_TOTAL = DUEL_SIZE - 1;
function duelRoad() {
  return `<div class="du-road" role="img" aria-label="${duel.done} of ${DUEL_TOTAL} picked">${Array.from({ length: DUEL_TOTAL }, (_, i) => `<i class="${i < duel.done ? 'on' : i === duel.done ? 'now' : ''}"></i>`).join('')}</div>`;
}

function duelSide(id, i) {
  const c = C[id],
    tags = (c.feel || [])
      .map((t) => FEEL[t]?.label)
      .filter(Boolean)
      .slice(0, 2);
  return `<button type="button" class="du-pick" data-action="du-pick" data-id="${id}" data-side="${i}" aria-label="${esc(c.name)}, ${esc(c.country)}">${photoTag(id, '', false)}<span class="du-name"><strong>${esc(cpName(c))}</strong>${c.country !== cpName(c) ? `<small>${esc(c.country)}</small>` : ''}</span>${tags.length ? `<span class="du-tags">${esc(tags.join(' · '))}</span>` : ''}</button>`;
}

function duelPlay() {
  const [a, b] = duel.round,
    final = duel.done === DUEL_TOTAL - 1;
  return `<div class="du-top"><h1>${icon('fork')}${final ? 'Last one' : 'This or that'}</h1>${duelRoad()}</div><div class="du-pair">${duelSide(a, 0)}<span class="du-or" aria-hidden="true">or</span>${duelSide(b, 1)}</div><div class="du-foot">${duelCanSwap() ? `<button class="btn ghost" data-action="du-swap">${icon('shuffle')} Neither</button>` : ''}<a class="inline-link" href="#/choose">${icon('sliders')} Narrow it first</a></div>`;
}

// The kept city's drawn skyline along the foot of its photo (it comes with the city's details).
const duelSky = (c) =>
  c.skyline ? `<span class="du-sky" aria-hidden="true">${citySkyline(c)}</span>` : '';
function duelEnd() {
  const c = C[duel.winner],
    s = C[duel.second],
    why = (duel.why[c.id] || []).slice(0, 3),
    leans = duelLeans(),
    same =
      leans.length && leans.every((k) => S.moods.includes(k)) && S.moods.length === leans.length;
  return `<div class="du-end"><div class="du-win"><a class="du-winphoto" href="#/city/${c.id}" aria-label="Open ${esc(c.name)}">${photoTag(c.id, '', false)}${duelSky(c)}</a><span class="eyebrow">You picked</span><h1>${esc(c.name)}</h1>${c.country !== c.name ? `<small class="citycountry">${esc(c.country)}</small>` : ''}${why.length ? `<ul class="pk-why">${why.map((w) => `<li>${icon('check')}${esc(w)}</li>`).join('')}</ul>` : ''}<div class="actions"><a class="btn" href="#/city/${c.id}">Explore ${esc(cpName(c))} ${icon('arrow')}</a>${cityAdd(c.id, false, true)}</div></div><a class="du-second" href="#/compare/${c.id},${s.id}">${photoTag(s.id, '', true, true)}<span><small>Close second</small><strong>${esc(cpName(s))}</strong></span><b>${icon('grid')} Side by side</b></a><p class="du-calm">Both would be a lovely trip.</p>${
    leans.length
      ? `<section class="du-lean" aria-labelledby="du-lean-h"><h2 id="du-lean-h">You kept picking</h2><div class="du-moods">${leans.map((k) => `<span class="du-mood">${photoTag(moodCover(k), '', true, true)}<b>${esc(MOODS.find(([m]) => m === k)[1])}</b></span>`).join('')}</div>${same ? '' : `<button class="btn light small" data-action="du-lean">${icon('check')} Use for my picks</button>`}</section>`
      : ''
  }<div class="du-again"><button class="btn light" data-action="du-again">${icon('shuffle')} Again, new cities</button></div></div>`;
}

function renderDuel() {
  headerActive('explore');
  // New answers on Help me choose mean a new set of cities.
  if (!duel || duel.key !== chooseSummary() || (duel.round.length < 2 && !duel.winner)) duelStart();
  $('#app').innerHTML =
    `<div class="wrap du-page"><div class="backline"><a href="#/choose">${icon('left')} Choose</a></div>${duel.winner ? duelEnd() : duelPlay()}${duel.winner ? footer() : ''}</div>`;
  if (!duel.winner) return duelWarm();
  skylineLoad();
  const id = duel.winner,
    sky = () => {
      const el = $('.du-winphoto');
      if (el && !el.querySelector('.du-sky') && duel.winner === id)
        el.insertAdjacentHTML('beforeend', duelSky(C[id]));
    };
  if (!withCities([id], sky)) return;
  sky();
}

// The next pair's pictures start loading while you look at this one.
function duelWarm() {
  const ids = duel.round.slice(2, 4).concat(duel.spare.slice(0, 2));
  for (const id of ids) {
    const m = /src="([^"]+)"/.exec(photoTag(id, '', false));
    if (m) new Image().src = m[1].replace(/&amp;/g, '&');
  }
}

const duelCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action^="du-"]');
  if (!t || !duel) return;
  const a = t.dataset.action;
  if (a === 'du-pick') {
    if ($('.du-pair.going')) return;
    duelPick(t.dataset.id);
    const pair = $('.du-pair');
    pair?.classList.add('going');
    t.classList.add('kept');
    const go = () => {
      if (location.hash !== '#/duel') return;
      renderDuel();
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (!duel.winner) $('.du-pick')?.focus({ preventScroll: true });
    };
    duelCalm() ? go() : setTimeout(go, 280);
  } else if (a === 'du-swap') {
    if (duelSwap()) renderDuel();
  } else if (a === 'du-again') {
    duelStart();
    renderDuel();
  } else if (a === 'du-lean') {
    S.moods = duelLeans();
    persist();
    chooseLanding = true;
    location.hash = '#/choose';
  }
});
