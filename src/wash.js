// Clean clothes: on any trip past a week, washing turns from a non-issue into a small worry.
// Where do I wash? Will it dry in time? Do I pack for every day instead (and drag a heavy case)?
// Travellers who pack light do one wash a week, and how that works differs a lot by country:
// coin laundrettes on every street in Japan, drop-off by the kilo in Southeast Asia and Latin
// America, the stay washes a bag in Morocco or on safari, a flat with a washer but no dryer in
// much of Europe. Said once, calmly, it lets people pack half as much.
//
// - Practical tab (Out and about): the "Clean clothes" card (id qg-wash). Three drawn tiles (the
//   usual way and its rough price, drying, how long), one local note, a 10-minute sink wash in
//   three pictures, and a map search for one near your stay.
// - Wash day: past a week, the trip picks the day to wash, about every 6 days, in a city where
//   you stay on after it (so clothes dry, or come back from the laundry). Shown in Ready to go,
//   in Pack for this trip ("then wash on day 6") and on Today that day.
//
// Data: data/wash.json, built in as const WASH (small, so the trip's list works before city
// details load). countries{name:{way coin|drop|stay, also?, dry 0-2, usd [lo, hi], per
// load|kg|bag|piece, note?}}. Prices are kept in US dollars and shown in the local money.

const CW = typeof WASH !== 'undefined' ? WASH : { countries: {}, sources: [] };
const CW_CHECKED = 'Dec 2026';
const CW_WEEK = 7; // clothes for a week at most (as Pack for this trip counts them)
const cwInfo = (c) => (c ? CW.countries[c.country] : null);

// Small drawings, in the same line weight as the toilets card (cw-pic styles).
const cwSvg = (body) =>
  `<svg class="cw-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const CW_PICS = {
  washer: cwSvg(
    '<rect x="10" y="6" width="28" height="36" rx="4"/><path d="M10 14h28"/><circle cx="24" cy="28" r="9"/><path d="M17 29c2.3-2 4.7 2 7 0s4.7-2 7 0" class="cw-acc"/>',
  ),
  bag: cwSvg(
    '<path d="M15 17h18l4 21a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4z"/><path d="M18 17c0-5 3-9 6-9s6 4 6 9"/><path d="M18 30h12M20 35h8" class="cw-acc"/>',
  ),
  hanger: cwSvg(
    '<path d="M20 13a4 4 0 1 1 6 3.5c-1.3.8-2 1.6-2 3V21"/><path d="M24 21 6 33h36z"/><path d="M14 33v8h20v-8" class="cw-acc"/>',
  ),
  dryer: cwSvg(
    '<rect x="10" y="6" width="28" height="36" rx="4"/><path d="M10 14h28"/><circle cx="24" cy="28" r="9"/><path d="M21 24c-1.5 1.5 1.5 3 0 4.5M27 24c-1.5 1.5 1.5 3 0 4.5" class="cw-acc"/>',
  ),
  line: cwSvg(
    '<path d="M4 10h40"/><path d="M10 10 6 16l4 2v14h12V18l4-2-4-6" class="cw-acc"/><path d="M31 10v22h4l1-13 1 13h4V10"/>',
  ),
  clock: cwSvg('<circle cx="24" cy="24" r="16"/><path d="M24 14v10l7 5" class="cw-acc"/>'),
  sink: cwSvg(
    '<path d="M6 24h36a18 13 0 0 1-36 0z"/><path d="M24 24V12a4 4 0 0 1 4-4h4v5"/><path d="M18 31c2-1.5 4 1.5 6 0s4-1.5 6 0" class="cw-acc"/>',
  ),
  towel: cwSvg(
    '<rect x="6" y="17" width="36" height="14" rx="7"/><path d="M15 17v14M24 17v14M33 17v14" class="cw-acc"/>',
  ),
  night: cwSvg(
    '<path d="M4 12h30"/><path d="M10 12 6 18l4 2v12h12V20l4-2-4-6" class="cw-acc"/><path d="M44 30a7 7 0 1 1-8-10 6 6 0 0 0 8 10z"/>',
  ),
};
// The usual way, each [picture, title].
const CW_WAY = {
  coin: ['washer', 'Laundrette'],
  drop: ['bag', 'Drop it off'],
  stay: ['hanger', 'Ask your stay'],
};
const CW_ALSO = {
  coin: 'Self-service laundrettes too',
  drop: 'Drop-off laundries too: washed, dried, folded',
  stay: 'Or ask your stay to wash a bag',
};
const CW_TIME = {
  coin: ['About 2 hours', 'Wash, then dry'],
  drop: ['Back next day', 'Often the same evening'],
  stay: ['Ask in the morning', 'Back by evening or next day'],
};
const CW_DRY = [
  ['dryer', 'Dryers usual', ''],
  ['dryer', 'Laundrettes dry', 'Homes hang to dry'],
  ['line', 'Hang to dry', 'Allow a night'],
];
const CW_PER = { load: 'a load', kg: 'a kilo', bag: 'a bag', piece: 'a piece' };
// What to search the map for, by the usual way.
const CW_FIND = { coin: 'laundromat', drop: 'laundry service', stay: 'laundry' };
// A sink wash in ten minutes, each [picture, title, note].
const CW_SINK = [
  ['sink', 'Soak and squeeze', 'A wash sheet or shampoo'],
  ['towel', 'Roll in a towel', 'Stand on it to wring'],
  ['night', 'Hang overnight', 'Dry by morning'],
];

// US dollars as a rounded price tag in the local money, the way it is written there ("฿35").
function cwMoney(usd, cur) {
  const v = fromUSD(usd, cur),
    r = v < 20 ? Math.round(v) : Number(v.toPrecision(2));
  // Eight-digit amounts (Iranian rials) read as "IRR 4.6M", as the Money card does.
  return mnFmt(r || 1, cur).length > 12 ? mnShort(r, cur) : mnFmt(r || 1, cur);
}
// The rough price in the local money: "¥750–1,350 a load", and in your own money beside it.
function cwPrice(c, x) {
  const cur = c.currency && COSTS.fx[c.currency] ? c.currency : 'USD',
    [lo, hi] = x.usd.map((n) => cwMoney(n, cur)),
    local = lo === hi ? lo : `${lo}–${hi.replace(/^[^\d]+/, '')}`,
    home = mnSame(cur)
      ? ''
      : mnHomeRange(
          x.usd.map((n) => fromUSD(n, cur)),
          cur,
        );
  return { local: `${local} ${CW_PER[x.per]}`, home };
}

function cwTile(pic, title, note, home = '') {
  return `<li class="cw-tile">${CW_PICS[pic]}<b>${esc(title)}</b>${note ? `<small>${esc(note)}</small>` : ''}${home ? `<small class="cw-home">${esc(home)}</small>` : ''}</li>`;
}

// A map search for one near the stay you saved, or the middle of town.
function cwFindUrl(c, x) {
  const st = S.stays[c.id],
    at = st && Number.isFinite(st.lat) ? st : c;
  return `https://www.google.com/maps/search/${encodeURIComponent(CW_FIND[x.way])}/@${at.lat},${at.lon},15z`;
}

function washHtml(c) {
  const x = cwInfo(c);
  if (!x) return '';
  const p = cwPrice(c, x),
    [wPic, wTitle] = CW_WAY[x.way],
    [dPic, dTitle, dNote] = CW_DRY[x.dry],
    [tTitle, tNote] = CW_TIME[x.way];
  const tiles = [
    cwTile(wPic, wTitle, p.local, p.home),
    cwTile(dPic, dTitle, dNote),
    cwTile('clock', tTitle, tNote),
  ].join('');
  const mine = cwDays().filter((d) => d.c.id === c.id);
  const day = mine.length
    ? `<p class="cw-mine">${icon('calendar')}<span><b>Your wash day${mine.length > 1 ? 's' : ''}</b> · day ${listNames(mine.map((d) => String(d.i + 1)))} here</span></p>`
    : '';
  const sink = CW_SINK.map(
    ([pic, t, n], i) =>
      `<li class="cw-tile cw-step"><span class="cw-n" aria-hidden="true">${i + 1}</span>${CW_PICS[pic]}<b>${esc(t)}</b><small>${esc(n)}</small></li>`,
  ).join('');
  // The safari outfitter's page only beside the safari camps' note.
  const srcs = (CW.sources || [])
    .filter(([t]) => !/safari/i.test(t) || /safari/i.test(x.note || ''))
    .map(([t, u]) => external(u, esc(t.split(':')[0]) + ' ↗'));
  return `<section class="cwcard" id="qg-wash" aria-labelledby="cw-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('shirt')}</span><div><h3 id="cw-h-${c.id}">Clean clothes</h3><p>One wash a week, and pack half</p></div></header>${day}<ul class="cw-tiles">${tiles}</ul>${x.also ? `<p class="cw-line">${icon('plus')}<span>${esc(CW_ALSO[x.also])}</span></p>` : ''}${x.note ? `<p class="cw-line">${icon('info')}<span>${esc(x.note)}</span></p>` : ''}<h4 class="mv-sub">Sink wash, 10 minutes</h4><ol class="cw-tiles cw-sink">${sink}</ol><div class="fd-actions">${external(cwFindUrl(c, x), `${icon('pin')} Find one near you ↗`, 'btn small light')}</div><p class="mv-fine">${[`Checked ${esc(CW_CHECKED)}`, 'rough prices', ...srcs].join(' · ')}</p></section>`;
}

// The Practical tile's two lines: the way and its price, and drying.
function cwFact(c) {
  const x = cwInfo(c);
  if (!x) return '';
  return prLines(`${CW_WAY[x.way][1]} · ${cwPrice(c, x).local}`, CW_DRY[x.dry][1]);
}

// --------------------------------------------------------------------------- Wash days
// Past a week of days in cities, the days to wash: about every 6 days, never a travel day or a
// city's last day (clothes need the night to dry, or the laundry to bring them back), and where
// drying is slow, a day with two nights still to come. Each { i: index in rdDayList, c }.
function cwDays() {
  if (!S.trip.length || typeof rdDayList !== 'function') return [];
  const list = rdDayList(),
    // From hut to hut you wash a pair of socks in the sink and wear the rest again; a ship has its own laundry.
    off = (d) => d.to || d.day?.trail || d.day?.cz,
    worn = list.filter((d) => !off(d)).length;
  if (worn <= CW_WEEK + 1) return [];
  // Nights still to come in the same city after each day (-1 on a travel day).
  const left = list.map((d, j) => {
    if (off(d)) return -1;
    let n = 0;
    for (let k = j + 1; k < list.length && !list[k].to; k++) n++;
    return n;
  });
  const out = [];
  let t = CW_WEEK - 2; // day 6: a clean set again for day 7
  // Wear left after the last wash: past a week and a day, another wash.
  const rest = (from) => list.filter((d, k) => k > from && !off(d)).length;
  while (t <= list.length - 2 && rest(out.at(-1)?.i ?? -1) > CW_WEEK + 1) {
    let best = -1,
      score = -Infinity;
    for (let j = Math.max(1, t - 3); j <= Math.min(list.length - 2, t + 1); j++) {
      if (left[j] < 1) continue;
      const x = cwInfo(list[j].city),
        sc =
          -Math.abs(j - t) +
          (left[j] >= 2 || x?.dry === 0 ? 1 : 0) +
          (x && x.way !== 'stay' ? 0.5 : 0);
      if (sc > score) {
        score = sc;
        best = j;
      }
    }
    if (best < 0) {
      t++;
      continue;
    }
    out.push({ i: best, c: list[best].city });
    t = best + CW_WEEK - 1;
  }
  return out;
}

const cwDayWords = (days) =>
  days.length === 1
    ? `Day ${days[0].i + 1} in ${days[0].c.name}`
    : `Days ${listNames(days.map((d) => String(d.i + 1)))}`;

// Ready to go: the wash days, each with how it works in that city.
function cwReadyRow() {
  const days = cwDays().filter((d) => !ltOpenStop(d.c.id));
  if (!days.length) return null;
  const more = `<ul class="ez-rows cw-ready">${days
    .map(({ i, c }) => {
      const x = cwInfo(c);
      const how = x ? `${CW_WAY[x.way][1]} · ${cwPrice(c, x).local}` : 'How it works';
      // One wash day: the row has its day and city already.
      return days.length > 1
        ? rdGo(c.id, 'wash', `Day ${i + 1} · ${c.name}`, how)
        : rdGo(c.id, 'wash', how);
    })
    .join('')}</ul><p class="rm-tip">${icon('bag')}<span>Pack for a week only</span></p>`;
  return { id: 'wash', ico: 'shirt', title: 'Wash day', short: cwDayWords(days), more };
}

// Pack for this trip: what the clothes header says after "Clothes for 7 days".
function cwPackWhen() {
  const days = cwDays();
  if (!days.length) return '';
  return days.length === 1
    ? `then wash on day ${days[0].i + 1}`
    : `wash on ${cwDayWords(days).toLowerCase()}`;
}
function cwPackRow() {
  if (!cwDays().length) return null;
  return { id: 'washkit', ico: 'drop', title: 'Wash sheets and a laundry bag', why: [] };
}

// Today, on a wash day: the way, the price, and the card one tap away.
function cwTodayHtml(c, i) {
  const x = cwInfo(c);
  if (!x || !cwDays().some((d) => d.i === i)) return '';
  const bits = `${CW_WAY[x.way][1]} · ${cwPrice(c, x).local}`;
  return `<button type="button" class="cw-chip cw-today" data-action="qg-jump" data-id="${c.id}" data-key="wash" aria-label="Wash day in ${esc(c.name)}: ${esc(bits)}">${CW_PICS[CW_WAY[x.way][0]]}<span><b>Wash day</b><small>${esc(bits)}</small></span>${icon('arrow')}</button>`;
}
