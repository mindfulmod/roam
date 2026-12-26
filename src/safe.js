// After dark: feeling safe out and about. Getting sick and losing things have their own help
// (src/help.js); this is the everyday worry before it: is it fine to walk back late, how do I get
// a safe ride home, which local tricks should I know, and does someone at home know where I am.
// Surveys: Global Rescue 2025 (a third of travellers have met theft or scams abroad; 68% of solo
// travellers use only known drivers), Holiday Extras Feb 2026 (half of women change what they do
// abroad: going out alone, nights, some areas or rides).
//
// Data: data/safe.json countries{name:{night 1-3, ride, tricks?:[[icon, name, tell]]}} and
// cities{id:{night?, ride?, dark?, tricks?}}, merged by build.mjs into c.safe {night, ride, dark?,
// tricks} (city tricks first, three at most). CITY_DETAIL, so the offline trip copy keeps it.

const SF_CHECKED = 'Dec 2026';
const SF_NIGHT = [
  '',
  ['Ride door to door after dark', 'Ride after dark'],
  ['Busy, lit streets after dark', 'Busy streets at night'],
  ['Easy to walk about after dark', 'Easy after dark'],
];

// Three small moons, as many lit as the night is easy.
function sfPips(n) {
  return `<span class="sf-pips" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
}

// The city's card on the Practical tab.
function safeHtml(c) {
  const s = c.safe;
  if (!s) return '';
  // Car apps and the last train are in Getting around (src/around.js), one tap away.
  const tiles = [
    `<li class="mv-app sf-ride">${icon('taxi')}<small>Ride home</small><b>${esc(s.ride)}</b></li>`,
  ];
  const tricks = (s.tricks || [])
    .map(
      ([ico, name, tell], i) =>
        `<details class="help-fold sf-trick" id="sf-${c.id}-${i}"><summary>${icon(ico)}<span>${esc(name)}</span>${icon('down')}</summary><div class="help-body"><p>${esc(tell)}</p></div></details>`,
    )
    .join('');
  return `<section class="safecard" id="qg-safe" aria-labelledby="sf-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('moon')}</span><div><h3 id="sf-h-${c.id}">After dark</h3><p>Feeling easy in ${esc(c.name)}</p></div></header><p class="sf-night sf-n${s.night}">${sfPips(s.night)}<b>${esc(SF_NIGHT[s.night][0])}</b></p>${s.dark ? `<p class="sf-dark">${icon('eye')}<span><small>Late at night, skip</small>${esc(s.dark)}</span></p>` : ''}<ul class="mv-apps sf-tiles">${tiles.join('')}</ul><h4 class="mv-sub">${tricks ? 'Tricks to know' : 'Tricks'}</h4>${tricks || `<p class="sf-none">${icon('check')}None that are common.</p>`}${tpSightsHtml(c)}<div class="fd-actions"><button type="button" class="btn small light" data-action="sf-share" data-id="${c.id}">${icon('share')} Let someone know</button>${c.around ? `<button type="button" class="btn small light" data-action="qg-jump" data-id="${c.id}" data-key="around">${icon('taxi')} Car apps, last ride</button>` : ''}</div><p class="mv-fine">Checked ${esc(SF_CHECKED)} · ${external('https://en.wikivoyage.org/wiki/Common_scams', 'Wikivoyage ↗')}</p></section>`;
}

// Today, on the trip: how easy the night is, the one local trick worth knowing, and in the
// evening a one-tap way back to the stay.
function sfTodayHtml(c, now = new Date()) {
  const s = c.safe;
  // On safari the rule after dark is another one (src/safari.js).
  if (!s || c.safari) return '';
  const st = S.stays[c.id],
    late = now.getHours() >= 16,
    home =
      late && st && Number.isFinite(st.lat)
        ? `<a class="sf-home" href="${esc(mapsDirections([st], s.night < 2 ? 'driving' : 'transit'))}" target="_blank" rel="noopener noreferrer">${icon('pin')}Back to stay</a>`
        : '';
  const trick = s.tricks?.[0];
  return `<div class="sf-today"><button type="button" class="sf-chip" data-action="qg-jump" data-id="${c.id}" data-key="safe" aria-label="After dark in ${esc(c.name)}: ${esc(SF_NIGHT[s.night][0])}${trick ? `. Trick to know: ${esc(trick[1])}` : ''}">${sfPips(s.night)}<span>${esc(SF_NIGHT[s.night][1])}</span>${trick ? `<span class="sf-tk">${icon(trick[0])}<span><small>Watch for:</small> ${esc(trick[1])}</span></span>` : ''}</button>${home}</div>`;
}

// "Let someone know": today's plan and the stay as a short message for someone at home.
function sfMessage(cid) {
  const c = C[cid],
    st = S.stays[cid];
  let stops = [],
    ride = '';
  const dates = typeof rdDates === 'function' ? rdDates() : null;
  if (dates && dates.today >= dates.first && dates.today <= dates.last) {
    const list = rdDayList(),
      i = tpDays(dates.first, dates.today),
      d = list[i],
      eve = tvLastNight(list, i, dates.today);
    if (d?.city?.id === cid && d.items) stops = d.items.map((p) => p.name);
    // On the road: what you are on and when it gets in, instead of a city you are not in yet.
    const to = d?.to || d?.night;
    if (to) {
      const at = tvTrainAt(dates.today, d.city, to),
        min = tvLeg(d.city, to)?.min[1] || d.leg.minutes,
        there = at != null && min ? at + min + tvShift(d.city, to, dates.today) : null;
      ride = `${d.night ? 'Tonight' : 'Today'}: ${tvMode(d.city, to).replace(/^./, (x) => x.toLowerCase())} from ${d.city.name} to ${to.name}${at != null ? `, leaving ${lvClock(at)}` : ''}${there != null ? `, there about ${lvClock(there)}${there >= 1440 ? ' tomorrow' : ''}` : ''}.`;
    } else if (eve?.there > nuMins(tlNow()))
      ride = `On the way from ${eve.from.name} to ${d.city.name}, there about ${lvClock(eve.there)}.`;
  }
  const trail = cmnWhere(tlToday()) || czWhere(tlToday());
  if (trail) return trail.join('\n');
  const lines = [
    ride || `I’m in ${c.name}, ${c.country}.`,
    stops.length && `Today: ${stops.slice(0, 6).join(', ')}.`,
    st && `Staying at ${st.label}${st.address ? `, ${st.address}` : ''}.`,
    st &&
      Number.isFinite(st.lat) &&
      `https://www.google.com/maps/search/?api=1&query=${st.lat},${st.lon}`,
  ].filter(Boolean);
  return lines.join('\n');
}
async function sfShare(cid) {
  if (C[cid]) await sfSend(sfMessage(cid), 'Copied. Paste it to someone at home.');
}
// The phone's own share sheet, else the clipboard, else the words to copy by hand.
async function sfSend(text, copied) {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(copied);
  } catch {
    showModal(
      `<div class="help-sheet"><h2>Let someone know</h2><p class="sf-msg">${esc(text).replace(/\n/g, '<br>')}</p></div>`,
      'Let someone know',
    );
  }
}
