// Some of us go on while the others rest: where to, and back by when (src/gentle.js). Part of the last
// script (TAP_FILES).

// With teenagers (src/teens.js) nobody rests: everyone goes, and what matters is where and when to meet.
// Today's sights and markets first, then the stay.
function tnMeetAt() {
  const day = rdDayList().find((d) => d.date === tlToday());
  return (day?.items || []).filter((p) => nuPoint(p) && !p.excursion).slice(0, 3);
}
function gnTimes() {
  const first = Math.ceil((nuMins(tlNow()) + 60) / 30) * 30;
  return [0, 30, 60, 120].map((x) => first + x).filter((t) => t < 1320);
}
const gnChip = (on, key, val, ico, label, small = '') =>
  `<button type="button" class="ge-chip${on ? ' on' : ''}" data-action="gn-pick" data-key="${key}" data-id="${esc(val)}" aria-pressed="${on}">${icon(ico)}<span>${esc(label)}${small ? `<small>${esc(small)}</small>` : ''}</span></button>`;
const gnTimesHtml = (times, words) =>
  `<p class="ge-q">${icon('clock')} ${words}</p><div class="ge-chips" role="group" aria-label="${words}">${times.map((t) => gnChip(gnForm.at === t, 'at', t, 'clock', lvClock(t))).join('')}</div>`;
const GN_SET = `<div class="actions"><button type="button" class="btn" data-action="gn-go">${icon('check')} Set it</button><button type="button" class="btn light" data-action="gn-tell">${icon('share')} Set it and tell them</button></div>`;
function tnPartSheet() {
  const times = gnTimes(),
    stay = S.stays[geCityToday()];
  if (!times.includes(gnForm.at)) gnForm.at = times[1] ?? times[0];
  return `<div class="modalcontent gn-part"><h2 tabindex="-1">Split up for a bit</h2><p class="ge-q">${icon('pin')} Meet where?</p><div class="ge-chips" role="group" aria-label="Meet where?">${tnMeetAt()
    .map((p) => gnChip(gnForm.meet === p.id, 'meet', p.id, 'pin', p.name))
    .join(
      '',
    )}${gnChip(!gnForm.meet, 'meet', '', 'home', stay?.label || 'Your stay')}</div>${gnTimesHtml(times, 'Meet when?')}<p class="tn-tip">${icon('phone')}<span>Phones charged, and a set spot in case they die.</span></p>${GN_SET}</div>`;
}
function gnPartSheet() {
  if (gnForm.meet !== undefined) return tnPartSheet();
  const c = C[geCityToday()],
    times = gnTimes();
  if (!times.includes(gnForm.at)) gnForm.at = times.find((t) => t >= 930) || times.at(-1);
  return `<div class="modalcontent gn-part"><h2 tabindex="-1">Some of us go on</h2><p>The others rest at ${esc(S.stays[c.id]?.label || 'the stay')}.</p><p class="ge-q">${icon('route')} Where to?</p><div class="ge-chips" role="group" aria-label="Where to?">${gnAhead(
    c,
    tlToday(),
  )
    .map((p) =>
      gnChip(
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
    )}${gnChip(!gnForm.go, 'go', '', 'walk', 'Just a wander')}</div>${gnTimesHtml(times, 'Back by')}${GN_SET}</div>`;
}
function gnPartSet() {
  lvSet(gnApartKey(), JSON.stringify(gnForm));
  closeModal();
  brDraw();
  // Set once: Next up has it now.
  $('[data-action="tn-part"]')?.remove();
}
// Plain words for someone without the app.
function gnPartWords() {
  const stay = S.stays[geCityToday()];
  if (gnForm.meet !== undefined) {
    const at = P[gnForm.meet]?.name;
    return `Meet at ${at || stay?.label || 'our stay'} at ${lvClock(gnForm.at)}.${at && stay ? ` If we miss each other: ${stay.label}.` : ''}`;
  }
  return `Have a good rest. ${gnForm.go ? `We’re at ${P[gnForm.go].name}` : 'We’re out for a wander'}, back ${stay ? `at ${stay.label} ` : ''}by ${lvClock(gnForm.at)}.`;
}
