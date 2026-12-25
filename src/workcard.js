// Here for work, on the Trip page: the day's road, the line over the days, the first work day in the body
// clock row, and what to pack. The hours and the plan are in src/busy.js.

// In the day's card: the road, the hours, and what stands in their way.
function bzDayHtml(iso, day) {
  const b = bzOn(iso);
  if (!b) return '';
  const held = tkList().filter(
      (t) =>
        t.day === iso &&
        t.at &&
        !['stay', 'flight', 'train'].includes(t.kind) &&
        bzHour(t.at) > b[0] - BZ_BEFORE &&
        bzHour(t.at) < b[1],
    ),
    said = held.length
      ? `${held[0].title} at ${lvClock(nuMins(held[0].at))} is in your work hours.`
      : day.over && day.agreed
        ? 'This day holds more than fits around work.'
        : '';
  return `<button type="button" class="bz-day" data-action="bz-open"><span class="bz-day-t">${icon('work')}<b>${esc(bzSpan(b))}</b><small>Change</small></span>${bzRoad(b)}</button>${said ? `<p class="fe-said">${esc(said)}</p>` : ''}`;
}
// "Wed to Fri", "Mon, Thu".
function bzDaysWords(dates) {
  const name = (d) => stDate(d, { weekday: 'short', ...(dates.length > 7 && { day: 'numeric' }) }),
    runs = [];
  for (const d of dates) {
    const last = runs.at(-1);
    if (last && tpShift(last.at(-1), 1) === d) last.push(d);
    else runs.push([d]);
  }
  return runs
    .map((r) => (r.length > 1 ? `${name(r[0])} to ${name(r.at(-1))}` : name(r[0])))
    .join(', ');
}
// Over the days: which are for work, one tap to change.
function bzPaceHtml() {
  if (!S.work.on) return '';
  const hours = bzHours(),
    dates = Object.keys(hours).sort(),
    same = new Set(Object.values(hours).map(String)).size === 1;
  return `<button type="button" class="kd-pace bz-pace" data-action="bz-open">${icon('work')}<span>${
    dates.length
      ? `<b>Work ${esc(bzDaysWords(dates))}</b>${same ? `, ${esc(bzSpan(hours[dates[0]].map(bzHour)))}` : ''}`
      : S.startDate
        ? 'No work days yet'
        : '<b>Work trip</b>, pick your dates'
  }</span><small>Change</small></button>`;
}

// Before the trip: what the first meeting feels like.
function bzBodyHtml(j) {
  const list = bzTrip(),
    hours = bzHours(),
    d = list.slice(0, 4).find((x) => x.c === j.c && hours[x.date]);
  if (!d) return '';
  const at = bzHour(hours[d.date][0]);
  return `<h5>${icon('work')}First work day</h5><p class="jl-tip">${icon('clock')}${esc(`${stDate(d.date, { weekday: 'long' })} ${bzClock(at)} is ${jlHour(at - j.ahead)} at home.`)}</p><p class="jl-tip">${icon('sun')}Lunch outside. Coffee until 4 pm.</p>`;
}
function bzPackRows() {
  if (!S.work.on) return [];
  return [
    { id: 'bz-wear', ico: 'shirt', title: 'Work clothes and shoes, in your carry-on', why: [] },
    { id: 'bz-kit', ico: 'work', title: 'Laptop, charger, work papers', why: [] },
  ];
}
