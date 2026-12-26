// The Help me choose page (#/choose): ranking, drawing and its map. What home and other pages use
// of it (moods, the search asks, the compare bar, taps) is in src/choose.js.

// Warm: a usual daytime high from here up. With no month said, the city's average over the year.
const WARM = 25;
function warmHigh(c, m) {
  const hi = [...(WARM_HI[c.id] || '')].map((x) => x.charCodeAt(0) - 65);
  if (!hi.length) return 0;
  return m ? hi[m - 1] : Math.round(hi.reduce((a, b) => a + b, 0) / 12);
}
// Every city scored against the answers, best fit first, each with its reasons.
function chooseRank() {
  const o = budgetOrigin(),
    m = budgetMonth(),
    days = B().days,
    cap = budgetUSD(),
    ms = moodScores(),
    { ideas, area } = B(),
    near = area ? areaHas(area) : () => true,
    here = CITIES.filter(near),
    fits = ideas.length ? here.filter((c) => ideas.some((k) => ideaFits(c, k, m) > 0)) : here;
  // Fewer than three that suit: those first, then the best of the rest nearby.
  const list = (fits.length < 3 ? here : fits)
    .map((c) => {
      const why = [];
      let score = -(c.popularity?.tourism?.rank ?? 150) / 1000,
        est = null,
        st = '';
      if (o) {
        est = pick(cityCost(c, days).total);
        if (cap) {
          st = fitState(est, cap);
          const diff = cash(Math.abs(cap - est) / S.people);
          if (st === 'fit') {
            score += 3;
            why.push(`${diff} under your budget`);
          } else if (st === 'stretch') {
            score += 1;
            why.push(`A stretch, ${diff} over`);
          } else {
            score -= 3 * (est / cap);
            why.push(`${diff} over your budget`);
          }
        }
      } else if (cap) {
        // No home city yet, so no fare: go by what a stay costs once you are there.
        const g = cityCostThere(c, days);
        score += g > cap ? -3 : 0.6 * (1 - g / cap);
        why.push(`About ${cash(g / S.people)} there, before flights`);
      }
      if ((ADVISED[c.country] || 0) >= 3) score -= 6;
      for (const k of ideas) {
        const fit = ideaFits(c, k, m);
        score += 2 * fit;
        if (fit >= 1) why.push(ideaWhy(c, k));
      }
      if (B().cool) {
        const hi = warmHigh(c, m);
        score += (hi <= 22 ? 1.5 : -6) + (Math.abs(c.lat) > 45 ? 1 : 0);
        if (hi <= 22)
          why.push(m ? `Around ${hi}° by day in ${MONTHS_LONG[m - 1]}` : `Around ${hi}° by day`);
      }
      // A beach in a month too cool to swim is no beach trip.
      if (m && S.moods.includes('beach') && !B().cool && warmHigh(c, m) < 22) score -= 3;
      if (B().warm) {
        const hi = warmHigh(c, m);
        if (hi >= WARM) {
          score += 1.5;
          why.push(m ? `Around ${hi}° by day in ${MONTHS_LONG[m - 1]}` : `Around ${hi}° by day`);
        } else score -= 6;
      }
      if (m) {
        if (bestIn(c, m)) {
          score += 2;
          why.push(`At its best in ${MONTHS_LONG[m - 1]}`);
        } else score -= 1;
      }
      for (const k of S.moods) {
        score += 2.5 * ms[c.id][k];
        if (ms[c.id][k] >= 0.6) why.push(`Strong for ${MOOD_WORD[k]}`);
      }
      if (c.days <= days) score += 0.5;
      else score -= 0.5;
      if (why.length < 2)
        why.push(
          c.days <= days
            ? `${c.days} day${c.days > 1 ? 's cover' : ' covers'} it`
            : `Best with ${c.days} days`,
        );
      return { c, est, st, why, score };
    })
    .sort((a, b) => b.score - a.score);
  // Nothing asked yet: today's fresh ideas, each with its reason, not the most famous every time.
  if (!chooseAnswered()) {
    const rank = new Map(list.map((x) => [x.c.id, x])),
      first = freshDeck().map((x) => ({
        ...rank.get(x.c.id),
        pic: x.tag && feelPic(x.c, x.tag),
        why: [x.text, ...rank.get(x.c.id).why].slice(0, 2),
      })),
      dealt = new Set(first.map((x) => x.c.id));
    return [...first, ...list.filter((x) => !dealt.has(x.c.id))];
  }
  // Three picks, three countries: the next best from somewhere else beats a second of the same.
  const top = [];
  for (const x of list.slice(0, 40))
    if (top.length < 3 && !top.some((t) => t.c.country === x.c.country)) top.push(x);
  return [...top, ...list.filter((x) => !top.includes(x))];
}
function pickCard(x) {
  const c = x.c;
  return `<article class="pickcard" data-action="city" data-id="${c.id}"><div class="pk-photo">${photoTag(x.pic || c.id)}${x.est !== null ? `<span class="pk-price ${x.st}">≈ ${cash(x.est / S.people)}${S.people > 1 ? ' each' : ''}</span>` : ''}</div><div class="pk-body"><h3><button type="button" class="cardlink" aria-label="Explore ${esc(c.name)}">${esc(c.name)}</button></h3><span class="citycountry">${esc(c.country)}</span><ul class="pk-why">${x.why
    .slice(0, 3)
    .map((w) => `<li>${icon('check')}${esc(w)}</li>`)
    .join(
      '',
    )}</ul><div class="actions">${cityAdd(c.id, false, true)}<button class="cmpbtn ${compareIds.includes(c.id) ? 'on' : ''}" data-action="cmp" data-id="${c.id}" aria-pressed="${compareIds.includes(c.id)}">${icon(compareIds.includes(c.id) ? 'check' : 'plus')} Compare</button></div></div></article>`;
}
function chooseFix(list) {
  const b = B(),
    cap = budgetUSD();
  if (!cap || !budgetOrigin() || list.some((x) => x.st === 'fit')) return '';
  const fits = (days) => CITIES.filter((c) => pick(cityCost(c, days).total) <= cap).length,
    d = CHOOSE_DAYS.map(([n]) => n)
      .filter((n) => n < b.days)
      .reverse()
      .find((n) => fits(n)),
    up = bandsUSD().find(
      (u) => u > cap / S.people && CITIES.some((c) => pick(cityCost(c).total) <= u * S.people),
    );
  return `<div class="choosefix"><strong>Nothing fits all of that yet, so these are the closest.</strong>${d ? ` <button class="inline-link" data-action="ch-days" data-id="${d}">Try ${d} days (${fits(d)} fit)</button>` : ''}${up ? ` <button class="inline-link" data-action="ch-band" data-id="${up}">Try up to ${cash(up)}</button>` : ''}</div>`;
}
function renderChooseResults() {
  const el = $('#choose-results');
  if (!el) return;
  const list = chooseRank(),
    shown = list.slice(0, chooseShown),
    o = budgetOrigin();
  choosePicks = list.slice(0, 3).map((x) => x.c.id);
  if (chooseMap) {
    chooseMap.remove();
    chooseMap = null;
  }
  el.innerHTML = `<div class="rowhead choosehead"><h2>${chooseAnswered() ? 'Three picks for you' : 'Three to start with'}</h2><div class="viewtoggle" role="group" aria-label="Show picks as"><button class="${chooseView === 'list' ? 'active' : ''}" data-action="ch-view" data-id="list">${icon('list')} List</button><button class="${chooseView === 'map' ? 'active' : ''}" data-action="ch-view" data-id="map">${icon('map')} Map</button></div></div>${chooseQuick ? choosePills() : o && !ideaChips() ? '' : `<div class="ch-pills">${ideaChips()}${o ? '' : chooseFromPill()}</div>`}${chooseFix(list)}${
    chooseView === 'map'
      ? '<div id="choose-map" aria-label="Picks on a map"></div>'
      : `<div class="pickgrid">${shown.map(pickCard).join('')}</div>`
  }<div class="actions chooseactions">${chooseView === 'list' && chooseShown < list.length ? `<button class="btn light" data-action="ch-more">Show more</button>` : ''}<a class="btn light" href="#/duel">${icon('fork')} This or that</a><button class="btn light" data-action="ch-surprise">${icon('shuffle')} Surprise me</button><button class="btn" data-action="ch-send">${icon('share')} Send these three to friends</button></div>${chooseView !== 'list' ? '' : chooseQuick ? `<button class="inline-link ch-all" data-action="ch-all">${icon('sliders')} All the questions</button>` : chooseFeels(list, B().month || ideaMonth())}`;
  if (chooseView === 'map') initChooseMap(list.slice(0, Math.max(12, chooseShown)));
}
// Beside the picks, the answers that shape them: each a small menu that says what it is set to.
// Coming from a picture or a search the picks are the page, and these stand in for the questions.
function choosePillHtml(id, ico, label, opts, on) {
  return `<label class="ch-pill${on ? ' on' : ''}">${icon(ico)}<select id="${id}" aria-label="${label}">${opts}</select></label>`;
}
function chooseOpts(list, now) {
  return list
    .map(([v, t]) => `<option value="${v}" ${v === now ? 'selected' : ''}>${esc(t)}</option>`)
    .join('');
}
const chooseFromPill = () =>
  `<span class="ch-pill ch-from">${icon('plane')}${originSelect('ch-from', 'Leaving from')}</span>`;
function choosePills() {
  const b = B(),
    band = chooseBand(),
    bands = bandsUSD().map((u) => [u, cash(u)]);
  if (b.amount && !band) bands.unshift([-1, cash(budgetUSD() / S.people)]);
  return `<div class="ch-pills" role="group" aria-label="Your answers">${ideaChips()}${choosePillHtml(
    'ch-when',
    'calendar',
    'When?',
    chooseOpts([[0, 'Any time'], ...MONTHS_LONG.map((t, i) => [i + 1, t])], b.month),
    b.month,
  )}${choosePillHtml('ch-long', 'clock', 'How long?', chooseOpts(CHOOSE_DAYS, b.days), false)}${choosePillHtml(
    'ch-spend',
    'coin',
    'Budget for each person',
    chooseOpts([[0, 'Any budget'], ...bands], b.amount ? band || -1 : 0),
    b.amount,
  )}${chooseFromPill()}${warmChip()}</div>`;
}
const warmChip = () =>
  `<button class="chip ch-warm ${B().warm ? 'active' : ''}" data-action="ch-warm" aria-pressed="${B().warm}">${icon('sun')} Somewhere warm</button>`;
function initChooseMap(list) {
  if (typeof L === 'undefined') return;
  chooseMap = L.map('choose-map', {
    zoomControl: !isMobile(),
    minZoom: 1,
    maxZoom: 8,
    scrollWheelZoom: false,
    worldCopyJump: true,
  });
  chooseMap.createPane('offline-outline');
  chooseMap.getPane('offline-outline').style.zIndex = '150';
  worldOutline({
    pane: 'offline-outline',
    style: outlineStyle(),
    interactive: false,
  }).addTo(chooseMap);
  chooseMap.attributionControl.setPrefix(false);
  chooseMap.attributionControl.addAttribution(
    'Outline: <a href="https://www.naturalearthdata.com/">Natural Earth</a>',
  );
  foldCredit(chooseMap);
  list.forEach((x, i) =>
    L.marker([x.c.lat, x.c.lon], {
      icon: L.divIcon({
        className: 'price-pin-wrap',
        html: `<span class="price-pin ${i < 3 ? 'top' : ''} ${x.st}" title="${esc(x.c.name)}">${i < 3 || x.est === null ? esc(shortName(x.c)) : ''}${i < 3 && x.est !== null ? ' · ' : ''}${x.est !== null ? cash(x.est / S.people) : ''}</span>`,
        iconSize: [0, 0],
      }),
      zIndexOffset: i < 3 ? 500 : 0,
      keyboard: false,
    })
      .on('click', () => (location.hash = '#/city/' + x.c.id))
      .addTo(chooseMap),
  );
  chooseMap.fitBounds(
    list.map((x) => [x.c.lat, x.c.lon]),
    { padding: [40, 40], maxZoom: 5 },
  );
  chooseMap.on('moveend resize', choosePins);
  choosePins();
  setTimeout(() => chooseMap?.invalidateSize(), 100);
}
// The price tags are wide and the world is small on a phone. Each keeps inside the map and off
// the ones before it, best picks first; a lesser one with no room waits until you zoom in.
function choosePins() {
  const box = $('#choose-map')?.getBoundingClientRect();
  if (!box) return;
  const kept = [],
    clash = (a, b) =>
      a.left < b.right + 2 && a.right > b.left - 2 && a.top < b.bottom + 2 && a.bottom > b.top - 2;
  for (const pin of $$('#choose-map .price-pin')) {
    pin.style.margin = '';
    pin.style.visibility = '';
    const r = pin.getBoundingClientRect(),
      mid = r.left + r.width / 2;
    if (mid < box.left || mid > box.right || r.top < box.top || r.bottom > box.bottom) continue;
    const x = Math.max(0, box.left + 6 - r.left) - Math.max(0, r.right - box.right + 6),
      at = (y) => ({
        left: r.left + x,
        right: r.right + x,
        top: r.top + y,
        bottom: r.bottom + y,
      }),
      y = [0, -32, 32, -64, 64].find((d) => !kept.some((k) => clash(at(d), k)));
    if (y === undefined && !pin.classList.contains('top')) {
      pin.style.visibility = 'hidden';
      continue;
    }
    pin.style.margin = `${y || 0}px 0 0 ${x}px`;
    kept.push(at(y || 0));
  }
}
function originSelect(id, none = 'Choose a city') {
  const byCountry = ORIGINS.reduce((m, o) => ((m[o.country] ??= []).push(o), m), {});
  return `<select id="${id}" aria-label="Leaving from"><option value="">${none}</option>${Object.entries(
    byCountry,
  )
    .map(
      ([country, list]) =>
        `<optgroup label="${esc(country)}">${list.map((o) => `<option value="${o.id}" ${o.id === B().origin ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</optgroup>`,
    )
    .join('')}</select>`;
}
function renderChoose(params) {
  headerActive('explore');
  if (chooseLanding) chooseQuick = true;
  chooseLanding = false;
  if (!B().origin) {
    B().origin = guessOrigin();
    if (B().origin) persist();
  }
  const b = B(),
    band = chooseBand(),
    now = new Date().getMonth(),
    months = MONTHS.map((_, i) => (now + i) % 12),
    shared = (params?.get('pick') || '').split(',').filter(validCity).slice(0, 3),
    chip = (on, action, id, label) =>
      `<button class="chip ${on ? 'active' : ''}" data-action="${action}" data-id="${id}" aria-pressed="${on}">${label}</button>`;
  if (chooseQuick && !shared.length) {
    $('#app').innerHTML =
      `<div class="wrap choosepage ch-quick"><div class="backline"><a href="#/">${icon('left')} Explore</a></div><h1 class="visually-hidden">Picks for you</h1><div id="choose-results"></div>${footer()}</div>`;
    return renderChooseResults();
  }
  $('#app').innerHTML =
    `<div class="wrap choosepage"><div class="backline"><a href="#/">${icon('left')} Explore</a></div><div class="choose-head"><h1>Help me choose</h1><p>Tap what you know. Skip the rest.</p><div class="home-more">${duelLink()}${weekendLink()}${whereToLink()}</div></div>${
      shared.length
        ? `<section class="sharedpicks"><div class="rowhead"><h2>A friend sent you these</h2></div><div class="pickgrid">${chooseRank()
            .filter((x) => shared.includes(x.c.id))
            .map(pickCard)
            .join('')}</div></section>`
        : ''
    }<section class="cq"><h2>When?</h2><div class="chips rowchips" id="ch-months">${chip(!b.month, 'ch-month', 0, 'Any time')}${months.map((i) => chip(b.month === i + 1, 'ch-month', i + 1, MONTHS_LONG[i])).join('')}</div>${warmChip()}<h2>How long?</h2><div class="chips rowchips">${CHOOSE_DAYS.map(([d, l]) => chip(b.days === d, 'ch-days', d, l)).join('')}</div></section><section class="cq"><h2>Budget for each person</h2><p class="cq-note">The whole trip: flights, hotel, food and fun.</p><div class="chips rowchips">${chip(!b.amount, 'ch-band', 0, 'Any budget')}${bandsUSD()
      .map((u) => chip(band === u, 'ch-band', u, 'Up to ' + cash(u)))
      .join(
        '',
      )}${b.amount && !band ? chip(true, 'bud-edit', '', cash(budgetUSD() / S.people) + ' each') : ''}</div><div class="cq-from"><label>From ${originSelect('ch-origin')}</label><div class="stepper"><button data-action="ch-people" data-dir="-1" aria-label="Fewer travellers">${icon('minus')}</button><strong>${S.people} traveller${S.people > 1 ? 's' : ''}</strong><button data-action="ch-people" data-dir="1" aria-label="More travellers">${icon('plus')}</button></div></div></section><section class="cq"><h2>In the mood for?</h2><p class="cq-note">Pick up to two.</p><div class="moodgrid">${MOODS.map(([k, l]) => `<button class="moodtile ${S.moods.includes(k) ? 'active' : ''}" data-action="ch-mood" data-id="${k}" aria-pressed="${S.moods.includes(k)}">${photoTag(moodCover(k))}<span>${l}</span>${icon('check')}</button>`).join('')}</div></section><div id="choose-results"></div>${footer()}</div>`;
  renderChooseResults();
  $$('.cq .rowchips').forEach((r) => rowPickIntoView(r.querySelector('.active')));
}
function rerenderChoose() {
  const y = window.scrollY,
    rows = $$('.cq .rowchips').map((r) => r.scrollLeft);
  persist();
  renderChoose(new URLSearchParams(location.hash.split('?')[1] || ''));
  // The rows stay where the thumb left them, so the answer just tapped is still in view.
  // It moves on only as far as it takes to clear the fade at the row's edge.
  $$('.cq .rowchips').forEach((r, i) => {
    r.scrollLeft = rows[i] || 0;
    const pick = r.querySelector('.active')?.getBoundingClientRect(),
      over =
        pick && pick.left < r.getBoundingClientRect().right
          ? pick.right + 36 - r.getBoundingClientRect().right
          : 0;
    if (over > 0) r.scrollLeft += over;
  });
  window.scrollTo({ top: y, behavior: 'instant' });
  if (chooseQuick) return;
  const said = chooseSummary();
  answerPeek(
    '#choose-results',
    choosePicks,
    listNames(choosePicks.map((id) => shortName(C[id]))),
    said[0].toUpperCase() + said.slice(1),
  );
}
// A city within the answers, shown with its best photos only.
function chooseSurprise() {
  const list = chooseRank(),
    fits = list.filter((x) => x.st === 'fit'),
    pool = (fits.length >= 3 ? fits : list.slice(0, 12)).filter(
      (x) => !surpriseSeen.includes(x.c.id),
    );
  if (!pool.length) {
    surpriseSeen = [];
    return chooseSurprise();
  }
  const x = pool[Math.floor(Math.random() * Math.min(pool.length, 8))],
    c = x.c;
  surpriseSeen.push(c.id);
  const shots = topFive(c.id)
    .filter((p) => !leadsWithArt(p.id) && PHOTO[p.id])
    .slice(0, 3);
  showModal(
    `<div class="surprise"><div class="sp-main">${photoTag(c.id, '', false)}</div><div class="sp-row">${shots.map((p) => `<figure>${photoTag(p.id)}<figcaption>${esc(p.name)}</figcaption></figure>`).join('')}</div><div class="modalcontent"><span class="eyebrow">How about</span><h2>${esc(c.name)}</h2><p class="lead">${esc(c.tagline)}</p><ul class="pk-why">${x.why
      .slice(0, 3)
      .map((w) => `<li>${icon('check')}${esc(w)}</li>`)
      .join(
        '',
      )}</ul></div></div><div class="sheet-actions"><button class="btn ghost" data-action="ch-surprise">${icon('shuffle')} Not this, another</button><a class="btn" href="#/city/${c.id}">Explore ${esc(c.name)} ${icon('arrow')}</a></div>`,
    `Surprise: ${c.name}`,
  );
}
async function chooseSend() {
  const names = choosePicks.map((id) => C[id].name),
    url = linkTo('choose', '#/choose?pick=' + choosePicks.join(',')),
    text = `Where should we go? ${listNames(names).replace(' and ', ' or ')}?`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: 'Where should we go?', text, url });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast('Link copied. Paste it to your friends.');
  } catch (e) {
    showModal(
      `<div class="modalcontent"><h2>Send these three</h2><p class="muted">Copy this link and send it to your friends.</p><textarea class="sharelink" readonly rows="3">${esc(text + ' ' + url)}</textarea></div>`,
      'Send to friends',
    );
  }
}
// How long was said, in days: "two weeks", "10 days".
function routeDays(q) {
  const m = ` ${q} `.match(/ (\d{1,2}|a|one|two|three|four|five|six) (weeks?|days?|nights?) /),
    n = m ? Number(m[1]) || ASK_NUM.indexOf(m[1]) + 1 || 1 : 0;
  return !m ? (/ fortnight /.test(` ${q} `) ? 14 : 0) : m[2].startsWith('week') ? n * 7 : n;
}
function routeGo(ids, q) {
  const was = { trip: [...S.trip], days: { ...S.days }, checklist: [...S.checklist] },
    fresh = !S.trip.length,
    news = ids.filter((id) => !inTrip(id)),
    // A day on the way between two cities, and the rest shared as each city suggests.
    want = fresh ? routeDays(q) - (ids.length - 1) : 0,
    days = Object.fromEntries(news.map((id) => [id, C[id].days])),
    sum = () => news.reduce((a, id) => a + days[id], 0);
  if (want >= news.length)
    for (let i = 0; sum() !== want && i < 200; i++) {
      const id = news[i % news.length];
      if (sum() < want) days[id]++;
      else if (days[id] > 1) days[id]--;
    }
  S.trip.push(...news);
  for (const id of news) S.days[id] = days[id];
  if (fresh && want > 0 && !S.checklist.includes('pl-days')) S.checklist.push('pl-days');
  persist();
  tripTab = 'plan';
  location.hash = '#/trip';
  toast(
    news.length ? 'Added to your trip.' : 'Already in your trip.',
    news.length && {
      label: 'Undo',
      run: () => {
        Object.assign(S, was);
        persist();
        route();
      },
    },
  );
}

// The wish as chips beside the picks; a tap drops it.
function ideaChips() {
  const b = B(),
    chip = (id, t) =>
      `<button class="chip active ch-idea" data-action="ch-idea" data-id="${esc(id)}" aria-label="Remove ${esc(t)}">${esc(t)} ${icon('close')}</button>`;
  return [
    ...b.ideas.map((k) => chip(k, ideaLabel(k))),
    b.area && chip('area', b.area),
    b.cool && chip('cool', 'Somewhere cool'),
  ]
    .filter(Boolean)
    .join('');
}

function ideaWhy(c, k) {
  if (IDEAS[k]) return IDEAS[k].why;
  if (k === 'snow' && SOUTH_SNOW.includes(c.id)) return 'Known for snow, Jun–Sep';
  const s = seasonShort(feelSeason(c, k));
  return `Known for ${feelLabel(k).toLowerCase()}${s ? `, ${s}` : ''}`;
}

// "in Europe", "in the Balkans": the cities the picks are kept to.
const areaHas = (area) => {
  if (REGIONS.includes(area)) return (c) => c.region === area;
  const ids = new Set(cnCities(area).map((c) => c.id));
  return (c) => ids.has(c.id);
};
