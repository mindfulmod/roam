// The evenings for the northern lights, one by one (src/winter.js has the dark hours and the sky). Part of
// the last script (TAP_FILES).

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
const lnSkyLink = (c) => (c.wx?.sky ? external(c.wx.sky[1], `${esc(c.wx.sky[0])} ↗`) : '');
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
