'use strict';
// Body clock: easing jet lag and the first day after a long flight. Uses general advice from the
// CDC Yellow Book ("Jet lag disorder") and the NHS, never personal medical advice:
//   - jet lag starts to matter from about 3 time zones; the body moves about 1 hour a day when
//     flying east and about 1.5 hours a day flying west
//   - a few nights before, go to bed about an hour earlier (east) or later (west) each night
//   - on board, set the watch to the new time and sleep when it is night there; water, little
//     coffee or alcohol
//   - there, daylight at the right hours moves the clock: light after the body's low point (about
//     two hours before your usual wake time at home) moves it earlier, light before it moves it
//     later; so for the first days the card shows when daylight helps and when low light does
//   - naps short (20 min), bed at local night
// The time difference comes from each city's time zone (data/tz.json) and the home city's
// (budget home city, else this phone's zone, remembered before the trip). Not in LATE_FILES:
// the day plan (citySchedule) asks jlEase() to keep the very first day light.

const JL_WAKE = 7, // a usual day, used for the light plan and the nights before
  JL_BED = 23,
  JL_AWAKE = [7, 22]; // light hours worth suggesting
const jlFmts = new Map();
// Minutes ahead of UTC in a time zone at a moment.
function jlOffset(zone, ms) {
  let f = jlFmts.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    });
    jlFmts.set(zone, f);
  }
  const g = Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, Number(p.value)]));
  return (
    (Date.UTC(g.year, g.month - 1, g.day, g.hour, g.minute) - Math.floor(ms / 6e4) * 6e4) / 6e4
  );
}
const jlToday = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function jlDeviceZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}
// Home: the budget's home city, else the zone this phone was in before the trip.
function jlHome() {
  const o = budgetOrigin();
  if (o?.zone) return { zone: o.zone, name: o.name };
  let zone = '';
  try {
    zone = localStorage.getItem('tr-home-tz') || '';
  } catch {}
  return zone || jlDeviceZone() ? { zone: zone || jlDeviceZone(), name: 'home' } : null;
}
// Remember the phone's zone while still at home, so the card stays right once the phone moves.
function jlKeepHome(first) {
  if (budgetOrigin()?.zone || !first || jlToday() >= first) return;
  const z = jlDeviceZone();
  try {
    if (z && z !== C[S.trip[0]]?.tz) localStorage.setItem('tr-home-tz', z);
  } catch {}
}

// The time difference to the trip's first city, and what it means for the body.
function jlInfo() {
  const c = C[S.trip[0]],
    home = c?.tz && jlHome();
  if (!home || home.zone === c.tz) return null;
  const at = Date.parse((S.startDate || jlToday()) + 'T12:00:00Z'),
    ahead = (jlOffset(c.tz, at) - jlOffset(home.zone, at)) / 60;
  // The body takes the shorter way round: +14 h on the clock is 10 h later for the body.
  let shift = ((ahead % 24) + 24) % 24;
  if (shift >= 12) shift -= 24;
  if (Math.abs(shift) < 3) return null;
  const east = shift > 0,
    rate = east ? 1 : 1.5;
  return { c, home, ahead, shift, east, rate, days: Math.ceil(Math.abs(shift) / rate) };
}
// A big jump (5+ hours): the plan keeps the first day short.
const jlEase = () => Math.abs(jlInfo()?.shift || 0) >= 5;

// "1 pm", "12 am", "7:30 am"
function jlHour(h) {
  h = ((h % 24) + 24) % 24;
  const m = Math.round((h % 1) * 60),
    hh = Math.floor(h) % 12 || 12;
  return `${hh}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`;
}
function jlSpan([a, b]) {
  const x = jlHour(a),
    y = jlHour(b);
  return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -3)}–${y}` : `${x}–${y}`;
}
// The waking part of a stretch of hours, if an hour or more.
function jlClip([a, b]) {
  let best = null;
  for (const k of [-24, 0, 24]) {
    const lo = Math.max(a + k, JL_AWAKE[0]),
      hi = Math.min(b + k, JL_AWAKE[1]);
    if (hi - lo >= 1 && (!best || hi - lo > best[1] - best[0])) best = [lo, hi];
  }
  return best && [Math.round(best[0]), Math.round(best[1])];
}
// Day k after landing (0 = landing day): when daylight helps and when low light does.
function jlLight(j, k) {
  const left = Math.abs(j.shift) - Math.min(Math.abs(j.shift), k * j.rate);
  if (left < 2) return null;
  const low = JL_WAKE - 2 + Math.sign(j.shift) * left; // the body's low point, in local hours
  return j.east
    ? { sun: jlSunUp(j, k, jlClip([low, low + 6])), dim: jlClip([low - 6, low]) }
    : { sun: jlSunUp(j, k, jlClip([low - 6, low])), dim: jlClip([low, low + 6]) };
}
// Only while the sun is up: in Reykjavík in February it rises after nine.
function jlSunUp(j, k, sun) {
  const s = sun && S.startDate && wnShort(j.c, tpShift(S.startDate, k));
  if (!s) return sun;
  const a = Math.max(sun[0], Math.ceil(s.rise / 60)),
    b = Math.min(sun[1], Math.floor(s.set / 60));
  return b - a >= 1 ? [a, b] : null;
}

// "Tokyo +14 h": the clock difference people see.
const jlAhead = (j) =>
  `${j.ahead > 0 ? '+' : '−'}${String(Math.abs(j.ahead)).replace('.5', '½')} h`;
const jlShort = (j) => `${j.c.name} ${jlAhead(j)} · about ${j.days} days to settle`;

// A day's light as a bar from 6 am to midnight.
function jlBar(l, label) {
  const seg = (r, cls, ico) =>
    r
      ? `<span class="jl-seg ${cls}" style="left:${((r[0] - 6) / 18) * 100}%;width:${((r[1] - r[0]) / 18) * 100}%">${r[1] - r[0] >= 3 ? icon(ico) : ''}</span>`
      : '';
  return `<div class="jl-day"><b>${esc(label)}</b><div class="jl-bar" role="img" aria-label="${esc(label)}: ${l.sun ? `daylight ${jlSpan(l.sun)}` : ''}${l.sun && l.dim ? ', ' : ''}${l.dim ? `low light ${jlSpan(l.dim)}` : ''}">${seg(l.dim, 'dim', 'eyeoff')}${seg(l.sun, 'sun', 'sun')}</div></div>`;
}
const jlKeys = () =>
  `<p class="jl-keys" aria-hidden="true"><span class="sun">${icon('sun')}Daylight</span><span class="dim">${icon('eyeoff')}Low light</span></p>`;

// The landing time (kept on this phone) and what to do with the rest of that day.
const jlLandKey = () => `tr-land:${S.startDate || ''}:${S.trip[0] || ''}`;
function jlLand() {
  try {
    return localStorage.getItem(jlLandKey()) || '';
  } catch {
    return '';
  }
}
// Not typed, but a flight ticket says about when (src/edges.js).
function jlLandTold() {
  const l = typeof feLanding === 'function' ? feLanding() : null;
  return l ? `${String(Math.floor(l.h)).padStart(2, '0')}:${l.h % 1 ? '30' : '00'}` : '';
}
function jlLandTip(t = jlLand()) {
  if (!t) return '';
  const h = Number(t.slice(0, 2)) + Number(t.slice(3, 5)) / 60,
    tip =
      h >= 5 && h < 14
        ? ['bag', 'Rooms often open around 3 pm. Leave bags, then go outside.']
        : h >= 14 && h < 19
          ? ['sun', 'Check in, then a short walk in daylight.']
          : ['moon', 'Something light to eat, then bed.'];
  return `<p class="jl-tip">${icon(tip[0])}${tip[1]}</p>${h >= 5 && h < 17 ? `<p class="jl-tip">${icon('clock')}Nap 20 min at most. Bed after 9 pm.</p>` : ''}`;
}

// The Ready to go fold: nights before, on the plane, landing, first days.
function jlReadyHtml(j) {
  // Only nights still to come: the shift starts tonight, however few are left.
  const n = Math.min(3, Math.floor(Math.abs(j.shift)), Math.max(0, lmLeft() ?? 3)),
    step = j.east ? -1 : 1,
    night = (k) => {
      if (!S.startDate) return `${n - k} night${n - k > 1 ? 's' : ''} before`;
      const d = new Date(S.startDate + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() - (n - k));
      return dateGB(d, { weekday: 'short', timeZone: 'UTC' });
    },
    nights = Array.from(
      { length: n },
      (_, k) =>
        `<li><small>${esc(night(k))}</small>${icon('moon')}<b>${jlHour(JL_BED + step * (k + 1))}</b><small>up ${jlHour(JL_WAKE + step * (k + 1))}</small></li>`,
    ).join(''),
    sleepAt = [22 - j.ahead, 7 - j.ahead],
    days = [0, 1, 2]
      .map((k) => [k, jlLight(j, k)])
      .filter(([, l]) => l && (l.sun || l.dim))
      .map(([k, l]) => jlBar(l, k ? `Day ${k + 1}` : 'Day 1'))
      .join('');
  const place = esc(j.c.name);
  return `<div class="jl">
${
  n
    ? `<h5>${icon('calendar')}Nights before</h5><p class="jl-sub">1 h ${j.east ? 'earlier' : 'later'} each night, if you can</p>
<ul class="jl-nights">${nights}</ul>`
    : ''
}
${bzBodyHtml(j)}<h5>${icon('plane')}On the plane</h5>
<ul class="jl-plane"><li>${icon('clock')}Watch to ${place} time</li><li>${icon('moon')}<span>Sleep in ${place}'s night<small>${jlSpan(sleepAt)}${j.home.name === 'home' ? ' at home' : ` ${esc(j.home.name)} time`}</small></span></li><li>${icon('drop')}Water, not much coffee or alcohol</li></ul>
<h5>${icon('bag')}Landing</h5>
<label class="jl-land">Lands at <input type="time" id="jl-land" value="${esc(jlLand() || jlLandTold())}"></label>
<div class="jl-land-tip" aria-live="polite">${jlLandTip(jlLand() || jlLandTold())}</div>
${days ? `<h5>${icon('sun')}First days in ${place}</h5>${jlKeys()}${days}<p class="jl-axis" aria-hidden="true"><span></span><span><i>noon</i><i>6 pm</i></span></p>` : ''}
<p class="jl-src">Sleep pills or melatonin? Ask a doctor first. Advice from ${external('https://www.cdc.gov/yellow-book/hcp/travel-air-sea/jet-lag-disorder.html', 'CDC')} and ${external('https://www.nhs.uk/conditions/jet-lag/', 'NHS')}.</p>
</div>`;
}

// Today, for the first days of the trip: the light for today, in one line, and a short nap.
function jlTodayHtml(k, date = '') {
  const j = jlInfo(),
    l = j && k < 3 && jlLight(j, k);
  if (!l || !(l.sun || l.dim)) return '';
  // Indoors at work for most of it: what is left of the light, and the last coffee.
  const sun = date ? bzSun(l.sun, date) : '';
  return `<div class="jl-today">${jlBar(l, 'Body clock')}<p class="pm-bits">${sun || (l.sun ? `<span class="pm">${icon('sun')}Daylight ${jlSpan(l.sun)}</span>` : '')}${l.dim ? `<span class="pm">${icon('eyeoff')}Low light ${jlSpan(l.dim)}</span>` : ''}<span class="pm">${icon('clock')}Nap 20 min max</span></p>${k === 0 ? jlLandTip() : ''}</div>`;
}

document.addEventListener('change', (e) => {
  const x = e.target.closest('#jl-land');
  if (!x) return;
  try {
    if (x.value) localStorage.setItem(jlLandKey(), x.value);
    else localStorage.removeItem(jlLandKey());
  } catch {}
  const tip = $('.jl-land-tip');
  if (tip) tip.innerHTML = jlLandTip(x.value);
});
