// Work hours: the sheet that sets them. What they do to the trip is in src/busy.js. Every tap is kept
// at once, so there is nothing to save; closing it draws the trip again.

// Rows for the trip's days, each with its road, a switch and, on a work day, its two times.
function bzSheetHtml() {
  if (!S.startDate)
    return `<div class="bz-sheet"><h2 tabindex="-1">Work hours</h2><p>Which day do you get there?</p><label class="bz-when">${icon('calendar')}<input type="date" id="bz-start" min="${tlToday()}" aria-label="First day"></label></div>`;
  const hours = bzHours(),
    on = Object.values(hours),
    mixed = new Set(on.map(String)).size > 1,
    many = S.trip.length > 1;
  let city = null;
  const rows = bzTrip()
    .map(({ date, c }) => {
      const h = hours[date],
        day = stDate(date, { weekday: 'long', day: 'numeric' }),
        hol = c.hol?.d?.find((x) => x[0] === date),
        head = many && c !== city ? `<li class="bz-city">${esc(c.name)}</li>` : '';
      city = c;
      const time = (k, label) =>
        `<input type="time" value="${h[k]}" data-bz="${date}" data-k="${k}" aria-label="${esc(`${day}, work ${label}`)}">`;
      return `${head}<li class="bz-row${h ? ' on' : ''}"><button type="button" class="bz-flip" data-action="bz-flip" data-id="${date}" aria-pressed="${Boolean(h)}"><b>${esc(stDate(date, { weekday: 'short', day: 'numeric' }))}</b><span class="bz-word">${h ? `${icon('work')}Work` : `${icon('sun')}Free`}</span>${bzRoad(h ? h.map(bzHour) : null)}</button>${hol ? `<small class="bz-hol">${esc(hol[1])}</small>` : ''}${h ? `<span class="bz-times">${time(0, 'from')}<i>to</i>${time(1, 'until')}</span>` : ''}</li>`;
    })
    .join('');
  const pays = [
    ['travel', 'plane', 'Flights'],
    ['stay', 'key', 'Hotel'],
  ]
    .map(
      ([k, ico, label]) =>
        `<button type="button" class="bz-pay" data-action="bz-pay" data-key="${k}" aria-pressed="${S.work.pays.includes(k)}">${icon(ico)}${label}</button>`,
    )
    .join('');
  return `<div class="bz-sheet"><h2 tabindex="-1">Work hours</h2><p>Tap a day to switch it. The rest is planned around them.</p><ul class="bz-list">${rows}</ul>${mixed ? `<button type="button" class="btn light small" data-action="bz-same">${icon('clock')} ${esc(bzSpan(on[0].map(bzHour)))} every work day</button>` : ''}<h3>Work pays for</h3><div class="bz-pays">${pays}</div>${gkSwitch('work')}<div class="actions"><button type="button" class="btn" data-action="close-modal">Done</button><button type="button" class="btn text" data-action="bz-off">Not a work trip</button></div></div>`;
}
function bzOpen() {
  if (!S.work.on) S.work = { ...S.work, on: true };
  bzKeep();
  showModal(bzSheetHtml(), 'Work hours');
}
function bzKeep() {
  persist();
  if (location.hash.startsWith('#/trip')) rerenderTrip();
}
// Drawn again in place, with the finger or the keyboard where it was.
function bzDraw(focus) {
  bzKeep();
  const at = $('.bz-sheet');
  if (!at) return;
  at.outerHTML = bzSheetHtml();
  if (focus) $(focus)?.focus({ preventScroll: true });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="bz-"]'),
    a = b?.dataset.action;
  if (!a) return;
  if (a === 'bz-open') return bzOpen();
  const hours = bzHours();
  if (a === 'bz-flip') {
    const d = b.dataset.id;
    if (hours[d]) delete hours[d];
    else hours[d] = Object.values(hours)[0] || BZ_USUAL;
    // The last work day switched off: no hours at all would read as "not set yet".
    if (!Object.keys(hours).length) return bzOff();
    S.work = { ...S.work, days: hours };
    bzDraw(`.bz-flip[data-id="${d}"]`);
  } else if (a === 'bz-same') {
    const h = Object.values(hours)[0];
    for (const d of Object.keys(hours)) hours[d] = h;
    S.work = { ...S.work, days: hours };
    bzDraw('.bz-sheet h2');
  } else if (a === 'bz-pay') {
    const k = b.dataset.key,
      p = S.work.pays;
    S.work = { ...S.work, pays: p.includes(k) ? p.filter((x) => x !== k) : [...p, k] };
    bzDraw(`.bz-pay[data-key="${k}"]`);
  } else if (a === 'bz-off') bzOff();
});
function bzOff() {
  const was = S.work;
  S.work = { on: false, days: {}, pays: [] };
  closeModal('user');
  bzKeep();
  gkKeep('work', true);
  toast('Every day is free again.', {
    label: 'Undo',
    run: () => {
      S.work = was;
      bzKeep();
    },
  });
}
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'bz-start' && t.value) {
    S.startDate = t.value;
    return bzDraw('.bz-sheet h2');
  }
  if (!t.dataset?.bz) return;
  const hours = bzHours(),
    h = [...hours[t.dataset.bz]],
    k = Number(t.dataset.k);
  if (!t.value) return void (t.value = h[k]);
  h[k] = t.value;
  // Until before from: the other end moves along, an hour apart.
  if (h[0] >= h[1]) {
    const m = nuMins(h[k]) + (k ? -60 : 60);
    if (m < 0 || m > 1439) return void (t.value = hours[t.dataset.bz][k]);
    h[1 - k] = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }
  S.work = { ...S.work, days: { ...hours, [t.dataset.bz]: h } };
  bzKeep();
  // The picker may still be open on a phone: only the road and the other box change now.
  const row = t.closest('.bz-row');
  row.querySelector('.bz-road').outerHTML = bzRoad(h.map(bzHour));
  row.querySelector(`[data-k="${1 - k}"]`).value = h[1 - k];
});
