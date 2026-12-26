// "Change the trip": move it, make it shorter, swap a city, plan without a friend, put it on hold or call
// it off. Each shows what would change before it does, and each can be taken back (src/changed.js).
// Part of the last script (TAP_FILES in scripts/app-files.mjs).
let ch = null; // what is being tried: { view, date, days: {id: n}, trip, out, q }

// How the trip would be with `patch`, without changing it.
function chTry(patch, run) {
  const was = {};
  for (const k of Object.keys(patch)) was[k] = S[k];
  Object.assign(S, patch);
  try {
    return run();
  } finally {
    Object.assign(S, was);
  }
}
const chLen = () => totalDays() + transferDays();
function chFacts() {
  const fests = new Set(),
    list = rdDayList();
  if (S.startDate)
    list.forEach((d, i) => {
      const c = d.to || d.city;
      for (const f of hdFests(c, tpShift(S.startDate, i))) fests.add(f.name || f.what);
    });
  const m = S.startDate ? Number(S.startDate.slice(5, 7)) : 0,
    hot = pkStops()
      .map((s) => pkWeather(s.c, s.months)?.hi)
      .filter((x) => x != null);
  return {
    each: tripCost().est / S.people,
    fests,
    say: m ? psMonthInfo(m).say : [],
    hi: hot.length ? Math.max(...hot) : null,
    days: chLen(),
    places: new Map(list.flatMap((d) => d.items || []).map((p) => [p.id, p.name])),
  };
}
// What is different, as short lines with a picture each.
function chDiff(patch) {
  const now = chFacts(),
    then = chTry(patch, chFacts),
    lost = (a, b) => [...a].filter((x) => !b.has(x)),
    miss = lost(now.fests, then.fests),
    gain = lost(then.fests, now.fests),
    off = lost(now.places.keys(), then.places).map((id) => now.places.get(id)),
    was = JSON.parse(JSON.stringify({ ...S, old: undefined })),
    loose = Object.keys(chLoosen(was, { ...S, ...patch })).length,
    some = (list) =>
      list.length > 3
        ? `${list.slice(0, 2).join(', ')} and ${list.length - 2} more`
        : listNames(list),
    price = (n) => cash(n),
    rows = [];
  if (price(now.each) !== price(then.each))
    rows.push([
      'wallet',
      `About ${price(then.each)}${S.people > 1 ? ' each' : ''}`,
      `was ${price(now.each)}`,
    ]);
  if (then.hi != null && (now.hi !== then.hi || now.say.join() !== then.say.join()))
    rows.push([
      'thermo',
      `Up to ${then.hi}°${then.say.length ? `, ${then.say.join(', ')}` : ''}`,
      now.hi != null && now.hi !== then.hi ? `was ${now.hi}°` : '',
    ]);
  if (gain.length) rows.push(['star', `You catch ${some(gain)}`, '']);
  if (miss.length) rows.push(['calendar', `You miss ${some(miss)}`, '']);
  // The one date that doesn't move with the others (src/bigday.js).
  if (chTry(patch, wgOut) && !wgOut()) rows.unshift(['rings', `You miss ${wgName()}`, '']);
  if (off.length)
    rows.push(['pin', `${off.length} place${off.length > 1 ? 's' : ''} won’t fit`, some(off)]);
  if (loose)
    rows.push(['ticket', `${loose} booking${loose > 1 ? 's' : ''} to change`, 'We’ll list them']);
  return rows.length
    ? `<ul class="chg-diff" aria-live="polite">${rows.map(([i, t, s]) => `<li>${icon(i)}<span><b>${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ''}</span></li>`).join('')}</ul>`
    : '';
}

// ---------------------------------------------------------------- the ways to change it
const chOnTrip = () => {
  const d = rdDates();
  return Boolean(d && d.today >= d.first && d.today <= d.all);
};
function chMenu() {
  const on = chOnTrip(),
    tile = (id, ico, t) =>
      `<button type="button" class="chg-tile" data-action="chg-go" data-id="${id}">${icon(ico)}<span>${t}</span></button>`,
    // While you are on it, its first day has been.
    backs = on ? [] : chBack();
  return `<h2 tabindex="-1">Change the trip</h2>${chShared() ? `<p class="chg-sub">${icon('friends')} Everyone on it sees a change</p>` : ''}<div class="chg-tiles">${
    on ? '' : tile('move', 'calendar', S.startDate ? 'Move the dates' : 'Pick dates')
  }${tile('days', 'clock', 'Shorter or longer')}${tile('swap', 'shuffle', 'Swap a city')}${
    S.people > 1 ? tile('who', 'friends', 'Someone can’t come') : ''
  }${on ? '' : tile('hold', 'moon', 'Put it on hold') + tile('off', 'close', 'Call it off')}${S.hush.on || on ? '' : `<button type="button" class="chg-tile" data-action="qt-open" data-id="start">${icon('gift')}<span>Keep it a surprise</span></button>`}</div>${
    backs.length
      ? `<h3 class="chg-h3">Take a change back</h3><ul class="chg-backs">${backs
          .map(
            (u, i) =>
              `<li><span><b>You ${esc(u.say)}</b><small>${esc(plAgo(new Date(u.at).toISOString()))}</small></span><button type="button" class="btn light small" data-action="chg-undo" data-n="${i}">Undo${i ? '<span class="sr-only"> this and the ones after it</span>' : ''}</button></li>`,
          )
          .join('')}</ul>`
      : ''
  }`;
}
const chShared = () => plTabOn() && Boolean(geTrip());

function chAdd(iso, unit, n) {
  if (unit === 'day') return tpShift(iso, n);
  const [y, m, d] = iso.split('-').map(Number),
    last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last), 12)).toISOString().slice(0, 10);
}
function chMoveHtml() {
  const from = S.startDate || chHeldFrom(),
    chips = from
      ? [
          ['A week later', 'day', 7],
          ['A month later', 'month', 1],
          ['A month sooner', 'month', -1],
          ['A year later', 'month', 12],
        ]
          .map(([t, u, n]) => [t, chAdd(from, u, n)])
          .filter(([, d]) => d >= tlToday())
      : [],
    ok = ch.date && ch.date !== S.startDate,
    patch = { startDate: ch.date, hold: '' };
  return `<h2 tabindex="-1">${S.hold ? 'Pick it up again' : S.startDate ? 'Move the dates' : 'Pick dates'}</h2><div class="chg-chips">${chips
    .map(
      ([t, d]) =>
        `<button type="button" class="chip${ch.date === d ? ' active' : ''}" data-action="chg-date" data-id="${d}" aria-pressed="${ch.date === d}">${t}</button>`,
    )
    .join(
      '',
    )}</div><div class="field"><label for="chg-date">First day</label><input type="date" id="chg-date" min="${tlToday()}" value="${esc(ch.date)}"></div>${
    ch.date
      ? `<p class="chg-span">${icon('route')} ${esc(psDay(ch.date))} → ${esc(psDay(tpShift(ch.date, chLen() - 1)))}</p>`
      : ''
  }${ok && S.startDate ? chDiff(patch) : ''}<button type="button" class="btn" data-action="chg-move"${ok ? '' : ' disabled'}>${icon('check')} ${
    ok ? `Start ${esc(psDay(ch.date))}` : 'Pick a day'
  }</button>${S.hold ? `<button type="button" class="btn text" data-action="chg-nodate">No dates yet</button>` : ''}`;
}

// Fewer days come off where you have the most of what people usually stay, more go where you have least.
function chShare(want) {
  const ids = ch.trip,
    moves = chTry({ trip: ids, back: ids.includes(S.back) ? S.back : '' }, transferDays),
    d = { ...ch.days },
    all = () => ids.reduce((n, id) => n + d[id], 0) + moves,
    least = (id) => ltLeast(id) || 1;
  for (let left = 400; left && all() !== want; left--) {
    const down = all() > want,
      can = ids.filter((id) => (down ? d[id] > least(id) : d[id] < DAYS_MAX));
    if (!can.length) break;
    const pick = can.reduce((a, b) => {
      const [x, y] = [d[a] / C[a].days, d[b] / C[b].days];
      return down ? (y > x || (y === x && d[b] > d[a]) ? b : a) : y < x ? b : a;
    });
    d[pick] += down ? -1 : 1;
  }
  ch.days = d;
  return all();
}
const chPatch = () => ({
  trip: ch.trip,
  days: { ...S.days, ...ch.days },
  back: ch.trip.includes(S.back) ? S.back : '',
  firm: ch.trip.includes(S.firm) ? S.firm : '',
});
function chDaysHtml() {
  const was = chLen(),
    now = chTry(chPatch(), chLen),
    step = (act, id, dir, label, off) =>
      `<button type="button" class="iconbtn" data-action="${act}" data-id="${id}" data-dir="${dir}" aria-label="${esc(label)}"${off ? ' disabled' : ''}>${icon(dir > 0 ? 'plus' : 'minus')}</button>`,
    tight = ch.trip.length > 1 && ch.trip.every((id) => ch.days[id] <= (ltLeast(id) || 1)),
    same =
      JSON.stringify(ch.trip.map((id) => [id, ch.days[id]])) ===
      JSON.stringify(S.trip.map((id) => [id, tfDays(id)])),
    held = S.trip.slice(0, ltStuck());
  return `<h2 tabindex="-1">Shorter or longer</h2><div class="chg-total ps-step">${step('chg-all', '', -1, 'One day fewer', tight)}<span aria-live="polite"><b>${now}</b> days</span>${step('chg-all', '', 1, 'One day more')}</div><ul class="chg-cities">${ch.trip
    .map(
      (id) =>
        `<li>${photoTag(id, '', true, true)}<b>${esc(shortName(C[id]))}</b><span class="ps-step">${step('chg-one', id, -1, `Fewer days in ${C[id].name}`, ch.days[id] <= (ltLeast(id) || 1))}<span>${ch.days[id]}</span>${step('chg-one', id, 1, `More days in ${C[id].name}`, ch.days[id] >= DAYS_MAX)}</span>${ch.trip.length > 1 && !held.includes(id) ? `<button type="button" class="iconbtn" data-action="chg-cut" data-id="${id}" aria-label="Leave out ${esc(C[id].name)}">${icon('close')}</button>` : '<span></span>'}</li>`,
    )
    .join(
      '',
    )}</ul>${tight ? `<p class="chg-sub">${icon('info')} One city fewer would feel calmer</p>` : ''}${same ? '' : chDiff(chPatch())}<button type="button" class="btn" data-action="chg-days"${same ? ' disabled' : ''}>${icon('check')} ${same ? `${was} days now` : `Make it ${now} days`}</button>`;
}

function chSwapHtml() {
  const held = S.trip.slice(0, ltStuck()),
    can = S.trip.filter((id) => C[id] && !held.includes(id));
  if (!ch.out || !can.includes(ch.out))
    return `<h2 tabindex="-1">Swap a city</h2><p class="chg-sub">Which one goes?</p>${
      can.length
        ? `<ul class="chg-picks">${can.map((id) => `<li><button type="button" data-action="chg-out" data-id="${id}">${photoTag(id, '', true, true)}<b>${esc(shortName(C[id]))}</b><small>${tfDays(id)} day${tfDays(id) > 1 ? 's' : ''}</small></button></li>`).join('')}</ul>`
        : '<p>You have been to all of them.</p>'
    }`;
  const c = C[ch.out];
  return `<h2 tabindex="-1">Instead of ${esc(shortName(c))}</h2><div class="field"><label for="chg-q">Any city</label><input type="search" id="chg-q" autocomplete="off" placeholder="Search" value="${esc(ch.q || '')}"></div><div id="chg-found">${chFoundHtml()}</div>`;
}
function chFoundHtml() {
  const c = C[ch.out],
    q = (ch.q || '').trim(),
    // Near the stops around it, loved first.
    near = CITIES.filter((x) => !S.trip.includes(x.id) && hav(c, x) < 500)
      .map((x) => [
        x,
        hav(c, x) / 100 +
          (x.country === c.country ? 0 : 4) +
          (cityRanking(x, 'tourism')?.rank ?? 600) / 100,
      ])
      .sort((a, b) => a[1] - b[1])
      .map(([x]) => x),
    list = (
      q
        ? forgive(
            CITIES.filter((x) => !S.trip.includes(x.id)),
            q,
            'pick',
            pickCityNames,
            pickCityMore,
          )
        : near
    ).slice(0, 6);
  return list.length
    ? `<ul class="chg-picks">${list.map((x) => `<li><button type="button" data-action="chg-in" data-id="${x.id}">${photoTag(x.id, '', true, true)}<b>${esc(shortName(x))}</b><small>${esc(x.country)}</small></button></li>`).join('')}</ul>`
    : `<p class="chg-sub">${q ? 'Not in the guide yet.' : 'Search for a city.'}</p>`;
}
function chSwapIn(id) {
  const at = S.trip.indexOf(ch.out),
    gone = ch.out;
  if (at < 0 || !validCity(id) || S.trip.includes(id)) return;
  const kept = S.saved.some((p) => P[p]?.cityId === gone);
  S.trip = S.trip.map((x) => (x === gone ? id : x));
  S.days = { ...S.days, [id]: tfDays(gone) };
  if (S.back === gone) S.back = id;
  if (S.firm === gone) S.firm = id;
  chDone(kept ? `Your ${shortName(C[gone])} places stay saved.` : '');
}

// ---------------------------------------------------------------- one of you can't come
// With friends: nobody can take another off a trip. What the others can do is stop counting on them for
// what is booked, and see what it does to the price.
const chTheirs = (plan, id) =>
  plan.items.filter(
    (i) =>
      i.kind === 'booking' &&
      (!i.from || i.from >= tlToday()) &&
      plComing(plan, i).includes(id) &&
      plComing(plan, i).length > 1,
  );
function chWhoHtml() {
  const plan = chShared() && plView(S.with);
  if (!plan) {
    const n = ch.n ?? S.people - 1,
      each = (k) => chTry({ people: k }, () => tripCost().est / k);
    return `<h2 tabindex="-1">Someone can’t come</h2><div class="chg-total ps-step"><button type="button" class="iconbtn" data-action="chg-n" data-dir="-1" aria-label="One fewer"${n < 2 ? ' disabled' : ''}>${icon('minus')}</button><span aria-live="polite"><b>${n}</b> going</span><button type="button" class="iconbtn" data-action="chg-n" data-dir="1" aria-label="One more"${n >= S.people ? ' disabled' : ''}>${icon('plus')}</button></div><ul class="chg-diff"><li>${icon('wallet')}<span><b>About ${esc(cash(each(n)))}${n > 1 ? ' each' : ''}</b><small>was ${esc(cash(each(S.people)))} each</small></span></li><li>${icon('key')}<span><b>Check rooms and tickets</b><small>They are booked for ${S.people}</small></span></li></ul><button type="button" class="btn" data-action="chg-people"${n === S.people ? ' disabled' : ''}>${icon('check')} Plan for ${n}</button>`;
  }
  const who = plActive(plan).find((t) => t.id === ch.who);
  if (!who)
    return `<h2 tabindex="-1">Who can’t come?</h2><ul class="chg-picks">${plMeFirst(
      plActive(plan).map((t) => t.id),
    )
      .map(
        (id) =>
          `<li><button type="button" data-action="${id === plMe() ? 'chg-leave' : 'chg-who'}" data-id="${id}">${geFace(plan, id)}<b>${id === plMe() ? 'Me' : esc(plName(plan, id))}</b></button></li>`,
      )
      .join('')}</ul>`;
  const list = chTheirs(plan, who.id),
    name = esc(plName(plan, who.id)),
    rows = list
      .map((i) => {
        const ids = plComing(plan, i),
          less = ids.filter((x) => x !== who.id),
          split = i.amount !== null && !i.per_person;
        return `<li>${icon(PL_TYPE_ICON[i.type] || 'receipt')}<span><b>${esc(i.title)}</b><small>${split ? `${esc(plMoney(Math.round(i.amount / cgAll(plan, less)), i.currency))} each, was ${esc(plMoney(Math.round(i.amount / cgAll(plan, ids)), i.currency))}` : i.done ? `Booked for ${cgAll(plan, ids)}` : 'Not booked yet'}</small></span></li>`;
      })
      .join('');
  return `<h2 tabindex="-1">Without ${name}</h2>${
    rows
      ? `<ul class="chg-diff">${rows}</ul><button type="button" class="btn" data-action="chg-without" data-id="${who.id}">${icon('check')} Take ${name} off ${list.length > 1 ? `these ${list.length}` : 'it'}</button>`
      : `<p class="chg-sub">${icon('check')} Not counted on any booking</p>`
  }<p class="chg-sub">${icon('info')} ${name} can leave the trip on their own phone, under Change the trip.</p>`;
}

// ---------------------------------------------------------------- on hold, called off
function chStopHtml(off) {
  const n = Object.keys(chLoosen(JSON.parse(JSON.stringify(S)), { ...S, startDate: '' })).length,
    line = (i, t) => `<li>${icon(i)}<span>${t}</span></li>`;
  return `<h2 tabindex="-1">${off ? 'Call it off?' : 'Put it on hold?'}</h2><ul class="chg-diff">${line('kept', '<b>Your plan is kept</b>')}${line('quiet', '<b>No countdown, no reminders</b>')}${n ? line('ticket', `<b>${n} booking${n > 1 ? 's' : ''} still stand${n > 1 ? '' : 's'}</b><small>We’ll list what to cancel or move</small>`) : ''}${chShared() ? line('friends', '<b>For all of you</b><small>Anyone can pick it up again</small>') : ''}</ul><button type="button" class="btn" data-action="chg-stop" data-id="${off ? 'off' : 'hold'}">${off ? 'Call it off' : 'Put it on hold'}</button>`;
}

// What is sure about changing and cancelling, read on official pages in December 2026. The rest is up to
// each booking, and the sheet says so.
function chFactsHtml() {
  const lands = S.trip.map((id) => C[id]?.country),
    home = budgetOrigin()?.country || '',
    any = (set) => [home, ...lands].some((x) => set.has(x)),
    row = (i, t, s, url, src) =>
      `<li>${icon(i)}<span><b>${t}</b><small>${s}${url ? ` ${external(url, `${src} ↗`)}` : ''}</small></span></li>`;
  return `<h2 tabindex="-1">Before you cancel</h2><ul class="chg-diff">${row('calendar', 'Ask to move it first', 'A new date can cost less than a refund you don’t get.')}${row('receipt', 'Look for “free until”', 'Your confirmation email has the last free day.')}${
    any(DL_US)
      ? row(
          'plane',
          'Just booked a US flight?',
          'Within 24 hours the airline must cancel it for free, or let you hold it unpaid, if you booked with it at least 7 days before take-off. Not for travel agents.',
          'https://www.transportation.gov/individuals/aviation-consumer-protection/refunds',
          'US DOT',
        )
      : ''
  }${
    any(new Set([...DL_EU].filter((x) => x !== 'Switzerland')))
      ? row(
          'ban',
          'No 14 days in the EU',
          'The right to change your mind online leaves out hotels, planes and trains.',
          'https://europa.eu/youreurope/citizens/consumers/shopping/returns/index_en.htm',
          'Your Europe',
        )
      : ''
  }${
    lands.includes('Japan')
      ? row(
          'train',
          'Shinkansen on Smart EX',
          'Change it as often as you like until it leaves, before you pick up the ticket. The fare can differ, and Hayatoku fares have their own rules.',
          'https://smart-ex.jp/en/reservation/change/',
          'Smart EX',
        )
      : ''
  }${
    home === 'Canada'
      ? row(
          'shield',
          'Cancellation insurance',
          'It only counts when you cancel before the trip starts. Your policy lists the reasons it takes.',
          'https://travel.gc.ca/travelling/documents/travel-insurance',
          'travel.gc.ca',
        )
      : ''
  }</ul><p class="chg-fine">Checked Dec 2026. We have not checked your own bookings: each one’s rules decide.</p>`;
}

// ---------------------------------------------------------------- the sheet
const CH_VIEWS = {
  menu: chMenu,
  move: chMoveHtml,
  again: chMoveHtml,
  days: chDaysHtml,
  swap: chSwapHtml,
  who: chWhoHtml,
  hold: () => chStopHtml(false),
  off: () => chStopHtml(true),
  facts: chFactsHtml,
};
function chDraw(focus = '') {
  const back =
      ch.view !== 'menu' && !['again', 'facts'].includes(ch.view)
        ? `<button type="button" class="btn text small chg-back" data-action="chg-go" data-id="menu">${icon('left')} All changes</button>`
        : '',
    html = `<div class="chg-sheet">${back}${CH_VIEWS[ch.view]()}</div>`,
    at = $('.chg-sheet');
  if (at) at.outerHTML = html;
  else showModal(html, 'Change the trip');
  if (at)
    ((focus && $(`.chg-sheet ${focus}:not([disabled])`)) || $('.chg-sheet h2')).focus({
      preventScroll: true,
    });
}
function chView(view) {
  const from = chHeldFrom();
  ch = {
    view: CH_VIEWS[view] ? view : 'menu',
    date: view === 'again' && from > tlToday() ? from : S.hold ? '' : S.startDate,
    trip: S.trip.filter((id) => C[id]),
    days: Object.fromEntries(S.trip.filter((id) => C[id]).map((id) => [id, tfDays(id)])),
  };
  chDraw();
  if ($('.modal')) $('.modal').scrollTop = 0;
}
// Every change ends here: kept, the page drawn again from its top, and Undo.
function chDone(more = '') {
  persist();
  closeModal();
  tripTab = 'plan';
  if (location.hash === '#/trip') renderTrip();
  else location.hash = '#/trip';
  window.scrollTo({ top: 0, behavior: 'instant' });
  chToast(more);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="chg-"]');
  if (!b || !tapDone) return;
  const { action, id, dir, n } = b.dataset,
    again = `[data-action="${action}"][data-id="${id || ''}"]${dir ? `[data-dir="${dir}"]` : ''}`;
  if (action === 'chg-open') return chView(id);
  if (!ch) return;
  if (action === 'chg-go') chView(id);
  else if (action === 'chg-undo') {
    closeModal();
    chUndo(Number(n));
    toast('Taken back.');
  } else if (action === 'chg-date') {
    ch.date = id;
    chDraw(again);
  } else if (action === 'chg-move' && ch.date) {
    Object.assign(S, { startDate: ch.date, hold: '' });
    chDone();
  } else if (action === 'chg-nodate') {
    S.hold = '';
    chDone();
  } else if (action === 'chg-all') {
    chShare(chTry(chPatch(), chLen) + Number(dir));
    chDraw(`[data-action="chg-all"][data-dir="${dir}"]`);
  } else if (action === 'chg-one') {
    ch.days[id] = Math.min(DAYS_MAX, Math.max(ltLeast(id) || 1, ch.days[id] + Number(dir)));
    chDraw(again);
  } else if (action === 'chg-cut') {
    ch.trip = ch.trip.filter((x) => x !== id);
    chDraw();
  } else if (action === 'chg-days') {
    Object.assign(S, chPatch());
    chDone();
  } else if (action === 'chg-out') {
    ch.out = id;
    chDraw();
  } else if (action === 'chg-in') chSwapIn(id);
  else if (action === 'chg-n') {
    ch.n = Math.min(S.people, Math.max(1, (ch.n ?? S.people - 1) + Number(dir)));
    chDraw(`[data-action="chg-n"][data-dir="${dir}"]`);
  } else if (action === 'chg-people') {
    const was = S.people;
    S.people = ch.n ?? S.people - 1;
    persist();
    closeModal();
    rerenderTrip();
    toast(`Planned for ${S.people} now.`, {
      label: 'Undo',
      run: () => {
        S.people = was;
        persist();
        rerenderTrip();
      },
    });
  } else if (action === 'chg-who') {
    ch.who = id;
    chDraw();
  } else if (action === 'chg-leave') {
    tgOn = S.with;
    tsPullLog(S.with)
      .catch(() => {})
      .then(() => tgLeaveAsk());
  } else if (action === 'chg-without') {
    const plan = plView(S.with),
      list = chTheirs(plan, id),
      put = (who) =>
        plQueue(
          S.with,
          list.map((i) => ({ k: 'p:edit', item: i.id, patch: { who: who(i) } })),
        ),
      name = plName(plan, id);
    put((i) => plComing(plan, i).filter((x) => x !== id));
    closeModal();
    rerenderTrip();
    toast(`${name} is off ${list.length} booking${list.length > 1 ? 's' : ''}.`, {
      label: 'Undo',
      run: () => {
        put((i) => i.who);
        rerenderTrip();
      },
    });
  } else if (action === 'chg-stop') {
    Object.assign(S, { hold: `${id}:${S.startDate}`, startDate: '' });
    chDone();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id !== 'chg-date' || !ch) return;
  ch.date = validDate(e.target.value) && e.target.value >= tlToday() ? e.target.value : '';
  chDraw('#chg-date');
});
document.addEventListener('input', (e) => {
  if (e.target.id !== 'chg-q' || !ch) return;
  ch.q = e.target.value;
  $('#chg-found').innerHTML = chFoundHtml();
});

// ---------------------------------------------------------------- settling one
const chRedraw = () => {
  if (location.hash.startsWith('#/trip')) rerenderTrip();
};
function chDrop(key) {
  S.loose = Object.fromEntries(Object.entries(S.loose).filter(([k]) => k !== key));
  persist();
}
const chItem = (b) => b.item && plView(S.with)?.items.find((i) => i.id === b.item);
const chEdit = (b, patch) => plQueue(S.with, [{ k: 'p:edit', item: b.item, patch }]);
// The group's booking as it is, to put it back.
const chDates = (i) => ({
  done: i.done,
  starts_on: i.from || null,
  ends_on: i.to || null,
  starts_at: i.time || null,
});
function chSettle(key, how) {
  const b = chList().find((x) => x.key === key);
  if (!b) return chRedraw();
  const loose = S.loose,
    tickets = tkList(),
    ticket = b.ticket && tickets.find((t) => t.id === b.key),
    item = chItem(b),
    was = item && chDates(item),
    party = b.kind === 'party' && cgMine(),
    work = S.work,
    ticks = S.checklist,
    huts = b.kind === 'huts' && cmnBooked(),
    beds = huts && lvGet('tr-' + huts.id),
    undo = () => {
      S.loose = loose;
      S.work = work;
      S.checklist = ticks;
      if (huts) lvSet('tr-' + huts.id, beds);
      if (ticket) tkWrite([...tkList().filter((t) => t.id !== ticket.id), ticket]);
      if (item) chEdit(b, was);
      if (party) plQueue(S.with, [{ k: 'p:gparty', row: cgRowOf(party) }]);
      persist();
      tkChanged();
      chRedraw();
    };
  let said = `${b.title} is left as it is.`;
  if (how === 'did') {
    said = `${b.title}: ${chDay(b.want)}.`;
    if (ticket && !tkWrite(tickets.map((t) => (t === ticket ? { ...t, day: b.want } : t)))) return;
    if (item)
      chEdit(b, {
        starts_on: b.want,
        ends_on: b.sleeps
          ? tpShift(b.want, b.sleeps)
          : item.to
            ? tpShift(b.want, tpDays(item.from, item.to))
            : null,
      });
    if (party) {
      // Another flight has another time: only the day moves.
      const y = {
        ...party,
        ...(b.key === 'in' ? { from: b.want, fromAt: '' } : { to: b.want, toAt: '' }),
      };
      plQueue(S.with, [{ k: 'p:gparty', row: cgRowOf(y) }]);
    }
    if (huts) cmnRebook(huts.id, tpDays(b.day, b.want));
    if (b.kind === 'work') {
      const by = tpDays(b.day, b.want);
      S.work = {
        ...S.work,
        days: Object.fromEntries(Object.entries(S.work.days).map(([d, h]) => [tpShift(d, by), h])),
      };
    }
  } else if (how === 'drop') {
    said = b.kind === 'tick' ? `${b.title}: back on the list.` : `${b.title} is off the plan.`;
    if (ticket && !tkWrite(tickets.filter((t) => t !== ticket))) return;
    // Anyone may say a group booking is cancelled; only whoever added it can delete it.
    if (item) chEdit(b, { done: false, starts_on: null, ends_on: null, starts_at: null });
    if (huts) cmnRebook(huts.id, null);
    if (b.kind === 'tick') S.checklist = S.checklist.filter((x) => x !== b.key);
  }
  chDrop(key);
  tkChanged();
  chRedraw();
  // The old code no longer opens the gate: its picture is swapped on the spot.
  if (how === 'did' && ticket?.imgs.length) {
    tkForm(ticket.id);
    said = 'Day changed. Now swap the old picture for the new one.';
  }
  toast(said, { label: 'Undo', run: undo });
}
document.addEventListener('click', (e) => {
  const { action, id } = e.target.closest?.('[data-action^="chg-"]')?.dataset || {};
  if (action === 'chg-did' || action === 'chg-drop' || action === 'chg-keep')
    chSettle(id, action.slice(4));
  else if (action === 'chg-read') {
    lvSet(CH_NEWS, '');
    chRedraw();
  } else if (action === 'chg-delete') {
    const was = asSnap();
    Object.assign(S, planEmpty(S));
    persist();
    route();
    toast('The plan is deleted. Your tickets are still kept.', {
      label: 'Undo',
      run: () => asUndo(was),
    });
  }
});
