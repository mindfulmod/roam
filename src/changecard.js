// After a change of plan, on the Trip page: the bookings that are still for the old days (src/changed.js),
// two at a time. A tap settles each (src/changesheet.js). And the page of a trip that waits or was called off.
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
