// After a change of plan, on the Trip page: the bookings that are still for the old days (src/changed.js),
// two at a time, each settled with one tap. And the page of a trip that waits or was called off.
const chIcon = (b) =>
  b.kind === 'party'
    ? 'friends'
    : b.kind === 'work'
      ? 'work'
      : b.kind === 'huts'
        ? 'home'
        : (TK_KINDS[b.of || b.kind] || TK_KINDS.other)[1];
// "10 Jul → 10 Aug", "5 nights → 3", "10 Jul · Kyoto is out".
function chWhen(b) {
  const day = `<span>${esc(chDay(b.day))}</span>`,
    to = (t) => `${icon('arrow')}<span class="sr-only">now </span><b>${esc(t)}</b>`;
  if (!b.want) {
    const gone = b.role
      .split(':')[1]
      .split('>')
      .map((id) => id.replace('~', ''))
      .find((id) => C[id] && !S.trip.includes(id));
    return day + (gone && !S.hold ? `<span>· ${esc(shortName(C[gone]))} is out</span>` : '');
  }
  if (b.want !== b.day) return day + to(chDay(b.want));
  return `<span>${b.nights} night${b.nights > 1 ? 's' : ''}</span>${to(String(b.sleeps))}`;
}
function chRow(b) {
  const btn = (a, t, cls) =>
      `<button type="button" class="${cls}" data-action="chg-${a}" data-id="${esc(b.key)}" aria-label="${esc(`${t}: ${b.title}`)}">${a === 'did' ? icon('check') : ''}${t}</button>`,
    own = ['party', 'work'].includes(b.kind),
    drop = own ? '' : b.kind === 'tick' ? 'Not booked' : 'Cancelled';
  return `<li><span class="chg-stub">${icon(chIcon(b))}</span><div class="chg-t">${
    b.ticket
      ? `<button type="button" class="chg-name" data-action="tk-show" data-id="${b.key}">${esc(b.title)}</button>`
      : `<b class="chg-name">${esc(b.title)}</b>`
  }<small class="chg-when">${chWhen(b)}</small></div><div class="chg-acts">${b.want ? btn('did', own ? 'Move it too' : 'Changed', 'btn light small') : ''}${drop ? btn('drop', drop, `btn small ${b.want ? 'text' : 'light'}`) : ''}<button type="button" class="iconbtn chg-keep" data-action="chg-keep" data-id="${esc(b.key)}" aria-label="${esc(`Leave as it is: ${b.title}`)}" title="Leave as it is">${icon('close')}</button></div></li>`;
}
function chNews() {
  try {
    const x = JSON.parse(localStorage.getItem(CH_NEWS) || 'null');
    return x && x.trip === S.with && S.with ? tlStr(x.text, 240) : '';
  } catch {
    return '';
  }
}
function chCardHtml() {
  const list = chList(),
    news = chNews(),
    // The phone's own calendar has a copy of the old times (src/calalert.js).
    cal = (list.length || S.hold) && caMoved();
  if (!list.length && !news && !cal) return '';
  const said = news
      ? `<p class="chg-news">${icon('friends')}<span>${esc(news)}</span><button type="button" class="btn text small" data-action="chg-read">OK</button></p>`
      : '',
    real = list.filter((b) => !['party', 'work'].includes(b.kind)).length,
    head = S.hold
      ? 'Still booked'
      : real
        ? `${real} booking${real > 1 ? 's' : ''} to change`
        : 'To move with the trip',
    rows = list.map(chRow);
  return `<section class="chg-card" aria-label="After the change">${said}${
    list.length
      ? `<header><h2>${esc(head)}</h2>${real ? `<button type="button" class="inline-link" data-action="chg-open" data-id="facts">Before you cancel</button>` : ''}</header><ul class="chg-list">${rows.slice(0, 2).join('')}</ul>${
          rows.length > 2
            ? `<details class="chg-more" data-keep="chg-more"><summary>${rows.length - 2} more ${icon('down')}</summary><ul class="chg-list">${rows.slice(2).join('')}</ul></details>`
            : ''
        }`
      : ''
  }${cal ? `<button type="button" class="chg-cal" data-action="ca-open">${icon('calendar')}<span>Your phone’s calendar has the old times</span>${icon('arrow')}</button>` : ''}</section>`;
}
// A trip that waits: no countdown, nothing to do, one way back.
function chHoldHtml() {
  const off = chOff();
  return `<section class="chg-hold">${scene('rest')}<h2>${chHoldWord(S.hold)}</h2><p>${off ? 'Your plan is kept, in case.' : 'Your plan is kept just as it was.'}</p><div class="actions"><button type="button" class="btn" data-action="chg-open" data-id="again">${icon('route')} Pick it up again</button>${off && !S.with ? `<button type="button" class="btn text" data-action="chg-delete">${icon('trash')} Delete the plan</button>` : ''}</div></section>`;
}
const chOpenBtn = () =>
  `<button type="button" class="btn light small chg-open" data-action="chg-open" data-id="menu">${icon('shuffle')} Change the trip</button>`;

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
