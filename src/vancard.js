// A camper van as it shows: the line over the days, a stop's night, the day on the road, Today, Ready to
// go and the suitcase. What it does to the plan and the price is in src/van.js.

const vnParksUrl = (c) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`holiday park near ${c.name}, New Zealand`)}`;
const VN_DOC =
    'https://www.doc.govt.nz/parks-and-recreation/places-to-stay/stay-at-a-campsite/campervans/',
  VN_FREE = 'https://www.govt.nz/browse/recreation-and-the-environment/freedom-camping/',
  VN_ROADS = 'https://www.journeys.nzta.govt.nz/',
  VN_WX = 'https://www.metservice.com/';

function vnPaceHtml() {
  const go = (b, small, say) =>
    `<button type="button" class="kd-pace bz-pace wg-pace" data-action="vn-open">${icon('camper')}<span><b>${b}</b>${say}</span><small>${small}</small></button>`;
  if (!S.van.on)
    // Asked where a van can start, on a trip of more than one stop there.
    return S.trip.filter(vnKnows).length > 1 && COSTS.van.depots.includes(S.trip.find(vnKnows))
      ? go('Going by camper van?', 'Plan it', '')
      : '';
  const x = vnSpan(),
    warn = vnWarn();
  if (!x) return '';
  return `${go('Camper van', 'Change', `, ${x.days} day${x.days === 1 ? '' : 's'}${x.start ? ` from ${esc(psDay(x.start))}` : ''}`)}${
    warn.length
      ? `<ul class="wg-warn">${warn
          .map(
            (w) =>
              `<li>${icon('info')}<span>${esc(w.say)}</span>${w.fix ? `<button type="button" class="btn light small" data-action="vn-fix" data-id="${w.fix}">${{ longer: 'Stay a day longer', last: 'Give it back the day before' }[w.fix]}</button>` : ''}</li>`,
          )
          .join('')}</ul>`
      : ''
  }`;
}
// Where a van may stand for the night in a town: the council's word, and a campsite for sure.
function vnNightHtml(c) {
  const v = c.van;
  if (!v) return '';
  return `<div class="vn-night"><p>${icon(v.unsure ? 'info' : 'moon')}<span><b>${esc(v.short || 'Not confirmed')}</b><small>${esc(v.say)} ${external(v.url, 'Council ↗')}</small></span></p><p>${icon('camper')}<span><b>For sure: a campsite</b><small>Holiday parks have power, showers and a place to empty the tanks.${v.doc ? ` Cheaper and simpler, run by the parks department: ${esc(v.doc)}.` : ''}</small></span></p><p class="vn-links">${external(vnParksUrl(c), 'Holiday parks ↗')}${external(VN_DOC, 'Park campsites ↗')}</p></div>`;
}
const vnStopHtml = (c) => vnNightHtml(c);

// ---------------------------------------------------------------- a day on the road
// Leave the campsite, the towns on the way with what they are good for, there before dark.
function vnRoadHtml(a, b, date, today) {
  const r = vnRoad(a, b),
    x = vnSpan(),
    pick = Boolean(date && x?.start === date),
    out = vnLeave(a, b, date),
    // Picked up this morning: an hour for the papers and a look around the van.
    go = pick ? Math.max(out, VN_OPEN + 90) : out,
    there = go + r.min + Math.floor(r.min / 120) * 30,
    dark = date ? slMins(b, slSun(date, b.lat, b.lon, 90.833, false)) : 0,
    rows = r.via.map(([name, note]) => ['pin', name, note]),
    step = (ico, t, s, more, keep, open) => tvStepHtml(ico, t, s, more, keep, false, open);
  return `${r.min > VN_LONG ? `<p class="tv-aim">${icon('clock')}<span><b>Mostly road today.</b> ${r.min > VN_FAR ? `Too far for one day: sleep at ${esc(vnHalf(r))}` : 'Take turns, and stop every two hours'}</span></p>` : ''}<ol class="lv-road tv-road">${
    pick
      ? step(
          'key',
          'Pick up the van',
          `From ${lvClock(VN_OPEN)}. Allow an hour`,
          vnPickHtml(),
          'vn-pick',
        )
      : step('key', 'Leave the campsite', `By ${lvClock(go)}`, vnTanksHtml(), 'vn-tanks')
  }${step(
    'camper',
    'Drive',
    `${durationLabel(r.min)}, ${r.km} km, and breaks`,
    `<ul class="lv-list">${rows.map(([ico, t, s]) => `<li>${icon(ico)}<span><b>${esc(t)}</b><small>${esc(s)}</small></span></li>`).join('')}</ul><p class="lv-links">${external(mapsDirections([S.stays[a.id] || a, ...vnWay(a, b), S.stays[b.id] || b], 'driving'), 'The way in Maps ↗')} · ${external(VN_ROADS, 'Roads open? ↗')}</p>`,
    'vn-drive',
    today,
  )}${
    date && x?.end === date
      ? step('key', 'Give the van back', `By ${lvClock(VN_BACK)}`, vnBackHtml(), 'vn-back')
      : step(
          'home',
          'At the campsite',
          `About ${lvClock(Math.round(there / 15) * 15)}${dark ? `. Sunset ${lvClock(dark)}` : ''}`,
          vnNightHtml(b),
          'vn-there',
        )
  }</ol>`;
}
// Maps would take the short, steep road over the Crown Range: through Cromwell instead.
const vnWay = (a, b) =>
  [a.id, b.id].sort().join('|') === 'queenstown|wanaka' ? [{ lat: -45.038, lon: 169.2 }] : [];
const vnList = (rows) =>
  `<ul class="lv-list">${rows.map(([ico, t, s]) => `<li>${icon(ico)}<span><b>${esc(t)}</b><small>${esc(s)}</small></span></li>`).join('')}</ul>`;
const vnPickHtml = () =>
    vnList([
      ['camera', 'Photograph every side', 'Scratches, windscreen, tires, inside too'],
      ['eye', 'See the green warrant', 'On the windscreen. Without it, no free camping'],
      ['info', 'Ask to be shown', 'Gas, water, toilet, beds, and what to do if it breaks down'],
      ['ban', 'Ask which roads are not allowed', 'Often gravel, and the Crown Range by Queenstown'],
    ]),
  vnTanksHtml = () =>
    vnList([
      ['drop', 'Water in, waste out', 'Only at a dump station. Never in a drain or a toilet'],
      ['shield', 'Cupboards shut, gas off, plug out', 'Then drive off'],
      ['food', 'Groceries before you leave town', 'Small places have little, and it costs more'],
    ]),
  vnBackHtml = () =>
    vnList([
      ['drop', 'Empty the toilet and the tanks', 'Most firms charge a cleaning fee if you don’t'],
      ['car', 'Fill up nearby', 'Keep the receipt'],
      ['bag', 'Look under the beds', 'And in every cupboard'],
    ]);

// ---------------------------------------------------------------- Today
// Is the van given back on this day?
const vnBackToday = (date) => Boolean(S.van.on && date && vnSpan()?.end === date);
// Before any drive to the next stop: are the roads open, and what if one is not.
function vnRoadsHtml(d) {
  if (!d?.to || !vnBoth(d.city, d.to)) return '';
  return `<details class="rd-line vn-roads" data-keep="vn-roads"><summary>${icon('camper')}<span><b>Check the roads first</b><small>Heavy rain, snow or slips can shut them</small></span>${icon('down')}</summary><p class="vn-links">${external(VN_ROADS, 'NZ Transport Agency ↗')}${external(VN_WX, 'MetService ↗')}</p>${vnList(
    [
      ['ban', 'Never drive through floodwater', 'Or past a barrier'],
      ['moon', 'Shut? Stay another night', 'Ask the campsite. Tell the next one, and the ferry'],
      ['phone', 'Late for the van?', 'Ring the rental firm before it is due'],
    ],
  )}</details>`;
}
// Our own van: by day it drives, by night it stands under the stars with its light on.
function vnPic(night, sun = 0.5) {
  const x = Math.round(40 + sun * 250);
  return `<svg class="vn-pic${night ? ' night' : ''}" viewBox="0 0 330 110" aria-hidden="true" focusable="false">${
    night
      ? '<g class="vn-stars"><circle cx="28" cy="16" r="1.4"/><circle cx="84" cy="9" r="1.2"/><circle cx="120" cy="26" r="1.4"/><circle cx="232" cy="12" r="1.4"/><circle cx="262" cy="28" r="1.2"/><circle cx="310" cy="14" r="1.4"/></g><path class="vn-moon" d="M286 34a10 10 0 1 0 11 13 8 8 0 0 1-11-13Z"/>'
      : `<circle class="vn-sun" cx="${x}" cy="${Math.round(14 + Math.abs(sun - 0.5) * 26)}" r="9"/>`
  }<path class="vn-far" d="M0 66 34 40l18 12 36-34 30 26 22-14 40 30 34-24 30 20 26-16 60 32v44H0Z"/><path class="vn-snow" d="m88 18-15 14 9 3 7-4 8 5 7-4Z"/><path class="vn-lake" d="M0 72c40-6 90-2 150-4s120 2 180-2v16H0Z"/><path class="vn-grass" d="M0 82c60-8 110-4 170-6s110 0 160-4v38H0Z"/>${
    night ? '' : '<path class="vn-tar" d="M0 96h330"/><path class="vn-mid" d="M6 96h330"/>'
  }<g class="vn-van" transform="translate(${night ? 118 : 108} 0)"><path class="vn-body" d="M4 88V46q0-6 6-6h62q5 0 8 5l12 19 10 4q5 2 5 7v13Z"/><path class="vn-top" d="M12 40q2-9 11-9h36q8 0 11 9Z"/><path class="vn-stripe" d="M4 70h88"/><path class="vn-glass" d="M16 48h24v13H16ZM72 48h4l10 16H72Z"/><circle class="vn-tire" cx="28" cy="89" r="9"/><circle class="vn-tire" cx="86" cy="89" r="9"/><circle class="vn-hub" cx="28" cy="89" r="3.4"/><circle class="vn-hub" cx="86" cy="89" r="3.4"/></g>${
    night
      ? '<g class="vn-camp"><path d="M122 48 78 58v40M122 54 78 58"/><circle cx="60" cy="96" r="6"/><circle cx="92" cy="96" r="6"/><path d="M60 96l7-9h11l8-3M67 87l6 9h7"/></g>'
      : ''
  }<path class="vn-fern" d="M300 104c0-14 6-24 16-28M302 96l-8-6M304 90l-8-7M307 85l-6-7M303 96l10-2M306 89l10-1"/></svg>`;
}
function vnTodayHtml(here, d, date, h) {
  const x = S.van.on && vnSpan();
  if (!x?.start || date < x.start || date > x.end) return '';
  const start = date === x.start,
    end = date === x.end,
    c = d.to || here,
    move = Boolean(d.to && vnBoth(d.city, d.to)),
    sun = Math.max(0, Math.min(1, (h - 7) / 12)),
    box = (t, small, more, open) =>
      `<section class="vn-today" aria-label="${esc(t)}">${vnPic(h >= 20 || h < 6, sun)}<details data-keep="vn-today"${open ? ' open' : ''}><summary>${icon('camper')}<span><b>${esc(t)}</b><small>${esc(small)}</small></span>${icon('down')}</summary>${more}</details></section>`;
  if (end && h < 17)
    return box(
      `Give the van back by ${lvClock(VN_BACK)}`,
      `In ${shortName(C[x.b])}`,
      vnBackHtml(),
      true,
    );
  // On a day on the road its first step has this.
  if (start && h < 15 && !move)
    return box(`Pick up the van from ${lvClock(VN_OPEN)}`, 'Allow an hour', vnPickHtml(), true);
  if (h < 14 || end || (move && h < 17) || S.stays[c.id]) return '';
  return box(
    'Tonight',
    c.van?.unsure ? 'A campsite' : c.van?.short || 'A campsite',
    vnNightHtml(c),
    h >= 16,
  );
}

// ---------------------------------------------------------------- Ready to go, and the suitcase
function vnReadyRow() {
  const x = S.van.on && vnSpan();
  if (!x) return null;
  const sea = S.trip
    .slice(1)
    .some((id, i) => vnBoth(C[S.trip[i]], C[id]) && vnRoad(C[S.trip[i]], C[id]).sea);
  return {
    id: 'van',
    ico: 'camper',
    title: 'The van',
    short: `${x.start ? `${psDay(x.start)} to ${psDay(x.end)}` : `${x.days} days`}${sea ? ', then the ferry' : ''}`,
    due: 120,
    more: `<button type="button" class="btn light small" data-action="vn-open">${icon('camper')} What to book, where to sleep</button>`,
  };
}
const vnPackRows = () =>
  S.van.on && vnStops().length
    ? [
        ['vn-soft', 'bag', 'Soft bags: a hard case has nowhere to go in a van'],
        ['vn-light', 'sun', 'A small torch each, for campsites at night'],
        ['vn-warm', 'shirt', 'Warm socks and a layer to sleep in'],
        ['vn-plug', 'phone', 'A car charger: sockets work only on campsite power'],
      ].map(([id, ico, title]) => ({ id, ico, title, why: [] }))
    : [];
