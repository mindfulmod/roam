// ---------------------------------------------------------------------------------------------
// Home on a return visit: it should feel fresh without getting louder. Three quiet changes, and
// no new card on top of the old ones (the Help me choose / Trip stories pair steps aside for them):
//   - the hero follows where you are in a trip: dreaming ("Where to next?" over a picture that
//     changes each day), planning ("Tokyo in 36 days"), on the trip ("Day 3 in Kyoto"), back home;
//   - one focus card for that phase, a ticket with the date or the day on its stub;
//   - "Since yesterday": a short strip of pictures for what really changed while you were away
//     (friends' stories shared with you, news in a shared plan, a saved city whose best months
//     have come, the new month's ideas). Nothing changed, nothing shown. Never a red dot.
// A first visit (homeFresh) keeps its mood pictures and never reaches this file. Home on a used
// phone waits for the late code (10-router.js), so everything here can use the trip files.
// ---------------------------------------------------------------------------------------------
const HN_KEY = 'tr-home-visit',
  HN_GAP = 30 * 60e3; // a visit ends after half an hour away from home
let hnNow = null; // this visit: { since, at, seen: Set of story ids seen on home before }

// When the last visit was, worked out once a visit: coming back to home within half an hour of
// the last look is the same visit, so the strip does not empty itself as you move around.
function hnVisit() {
  const now = Date.now();
  if (hnNow && now - hnNow.at < HN_GAP) {
    hnNow.at = now;
    hnWrite();
    return hnNow;
  }
  let v = {};
  try {
    v = JSON.parse(localStorage.getItem(HN_KEY) || '{}') || {};
  } catch {
    v = {};
  }
  const last = Date.parse(v.at) || 0,
    again = last && now - last < HN_GAP;
  hnNow = {
    since: again ? v.since || '' : v.at || '',
    at: now,
    seen: (() => {
      const l = again ? v.prevSeen : v.seen;
      return Array.isArray(l) ? new Set(l) : null;
    })(),
    month: again ? v.month || 0 : v.lastMonth || 0,
  };
  hnWrite();
  return hnNow;
}
function hnWrite() {
  try {
    localStorage.setItem(
      HN_KEY,
      JSON.stringify({
        at: new Date(hnNow.at).toISOString(),
        since: hnNow.since,
        month: hnNow.month,
        lastMonth: new Date(hnNow.at).getMonth() + 1,
        // Shared stories already known, so a new one can be told apart. The first look knows them all.
        seen: bkSignedIn() ? vwSeen().map((t) => t.id) : [],
        prevSeen: hnNow.seen ? [...hnNow.seen] : null,
      }),
    );
  } catch {
    /* private browsing: every visit is a first look, and the strip stays empty */
  }
}

// ---------------------------------------------------------------- where you are in a trip
// The trip home is about: one under way, else the next one coming, else back from one (the
// Welcome home card, while it still waits), else none: dreaming.
function hnPhase() {
  // One that waits or was called off is not coming up (src/changed.js).
  const list = tpTrips().filter((t) => !t.sample && !(t.hold && t.now === 'plan')),
    on = list.find((t) => t.now === 'log');
  if (on) return { k: 'on', t: on };
  const back = wuNudgeHtml();
  if (back) return { k: 'back', t: list.find((t) => t.now === 'story'), html: back };
  let next = list.find((t) => t.now === 'plan' && (t.from || t.plan));
  // A weekend that waits beside the big trip leads while it comes first.
  for (const t of list)
    if (t.aside && t.now === 'plan' && t.from && (!next?.from || t.from < next.from)) next = t;
  if (next) return { k: 'plan', t: next };
  return { k: 'dream' };
}
const hnPlanCities = (t) =>
  (t.aside?.trip || (t.plan === '#/trip' ? S.trip : [])).filter(validCity);
// Which city day `n` (from 1) of the plan on this phone is in, or ''.
function hnCityOn(n) {
  if (typeof rdDayList !== 'function' || !S.trip.length) return '';
  const d = rdDayList()[n - 1];
  return d ? (d.to && n > 1 ? d.to.id : d.city.id) : '';
}
function hnDaysTo(t) {
  return t.from ? tpDays(tlToday(), t.from) : null;
}
// A short name for the trip in a headline: its first city, or the trip's own name.
function hnTripName(t) {
  const c = hnPlanCities(t);
  if (c.length) return shortName(C[c[0]]);
  return t.title || 'Your trip';
}

// The hero's words and picture. Dreaming, the picture changes each day: a city you saved from,
// else one of the most loved.
let hnPool = null;
function hnDreamPic() {
  const mine = [...new Set(S.saved.map((id) => P[id]?.cityId).filter(validCity))];
  hnPool ||= CITIES.filter((c) => cityRanking(c, 'tourism') && PHOTO[c.id])
    .sort((a, b) => cityRanking(a, 'tourism').rank - cityRanking(b, 'tourism').rank)
    .slice(0, 24)
    .map((c) => c.id);
  const day = hnTurn(),
    // Every other day somewhere new, in season, that is not among today's six further down.
    fresh = freshDeck().slice(FRESH_N * 2, FRESH_N * 4),
    pool = day % 2 && fresh.length ? fresh.map((x) => x.c.id) : mine.length ? mine : hnPool;
  return pool[day % pool.length] || 'kyoto';
}
// "Back from Italy" when the trip took in more than one of its cities, else the city's own name.
function hnWhere(t, city) {
  const land = C[city].country,
    seen = t.plan === '#/trip' ? S.trip.filter(validCity) : [];
  if (ltName(seen)) return ltName(seen);
  return seen.length > 1 && seen.every((id) => C[id].country === land)
    ? (/^United |^Netherlands|^Philippines|^Maldives|^Bahamas/.test(land) ? 'the ' : '') + land
    : shortName(C[city]);
}
function hnHero(ph) {
  const t = ph.t;
  if (ph.k === 'on') {
    const n = tpDays(t.from, tlToday()) + 1,
      off = hnOff(t),
      city = hnCityOn(n) || hnPlanCities(t).at(off?.home ? -1 : 0) || '';
    return {
      pic: city || t.cover || hnDreamPic(),
      h1: off
        ? off.home
          ? 'Home again'
          : `${shortName(C[city])} ${off.days === 1 ? 'tomorrow' : `in ${off.days} days`}`
        : city
          ? `Day ${n} in ${shortName(C[city])}`
          : `Day ${n} of your trip`,
    };
  }
  if (ph.k === 'plan') {
    const d = hnDaysTo(t),
      name = hnTripName(t),
      pic = hnPlanCities(t)[0] || (validCity(t.cover) ? t.cover : P[t.cover]?.cityId) || '';
    return {
      pic: pic || hnDreamPic(),
      h1:
        d === null
          ? 'Where to next?'
          : d <= 0
            ? `${name} today`
            : d === 1
              ? `${name} tomorrow`
              : `${name} in ${d} days`,
    };
  }
  if (ph.k === 'back') {
    const cover = t?.cover && (PHOTO[t.cover] || P[t.cover]) ? t.cover : '';
    // The card under it says Welcome home; the hero names where you were.
    const city = t?.cover ? (validCity(t.cover) ? t.cover : P[t.cover]?.cityId) : '';
    return {
      pic: cover || hnDreamPic(),
      h1: validCity(city) ? `Back from ${hnWhere(t, city)}` : 'Back home',
    };
  }
  return { pic: hnDreamPic(), h1: 'Where to next?' };
}

// ---------------------------------------------------------------- the one focus card
// A ticket: the trip's picture, what it is, and a torn-off stub with the one number that matters.
function hnTicket(href, pic, title, sub, stub, label, trip = null) {
  return `<a class="hn-ticket" href="${esc(href)}">${poTag(poOf(trip), 'small', pic ? photoTag(pic, '', true, true) : `<i>${icon('route')}</i>`, false)}<span class="hn-tk-body"><strong>${esc(title)}</strong><small>${sub}</small></span><span class="hn-stub" aria-label="${esc(label)}">${stub}</span></a>`;
}
// The trip is on, but you join later or went home sooner (src/comego.js): { home } or { days, from }.
function hnOff(t) {
  const dates = t.plan === '#/trip' ? rdDates() : null,
    x = dates && dates.today >= dates.first && cgBefore(dates);
  if (x) return { days: tpDays(dates.today, x.from), from: x.from };
  return dates && dates.today > dates.last && dates.today <= dates.all ? { home: true } : null;
}
function hnFocus(ph) {
  const t = ph.t;
  if (ph.k === 'back') return ph.html;
  const off = ph.k === 'on' && hnOff(t),
    // Your own flight out this evening, with the others there already (src/soon.js).
    out = off?.days === 1 ? lmFly() : null;
  if (off)
    return `<div class="hn-focus">${hnTicket(
      '#/trip',
      hnPlanCities(t).at(off.home ? -1 : 0) || t.cover,
      off.home ? 'The others are still there' : out ? out.title : 'You join the others',
      off.home
        ? 'See their days, or start your story'
        : out
          ? esc(nuWords(out) || 'Tonight')
          : 'Ready to go: a few things to check',
      off.home
        ? `<b>${icon('home')}</b><em>home</em>`
        : `<b>${esc(stDate(off.from, { day: 'numeric' }))}</b><em>${esc(stDate(off.from, { month: 'short' }))}</em>`,
      off.home ? 'Home' : `You join ${stDate(off.from, { day: 'numeric', month: 'long' })}`,
    )}</div>`;
  if (ph.k === 'on') {
    const n = tpDays(t.from, tlToday()) + 1,
      len = t.to ? tpDays(t.from, t.to) + 1 : 0,
      city = hnCityOn(n),
      // What is next, where the plan on this phone is the trip under way (src/nextup.js).
      dates = t.plan === '#/trip' ? rdDates() : null,
      e = dates && dates.today >= dates.first && dates.today <= dates.last ? nuPick(dates) : null;
    if (e)
      return `<div class="hn-focus">${hnTicket(
        '#/trip',
        validPlace(nuPlace(e)) ? nuPlace(e) : city || t.cover,
        e.title,
        `Next up${nuWords(e) ? ` · ${esc(nuWords(e))}` : ''}`,
        `<b>${n}</b><em>${len ? `of ${len}` : 'day'}</em>`,
        len ? `Day ${n} of ${len}` : `Day ${n}`,
      )}</div>`;
    return `<div class="hn-focus">${hnTicket(
      tpOpen(t),
      city || t.cover,
      'Today',
      esc(city ? `${C[city].name} · what now, where next` : 'What now, where next'),
      `<b>${n}</b><em>${len ? `of ${len}` : 'day'}</em>`,
      len ? `Day ${n} of ${len}` : `Day ${n}`,
    )}</div>`;
  }
  if (ph.k === 'plan') {
    const d = hnDaysTo(t),
      cities = hnPlanCities(t),
      // Flying out this evening for a trip that starts tomorrow (src/soon.js).
      fly = d === 1 && t.plan === '#/trip' ? lmFly() : null,
      pic = cities[0] || t.cover,
      len = t.to && t.from ? tpDays(t.from, t.to) + 1 : 0,
      // The headline counts the days, so the ticket says what it does not: how long, and the date
      // on its stub. Two weeks out, the plan's Ready to go list is what helps most.
      sub =
        d === null
          ? 'Pick dates for a countdown'
          : d <= 14
            ? 'Ready to go: a few things to check'
            : [
                cities.length ? `${cities.length} ${cities.length === 1 ? 'city' : 'cities'}` : '',
                len ? `${len} day${len > 1 ? 's' : ''}` : '',
              ]
                .filter(Boolean)
                .join(' · ') || esc(stDate(t.from, { year: 'numeric' }));
    return `<div class="hn-focus">${hnTicket(
      tpOpen(t),
      pic,
      fly ? fly.title : t.title,
      fly ? esc(nuWords(fly)) : sub,
      d === null
        ? `${icon('calendar')}<em>dates</em>`
        : d <= 0
          ? `<b>${icon('check')}</b><em>today</em>`
          : `<b>${esc(stDate(t.from, { day: 'numeric' }))}</b><em>${esc(stDate(t.from, { month: 'short' }))}</em>`,
      d === null
        ? 'No dates yet'
        : d <= 0
          ? 'Starts today'
          : `Starts ${esc(stDate(t.from, { day: 'numeric', month: 'long' }))}`,
      t,
    )}</div>`;
  }
  return '';
}

// ---------------------------------------------------------------- since you were here
function hnSinceLabel(iso) {
  const then = new Date(iso),
    days = tpDays(tlToday(then), tlToday());
  if (days <= 0) return 'Since earlier today';
  if (days === 1) return 'Since yesterday';
  if (days < 7) return 'Since ' + then.toLocaleDateString('en', { weekday: 'long' });
  return 'Since ' + then.toLocaleDateString('en', { day: 'numeric', month: 'short' });
}
// What changed while you were away, one picture each, three at most.
function hnNews(v, ph) {
  const out = [],
    ago = ph.k === 'on' ? null : ptAgo();
  // A trip of yours from this time of year, unless look backs are off.
  if (ago && !SOCS.lookOff)
    out.push({
      href: esc(ptHref(ago.t)),
      pic: clCover(ago.t) || `<i>${icon('calendar')}</i>`,
      text: esc(ago.text),
      label: esc(`Look back: ${ago.text}`),
    });
  if (bkSignedIn()) {
    // Stories friends let you see that were not there last time.
    if (v.seen)
      for (const s of vwSeen()
        .filter((x) => !v.seen.has(x.id))
        .slice(0, 2))
        out.push({
          href: `#/story/t-${s.id}`,
          pic: s.cover
            ? `<img class="tl-photo" data-tlp="${s.cover}" data-trip="${s.id}" alt="" decoding="async">`
            : `<i>${icon('route')}</i>`,
          text: `${esc(s.travellers[0] || 'A friend')}’s trip`,
          label: `New story: ${esc(s.title)}`,
        });
    // Friends' additions to the plan you share, since you last opened it.
    const trip = tsId(S.with) ? S.with : '',
      plan = trip && typeof plStored === 'function' ? plStored(trip) : null;
    if (plan) {
      let seenAt = '';
      try {
        seenAt = JSON.parse(localStorage.getItem(GE_SEEN_KEY) || '{}')[trip] || '';
      } catch {
        seenAt = '';
      }
      const fresh = seenAt ? plan.items.filter((it) => geIsNew(it, seenAt)) : [];
      if (fresh.length) {
        const by = [...new Set(fresh.map((it) => it.by))].slice(0, 2);
        out.push({
          href: `#/plan/${trip}`,
          // Each friend in their own colour, as in the plan itself.
          pic: `<span class="hn-faces">${by.map((id) => tgFace(plan, id)).join('')}</span>`,
          text: `${fresh.length} new in the plan`,
          label: `${fresh.length} new in the group plan`,
        });
      }
    }
    const asks = tsNeedCount();
    if (asks)
      out.push({
        href: '#/feed',
        pic: `<i>${icon('check')}</i>`,
        text: asks === 1 ? 'A friend asks' : `${asks} things ask you`,
        label: 'Waiting on you in Feed',
      });
  }
  // A new month: saved cities now at their best, then the month's ideas.
  const m = new Date().getMonth() + 1;
  if (v.month && v.month !== m) {
    const mine = [...new Set(S.saved.map((id) => P[id]?.cityId).filter(validCity))],
      best = mine.filter((id) => bestIn(C[id], m) && !bestIn(C[id], v.month)).slice(0, 2);
    for (const id of best)
      out.push({
        href: `#/city/${id}`,
        pic: photoTag(id, '', true, true),
        text: `${esc(C[id].name)} at its best`,
        label: `${esc(C[id].name)} is at its best from now`,
      });
    if (ph.k === 'dream' && typeof feelTiles === 'function') {
      const x = feelTiles(ideaMonth())[0];
      if (x)
        out.push({
          href: `#/feel/${x.tag}?m=${ideaMonth()}`,
          pic: photoTag(x.pic, '', true, true),
          text: `Ideas for ${MONTHS_LONG[ideaMonth() - 1]}`,
          label: `New ideas for ${MONTHS_LONG[ideaMonth() - 1]}`,
        });
    }
  }
  // Something new to enjoy before the trip (src/taste.js): after all real news, and never beside
  // something that waits on you.
  const taste =
    ph.k === 'plan' && ph.t.plan === '#/trip' && !ph.t.aside && !hnWaiting()
      ? twHomeChip(v.since)
      : null;
  if (taste) out.push(taste);
  return out.slice(0, 3);
}
// What the group plan still waits on you for (an open poll, a question, a booking due), shown
// on every visit until it is done, not only when it is new: picking up starts there.
function hnWaiting() {
  if (!bkSignedIn() || typeof plNeeds !== 'function') return null;
  const trip = tsId(S.with) ? S.with : '',
    plan = trip && typeof plStored === 'function' ? plStored(trip) : null,
    n = plan ? plNeeds(plan).length : 0;
  if (!n) return null;
  return {
    href: `#/plan/${trip}`,
    pic: `<i>${icon('check')}</i>`,
    text: n === 1 ? 'One waits for you' : `${n} wait for you`,
    label: `${n} in the group plan ${n === 1 ? 'waits' : 'wait'} for you`,
  };
}
function hnNewsHtml(v, ph) {
  const news = v.since ? hnNews(v, ph) : [],
    wait = hnWaiting(),
    list = (wait ? [wait, ...news] : news).slice(0, 3);
  if (!list.length) return '';
  const head = news.length ? hnSinceLabel(v.since) : 'Waiting on you';
  return `<section class="hn-news" aria-label="${esc(head)}"><p class="hn-since">${esc(head)}</p><div class="hn-chips">${list.map((x) => `<a class="hn-chip" href="${x.href}"${x.act ? ` data-action="${x.act}"` : ''} aria-label="${x.label}">${x.pic}<span>${x.text}</span></a>`).join('')}</div></section>`;
}

// Everything home shows on a return visit, for renderExplore: the hero's words and picture, and
// what goes where the Help me choose pair sits on a first visit (null: keep that pair).
function hnHome() {
  const ph = hnPhase(),
    v = hnVisit(),
    hero = hnHero(ph),
    news = hnNewsHtml(v, ph),
    focus = hnFocus(ph);
  // The trip list and the friends' plan may be newer on the server: fetch, and draw again if so.
  if (bkSignedIn()) setTimeout(hnPull, 0);
  // The trip's cities, for what they add to the strip.
  if (ph.k === 'plan' && S.startDate && v.since && !S.trip.every(cityReady))
    loadCities(tripCities()).then(hnNewsDraw, () => {});
  return { ph, hero, top: focus || news ? focus + news : null };
}
// The strip again, with what has arrived since home was drawn.
function hnNewsDraw() {
  const box = $('#app .home .hn-news'),
    ph = hnPhase(),
    html = hnNewsHtml(hnNow, ph);
  if (!/^#?\/?$/.test(location.hash)) return;
  if (box) box.outerHTML = html;
  else if (html) $('#app .home .hn-top')?.insertAdjacentHTML('beforeend', html);
  tlpFill($('#app .hn-news') || document.createElement('div'));
}
let hnPulled = 0;
function hnPull() {
  if (Date.now() - hnPulled < 120e3 || !navigator.onLine) return;
  hnPulled = Date.now();
  const trip = tsId(S.with) ? S.with : '',
    jobs = [typeof vwPullShared === 'function' ? vwPullShared() : null];
  if (trip && typeof plPull === 'function') jobs.push(plPull(trip));
  Promise.allSettled(jobs).then(() => {
    if (hnNow) hnWrite();
    hnNewsDraw();
  });
}
// How far along the Ideas row starts today: one tile further each day.
const hnTurn = () => Math.floor(Date.parse(tlToday() + 'T12:00:00Z') / 864e5);
