// Ready for no signal: when a trip is set, its cities (day plans, Today, Say it, the quick guide,
// money, emergency numbers) and their photos are kept on this phone ahead of time, while there is
// signal. The offline helper (src/sw.js) does the fetching and keeping; this file says what to
// keep and shows a small mark once it is done. Map tiles are not kept (OpenStreetMap's policy
// forbids it); the maps fall back to the app's own outline and pins.
const OFF_KEY = 'tr-offline-v1';
const OFF_PER_CITY = 12;
let offBusy = false,
  offTimer = 0;

// The trip's cities while the trip is still ahead or under way.
function offTripIds() {
  if (!DATA.detail || !S.trip.length) return [];
  const d = typeof rdDates === 'function' ? rdDates() : null;
  if (d && d.today > d.last) return [];
  // The places a ship calls at too: at sea there is seldom a signal (src/cruise.js).
  return [...new Set([...S.trip, ...portCities()])].filter(validCity);
}
// What a trip needs: its city files, and photos for its cities, planned stops, saved places and
// each city's top places (one modest width each; the helper stands it in for the others).
function offWanted(ids) {
  const files = ids.map((id) => DETAIL[id]).filter(Boolean),
    photos = new Set(),
    lands = new Set(ids.map((id) => landUrl(C[id].country)).filter((u) => !u.startsWith('data:'))),
    add = (id) => {
      const p = PHOTO[id];
      if (!p) return;
      if (p.cm) photos.add(commonsThumb(p.cm, 500));
      else if (p.data && !p.data.startsWith('data:')) files.push(p.data);
    };
  let planned = [];
  try {
    planned = rdDayList().flatMap((d) => d.items || []);
  } catch {
    /* a plan still loading: its stops are picked up on the next pass */
  }
  for (const id of ids) {
    add(id);
    for (const p of planned) if (p.cityId === id) add(p.id);
    for (const p of savedIn(id)) add(p.id);
    for (const p of (C[id].items || []).slice(0, OFF_PER_CITY)) add(p.id);
  }
  return { files: [...new Set([...files, ...lands])], photos: [...photos] };
}
// The trip's name for what was kept: its cities and the city files' versions.
const offKeyOf = (ids) => ids.map((id) => DETAIL[id]).join('|');
function offStored() {
  try {
    return JSON.parse(localStorage.getItem(OFF_KEY)) || {};
  } catch {
    return {};
  }
}
// True once this trip's cities are all kept on this phone.
function offReady() {
  const ids = offTripIds();
  return !!ids.length && offStored().key === offKeyOf(ids);
}
// The small mark: an icon, no words; a tap says what it means.
function offBadge() {
  return offReady()
    ? `<button class="off-ok" type="button" data-action="off-info" aria-label="Works with no signal" title="Works with no signal">${icon('kept')}</button>`
    : '';
}
const offSlot = () => `<span class="off-slot">${offBadge()}</span>`;

// Keep the trip if it is not kept yet. Quietly: no spinner, nothing to wait for.
async function offPrepare() {
  const ids = offTripIds();
  if (
    offBusy ||
    !ids.length ||
    offReady() ||
    !navigator.onLine ||
    navigator.connection?.saveData ||
    !('serviceWorker' in navigator) ||
    !window.isSecureContext
  )
    return offReady();
  offBusy = true;
  try {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((r) => setTimeout(r, 8000)),
    ]);
    if (!reg?.active) return false;
    // The plan's days need the cities themselves; loading them also warms the helper's copy.
    await loadCities(ids).catch(() => {});
    const want = offWanted(ids),
      key = offKeyOf(ids);
    const res = await new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => resolve(e.data);
      setTimeout(() => resolve(null), 120000);
      reg.active.postMessage({ type: 'keep-trip', ...want }, [ch.port2]);
    });
    if (!res?.ok || res.files < res.of) return false;
    localStorage.setItem(
      OFF_KEY,
      JSON.stringify({ key, at: Date.now(), files: res.files, photos: res.photos }),
    );
    for (const s of document.querySelectorAll('.off-slot')) s.innerHTML = offBadge();
    // The Ready to go list ticks its offline row in place.
    const box = document.querySelector('input[data-checklist="rd-offline"]');
    if (box && !box.checked) {
      box.checked = true;
      rdTicked(box);
      const short = box.closest('.rd-row')?.querySelector('.rd-short');
      if (short) short.textContent = 'Kept on this phone';
    }
    document.dispatchEvent(new CustomEvent('trip-kept'));
    return true;
  } catch {
    return false;
  } finally {
    offBusy = false;
  }
}
// Soon after a page draws, never in the way of it.
function offSoon() {
  clearTimeout(offTimer);
  // The day plans that pick which photos to keep arrive with the rest of the words (loadMore).
  offTimer = setTimeout(
    () => wordsHere.then(() => (window.requestIdleCallback || setTimeout)(() => offPrepare())),
    1500,
  );
}
window.addEventListener('hashchange', offSoon);
window.addEventListener('online', offSoon);
window.addEventListener('load', offSoon);
document.addEventListener('click', (e) => {
  if (!e.target.closest?.('[data-action="off-info"]')) return;
  toast('Your trip is kept on this phone. It works with no signal.');
});
