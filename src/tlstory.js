// Your log, told as a story (#/story/my-trip-<first day>). The story page draws it exactly like the
// shared samples: route, days, time at each place and the photos you picked. Until accounts arrive
// it is built on this phone from the log, and only you can see it. To change it, fix the log.
// Each trip this phone logged (trips.js) has its own story. "#/story/my-trip" opens the latest,
// and "#/story/my-trip-next" the one still to come, which has nothing logged yet.
const TL_STORY = 'my-trip',
  TL_STORY_ID = /^my-trip(?:-(\d{4}-\d{2}-\d{2}|next))?$/;

// Makes photos kept on this phone (IndexedDB) drawable by photoTag.
const tlpShow = (ids) =>
  Promise.all(
    ids.map(async (id) => {
      try {
        if (!tlpUrls[id]) {
          const rec = await tlpGet(id);
          if (rec?.blob) tlpUrls[id] = URL.createObjectURL(rec.blob);
        }
        // Its shape, once a story has shown it, is kept for the next time (stShape in story.js).
        if (tlpUrls[id])
          PHOTO[id] = { data: tlpUrls[id], alt: 'Your photo', own: true, r: PHOTO[id]?.r };
      } catch {
        // A photo that is no longer on the phone is simply left out of the story.
      }
    }),
  );
// Builds the story of trip `r` (a run of the log, trips.js) and makes its photos (kept in
// IndexedDB) drawable by photoTag.
async function tlStoryBuild(r) {
  const stops = r?.stops || [];
  if (!stops.length) return null;
  const ids = stops.flatMap((s) => s.photos.map((x) => x.id));
  await tlpShow(ids);
  const me = { id: stMe(), name: 'You', color: '#c8501f', face: fcOwn() },
    now = tlNow(),
    near = (s) => CITIES.filter((c) => c.lat).sort((a, b) => stKm(s, a) - stKm(s, b))[0]?.id || '',
    byDate = {};
  for (const s of stops) {
    const city = s.city || near(s);
    // A stop you are still at runs to now (or five minutes, if you only just arrived).
    const out = s.out || tlT(Math.max(stMins(s.in) + 5, s.date === tlToday() ? stMins(now) : 0));
    (byDate[s.date] ||= []).push({
      uid: s.uid,
      ...(s.place
        ? { place: s.place }
        : { name: s.name, area: s.area, lat: s.lat, lon: s.lon, osm: s.osm, local: s.local }),
      city,
      in: s.in,
      out: tlTime(out) || '23:59',
      // Nobody said when they left: the hour after arriving is a guess, never told as a fact.
      est: s.est || (!s.out && s.date < tlToday()),
      by: me.id,
      note: s.note,
      photos: s.photos
        .filter((x) => PHOTO[x.id])
        .map((x) => ({ id: x.id, by: me.id, caption: x.caption })),
    });
  }
  const dates = Object.keys(byDate).sort(),
    cityIds = [...new Set(dates.flatMap((d) => byDate[d].map((s) => s.city)).filter(validCity))],
    names = (list) =>
      list.length < 4
        ? listNames(list)
        : `${list.slice(0, 2).join(', ')} and ${list.length - 2} more`,
    firstPhoto = ids.find((id) => PHOTO[id]),
    firstPlace = stops.find((s) => s.place)?.place;
  const id = `${TL_STORY}-${r.from}`;
  return (STORIES[id] = wuApply(
    {
      local: true,
      title: cityIds.length ? names(cityIds.map((id) => shortName(C[id]))) : 'Your trip',
      blurb: 'Logged as it happened',
      cover: firstPhoto || firstPlace || '',
      country: [...new Set(cityIds.map((id) => C[id].country))].join(' and '),
      travellers: [me],
      audience: 'travellers',
      viewers: [],
      days: dates.map((d) => ({
        date: d,
        city: [...new Set(byDate[d].map((s) => C[s.city]?.name).filter(Boolean))].join(' and '),
        title: names(byDate[d].map((s) => (s.place ? P[s.place].name : s.name))),
        stops: byDate[d],
      })),
    },
    id,
  ));
}
// `arg` is a day of the trip to show, "next" for the one still to come, or "" for the latest.
function renderMyStory(arg = '') {
  headerActive('trip');
  const runs = tpRuns(),
    r = arg === 'next' ? null : arg ? runs.find((x) => x.from <= arg && arg <= x.to) : runs.at(-1);
  // One address per trip: the day it starts. A trip no longer there gives way to the latest.
  if (r && arg !== r.from) return location.replace(`#/story/${TL_STORY}-${r.from}`);
  if (!r && arg && arg !== 'next') return location.replace(`#/story/${TL_STORY}`);
  if (!r) {
    // Still to come: the plan's trip, or a new one. Once something is logged it has a story.
    const trip = tpPlanHome(runs)?.alone ? tpPlanTrip() : tpPhoneNow();
    if (trip.run) return location.replace(trip.story);
    tpRemember(trip, 'story');
    // Before the planned trip begins there is nothing to log yet: say when, and lead back to the
    // plan, not to a log that is months early.
    const d = typeof rdDates === 'function' && rdDates(),
      early = d && d.today < d.first && tpPlanHome(runs)?.alone;
    $('#app').innerHTML = early
      ? `<div class="wrap">${tpBarHtml(trip, 'story')}<section class="empty">${icon('pin')}<h1>Your story starts ${esc(stDate(d.first, { weekday: 'short', day: 'numeric', month: 'short' }))}</h1><p class="muted">Each place you log on the trip lands here, on a map.</p><a class="btn" href="#/trip">${icon('calendar')} Back to the plan</a></section>${tpExampleHtml()}</div>`
      : `<div class="wrap">${tpBarHtml(trip, 'story')}<section class="empty">${icon('pin')}<h1>Nothing logged yet</h1><p class="muted">Tap "I'm here" as you go. Your story builds itself.</p><a class="btn" href="${esc(trip.log)}">Log the trip</a></section>${tpExampleHtml()}</div>`;
    return;
  }
  $('#app').innerHTML = loadingPage();
  const at = location.hash;
  tlStoryBuild(r).then(
    (st) => location.hash === at && st && renderStory(`${TL_STORY}-${r.from}`),
    () => location.hash === at && ($('#app').innerHTML = loadFailed()),
  );
}
const tlStoryDoor = () =>
  !TL.log.stops.length
    ? ''
    : TL.shared
      ? `<a class="lg-try tl-storydoor" href="#/story/t-${TL.shared}">${icon('route')}<span><strong>See it as a story</strong><small>The route, the time at each place and everyone’s photos, built from the group’s log. Only the travellers can see it.</small></span>${icon('arrow')}</a>`
      : `<a class="lg-try tl-storydoor" href="${esc(tpRunOn(TL.day)?.story || `#/story/${TL_STORY}`)}">${icon('route')}<span><strong>See it as a story</strong><small>The route, the time at each place and your photos, built from this log. Only you can see it.</small></span>${icon('arrow')}</a>`;
