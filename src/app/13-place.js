// Tiers in words, from where a place sits among its peers in the same city.
function tier(p) {
  const n = popularityRank(p),
    of = poolStats(p).ranked;
  if (!n) return { key: 'pick', label: 'Editor’s pick' };
  return n <= Math.min(5, Math.ceil(of / 3))
    ? { key: 'must', label: p.kind === 'see' ? 'Must see' : 'Must try' }
    : n <= Math.ceil((2 * of) / 3)
      ? { key: 'worth', label: 'Worth it' }
      : { key: 'maybe', label: 'If you have time' };
}
// Which parts of the day a "best time" note points at, or null when it is not about a time.
function dayparts(t = '') {
  const x = t.toLowerCase(),
    on = [false, false, false, false];
  if (/^outside|avoid/.test(x)) return null;
  if (/full day|all day|any ?time/.test(x)) return [true, true, true, true];
  if (/morning|opening|first entry|early in the day|sunrise|dawn|beat the queue|breakfast/.test(x))
    on[0] = true;
  if (/late morning|midday|noon|lunch/.test(x)) on[1] = true;
  if (/afternoon/.test(x)) on[2] = true;
  if (/daytime/.test(x)) on[0] = on[1] = on[2] = true;
  if (/evening|dinner|sunset|night|dusk|after dark/.test(x)) on[3] = true;
  return on.some(Boolean) ? on : null;
}
// A place's parts of the day: checked by hand where data/roof.json has it, else read from its note.
const PARTS = ['am', 'mid', 'pm', 'eve'];
function placeParts(p) {
  return p.when?.length ? PARTS.map((k) => p.when.includes(k)) : dayparts(p.bestTime);
}
function placeGlance(p) {
  const parts = placeParts(p),
    read = readersOf(p),
    // No checked crowd notes: how many of the city's sights it is better read about than.
    peers = read && !p.crowd ? rankPool(p).map(readersOf).filter(Boolean) : [],
    crowd = Math.ceil((4 * peers.filter((v) => v <= read).length) / (peers.length || 1)),
    hours = p.duration > 16 ? 'Multi-day' : hoursTag(p.duration),
    // "Morning" under a lit Morning says it twice.
    lit = ['morning', 'midday', 'afternoon', 'evening'].filter((_, i) => parts?.[i]),
    more =
      !parts ||
      p.bestTime
        .toLowerCase()
        .split(/\s*(?:,|\/|\bor\b|\band\b)\s*/)
        .some((x) => !lit.includes(x));
  return `<div class="glance"><div class="g-tile g-wide"><label>Best time</label>${parts ? `<div class="dayparts" role="img" aria-label="${esc(p.bestTime)}">${['Morning', 'Midday', 'Afternoon', 'Evening'].map((l, i) => `<span class="${parts[i] ? 'on' : ''}">${l}</span>`).join('')}</div>` : ''}${more ? `<small>${esc(p.bestTime)}</small>` : ''}</div>${crowd ? `<div class="g-tile"><label>Crowds</label><div class="meter" role="img" aria-label="${['', 'Lighter', 'Moderate', 'Busy', 'Very busy'][crowd]}">${[1, 2, 3, 4].map((i) => `<i class="${i <= crowd ? 'on' : ''}"></i>`).join('')}</div><strong>${['', 'Lighter', 'Moderate', 'Busy', 'Very busy'][crowd]}</strong></div>` : ''}${crTilesHtml(p) || ''}<div class="g-tile"><label>Time needed</label><div class="g-bar"><i style="width:${Math.min(100, Math.round((p.duration / 8) * 100))}%"></i></div><strong>${hours}</strong></div><div class="g-tile"><label>Cost</label><strong class="g-cost">${priceLabel(p)}</strong></div>${p.roof ? `<div class="g-tile"><label>In rain</label><strong class="g-roof">${icon('umbrella')}${{ in: 'Indoors', out: 'Outdoors', mix: 'Some cover' }[p.roof]}</strong></div>` : ''}<div class="g-tile"><label>Booking</label><strong class="g-book">${esc(p.reservation === 'Usually not needed' ? 'Rarely needed' : p.reservation)}</strong></div></div>`;
}
// "Why it ranks here": the three things that count, each a stretch of road filled as far as this
// sight gets beside the city's others, then what the world has said about it.
function rankRows(p) {
  const n = popularityRank(p),
    s = p.signals || {};
  if (!n)
    return `<p class="verdict">${icon('waypost')} Picked by our editors, in their order.</p>${michelinRow(p)}`;
  const part = poolStats(p).parts.get(p.id),
    row = (ic, label, value, at, url) => {
      const inner = `${icon(ic)}<span class="rw-l">${label}</span><strong>${value}</strong><i class="rw-road" aria-hidden="true"><b style="width:${Math.round(8 + 92 * at)}%"></b></i>`;
      return url
        ? `<a class="rw" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
        : `<div class="rw">${inner}</div>`;
    },
    stamp = (ic, text, url) =>
      `<a class="rw-stamp" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${icon(ic)}${text}</a>`,
    stamps =
      (s.heritage?.url ? stamp('arch', 'World Heritage', s.heritage.url) : '') +
      (s.visits?.url
        ? stamp('friends', `${compact(s.visits.count)} visits in ${s.visits.year}`, s.visits.url)
        : '');
  return `<div class="rws">${
    part.read === null
      ? ''
      : row('book', 'Read about', compact(readersOf(p)) + ' a year', part.read, s.wikipedia.url)
  }${
    part.world === null
      ? ''
      : row('globe', 'Known abroad', languagesOf(p) + ' languages', part.world, s.languages.url)
  }${row('waypost', 'Our pick', ['Extra time', 'Worth it', 'First visit'][part.pick * 2], part.pick)}</div>${stamps ? `<div class="rw-stamps">${stamps}</div>` : ''}${michelinRow(p)}`;
}
let placeList = [],
  placeMap = null;
function setPlaceList(el, id) {
  if (el.closest('.modal')) {
    if (!placeList.includes(id)) placeList = [];
    return;
  }
  const box = el.closest('.savedpage, .placegrid, .ranking-list, .rc-places');
  placeList = box
    ? [
        ...new Set(
          [...box.querySelectorAll('[data-action="place"][data-id]')].map((x) => x.dataset.id),
        ),
      ]
    : [];
}
function placeStep(dir) {
  const id = $('.modal-backdrop [data-place]')?.dataset.place,
    next = placeList[placeList.indexOf(id) + dir];
  if (placeList.includes(id) && next) openPlace(next);
}
function openPlace(id) {
  if (!validPlace(id)) {
    // On a first visit, a place in a city whose own have not come yet.
    if (!placesDone && keepPlace(id))
      loadPlaces().then(
        () => openPlace(id),
        () => toast('That place didn’t load. Check your connection and try again.'),
      );
    return;
  }
  if (!withCities([P[id].cityId], () => openPlace(id))) return;
  agSeen('place', id);
  const p = P[id],
    c = C[p.cityId],
    stay = S.stays[c.id],
    at = placeList.indexOf(id),
    wasFull = $('.modal-backdrop [data-place]') && !$('.modal-backdrop .modal.peek'),
    art = leadsWithArt(id);
  const bullets = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  // Lines already shown above (summary, tip) are not repeated further down the sheet.
  const key = (v) =>
    String(v || '')
      .trim()
      .toLowerCase()
      .replace(/[.!\s]+$/, '');
  const fresh = (x, ...shown) => {
    const seen = new Set(shown.map(key));
    return bullets(x).filter((v) => {
      const k = key(v);
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };
  const why = fresh(p.whyVisit || p.expect, p.summary, p.tip),
    trade = fresh(p.tradeoffs, p.tip, p.summary),
    expectLine = fresh(p.expect, p.tip, p.summary, ...trade)[0] || '',
    tradeText = trade.join(' ') || expectLine,
    // Generated 'Visitors interested in …' lines only repeat the type chips, so they are left out.
    bestFor = /^visitors interested in /i.test(p.bestFor || '')
      ? ''
      : bullets(p.bestFor).join(' · '),
    expectPara = trade.length ? expectLine : '';
  showModal(
    `<div data-gscope data-place="${id}"><div class="modalphoto gallery" id="place-visual">${galleryHero(id, `${visualTag(id, '', false)}<div class="photo-caption">${art ? artCaption(id) : photoCredit(id)}${!art && PHOTO[id]?.context ? '<br>' + esc(photoContext(id)) : ''}</div>`, 'Photos of ' + p.name)}</div>${galleryThumbs(id, art ? ART[id]?.data : photoThumb(id))}</div><div class="modalcontent placesheet"><div class="place-top"><div class="actions"><a class="pill" href="#/city/${c.id}">${esc(c.name)}</a><span class="pill tierpill t-${tier(p).key}">${tier(p).label}</span>${michelinPill(p)}</div>${at >= 0 && placeList.length > 1 ? `<div class="place-nav"><button class="iconbtn" data-action="place-step" data-dir="-1" aria-label="Previous place" ${at === 0 ? 'disabled' : ''}>${icon('left')}</button><span>${at + 1} of ${placeList.length}</span><button class="iconbtn" data-action="place-step" data-dir="1" aria-label="Next place" ${at === placeList.length - 1 ? 'disabled' : ''}>${icon('arrow')}</button></div>` : ''}</div><h2 id="modal-heading">${esc(p.name)}</h2>${p.local ? `<div class="local-row">${localName(p)}${sayHereBtn(p)}</div>` : ''}<p class="lead">${esc(p.summary)}</p>${wkPlaceHtml(p)}${typeof fdPlaceHtml === 'function' ? fdPlaceHtml(p) : ''}${placeGlance(p)}${fwPlaceHtml(p) || ''}${crAltHtml(p) || ''}${etPlaceHtml(p, c) || ''}${mvPlaceHtml(p) || ''}${(S.chair && p.chair ? '' : ezPlaceHtml(p)) || ''}${whPlaceHtml(p) || (typeof wcPlaceHtml === 'function' ? wcPlaceHtml(p) : '')}${typeof gnPlaceHtml === 'function' ? gnPlaceHtml(p) : ''}${hiPlaceHtml(p) || ''}${rsPlaceHtml(p) || ''}${snPlaceHtml(p) || ''}${tpPlaceHtml(p) || ''}${(typeof spPlaceHtml === 'function' && spPlaceHtml(p)) || ''}<p class="keytip">${icon('info')}<span>${esc(p.tip)}</span></p>${seasonTips(p)}${p.mustOrder?.length ? `<p class="keytip">${icon('food')}<span><strong>Try:</strong> ${p.mustOrder.map((x) => esc(x)).join(' · ')}</span></p>` : ''}${ART[id] ? `<div class="visual-toggle"><button class="${art ? '' : 'active'}" data-action="place-photo" data-id="${id}">Photo${PHOTO[id]?.context ? ' · representative' : ''}</button><button class="${art ? 'active' : ''}" data-action="place-art" data-id="${id}">Illustration</button></div>` : ''}${S.street && navigator.onLine ? `<div class="minimap" data-action="map-place" data-id="${id}"><div id="place-minimap"></div><button type="button" class="cardlink" aria-label="Show ${esc(p.name)} on the map">${icon('map')} ${esc(p.area)}</button></div>` : ''}<section class="rank-reason"><div class="rr-head"><h3>${popularityRank(p) ? `Why it’s no. ${popularityRank(p)} in ${esc(shortName(c))}` : 'Why it’s here'}</h3><button class="inline-link" data-action="ranking-method">How ranks work</button></div>${rankRows(p)}</section>${stay ? `<div class="stay-to-place"><strong>${distanceText(hav(stay, p))} from ${esc(stay.label)}</strong><div class="actions">${p.excursion || hav(c, p) > 40 ? external(p.sourceUrls?.[0] || mapsPin(p), icon('external') + ' Check excursion access', 'btn light small') : external(mapsDirections([stay, p], 'walking'), icon('route') + ' Walk', 'btn light small') + external(mapsDirections([stay, p], 'transit'), icon('train') + ' Transit', 'btn light small')}</div></div>` : ''}<details class="readmore"><summary>Read more</summary>${why.length ? `<section class="why-go"><h3>Why go</h3><ul>${why.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}<section><h3>How a visit goes</h3><ol class="visit-flow">${bullets(
      p.visitFlow || p.expect,
    )
      .map((x) => `<li>${esc(x)}</li>`)
      .join(
        '',
      )}</ol></section><section>${bestFor || tradeText || expectPara ? `<h3>Is it your kind of place?</h3>` : ''}${bestFor ? `<p><strong>Best for:</strong> ${esc(bestFor)}</p>` : ''}${tradeText ? `<p><strong>Trade-offs:</strong> ${esc(tradeText)}</p>` : ''}${expectPara ? `<p>${esc(expectPara)}</p>` : ''}<p class="price-note">${esc(p.priceNote)}</p></section>${p.cuisine ? `<p class="price-note">${esc(p.cuisine)} · Confirm the current menu and your dietary requirements.</p>` : ''}${dietaryDetail(p)}${p.reviewHighlights?.length ? `<section class="review-themes"><h3>What reviewers mention</h3><ul>${p.reviewHighlights.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><small>${esc(p.reviewHighlightsNote || '')}</small></section>` : ''}${p.annualVisits ? `<p><strong>Reported visits:</strong> ${num(p.annualVisits.count)} in ${p.annualVisits.year}. ${esc(p.annualVisits.note || '')} ${external(p.annualVisits.url, 'Official count ↗')}</p>` : ''}${stay ? '' : `<button class="btn light small" data-action="edit-stay" data-id="${c.id}">${icon('pin')} Add your stay to check distance</button>`}<div class="source-links">Sources: ${(p.sourceUrls || []).map((u) => external(u, esc(new URL(u).hostname) + ' ↗')).join(' ')}${p.review?.url ? ' · ' + external(p.review.url, 'See reviews on Tripadvisor ↗') : ''}<br>Map points are approximate. ${external(mapsCoordinate(p), 'Exact coordinate pin ↗')}</div></details><div class="field placenote"><label>Your note</label><textarea data-note="${id}" placeholder="Booked time, must-try dish or reminder…">${esc(S.notes[id] || '')}</textarea></div></div><div class="sheet-actions">${saveButtonWide(id)}<button class="btn ghost maponly" data-action="map-place" data-id="${id}" aria-label="Show on the map">${icon('map')}<span>Map</span></button>${external(mapsPin(p), icon('pin') + ' Google Maps', 'btn gmaps')}</div>`,
    p.name,
  );
  qpBackButton(c);
  const m = $('.modal');
  // Phones: the sheet opens at about half height and grows as soon as it is scrolled.
  if (isMobile() && !wasFull) {
    m.classList.add('peek');
    m.addEventListener('scroll', () => m.scrollTop > 2 && m.classList.remove('peek'), {
      passive: true,
    });
  }
  // Swipe sideways (outside the photos) for the next or previous place in the list.
  let x0 = null,
    y0 = 0;
  m.addEventListener(
    'touchstart',
    (e) => {
      x0 = e.target.closest('.gallery, .leaflet-container, textarea') ? null : e.touches[0].clientX;
      y0 = e.touches[0].clientY;
    },
    { passive: true },
  );
  m.addEventListener(
    'touchend',
    (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0,
        dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) placeStep(dx < 0 ? 1 : -1);
    },
    { passive: true },
  );
  // The sheet shows first; its little map is built once it is on screen.
  const spot = $('#place-minimap');
  if (spot) afterPaint(() => withMap(() => spot.isConnected && placeMapDraw(p)));
}
function placeMapDraw(p) {
  closePlaceMap();
  placeMap = L.map('place-minimap', {
    zoomControl: false,
    attributionControl: true,
    dragging: false,
    touchZoom: false,
    scrollWheelZoom: false,
    doubleClickZoom: false,
    boxZoom: false,
    keyboard: false,
  }).setView([p.lat, p.lon], 14);
  placeMap.attributionControl.setPrefix(false);
  let fails = 0;
  streetTiles()
    .on('tileerror', () => ++fails === 3 && $('.minimap')?.classList.add('notiles'))
    .addTo(placeMap);
  L.marker([p.lat, p.lon], {
    icon: L.divIcon({
      className: 'trip-pin',
      html: mmPin(p.kind, { on: saved(p.id) }),
      iconSize: [44, 46],
      iconAnchor: [22, 42],
    }),
    interactive: false,
    keyboard: false,
  }).addTo(placeMap);
  setTimeout(() => placeMap?.invalidateSize(), 320);
}
// How ranks work: one short line per kind of rank, the full method one tap away.
function showRankingMethod() {
  const row = (ic, title, line, more, links) =>
    `<section class="method-block"><span class="mb-icon">${icon(ic)}</span><div><h3>${title}</h3><p class="mb-line">${line}</p><details class="soft-fold"><summary>More</summary>${more.map((t) => `<p>${t}</p>`).join('')}${links ? `<p class="mb-links">${links}</p>` : ''}</details></div></section>`;
  showModal(
    `<div class="modalcontent method-sheet"><span class="eyebrow">How ranks work</span><h2>Simple, and fair.</h2>${row(
      'book',
      'Sights',
      'How many read about it, how far it is known, and our own pick.',
      [
        'Each sight is compared with the others in its city on three things: how many people read its English Wikipedia page in 12 months, in how many languages Wikipedia has a page on it, and whether our editors would send you there on a first visit. They count about the same.',
        'A month when a place was in the news counts as at most twice a usual month. A sight with no page of its own sits among those our editors rate alike.',
        '“World famous” means a page in 70 or more languages, “Widely known” 30 or more. None of this is a rating or a count of visitors; where an official visitor count exists, the place shows it with its source.',
        'Once travellers have accounts, saves and “want to go” taps from our own travellers will join the rank.',
      ],
    )}${row('food', 'Food & shopping', 'Our editors’ picks, in their order.', [
      'Places with no figure, including food and shopping, are editorial picks: they stay unranked and follow our editors’ order. The appeal and visit notes are grounded in the linked venue and destination sources. Costs are planning ranges.',
    ])}${row('shield', 'No borrowed ratings', 'We never copy star ratings or review counts.', [
      'We do not store or rank on ratings or review counts from Tripadvisor, Google Maps or other review sites, because their terms do not allow it. A plain link takes you to them where one exists.',
    ])}${row(
      'globe',
      'City index',
      'Euromonitor’s 2025 top 100 cities.',
      [
        'Euromonitor’s 2025 Top 100 City Destinations Index combines tourism performance with infrastructure, policy, business, safety and sustainability. The rank is global within its 100-city study. It is not an ordering by visitor numbers.',
      ],
      `${external(POP.indexSource || 'https://www.euromonitor.com/article/top-100-city-destinations-index-2025-driving-growth-and-innovation', 'Euromonitor methodology ↗')} · ${external(POP.indexTableSource || 'https://www.vacationstravel.com/top-100-city-destinations/', 'Published rank table ↗')}`,
    )}${row(
      'friends',
      'Most visited cities',
      'The 2025 top 10 for foreign visitors.',
      [
        'The separate arrivals view uses the public 2025 top 10 for international arrivals. These were year-end estimates published in December 2025. Repeat trips count; domestic visitors are excluded. Only the covered cities in that published table receive a rank. Unranked destinations are not “least popular”.',
      ],
      external(
        POP.arrivalsSource ||
          'https://www.statista.com/chart/35880/top-cities-for-international-visitors-in-2025/',
        'Published arrivals figures ↗',
      ),
    )}${row(
      'map',
      'Map list',
      'Countries with the most visitors first.',
      [
        'The map lists countries by how many international tourists they receive, using UN Tourism arrivals: the larger of each country’s 2019 figure and its latest from 2022 to 2024, so countries still recovering from the pandemic keep their place. Within a country, cities in Euromonitor’s index come first in index order, then the rest by how many people read about their sights on Wikipedia.',
      ],
      external(
        DATA.countryArrivals?.url ||
          'https://ourworldindata.org/grapher/international-tourist-trips',
        'UN Tourism arrivals via Our World in Data ↗',
      ),
    )}<button class="btn" data-action="close-modal">Got it</button></div>`,
    'How popularity rankings work',
  );
}
