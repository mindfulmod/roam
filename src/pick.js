// Our own way to choose from a list, pick a day and set a time, instead of the browser's.
// The boxes on the page stay real ones (<select>, <input type="date"> and "time"), so forms, labels
// and typing work as before; only what opens from them is drawn here:
//   - a list is a road with a stop for each choice, and the place dot stands on yours. A long one can
//     be searched; twelve months are twelve tiles.
//   - a day is on a leaf of the wall calendar, with your trip painted under its days.
//   - a time is on a station's departure board, over the hours and the minutes, all in one view.
// It is one <dialog>, over any sheet that is already open: the browser keeps the keyboard and screen
// readers inside it. Tapping outside keeps what you set; Escape leaves things as they were.
// If this script is not here yet, or a screen reader opens a box its own way, the browser's picker
// answers instead, so there is always one.
const PIK_BOXES = 'select:not([multiple], [size]), input[type="date"], input[type="time"]';
const PIK_FIND = 14; // a list longer than this gets a search box
let pikNow = null; // what is open: { el, box, kind, done, … }

const pikTouch = () => matchMedia('(pointer: coarse)').matches;
const pikFold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// Morning and afternoon, or 24 hours: whichever the box itself shows.
const pikTwelve = (() => {
  try {
    return Boolean(
      new Intl.DateTimeFormat(navigator.language, { hour: 'numeric' }).resolvedOptions().hour12,
    );
  } catch {
    return true;
  }
})();

// ---------------------------------------------------------------- opening and closing
function pikName(el) {
  const label = el.labels?.[0]?.cloneNode(true);
  label?.querySelectorAll('select, input, button, svg').forEach((x) => x.remove());
  const by = el.getAttribute('aria-label') || label?.textContent || '';
  return by.trim().replace(/\s+/g, ' ') || (el.type === 'time' ? 'Time' : 'Choose');
}
function pikOpen(el, keys) {
  if (el.disabled || el.readOnly || pikNow) return;
  // With a keyboard or a mouse the box has the focus while this is open, and gets it back after.
  // Not on a phone, where the focus alone would bring up the phone's own picker.
  if (!pikTouch()) el.focus({ preventScroll: true });
  const box = document.createElement('dialog'),
    kind = el.tagName === 'SELECT' ? 'list' : el.type,
    name = pikName(el);
  // The ring that shows where the keyboard is waits for a key.
  box.className = `pik pik-${kind}${keys ? '' : ' quiet'}`;
  box.setAttribute('aria-label', name);
  pikNow = { el, box, kind, name, value: el.value };
  if (kind === 'list') pikList();
  else if (kind === 'date') pikDate();
  else pikTime();
  document.body.append(box);
  // What happens in here is nobody else's: the page under it listens for taps and keys as well.
  for (const type of ['click', 'keydown', 'input', 'change', 'submit'])
    box.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'click') pikTap(e);
      else if (type === 'keydown') {
        box.classList.remove('quiet');
        pikKey(e);
      }
      else if (type === 'input') pikSearch(e.target.value);
    });
  box.addEventListener('cancel', (e) => {
    e.preventDefault();
    pikClose();
  });
  box.showModal();
  pikPlace();
  const at = box.querySelector('[data-first]') || box.querySelector('button');
  at?.focus({ preventScroll: true });
  const road = box.querySelector('.pik-stops');
  if (road && at) road.scrollTop = at.offsetTop - (road.clientHeight - at.offsetHeight) / 2;
}
// On a phone it rises from the foot of the screen; with room, it hangs from the box it is for.
function pikPlace() {
  const { el, box } = pikNow;
  box.classList.toggle('hangs', !isMobile());
  box.style.cssText = '';
  if (isMobile()) return;
  const r = (el.closest('.pill-pick, .ch-pill') || el).getBoundingClientRect(),
    room = { under: innerHeight - r.bottom - 18, over: r.top - 18 },
    wide = pikNow.kind === 'list' ? Math.min(Math.max(r.width, 230), 380) : 328;
  box.style.width = `${wide}px`;
  const tall = box.scrollHeight,
    up = tall > room.under && room.over > room.under;
  box.style.maxHeight = `${Math.max(260, up ? room.over : room.under)}px`;
  const high = box.offsetHeight;
  box.style.left = `${Math.max(10, Math.min(r.left, innerWidth - wide - 10))}px`;
  box.style.top = `${Math.max(10, Math.min(up ? r.top - high - 6 : r.bottom + 6, innerHeight - high - 10))}px`;
}
// With a value it is kept, and the page hears of it just as if the browser's picker had said so.
function pikClose(value) {
  if (!pikNow) return;
  const { el, box, value: was } = pikNow,
    again = el.id && `#${CSS.escape(el.id)}`,
    typed = document.activeElement;
  pikNow = null;
  box.close();
  box.remove();
  if (value === undefined || value === was || !el.isConnected) return;
  el.value = value;
  for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true }));
  // Drawn again by its page, the box is a new one: the keyboard goes on from there.
  if (!pikTouch() && typed && !el.isConnected && again) $(again)?.focus({ preventScroll: true });
}
const pikHead = (more = '') => `<h2 class="pik-name">${esc(pikNow.name)}</h2>${more}`;

function pikTap(e) {
  // The dialog's own box is all padding-free, so a tap on the dialog itself is a tap outside.
  if (e.target === pikNow.box) return pikClose(pikNow.kind === 'time' ? pikAt() : undefined);
  const b = e.target.closest('button');
  if (!b || b.getAttribute('aria-disabled') === 'true') return;
  const { pick, go, set } = b.dataset;
  if (pick !== undefined) return pikClose(pick);
  if (go) return pikTurn(go);
  if (set) return pikSet(set, b.dataset.to);
}

// ---------------------------------------------------------------- choosing from a list
function pikList() {
  const { el, box } = pikNow,
    all = [...el.options].filter((o) => !o.hidden),
    names = all.map((o) => o.textContent.trim()),
    first = names.indexOf(MONTHS_LONG[0]),
    // Any time, then January to December: a year of tiles.
    year = first >= 0 && first < 3 && MONTHS_LONG.every((m, i) => names[first + i] === m);
  let group = null;
  const stop = (o, i) => {
    const on = o.selected,
      up = o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : null,
      head = up !== group && up ? `<p class="pik-group" role="presentation">${esc(up)}</p>` : '';
    group = up;
    return `${head}<button type="button" role="option" class="pik-stop${on ? ' on' : ''}${o.value ? '' : ' none'}" data-pick="${esc(o.value)}" aria-selected="${on}" tabindex="${on ? 0 : -1}"${on ? ' data-first' : ''}${o.disabled ? ' aria-disabled="true"' : ''}><span>${esc(names[i])}</span></button>`;
  };
  if (year && all.length === first + 12) {
    const tile = (o, i) =>
      `<button type="button" role="option" class="pik-month${i < first ? ' wide' : ''}${o.selected ? ' on' : ''}" data-pick="${esc(o.value)}" aria-label="${esc(names[i])}" aria-selected="${o.selected}" tabindex="${o.selected ? 0 : -1}"${o.selected ? ' data-first' : ''}>${esc(i < first ? names[i] : names[i].slice(0, 3))}</button>`;
    box.innerHTML = `<div class="pik-in">${pikHead()}<div class="pik-year" role="listbox" aria-label="${esc(pikNow.name)}">${all.map(tile).join('')}</div></div>`;
    return;
  }
  const find =
    all.length > PIK_FIND
      ? `<label class="pik-find">${icon('search')}<input type="search" aria-label="Find in the list" placeholder="Find" autocomplete="off" enterkeyhint="done"></label>`
      : '';
  box.innerHTML = `<div class="pik-in">${pikHead(find)}<div class="pik-stops" role="listbox" aria-label="${esc(pikNow.name)}">${all.map(stop).join('')}</div><p class="pik-none" role="status" hidden></p></div>`;
}
function pikSearch(text) {
  const q = pikFold(text.trim()),
    { box } = pikNow;
  let n = 0;
  for (const b of box.querySelectorAll('.pik-stop')) {
    const words = pikFold(b.textContent);
    b.hidden = !(
      words.startsWith(q) ||
      words.includes(' ' + q) ||
      (q.length > 2 && words.includes(q))
    );
    if (!b.hidden) n++;
  }
  for (const p of box.querySelectorAll('.pik-group')) p.hidden = Boolean(q);
  const none = box.querySelector('.pik-none');
  none.hidden = n > 0;
  none.textContent = n ? '' : 'Not on this list.';
}

// ---------------------------------------------------------------- picking a day
function pikDate() {
  const { el } = pikNow,
    today = tlToday(),
    // An empty box opens on your trip if it has days, or on today; never outside what is allowed.
    trip = rdDates()?.first;
  let at = el.value || (trip > today ? trip : today);
  if (el.min && at < el.min) at = el.min;
  if (el.max && at > el.max) at = el.max;
  pikNow.at = at;
  pikNow.months = false;
  pikLeaf();
}
const pikOff = (d) => (pikNow.el.min && d < pikNow.el.min) || (pikNow.el.max && d > pikNow.el.max);
function pikLeaf() {
  const { el, box, at, months } = pikNow,
    y = Number(at.slice(0, 4)),
    m = Number(at.slice(5, 7)),
    today = tlToday(),
    // Whether anything on the leaf before or after this one can be picked.
    turn = (n) => {
      const [a, b] = months
        ? [`${y + n}-01-01`, `${y + n}-12-31`]
        : [pikMonth(at, n) + '-01', pikMonth(at, n) + '-31'];
      return (el.min && b < el.min) || (el.max && a > el.max);
    },
    // Said in full, so a screen reader hears which leaf is on show after each turn.
    arrow = (n) =>
      `<button type="button" class="cl-arrow" data-go="${n}" aria-label="${n < 0 ? 'Back' : 'On'} to ${months ? y + n : pikSaid(pikMonth(at, n))}"${turn(n) ? ' disabled' : ''}>${icon(n < 0 ? 'left' : 'arrow')}</button>`;
  let page;
  if (months) {
    page = `<div class="pik-year">${MONTHS_LONG.map((name, i) => {
      const key = `${y}-${clPad(i + 1)}`,
        off = (el.min && key + '-31' < el.min) || (el.max && key + '-01' > el.max),
        on = i + 1 === m;
      return `<button type="button" class="pik-month${on ? ' on' : ''}" data-set="month" data-to="${key}" aria-label="${name} ${y}"${on ? ' data-first' : ''}${off ? ' disabled' : ''}>${name.slice(0, 3)}</button>`;
    }).join('')}</div>`;
  } else {
    const first = `${at.slice(0, 7)}-01`,
      lead = (new Date(first + 'T12:00:00Z').getUTCDay() - clFirst + 7) % 7,
      last = new Date(Date.UTC(y, m, 0)).getUTCDate(),
      trip = rdDates(),
      days = Array.from({ length: last }, (_, i) => {
        const d = `${at.slice(0, 7)}-${clPad(i + 1)}`,
          on = d === el.value,
          away = trip && d >= trip.first && d <= trip.last,
          cls = [
            'pik-day',
            on ? 'on' : '',
            d === today ? 'today' : '',
            away ? 'away' : '',
            away && d === trip.first ? 'sets-off' : '',
            away && d === trip.last ? 'ends' : '',
          ]
            .filter(Boolean)
            .join(' '),
          words = [
            clDay(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
            d === today ? 'today' : '',
            away ? 'on your trip' : '',
          ]
            .filter(Boolean)
            .join(', ');
        return `<button type="button" class="${cls}" data-pick="${d}" aria-label="${esc(words)}" aria-pressed="${on}" tabindex="${d === at ? 0 : -1}"${d === at ? ' data-first' : ''}${pikOff(d) ? ' aria-disabled="true"' : ''}${i ? '' : ` style="grid-column:${lead + 1}"`}><span>${i + 1}</span></button>`;
      }).join('');
    // 4 January 1970 was a Sunday.
    const heads = Array.from({ length: 7 }, (_, i) =>
      new Date(Date.UTC(1970, 0, 4 + clFirst + i)).toLocaleDateString('en-CA', {
        weekday: 'narrow',
        timeZone: 'UTC',
      }),
    );
    page = `<div class="pik-heads" aria-hidden="true">${heads.map((h) => `<span>${h}</span>`).join('')}</div><div class="pik-days">${days}</div>`;
  }
  const foot = [
    el.value && !el.required
      ? `<button type="button" class="btn ghost small" data-pick="">Clear</button>`
      : '',
    !pikOff(today) && !months
      ? `<button type="button" class="btn ghost small" data-pick="${today}">Today</button>`
      : '',
  ].join('');
  box.innerHTML = `<div class="pik-in pik-leaf"><h2 class="visually-hidden">${esc(pikNow.name)}</h2><div class="pik-top">${arrow(-1)}<button type="button" class="pik-title" data-set="months" aria-expanded="${months}">${months ? y : pikSaid(at)}${icon(months ? 'up' : 'down')}</button>${arrow(1)}</div>${page}${foot ? `<div class="pik-foot">${foot}</div>` : ''}</div>`;
}
const pikSaid = (d) => `${MONTHS_LONG[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const pikMonth = (d, n) =>
  new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1 + n, 1))
    .toISOString()
    .slice(0, 7);
// The same day of another month, or its last day when it has fewer.
function pikInMonth(d, key) {
  const last = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0));
  return `${key}-${clPad(Math.min(Number(d.slice(8)), last.getUTCDate()))}`;
}
function pikGoTo(d, focus) {
  const { el } = pikNow;
  if (el.min && d < el.min) d = el.min;
  if (el.max && d > el.max) d = el.max;
  pikNow.at = d;
  pikLeaf();
  pikNow.box.querySelector(focus || '[data-first]')?.focus({ preventScroll: true });
}
function pikTurn(go) {
  const by = Number(go) * (pikNow.months ? 12 : 1);
  pikGoTo(pikInMonth(pikNow.at, pikMonth(pikNow.at, by)), `[data-go="${go}"]:not(:disabled)`);
}

// ---------------------------------------------------------------- setting a time
function pikTime() {
  const [h, m] = pikNow.el.value ? pikNow.el.value.split(':').map(Number) : [null, null];
  pikNow.h = h;
  pikNow.m = m;
  // Nothing set: the hours start in the afternoon only when it is afternoon.
  pikNow.pm = h === null ? new Date().getHours() > 11 : h > 11;
  pikBoard();
}
const pikAt = () => (pikNow.h === null ? undefined : `${clPad(pikNow.h)}:${clPad(pikNow.m || 0)}`);
function pikBoard() {
  const { el, box, h, m, pm } = pikNow,
    flap = (t) => `<b class="pik-flap">${t}</b>`,
    shown = h === null ? '--' : pikTwelve ? String(h % 12 || 12) : clPad(h),
    hours = pikTwelve
      ? Array.from({ length: 12 }, (_, i) => [((i + 1) % 12) + (pm ? 12 : 0), i + 1])
      : Array.from({ length: 24 }, (_, i) => [i, clPad(i)]),
    key = (kind, to, words, name, on) =>
      `<button type="button" class="pik-key${on ? ' on' : ''}" data-set="${kind}" data-to="${to}" aria-label="${name}" aria-pressed="${on}"${on && kind === 'h' ? ' data-first' : ''}>${words}</button>`,
    half = (to, ico, name) =>
      `<button type="button" class="pik-half${pm === to ? ' on' : ''}" data-set="pm" data-to="${to ? 1 : ''}" aria-pressed="${pm === to}">${icon(ico)}${name}</button>`,
    said =
      h === null
        ? 'No time yet'
        : pikTwelve
          ? `${shown}:${clPad(m)} ${pm ? 'pm' : 'am'}`
          : `${shown}:${clPad(m)}`;
  box.innerHTML = `<div class="pik-in">${pikHead()}<div class="pik-board"><span class="visually-hidden">${said}</span><span class="pik-flaps" aria-hidden="true">${flap(shown)}<i>:</i>${flap(m === null ? '--' : clPad(m))}</span>${pikTwelve ? `<span class="pik-halves" role="group" aria-label="Morning or afternoon">${half(false, 'sun', 'am')}${half(true, 'moon', 'pm')}</span>` : ''}</div><div class="pik-keys pik-hours${pikTwelve ? '' : ' all'}" role="group" aria-label="Hour">${hours.map(([to, t]) => key('h', to, t, pikTwelve ? `${t} ${pm ? 'pm' : 'am'}` : `${t} hours`, to === h)).join('')}</div><div class="pik-keys pik-mins" role="group" aria-label="Minutes">${Array.from({ length: 12 }, (_, i) => key('m', i * 5, `:${clPad(i * 5)}`, `${i * 5} minutes past`, m === i * 5)).join('')}</div><div class="pik-foot"><span class="pik-fine"><button type="button" class="iconbtn" data-set="step" data-to="-1" aria-label="One minute earlier">${icon('minus')}</button><small>1 min</small><button type="button" class="iconbtn" data-set="step" data-to="1" aria-label="One minute later">${icon('plus')}</button></span>${el.value && !el.required ? `<button type="button" class="btn ghost small" data-pick="">Clear</button>` : ''}<button type="button" class="btn small" data-set="done">Done</button></div></div>`;
}
function pikSet(what, to) {
  const n = pikNow;
  if (what === 'done') return pikClose(pikAt());
  if (what === 'months') {
    n.months = !n.months;
    pikLeaf();
    return n.box.querySelector('.pik-title').focus({ preventScroll: true });
  }
  if (what === 'month') {
    n.months = false;
    return pikGoTo(pikInMonth(n.at, to));
  }
  if (what === 'pm') {
    n.pm = Boolean(to);
    if (n.h !== null) n.h = (n.h % 12) + (n.pm ? 12 : 0);
  } else if (what === 'h') {
    n.h = Number(to);
    n.m ??= 0;
  } else {
    // Minutes before an hour: the one it is now.
    n.h ??= (new Date().getHours() % 12) + (n.pm ? 12 : 0);
    if (what === 'm') n.m = Number(to);
    else {
      const all = (n.h * 60 + (n.m || 0) + Number(to) + 1440) % 1440;
      n.h = Math.floor(all / 60);
      n.m = all % 60;
    }
  }
  if (n.h !== null) n.pm = n.h > 11;
  pikBoard();
  n.box.querySelector(`[data-set="${what}"][data-to="${to}"]`)?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- keys inside it
const PIK_STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
let pikTyped = '',
  pikTypedAt = 0;
function pikKey(e) {
  const { box, kind, at } = pikNow,
    here = e.target,
    step = PIK_STEPS[e.key];
  if (kind === 'date' && here.matches('.pik-day')) {
    let to = '';
    if (step) to = tpShift(at, step[0] + step[1] * 7);
    else if (/^Page(Up|Down)$/.test(e.key))
      to = pikInMonth(at, pikMonth(at, (e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1)));
    if (!to) return;
    e.preventDefault();
    return pikGoTo(to);
  }
  if (kind === 'date' && !here.matches('.pik-month')) return;
  // Everything else is a list, or rows of keys.
  const group = here.closest('.pik-stops, .pik-year, .pik-keys') || box.querySelector('.pik-stops'),
    all = group && [...group.querySelectorAll('button')].filter((b) => !b.hidden && !b.disabled);
  if (!all?.length) return;
  const i = all.indexOf(here);
  let to;
  if (here.matches('input')) {
    if (e.key === 'ArrowDown') to = all[0];
    else if (e.key === 'Enter' && here.value.trim()) {
      e.preventDefault();
      return pikClose(all[0].dataset.pick);
    } else return;
  } else if (step?.[0]) to = all[i + step[0]];
  else if (step)
    to = pikOver(all, here, step[1] > 0) || (step[1] < 0 && box.querySelector('.pik-find input'));
  else if (e.key === 'Home') to = all[0];
  else if (e.key === 'End') to = all.at(-1);
  else if (kind === 'list' && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey) {
    // Letters go to the next choice that starts with them.
    pikTyped = Date.now() - pikTypedAt < 700 ? pikTyped + e.key : e.key;
    pikTypedAt = Date.now();
    const from = pikTyped.length > 1 ? i : i + 1;
    to = [...all.slice(from), ...all.slice(0, from)].find((b) =>
      pikFold(b.getAttribute('aria-label') || b.textContent)
        .trim()
        .startsWith(pikFold(pikTyped)),
    );
  }
  if (step || to) e.preventDefault();
  if (to) to.focus();
}
// The key right over or under this one, in rows that need not be equally long.
function pikOver(all, here, down) {
  const rows = all.filter((b) =>
      down ? b.offsetTop > here.offsetTop : b.offsetTop < here.offsetTop,
    ),
    next = down
      ? Math.min(...rows.map((b) => b.offsetTop))
      : Math.max(...rows.map((b) => b.offsetTop)),
    mid = (b) => b.offsetLeft + b.offsetWidth / 2;
  return rows
    .filter((b) => b.offsetTop === next)
    .sort((a, b) => Math.abs(mid(a) - mid(here)) - Math.abs(mid(b) - mid(here)))[0];
}

// ---------------------------------------------------------------- the boxes on the page
const pikBox = (t) => (t instanceof Element ? t.closest(PIK_BOXES) : null);
// With a mouse in Chrome a date or a time can be typed into, so only its little calendar opens this.
// Other browsers open their picker wherever such a box is clicked.
const pikTyping = (el, e) =>
  el.tagName !== 'SELECT' &&
  !pikTouch() &&
  Boolean(navigator.userAgentData) &&
  e.clientX < el.getBoundingClientRect().right - 40;
let pikDown = null;
document.addEventListener(
  'mousedown',
  (e) => {
    const el = !e.button && pikBox(e.target);
    if (el && !pikTyping(el, e)) e.preventDefault();
  },
  true,
);
document.addEventListener(
  'touchstart',
  (e) => {
    const t = e.touches[0];
    pikDown = e.touches.length === 1 && pikBox(e.target) ? { x: t.clientX, y: t.clientY } : null;
  },
  { capture: true, passive: true },
);
// On an iPhone the box's own picker comes with the end of the tap, so the tap stops here.
document.addEventListener(
  'touchend',
  (e) => {
    const el = pikDown && pikBox(e.target),
      t = e.changedTouches[0];
    if (!el || !e.cancelable || Math.hypot(t.clientX - pikDown.x, t.clientY - pikDown.y) > 10)
      return;
    e.preventDefault();
    pikOpen(el);
  },
  { capture: true, passive: false },
);
document.addEventListener(
  'click',
  (e) => {
    // A tap on the words or the icon of a box is a tap on the box.
    const label = e.target instanceof Element && !pikBox(e.target) && e.target.closest('label'),
      held = label && pikTouch() && label.control?.matches(PIK_BOXES) ? label.control : null,
      el = held || pikBox(e.target);
    if (!el || pikTyping(el, e)) return;
    // The label's own second click, and a click a script or a screen reader made, are left alone.
    if (!e.isTrusted) return;
    e.preventDefault();
    pikOpen(el);
  },
  true,
);
document.addEventListener(
  'keydown',
  (e) => {
    const el = !pikNow && !e.ctrlKey && !e.metaKey && pikBox(e.target);
    if (!el) return;
    const list = el.tagName === 'SELECT',
      opens =
        e.key === ' ' ||
        e.key === 'F4' ||
        (e.key === 'ArrowDown' && (e.altKey || list)) ||
        (list && (e.key === 'Enter' || e.key === 'ArrowUp'));
    if (!opens) return;
    e.preventDefault();
    e.stopPropagation();
    pikOpen(el, true);
  },
  true,
);
// Another page: it goes. A window of another size: it hangs from its box again.
for (const type of ['hashchange', 'popstate']) window.addEventListener(type, () => pikClose());
window.addEventListener('resize', () => pikNow && pikPlace());
