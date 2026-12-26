// The sheet for a day at a theme park: which day, when to buy, the hours, and folded below them what
// is only needed once: skipping lines, storms, food, meeting again. Facts from data/parks.json; what
// a park has not published yet is said to be missing.

// How full a day is likely to be: 'calm' in the middle of the week, 'busy' on weekends and holidays.
function fwCrowd(c, date) {
  if (!date) return '';
  const w = hdWeekday(date);
  return w === 0 || w === 6 || hdOn(c, date) ? 'busy' : w > 1 && w < 5 ? 'calm' : '';
}
const FW_FOLK = { calm: 1, '': 2, busy: 3 };
// One, two or three people in line.
const fwFolk = (k) =>
  `<svg class="fw-folk ${k || 'mid'}" viewBox="0 0 30 14" aria-hidden="true" focusable="false">${[0, 1, 2].map((i) => `<g class="${i < FW_FOLK[k] ? 'on' : ''}"><circle cx="${5 + i * 10}" cy="4" r="2.6"/><path d="M${1.5 + i * 10} 13a3.5 4.5 0 0 1 7 0z"/></g>`).join('')}</svg>`.replace(
    /\.(\d)00/g,
    '.$1',
  );

function fwDaysHtml(p, on) {
  const c = C[p.cityId],
    total = S.days[c.id] || c.days,
    bins = citySchedule(c).bins;
  return `<div class="fw-days" role="group" aria-label="Which day">${Array.from(
    { length: total },
    (_, i) => {
      const n = i + 1,
        date = S.startDate ? tpShift(tkFirstDay(c.id), i) : '',
        k = fwCrowd(c, date),
        edge = bins[i]?.edge,
        [top, num] = date
          ? [stDate(date, { weekday: 'short' }), Number(date.slice(8))]
          : ['Day', n],
        say = [
          dyWords(c.id, n),
          edge && 'you fly this day',
          { calm: 'quieter', busy: 'busy' }[k],
        ].filter(Boolean);
      return `<button type="button" class="fw-day${edge ? ' edge' : ''}" data-action="fw-put" data-id="${p.id}" data-n="${n}" aria-pressed="${on?.n === n}" aria-label="${esc(say.join(', '))}"><small>${esc(top)}</small><b>${num}</b>${edge ? icon('plane') : date ? fwFolk(k) : ''}</button>`;
    },
  ).join(
    '',
  )}</div>${S.startDate ? `<p class="fw-key">${fwFolk('calm')} quieter ${fwFolk('busy')} busy</p>` : ''}`;
}
function fwSheetHtml(id) {
  const p = P[id],
    c = C[p.cityId],
    k = p.fw,
    mine = S.trip.includes(c.id),
    on = mine ? fwDayOf(c, id) : null,
    date = on?.date || '',
    o = fwOpens(p, date),
    n = S.people,
    money = (l) => l.map((x) => cash(toUSD(x, c.currency) * n)).join(' to '),
    shut = (k.shut || []).filter(([, a, b]) => date && date >= a && date <= b).map(([t]) => t),
    row = (ico, t, sub, url, go) =>
      `<li>${icon(ico)}<span><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}${url ? external(url, `${go} ↗`) : ''}</span></li>`,
    fold = (ico, t, body) =>
      body
        ? `<details class="soft-fold fw-fold" data-keep="fw-${ico}"><summary>${icon(ico)}${t}</summary>${body}</details>`
        : '',
    line = (t) => (t ? `<p>${esc(t)}</p>` : ''),
    bed = nuPoint(S.stays[c.id]),
    by = bed && nuBy(fwGate(p), bed, nuPoint(p), c);
  const tickets = `<ul class="fw-book">${row(
    'ticket',
    o ? `Tickets ${bwTicketLine(o).replace(/^Opens?/, 'open')}` : 'Tickets',
    `${fwSpan(k.cost, c.currency)} an adult.${n > 1 ? ` For ${n}, ${money(k.cost)}.` : ''} ${k.how}`,
    k.tickets,
    'The park’s own tickets',
  )}${k.book ? row('calendar', k.book.say, 'Needed as well as the ticket', k.book.url, 'Reserve it') : ''}</ul>`;
  const unknown = !date || date > (k.until || '');
  return `<div class="ge-sheet fw-sheet">${fwPic(k.look, 1140)}<h2 tabindex="-1">${esc(p.name)}</h2>${
    mine
      ? `<h3>${on ? 'Your day' : 'Which day?'}</h3>${fwDaysHtml(p, on)}`
      : `<p class="fw-key">Add ${esc(c.name)} to your trip to pick a day.</p>${cityAdd(c.id)}`
  }${shut.length ? `<p class="fw-shut">${icon('ban')}<span>Closed that day: ${esc(listNames(shut))}. ${external(k.via, 'Read in December ↗')}</span></p>` : ''}${tickets}<h3>The day</h3><ol class="fw-steps">${
    by != null ? fwRow({ at: nuFive(by), ico: 'walk', t: 'Leave your stay', sub: '' }) : ''
  }${fwSteps(p, date).map(fwRow).join('')}</ol>${fold(
    'clock',
    'Shorter lines',
    `${k.timed ? `<p>${esc(k.timed.say)} ${external(k.timed.url, 'How it works ↗')}</p>` : ''}<p><b>${esc(k.skip.name)}</b>: ${k.skip.cost ? `${fwSpan(k.skip.cost, c.currency, k.skip.from)} ` : ''}${esc(k.skip.say)}. ${external(k.skip.url, 'See it ↗')}</p>${line('The first hour and the evening are free, and nearly as good.')}`,
  )}${fold(
    'storm',
    'Heat and storms',
    k.storm || k.move
      ? `${line(k.storm)}${k.move ? `<p>${external(k.move, 'How to change the date ↗')}</p>` : ''}`
      : '',
  )}${fold('food', 'Food, and going out', line(k.food) + line(k.back) + line(k.kids))}${
    n > 1
      ? fold(
          'friends',
          'If you split up',
          line(
            `Meet here: ${k.meet.charAt(0).toLowerCase()}${k.meet.slice(1)}. Pick an hour before you part: signal can be slow in a crowd.`,
          ),
        )
      : ''
  }${k.home ? fold('train', 'Getting back', `${line(`${k.home.by}${k.home.min ? `. About ${k.home.min} minutes to ${k.home.to}` : ''}.`)}${k.home.last ? `<p>${esc(fwLast(k).replace(/^./, (x) => x.toUpperCase()))}, by the ${esc(k.home.asof)} timetable. ${external(k.home.url, 'Check it ↗')}</p>` : ''}`) : ''}<p class="fw-fine">${
    unknown
      ? 'Prices and hours for your date may not be out yet. These are from December 2026. '
      : ''
  }Hours are a guide.${k.via && !shut.length ? ` Some of this was read ${external(k.via, 'here ↗')}, not on the park’s own page.` : ''}</p><div class="actions"><button type="button" class="btn" data-action="close-modal">Done</button>${on ? `<button type="button" class="btn text" data-action="fw-off" data-id="${id}">Take it off</button>` : ''}</div></div>`;
}
function fwKeep(id, focus) {
  const at = $('.fw-sheet');
  if (!at) return;
  const open = $$('.fw-sheet details[open]').map((d) => d.dataset.keep);
  at.outerHTML = fwSheetHtml(id);
  for (const k of open) $(`.fw-sheet details[data-keep="${k}"]`)?.setAttribute('open', '');
  ($(focus) || $('.fw-sheet h2'))?.focus({ preventScroll: true });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="fw-"]');
  if (!b) return;
  const { action, id, n } = b.dataset;
  if (!P[id]) return;
  if (action === 'fw-open') {
    if (!withCities([P[id].cityId], () => showModal(fwSheetHtml(id), P[id].name))) return;
    showModal(fwSheetHtml(id), P[id].name);
  } else if (action === 'fw-put') {
    fwPut(id, Number(n));
    fwKeep(id, `.fw-day[data-n="${n}"]`);
  } else if (action === 'fw-off') {
    fwOff(id);
    fwKeep(id);
  }
});
const fwSpan = ([a, b], cur, from) =>
  a === b
    ? `${from ? 'from ' : ''}${priceFmt(a, cur)}`
    : `${priceFmt(a, cur)} to ${priceFmt(b, cur)}`;
function fwOff(id) {
  const c = C[P[id].cityId],
    was = { set: S.agreed[c.id] && structuredClone(S.agreed[c.id]), saved: [...S.saved] },
    set = S.agreed[c.id] || {},
    loose = !dyShared() && Object.values(set).every((l) => l.every(([x]) => fwIs(P[x])));
  S.saved = S.saved.filter((x) => x !== id);
  for (const [n, l] of Object.entries(set)) {
    if (!l.some(([x]) => x === id)) continue;
    if (loose) delete set[n];
    else
      dySet(
        c.id,
        Number(n),
        l.filter(([x]) => x !== id),
      );
  }
  if (loose && !Object.keys(set).length) delete S.agreed[c.id];
  persist();
  dyRedraw();
  plChanged(S.with);
  toast(`${P[id].name} is off your days.`, { label: 'Undo', run: () => fwBack(c.id, was) });
}
