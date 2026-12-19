// Strong sun: a burn on day one can spoil a whole trip, and the sun abroad is often far
// stronger than at home (Canada's summer UV is 7 or 8; Tokyo in July, Bali or Cusco reach 11 and
// more). People feel the heat, not the UV, so a cool, breezy day can burn worst.
//
// - Today: when the day's forecast UV index (Open-Meteo, the same daily call as the heatwave
//   check in src/wx.js) is 6 or more, one chip: "Very strong sun · UV 10" with the habits that
//   matter. It leads in the morning; after 3 pm it waits in More. A tap opens the steps.
//
// UV bands are the WHO's: 3-5 moderate, 6-7 high, 8-10 very high, 11+ extreme.

const UV_BAND = (n) =>
  n >= 11
    ? ['Extreme sun', 'uv-x']
    : n >= 8
      ? ['Very strong sun', 'uv-v']
      : n >= 6
        ? ['Strong sun', 'uv-h']
        : null;

// The day's UV from the kept forecast, rounded, or null.
function uvFor(c, date) {
  const f = typeof wxFcAll === 'function' ? wxFcAll()[c?.id] : null,
    d = f?.d.find((x) => x[0] === date);
  return d && Number.isFinite(d[3]) ? Math.round(d[3]) : null;
}

const uvSvg =
  '<svg class="uv-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="8" class="uv-acc"/><path d="M24 6v6M24 36v6M6 24h6M36 24h6M11 11l4 4M33 33l4 4M37 11l-4 4M15 33l-4 4"/></svg>';

function uvChip(c, date) {
  const n = uvFor(c, date),
    b = n == null ? null : UV_BAND(n);
  if (!b) return `<span class="uv-fc" data-city="${c.id}" data-date="${date}" hidden></span>`;
  return `<button type="button" class="uv-today uv-fc on" data-action="uv-open" data-id="${c.id}" data-city="${c.id}" data-date="${date}">${uvSvg}<span><b>${esc(b[0])}</b><small><b class="uv-n ${b[1]}">UV ${n}</b> · shade 11 to 3, hat, sunscreen</small></span>${icon('arrow')}</button>`;
}
function uvTodayHtml(c, date) {
  if (!c) return '';
  return uvChip(c, date);
}
const uvTodayNow = (c, date) => (uvFor(c, date) ?? 0) >= 6 && new Date().getHours() < 15;

// The forecast came in (src/wx.js): fill in today's chip.
function uvSwap(c) {
  document.querySelectorAll(`.uv-fc[data-city="${c.id}"]`).forEach((el) => {
    el.outerHTML = uvChip(c, el.dataset.date);
  });
}

const UV_STEPS = [
  ['clock', 'Shade from 11 to 3', 'When your shadow is shorter than you'],
  ['sun', 'Sunscreen SPF 30+', 'Every 2 hours, and after a swim'],
  ['shirt', 'Hat, sunglasses, a light shirt', 'Covers what sunscreen misses'],
  ['drop', 'Water as you go', 'Cool or cloudy days burn too'],
];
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

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="uv-open"]');
  if (b) uvOpen(b.dataset.id);
});
