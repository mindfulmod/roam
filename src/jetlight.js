// Body clock, as it is drawn: the light bars, the Ready to go fold and Today's line. The sums are in
// src/jetlag.js.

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

function jlLandTip(t = jlLand()) {
  if (!t) return '';
  const h = Number(t.slice(0, 2)) + Number(t.slice(3, 5)) / 60,
    tip =
      h >= 5 && h < 14
        ? ['bag', 'Rooms often open around 3 pm. Leave bags, then go outside.']
        : h >= 14 && h < 19
          ? ['sun', 'Check in, then a short walk in daylight.']
          : ['moon', 'Something light to eat, then bed.'];
  return `<p class="jl-tip">${icon(tip[0])}${tip[1]}</p>${h >= 5 && h < 17 ? `<p class="jl-tip">${icon('clock')}${kdNaps() ? 'Your own nap' : 'Nap'} 20 min at most. Bed after 9 pm.</p>` : ''}`;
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
  return `<div class="jl-today">${jlBar(l, 'Body clock')}<p class="pm-bits">${sun || (l.sun ? `<span class="pm">${icon('sun')}Daylight ${jlSpan(l.sun)}</span>` : '')}${l.dim ? `<span class="pm">${icon('eyeoff')}Low light ${jlSpan(l.dim)}</span>` : ''}<span class="pm">${icon('clock')}${kdNaps() ? 'Your own nap: ' : 'Nap '}20 min max</span></p>${k === 0 ? jlLandTip() : ''}</div>`;
}
