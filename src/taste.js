// While you wait: the weeks before a trip are mostly things to do. This is the other half, one thing
// at a time from where you are going to read, watch, cook, hear or learn at home. A slim row on the
// plan, under Ready to go; tapped, a sheet with the pick of the moment and the rest of the list.
//
// Nothing is due, counted or missed. The list is spread over the last 25 weeks by the calendar
// alone: close together near the trip, far apart before, a book early and a few words of the language in the last two weeks
// (src/words.js), which is all a trip gets where we have no list yet.
// So nothing is stored but what you enjoyed (S.checklist, ids start "tw-"), and friends with the
// same trip and dates see the same pick, which makes an evening of it.
//
// The pictures are ours: a room at home, with the city you are going to already at the window (its
// skyline, src/skyline.js). No posters, covers, words or recipes of anyone else's.
// Data: data/taste.json, on each city as c.taste. How to add to it: docs/taste.md.
const TW_KIND = {
  read: ['book', 'A book', 'Read it'],
  watch: ['film', 'A film', 'Saw it'],
  listen: ['music', 'Something to hear', 'Heard it'],
  cook: ['food', 'Something to cook', 'Made it'],
  learn: ['hand', 'Something to learn', 'Did it'],
  say: ['chat', 'A few words', ''],
};
const TW_MOST = 9; // a few well-chosen things, and then the words
let twOpen = ''; // the one the sheet shows

// The trip's list, early to late. Several countries take turns; home's own is left out.
function twList() {
  const home = enHome(),
    by = new Map();
  for (const id of S.trip) {
    const c = C[id];
    if (!c?.taste || c.country === home) continue;
    if (!by.has(c.country)) by.set(c.country, new Map());
    for (const x of c.taste)
      if (
        !(x.grown && S.kids) &&
        !(x.k === 'cook' && fdHas(`${x.t} ${x.line}`)) &&
        !by.get(c.country).has(x.id)
      )
        by.get(c.country).set(x.id, { ...x, city: x.at ? id : '' });
  }
  const lists = [...by].map(([country, m]) => {
    const cities = [...new Set(S.trip)].filter((id) => C[id].country === country);
    // Each country in the order of its own list, whichever city it came from first. The window
    // shows the city it is about, else the country's cities in turn.
    const order = [...m.values()].sort((a, b) => a.n - b.n);
    return order.map((x, i) => ({ ...x, city: x.city || cities[i % cities.length] }));
  });
  let out = [];
  for (let i = 0; out.length < lists.flat().length; i++)
    for (const l of lists) if (l[i]) out.push(l[i]);
  out = out.slice(0, TW_MOST);
  const ws = waList(home);
  if (ws.length) out.push({ id: 'words', k: 'say', t: waTitle(ws), ws, city: ws[0].cid });
  return out;
}
// Which one today, `left` days before the trip, and the day the next one comes. Slot k, counted from
// the trip, begins `from(k)` days before it.
function twNow(n, left, first) {
  const from = (k) => (k >= n ? Infinity : Math.round(14 + 161 * ((k - 1) / (n - 2 || 1)) ** 1.5));
  let k = 1;
  while (k < n && left > from(k)) k++;
  return { i: n - k, next: k > 1 ? tpShift(first, -from(k - 1)) : '' };
}
const twDone = (x) => S.checklist.includes('tw-' + x.id);
const twBy = (x) => (x.by ? `${x.by}, ${x.y}` : '');

function twPick(dates = rdDates()) {
  if (!dates || dates.today >= dates.first) return null;
  const list = twList();
  const left = tpDays(dates.today, dates.first),
    only = list[0]?.k === 'say'; // nothing but words: they wait for the last four weeks
  if (!list.length || (only && left > 28)) return null;
  const now = twNow(list.length, left, dates.first);
  return {
    list,
    now: list[now.i],
    next: now.next,
    word: waToday(list.at(-1), left, only ? 28 : 14),
  };
}

// ---------------------------------------------------------------- the picture
// A room at home in the evening, 320 x 200. The window is HTML with the skyline in it; what stands
// in front of it is drawn over.
const TW_FRONT = {
  read: `<path class="tw-shade" d="M92 187h136l8 5H84Z"/><path class="tw-ink" d="M92 150c24-9 50-8 68 3 18-11 44-12 68-3v37c-24-8-50-7-68 4-18-11-44-12-68-4Z"/><path class="tw-page" d="M97 151c22-7 44-6 61 4v31c-17-9-39-10-61-4ZM223 151c-22-7-44-6-61 4v31c17-9 39-10 61-4Z"/><path class="tw-type" d="M106 157c14-3 28-2 42 4M106 165c14-3 28-2 42 4M106 173c10-2 20-2 30 1M214 157c-14-3-28-2-42 4M214 165c-14-3-28-2-42 4"/><path class="tw-acc" d="M196 147h9v26l-4.5-4-4.5 4Z"/><g><path class="tw-cup" d="M254 160h28v18a9 9 0 0 1-9 9h-10a9 9 0 0 1-9-9Z"/><path class="tw-ring" d="M282 165h4a6 6 0 0 1 0 12h-4"/><path class="tw-steam" d="M263 153c-4-5 4-7 0-13M273 153c-4-5 4-7 0-13"/></g>`,
  watch: `<path class="tw-ink" d="M44 200v-18a16 16 0 0 1 16-16h200a16 16 0 0 1 16 16v18Z"/><path class="tw-sofa" d="M50 200v-17a11 11 0 0 1 11-11h96v28ZM163 200v-28h96a11 11 0 0 1 11 11v17Z"/><path class="tw-hair" d="M91 172v-14a18 18 0 0 1 36 0v14Z"/><path class="tw-ink" d="M84 180c4-10 14-13 25-13s21 3 25 13Z"/><path class="tw-ink" d="M198 172v-6a17 19 0 1 1 26 0v6Z"/><path class="tw-ink" d="M203 137a8 8 0 1 1 16 0Z"/><path class="tw-acc" d="M186 180c4-10 14-13 25-13s21 3 25 13Z"/><path class="tw-page" d="M147 168h26l-4 24h-18Z"/><path class="tw-acc" d="M152.5 168h5l.8 24h-4ZM163 168h5l-2.5 24h-4Z"/><path class="tw-page" d="M146 168a5 5 0 0 1 5-7 6 6 0 0 1 10-2 6 6 0 0 1 9 3 4.5 4.5 0 0 1 4 6Z"/>`,
  listen: `<path class="tw-shade" d="M82 190h156l6 4H76Z"/><path class="tw-box" d="M84 158h152v32H84Z"/><path class="tw-ink" d="M84 158l12-12h128l12 12Z"/><ellipse class="tw-disc" cx="146" cy="152" rx="42" ry="5.200"/><ellipse class="tw-acc" cx="146" cy="152" rx="13" ry="1.900"/><path class="tw-arm" d="M208 149v-7h-14l-18 8"/><circle class="tw-page" cx="208" cy="174" r="7"/><circle class="tw-page" cx="188" cy="174" r="4"/><path class="tw-type" d="M96 168h64M96 174h64M96 180h64"/><g class="tw-notes"><path d="M264 180v-19l17-4v19"/><circle cx="260.5" cy="180" r="4"/><circle cx="277.5" cy="176" r="4"/></g>`,
  cook: `<path class="tw-shade" d="M96 189h130l6 4H90Z"/><path class="tw-ink" d="M82 152h16v7H82ZM222 152h16v7h-16Z"/><path class="tw-acc" d="M98 146h124v32a12 12 0 0 1-12 12H110a12 12 0 0 1-12-12Z"/><path class="tw-ink" d="M94 141h132v6H94Z"/><path class="tw-shine" d="M108 154v18"/><path class="tw-ink" d="M186 141l22-34 5 3-19 31Z"/><path class="tw-steam tw-far" d="M126 133c-7-9 7-13 0-23M146 133c-7-9 7-13 0-23M166 133c-7-9 7-13 0-23"/><path class="tw-page" d="M250 176h42l-7 14h-28Z"/><path class="tw-leaf" d="M256 176c1-9 8-12 15-10 6-4 14 0 15 10Z"/>`,
  learn: `<path class="tw-shade" d="M92 190h140l6 4H86Z"/><path class="tw-ink" d="M108 146h104l14 44H94Z"/><path class="tw-page" d="M113 149h45l-2 37h-55ZM162 149h45l12 37h-55Z"/><path class="tw-type" d="M118 158h32M116 167h33M114 176h22M169 158h33M170 167h35"/><path class="tw-acc" d="M196 172l52-40 8 10-52 40-13 3Z"/><path class="tw-page" d="M196 172l8 10-13 3Z"/>`,
  crane: `<path class="tw-shade" d="M112 189h104l6 4H106Z"/><path class="tw-fold1" d="M160 190l-46-52 50 26Z"/><path class="tw-fold2" d="M160 190l4-26 54-30-30 40Z"/><path class="tw-fold3" d="M164 164l-22-46 34 26Z"/><path class="tw-fold1" d="M176 144l12 30-24-10Z"/><path class="tw-fold3" d="M218 134l22 10-26 4Z"/><path class="tw-page" d="M240 184l40-10 8 12-42 8Z"/><path class="tw-type" d="M250 186l30-7"/>`,
  say: `<path class="tw-page" d="M70 128h108a12 12 0 0 1 12 12v24a12 12 0 0 1-12 12h-74l-18 15v-15H70a12 12 0 0 1-12-12v-24a12 12 0 0 1 12-12Z"/><path class="tw-acc" d="M206 142h42a11 11 0 0 1 11 11v19a11 11 0 0 1-11 11h-2v12l-15-12h-25a11 11 0 0 1-11-11v-19a11 11 0 0 1 11-11Z"/><path class="tw-type" d="M76 144h88M76 153h88M76 162h52"/><path class="tw-smile" d="M216 158v2M238 158v2M217 167c5 6 15 6 20 0"/>`,
};
function twArt(x) {
  skylineLoad();
  return `<span class="tw-art tw-${x.k}" aria-hidden="true"><span class="tw-win">${citySkyline(C[x.city])}</span><svg viewBox="0 0 320 200">${x.k === 'watch' ? '' : '<path class="tw-frame" d="M160 16v122M34 16h252v122H34Z"/><path class="tw-table" d="M0 138h320v62H0Z"/><path class="tw-edge" d="M0 138h320v5H0Z"/>'}${TW_FRONT[x.id] || TW_FRONT[x.k]}</svg></span>`;
}

// ---------------------------------------------------------------- the row on the plan
function twRowHtml(dates) {
  const p = twPick(dates);
  if (!p) return '';
  const x = p.now;
  if (x.k === 'say') return waRow(p.word);
  const done = twDone(x),
    [, kind] = TW_KIND[x.k];
  return `<button type="button" class="tw-row" data-action="tw-open">${twArt(x)}<span class="tw-main"><small>While you wait</small><b>${done ? icon('check') : ''}${esc(x.t)}</b><span>${done && p.next ? `Next one ${esc(bwFmt(p.next))}` : esc(kind)}</span></span>${icon('arrow')}</button>`;
}

// ---------------------------------------------------------------- the sheet
function twSheetHtml(p) {
  const x = p.list.find((y) => y.id === twOpen) || p.now,
    [ico, kind, did] = TW_KIND[x.k],
    c = C[x.city],
    on = twDone(x),
    rest = p.list.filter((y) => y !== x);
  if (x.k === 'say') return `<div class="tw-sheet">${waHtml(x, p.word)}${twRest(rest)}</div>`;
  return `<div class="tw-sheet">${twArt(x)}<p class="tw-kind">${icon(ico)}${kind} · ${esc(x.at ? shortName(c) : c.country)}</p><h2>${esc(x.t)}</h2>${x.by ? `<p class="tw-by">${esc(twBy(x))}</p>` : ''}<p class="tw-line">${esc(x.line)}</p><div class="tw-acts"><button type="button" class="btn small${on ? '' : ' light'}" data-action="tw-done" data-id="${esc(x.id)}" aria-pressed="${on}">${icon('check')} ${did}</button><button type="button" class="btn light small" data-action="tw-send" data-id="${esc(x.id)}">${icon('share')} Ask someone along</button>${external(x.src, 'About it ↗', 'inline-link')}</div>${x === p.now && p.next ? `<p class="tw-next">Another one ${esc(bwFmt(p.next))}. No hurry.</p>` : ''}${twRest(rest)}</div>`;
}
const twRest = (rest) =>
  rest.length
    ? `<h3>The rest, any time</h3><ul class="tw-list">${rest
        .map(
          (y) =>
            `<li><button type="button" data-action="tw-show" data-id="${esc(y.id)}">${icon(TW_KIND[y.k][0])}<span><b>${esc(y.t)}</b><small>${esc(y.k === 'say' ? 'One at a time' : twBy(y) || TW_KIND[y.k][1])}</small></span>${twDone(y) ? `<i class="tw-tick">${icon('check')}<span class="sr-only">Done</span></i>` : ''}</button></li>`,
        )
        .join('')}</ul>`
    : '';
function twSheet(focus) {
  const p = twPick();
  if (!p) return;
  const at = $('.tw-sheet');
  if (at) at.outerHTML = twSheetHtml(p);
  else showModal(twSheetHtml(p), 'While you wait');
  if (focus) $(`.tw-sheet ${focus}`)?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- home
// When a new one has come since the last visit, one of the "Since you were here" pictures says so.
function twHomeChip(since) {
  if (!S.trip.length || !S.trip.every(cityReady)) return null;
  const p = twPick(),
    dates = rdDates();
  if (!p || !since || twDone(p.now)) return null;
  const then = tlToday(new Date(since)),
    left = then < dates.first ? tpDays(then, dates.first) : 0,
    was = p.list[twNow(p.list.length, left, dates.first).i];
  if (was === p.now) return null;
  return {
    href: '#/trip',
    act: 'tw-open',
    pic: `<i>${icon(TW_KIND[p.now.k][0])}</i>`,
    text: `${TW_KIND[p.now.k][1]} for the wait`,
    label: `While you wait: ${esc(p.now.t)}`,
  };
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-action^="tw-"]');
  if (!b) return;
  const { action: a, id } = b.dataset;
  if (a === 'tw-open') {
    e.preventDefault();
    twOpen = waAt = '';
    twSheet();
  } else if (a === 'tw-show') {
    twOpen = id;
    waAt = '';
    twSheet();
    const m = $('.modal');
    if (m) m.scrollTop = 0;
    $('.tw-sheet [data-action="tw-done"], .tw-sheet .chip.active')?.focus({ preventScroll: true });
  } else if (a === 'tw-done') {
    const k = 'tw-' + id;
    // Stay on this one, even if the day turns while the sheet is open.
    twOpen = id;
    S.checklist = S.checklist.includes(k)
      ? S.checklist.filter((x) => x !== k)
      : [...S.checklist, k];
    persist();
    twSheet('[data-action="tw-done"]');
    const row = $('.tw-row');
    if (row) row.outerHTML = twRowHtml(rdDates());
  } else if (a === 'tw-send') {
    const x = twPick()?.list.find((y) => y.id === id);
    if (!x) return;
    const text = `Before we go to ${shortName(C[x.city])}: ${x.t}${x.by ? ` (${twBy(x)})` : ''}. ${x.line} ${x.k === 'cook' ? 'Cook it together?' : 'Together?'}`;
    if (navigator.share)
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied. Paste it to a friend.');
    } catch {
      toast('Could not copy it here.');
    }
  }
});
