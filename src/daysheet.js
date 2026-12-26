// Stops and times: the sheet that changes one day, and the one that picks a day for an idea. How days
// are kept and shared is in src/dayplan.js. Part of the last script (TAP_FILES).

function dyBin() {
  return citySchedule(C[dyAt.city]).bins[dyAt.n - 1];
}
function dySheetHtml() {
  const c = C[dyAt.city],
    bin = dyBin(),
    stops = dyStops(bin),
    here = new Set(stops.map((s) => s[0])),
    bins = citySchedule(c).bins,
    dayOf = (id) => bins.findIndex((b) => b.items.some((p) => p.id === id)) + 1,
    trip = dyShared(),
    // Saved first, then what else the city has; a place on another day says which.
    others = c.items.map((p) => P[p.id]).filter((p) => p && !here.has(p.id)),
    opt = (p) =>
      `<option value="${p.id}">${esc(p.name)}${dayOf(p.id) ? ` (on ${esc(dyWords(c.id, dayOf(p.id)))})` : ''}</option>`,
    mine = others.filter((p) => saved(p.id)),
    rest = others.filter((p) => !saved(p.id));
  return `<div class="dy-sheet"><h2 tabindex="-1">${esc(dyWords(c.id, dyAt.n))}</h2><p class="dy-sub">${esc(c.name)}${trip ? ` · ${icon('friends')} Everyone sees this` : ''}</p>${
    stops.length
      ? `<ol class="dy-list">${stops
          .map(([id, at], i) => {
            const n = esc(P[id].name);
            return `<li>${photoTag(id)}<b>${n}</b><span class="dy-ctl"><input type="time" class="dy-time" data-id="${id}" value="${esc(at)}" aria-label="Time for ${n}"><button type="button" class="iconbtn" data-action="dy-up" data-id="${id}" aria-label="Move ${n} earlier"${i ? '' : ' disabled'}>${icon('up')}</button><button type="button" class="iconbtn" data-action="dy-off" data-id="${id}" aria-label="Take ${n} off this day">${icon('close')}</button></span></li>`;
          })
          .join('')}</ol>`
      : stillNote('rest', 'Nothing planned. Keep it free, or add a place.')
  }<div class="field"><label for="dy-add">Add a place</label><select id="dy-add"><option value="">Pick one</option>${mine.length ? `<optgroup label="Saved">${mine.map(opt).join('')}</optgroup>` : ''}<optgroup label="More in ${esc(c.name)}">${rest.map(opt).join('')}</optgroup></select></div></div>`;
}
function dyOpen(city, n) {
  if (!validCity(city) || !S.trip.includes(city)) return;
  dyAt = { city, n };
  showModal(dySheetHtml(), 'Stops and times');
}
function dyChange(fn, focus) {
  if (!dyAt) return;
  dySet(dyAt.city, dyAt.n, fn(dyStops(dyBin())));
  const box = $('.dy-sheet');
  if (!box) return;
  box.outerHTML = dySheetHtml();
  (focus && $(focus) && !$(focus).disabled ? $(focus) : $('.dy-sheet h2'))?.focus({
    preventScroll: true,
  });
}

function dyIdeaSheet(id) {
  const p = P[id],
    c = C[p.cityId],
    on = dyIdeaDay(id);
  showModal(
    `<div class="dy-sheet"><h2 tabindex="-1">${esc(p.name)}</h2><p class="dy-sub">${dyShared() ? `${icon('friends')} Everyone sees this` : 'Which day?'}</p><div class="dy-days">${citySchedule(
      c,
    )
      .bins.map(
        (b, i) =>
          `<button type="button" class="dy-dayb${on === i + 1 ? ' on' : ''}" data-action="dy-put" data-id="${id}" data-n="${i + 1}" aria-pressed="${on === i + 1}"><b>${esc(dyWords(c.id, i + 1))}</b><small>${esc(b.items.length ? listNames(b.items.map((x) => x.name)) : 'Free')}</small></button>`,
      )
      .join('')}</div></div>`,
    'Pick a day',
  );
}
function dyPut(id, n) {
  if (fwIs(P[id])) {
    closeModal();
    return fwPut(id, n);
  }
  const c = C[P[id].cityId];
  if (!saved(id)) {
    S.saved.push(id);
    persist();
  }
  const stops = dyStops(citySchedule(c).bins[n - 1]);
  if (!stops.some((s) => s[0] === id)) dySet(c.id, n, [...stops, [id, '']]);
  closeModal();
  toast(`${P[id].name} is on ${dyWords(c.id, n)}.`);
  plChanged(S.with);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="dy-"]');
  if (!b || !tapDone) return;
  const { action, id, n } = b.dataset;
  if (action === 'dy-open') dyOpen(id, Number(n));
  else if (action === 'dy-idea') dyIdeaSheet(id);
  else if (action === 'dy-put') dyPut(id, Number(n));
  else if (action === 'dy-up')
    dyChange((s) => {
      const i = s.findIndex((x) => x[0] === id);
      if (i < 1) return s;
      // Swapped by hand, a time on either would pull them straight back: the times swap too.
      const out = s.map((x) => [...x]);
      [out[i - 1], out[i]] = [
        [s[i][0], s[i - 1][1]],
        [s[i - 1][0], s[i][1]],
      ];
      return out;
    }, `[data-action="dy-up"][data-id="${id}"]`);
  else if (action === 'dy-off') dyChange((s) => s.filter((x) => x[0] !== id));
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches?.('.dy-time'))
    dyChange(
      (s) =>
        dyPlace(
          s.map((x) => (x[0] === t.dataset.id ? [x[0], tlTime(t.value)] : x)),
          t.dataset.id,
        ),
      `.dy-time[data-id="${t.dataset.id}"]`,
    );
  else if (t.id === 'dy-add' && validPlace(t.value)) {
    const id = t.value;
    // Without friends, the days come from what is saved, so adding a place saves it.
    if (!saved(id)) {
      S.saved.push(id);
      persist();
    }
    dyChange((s) => [...s, [id, '']]);
  }
});
