// The cruise's sheets: the ship, its day and its ports, on one page, and what to do when the ship has
// gone. What it does to the days is in src/cruise.js. Every answer is kept at once. Part of the last
// script (TAP_FILES).

// A port by the name on a booking: "Rome (Civitavecchia), Italy", "Palma de Mallorca".
function czFind(text, from = COSTS.ports) {
  const t = ` ${plain(text)} `;
  let best = null;
  for (const [id, p] of Object.entries(from))
    for (const [i, n] of [p.n || p.name, ...(p.a || p.alias || [])].entries()) {
      const at = t.includes(` ${plain(n)} `);
      // The port's own name wins over the city it stands in for.
      if (at && (!best || (i ? 0 : 1) > best.own || (!i === !!best.own && n.length > best.len)))
        best = { id, own: i ? 0 : 1, len: n.length };
    }
  return best?.id || '';
}
const czCityOf = (name) =>
  CITIES.find((c) => [c.name, shortName(c)].some((n) => plain(n) === plain(name)))?.id || '';
const czNewPort = (id, at = '', to = '') => ({
  p: id,
  n: '',
  go: COSTS.ports[id]?.c[0] || '',
  at,
  to,
  back: '',
});

// The day list of a booking, pasted: a line a day, with or without dates. { p, day, sail, off, ports }
const CZ_CLOCK =
  /\b([01]?\d|2[0-3])(?:[:.h]([0-5]\d))?\s*([ap])\.?m\b\.?|\b([01]?\d|2[0-3])[:.h]([0-5]\d)\b/gi;
const CZ_SEA = /\b(at sea|sea day|cruising|en mer|navigation)\b/i;
function czRead(text) {
  const days = [];
  let day = '';
  for (const raw of text.split(/\n+/)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const times = [...line.matchAll(CZ_CLOCK)].map(([, h, m, half, h2, m2]) => {
        let n = Number(h ?? h2);
        if (half) n = (n % 12) + (/p/i.test(half) ? 12 : 0);
        return `${String(n).padStart(2, '0')}:${m || m2 || '00'}`;
      }),
      // "Cruising Glacier Bay" is a day at sea with something to see.
      view = czFind(line, COSTS.cruise.views),
      sea = Boolean(view) || CZ_SEA.test(line),
      p = sea ? view : czFind(line);
    day ||= czReadDay(line);
    if (!sea && !p) {
      // Hours on the line under the port's name.
      const last = days.at(-1);
      if (times.length && last && !last.sea && !last.times.length) last.times = times;
      else if (times.length) {
        // A port we don't know, by its own name.
        const n = line
          .replace(CZ_CLOCK, ' ')
          .replace(
            /\b(day|mon|tue|wed|thu|fri|sat|sun)\w*\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\d+|[^\p{L}\s'’-]/giu,
            ' ',
          )
          .replace(/\b(arrive|depart|arrival|departure|to|from|at)s?\b/gi, ' ')
          .replace(/\s[-–]+\s/g, ' ')
          .replace(/ +/g, ' ')
          .trim();
        if (n.length > 2) days.push({ n: n.slice(0, 40), times });
      }
      continue;
    }
    days.push({ sea, p, times });
  }
  if (days.length < 3) return null;
  const first = days[0],
    last = days.at(-1),
    mid = days.slice(1, -1).map((x) =>
      x.sea
        ? { sea: true, p: x.p }
        : {
            ...(x.p ? czNewPort(x.p) : { p: '', n: x.n, go: czCityOf(x.n), back: '' }),
            at: x.times[0] || '',
            to: x.times[1] || '',
          },
    );
  return {
    p: first.p,
    end: last.p,
    day,
    sail: first.times.at(-1) || '',
    off: last.times[0] || '',
    ports: mid,
  };
}
// "Sat 8 May 2027", "May 8", "8/5/2027" is left alone: nobody can say which way round it is.
function czReadDay(line) {
  const M = MONTHS_LONG.map((m) => m.slice(0, 3).toLowerCase()),
    m =
      line.match(/\b(\d{1,2})(?:st|nd|rd|th)? ([A-Za-z]{3})[a-z]*\.?,?(?: (20\d\d))?/) ||
      line.match(/\b([A-Za-z]{3})[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b,?(?: (20\d\d))?/),
    iso = line.match(/\b20\d\d-\d\d-\d\d\b/)?.[0];
  if (iso) return iso;
  if (!m) return '';
  const [d, mon] = /\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]],
    i = M.indexOf(mon.toLowerCase());
  if (i < 0 || d < 1 || d > 31) return '';
  const today = tlToday(),
    on = (y) => `${y}-${String(i + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    y = Number(today.slice(0, 4));
  return m[3] ? on(m[3]) : on(y) < today ? on(y + 1) : on(y);
}

const czPorts = () => Object.entries(COSTS.ports).sort((a, b) => a[1].n.localeCompare(b[1].n));
const czClock = (k, i, label, v) =>
  `<div class="field"><label for="cz-${k}-${i}">${label}</label><input id="cz-${k}-${i}" type="time" data-cz="${k}" data-n="${i}" value="${esc(v)}"></div>`;
function czRowHtml(x, i) {
  const date = S.cruise.day
      ? stDate(tpShift(S.cruise.day, i + 1), { weekday: 'short', day: 'numeric', month: 'short' })
      : `Day ${i + 2}`,
    port = czPort(x.p),
    known = x.sea ? x.p || 'sea' : x.p || 'other',
    d = czDay(i + 1);
  return `<li class="cz-row"><div class="cz-row-top"><b>${esc(date)}</b><button type="button" class="iconbtn" data-action="cz-del" data-n="${i}" aria-label="Remove ${esc(date)}">${icon('close')}</button></div><div class="field"><select data-cz="p" data-n="${i}" id="cz-p-${i}" aria-label="${esc(date)}, where"><option value="sea" ${known === 'sea' ? 'selected' : ''}>At sea</option>${Object.entries(
    COSTS.cruise.views,
  )
    .map(
      ([id, v]) =>
        `<option value="${id}" ${known === id ? 'selected' : ''}>${esc(v.name)}, from the ship</option>`,
    )
    .join('')}${czPorts()
    .map(
      ([id, p]) => `<option value="${id}" ${known === id ? 'selected' : ''}>${esc(p.n)}</option>`,
    )
    .join(
      '',
    )}<option value="other" ${known === 'other' ? 'selected' : ''}>Another port</option></select></div>${
    x.sea
      ? ''
      : `${x.p ? '' : `<div class="field"><input id="cz-n-${i}" data-cz="n" data-n="${i}" maxlength="40" placeholder="Name of the port" aria-label="Name of the port" value="${esc(x.n)}"></div>`}<div class="cz-hours">${czClock('at', i, 'In', x.at)}${czClock('to', i, 'Leaves', x.to)}${czClock('back', i, 'On board by', x.back)}</div>${
          port?.c.length
            ? `<div class="wg-rides" role="radiogroup" aria-label="Spend the day in">${[
                ...port.c,
                '',
              ]
                .map(
                  (id) =>
                    `<label class="chip-radio"><input type="radio" name="cz-go-${i}" data-cz="go" data-n="${i}" value="${id}" ${x.go === id ? 'checked' : ''}><span>${esc(id ? shortName(C[id]) : 'Near the ship')}</span></label>`,
                )
                .join('')}</div>`
            : ''
        }${d?.kind === 'port' && d.say && x.to ? `<small class="cz-by">${icon('route')}Turn back by ${esc(lvClock(d.by))}${d.known ? '' : ', a guess: ride time not confirmed'}</small>` : ''}`
  }</li>`;
}
const czListHtml = () =>
  `<ol class="cz-rows">${S.cruise.ports.map(czRowHtml).join('')}</ol><button type="button" class="btn light small" data-action="cz-add">${icon('plus')} Add a day</button>`;
function czSheetHtml() {
  const z = S.cruise,
    from = [...new Set(S.trip)].filter((id) => C[id]),
    week = czWeekOf(z.p);
  return `<div class="cz-sheet"><h2 tabindex="-1">${icon('ship')} Your cruise</h2>${
    z.ports.length
      ? ''
      : `<p>Copy the day list from your booking. The rest fills itself in.</p><div class="field"><label for="cz-paste">Day list</label><textarea id="cz-paste" rows="4" placeholder="Sat 8 May  Barcelona  17:00&#10;Sun 9 May  Marseille  09:00  19:00&#10;Mon 10 May  At sea"></textarea></div><div class="actions"><button type="button" class="btn" data-action="cz-read">${icon('check')} Fill it in</button>${week ? `<button type="button" class="btn light" data-action="cz-week">${icon('ship')} Try a real week</button>` : ''}</div><p class="muted cz-said" role="status">${week ? `${esc(week.ship)}, 7 nights in ${esc(stDate(week.from, { month: 'long', year: 'numeric' }))}. Change anything.` : ''}</p>`
  }<div class="field"><label for="cz-ship">Ship</label><input id="cz-ship" data-cz="ship" maxlength="40" autocomplete="off" value="${esc(z.ship)}"></div><div class="tk-two"><div class="field"><label for="cz-city">Sails from</label><select id="cz-city" data-cz="city">${from.map((id) => `<option value="${id}" ${id === z.city ? 'selected' : ''}>${esc(shortName(C[id]))}</option>`).join('')}</select></div><div class="field"><label for="cz-day">Day</label><input id="cz-day" type="date" data-cz="day" min="${tlToday()}" value="${esc(z.day)}"></div></div><div class="cz-hours">${czClock('board', '', 'Boarding', z.board)}${czClock('sail', '', 'Leaves', z.sail)}${czClock('off', '', 'Back in', z.off)}</div><h3>Each day</h3><div class="cz-list">${czListHtml()}</div><div class="field"><label for="cz-fare">Paid for everyone (${esc(budgetCurrency())})</label><input id="cz-fare" type="number" inputmode="numeric" min="0" data-cz="fare" value="${z.fare || ''}"><small>For your costs. Stays on this phone.</small></div><div class="actions"><button type="button" class="btn" data-action="close-modal">Done</button><button type="button" class="btn text" data-action="cz-off">No cruise</button></div></div>`;
}
// The trip made to hold the cruise: a night in port before it, and the day it comes home.
function czFit() {
  const z = S.cruise,
    begun = S.startDate && tlToday() >= S.startDate;
  if (!z.ports.length || !S.trip.includes(z.city) || begun) return;
  const need = z.ports.length + 2;
  if (!z.day) {
    S.days = { ...S.days, [z.city]: Math.max(tfDays(z.city), z.gap + need) };
    return;
  }
  let gap = S.startDate ? czFrom() : -1;
  if (gap < 0 || gap + need > 60 || gap >= tfDays(z.city)) {
    gap = 1;
    const days = S.startDate ? tpDays(S.startDate, tkFirstDay(z.city)) : czBefore(),
      start = tpShift(z.day, -(days + gap));
    S.startDate = start < tlToday() ? tlToday() : start;
    gap = Math.max(0, czFrom());
  }
  z.gap = gap;
  S.days = { ...S.days, [z.city]: Math.max(tfDays(z.city), gap + need) };
}
// Days of the trip before the stay it sails from.
const czBefore = () =>
  S.trip.slice(0, S.trip.indexOf(S.cruise.city)).reduce((n, id) => n + tfDays(id) + 1, 0);
function czRedraw() {
  persist();
  if (location.hash.startsWith('#/trip')) rerenderTrip();
}
// Kept, and the trip fitted to it while nothing else hangs on its dates.
function czKeep(patch) {
  const was = S.cruise;
  S.cruise = cleanCruise({ ...S.cruise, ...patch, on: true });
  // The first ports, or the first day: the trip makes room. After that it only says what is off.
  if ((!was.ports.length && S.cruise.ports.length) || (!was.day && S.cruise.day)) czFit();
  loadCities(tripCities()).then(() => {
    czRedraw();
    const list = $('.cz-list');
    if (list && !list.contains(document.activeElement)) list.innerHTML = czListHtml();
  });
}
function czOpenSheet() {
  if (!S.cruise.on) {
    const city = S.trip.find((id) => czPortOf(id)) || S.trip[0];
    S.cruise = cleanCruise({ on: true, city, p: czPortOf(city) });
    czRedraw();
  }
  showModal(czSheetHtml(), 'Your cruise');
}
const czAgain = (focus = 'h2') => {
  const at = $('.cz-sheet');
  if (!at) return;
  at.outerHTML = czSheetHtml();
  $(`.cz-sheet ${focus}`)?.focus({ preventScroll: true });
};
// A real week from the port you leave from (data/ports.json).
const czWeekOf = (p) => COSTS.cruise.weeks[COSTS.ports[p]?.w];
function czWeek() {
  const week = czWeekOf(S.cruise.p),
    days = week.days.slice(0, -1),
    i = days.findIndex(([p]) => p === S.cruise.p),
    loop = [...days.slice(i), ...days.slice(0, i)],
    end = days[i];
  return {
    ship: week.ship,
    sail: end[2],
    off: end[1] || week.days.at(-1)[1],
    ports: loop.slice(1).map(([p, at, to]) => (at ? czNewPort(p, at, to) : { sea: true, p })),
    day: S.cruise.day || tpShift(week.from, i),
  };
}

// ---------------------------------------------------------------- the ship has gone
function czLateHtml() {
  const d = czAt(tlToday()) || czDays().find((x) => x.kind === 'port'),
    next = czDays().find((x) => x.k > (d?.k ?? 0) && x.kind !== 'sea'),
    home = budgetOrigin()?.country,
    step = (n, b, small) => `<li><i>${n}</i><span><b>${b}</b><small>${small}</small></span></li>`;
  return `<div class="help-sheet cz-late"><h2 tabindex="-1">Running late?</h2><p>Ring the port agent now. The number is on today’s sheet from your cabin. On the ship’s own tour, it waits for you.</p><h3>If the ship has gone</h3><ol class="cz-steps">${step(1, 'Go to the port agent', 'They speak to the ship. The crew often leaves passports from the cabin safe with them.')}${step(2, 'Call the cruise line', 'Ask where you may join again. Some countries don’t allow every port.')}${step(3, 'Call your insurer', 'Before you book anything. You pay for the way there yourself.')}${
    next
      ? step(
          4,
          `Meet it in ${esc(next.name)}`,
          `${next.date ? esc(stDate(next.date, { weekday: 'long' })) : 'Next stop'}, ${lvClock(next.at)}${next.back ? ` to ${lvClock(next.back)}` : ''}.`,
        )
      : ''
  }${step(next ? 5 : 4, 'No passport on you?', home === 'Canada' ? 'Canada’s emergency line, day and night: <a href="tel:+16139968885">+1 613 996 8885</a>. You need it to cross a border.' : 'Ring your embassy. You need it to cross a border.')}</ol></div>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="cz-"]'),
    a = b?.dataset.action,
    n = Number(b?.dataset.n);
  if (!a || !tapDone) return;
  if (a === 'cz-open') czOpenSheet();
  else if (a === 'cz-late') showModal(czLateHtml(), 'Running late, or missed the ship');
  else if (a === 'cz-read') {
    const r = czRead($('#cz-paste').value),
      say = $('.cz-said');
    if (!r)
      return void (say.textContent =
        'No days found there. Add them one by one below, or paste again.');
    const { end, ...z } = r,
      from = COSTS.ports[z.p]?.c.find((id) => S.trip.includes(id));
    czKeep({ ...z, p: z.p || S.cruise.p, city: from || S.cruise.city });
    czAgain();
    toast(
      end && end !== S.cruise.p
        ? 'It ends in another port. Add that city after this one for the way home.'
        : `${S.cruise.ports.length} days filled in. Check the hours.`,
    );
  } else if (a === 'cz-week') {
    czKeep(czWeek());
    czAgain();
  } else if (a === 'cz-add') {
    czKeep({ ports: [...S.cruise.ports, { sea: true }] });
    czFit();
    $('.cz-list').innerHTML = czListHtml();
    $(`#cz-p-${S.cruise.ports.length - 1}`)?.focus();
  } else if (a === 'cz-del') {
    czKeep({ ports: S.cruise.ports.filter((_, i) => i !== n) });
    $('.cz-list').innerHTML = czListHtml();
    $('.cz-list [data-action="cz-add"]').focus();
  } else if (a === 'cz-fix') {
    const z = S.cruise,
      first = S.trip[0];
    if (b.dataset.id === 'sooner') {
      S.days = { ...S.days, [first]: tfDays(first) + 1 };
      if (S.startDate) S.startDate = tpShift(S.startDate, -1);
      else z.gap++;
    } else if (b.dataset.id === 'longer') S.days = { ...S.days, [z.city]: tfDays(z.city) + 1 };
    else czFit();
    persist();
    rerenderTrip();
    chToast();
  } else if (a === 'cz-off') {
    const was = S.cruise;
    S.cruise = { on: false };
    closeModal('user');
    czRedraw();
    toast('No cruise now.', {
      label: 'Undo',
      run: () => {
        S.cruise = was;
        czRedraw();
      },
    });
  }
});
document.addEventListener('change', (e) => {
  const t = e.target,
    k = t.dataset?.cz;
  if (!k || !t.closest('.cz-sheet')) return;
  if (t.dataset.n === undefined || t.dataset.n === '') {
    const patch = { [k]: k === 'fare' ? Number(t.value) : t.value };
    if (k === 'city') patch.p = czPortOf(t.value);
    czKeep(patch);
    if (k === 'day' || k === 'city') $('.cz-list').innerHTML = czListHtml();
    return;
  }
  const i = Number(t.dataset.n),
    ports = S.cruise.ports.map((x) => ({ ...x })),
    x = ports[i];
  if (k === 'p')
    ports[i] =
      t.value === 'sea' || COSTS.cruise.views[t.value]
        ? { sea: true, p: t.value }
        : t.value === 'other'
          ? { p: '', n: '', go: '', at: x.at, to: x.to, back: x.back }
          : { ...czNewPort(t.value), at: x.at, to: x.to, back: x.back };
  else x[k] = t.value;
  // A port we don't know, in a city we do.
  if (k === 'n') x.go = czCityOf(t.value);
  czKeep({ ports });
  const focus = t.id ? `#${t.id}` : `[name="${t.name}"][value="${t.value}"]`;
  $('.cz-list').innerHTML = czListHtml();
  $(`.cz-list ${focus}`)?.focus({ preventScroll: true });
});
