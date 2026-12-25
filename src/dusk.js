// Before dark: "will it be dark before I'm back?" On a winter afternoon in Kyoto the sun sets at
// 4:45; in Reykjavik-like latitudes earlier still. A trail, a garden or a long walk planned for
// "after lunch" ends in the dark more often than people expect, and the best light of the day goes
// by unseen.
//
// - Today: "Sunset 4:31 pm", "Dark by 5:03 · golden light from 3:50". On a day with an outdoor
//   nature stop, "Back from <place> by 3:30 pm". The line leads from noon until sunset when the
//   day is short (sunset before 6 pm) or a trail is planned; otherwise it waits in More. A tap
//   opens the city's sunset spot (a viewpoint that's best late in the day).
//
// No data: sunset (90.833°) and civil dusk (96°) come from slSun in src/sleep.js, at the city's
// latitude and longitude, in its own time zone.

// { set, dark, gold } in minutes after local midnight, or null in polar day or night.
function duskTimes(c, date) {
  if (!c?.lat || typeof slSun !== 'function') return null;
  const set = slSun(date, c.lat, c.lon, 90.833, false),
    dark = slSun(date, c.lat, c.lon, 96, false);
  if (!Number.isFinite(set) || !Number.isFinite(dark)) return null;
  const s = slMins(c, set),
    k = slMins(c, dark);
  return { set: s, dark: k < s ? k + 1440 : k, gold: s - 40 };
}

// The city's sunset spot: a viewpoint out in the open that's best late in the day, else any
// viewpoint.
function duskSpot(c) {
  const vs = (c?.items || []).filter((p) => (p.experienceTypes || []).includes('Viewpoint'));
  return (
    vs.find(
      (p) => /sunset|evening|late afternoon|dusk/i.test(p.bestTime || '') && p.roof !== 'in',
    ) ||
    vs.find((p) => /sunset|evening|late afternoon|dusk/i.test(p.bestTime || '')) ||
    null
  );
}

// Today's outdoor nature stop, the one to be back from before dark.
function duskTrail(items) {
  return (items || []).find(
    (p) =>
      p.roof === 'out' &&
      !p.night &&
      !swIs(p) &&
      ((p.experienceTypes || []).includes('Adventure') ||
        ((p.experienceTypes || []).includes('Nature') &&
          /trail|hike|hiking|mount|\bmt\b|peak|gorge|falls|valley|canyon|ridge|volcano|crater|summit/i.test(
            p.name,
          ))),
  );
}

// Should the line lead now? From noon until sunset, on a short day or a trail day.
function duskNow(c, d, date) {
  const t = duskTimes(c, date);
  if (!t) return false;
  const now = typeof slMins === 'function' ? slMins(c, Date.now()) : new Date().getHours() * 60;
  // Before a late sunrise: when it gets light.
  if (duskLate(c, date, now)) return true;
  return now >= 12 * 60 && now < t.set && (t.set < 18 * 60 || Boolean(duskTrail(d?.items)));
}

// On a short winter day, still dark this morning: the sunrise, in minutes.
function duskLate(c, date, now = slMins(c, Date.now())) {
  const s = wnShort(c, date);
  return s && now < s.rise ? s.rise : null;
}
function duskTodayHtml(c, d, date) {
  const t = duskTimes(c, date);
  if (!t) return '';
  const rise = duskLate(c, date);
  if (rise != null)
    return `<div class="rd-line tp-today dusk-today">${icon('sun')}<span><b>Light from ${esc(slClock(rise, true))}</b><small>Sunset ${esc(slClock(t.set, true))}</small></span></div>`;
  const trail = c.safari ? null : duskTrail(d?.items),
    spot = duskSpot(c);
  const small = trail
    ? `Back from ${trail.name} by ${slClock(t.set - 60, true)}`
    : `Dark by ${slClock(t.dark, true)} · golden light from ${slClock(t.gold, true)}`;
  const tag = spot ? 'button' : 'div';
  const act = spot ? ` type="button" data-action="place" data-id="${spot.id}"` : '';
  return `<${tag} class="rd-line tp-today dusk-today"${act}>${icon('sun')}<span><b>Sunset ${esc(slClock(t.set))}</b><small>${esc(small)}${spot ? ` · ${esc(spot.name)} for the view` : ''}</small></span></${tag}>`;
}
