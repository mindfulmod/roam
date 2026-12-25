// The budget page (#/budget): the cards, and the sheets that show how a price is worked out. The
// estimate itself and what cities and trips show of it are in src/budget.js.

function renderBudget() {
  headerActive('explore');
  if (!B().origin) {
    B().origin = guessOrigin();
    if (B().origin) persist();
  }
  $('#app').innerHTML =
    `<div class="wrap budget-page"><div class="backline"><a href="#/">${icon('left')} Explore</a></div><div class="budget-head"><h1>Where can my budget take me?</h1><p>Your budget and home city. We find places that fit, flights and hotels in.</p></div>${budgetForm()}<div id="budget-results"></div>${footer()}</div>`;
  renderBudgetResults();
}
function templateTeaser(x) {
  const t = x.t,
    est = pick(x.total);
  return `<article class="tripteaser" data-action="template" data-id="${t.id}">${starterArt(t)}<div class="teaser-body"><div class="tag">≈ ${cash(est)} · ${x.days} days</div><h3><button type="button" class="cardlink" aria-label="Plan ${esc(t.title)}, about ${cash(est)}">${t.title}</button></h3><p>${t.highlights}</p></div></article>`;
}
// A big budget can fit hundreds of places: the grid draws a dozen, then more on request, so the
// page stays light on phones.
const BUD_STEP = 12;
let budList = [],
  budShown = 0;
function budGrid(list, fits = false) {
  budList = list;
  budShown = Math.min(BUD_STEP, list.length);
  return `<div class="citygrid${fits ? ' fits' : ''}" id="bud-grid">${list.slice(0, budShown).map(budgetCard).join('')}</div>${budMoreBtn()}`;
}
const budMoreBtn = () =>
  budList.length > budShown
    ? `<button class="btn light grid-more" id="bud-more" data-action="bud-more">Show ${budList.length - budShown} more</button>`
    : '';
function budMore() {
  const next = budList.slice(budShown, budShown + BUD_STEP * 2);
  budShown += next.length;
  $('#bud-grid')?.insertAdjacentHTML('beforeend', next.map(budgetCard).join(''));
  const btn = $('#bud-more');
  if (btn && budShown >= budList.length) btn.remove();
  else if (btn) btn.textContent = `Show ${budList.length - budShown} more`;
}
// What the answer below the form now says, for the bar at the foot of the screen (choose.js).
function budgetPeek() {
  if (!$('#budget-results') || !budgetOrigin()) return;
  const top = budList.slice(0, 3),
    fits = budgetUSD() && $('#bud-grid.fits') ? budList.length : 0;
  answerPeek(
    '#budget-results',
    top.map((x) => x.c.id),
    fits
      ? `${fits} place${fits > 1 ? 's' : ''} fit${fits > 1 ? '' : 's'}`
      : budgetUSD()
        ? 'Nothing fits yet'
        : `From ${cash(pick(top[0].total))}`,
  );
}
function renderBudgetResults() {
  const el = $('#budget-results');
  if (!el) return;
  const o = budgetOrigin(),
    b = B();
  if (!o) {
    el.innerHTML = stillNote('start', 'Pick where you leave from.', '', 'budget-empty');
    return;
  }
  const all = budgetCosts(),
    budget = budgetUSD(),
    who = `${b.days} days · ${S.people} traveller${S.people > 1 ? 's' : ''} · ${styleWord()} · ${b.month ? 'in ' + MONTHS_LONG[b.month - 1] : 'any time'}`,
    how = `<button class="inline-link" data-action="bud-method">${icon('info')} How we estimate</button>`;
  if (!budget) {
    el.innerHTML = `<p class="muted result-count">From ${esc(o.name)}, cheapest first · ${who} · ${how}</p>${budGrid(all)}`;
    return;
  }
  const fits = all.filter((x) => fitState(pick(x.total)) === 'fit'),
    stretch = all.filter((x) => fitState(pick(x.total)) === 'stretch'),
    over = all.filter((x) => fitState(pick(x.total)) === 'over');
  // Within the budget, lead with the most celebrated places rather than the cheapest.
  fits.sort((a, b) => (cityRanking(a.c)?.rank ?? 1e4) - (cityRanking(b.c)?.rank ?? 1e4));
  const trips = TEMPLATES.map((t) => templateCost(t))
    .filter((x) => pick(x.total) <= budget)
    .sort((a, b) => pick(a.total) - pick(b.total));
  el.innerHTML =
    `<p class="muted result-count"><strong>${fits.length ? `${fits.length} of ${all.length} places fit` : 'Nothing fits yet'}</strong> ${cash(budget)} from ${esc(o.name)} · ${who} · ${how}</p>` +
    (fits.length
      ? budGrid(fits, true)
      : `<div class="no-results budget-empty">${scene('far')}<h3>Nothing fits ${cash(budget)} for ${b.days} days yet.</h3><p>${shorterHint(budget)}</p></div>${stretch.length ? '' : `<div class="rowhead"><h2>Closest to it</h2></div>`}${budGrid(stretch.length ? [] : all.slice(0, 4))}`) +
    (trips.length
      ? `<div class="rowhead"><h2>Ready-made trips that fit</h2></div><div class="hrow">${trips.map(templateTeaser).join('')}</div>`
      : '') +
    (stretch.length
      ? `<div class="rowhead"><h2>Worth a stretch</h2></div><div class="hrow">${stretch.slice(0, 12).map(budgetCard).join('')}</div>`
      : '') +
    (over.length
      ? `<details class="budget-over"><summary>${over.length} place${over.length > 1 ? 's are' : ' is'} out of reach for now</summary><ul>${over
          .map((x) => {
            const travel = pick(x.parts.travel);
            return `<li><a href="#/city/${x.c.id}">${esc(x.c.name)}</a><span>${travel > budget ? `flights alone ≈ ${cash(travel)}` : `≈ ${cash(pick(x.total))} in all`}</span></li>`;
          })
          .join('')}</ul></details>`
      : '');
}
// When nothing fits, point at the trip length or style that would make something fit.
function shorterHint(budget) {
  const b = B(),
    count = (days, style) =>
      CITIES.filter((c) => {
        const t = cityCost(c, days).total;
        return (style === 'comfort' ? t[1] : t[0]) <= budget;
      }).length;
  if (b.style === 'comfort' && count(b.days, 'thrifty'))
    return `Switch to thrifty and ${count(b.days, 'thrifty')} places fit. <button class="inline-link" data-action="bud-try" data-style="thrifty">Show me</button>`;
  const d = BUDGET_DAYS.filter((d) => d < b.days)
    .reverse()
    .find((d) => count(d, b.style));
  if (d)
    return `With ${d} days, ${count(d, b.style)} place${count(d, b.style) > 1 ? 's fit' : ' fits'}. <button class="inline-link" data-action="bud-try" data-days="${d}">Show me</button>`;
  return 'Flights take most of this budget from here. These come closest.';
}
function showBudgetMath(id) {
  // From the city's page: its days and month, so the sum is the one on the page.
  const x = $(`.citycost[data-id="${id}"]`)
      ? cityCost(C[id], S.days[id] || C[id].days, S.people, budgetOrigin(), cityMonth(C[id]))
      : cityCost(C[id]),
    c = x.c,
    b = B(),
    [via, note] = (typeof WAY_WORDS === 'undefined' ? null : WAY_WORDS[id]) || [],
    row = (label, sub, r) =>
      `<tr><th>${label}<small>${sub}</small></th><td>${cash(r[0])}–${cash(r[1])}</td></tr>`;
  const per = `${S.people} traveller${S.people > 1 ? 's' : ''}`;
  showModal(
    `<div class="modalcontent budget-math"><span class="eyebrow">${esc(c.country)} · from ${esc(budgetOrigin().name)}</span><h2>${esc(c.name)} for ${x.days} days</h2><p class="muted">${x.m ? `Priced for ${MONTHS_LONG[x.m - 1]}, ${SEASON_LABEL[x.season].toLowerCase()} in ${esc(c.name)}. ` : 'Year-round average. '}Thrifty to comfortable, for ${per}. You chose ${b.style === 'comfort' ? 'comfortable, so we use the higher number' : `${x.dorm ? 'a hostel bed' : 'thrifty'}, so we use the lower number`}.</p><table class="mathtable"><tbody>${row(
      x.f.ground ? 'Getting there' : x.f.more ? 'Flights and the last stretch' : 'Flights',
      x.f.ground
        ? x.f.by === 'car'
          ? `Round trip in ${carWord(S.people)} · about ${num(niceRound(x.f.road))} km each way · fuel and tolls${x.f.sea ? ', and the crossing' : ''}`
          : `Round trip by ${x.f.by || 'train or bus'}${x.f.road ? ` · or about ${cash(pick(driveUSD(budgetOrigin(), x.f.road, S.people, x.f.sea)) * 2)} in ${carWord(S.people)}, fuel and tolls` : ''}`
        : `Round trip, economy · about ${num(niceRound(x.f.km))} km each way${via ? ' · ' + esc(via) : ''}`,
      x.parts.travel,
    )}${row('Hotel', `${x.nights} night${x.nights > 1 ? 's' : ''} · ${x.dorm ? `a hostel bed ${cash(x.dorm)}, or a room` : `${x.rooms} room${x.rooms > 1 ? 's' : ''}`} · ${cash(x.k.hotel[0])}–${cash(x.k.hotel[1])} a night`, x.parts.stay)}${row('Food, local transport and sights', `${cash(toUSD(dayMoney(x)[0], c.currency))}–${cash(toUSD(dayMoney(x)[1], c.currency))} a person a day`, x.parts.daily)}${x.parts.ski[1] ? row('Skiing', swCostWords(c, x.days, S.people), x.parts.ski) : ''}${x.parts.parks[1] ? row('Park tickets', fwCostWords(c, S.people), x.parts.parks) : ''}${x.parts.safari[1] ? row('Safari car and guide', 'Shared by up to six. Some camps include it, so ask', x.parts.safari) : ''}${x.parts.car[1] ? row('Rental car', `${cash(COSTS.car[0])}–${cash(COSTS.car[1])} a day with fuel`, x.parts.car) : ''}${x.parts.pass[1] ? row('Park pass', 'At the gate, or a year’s pass where that is less', x.parts.pass) : ''}</tbody><tfoot><tr><th>Estimated total</th><td>${cash(x.total[0])}–${cash(x.total[1])}</td></tr></tfoot></table>${note ? `<p class="info-note">${esc(note)}</p>` : ''}<p class="muted small-print">Rough averages. Peak season costs more.</p><div class="actions"><a class="btn" href="#/city/${c.id}">Explore ${esc(c.name)} ${icon('arrow')}</a>${cityAdd(c.id)}</div></div>`,
    `${c.name} costs`,
  );
}
function showBudgetMethod() {
  showModal(
    `<div class="modalcontent budget-math"><span class="eyebrow">How we estimate</span><h2>Good enough to dream with.</h2><p>These are rough planning numbers, not prices you can book. They’re here to tell you what’s realistic, like whether flights alone will eat a $1,000 budget.</p><ul class="method-list"><li><strong>Flights</strong> come from the distance between your city and the destination, matched to typical round-trip economy fares. Places far from a big airport add the small plane, bus, train or boat for the last stretch. Close to home it is a train or bus, or your own car.</li><li><strong>Driving from home</strong> is priced for the car, not for each person: fuel at your country’s pump price for the road there and back, plus tolls and parking for comfortable trips. Five to a car.</li><li><strong>Hotels</strong> are typical nightly prices for a double room, from a good guesthouse (thrifty) to a comfortable mid-range hotel. A traveller alone pays for the whole room, or picks a hostel bed: about a third of it, from the median prices of 59 cities. Two travellers share a room, a family of four in Canada and the US too, and you go home on the last day, so a week is six nights. A night train or ferry takes one more off.</li><li><strong>Daily spending</strong> covers food, local transport and ordinary sightseeing, from each city guide.</li><li><strong>Places where you need a car</strong> add a rental, unless you drive from home. It is one car, driven on to the next place.</li><li><strong>Safari parks</strong> add the park’s fee for your month and a vehicle with its guide, shared by up to six.</li><li><strong>National parks</strong> in Canada and the US add the gate price, by the car, or a year’s pass where that costs less.</li><li><strong>Ready-made trips</strong> fly into the first city and home from it, with a train, bus or flight between cities, by distance or at the usual fare where we know it.</li><li><strong>Seasons</strong> change the price when you pick a month or set trip dates. Each city has its own calendar of low, shoulder, high and peak months, from tourism-board calendars, school holidays and festivals. Hotels in peak season cost about ${Math.round((COSTS.seasonHotel.P / COSTS.seasonHotel.L - 1) * 100)}% more than in low season. Fares follow the summer and December holidays where you live. With no month picked, you see the year-round average.</li><li><strong>Exchange rates</strong> refresh each week from the Bank of Canada and the European Central Bank (a few currencies from fixed pegs or an open community feed). ${esc(fxAsOf(budgetCurrency()))}.</li></ul><p class="muted">Rounded editorial estimates informed by typical prices published on these sites. Check live prices before you book.</p><ul class="method-sources">${COSTS.sources.map((s) => `<li>${external(s.url, s.name + ' ↗')}</li>`).join('')}</ul></div>`,
    'How we estimate',
  );
}
