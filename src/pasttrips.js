// Trips you took before the app: put on in a few taps, then something to look back on.
//   - The sheet (ptOpen, any [data-action="pt-add"]) takes a line of plain words, "Rome and
//     Florence, summer 2019", or taps on pictures and a year. A year alone is enough. A list
//     pasted in goes on a trip a line, and lines it could not read wait to be finished.
//   - They live in S.past beside the ones picked by days on the calendar. A trip whose days are
//     not known carries `rough`: 'year', a season, or 'month'; `from` and `to` are then the first
//     and last day it could have been, for sorting only, and are never shown as its days.
//   - "All" on the calendar (#/calendar/all) is every trip you took: the map filling in year by
//     year, and each one's ticket. Logged trips lead to their story; one put on by hand opens a
//     page of its own (ptSheet): a few photos picked by hand, the places you loved, one word.
//   - Links from elsewhere: a city you have been to says when, home remembers a trip from this
//     time of year, your own profile carries the map. Only you see any of it; the counts
//     describe your travels and are compared with nobody's.
const PT_PHOTOS = 6,
  PT_PLACES = 12,
  PT_FIRST = 1950;

// ---------------------------------------------------------------- when it was
const ptCap = (s) => s[0].toUpperCase() + s.slice(1);
// "Summer 2019", "May 2019", "2019", or the days themselves.
function ptLabel(p) {
  const y = p.from.slice(0, 4);
  if (p.rough === 'year') return y;
  if (p.rough === 'month') return `${MONTHS_LONG[Number(p.from.slice(5, 7)) - 1]} ${y}`;
  return p.rough ? `${ptCap(p.rough)} ${y}` : tpRange(p.from, p.to);
}
// The same, short enough for a stamp or a stub.
const ptShort = (p) =>
  p.rough && p.rough !== 'month' ? ptLabel(p) : stDate(p.from, { month: 'short', year: 'numeric' });
const ptPart = (w) =>
  !w ? '' : w.rough === 'month' ? String(Number(w.from.slice(5, 7))) : w.rough || '';

// ---------------------------------------------------------------- putting them on
// The open sheet: { ids, when, edit, done: ids put on since it opened, left: lines to finish }.
let ptNow = null;

// ---------------------------------------------------------------- every trip
const ptMine = () =>
  clMine().filter((t) => t.kind === 'story' && !t.bare && (t.cities.length || t.src));
// A trip in the shape the profile's map reads: one entry for each country it touched.
const ptHistory = (trips) =>
  trips.flatMap((t) =>
    [...new Set(t.cities.map((id) => C[id].country))].map((country) => ({
      year: Number(t.from.slice(0, 4)),
      country,
      cities: t.cities.filter((id) => C[id].country === country),
    })),
  );
let ptPlaying = 0;
// The map, its years and the counts, for the calendar and your own profile.
function ptMapHtml(trips) {
  const years = [...new Set(trips.map((t) => Number(t.from.slice(0, 4))))].sort((a, b) => a - b),
    last = years.at(-1),
    many = years.length > 1;
  return `<section class="soc-mapsec pt-map" aria-label="Your map"><div id="soc-pmap" class="soc-pmap"></div>${
    many
      ? `<div class="pt-time"><button class="pt-play" data-action="pt-play" aria-label="Play your years">${icon('car')}<span>Play</span></button><label class="sr-only" for="pt-year">Travels through</label><input type="range" id="pt-year" min="0" max="${years.length - 1}" value="${years.length - 1}" step="1" aria-valuetext="${last}" data-years="${years.join()}"></div>`
      : ''
  }<p class="pt-year"><b id="pt-year-n">${last}</b><span id="pt-year-t">${ptYearText(trips, last)}</span></p><p class="soc-counts" id="pt-counts">${ptCounts(trips)}</p></section>`;
}
const ptYearText = (trips, y) =>
  trips
    .filter((t) => Number(t.from.slice(0, 4)) === y)
    .sort((a, b) => a.from.localeCompare(b.from))
    .map((t) => esc(t.cities.length ? clNames(t.cities) : t.title))
    .join(' · ');
const ptCounts = (trips) =>
  [
    new Set(trips.flatMap((t) => t.cities.map((id) => C[id].country))).size,
    new Set(trips.flatMap((t) => t.cities)).size,
    trips.length,
  ]
    .map((n, i) => `<span>${socCount(n, i)}</span>`)
    .join('') + `<small>${icon('eyeoff')} Only you</small>`;
// Draws the map once its box is on the page, and lets the slider and the car drive the years.
function ptMapReady(trips) {
  clearInterval(ptPlaying);
  if (!$('.pt-map #soc-pmap')) return;
  const draw = socProfileMap({ history: ptHistory(trips) }),
    r = $('#pt-year');
  if (!r) return;
  const years = r.dataset.years.split(',').map(Number),
    show = () => {
      const y = years[Number(r.value)],
        sofar = trips.filter((t) => Number(t.from.slice(0, 4)) <= y);
      r.setAttribute('aria-valuetext', y);
      $('#pt-year-n').textContent = y;
      $('#pt-year-t').innerHTML = ptYearText(trips, y);
      $('#pt-counts').innerHTML = ptCounts(sofar);
      draw?.(y);
    };
  r.addEventListener('input', () => {
    ptStop();
    show();
  });
  $('.pt-play').addEventListener('click', () => {
    if ($('.pt-play').classList.contains('on')) return ptStop();
    $('.pt-play').classList.add('on');
    r.value = 0;
    show();
    ptPlaying = setInterval(() => {
      if (!r.isConnected) return clearInterval(ptPlaying);
      r.value = Number(r.value) + 1;
      show();
      if (Number(r.value) >= years.length - 1) ptStop();
    }, 1100);
  });
}
function ptStop() {
  clearInterval(ptPlaying);
  $('.pt-play')?.classList.remove('on');
}
const ptAddBtn = (label = 'Add trips you took', cls = '') =>
  `<button class="btn ${cls}" data-action="pt-add">${icon('plus')} ${label}</button>`;
// "All" on the calendar.
function ptAllHtml() {
  const trips = ptMine().sort((a, b) => b.from.localeCompare(a.from) || b.to.localeCompare(a.to));
  if (!trips.length)
    return `<div class="pt-none">${pspTile()}<h2>Trips you took, all in one place</h2><p>“Rome, summer 2019” is enough.</p>${ptAddBtn()}</div>`;
  const years = [...new Set(trips.map((t) => t.from.slice(0, 4)))];
  return `${ptMapHtml(trips)}${pspTile()}<div class="pt-more">${ptAddBtn('Add trips', 'small')}</div><div class="pt-list">${years
    .map(
      (y) =>
        `<section class="pt-yr" aria-label="${y}"><h2>${y}</h2><div class="pt-tickets">${trips
          .filter((t) => t.from.startsWith(y))
          .map(clTicketHtml)
          .join('')}</div></section>`,
    )
    .join('')}</div>`;
}

// ---------------------------------------------------------------- one trip, looked back on
// Its best places by fame, a few from each city in turn.
function ptPlacesOf(p) {
  const by = p.cities.map((id) => placesByFame().filter((x) => x.cityId === id && PHOTO[x.id])),
    out = [];
  for (let i = 0; out.length < PT_PLACES && by.some((l) => l[i]); i++)
    for (const l of by) if (l[i] && out.length < PT_PLACES) out.push(l[i].id);
  return [...new Set([...p.places, ...out])];
}
function ptPicsHtml(p) {
  const pics = [
    ...p.photos.map((id) => clShot({ id })),
    ...p.places.filter((id) => PHOTO[id]).map((id) => photoTag(id, '', true, true)),
  ].slice(0, 6);
  if (!pics.length)
    pics.push(
      ...p.cities
        .filter((id) => PHOTO[id])
        .slice(0, 3)
        .map((id) => photoTag(id, '', true, true)),
    );
  return pics.length ? `<div class="pt-pics n${pics.length}">${pics.join('')}</div>` : '';
}
function ptSheet(id) {
  const p = S.past.find((x) => x.id === id);
  if (!p) return;
  const room = PT_PHOTOS - p.photos.length;
  showModal(
    `<div class="modalcontent cl-sheet pt-trip" data-id="${esc(id)}"><div id="pt-pics">${ptPicsHtml(p)}</div><div class="pt-head"><div><h2 id="modal-heading">${esc(clNames(p.cities))}</h2><p>${esc(ptLabel(p))}</p></div>${stStamp(C[p.cities[0]], ptShort(p), 0)}</div><div class="pt-acts">${
      room > 0
        ? `<label class="btn small light pt-photo">${icon('camera')} Add a photo<input class="sr-only" type="file" accept="image/*" multiple data-pt-photos="${esc(id)}"></label>`
        : ''
    }${p.photos.length ? `<button class="btn small ghost" data-action="pt-photo-off" data-id="${esc(id)}">Remove last photo</button>` : ''}<button class="btn small ghost" data-action="keepsake" data-id="picture" data-past="${esc(id)}">${icon('download')} Make a picture</button></div><h3>In a word</h3><div class="pt-words" role="group" aria-label="In a word">${WU_FEELS.map((w) => `<button class="chip${p.word === w ? ' active' : ''}" data-action="pt-word" data-id="${w}" aria-pressed="${p.word === w}">${w}</button>`).join('')}</div><h3>What did you love?</h3><div class="cl-found pt-places">${ptPlacesOf(
      p,
    )
      .map((x) => {
        const on = p.places.includes(x);
        return `<button class="cl-city${on ? ' on' : ''}" data-action="pt-place" data-id="${x}" aria-pressed="${on}">${photoTag(x, '', true, true)}<span><strong>${esc(P[x].name)}</strong></span><b>${icon('heart')}</b></button>`;
      })
      .join(
        '',
      )}</div><details class="soft-fold pt-change"><summary>Change the trip</summary><form class="cl-hand" data-id="${esc(id)}"><label>From<input type="date" name="from" value="${p.rough ? '' : p.from}" max="${tlToday()}" required></label><label>To<input type="date" name="to" value="${p.rough ? '' : p.to}" max="${tlToday()}" required></label><button class="btn small" type="submit">Save dates</button></form><div class="actions"><button class="btn small ghost" data-action="cl-hand-cities" data-id="${esc(id)}">${icon('pin')} Change cities</button><button class="btn small ghost" data-action="cl-hand-off" data-id="${esc(id)}">${icon('trash')} Take it off</button></div></details></div>`,
    'A trip you took',
  );
  tlpFill($('.pt-trip'));
}

// ---------------------------------------------------------------- links from other pages
const ptHref = (t) => (t.hand ? `#/calendar/all?trip=${t.hand}` : t.href);
// On a city you have been to: its stamp, and when.
function ptCityHtml(id) {
  if (!codeDone) return '';
  const l = ptMine()
    .filter((t) => t.cities.includes(id))
    .sort((a, b) => b.from.localeCompare(a.from));
  if (!l.length) return '';
  const when = (t) => t.label || stDate(t.from, { month: 'long', year: 'numeric' });
  return `<a class="pt-been" href="${esc(ptHref(l[0]))}">${stStamp(C[id], l[0].short || stDate(l[0].from, { month: 'short', year: 'numeric' }), 0)}<span><strong>You were here</strong><small>${esc(listNames([...new Set(l.slice(0, 3).map(when))]))}</small></span>${icon('arrow')}</a>`;
}
// A trip from this week of the year, or this month of it when only the month is known. The oldest
// known days win over a month, and it is a different one each day when there are several.
function ptAgo(today = tlToday()) {
  const y = Number(today.slice(0, 4)),
    fits = ptMine().filter((t) => {
      const back = y - Number(t.from.slice(0, 4));
      if (back < 1 || !t.cities.length || (t.rough && t.rough !== 'month')) return false;
      const m = clMoveYear(today, -back);
      return t.rough
        ? t.from.slice(5, 7) === today.slice(5, 7)
        : m >= tpShift(t.from, -2) && m <= tpShift(t.to, 2);
    }),
    pool = fits.some((t) => !t.rough) ? fits.filter((t) => !t.rough) : fits;
  if (!pool.length) return null;
  const t = pool[Number(today.slice(8)) % pool.length],
    n = y - Number(t.from.slice(0, 4));
  return { t, text: `${clNames(t.cities.slice(0, 1))}, ${n === 1 ? 'a year' : `${n} years`} ago` };
}
// Your own map on your profile. Friends see none of it.
function ptProfileHtml() {
  const trips = ptMine();
  return trips.length
    ? `${ptMapHtml(trips)}${pspTile()}<p class="pt-more"><a class="btn small" href="#/calendar/all">${icon('calendar')} All your trips</a></p>`
    : `${pspTile()}<section class="soc-set pt-start"><h2>Trips you took</h2><p class="soc-set-note">${icon('eyeoff')} Only you</p>${ptAddBtn('Add them', 'small')}</section>`;
}

// ---------------------------------------------------------------- taps and typing
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="pt-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  if (a === 'pt-add') return ptOpen();
  if (a === 'pt-word') {
    const p = ptEdit((x) => ({ word: x.word === id ? '' : id }));
    $$('.pt-words .chip').forEach((x) => ptOn(x, x.dataset.id === p?.word));
  } else if (a === 'pt-place') {
    const p = ptEdit((x) => ({
      places: x.places.includes(id)
        ? x.places.filter((k) => k !== id)
        : [...x.places, id].slice(-PT_PLACES),
    }));
    $$('.pt-places .cl-city').forEach((x) => {
      const on = Boolean(p?.places.includes(x.dataset.id));
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', String(on));
    });
  } else if (a === 'pt-photo-off') {
    const p = S.past.find((x) => x.id === id),
      was = p?.photos;
    if (!was?.length) return;
    ptEdit(() => ({ photos: was.slice(0, -1) }));
    ptSheet(id);
    toast('Photo removed.', {
      label: 'Undo',
      run() {
        S.past = S.past.map((x) => (x.id === id ? { ...x, photos: was } : x));
        persist();
        clAgain();
        if ($('.pt-trip')?.dataset.id === id) ptSheet(id);
      },
    });
  }
  if (!ptNow || !$('#pt-q')) return;
  if (a === 'pt-year' || a === 'pt-part') {
    const g = ptTake(),
      y = a === 'pt-year' ? Number(id) : Number(g.when?.from.slice(0, 4)),
      part = a === 'pt-part' ? id : ptPart(g.when) || 'year';
    ptNow.when = ptSpan(y, part) || ptSpan(y);
    ptDraw();
  } else if (a === 'pt-city') {
    // A city the words already named is only confirmed by a tap; a picked one comes off.
    const had = ptNow.ids.includes(id);
    ptTake();
    ptNow.ids = had
      ? ptNow.ids.filter((x) => x !== id)
      : [...new Set([...ptNow.ids, id])].slice(0, 12);
    ptDraw();
    $(`#pt-found .cl-city[data-id="${id}"]`)?.focus({ preventScroll: true });
  } else if (a === 'pt-save') ptSave();
  else if (a === 'pt-end') {
    closeModal();
    if (/^#\/(calendar\/all|passport)/.test(location.hash)) clAgain();
    else location.hash = '#/calendar/all';
  } else if (a === 'pt-redo') {
    const p = S.past.find((x) => x.id === id);
    if (!p) return;
    Object.assign(ptNow, {
      ids: [...p.cities],
      when: { from: p.from, to: p.to, rough: p.rough },
      edit: id,
    });
    $('#pt-q').value = '';
    ptDraw();
  } else if (a === 'pt-fix') {
    Object.assign(ptNow, { ids: [], when: null, edit: '' });
    $('#pt-q').value = ptNow.left.splice(Number(id), 1)[0];
    ptDraw();
    $('#pt-q').focus();
  } else if (a === 'pt-drop') {
    ptNow.left.splice(Number(id), 1);
    ptDraw();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'pt-q') ptDraw();
});
document.addEventListener('change', (e) => {
  if (e.target.matches?.('[data-pt-photos]')) withTap(() => ptPhotos(e.target));
});
document.addEventListener('paste', (e) => {
  if (e.target.id !== 'pt-q') return;
  const text = e.clipboardData?.getData('text/plain') || '';
  if (!/\S\s*\n\s*\S/.test(text)) return;
  e.preventDefault();
  ptPaste(text);
});
document.addEventListener('keydown', (e) => {
  if (e.target.id !== 'pt-q' || e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  const g = ptGot();
  if (g.ids.length && g.when) return ptSave();
  // "lisb" and Enter: the first city on offer.
  const c = g.rest && !g.ids.length ? ptOffer(g)[0] : null;
  if (!c) return;
  ptTake();
  ptNow.ids = [c.id];
  ptDraw();
});
// "Change the trip": its days. The sheet opens on more pages than the calendar.
document.addEventListener('submit', (e) => {
  const f = e.target.closest?.('form.cl-hand');
  if (!f) return;
  e.preventDefault();
  const from = f.elements.from.value,
    to = f.elements.to.value;
  if (!validDate(from) || !validDate(to)) return;
  if (to < from) return toast('The last day is before the first.');
  S.past = S.past.map((p) => (p.id === f.dataset.id ? { ...p, from, to, rough: '' } : p));
  persist();
  closeModal();
  clAgain();
  document.dispatchEvent(new CustomEvent('trip-moved', { detail: from }));
});
