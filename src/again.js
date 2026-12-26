// ---------------------------------------------------------------------------------------------
// Coming back: pick up where you left off, with nothing to find again and nothing to type again.
//   - "Where you left off" on home: the last cities and places you looked at, one picture each.
//     A city opens on the tab you had open (Food, Practical...), a place opens its sheet.
//   - The same few, as soon as you tap the empty search box, so a name you half remember is one
//     tap away instead of a search.
//   - Words you were typing in the group plan or a comment are kept on this phone until you send
//     them, so closing the app, losing signal or a redraw never throws them away.
// All kept only on this phone (localStorage), never sent anywhere. Nothing shows on the trip
// itself (Today is the focus then), and a first ever visit has nothing to show.
// ---------------------------------------------------------------------------------------------
const AG_KEY = 'tr-recent',
  AG_MAX = 12,
  AG_DRAFTS = 'tr-drafts',
  AG_DRAFT_DAYS = 21;
const AG_TAB = { food: 'Food', shop: 'Shopping', arrival: 'Practical' };

function agRead() {
  try {
    const l = JSON.parse(localStorage.getItem(AG_KEY) || '[]');
    return Array.isArray(l)
      ? l.filter(
          (x) =>
            x &&
            (x.k === 'city' ? validCity(x.id) : x.k === 'place' && validPlace(x.id)) &&
            !qtAwayCity(x.k === 'city' ? x.id : P[x.id].cityId),
        )
      : [];
  } catch {
    return [];
  }
}
// Note one look: newest first, each city or place once.
function agSeen(k, id, tab) {
  if (k === 'city' ? !validCity(id) : !validPlace(id)) return;
  const l = agRead().filter((x) => !(x.k === k && x.id === id));
  l.unshift({ k, id, ...(tab && AG_TAB[tab] ? { tab } : {}), at: Date.now() });
  try {
    localStorage.setItem(AG_KEY, JSON.stringify(l.slice(0, AG_MAX)));
  } catch {
    /* private browsing: nothing to pick up next time */
  }
}
function agForget() {
  try {
    localStorage.removeItem(AG_KEY);
  } catch {
    /* nothing kept */
  }
}
// The looks worth showing, newest first, never more than `n`.
const agList = (n) => agRead().slice(0, n);
const agHref = (x) => `#/city/${x.id}${x.tab ? '?tab=' + x.tab : ''}`;
function agTile(x) {
  const name = x.k === 'city' ? C[x.id].name : P[x.id].name,
    sub = x.k === 'city' ? AG_TAB[x.tab] || C[x.id].country : C[P[x.id].cityId].name,
    pic = x.k === 'city' ? photoTag(x.id, '', true, true) : visualTag(x.id, '', true, true);
  // A place opens its own sheet; a link keeps a long press and a new tab working for cities.
  return x.k === 'place'
    ? `<button type="button" class="ag-tile" data-action="ag-place" data-id="${esc(x.id)}">${pic}<span><strong>${esc(name)}</strong><small>${esc(sub)}</small></span></button>`
    : `<a class="ag-tile" href="${esc(agHref(x))}">${pic}<span><strong>${esc(name)}</strong>${sub ? `<small>${esc(sub)}</small>` : ''}</span></a>`;
}
// Home's row. `skip`: a city the hero or ticket already shows.
function agRowHtml(skip) {
  const list = agList(6)
    .filter((x) => !(x.k === 'city' && x.id === skip))
    .slice(0, 5);
  if (!list.length) return '';
  return `<section class="ag-row" aria-labelledby="ag-h"><div class="ag-head"><h2 id="ag-h">Where you left off</h2><button type="button" class="ag-clear" data-action="ag-clear" aria-label="Clear where you left off">${icon('close')}<span>Clear</span></button></div><div class="ag-tiles">${list.map(agTile).join('')}</div></section>`;
}
// What the search box understands besides names, three a day, each in or near its season. A month
// left out means any time. They are asked of the search itself, so each opens what typing it would.
const AG_ASKS = [
  ['northern lights', [9, 10, 11, 12, 1, 2]],
  ['somewhere warm', [11, 12, 1, 2, 3]],
  ['cherry blossom', [1, 2, 3, 4]],
  ['christmas markets', [9, 10, 11]],
  ['hot springs'],
  ['quiet beach', [4, 5, 6, 7, 8]],
  ['safari', [5, 6, 7, 8, 9]],
  ['wine', [7, 8, 9]],
  ['waterfalls'],
  ['honeymoon'],
  ['whales', [1, 2, 3, 6, 7, 8]],
];
function agAsks(n) {
  const m = new Date().getMonth() + 1,
    list = AG_ASKS.filter(([, months]) => !months || months.includes(m)),
    from = freshDay() % list.length;
  return [...list.slice(from), ...list.slice(0, from)]
    .slice(0, n)
    .map(([q]) => ({ ...searchSuggest(q)[0], asked: q }))
    .filter((e) => e.kind);
}
// The search box, empty and tapped: the last few looks, in the suggestion list's own shape, then a
// few things to ask for, so a person with no name in mind has somewhere to start.
function agSuggest() {
  const el = $('#search-suggest');
  if (!el) return;
  const list = agList(3),
    asks = agAsks(list.length ? 2 : 3);
  if (!list.length && !asks.length) return;
  el.hidden = false;
  el.innerHTML = `${list.length ? '<p class="ag-sg-h">Looked at lately</p>' : ''}${list
    .map(
      (x) =>
        `<button role="option" data-action="sg" data-kind="${x.k}" data-id="${esc(x.id)}"${x.tab ? ` data-tab="${x.tab}"` : ''}>${x.k === 'city' ? photoTag(x.id) : visualTag(x.id)}<span><strong>${esc(x.k === 'city' ? C[x.id].name : P[x.id].name)}</strong><small>${esc(x.k === 'city' ? AG_TAB[x.tab] || C[x.id].country : C[P[x.id].cityId].name)}</small></span></button>`,
    )
    .join(
      '',
    )}${asks.length ? `<p class="ag-sg-h">${list.length ? 'Or ask for' : 'Ask for a place, or…'}</p>${asks.map(sgRow).join('')}` : ''}${sgRow(KN_ALL)}`;
}
document.addEventListener('focusin', (e) => {
  if (e.target.id === 'browse-search' && !e.target.value.trim()) agSuggest();
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'browse-search' && !e.target.value.trim()) agSuggest();
});
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action]');
  if (!t) return;
  if (t.dataset.action === 'ag-place') {
    placeList = agList(6)
      .filter((x) => x.k === 'place')
      .map((x) => x.id);
    openPlace(t.dataset.id);
  } else if (t.dataset.action === 'ag-clear') {
    agForget();
    const row = t.closest('.ag-row');
    if (row) row.remove();
    toast('Cleared from this phone');
  }
});

// ---------------------------------------------------------------- words you were typing
// Which forms keep their words: the group plan's add forms and replies, comments on a friend's
// story, and the story's own titles and day words. Never sign-in, money or search boxes.
const AG_FORMS = '.pl-form, .pl-replyform, .vw-say, .ed-form';
function agFormKey(f) {
  const d = f.dataset;
  return [
    location.hash.split('?')[0],
    f.className.split(' ')[0],
    d.kind || '',
    d.item || '',
    d.i || '',
    d.day || '',
  ].join('|');
}
const agFields = (f) =>
  [...f.elements].filter(
    (el) =>
      el.name &&
      !el.readOnly &&
      (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|url)$/.test(el.type))),
  );
function agDrafts() {
  try {
    const all = JSON.parse(localStorage.getItem(AG_DRAFTS) || '{}') || {},
      old = Date.now() - AG_DRAFT_DAYS * 864e5;
    for (const k of Object.keys(all)) if (!(all[k]?.at > old)) delete all[k];
    return all;
  } catch {
    return {};
  }
}
function agKeep(all) {
  try {
    if (Object.keys(all).length) localStorage.setItem(AG_DRAFTS, JSON.stringify(all));
    else localStorage.removeItem(AG_DRAFTS);
  } catch {
    /* private browsing: words live only as long as the page */
  }
}
document.addEventListener('input', (e) => {
  const f = e.target.form;
  if (!f || !f.matches(AG_FORMS) || !agFields(f).includes(e.target)) return;
  const all = agDrafts(),
    key = agFormKey(f),
    v = {};
  for (const el of agFields(f)) if (el.value.trim()) v[el.name] = el.value;
  if (Object.keys(v).length) all[key] = { v, at: Date.now() };
  else delete all[key];
  agKeep(all);
});
// Sent: forget the words (capture, before the form's own handler redraws the page).
document.addEventListener(
  'submit',
  (e) => {
    const f = e.target;
    if (!f.matches?.(AG_FORMS)) return;
    const all = agDrafts();
    delete all[agFormKey(f)];
    agKeep(all);
  },
  true,
);
// Put kept words back into any of those forms as it is drawn, if its boxes are still empty.
// A closed "Add a poll" fold with your words in it opens, so they are seen.
function agRefill() {
  const forms = $$(AG_FORMS).filter((f) => !f.dataset.agDone);
  if (!forms.length) return;
  const all = agDrafts();
  for (const f of forms) {
    f.dataset.agDone = '1';
    const d = all[agFormKey(f)];
    if (!d) continue;
    let put = false;
    for (const el of agFields(f))
      if (!el.value && d.v[el.name]) ((el.value = d.v[el.name]), (put = true));
    if (!put) continue;
    f.classList.add('ag-kept');
    const fold = f.closest('details');
    if (fold && !fold.open) fold.open = true;
  }
}
let agQueued = false;
new MutationObserver(() => {
  if (agQueued) return;
  agQueued = true;
  requestAnimationFrame(() => {
    agQueued = false;
    agRefill();
  });
}).observe(document.body, { childList: true, subtree: true });
