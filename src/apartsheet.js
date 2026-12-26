// Some of us go on while the others rest: where to, and back by when (src/gentle.js). Part of the last
// script (TAP_FILES).

function gnPartSheet() {
  const c = C[geCityToday()],
    now = nuMins(tlNow()),
    first = Math.ceil((now + 60) / 30) * 30,
    times = [0, 30, 60, 120].map((x) => first + x).filter((t) => t < 1320);
  if (!times.includes(gnForm.at)) gnForm.at = times.find((t) => t >= 930) || times.at(-1);
  const chip = (on, key, val, ico, label, small = '') =>
    `<button type="button" class="ge-chip${on ? ' on' : ''}" data-action="gn-pick" data-key="${key}" data-id="${esc(val)}" aria-pressed="${on}">${icon(ico)}<span>${esc(label)}${small ? `<small>${esc(small)}</small>` : ''}</span></button>`;
  return `<div class="modalcontent gn-part"><h2 tabindex="-1">Some of us go on</h2><p>The others rest at ${esc(S.stays[c.id]?.label || 'the stay')}.</p><p class="ge-q">${icon('route')} Where to?</p><div class="ge-chips" role="group" aria-label="Where to?">${gnAhead(
    c,
    tlToday(),
  )
    .map((p) =>
      chip(
        gnForm.go === p.id,
        'go',
        p.id,
        p.legs?.[0] === 2 ? 'stairs' : 'pin',
        p.name,
        p.legs?.[0] === 2 ? 'A real climb' : '',
      ),
    )
    .join(
      '',
    )}${chip(!gnForm.go, 'go', '', 'walk', 'Just a wander')}</div><p class="ge-q">${icon('clock')} Back by</p><div class="ge-chips" role="group" aria-label="Back by">${times.map((t) => chip(gnForm.at === t, 'at', t, 'clock', lvClock(t))).join('')}</div><div class="actions"><button type="button" class="btn" data-action="gn-go">${icon('check')} Set it</button><button type="button" class="btn light" data-action="gn-tell">${icon('share')} Set it and tell them</button></div></div>`;
}
function gnPartSet() {
  lvSet(gnApartKey(), JSON.stringify(gnForm));
  closeModal();
  brDraw();
}
// Plain words for someone without the app.
function gnPartWords() {
  const stay = S.stays[geCityToday()];
  return `Have a good rest. ${gnForm.go ? `We’re at ${P[gnForm.go].name}` : 'We’re out for a wander'}, back ${stay ? `at ${stay.label} ` : ''}by ${lvClock(gnForm.at)}.`;
}
