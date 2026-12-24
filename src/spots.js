// Small things to spot: a few optional details in a city that are easy to walk past (what the fox
// holds in its mouth, the floor that chirps, the hooks on the gables), each with a drawing of its
// own. Never a list to finish: no counts, points, streaks or reminders, and nothing is compared.
//
// - City page: a short row of drawings (spCityHtml). A tap opens one: where to look, and "I found it".
// - Place sheet: the ones at that place (spPlaceHtml).
// - Today: one of them, folded under "More for today" (spTodayHtml).
// - Your own story: what you found shows as stickers on its day (spStoryHtml, spStoryFill).
// - The trip picture and little book: the same stickers (src/keepsake.js), unless you untick them.
//
// What was found is S.spots { id: 'YYYY-MM-DD' }, kept on this phone and in its backups. Friends
// who read a story do not see it.
//
// Data: data/spots.json, attached by build.mjs as c.spots with the city's details. An id starts
// with its city's id. Every one has the page it was checked on.

const SP_KIND = {
  look: ['eye', 'Look'],
  taste: ['food', 'Taste'],
  sound: ['megaphone', 'Listen'],
  view: ['sun', 'View'],
  try: ['hand', 'Try'],
};
// The drawings' own colours, the same in light and dark: they sit on a cream tile.
const SP_INK = {
  K: '#2a2724',
  O: '#c8501f',
  T: '#b9805f',
  S: '#ecd0b4',
  C: '#fffaf0',
  Y: '#d99a2b',
  G: '#4d6b4a',
  B: '#3f6d8c',
  R: '#9a9086',
};
// A drawing is parts split by |: a colour letter, then a path. A small letter draws a line.
const spArt = (s) =>
  `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${s.art
    .split('|')
    .map((part) => {
      const ink = SP_INK[part[0].toUpperCase()],
        line = part[0] !== part[0].toUpperCase();
      return `<path d="${esc(part.slice(1))}" ${line ? `fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"` : `fill="${ink}"`}/>`;
    })
    .join('')}</svg>`;

const spCityOf = (id) => CITIES.find((c) => c.spots?.some((s) => s.id === id));
const spById = (id) => spCityOf(id)?.spots.find((s) => s.id === id);
const spFound = (id) => S.spots[id] || '';
const spDay = (d) =>
  new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

// One drawing with its name, as a button. Found ones carry a small tick.
const spCard = (s) =>
  `<button type="button" class="sp-card${spFound(s.id) ? ' found' : ''}" data-sp="${esc(s.id)}"><span class="sp-tile">${spArt(s)}<span class="sp-tick" aria-hidden="true">${icon('check')}</span></span><span class="sp-name">${esc(s.name)}</span><span class="sr-only sp-said">${spFound(s.id) ? ', found' : ''}</span></button>`;

// City page.
function spCityHtml(c) {
  if (!c?.spots?.length) return '';
  return `<section class="sp-city" id="spots"><div class="rowhead"><h2>Small things to spot</h2></div><div class="sp-row">${c.spots.map(spCard).join('')}</div></section>`;
}

// Place sheet: what to spot while you are there.
function spPlaceHtml(p) {
  const list = (C[p?.cityId]?.spots || []).filter((s) => s.place === p.id);
  if (!list.length) return '';
  return `<section class="sp-place" aria-label="While you’re here">${list.map(spLine).join('')}</section>`;
}
// A small drawing beside its name and where to look, as one button.
const spLine = (s) =>
  `<button type="button" class="sp-line${spFound(s.id) ? ' found' : ''}" data-sp="${esc(s.id)}"><span class="sp-tile">${spArt(s)}<span class="sp-tick" aria-hidden="true">${icon('check')}</span></span><span><b>${esc(s.name)}</b><small>${esc(s.hint)}</small></span><span class="sr-only sp-said">${spFound(s.id) ? ', found' : ''}</span></button>`;

// Today, in the fold: one not found yet, at one of today's places first, then one that needs no
// place of its own. Which one changes with the day.
function spTodayHtml(here, d) {
  if (d?.to || !here?.spots) return '';
  const left = here.spots.filter((s) => !spFound(s.id)),
    ids = new Set((d?.items || []).map((p) => p.id)),
    at = left.filter((s) => ids.has(s.place)),
    any = left.filter((s) => !s.place),
    list = at.length ? at : any;
  return list.length ? spLine(list[new Date().getDate() % list.length]) : '';
}

// One up close: the drawing large, where to look, and marking it found (or not).
function spOpen(id) {
  const s = spById(id);
  if (!s) return;
  const [ico, word] = SP_KIND[s.kind],
    p = P[s.place];
  showModal(
    `<div class="modalcontent sp-sheet"><span class="sp-tile sp-big">${spArt(s)}<span class="sp-tick" aria-hidden="true">${icon('check')}</span></span><p class="sp-kind">${icon(ico)}${word}</p><h2>${esc(s.name)}</h2><p class="sp-hint">${esc(s.hint)}</p><div class="sp-do" data-sp-do="${esc(id)}">${spDoHtml(id)}</div><div class="sp-links">${p ? `<button type="button" class="inline-link" data-action="place" data-id="${esc(p.id)}">${icon('pin')}${esc(p.name)}</button>` : ''}${external(s.url, `${icon('link')}Where this comes from`, 'inline-link')}</div></div>`,
    s.name,
  );
  $('.sp-sheet').classList.toggle('found', Boolean(spFound(id)));
}
const spDoHtml = (id) =>
  spFound(id)
    ? `<p class="sp-was" role="status">${icon('check')}Found ${esc(spDay(spFound(id)))}</p><button type="button" class="inline-link" data-sp-undo="${esc(id)}">Not yet</button>`
    : `<button type="button" class="btn" data-sp-found="${esc(id)}">${icon('check')}I found it</button>`;

function spMark(id, on) {
  if (on) S.spots[id] = wkIso();
  else delete S.spots[id];
  persist();
  const box = $('.sp-do');
  if (box) {
    box.innerHTML = spDoHtml(id);
    box.querySelector('button').focus();
  }
  $('.sp-sheet')?.classList.toggle('found', on);
  document.querySelectorAll('[data-sp]').forEach((el) => {
    if (el.dataset.sp !== id) return;
    el.classList.toggle('found', on);
    el.querySelector('.sp-said').textContent = on ? ', found' : '';
  });
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-sp], [data-sp-found], [data-sp-undo]');
  if (!el) return;
  if (el.dataset.sp) spOpen(el.dataset.sp);
  else spMark(el.dataset.spFound || el.dataset.spUndo, Boolean(el.dataset.spFound));
});

// Your own story. A find belongs to the day it was marked, if that city was in the story then.
// Marked later that trip or within two weeks of coming home, it goes on the city's last day.
function spStoryDays(m) {
  const out = {};
  if (!m?.days.length || m.st.sample || !stMine(m.st)) return out;
  const until = new Date(m.days.at(-1).date + 'T12:00');
  until.setDate(until.getDate() + 14);
  for (const [id, date] of Object.entries(S.spots)) {
    const cid = m.cityIds.find((c) => id.startsWith(c + '-')),
      days = m.days.filter((d) => d.rows.some((r) => r.cityId === cid));
    if (!cid || date < days[0].date || date > wkIso(until)) continue;
    const day = days.find((d) => d.date === date) || days.filter((d) => d.date <= date).at(-1);
    (out[day.i] ||= []).push(id);
  }
  return out;
}
// The drawings come with the city's details, which a story does not wait for: an empty strip
// first, filled once they are here. If they don't come, the story is whole without it.
const spStoryHtml = (day) =>
  spStoryDays(storyNow)[day.i]
    ? `<div class="sp-story" data-sp-story="${day.i}" hidden></div>`
    : '';
function spStoryFill() {
  const m = storyNow,
    by = spStoryDays(m);
  if (!Object.keys(by).length) return;
  loadCities(m.cityIds).then(
    () => {
      for (const el of document.querySelectorAll('[data-sp-story]')) {
        const list = (by[el.dataset.spStory] || []).map(spById).filter(Boolean);
        el.hidden = !list.length;
        el.innerHTML = `<p class="sp-kind">${icon('eye')}Spotted</p><div class="sp-row">${list.map(spCard).join('')}</div>`;
      }
    },
    () => {},
  );
}
