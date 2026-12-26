document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  if (a === 'skip-main') {
    e.preventDefault();
    $('#app').focus();
  } else if (a === 'ranking-method') showRankingMethod();
  else if (a === 'browse-scroll')
    $('#browse')?.scrollIntoView({ behavior: smoothly(), block: 'start' });
  else if (a === 'browse-sort') {
    browseSort = id;
    $$('[data-action="browse-sort"]').forEach((x) =>
      x.classList.toggle('active', x.dataset.id === id),
    );
    renderBrowse();
  } else if (a === 'place-view') {
    placeView = id;
    $$('[data-action="place-view"]').forEach((x) =>
      x.classList.toggle('active', x.dataset.id === id),
    );
    refreshCityResults();
  } else if (a === 'clear-place-search') {
    placeQuery = '';
    const box = $('#place-search');
    if (box) box.value = '';
    refreshCityResults();
    box?.focus();
  } else if (a === 'nh-city') {
    location.hash = '#/city/' + id;
  } else if (a === 'clear-place-filters') {
    experienceFilter = 'all';
    foodHalal = 'all';
    foodVeg = 'all';
    placeSort = 'popularity';
    placeQuery = '';
    const inSheet = Boolean(b.closest('.modal'));
    if (inSheet) {
      refreshCityResults();
      openFilters();
    } else
      renderCity(
        activeCityId,
        FOOD_FILTERS.includes(cityFilter) ? 'food' : cityFilter === 'shop' ? 'shop' : 'places',
      );
  } else if (a === 'city-tab') {
    if (b.dataset.tab === 'places') cityFilter = 'see';
    if (b.dataset.tab === 'food') cityFilter = 'restaurants';
    if (b.dataset.tab === 'shop') cityFilter = 'shop';
    experienceFilter = 'all';
    foodHalal = 'all';
    foodVeg = 'all';
    placeQuery = '';
  } else if (a === 'edit-stay') openStay(id);
  else if (a === 'stay-search') searchStay();
  else if (a === 'stay-result') {
    const p = staySearchResults[Number(id)];
    if (p) selectStayPoint(p);
  } else if (a === 'stay-coords') {
    const la = $('#stay-lat').value,
      lo = $('#stay-lon').value;
    if (!la.trim() || !lo.trim() || !validCoords(Number(la), Number(lo)))
      toast('Enter latitude between −90 and 90, and longitude between −180 and 180.');
    else selectStayPoint({ lat: Number(la), lon: Number(lo), address: 'Entered coordinates' });
  } else if (a === 'stay-location') stayUseLocation();
  else if (a === 'stay-save') saveStay();
  else if (a === 'stay-remove') {
    const cid = stayCity;
    delete S.stays[cid];
    persist();
    closeModal();
    if (location.hash.startsWith('#/trip')) renderTrip();
    else if (map) renderMapPins(false);
    else {
      if (placeSort === 'nearby') placeSort = 'popularity';
      renderCity(cid);
    }
    toast('Saved accommodation removed.');
  } else if (a === 'nearby-first') {
    placeSort = 'nearby';
    cityFilter = 'see';
    experienceFilter = 'all';
    foodHalal = 'all';
    foodVeg = 'all';
    renderCity(id);
    $('.citytabs')?.scrollIntoView({ behavior: smoothly(), block: 'start' });
  } else if (a === 'place-art') switchPlaceVisual(id, true);
  else if (a === 'place-photo') switchPlaceVisual(id, false);
  else if (a === 'gal-step') {
    const scope = galleryScope(b),
      t = scope.querySelector('[data-gtrack]');
    if (t) galleryGo(scope, galleryIndex(t) + Number(b.dataset.dir));
  } else if (a === 'gal-go') galleryGo(galleryScope(b), Number(b.dataset.i));
  else if (a === 'gal-thumb') {
    const scope = galleryScope(b);
    galleryGo(scope, gallerySlideFor(scope, b.dataset.i));
  } else if (a === 'city-photos') openViewer(id, Number(b.dataset.i) || 0);
  else if (a === 'place-filters') openFilters();
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'qp-search') {
    qpQuery = e.target.value;
    qpShown = 30;
    qpRefresh();
  } else if (e.target.id === 'place-search') {
    placeQuery = e.target.value;
    refreshCityResults();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'experience-filter') {
    experienceFilter = t.value;
    refreshCityResults();
  } else if (t.id === 'food-halal') {
    foodHalal = t.value;
    refreshCityResults();
  } else if (t.id === 'food-veg') {
    foodVeg = t.value;
    refreshCityResults();
  } else if (t.id === 'map-diet') {
    mapDiet = t.value;
    mapPinsSoon(true);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'stay-query') {
    e.preventDefault();
    searchStay();
  }
});

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  if (b.disabled) return;
  if (a === 'save') {
    e.stopPropagation();
    toggleSave(id);
  } else if (a === 'trip-out') {
    if (inTrip(id)) toggleTrip(id);
  } else if (a === 'trip-toggle') {
    e.stopPropagation();
    toggleTrip(id);
  } else if (a === 'city') {
    growFrom = b.querySelector('.cityimage img, .pk-photo img');
    location.hash = '#/city/' + id;
  } else if (a === 'place') {
    setPlaceList(b, id);
    openPlace(id);
  } else if (a === 'retry') appRenew(true) || route();
  else if (a === 'place-step') placeStep(Number(b.dataset.dir));
  else if (a === 'save-shop') {
    e.stopPropagation();
    toggleShop(id);
  } else if (a === 'close-modal' || a === 'modal-down') closeModal('user');
  else if (a === 'trip-pick') openQuickPlaces(id, false, b.dataset.key || 'see');
  else if (a === 'qp-back') openQuickPlaces(qpCity, true);
  else if (a === 'qp-open') qpOpenPlace(id);
  else if (a === 'qp-more') {
    qpShown += 30;
    qpRefresh();
  } else if (a === 'qp-filter') {
    qpFilter = id;
    qpShown = 30;
    qpRefresh();
    $('.modal').scrollTop = 0;
  } else if (a === 'month') setMonth(Number(id));
  else if (a === 'region') {
    browseRegion = id;
    $$('#region-chips .chip').forEach((x) => x.classList.toggle('active', x.dataset.id === id));
    renderBrowse();
    rowPickIntoView($('#region-chips .chip.active'));
    // From a row's "See all", bring the new grid into view instead of leaving you deep in the page.
    if (b.hasAttribute('data-jump')) $('#region-chips')?.scrollIntoView({ block: 'start' });
  } else if (a === 'grid-more') moreGrid();
  else if (a === 'source-more') moreSources();
  else if (a === 'qg-jump') qgJumpTo(id, b.dataset.key);
  else if (a === 'rd-stay') rdShowStay(id);
  else if (a === 'rd-day') rdOpenDay(id);
  else if (a === 'rd-all') rdTickAll(b);
  else if (a === 'say') sayOpen(id, b.dataset.key);
  else if (a === 'say-show') sayShow(id, b.dataset.key);
  else if (a === 'say-here') sayHere(id);
  else if (a === 'say-here-play') sayHerePlay(id);
  else if (a === 'help') helpOpen(id);
  else if (a === 'sf-share') sfShare(id);
  else if (a === 'food') foodOpen(id, b.dataset.key);
  else if (a === 'menu') tapDone && mnOpen(id, b.dataset.key);
  else if (a === 'menu-diet') mnDietToggle(id, b.dataset.key);
  else if (a === 'fd-edit') fdEdit(id);
  else if (a === 'fd-pick') fdPick(id, b.dataset.key);
  else if (a === 'fd-diet') fdDiet(id, b.dataset.key);
  else if (a === 'ps-month') psPickMonth(id);
  else if (a === 'ps-step' || a === 'ps-ok') {
    if (a === 'ps-ok') S.checklist = [...new Set([...S.checklist, id])];
    psOpen = a === 'ps-step' ? id : null;
    persist();
    const y = window.scrollY;
    renderTrip();
    window.scrollTo(0, y);
  } else if (a === 'say-play') sayPlay(id, b.dataset.key);
  else if (a === 'hero-more') toggleCityIntro(b, id);
  else if (a === 'city-tab') {
    const target = '#/city/' + id + '?tab=' + b.dataset.tab;
    if (location.hash === target) {
      renderCity(id, b.dataset.tab);
      if (b.dataset.jump) window.scrollTo({ top: cityTabsSpot()?.top || 0, behavior: 'instant' });
    } else {
      cityJump = Boolean(b.dataset.jump);
      location.hash = target;
    }
  } else if (a === 'city-filter') changeCityFilter(id);
  else if (a === 'shop-tier') setShopFilter('tier', id);
  else if (a === 'shop-style') setShopFilter('style', id);
  else if (a === 'template') applyTemplate(id);
  else if (a === 'trip-tab') {
    tripTab = id;
    // The tab lights up under the finger; what it holds is drawn in the next moment.
    $$('.triptabs [data-action="trip-tab"]').forEach((x) => {
      x.classList.toggle('active', x.dataset.id === id);
      x.setAttribute('aria-selected', x.dataset.id === id);
    });
    afterPaint(() => {
      if (tripTab !== id || !$('.trippage')) return;
      rerenderTrip();
      if (b.classList.contains('pl-routebox')) $('.route-fold')?.setAttribute('open', '');
      if ($('.triptabs').getBoundingClientRect().top < 0 || b.classList.contains('tc-total'))
        $('.triptabs').scrollIntoView({ block: 'start' });
    });
  } else if (a === 'save-top5') saveTopFive(id);
  else if (a === 'choose-cities') chooseCities();
  else if (a === 'pick-region') {
    pickRegion = id;
    $('#pick-regions').innerHTML = pickRegionChips();
    $('#choose-city-list').innerHTML = chooseCityList($('#choose-city-search')?.value || '');
  } else if (a === 'finish-cities') {
    closeModal();
    $('.toast')?.remove();
    location.hash = '#/trip';
    renderTrip();
    // Open the trip from the top, where the next step waits (the city list was tapped far down).
    window.scrollTo({ top: 0, behavior: 'instant' });
  } else if (a === 'days') {
    const was = S.days[id] || C[id].days,
      n = Math.max(ltLeast(id) || 1, Math.min(DAYS_MAX, was + Number(b.dataset.dir)));
    if (n === was)
      return void (b.dataset.dir < 0 && ltLeast(id) > 1 && toast('Those days are behind you.'));
    S.days[id] = n;
    persist();
    const y = window.scrollY;
    renderTrip();
    window.scrollTo(0, y);
  } else if (a === 'move') {
    const i = S.trip.indexOf(id),
      j = i + Number(b.dataset.dir);
    // On the trip, only the stops ahead change places (src/longtrip.js).
    if (j >= 0 && j < S.trip.length && !ltHeld(id) && !ltHeld(S.trip[j])) {
      [S.trip[i], S.trip[j]] = [S.trip[j], S.trip[i]];
      persist();
      const y = window.scrollY;
      renderTrip();
      window.scrollTo(0, y);
      // Two cards swapped: a short glow says which one you moved.
      const card = $(`.routecard [data-action="move"][data-id="${id}"]`)?.closest('.routecard');
      card?.classList.add('just-moved');
      ltOpenUp(card);
    }
  } else if (a === 'optimize') optimizeRoute();
  else if (a === 'export') kpSheet();
  else if (a === 'csv') exportCSV();
  else if (a === 'import') importTrip();
  else if (a === 'print') tapDone && ppPrintTrip();
  else if (a === 'saved-to-trip') {
    for (const pid of S.saved) {
      const cid = P[pid].cityId;
      if (!inTrip(cid)) {
        S.trip.push(cid);
        S.days[cid] ??= C[cid].days;
      }
    }
    persist();
    location.hash = '#/trip';
  } else if (a === 'map-kind') {
    mapKind = id;
    // Diet choices belong to Eat; a leftover one would empty See, Shop or Saved.
    if (id !== 'eat') mapDiet = $('#map-diet').value = 'all';
    $('#map-diet').hidden = id !== 'eat';
    $$('[data-action="map-kind"]').forEach((x) =>
      x.classList.toggle('active', x.dataset.id === id),
    );
    mapPinsSoon(true);
  } else if (a === 'map-city-open') setMapCity(id);
  else if (a === 'map-focus') {
    const p = P[id] || C[id];
    map.setView([p.lat, p.lon], P[id] ? Math.max(13, map.getZoom()) : 6);
    setMapSheet(false);
    if (isMobile()) showMapCard(id);
    else mapMarkers[id]?.openPopup();
  } else if (a === 'map-reset') {
    // Back to the world: the step that came in from it, so Back and this button agree.
    if (mapCity && history.state?.mapFromWorld) history.back();
    else {
      mapToWorld();
      history.replaceState(null, '', '#/map');
      lastHash = location.hash;
    }
  } else if (a === 'map-fold-all') mapFoldAll();
  else if (a === 'map-list') setMapSheet(!$('#map-sheet').classList.contains('open'));
  else if (a === 'map-card-close') hideMapCard();
  else if (a === 'map-card-step') mapCardStep(Number(id));
  else if (a === 'tiles') {
    S.street = !S.street;
    persist();
    if (S.street) enableStreet();
    else if (streetLayer) {
      map.removeLayer(streetLayer);
      streetLayer = null;
    }
    drawAtlasLabels();
    $('#tile-toggle').innerHTML =
      icon('map') +
      `<span class="lbl"> Street detail: ${S.street ? 'on' : 'off'}</span><span class="lbl-s">Streets</span>`;
    $('#tile-toggle').classList.toggle('on', S.street);
    $('#tile-toggle').setAttribute('aria-label', 'Street detail ' + (S.street ? 'on' : 'off'));
    $('#map-note').textContent = S.street
      ? 'Online street detail. Lines show stop order, not turn-by-turn routes.'
      : 'Offline map: planning pins and country outlines. Enable street detail when online.';
  } else if (a === 'locate') mapLocate();
  else if (a === 'map-place') {
    const p = P[id];
    closeModal();
    const reveal = () => {
      if (!map) return;
      map.setView([p.lat, p.lon], 13, { animate: false });
      if (isMobile()) showMapCard(id);
      else mapMarkers[id]?.openPopup();
    };
    if (map) {
      setMapCity(p.cityId);
      reveal();
    } else {
      location.hash = '#/map/' + p.cityId;
      setTimeout(reveal, 150);
    }
  }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'browse-search') {
    renderSuggest(t.value);
    typedEarly();
  } else if (t.id === 'map-search') {
    mapSearchSoon(t.value);
  } else if (t.id === 'choose-city-search')
    $('#choose-city-list').innerHTML = chooseCityList(t.value);
  else if (t.dataset.note) {
    S.notes[t.dataset.note] = t.value.slice(0, NOTE_MAX);
    persist();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  let tripChange = false;
  if (t.id === 'month-pick') setMonth(Number(t.value));
  if (t.id === 'browse-sort') {
    browseSort = t.value;
    renderBrowse();
  } else if (t.id === 'place-sort') {
    placeSort = t.value;
    refreshCityResults();
  } else if (t.id === 'map-city') {
    if (t.value) setMapCity(t.value);
    else {
      mapToWorld();
      history.replaceState(null, '', '#/map');
      lastHash = location.hash;
    }
  } else if (t.id === 'trip-date' || t.id === 'plan-date') {
    const had = S.startDate;
    S.startDate = t.value;
    if (t.id === 'plan-date') psOpen = 'dates';
    tripChange = true;
    if (had && t.value && had !== t.value) setTimeout(chToast, 0);
  } else if (t.id === 'trip-pace') {
    S.pace = t.value;
    tripChange = true;
  } else if (t.id === 'trip-kids') {
    S.kids = KD_SET.some(([v]) => v === t.value) ? t.value : '';
    tripChange = true;
  } else if (t.id === 'trip-gentle') {
    if (typeof gnSet === 'function') gnSet(t.value === '1');
    else S.gentle = t.value === '1';
    tripChange = true;
  } else if (t.id === 'trip-chair') {
    whSet(t.value === '1');
    tripChange = true;
  } else if (t.id === 'trip-people') {
    S.people = Math.max(1, Math.min(20, Math.round(Number(t.value) || 1)));
    tripChange = true;
  } else if (t.dataset.lodging) {
    S.lodging[t.dataset.lodging] = Math.max(0, Math.min(1e8, Number(t.value) || 0));
    tripChange = true;
  } else if (t.dataset.extra) {
    S.extra[t.dataset.extra] = Math.max(0, Math.min(1e9, Number(t.value) || 0));
    tripChange = true;
  } else if (t.dataset.visited) {
    S.visited = t.checked
      ? [...new Set([...S.visited, t.dataset.visited])]
      : S.visited.filter((x) => x !== t.dataset.visited);
    persist();
    t.closest('.day-stop')?.classList.toggle('done', t.checked);
    if (t.checked && S.visited.length === 1)
      toast('Ticked off. Places you’ve been stay marked here as your trip goes on.');
  } else if (t.dataset.checklist) {
    S.checklist = t.checked
      ? [...new Set([...S.checklist, t.dataset.checklist])]
      : S.checklist.filter((x) => x !== t.dataset.checklist);
    if (t.checked) chTicked(t.dataset.checklist);
    persist();
    rdTicked(t);
    if (t.closest('.ps-card')) tripChange = true;
  } else if (t.id === 'en-pass-end') enPassChanged(t);
  else if (t.id === 'source-city' || t.id === 'source-type') renderSources();
  if (tripChange) {
    persist();
    const y = window.scrollY;
    renderTrip();
    window.scrollTo(0, y);
  }
});
$('#import-file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    await loadCode();
    await kpTake(await kpOpen(f));
  } catch (err) {
    toast(err.message || 'Could not read this copy.');
  }
  e.target.value = '';
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('.modal-backdrop')) closeModal('user');
  if (
    (e.key === 'Enter' || e.key === ' ') &&
    e.target.matches('[role="button"][data-action],[role="link"][data-action]')
  ) {
    e.preventDefault();
    e.target.click();
  }
  if (e.key === 'Tab' && $('.modal-backdrop')) {
    const focusables = $$(
      '.modal button:not(:disabled),.modal a[href],.modal input,.modal select,.modal textarea,.modal [tabindex="0"]',
    );
    const first = focusables[0],
      last = focusables.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  }
});
// Opening a city from a card: the card's photo grows into the page's cover (where the
// browser supports it and the person has not asked for reduced motion).
let growFrom = null,
  tabCross = null,
  lastHash = location.hash;
// Moving between the main tabs, a road crosses the screen the way the tab moved (left or right)
// with the new page behind it, while the top bar and tab bar stay put. Other moves keep a short cross-fade.
const TAB_ORDER = ['', 'map', 'feed', 'saved', 'trip'];
const tabOf = (h) => TAB_ORDER.indexOf(tpTabOf(h.replace(/^#\/?/, '').split('?')[0].split('/')));
// The map going in and out of a city is one page: Back from a city returns to the world view
// in place, where you left it, instead of drawing the whole map again.
const mapRoute = (h) => /^#\/map(\/(?!trip)[\w-]+)?$/.test(h);
window.addEventListener('hashchange', () => {
  if (map && $('#atlasmap') && mapRoute(lastHash) && mapRoute(location.hash)) {
    lastHash = location.hash;
    const id = location.hash.split('/')[2] || '';
    if (!id) return mapToWorld();
    if (validCity(id)) return id === mapCity || setMapCity(id, false);
  }
  const img = growFrom,
    from = tabOf(lastHash),
    to = tabOf(location.hash);
  growFrom = null;
  lastHash = location.hash;
  const still =
    !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!still && !img?.isConnected && from >= 0 && to >= 0 && from !== to) {
    const root = document.documentElement;
    root.dataset.slide = to > from ? 'fwd' : 'back';
    // The road between the two pages: an empty strip, painted only while it crosses (motion.css).
    // It stays in the page after its first trip: putting it in and out made a slow phone work out
    // the look of everything on the page again, twice for each tab.
    if (!$('.mv-road')) document.body.insertAdjacentHTML('beforeend', '<i class="mv-road"></i>');
    const cross = (tabCross = document.startViewTransition(route));
    // Another tab tapped before this one arrived: its road is called off, which is no error.
    cross.ready.catch(() => {});
    cross.finished.finally(() => {
      if (tabCross === cross) delete root.dataset.slide;
    });
    return;
  }
  if (still || !img?.isConnected) return route();
  img.style.viewTransitionName = 'cover';
  document
    .startViewTransition(() => {
      img.style.viewTransitionName = '';
      route();
      const hero = $('.cityhero img');
      if (hero) hero.style.viewTransitionName = 'cover';
    })
    // The phone was turned, or another page tapped, before the photo arrived: no error.
    .ready.catch(() => {});
});
window.addEventListener('online', () => {
  if (map && S.street) enableStreet();
  // The page that could not be opened opens now.
  $('#app .empty [data-action="retry"]')?.click();
});
window.addEventListener('offline', () => {
  toast('You are offline. Your guide, photos and pins still work.');
  if (map && $('#map-note'))
    $('#map-note').textContent =
      'Offline: your guide, photos and pins remain available. Street tiles need a connection.';
});
applyTheme();
iconFill();
hsLaunch();
acctOpen();
if (moreDone) leafletSetup();
// Home on a device never used before draws without either, so both can start at once.
else if (!lightPage() || (!location.hash.replace(/^#\/?/, '') && deviceBare()))
  loadMore().catch(() => {});
route();
motionStart();
if (!storageOK)
  setTimeout(
    () => toast('This browser won’t keep anything here. Try one that isn’t private.'),
    500,
  );
// The offline helper keeps the app and the cities you open on this phone, so it opens with no
// signal. Only in the hosted build (the single file works offline already) and on https. It
// starts once the rest of the app is here too, so it copies files already downloaded instead of
// fetching them a second time while they are still on their way.
if ('serviceWorker' in navigator && DATA.detail && window.isSecureContext) {
  const loaded = new Promise((r) =>
    document.readyState === 'complete' ? r() : window.addEventListener('load', r),
  );
  Promise.all([loaded, wordsHere]).then(() =>
    navigator.serviceWorker.register('sw.js').catch(() => {}),
  );
}
