// Home while you're away: the quiet worry that follows people onto the plane. Did I turn the
// stove off? Will the plants die? Who has a key? Will the mail pile up and say "nobody's home"?
// In a Canadian winter, will the pipes freeze? A short list, ticked off in the days before,
// lets the mind leave home too.
//
// - Ready to go: "Home while you're away", a row with small ticks inside, each with its own
//   time (mail hold a week ahead, the fridge two days before, taps and plugs on the day). The
//   row ticks itself when every small tick is done. Winter at home (the home city's usual
//   weather, or Canada from November to March) turns the heating line into a pipes warning.
//
// Ticks live with the plan (S.checklist, ids "aw-*"). Nothing leaves the phone.

const AW_ITEMS = [
  // [id, icon, title, note, days before it is worth doing]
  ['mail', 'receipt', 'Hold your mail', null, 7],
  ['key', 'key', 'A spare key with someone', 'Someone who can look in', 10],
  ['care', 'leaf', 'Plants or pets looked after', 'Water, food, a visit', 10],
  ['bills', 'card', 'Bills due while away', 'Paid or on autopay', 7],
  ['fridge', 'food', 'Eat up the fridge, bins out', 'Nothing left to spoil', 2],
  ['heat', 'thermo', null, null, 1],
  ['lamp', 'moon', 'A lamp on a timer', 'Looks like someone’s home', 1],
  ['door', 'home', 'Taps off, plugs out, windows shut', 'Last look before the door', 0],
];

// Is it freezing at home in the month the trip starts? The home city's usual weather when it
// is one of ours, else Canada in its cold months.
function awFreezing() {
  const o = typeof budgetOrigin === 'function' ? budgetOrigin() : null,
    m = S.startDate ? Number(S.startDate.slice(5, 7)) : new Date().getMonth() + 1;
  if (!o) return false;
  const w = C[o.id]?.climate;
  if (w) return w.lo[m - 1] <= -3;
  return o.country === 'Canada' && (m >= 11 || m <= 3);
}

function awList() {
  const o = typeof budgetOrigin === 'function' ? budgetOrigin() : null,
    cold = awFreezing();
  return AW_ITEMS.map(([id, ico, title, note, due]) => {
    // Canada Post starts a hold about 3 business days after it is paid for, and asks for 5.
    if (id === 'mail' && lmLeft() !== null && lmLeft() < 5) {
      title = 'Someone to empty the mailbox';
      note = 'A mail hold takes days to start';
    } else if (id === 'mail')
      note =
        o?.country === 'Canada'
          ? 'Canada Post Hold Mail, a week ahead'
          : 'Ask the post office, a week ahead';
    if (id === 'heat') {
      title = cold ? 'Heat at 15°, not off' : 'Heat or air con turned down';
      note = cold ? 'Pipes can freeze in an empty home' : 'Saves energy while you’re gone';
    }
    return { id, ico, title, note, due, on: S.checklist.includes('aw-' + id) };
  });
}

// The small ticks inside a row. Plan B (src/planb.js) uses the same list with its own prefix
// and the words the row shows when none or all are done.
function awRowHtml(
  list,
  left,
  pre = 'aw',
  done = 'Home is sorted',
  none = 'Mail, a key, plants, the heating',
) {
  return `<ul class="aw-list" data-done="${esc(done)}" data-none="${esc(none)}">${list
    .map((x) => {
      const soon = !x.on && left != null && left <= x.due;
      return `<li class="aw-item${x.on ? ' done' : ''}${soon ? ' soon' : ''}"><label><input type="checkbox" data-checklist="${pre}-${x.id}" ${x.on ? 'checked' : ''}><span class="aw-box" aria-hidden="true">${icon('check')}</span><span class="aw-ico">${icon(x.ico)}</span><span class="aw-what">${esc(x.title)}<small>${esc(x.note)}</small></span></label></li>`;
    })
    .join('')}</ul>`;
}

function awReadyRow() {
  const list = awList(),
    done = list.filter((x) => x.on).length,
    dates = typeof rdDates === 'function' ? rdDates() : null,
    left = dates ? tpDays(dates.today, dates.first) : null,
    next = list.find((x) => !x.on);
  const short =
    done === list.length
      ? 'Home is sorted'
      : done
        ? `${done} of ${list.length} · next: ${next.title.toLowerCase()}`
        : 'Mail, a key, plants, the heating';
  return {
    id: 'away',
    ico: 'home',
    title: 'Home while you’re away',
    short,
    more: awRowHtml(list, left),
    auto: done === list.length,
  };
}

// A small tick inside the row: the count on the row, and the row's own tick once all are done.
function awTicked(input) {
  const li = input.closest('.aw-item');
  if (!li) return;
  li.classList.toggle('done', input.checked);
  li.classList.remove('soon');
  const row = input.closest('.rd-row'),
    all = row.querySelectorAll('.aw-item input'),
    done = [...all].filter((x) => x.checked).length,
    next = [...all].find((x) => !x.checked),
    short = row.querySelector('.rd-short'),
    words = li.closest('.aw-list').dataset;
  if (short)
    short.textContent =
      done === all.length
        ? words.done
        : done
          ? `${done} of ${all.length} · next: ${next.closest('label').querySelector('.aw-what').firstChild.textContent.toLowerCase()}`
          : words.none;
  const main = row.querySelector('.rd-tick input');
  if (main && main.checked !== (done === all.length)) {
    main.checked = done === all.length;
    main.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
