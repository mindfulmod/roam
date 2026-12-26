// Sheets on today's sky, opened by their chips: the sun (uv), the air (aq), pollen (po) and the
// northern lights (ln). The chips and their sums are in src/sun.js, air.js, pollen.js and winter.js.
// Part of the last script (TAP_FILES in scripts/app-files.mjs).

const UV_STEPS = [
  ['clock', 'Shade from 11 to 3', 'When your shadow is shorter than you'],
  ['sun', 'Sunscreen SPF 30+', 'Every 2 hours, and after a swim'],
  ['shirt', 'Hat, sunglasses, a light shirt', 'Covers what sunscreen misses'],
  ['drop', 'Water as you go', 'Cool or cloudy days burn too'],
];

const PO_STEPS = [
  ['pill', 'Tablets in the morning', 'Before you head out, not after'],
  ['clock', 'Indoors at midday', 'Pollen peaks around noon and on windy days'],
  ['eye', 'Sunglasses on', 'Keeps it out of your eyes'],
  ['shirt', 'Shower and change at night', 'Leaves the pollen out of bed'],
];

function aqIndoor(c) {
  return typeof wxCoolHtml === 'function' && c ? wxCoolHtml(c, [], 'Good indoors here') : '';
}

const lnSkyLink = (c) => (c.wx?.sky ? external(c.wx.sky[1], `${esc(c.wx.sky[0])} ↗`) : '');

function lnNightsHtml(c, from = '') {
  const held = tkList().filter((t) => P[t.place]?.night === 'lights' && P[t.place].cityId === c.id);
  return `<ul class="ln-nights">${lnNights(c, from)
    .map((day) => {
      const t = wnSun(c, day),
        sky = lnSky(c, day),
        mine = held.find((x) => x.day === day);
      return `<li><b>${esc(tkDayWord(day))}</b><span>${sky ? `<i class="ln-bar" aria-hidden="true"><i style="width:${100 - sky.pct}%"></i></i>${lnWord(sky.pct)}` : `Dark from ${esc(slClock(t.dark, true))}`}</span>${mine ? `<small>${icon('ticket')}${mine.at ? esc(tpClock(mine.at)) : 'Booked'}</small>` : ''}</li>`;
    })
    .join('')}</ul>`;
}

function uvOpen(id) {
  const c = C[id];
  if (!c) return;
  const today = typeof wxIso === 'function' ? wxIso(new Date()) : '',
    n = uvFor(c, today),
    b = n == null ? null : UV_BAND(n);
  const head = b
    ? `<p class="uv-now"><b class="uv-n ${b[1]}">UV ${n}</b><span>${esc(b[0])} today</span></p>`
    : '';
  const html = `<div class="uv-sheet"><h2>Sun in ${esc(c.name)}</h2>${head}<ol class="uv-steps">${UV_STEPS.map(([ico, t, s]) => `<li>${icon(ico)}<span><b>${esc(t)}</b><small>${esc(s)}</small></span></li>`).join('')}</ol><p class="pk-foot">Forecast by ${external('https://open-meteo.com/', 'Open-Meteo ↗')} (CC BY 4.0) · ${external('https://www.who.int/news-room/questions-and-answers/item/radiation-the-ultraviolet-(uv)-index', 'UV index, WHO ↗')}</p></div>`;
  showModal(html, `Sun in ${c.name}`);
}

// The sheet: today's number on the scale, the steps, indoor places here.
function aqOpen(id) {
  const c = C[id];
  if (!c) return;
  const a = aqAlert(c, aqIso(new Date())),
    all = aqAreas(c),
    lvl = Math.max(a && a.n > 150 ? 2 : 1, ...all.map((x) => x.lvl));
  const head = a
    ? `<p class="aq-now-line"><b class="aq-n ${aqBand(a.n)[2]}">AQI ${a.n}</b><span>${esc(aqBand(a.n)[1])} ${a.today ? 'today' : 'tomorrow'}</span></p>`
    : all.length
      ? `<ul class="aq-tiles">${all.map(aqSeasonTile).join('')}</ul>`
      : '';
  const html = `<div class="aq-sheet"><h2>Hazy air in ${esc(c.name)}</h2>${head}${aqScale(a?.n)}${aqSteps(lvl)}${aqIndoor(c)}<p class="pk-foot">${a ? `Forecast by ${external('https://open-meteo.com/', 'Open-Meteo ↗')} (CAMS, CC BY 4.0) · ` : ''}${aqLink()}</p></div>`;
  showModal(html, `Hazy air in ${c.name}`);
}

function poOpen(id) {
  const c = C[id];
  if (!c) return;
  const a = poAlert(c, aqIso(new Date())),
    note = poNote(c),
    seasons = poSeasons(c);
  const head = a
    ? `<p class="po-now"><b>High ${esc(a.kinds.map((k) => PO_LIVE[k].toLowerCase()).join(', '))} pollen ${a.today ? 'today' : 'tomorrow'}</b></p>`
    : '';
  const when = seasons.length
    ? `<ul class="po-when">${seasons.map(([k, m]) => `<li><b>${esc(PO_KIND[k])}</b><small>${esc(aqSpan(m))}</small></li>`).join('')}</ul>`
    : '';
  const html = `<div class="po-sheet"><h2>Hay fever in ${esc(c.name)}</h2>${head}${when}${note ? `<p class="po-note">${icon('info')}<span>${esc(note)}</span></p>` : ''}<ol class="uv-steps">${PO_STEPS.map(([ico, t, s]) => `<li>${icon(ico)}<span><b>${esc(t)}</b><small>${esc(s)}</small></span></li>`).join('')}</ol><p class="pk-foot">${a ? `Forecast by ${external('https://open-meteo.com/', 'Open-Meteo ↗')} (CAMS, CC BY 4.0) · ` : ''}Usual seasons, not a forecast</p></div>`;
  showModal(html, `Hay fever in ${c.name}`);
}

function lnOpen(id) {
  const c = C[id];
  if (!c) return;
  const today = tlToday(),
    from = rdDates()?.first <= today ? today : '',
    known = lnNights(c, from).some((d) => lnSky(c, d)),
    step = ([ico, t, s]) =>
      `<li><span class="wx-ico">${icon(ico)}</span><span><b>${esc(t)}</b><small>${esc(s)}</small></span></li>`;
  showModal(
    `<div class="wx-sheet ln-sheet"><h2>Northern lights, ${esc(c.name)}</h2>${lnNightsHtml(c, from)}<ol class="wx-steps">${[
      ['moon', 'Dark and clear', 'Clouds hide them, however strong they are'],
      ['calendar', 'Go on the first clear night', 'Keep the later ones to try again'],
      ['ticket', 'Tour called off?', 'Ask for another night, then change the day on your ticket'],
      ['shirt', 'Your warmest layers', 'You stand still for hours'],
    ]
      .map(step)
      .join(
        '',
      )}</ol><p class="wx-link">${icon('eye')}<span>${[lnSkyLink(c), c.winter && external(c.winter.map[1], `${esc(c.winter.map[0])} ↗`)].filter(Boolean).join(' · ')}</span></p><p class="pk-foot">${known ? `Clouds by ${external('https://open-meteo.com/', 'Open-Meteo ↗')} (CC BY 4.0) · ` : ''}Nobody can promise the lights</p></div>`,
    `Northern lights, ${c.name}`,
  );
}
