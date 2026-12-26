// Boats between islands. A ferry day has worries of its own: which port, whether a boat goes at all
// that month, the few hours it leaves at, and the wind. So a move with published sailings
// (data/moves.json legs, `sail`: {fromId: [[time, minutes, company, first day, last day, weekdays?]]},
// `season`: the only months it goes) shows on its travel day (src/moveday.js):
//   - the day's boats, each a wake drawn from when it leaves to when it lands; a tap keeps it as
//     "My boat", and the road counts with that boat's own hours
//   - or why there are none: out of season, not published yet
//   - today and the day before, the wind forecast over the water, from force 7
//   - what to do if the boat stays in port, on the ferry step and under Something wrong? (src/help.js)
// Forecast: Open-Meteo, asked for the water between the two ports; nothing about the traveller.
const btHas = (c) => Object.values(c.moves || {}).some((l) => l.sail);
// Outside the only months it goes.
function btOff(a, b, date) {
  const s = btLeg(a, b)?.season,
    d = date?.slice(5);
  return Boolean(s && d && (d < s[0] || d > s[1]));
}

// The calmest of the day: no dawn start, and in port near check-in rather than late.
function btBest(list, kin) {
  const cost = (s) => {
    const go = nuMins(s[0]),
      in_ = go + s[1];
    return Math.max(0, 540 - go) * 2 + Math.abs(in_ - (kin.in * 60 - TV_TO_STATION));
  };
  return list.reduce((m, s) => (m && cost(m) <= cost(s) ? m : s), null);
}
// A wake of even waves with the ship at its head, on one scale for the day: from the first boat out
// (`from`) to the last one in (`to`).
function btWake(go, in_, [from, to]) {
  const at = (m) => ((m - from) / Math.max(1, to - from)) * 100,
    x = at(go),
    w = at(in_) - x,
    n = Math.max(1, Math.round(w / 6));
  let d = `M${x.toFixed(1)} 9`;
  for (let i = 0; i < n; i++)
    d += `q${(w / n / 4).toFixed(2)} -5 ${(w / n / 2).toFixed(2)} 0t${(w / n / 2).toFixed(2)} 0`;
  return `<i class="bt-sea" aria-hidden="true"><svg viewBox="0 0 100 14" preserveAspectRatio="none"><path d="${d}"/></svg><b style="left:${at(in_).toFixed(1)}%">${icon('ship')}</b></i>`;
}
function btRow(s, on, day) {
  const go = nuMins(s[0]),
    in_ = go + s[1];
  return `<button type="button" class="bt-row${on ? ' on' : ''}" data-bt="${s[0]}" aria-pressed="${on}" aria-label="${esc(`${lvClock(go)}, ${s[2]}, lands about ${lvClock(in_)}, ${durationLabel(s[1])}`)}"><b>${lvClock(go)}</b>${btWake(go, in_, day)}<b>${lvClock(in_)}</b><small>${esc(s[2])} · ${esc(durationLabel(s[1]))}</small></button>`;
}
const btSay = (ico, html) => `<p class="tv-aim">${icon(ico)}<span>${html}</span></p>`;
// Over the road: the day's boats to pick from, or why there are none.
function btTopHtml(a, b, date, at) {
  const l = btLeg(a, b);
  if (!l) return '';
  const list = btSails(a, b, date),
    names = `${esc(shortName(a))} to ${esc(shortName(b))}`;
  if (btOff(a, b, date))
    return btSay(
      'ban',
      `<b>No boats ${names} on this date.</b> They run ${l.season.map((d) => tvDay('2027-' + d)).join(' to ')}. Go by Athens, or fly.`,
    );
  if (!list.length) {
    if (at != null) return '';
    const last = l.sail[a.id]
      .map((s) => s[4])
      .sort()
      .at(-1);
    return btSay(
      'calendar',
      !date
        ? 'Boats leave at set hours. Add your dates to see them.'
        : date > last
          ? 'Boat times for this date aren’t out yet.'
          : 'Fewer boats at this time of year. Check the times first.',
    );
  }
  const mine = list.find((s) => nuMins(s[0]) === at),
    best = btBest(list, tvKit(b)),
    day = [
      Math.min(...list.map((s) => nuMins(s[0]))),
      Math.max(...list.map((s) => nuMins(s[0]) + s[1])),
    ],
    rows = list.map((s) => btRow(s, s === mine, day)).join(''),
    fine = `<small class="bt-fine">Published times. They can change: check when you book.</small>`;
  if (at != null)
    return `<details class="soft-fold bt-more" data-keep="bt-${a.id}"><summary>${mine ? 'Other boats that day' : 'Boats that day'}</summary><div class="bt-list">${rows}${fine}</div></details>`;
  return `${btSay('sun', `The <b>${esc(lvClock(nuMins(best[0])))}</b> boat is the easy one. Tap yours.`)}<div class="bt-list" role="group" aria-label="Boats ${names}">${rows}${fine}</div>`;
}

// ------------------------------------------------------------------------ if it stays in port
// The rights are the EU's for sea passengers (Regulation 1177/2010, Your Europe, read Dec 2026).
const BT_RIGHTS = 'https://europa.eu/youreurope/citizens/travel/passenger-rights/ship/index_en.htm';
const btStuck = (a) =>
  a.country === 'New Zealand'
    ? '<ol class="help-steps bt-steps"><li>Wait for a text from the ferry company. Stay near the port.</li><li>Ask for the next boat with room for the car or van, or your money back.</li><li>Book a campsite or a room for tonight before the others do.</li><li>Tell the rental firm if you will be a day late.</li></ol>'
    : `<ol class="help-steps bt-steps"><li>Wait for a text from the boat company, or ask who sold the ticket. Stay in town until they say it sails.</li><li>You choose: the next boat at no extra cost, or your money back.</li><li>In a storm they need not pay a hotel. Ask your stay for one more night, and keep receipts.</li><li>Flying home soon? Look for a flight off the island now, before the others do.</li></ol><p class="lv-links">${external(BT_RIGHTS, 'Your rights at sea ↗')}</p>`;
const btStuckFold = (a) =>
  `<details class="soft-fold bt-stuck" data-keep="bt-stuck-${a.id}"><summary>If the boat stays in port</summary>${btStuck(a)}</details>`;

// ----------------------------------------------------------------------------------- the wind
// A flag that stands out straighter the harder it blows.
const btFlag = (f) =>
  `<svg class="icon bt-flag" viewBox="0 0 24 24" aria-hidden="true"><path class="ln" d="M5 21V3"/><path class="lf" d="${f > 7 ? 'M5 4q4-2 8 0t9 0l-3 3.5 3 3.5q-5 2-9 0t-8 0Z' : 'M5 4q4 0 7 2t7 3l-3.5 2 1.5 4q-4-1-6-2.5T5 11.5Z'}"/></svg>`;
// Beaufort from metres a second.
const btForce = (ms) =>
  [0.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7].filter((x) => ms >= x).length;
const BT_KEY = 'tr-boat-wind',
  btAsked = new Set();
function btKept() {
  try {
    return JSON.parse(localStorage.getItem(BT_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
const btPair = (a, b) => [a.id, b.id].sort().join('|');
// The fast boats stop first. No rule by ship is published: bans came with forecasts of force 8 to 9,
// so the words say "may" (docs/next-up.md, Boats).
function btWindHtml(a, b, date) {
  if (!btLeg(a, b) || btOff(a, b, date)) return '';
  const key = btPair(a, b),
    kept = btKept()[key],
    today = tlToday();
  if (kept?.at !== today && !btAsked.has(key) && navigator.onLine !== false) btAsk(a, b, today);
  const f = btForce(kept?.d.find((x) => x[0] === date)?.[1] || 0),
    when = date === today ? 'today' : 'tomorrow',
    tag = `class="bt-wind" data-pair="${key}" data-a="${a.id}" data-b="${b.id}" data-date="${date}"`;
  if (f < 7) return `<div ${tag} hidden></div>`;
  return `<div ${tag}><details data-keep="bt-wind"><summary>${btFlag(f)}<span><b>${f > 7 ? `Gale ${when}: your boat may not sail` : `Strong wind ${when}: ${btLeg(a, b).cars ? 'boats' : 'fast boats'} may not sail`}</b><small>Force ${f} forecast. Ask the boat company</small></span>${icon('down')}</summary>${btStuck(a)}</details></div>`;
}
async function btAsk(a, b, today) {
  const key = btPair(a, b);
  btAsked.add(key);
  try {
    // Three points on the way over: the wind in town is not the wind at sea.
    const on = [0.25, 0.5, 0.75].map((t) => [
        a.lat + (b.lat - a.lat) * t,
        a.lon + (b.lon - a.lon) * t,
      ]),
      q = new URLSearchParams({
        latitude: on.map((p) => p[0].toFixed(2)).join(),
        longitude: on.map((p) => p[1].toFixed(2)).join(),
        daily: 'wind_speed_10m_max',
        wind_speed_unit: 'ms',
        timezone: 'auto',
        forecast_days: '4',
      }),
      r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
    if (!r.ok) return;
    const all = [await r.json()].flat().map((x) => x.daily),
      d = (all[0]?.time || []).map((day, i) => [
        day,
        Math.max(...all.map((x) => Number(x?.wind_speed_10m_max?.[i]) || 0)),
      ]);
    if (!d.length) return;
    const kept = btKept();
    for (const k of Object.keys(kept)) if (kept[k].at !== today) delete kept[k];
    kept[key] = { at: today, d };
    localStorage.setItem(BT_KEY, JSON.stringify(kept));
    document.querySelectorAll(`.bt-wind[data-pair="${key}"]`).forEach((el) => {
      const x = el.dataset;
      el.outerHTML = btWindHtml(C[x.a], C[x.b], x.date);
    });
  } catch {
    // Offline or blocked: the steps for a boat that stays in port are still on the ferry step.
  }
}

// ------------------------------------------------------------------- the night before the flight
// The wind can hold a boat for a day, so a trip that flies home from where it began sleeps there the
// night before. Asked once, quietly, under the last island (tripBack in 01-core.js).
const btAskBack = () => {
  const [a, b] = [C[S.trip[0]], C[S.trip.at(-1)]],
    isle = (c) => ['boat', 'both'].includes(COSTS.cities[c.id]?.isle);
  return (
    S.trip.length > 1 &&
    a.country === b.country &&
    isle(b) &&
    !isle(a) &&
    gwLand() === null &&
    (!S.startDate || tlToday() < S.startDate)
  );
};
function btBackHtml() {
  const back = tripBack(),
    last = C[S.trip.at(-1)];
  if (back) {
    const l = leg(last, back);
    return `<div class="leg"><strong>${icon(l.night ? 'moon' : 'route')} ${esc(tvMode(last, back))} ${l.minutes ? '· about ' + durationLabel(l.minutes) : ''}</strong>${intercityLink(last, back, l)}${tvPickHtml(last, back, 'route')}</div><div class="bt-back">${photoTag(back.id)}<span><b>${esc(back.name)}</b><small>One night, then fly home</small></span><button type="button" class="iconbtn" data-back="" aria-label="Leave out the last night in ${esc(back.name)}">${icon('close')}</button></div>`;
  }
  if (!btAskBack()) return '';
  const a = C[S.trip[0]];
  return `<button type="button" class="bt-ask" data-back="${a.id}">${icon('plane')}<span><b>Flying home from ${esc(shortName(a))}?</b><small>Sleep there the night before: wind can stop boats</small></span>${icon('plus')}</button>`;
}
// The two days come out of the longest stays, so the trip keeps its length where it can.
function btSetBack(id) {
  const was = { back: S.back, days: { ...S.days } },
    less = [];
  S.back = id;
  if (id)
    for (let k = 0; k < 2; k++) {
      const long = S.trip
        .filter((x) => tfDays(x) > 2 && !S.agreed[x])
        .reduce((m, x) => (m && tfDays(m) >= tfDays(x) ? m : x), '');
      if (!long) break;
      S.days[long] = tfDays(long) - 1;
      less.push(shortName(C[long]));
    }
  persist();
  rerenderTrip();
  const all = totalDays() + transferDays(),
    from = [...new Set(less)];
  toast(
    !id
      ? `${all} days now`
      : less.length > 1
        ? `Still ${all} days: ${from.length > 1 ? `one less in ${listNames(from)}` : `two less in ${from[0]}`}`
        : `${all} days now`,
    {
      label: 'Undo',
      run: () => {
        Object.assign(S, was);
        persist();
        rerenderTrip();
      },
    },
  );
}

// Tap a boat: it is yours, and the road counts with it.
document.addEventListener('click', (e) => {
  const home = e.target.closest?.('[data-back]');
  if (home) return btSetBack(home.dataset.back);
  const x = e.target.closest?.('[data-bt]');
  if (!x) return;
  const day = x.closest('.tv-day'),
    box = day.querySelector('[data-tv-time]');
  box.value = box.value === x.dataset.bt ? '' : x.dataset.bt;
  box.dispatchEvent(new Event('change', { bubbles: true }));
  // Not the time box: a phone would open its clock.
  (day.querySelector('.bt-more > summary') || day.querySelector('.bt-row'))?.focus({
    preventScroll: true,
  });
});
