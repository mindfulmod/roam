// The packing sheet, opened from Ready to go. The list itself is worked out in src/pack.js.
function pkRow(r) {
  const on = pkTicked(r.id);
  return `<li class="pk-row${on ? ' done' : ''}"><label><input type="checkbox" data-checklist="pk-${r.id}" ${on ? 'checked' : ''}><span class="pk-box" aria-hidden="true">${icon('check')}</span><span class="pk-ico">${icon(r.ico)}</span><span class="pk-what">${esc(r.title)}${r.why.length ? `<small>${esc(listNames(r.why.slice(0, 3)))}${r.why.length > 3 ? ' +' + (r.why.length - 3) : ''}</small>` : ''}</span></label></li>`;
}

function pkSheet() {
  const l = pkList();
  const months = S.startDate
    ? ''
    : `<div class="pk-months" role="group" aria-label="Month you go">${PK_MONTH.map((m, i) => `<button type="button" data-action="pk-month" data-id="${i + 1}" aria-pressed="${pkPickMonth === i + 1}"${pkPickMonth === i + 1 ? ' class="on"' : ''}>${m}</button>`).join('')}</div>`;
  const clothes = `<section class="pk-group"><h3>${icon('shirt')}Clothes for ${l.wear} day${l.wear > 1 ? 's' : ''}${l.wash ? `<small>${esc((typeof cwPackWhen === 'function' && cwPackWhen()) || 'then wash once')}</small>` : ''}</h3><ul class="pk-clothes">${l.clothes
    .map(([id, n, t]) => {
      const on = pkTicked(id);
      return `<li class="${on ? 'done' : ''}"><label><input type="checkbox" data-checklist="pk-${id}" ${on ? 'checked' : ''}><b>${n}</b><span>${esc(t)}</span></label></li>`;
    })
    .join('')}</ul></section>`;
  const groups = l.groups
    .map(
      ([t, rows, more = []]) =>
        `<section class="pk-group"><h3>${esc(t)}</h3><ul class="pk-rows">${rows.map(pkRow).join('')}</ul>${more.length ? `<details class="pk-more"><summary>${more.length} more idea${more.length > 1 ? 's' : ''}${icon('down')}</summary><ul class="pk-rows">${more.map(pkRow).join('')}</ul></details>` : ''}</section>`,
    )
    .join('');
  return `<div class="pk-sheet"><h2>Pack for this trip</h2>${months}<ul class="pk-tiles" aria-label="Usual weather">${l.stops.map(pkTile).join('')}</ul>${clothes}${groups}<p class="pk-tip">${icon('bag')}Lay it all out, then put a third back.</p><p class="pk-foot">Usual weather, not a forecast · <a href="https://power.larc.nasa.gov/" target="_blank" rel="noopener">NASA POWER</a> · rain days from <a href="https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily" target="_blank" rel="noopener">NOAA</a> weather stations</p></div>`;
}

function pkOpen() {
  if (!S.trip.length) return;
  if (!S.startDate && !pkPickMonth) pkPickMonth = new Date().getMonth() + 1;
  showModal(pkSheet(), 'Pack for this trip');
}
function pkRedraw() {
  const s = $('.pk-sheet');
  if (s) s.outerHTML = pkSheet();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="pk-"]');
  if (!b) return;
  if (b.dataset.action === 'pk-open') pkOpen();
  else if (b.dataset.action === 'pk-month') {
    pkPickMonth = Number(b.dataset.id);
    pkRedraw();
  }
});
// Ticks inside the sheet: the shared checklist handler saves them; this marks the row.
document.addEventListener('change', (e) => {
  const x = e.target.closest('.pk-sheet input[data-checklist]');
  if (!x) return;
  x.closest('li')?.classList.toggle('done', x.checked);
  const short = $('#rd-rows [data-keep="rd-pack"] .rd-short');
  if (short) short.textContent = pkShort();
});
