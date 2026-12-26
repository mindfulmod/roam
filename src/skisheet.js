// The ski sheet: who skis, which days, and what to book by when, on one page. What it does to the days
// is in src/ski.js. Every tap is kept at once. Prices and rules come from data/ski.json, with the page
// each was read on; what nobody published is said to be missing, not guessed.

function swSheetHtml() {
  const towns = S.trip.map((id) => C[id]).filter((c) => swOf(c) && swTime(c)),
    { first, none } = swWho(),
    good = Math.max(0, S.people - first - none);
  const who = (mark, name, n, key) =>
    `<li>${swMark(mark)}<span>${name}</span>${
      key
        ? `<span class="stepper"><button type="button" data-action="sw-who" data-key="${key}" data-dir="-1" aria-label="Fewer: ${name}"${n ? '' : ' disabled'}>${icon('minus')}</button><strong>${n}</strong><button type="button" data-action="sw-who" data-key="${key}" data-dir="1" aria-label="More: ${name}"${good ? '' : ' disabled'}>${icon('plus')}</button></span>`
        : `<strong class="sw-n">${n}</strong>`
    }</li>`;
  return `<div class="ge-sheet sw-sheet"><h2 tabindex="-1">${icon('ski')} Ski days</h2><ul class="sw-who">${who('black', 'Can ski', good)}${who('green', 'First time', first, 'first')}${who('off', 'Not skiing', none, 'none')}</ul>${towns.map((c) => swTownHtml(c, towns.length > 1)).join('')}<div class="actions"><button type="button" class="btn" data-action="close-modal">Done</button><button type="button" class="btn text" data-action="sw-off">Not a ski trip</button></div></div>`;
}
function swTownHtml(c, many) {
  const k = c.ski || {},
    on = swDays(c),
    cur = (n) => priceFmt(n, c.currency),
    span = ([a, b]) => (a === b ? cur(a) : `${cur(a)} to ${cur(b)}`),
    day0 = on.length && S.startDate && swDate(c, on[0]),
    by = (n) => {
      const d = n && day0 && tpShift(day0, -n);
      return !d ? '' : d < tlToday() ? 'Book now' : `Book by ${psDay(d)}`;
    };
  const days = Array.from({ length: S.days[c.id] || c.days }, (_, i) => i + 1)
    .map((n) => {
      const date = swDate(c, n),
        is = on.includes(n),
        [top, num] = date
          ? [stDate(date, { weekday: 'short' }), Number(date.slice(8))]
          : ['Day', n];
      return `<button type="button" class="sw-day" data-action="sw-day" data-id="${c.id}" data-n="${n}" aria-pressed="${is}">${swMark(is ? 'black' : 'off')}<small>${esc(top)}</small><b>${num}</b></button>`;
    })
    .join('');
  const row = (ico, name, x, price, note) =>
    x &&
    `<li>${icon(ico)}<span><b>${name}</b>${price ? `<em>${price}</em>` : ''}<small>${esc(note)}</small>${x.url ? external(x.url, `${by(x.ahead) || 'See prices'} ↗`) : ''}</span></li>`;
  const book = [
    row(
      'ticket',
      'Lift passes',
      k.pass,
      k.pass && `${k.pass.sure ? '' : 'About '}${span(k.pass.cost)} a day`,
      k.pass &&
        `${k.pass.say}${k.pass.sure ? '' : ' Price not confirmed: the resort shows it for your dates.'}`,
    ),
    swWho().first &&
      row(
        'ski',
        'Beginner lessons',
        k.lesson,
        k.lesson?.cost && `${span(k.lesson.cost)} for ${k.lesson.days} days`,
        k.lesson?.cost
          ? `${k.lesson.say} Pass and skis are extra.`
          : 'Prices not checked here. Ask the ski school.',
      ),
    row('snow', 'Skis and boots', k.rent, k.rent && `${span(k.rent.cost)} a day`, k.rent?.say),
  ].filter(Boolean);
  const missing = [
    !k.pass && 'passes',
    swWho().first && !k.lesson?.cost && 'lessons',
    !k.rent && 'ski rental',
  ].filter(Boolean);
  const page = P[swOf(c).p]?.sourceUrls?.[0],
    season = k.season
      ? day0 && day0 > k.season[1]
        ? 'Dates for that winter aren’t out yet.'
        : `Open ${psDay(k.season[0])} to ${psDay(k.season[1])}, if the snow holds.${k.seasonNote ? ` ${k.seasonNote}` : ''}`
      : 'Season dates not checked here yet.';
  return `<section class="sw-town">${many ? `<h3>${esc(c.name)}</h3>` : ''}<div class="sw-days" role="group" aria-label="Ski days in ${esc(c.name)}">${days}</div>${book.length ? `<h3>Book</h3><ul class="sw-book">${book.join('')}</ul>` : ''}<h3>Stay well</h3><ul class="sw-book"><li>${icon('shield')}<span><b>Insurance that names skiing</b><small>${esc(k.rescue?.say || 'Ask about rescue on the slope, and skiing off the marked runs.')}</small>${k.rescue ? external(k.rescue.url, 'Where that is from ↗') : ''}</span></li><li>${icon('friends')}<span><b>People below you go first</b><small>Stop where others can see you. Never duck a rope.</small></span></li></ul><p class="sw-fine">${esc(season)}${missing.length ? ` Not checked for ${esc(shortName(c))}, and not in your total: ${esc(listNames(missing))}.` : ''} Read ${esc(psDay(swOf(c).checked))}.${!k.pass && page ? ` ${external(page, 'Look it up ↗')}` : ''}</p></section>`;
}
function swKeep(focus) {
  persist();
  if (location.hash.startsWith('#/trip')) rerenderTrip();
  const at = $('.sw-sheet');
  if (!at) return;
  at.outerHTML = swSheetHtml();
  // The one just tapped can be used up: then its neighbour.
  if (focus)
    ($(`.sw-sheet ${focus}:not([disabled])`) || $('.sw-sheet h2'))?.focus({ preventScroll: true });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="sw-"]'),
    a = b?.dataset.action;
  if (!a) return;
  if (a === 'sw-open') {
    if (!S.ski.on) {
      S.ski = { ...S.ski, on: true };
      swKeep();
    }
    showModal(swSheetHtml(), 'Ski days');
  } else if (a === 'sw-who') {
    const { key, dir } = b.dataset,
      who = swWho(),
      n = who[key] + Number(dir);
    if (n < 0 || (Number(dir) > 0 && who.first + who.none >= S.people)) return;
    S.ski = { ...S.ski, ...who, [key]: n };
    swKeep(`[data-key="${key}"][data-dir="${dir}"]`);
  } else if (a === 'sw-day') {
    const c = C[b.dataset.id],
      n = Number(b.dataset.n),
      has = swDays(c).includes(n),
      p = swOf(c).p,
      set = S.agreed[c.id]?.[n];
    S.ski = {
      ...S.ski,
      days: {
        ...S.ski.days,
        [c.id]: has ? swDays(c).filter((x) => x !== n) : [...swDays(c), n].sort((x, y) => x - y),
      },
    };
    // A day set by hand, or shared, is changed as a day is.
    if (set) dySet(c.id, n, has ? set.filter(([id]) => id !== p) : [[p, ''], ...set]);
    swKeep(`[data-n="${n}"]`);
  } else if (a === 'sw-off') {
    const was = S.ski;
    S.ski = { ...was, on: false };
    closeModal('user');
    swKeep();
    toast('No ski days now.', {
      label: 'Undo',
      run: () => {
        S.ski = was;
        swKeep();
      },
    });
  }
});
