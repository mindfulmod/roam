function toggleSave(id, quiet = false) {
  if (!validPlace(id)) return;
  const had = saved(id);
  S.saved = had ? S.saved.filter((x) => x !== id) : [...S.saved, id];
  persist();
  $$(`[data-action="save"][data-id="${id}"]`).forEach((b) => {
    b.classList.toggle('saved', !had);
    b.classList.toggle('pop', !had);
    b.innerHTML =
      icon('heart') + (b.classList.contains('savewide') ? (had ? ' Save' : ' Saved') : '');
    b.setAttribute('aria-label', (had ? 'Save ' : 'Unsave ') + P[id].name);
    if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', String(!had));
    b.title = had ? 'Save place' : 'Saved';
  });
  if (!quiet) {
    const cid = P[id].cityId;
    if (had) toast('Removed from Saved.', { label: 'Undo', run: () => toggleSave(id, true) });
    else {
      navigator.vibrate?.(10);
      // On a trip with friends, the place can go to the group's plan as an idea (plan.js).
      const group = plSaveToast(id, () => toggleSave(id, true));
      if (group) toast(...group);
      else if (inTrip(cid)) toast('Saved.', { label: 'Undo', run: () => toggleSave(id, true) });
      else
        toast(`Saved. Add ${C[cid].name} to your trip?`, {
          label: `Add ${C[cid].name}`,
          run: () => toggleTrip(cid),
        });
    }
  }
  if (location.hash.startsWith('#/saved')) renderSaved();
  else if (location.hash.startsWith('#/trip')) rerenderTrip();
  else if (location.hash.startsWith('#/city') && cityFilter === 'saved') refreshCityResults();
  qpRefresh(false);
  if (map) {
    if (mapKind === 'saved') renderMapPins(false);
    else markPin(id, 'selected', saved(id));
  }
}
function saveTopFive(cid) {
  const add = topFive(cid).filter((p) => !saved(p.id));
  if (!add.length) return;
  S.saved = [...S.saved, ...add.map((p) => p.id)];
  persist();
  add.forEach((p) =>
    $$(`[data-action="save"][data-id="${p.id}"]`).forEach((b) => b.classList.add('saved')),
  );
  if (location.hash.startsWith('#/saved')) renderSaved();
  else if (location.hash.startsWith('#/trip')) rerenderTrip();
  else if ($('.topfive')) $('.topfive').outerHTML = cityTopFive(C[cid]);
  toast(`Saved ${add.length} place${add.length === 1 ? '' : 's'} in ${C[cid].name}.`, {
    label: 'Undo',
    run: () => {
      S.saved = S.saved.filter((x) => !add.some((p) => p.id === x));
      persist();
      route();
    },
  });
}
// What a plan is made of beside its cities: it leaves with the last of them, or the next trip would
// begin with this one's ship.
const TRIP_KINDS = ['ski', 'wed', 'cruise', 'van', 'walks'];
function toggleTrip(id, quiet = false) {
  if (!validCity(id)) return;
  const had = inTrip(id),
    at = S.trip.indexOf(id),
    // The last city out ends the plan: it lets go of a trip with friends, and of its dates too
    // once the trip is over, so the next plan does not take them on (trips.js). Undo brings both.
    was =
      had && S.trip.length === 1
        ? {
            with: S.with,
            startDate: S.startDate,
            ...Object.fromEntries(TRIP_KINDS.map((k) => [k, S[k]])),
          }
        : null,
    over = was && tpOfPlan()?.now === 'story';
  // On the trip, where you have been stays (src/longtrip.js).
  if (had && S.trip.length > 1 && ltHeld(id)) return;
  const firm = S.firm,
    // On a long route a new city goes where it is least out of the way.
    spot = had ? 0 : (ltSpot(id) ?? S.trip.length),
    between = !had && spot < S.trip.length;
  if (had && firm === id) S.firm = S.trip[at - 1] || '';
  S.trip = had
    ? S.trip.filter((x) => x !== id)
    : [...S.trip.slice(0, spot), id, ...S.trip.slice(spot)];
  if (was) {
    const none = planEmpty(S);
    Object.assign(S, { with: '', startDate: over ? '' : S.startDate });
    for (const k of TRIP_KINDS) S[k] = none[k];
  }
  if (!S.days[id]) S.days[id] = C[id].days;
  // The first city added from Help me choose keeps the answers given there: its length and month.
  if (!had && S.trip.length === 1 && location.hash.startsWith('#/choose') && chooseAnswered()) {
    S.days[id] = Math.min(DAYS_MAX, B().days);
    if (!S.checklist.includes('pl-days')) S.checklist.push('pl-days');
    if (!S.startDate) psCarryMonth();
    // "With parents": the plan starts with gentle days (src/gentle.js).
    if (B().ideas.includes('parents')) gnSet(true);
    if (B().ideas.includes('chair')) whSet(true);
  }
  persist();
  $$(`[data-action="trip-toggle"][data-id="${id}"]`).forEach((b) => {
    if (b.closest('.reorder')) return;
    const sm = b.classList.contains('addcity');
    b.classList.toggle('saved', !had);
    b.innerHTML =
      icon(had ? 'plus' : 'check') +
      (sm ? '<span class="ac-w" aria-hidden="true">Trip</span>' : tripLabel(id, b.dataset.short));
    b.setAttribute(
      'aria-label',
      `${had ? 'Add' : 'Remove'} ${C[id].name} ${had ? 'to' : 'from'} trip`,
    );
  });
  if (location.hash.startsWith('#/trip')) rerenderTrip();
  else if (location.hash.startsWith('#/saved')) renderSaved();
  // In the city picker, the list re-sorts around the trip as it grows.
  const pick = $('#choose-city-list');
  if (pick) pick.innerHTML = chooseCityList($('#choose-city-search')?.value || '');
  const fin = $('#pick-finish');
  if (fin) ((fin.innerHTML = pickFinish()), (fin.hidden = !S.trip.length));
  if (quiet) return;
  if (had)
    toast(`${C[id].name} removed from your trip.`, {
      label: 'Undo',
      run: () => {
        if (inTrip(id)) return;
        S.trip.splice(Math.min(at, S.trip.length), 0, id);
        if (was && S.trip.length === 1) Object.assign(S, was);
        S.firm = firm;
        persist();
        route();
      },
    });
  else if (between) ltAdded(id);
  // The first city makes a trip: the way to it comes before anything else.
  else if (S.trip.length === 1 && !$('#pick-finish') && !location.hash.startsWith('#/trip'))
    toast(`${C[id].name} added to your trip.`, {
      label: 'See my trip',
      run: () => (location.hash = '#/trip'),
    });
  else if (topFive(id).some((p) => !saved(p.id)))
    toast(`${C[id].name} added to your trip.`, {
      label: 'Save the top 5',
      run: () => saveTopFive(id),
    });
  else toast(`${C[id].name} added to your trip.`);
}
function hav(a, b) {
  const r = Math.PI / 180,
    dl = (b.lat - a.lat) * r,
    dn = (b.lon - a.lon) * r;
  const x =
    Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(Math.max(0, 1 - x)));
}
function routeDist(ids) {
  return ids.slice(1).reduce((s, id, i) => s + hav(C[ids[i]], C[id]), 0);
}
// The shortest way through the trip's cities, the first `keep` left as they are. Returns the order as
// it was when no shorter one is found.
function bestOrder(ids, keep = 1) {
  if (ids.length < keep + 2) return [...ids];
  const left = ids.slice(keep),
    out = ids.slice(0, keep);
  while (left.length) {
    left.sort((a, b) => hav(C[out.at(-1)], C[a]) - hav(C[out.at(-1)], C[b]));
    out.push(left.shift());
  }
  let changed = true,
    rounds = 0;
  while (changed && rounds++ < 20) {
    changed = false;
    for (let i = keep; i < out.length - 1; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const cand = [...out.slice(0, i), ...out.slice(i, j + 1).reverse(), ...out.slice(j + 1)];
        if (routeDist(cand) < routeDist(out) - 0.1) {
          out.splice(0, out.length, ...cand);
          changed = true;
        }
      }
    }
  }
  return routeDist(out) > routeDist(ids) ? [...ids] : out;
}
function optimizeRoute() {
  if (S.trip.length < 3) {
    toast('Add at least three destinations to compare the order.');
    return;
  }
  const stuck = ltStuck() || 0;
  S.trip = bestOrder(S.trip, Math.max(1, stuck));
  persist();
  renderTrip();
  toast(
    stuck > 1
      ? 'Suggested order updated. Where you have been stays as it was.'
      : 'Suggested order updated. First city kept fixed; check actual transport links.',
  );
}
const nightKey = (a, b) => `${a.id}>${b.id}`;
// The move between two cities by night: leave in the evening of the travel day, arrive the next
// morning, one night in no hotel. Picked by the traveller where there is a choice (S.nights), or
// the only way there is, where the cities' own words start with it ("Overnight ferries").
function nightRide(a, b) {
  if (czHop(a, b)) return null;
  const pick = nightOn(a, b) && !nightOff(a, b) && COSTS.nights[nightKey(a, b)];
  if (pick) return { line: pick.line, minutes: pick.min, pick };
  const l = legKnown(a, b);
  return nightOnly(l) ? { line: `Night ${l.mode.toLowerCase()}`, minutes: l.minutes } : null;
}
// The cities' own words start with the night: there is no going by day to choose.
const nightOnly = (l) =>
  Boolean(
    l && l.minutes >= 420 && /^overnight\b/i.test(l.note || '') && !/flight|plane/i.test(l.mode),
  );
// Wanted by night, whether or not the train goes on that date.
const nightOn = (a, b) => {
  const key = nightKey(a, b);
  return Boolean(COSTS.nights?.[key] && (S.nights.includes(key) || nightOnly(legKnown(a, b))));
};
// Why the night train doesn't go on the evening of this move, or '' when it does or there is no
// date yet. Some go three nights a week, some stop for months of track work. An evening ticket of
// your own for that day knows better.
function nightOff(a, b) {
  const n = COSTS.nights?.[nightKey(a, b)],
    i = S.trip.indexOf(b.id);
  if (!n || !(n.days || n.off) || i < 1 || S.trip[i - 1] !== a.id) return '';
  const d = cityArrivalDate(b.id);
  if (!d) return '';
  d.setDate(d.getDate() - 1);
  const iso = isoDate(d),
    gap = n.off?.find(([from, to]) => iso >= from && iso <= to);
  if (!gap && (!n.days || n.days.includes(d.getDay()))) return '';
  if (typeof tkAt === 'function' && tkAt('train', iso) >= '17:00') return '';
  return gap ? `Not running until ${nightDay(gap[1])}` : `Not that night: ${nightDays(n.days)}`;
}
const nightDay = (iso) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + 1);
  return `${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
};
const NIGHT_WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// "every night but Sat", "Mon, Wed and Fri only".
function nightDays(days) {
  const out = NIGHT_WD.filter((_, i) => !days.includes(i));
  if (out.length === 1) return `every night but ${out[0]}`;
  const on = [1, 2, 3, 4, 5, 6, 0].filter((i) => days.includes(i)).map((i) => NIGHT_WD[i]);
  return `${on.slice(0, -1).join(', ')} and ${on.at(-1)} only`;
}
const legKnown = (a, b) =>
  a.connections?.find((x) => x.to === b.id) || b.connections?.find((x) => x.to === a.id);
// An island is not a train ride away: by boat, by air or either (COSTS.cities isle).
function legIsle(a, b) {
  const by = [a, b].map((c) => COSTS.cities[c.id]?.isle);
  return by.includes('air')
    ? 'Flight'
    : by.includes('both')
      ? 'Ferry or flight'
      : by.includes('boat')
        ? 'Boat, with a bus or train'
        : '';
}
// Where people go by bus because hardly a train runs.
const BUS_LANDS = new Set(
  'Argentina Bolivia Brazil Chile Colombia Ecuador Paraguay Peru Uruguay Belize Guatemala Honduras Mexico Nicaragua Panama'
    .split(' ')
    .concat('Costa Rica'),
);
function leg(a, b) {
  // The cruise is the way there (src/cruise.js).
  if (czHop(a, b))
    return {
      mode: `Cruise to ${czPort(S.cruise.end).n}`,
      minutes: null,
      note: '',
      known: true,
      distance: hav(a, b),
      ship: true,
    };
  const known = legKnown(a, b),
    night = nightRide(a, b),
    // New Zealand's roads and its ferry (src/van.js).
    road = !night && vnLeg(a, b, known);
  if (road) return road;
  const d = hav(a, b);
  if (night?.pick)
    return { mode: night.line, minutes: night.minutes, note: '', known: true, distance: d, night };
  if (known)
    return {
      mode: night?.line || known.mode,
      minutes: known.minutes,
      note: known.note,
      known: true,
      distance: d,
      night,
    };
  return {
    mode:
      d > 850 || a.region !== b.region
        ? 'Flight or connection'
        : legIsle(a, b) ||
          (BUS_LANDS.has(a.country) && BUS_LANDS.has(b.country) ? 'Bus' : 'Train or bus'),
    minutes: null,
    note: 'We have no ride stored between these two yet.',
    known: false,
    distance: d,
  };
}
function durationLabel(m) {
  if (!m || !Number.isFinite(Number(m))) return '';
  return m >= 60
    ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + Math.round(m % 60) + ' min' : ''}`
    : `${Math.round(m)} min`;
}
function transferDays() {
  return Math.max(0, S.trip.length - 1) + (tripBack() ? 2 : 0);
}
function totalDays() {
  return S.trip.reduce((s, id) => s + (S.days[id] || C[id].days), 0);
}
function timeRank(p) {
  // With a baby the evening is bedtime: a place that is open by day is seen after the nap.
  return kdAfterNap(p) ? 3 : timeRankOf(p);
}
// Best late in the day, but there by day too: the lights at Tivoli wait for another year.
const kdAfterNap = (p) => S.kids === 'baby' && !p.night && timeRankOf(p) >= 4 && !kdBedtime(p);
// Only an evening: a jazz club, a show, a long dinner.
const kdBedtime = (p) => {
  const on = placeParts(p);
  return (
    Boolean(on) && on[3] && !on[0] && !on[1] && !on[2] && (p.roof === 'in' || p.kind !== 'see')
  );
};
function timeRankOf(p) {
  // Busy sights go when they are calmest (data/crowd.json, src/crowd.js).
  const cr = crRank(p);
  if (cr != null) return cr;
  const t = (p.bestTime || '').toLowerCase().split(';')[0];
  if (/before departure|buy.*before|prepare|supplies/.test(t)) return -1;
  if (
    /breakfast|sunrise|dawn|early morning|opening|early start|first (entry|ferry)|early (in the|departure|organised|arrival)/.test(
      t,
    )
  )
    return 0;
  // A whole day out, or a slot you book: the day starts with it.
  if (/morning|full day|entry window|reserved slot/.test(t)) return 1;
  if (/lunch|midday/.test(t)) return 2;
  if (/sunset|late afternoon/.test(t)) return 4;
  if (/evening|night|dusk|dinner|after dark/.test(t)) return 5;
  if (/afternoon/.test(t)) return 3;
  return 2;
}
function plannedHours(items) {
  return (
    items.reduce((n, p) => n + p.duration, 0) +
    items.slice(1).reduce((n, p, i) => {
      const d = hav(items[i], p);
      return n + Math.max(0.2, d < 2 ? d / 4 : 0.35 + d / 22);
    }, 0)
  );
}
// Kids along (Trip settings, src/kids.js): hours off each day and the line above the days.
const KD_HOURS = { '': 0, baby: 2, small: 2, big: 1, teen: 0 };
// Older kids and teenagers (src/teens.js): one quiet sight a day, a museum, a church or a palace. What
// teenagers like (data/kids.json teens, or by kind in the build) is never counted as one.
const tnLikes = (p) => Boolean(C[p.cityId]?.kids?.teens?.includes(p.id));
const TN_QUIET = new Set(['History', 'Art', 'Architecture', 'Spiritual']);
const tnQuiet = (p) =>
  p.kind === 'see' &&
  p.roof !== 'out' &&
  !tnLikes(p) &&
  (/museum|galler|cathedral|basilica/i.test(p.name) ||
    Boolean(p.experienceTypes?.length && p.experienceTypes.every((t) => TN_QUIET.has(t))));
const tnMuseums = (items) =>
  (S.kids === 'big' || S.kids === 'teen') && items.filter(tnQuiet).length > 1;
// Little ones who nap.
const kdNaps = () => S.kids === 'baby' || S.kids === 'small';
const KD_SET = [
  ['', 'No'],
  ['baby', 'A baby, under 2'],
  ['small', '2 to 5'],
  ['big', '6 to 12'],
  ['teen', '13 to 17'],
];
const KD_PACE = {
  baby: 'Slow days for a baby: two things at most, a nap in between, home by evening',
  small: 'Lighter days for little ones: two big things, a rest after lunch',
  big: 'Days an hour shorter, with time to run around',
  teen: 'From about 10, one museum a day at most, time to split up',
};
// A city's days: the ones set by hand or shared with the group (S.agreed, src/dayplan.js) as they
// were set, the rest filled in from what is saved and not on a set day yet.
// The days in one city. The days of Hajj or an Umrah show the rites instead (src/journey.js).
function citySchedule(c) {
  const days = tkDays(c, crOpenDays(c, cityPlan(c))),
    // The first and the last day hold what fits around the flights (src/edges.js).
    fit = feDays(c, days) || days,
    // On short days the stops follow the light (src/winter.js).
    sch = typeof wnDays === 'function' ? wnDays(c, fit) || fit : fit;
  return (
    (typeof jnSchedule === 'function' && jnSchedule(c, sch)) ||
    // Days on a ship that leaves from here (src/cruise.js).
    (typeof czSchedule === 'function' && czSchedule(c, sch)) ||
    sch
  );
}
// ---------- A ski week (src/ski.js) ----------
// What each town with lifts has in every build (COSTS.ski, from data/ski.json): the place `p` that is
// its skiing, the months `m` its lifts run, prices.
const swOf = (c) => COSTS.ski?.[c?.id] || null;
function swTime(c) {
  const m = tripMonth(c.id);
  return !m || swOf(c).m.includes(m);
}
const swHere = (c) => S.ski.on && S.trip.includes(c?.id) && Boolean(swOf(c)) && swTime(c);
// How many ski for the first time and how many don't, never more than travel: one may have dropped out.
function swWho(people = S.people) {
  const first = Math.min(S.ski.first, people);
  return { first, none: Math.min(S.ski.none, people - first) };
}
// Its ski days, by number: all but the one you land and the one you leave, with an easy day after
// three, so a beginner's three lessons run on and tired legs get a rest. None while you work, nor on the day of a wedding
// (src/bigday.js) or the slow one after it.
function swNums(c, total = S.days[c.id] || c.days) {
  if (!swHere(c)) return [];
  const mine = S.ski.days[c.id];
  if (mine) return mine.filter((n) => n <= total);
  const from = c.id === S.trip[0] && total > 1 ? 2 : 1,
    to = c.id === S.trip.at(-1) && !tripBack() && total > 2 ? total - 1 : total,
    all = Array.from({ length: to - from + 1 }, (_, i) => from + i),
    wed = swWed(c);
  return (all.length < 5 ? all : all.filter((_, i) => i % 4 !== 3)).filter(
    (n) =>
      !wed.includes(n) && (!S.work.on || !S.startDate || !bzOn(tpShift(tkFirstDay(c.id), n - 1))),
  );
}
// The numbers of the wedding's day and the one after it, in this city's stay.
function swWed(c) {
  if (!S.wed.on || !S.wed.day || !S.startDate) return [];
  const n = tpDays(tkFirstDay(c.id), S.wed.day) + 1;
  return [n, n + 1];
}
// The other days of the stay that have a shape of their own: the one you get in, kept for keys, passes
// and boots, and the easy one, together on snow without skis. Day number -> 'in' or 'easy'.
function swRest(c, ski, set) {
  const out = new Map(),
    total = S.days[c.id] || c.days,
    wed = swWed(c),
    easy =
      ski.length > 2 &&
      ski.find((n) => n > 1 && n + 1 < total && !ski.includes(n + 1) && !wed.includes(n + 1));
  if (c.id === S.trip[0] && ski.length && !ski.includes(1) && !set[1]) out.set(1, 'in');
  if (easy && c.ski?.easy && !set[easy + 1] && !hasSaved(c)) out.set(easy + 1, 'easy');
  return out;
}
// One day of them; on a ski day the mountain, then something for the evening, a new one each time.
function swBin(c, i, kind = true) {
  const ids = kind === 'in' ? [] : kind === 'easy' ? c.ski.easy : [swOf(c).p, c.ski?.eve?.[i]],
    items = ids.map((id) => P[id]).filter((p) => p);
  return {
    items,
    hours: plannedHours(items),
    excursion: false,
    label: '',
    note: kind === 'in' ? 'Get in, pick up passes and skis, and sleep early.' : '',
    ski: kind,
  };
}
function cityPlan(c) {
  const set = S.agreed[c.id] || {},
    total = S.days[c.id] || c.days,
    ski = swNums(c).filter((n) => !set[n]),
    rested = swRest(c, ski, set);
  if (!S.agreed[c.id] && !swHere(c)) return cityAuto(c, total);
  // A place this version doesn't know (a friend's is newer) is left out, also before that is checked.
  const on = (n) => (set[n] || []).filter(([id]) => P[id] && (S.with || !hasSaved(c) || saved(id))),
    fixed = Array.from({ length: total }, (_, i) => i + 1).filter((n) => set[n]),
    placed = new Set([
      ...fixed.flatMap((n) => on(n).map(([id]) => id)),
      // What the ski days take is not offered again on an easy one.
      ...(swHere(c)
        ? [
            swOf(c).p,
            ...(c.ski?.eve || []).slice(0, ski.length),
            ...(c.ski?.off || []).filter((id) => !saved(id)),
            ...(c.ski?.easy || []).filter((id) => !saved(id)),
          ]
        : []),
    ]),
    auto = cityAuto(c, total - fixed.length - ski.length - rested.size, placed),
    rest = [...auto.bins];
  return {
    ...auto,
    unplaced: auto.manual || !S.agreed[c.id] ? auto.unplaced : [],
    bins: Array.from({ length: total }, (_, i) => {
      if (ski.includes(i + 1)) return swBin(c, ski.indexOf(i + 1));
      if (rested.has(i + 1)) return swBin(c, 0, rested.get(i + 1));
      if (!set[i + 1]) return rest.shift();
      const stops = on(i + 1),
        items = stops.map(([id]) => P[id]);
      return {
        items,
        at: Object.fromEntries(stops.filter(([, at]) => at)),
        hours: plannedHours(items),
        excursion: items.some((p) => p.excursion || p.duration >= 6 || hav(c, p) > 40),
        label: '',
        note: '',
        agreed: true,
      };
    }),
  };
}
const hasSaved = (c) => c.items.some((p) => saved(p.id) && !fwIs(P[p.id]));
// ---------- A day at a theme park (src/parks.js) ----------
// Ticket prices are in every build (COSTS.parks, from data/parks.json): city -> park -> [low, high].
const fwIs = (p) => Boolean(p && COSTS.parks?.[p.cityId]?.[p.id]);
// The parks on the days of a stop of the trip.
const fwOn = (c) =>
  COSTS.parks?.[c.id] && S.trip.includes(c.id)
    ? [...new Set(cityPlan(c).bins.flatMap((b) => b.items))].filter(fwIs)
    : [];
// A saved park with no day yet: the best day for it, by number. Not the day you land or leave, and
// Tuesday to Thursday when there is one, when lines are shortest.
function fwBest(c, days) {
  const all = Array.from({ length: days }, (_, i) => i + 1),
    mid = all.filter((n) => n > 1 && n < days),
    from = mid.length ? mid : all.slice(-1),
    calm = (n) => {
      const w = S.startDate
        ? new Date(tpShift(tkFirstDay(c.id), n - 1) + 'T12:00:00Z').getUTCDay()
        : 0;
      return w > 1 && w < 5 ? 0 : w === 0 || w === 6 ? 2 : 1;
    };
  return S.startDate ? from.sort((a, b) => calm(a) - calm(b) || a - b)[0] : from[0];
}
// Whether a sight out of town can take the place of a day in it: there and back in a day, a sight
// people come for, and in its season (skiing in July is not). `any`: a lesser or farther one will do.
function worthTrip(c, p, any = false) {
  if (p.duration > 12 || (!any && (p.kind !== 'see' || p.priority > 1 || hav(c, p) > 160)))
    return false;
  const [a, b] = [
      ...(p.bestTime || '').matchAll(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/g),
    ].map((x) => MONTHS.indexOf(x[1]) + 1),
    when = cityArrivalDate(c.id),
    m = when ? when.getMonth() + 1 : c.bestMonths?.[0];
  if (a && !b && m) return m === a; // "early May"
  return !a || !b || !m || (a <= b ? m >= a && m <= b : m >= a || m <= b);
}
// The places a scenic drive to the next or the last city passes (data/roads.json).
function drivenPast(c) {
  const i = S.trip.indexOf(c.id),
    beside = i < 0 ? [] : [S.trip[i - 1], S.trip[i + 1]];
  return new Set(beside.flatMap((id) => c.onWay?.[id] || []));
}
// One drawing of the Trip page asks for the same days dozens of times (every Ready to go row, the
// packing list, the days themselves). While it draws, each city's are worked out once.
let dayMemo = null;
function cityAuto(c, days, skip = new Set()) {
  if (!dayMemo) return cityAutoNow(c, days, skip);
  // Save up tries other dates and days while drawing, so those are part of what was asked.
  const key = JSON.stringify([c.id, days, [...skip], S.startDate, S.trip, S.days, S.back]);
  if (!dayMemo.has(key)) dayMemo.set(key, cityAutoNow(c, days, skip));
  const sch = dayMemo.get(key);
  return { ...sch, bins: sch.bins.map((b) => ({ ...b, items: [...b.items] })) };
}
function cityAutoNow(c, days, skip) {
  // For you, or for a friend on the trip who told the group (src/tells.js).
  const gentle = gnAlong(),
    stepFree = whAlong();
  const // Kids along: little ones get two big things and a rest (naps); older kids an hour less.
    // Older parents or slower walkers (src/gentle.js): two things and two hours less, like naps.
    cap = Math.max(
      4,
      (S.pace === 'relaxed' ? 5 : S.pace === 'full' ? 9 : 7) -
        Math.max(KD_HOURS[S.kids], gentle ? 2 : 0),
    ),
    maxStops = Math.min(
      S.pace === 'relaxed' ? 2 : S.pace === 'full' ? 4 : 3,
      kdNaps() || gentle ? 2 : 9,
    );
  // One real climb a day is plenty for older legs (data/legs.json): the castle or the steep quarter.
  const climb = (p) => p.legs?.[0] === 2,
    steep = (items) => (gentle && items.filter(climb).length > 1) || tnMuseums(items),
    tooMuch = (p, items) => (tnMuseums(items) ? tnQuiet(p) : climb(p)),
    // What teenagers like stands beside the sights nobody leaves out.
    rankOf = (p) => (S.kids === 'teen' && tnLikes(p) ? 1 : p.priority);
  let chosen = c.items.map((p) => P[p.id]).filter((p) => saved(p.id));
  // A saved park is one day's plan, not the start of a list of your own.
  const manual = chosen.some((p) => !fwIs(p)),
    fair = chosen.filter(fwIs);
  // A place shut for works while you are there (13-works.js) is never offered, only kept if saved.
  if (!manual)
    chosen = c.items
      .map((p) => P[p.id])
      // A starred dinner is yours to choose: it costs a day's money and has to be booked.
      // So is a balloon at dawn. On safari the camp feeds you, and river crossings have their months.
      .filter(
        (p) =>
          !wkShutStay(p) &&
          p.michelin?.distinction !== 'stars' &&
          !p.treat &&
          !(c.safari && p.kind === 'eat') &&
          srInSeason(p),
      )
      // With a wheelchair along, no sight that can only be reached by steps (src/chair.js).
      .filter((p) => !stepFree || whLevel(p) !== 0)
      // Nor a food stop known for what someone on the food card can't have (src/foodfit.js).
      .filter((p) => !fdSkip(p))
      // With a baby, no place that only lives after bedtime, nor a long lunch booked weeks ahead.
      .filter((p) => S.kids !== 'baby' || !(kdBedtime(p) || (p.kind === 'eat' && rdMust(p))))
      .sort((a, b) => a.priority - b.priority);
  if (!manual) chosen.push(...fair.filter((p) => !chosen.includes(p)));
  // What the drive to or from here takes in (the Icefields Parkway between Banff and Jasper) is seen
  // on that day, not from town and back.
  const passed = drivenPast(c);
  chosen = chosen.filter((p) => !skip.has(p.id) && !passed.has(p.id));
  // Northern lights are an evening beside a day's stops, never a day of their own, and only looked
  // for from September to March (data/winter.json).
  const month = S.startDate ? tripMonth(c.id) : 0,
    nights = chosen.filter((p) => p.night && (manual || !month || month >= 9 || month <= 3));
  chosen = chosen.filter((p) => !p.night);
  const wanted = new Set(chosen.map((p) => p.id));
  const byTime = (items) => [...items].sort((a, b) => timeRank(a) - timeRank(b));
  let groups = [];
  if (c.dayClusters?.length) {
    groups = c.dayClusters
      .map((g) => ({
        ...g,
        curated: true,
        items: g.items.filter((id) => wanted.has(id)).map((id) => P[id]),
      }))
      .filter((g) => g.items.length);
    const grouped = new Set(groups.flatMap((g) => g.items.map((p) => p.id)));
    for (const p of chosen.filter((p) => !grouped.has(p.id)))
      groups.push({
        label: p.area,
        items: [p],
        days: p.duration > 16 ? Math.ceil(p.duration / 12) : 1,
        note: '',
      });
  } else {
    const local = chosen.filter((p) => !p.excursion && p.duration < 6 && hav(c, p) < 40);
    // A day starts from the best sight left, in the editors' order, and takes in what is close by;
    // a sight people come for is worth a longer walk than a snack next door. So a short stay in
    // Florence has the Uffizi and the Duomo in it before a market.
    const nth = new Map(c.items.map((p, i) => [p.id, i])),
      sight = (p) => (p.kind === 'see' ? 0 : 1);
    let left = [...local];
    while (left.length) {
      left.sort(
        (a, b) => sight(a) - sight(b) || rankOf(a) - rankOf(b) || nth.get(a.id) - nth.get(b.id),
      );
      let items = [left.shift()];
      while (items.length < maxStops && left.length) {
        const prev = items.at(-1),
          far = (p) => hav(prev, p) + (rankOf(p) - 1) * 1.2 + sight(p) * 0.6;
        left.sort((a, b) => far(a) - far(b));
        const j = left.findIndex(
          (p) =>
            hav(prev, p) < 5 &&
            plannedHours(byTime([...items, p])) <= cap &&
            !steep([...items, p]) &&
            // Two lunches are one too many; a lunch and a dinner are fine.
            !(
              p.kind === 'eat' &&
              items.some((x) => x.kind === 'eat' && Math.max(timeRank(x), timeRank(p)) < 4)
            ),
        );
        if (j < 0) break;
        items = byTime([...items, left.splice(j, 1)[0]]);
      }
      groups.push({
        label: [...new Set(items.map((p) => p.area))].join(' / '),
        items,
        days: 1,
        note: '',
      });
    }
    // Landing after a big time jump: the lightest of these days goes first, not the Colosseum.
    if (c.id === S.trip[0] && jlEase()) {
      const load = (g) =>
          plannedHours(g.items) +
          (g.items.some((p) => RD_MUST.has(p.reservation)) ? 9 : 0) +
          // Nor out at the edge of town.
          (hav(c, g.items[0]) > 8 ? 5 : 0),
        near = groups.slice(0, days),
        // A day with something to see, not two meals.
        seen = near.filter((g) => g.items.some((p) => !sight(p))),
        light = (seen.length ? seen : near).sort((a, b) => load(a) - load(b))[0];
      if (light) groups = [light, ...groups.filter((g) => g !== light)];
    }
    for (const p of chosen.filter((p) => !local.includes(p)))
      groups.push({
        label: p.area,
        items: [p],
        days: p.duration > 16 ? Math.ceil(p.duration / 12) : 1,
        note:
          p.duration > 16
            ? 'Reserve consecutive days and an overnight stay.'
            : 'Dedicate this day to the excursion and confirm access/transport.',
      });
    // A sight out of town that people come for (Lake Louise from Banff) goes before a lesser day in
    // town, for up to half the days; the rest of those come after town's sights, and a day of only
    // meals goes last. The day you arrive stays in town.
    const [first, ...rest] = groups,
      rank = (p) => rankOf(p) * 500 + nth.get(p.id),
      best = (g) => Math.min(...g.items.map((p) => (sight(p) ? 9e3 : rank(p)))),
      away = (g) => !local.includes(g.items[0]),
      trips = rest
        // Two days in Brussels are for Brussels: the shorter the stay, the higher it has to stand.
        .filter((g) => away(g) && nth.get(g.items[0].id) < days * 2 && worthTrip(c, g.items[0]))
        .sort((a, b) => best(a) - best(b))
        .slice(0, Math.floor(days / 2)),
      at = (g) =>
        best(g) + (!away(g) || trips.includes(g) ? 0 : worthTrip(c, g.items[0], true) ? 2e3 : 2e4);
    if (first) groups = [first, ...rest.sort((a, b) => at(a) - at(b))];
  }
  for (const p of fair) {
    const i = groups.findIndex((g) => g.items.includes(p));
    if (i < 0) continue;
    const g = groups[i],
      rest = g.items.filter((x) => x !== p);
    if (rest.length) groups[i] = { ...g, items: rest };
    else groups.splice(i, 1);
    groups.splice(fwBest(c, days) - 1, 0, { label: p.area, items: [p], days: 1, note: '' });
  }
  const bins = [],
    used = new Set();
  function addDay(g, items, extra = {}) {
    // A day past your pace keeps its most-loved stops; the rest wait as extras, there if you
    // have the energy and never counted against the day.
    let extras = [];
    // The trip's very first day after a big time jump (src/jetlag.js): two stops, about 4 h.
    const easy = !bins.length && c.id === S.trip[0] && !extra.blockDays && jlEase(),
      most = easy ? Math.min(2, maxStops) : maxStops,
      hrs = easy ? Math.min(4, cap) : cap;
    if (!extra.blockDays && items.length > 1) {
      const keep = [...items];
      // Booked slots stay, then sights, food and shops, then the editors' order.
      const weight = (p) =>
        (RD_MUST.has(p.reservation) ? 0 : { see: 1, eat: 2, shop: 3 }[p.kind] || 2) * 10 +
        (p.priority || 9);
      const worst = [...items].sort((a, b) => weight(b) - weight(a));
      while (keep.length > 1 && (keep.length > most || plannedHours(keep) > hrs || steep(keep))) {
        const drop = worst.splice(steep(keep) ? worst.findIndex((p) => tooMuch(p, keep)) : 0, 1)[0];
        keep.splice(keep.indexOf(drop), 1);
        extras.push(drop);
      }
      extras = items.filter((p) => extras.includes(p));
      items = keep;
      extras.forEach((p) => used.add(p.id));
    }
    const hours = plannedHours(items);
    // A curated park group is an editorial day, not a bag of independent outings.
    // Keep its order. Surface a pace warning instead of secretly splitting it.
    const paceWarning = items.length > 1 && (items.length > maxStops || hours > cap);
    const note = [
      g.note || '',
      paceWarning
        ? `This recommended day is longer than your ${S.pace} pace or has more stops. Shorten the visits, omit a stop, or add time; the group is kept together to avoid repeat journeys. Summed time estimates may overlap within a park excursion.`
        : '',
    ]
      .filter(Boolean)
      .join(' ');
    items.forEach((p) => used.add(p.id));
    bins.push({
      items,
      hours,
      excursion: items.some((p) => p.excursion || p.duration >= 6 || hav(c, p) > 40),
      label: g.label,
      note,
      paceWarning,
      extras,
      curated: !!g.curated,
      easy,
      ...extra,
    });
  }
  for (const g of groups) {
    // Editors' days keep their order, except a busy sight best at opening goes first.
    let items = g.curated
      ? [...g.items].sort((a, b) => (crRank(a) === 0 ? 0 : 1) - (crRank(b) === 0 ? 0 : 1))
      : byTime(g.items);
    const blockDays = Math.max(
      g.days || 1,
      ...items.map((p) => (p.duration > 16 ? Math.ceil(p.duration / 12) : 1)),
    );
    if (blockDays > 1) {
      if (bins.length + blockDays > days) continue;
      // Yellowstone's two basin items can be shown on separate days.
      // A single Machu Picchu/Colca item represents the whole booked excursion.
      if (items.length === blockDays && items.every((p) => p.duration <= 12)) {
        items.forEach((p, k) =>
          addDay({ ...g, label: `${g.label} · day ${k + 1} of ${blockDays}` }, [p], {
            excursion: true,
            blockDays,
            blockDay: k + 1,
          }),
        );
      } else {
        addDay(
          {
            ...g,
            note: [
              g.note || '',
              `This is a ${blockDays}-day block. Item durations and excursion prices apply to the complete trip; the following days are reserved for its continuation.`,
            ]
              .filter(Boolean)
              .join(' '),
          },
          items,
          {
            hours: Math.min(
              12,
              items.reduce((h, p) => h + p.duration, 0),
            ),
            excursion: true,
            blockDays,
            blockDay: 1,
          },
        );
        for (let k = 1; k < blockDays; k++)
          bins.push({
            items: [],
            hours: 0,
            excursion: true,
            continuation: true,
            blockDays,
            blockDay: k + 1,
            label: g.label + ' · continuation',
            note: 'Continue the same excursion and return or move onward as arranged. Do not add a full city sightseeing day here.',
          });
      }
      continue;
    }
    if (g.curated) {
      if (bins.length < days) addDay(g, items);
      continue;
    }
    while (items.length && bins.length < days) {
      const chunk = [];
      while (items.length && chunk.length < maxStops) {
        const p = items[0];
        if (chunk.length && plannedHours([...chunk, p]) > cap) break;
        chunk.push(items.shift());
        if (p.duration >= 6 || p.excursion) break;
      }
      if (!chunk.length) break;
      addDay(g, chunk);
    }
  }
  while (bins.length < days)
    bins.push({ items: [], hours: 0, excursion: false, label: 'Room to explore', note: '' });
  // The first full evening, so a cloudy or called-off one leaves the rest to try again; after a day
  // in town rather than a long one out, where the first two allow it.
  for (const p of nights) {
    const from = c.id === S.trip[0] && days > 1 ? 1 : 0,
      open = bins.slice(from, from + 2),
      on = open.find((b) => !b.excursion && !b.continuation) || open[0];
    if (on) on.items = [...on.items, p];
  }
  return { bins, manual, unplaced: chosen.filter((p) => !used.has(p.id)) };
}

function dayDirections(points, stay = null) {
  // Your guide drives: no maps of ours for that.
  if (C[points[0]?.cityId]?.safari) return '';
  if (stay && points.length)
    return `<div class="day-origin">${icon('pin')} From ${esc(stay.label)}</div><div class="actions">${external(mapsDirections([stay, points[0]], 'transit'), icon('bus') + ' Ride to first stop', 'btn ghost small')}${external(mapsDirections([stay, ...points].slice(0, 5), 'walking'), icon(S.chair ? 'route' : 'walk') + (S.chair ? ' Whole day' : ' Walk it all'), 'btn ghost small')}</div>`;
  if (!points.length) return '';
  if (points.length === 1) {
    const p = points[0];
    return `<div class="actions">${external(mapsPin(p), icon('pin') + ' Open in Maps', 'btn ghost small')}${p.sourceUrls?.[0] ? external(p.sourceUrls[0], icon('external') + ' Official site', 'btn ghost small') : ''}</div><small class="muted">Check where the way in is.</small>`;
  }
  const maxLeg = points.slice(1).reduce((m, p, i) => Math.max(m, hav(points[i], p)), 0),
    mode = maxLeg > 2 ? 'driving' : 'walking',
    chunks = [];
  for (let i = 0; i < points.length - 1; i += 4) chunks.push(points.slice(i, i + 5));
  return `<div class="actions">${chunks.map((g, i) => external(mapsDirections(g, mode), icon('route') + ` Open ${chunks.length > 1 ? 'segment ' + (i + 1) : 'route'} in Maps`, 'btn ghost small')).join('')}</div><small class="muted">${mode === 'walking' ? 'Check entrances and opening hours.' : 'Compare transit in Maps. Check opening hours.'}</small>`;
}
// The day's stops. With little ones or slower walkers (src/gentle.js), a rest after lunch sits
// between the morning and the afternoon; otherwise a sit-down on a heavy day (src/legs.js).
// The line under a stop: what matters with a baby there (data/baby.json) before our own tip, and
// never "go when the lights come on".
const kdTip = (p) => (S.kids === 'baby' ? kdBabyNote(p) || (kdAfterNap(p) ? '' : p.tip) : p.tip);
function dayStopsHtml(c, day, stopHtml) {
  const items = day.items;
  if (day.excursion) return items.map(stopHtml).join('');
  const rest = typeof gnRestHtml === 'function' ? gnRestHtml(c, items, day.at) : '';
  if (rest) {
    // Out in Belém both sights come first, then the way back: no riding home and out again.
    const half = gnRestAt(c, items, day.at).after;
    return (
      items.slice(0, half).map(stopHtml).join('') + rest + items.slice(half).map(stopHtml).join('')
    );
  }
  return (
    items.map(stopHtml).join('') + (typeof ezRestHtml === 'function' ? ezRestHtml(c, items) : '')
  );
}
function buildDaysHtml() {
  let n = 1;
  const start = S.startDate ? new Date(S.startDate + 'T12:00:00') : null;
  const dayFmt = intlFmt('DateTimeFormat', 'en-GB', { day: 'numeric', month: 'short' });
  function datelabel(day) {
    if (!start) return '';
    const d = new Date(start);
    d.setDate(start.getDate() + day - 1);
    return dayFmt.format(d);
  }
  // The day's date as YYYY-MM-DD, for places shut on some weekdays (src/crowd.js).
  function isoDay(day) {
    const d = new Date(S.startDate + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + day - 1);
    return d.toISOString().slice(0, 10);
  }
  // Days fold to one line each. Day 1 starts open to show what a day holds, unless the trip is
  // more than a month off (then the days are an outline to look over) or has begun (then the
  // Today card above already says today's stops). Counted in whole dates, not by the clock.
  const today = start
      ? Math.round((new Date(tlToday() + 'T12:00:00') - start.getTime()) / 864e5) + 1
      : 0,
    openDay = !start || (today > -30 && today < 1) ? 1 : 0;
  // On the trip, the days behind you wait in one fold above today's.
  const span = totalDays() + transferDays(),
    past = today > 1 && today <= span ? today - 1 : 0;
  let html = '',
    gone = '',
    // The country is named once, over the first of its cities in each list.
    land = '',
    goneLand = '';
  // A trip of many stops folds its days by city too (src/longtrip.js), `at` the one being laid out.
  const folds = ltDayFolds();
  let at = '',
    inGone = '',
    inHtml = '';
  const put = (day, bit) => {
    if (day <= past) {
      if (folds && inGone !== at)
        gone += (inGone ? '</details>' : '') + ltCityTop((inGone = at), true);
      gone += bit;
    } else {
      if (folds && inHtml !== at)
        html += (inHtml ? '</details>' : '') + ltCityTop((inHtml = at), false);
      html += bit;
    }
  };
  for (let ci = 0; ci < S.trip.length; ci++) {
    const c = C[S.trip[ci]],
      sch = citySchedule(c);
    // A city with days on both sides of today is named in both.
    const head = (last) =>
      `<div class="sectionhead"><div>${c.country === last ? '' : `<div class="eyebrow">${esc(c.country)}</div>`}<h2>${esc(c.name)}</h2>${start && typeof wnLightHtml === 'function' ? wnLightHtml(c, tkFirstDay(c.id)) || '' : ''}</div><p>${sch.manual ? 'Using your saved places in this destination.' : 'A starting plan from the curated highlights. Save specific places to choose your own.'}</p></div>`;
    at = c.id;
    if (n <= past && !folds) {
      gone += head(goneLand);
      goneLand = c.country;
    }
    if (n + sch.bins.length - 1 > past && !folds) {
      html += head(land);
      land = c.country;
    }
    for (const [cityDay, day] of sch.bins.entries()) {
      // A ticket kept for the place stands where "book it" was; a place shut that day needs neither.
      const iso = start ? isoDay(n) : '',
        shut = (p) => Boolean(iso && wkShutOn(p, iso)),
        ticket = (p) => {
          const t = tkFor(p.id);
          return t
            ? tkPill(
                t,
                t.day && t.day !== iso ? dayFmt.format(new Date(t.day + 'T12:00:00')) : '',
              ) + tkMoveBtn(t, iso)
            : '';
        };
      const stopHtml = (p) =>
        `<div class="day-stop${S.visited.includes(p.id) ? ' done' : ''}"><label class="tick" title="Tick it off when you've been"><input type="checkbox" data-visited="${p.id}" aria-label="Been to ${esc(p.name)}" ${S.visited.includes(p.id) ? 'checked' : ''}><span aria-hidden="true">${icon('check')}</span></label>${photoTag(p.id)}<div class="stoptext"><h4>${day.at?.[p.id] ? `<time class="dy-at">${tpClock(day.at[p.id])}</time>` : ''}<button class="inline-link" data-action="place" data-id="${p.id}">${esc(p.name)}</button><span class="been">Been here</span></h4><p class="pm-bits"><span class="pm">${icon('clock')}${hoursTag(p.duration)}${day.blockDays > 1 && day.items.length === 1 && p.duration > 12 ? ', whole trip' : ''}</span><span class="pm">${icon('sun')}${esc(kdAfterNap(p) ? 'After the nap' : p.bestTime)}</span><span class="pm">${icon('coin')}${priceLabel(p)}</span></p><div class="ds-pills">${day.miss?.includes(p.id) ? muMissPill(day) : ''}${ticket(p) || (p.reservation !== 'Usually not needed' && !shut(p) ? `<span class="pill warm">${esc(/[.;]/.test(p.reservation) ? p.reservation : p.reservation + ' booking')}</span>` : '')}${start && wkShutOn(p, isoDay(n)) ? `<span class="pill warm wk-pill">${icon('ban')}${esc(wkWords(p.works, isoDay(n)))}</span>` : start && crShutOn(p, isoDay(n)) ? `<span class="pill warm cr-pill">${icon('calendar')}Usually shut that day</span>` : wkCardPill(p)}${typeof gnKidPill === 'function' ? gnKidPill(p) : ''}${typeof fdPill === 'function' ? fdPill(p) : ''}${S.chair ? whStopPill(p) : typeof wcStopPill === 'function' ? wcStopPill(p) : ''}</div><p>${esc(shut(p) ? p.works.do || '' : kdTip(p))}</p>${S.notes[p.id] ? `<p><strong>Your note:</strong> ${esc(S.notes[p.id])}</p>` : ''}</div>${external(mapsPin(p), icon('pin') + ' Maps', 'btn light small')}</div>`;
      const labels = day.items.map((p) => p.area).filter((x, i, a) => a.indexOf(x) === i);
      put(
        n,
        `<details class="daycard ${day.continuation ? 'continuation' : ''}" data-keep="day-${n}"${n === openDay ? ' open' : ''}><summary class="daytitle"><h3><i class="dt">Day ${n}${datelabel(n) ? ` · ${datelabel(n)}` : ''}</i> ${start && typeof hdDayPill === 'function' ? hdDayPill(day.cz?.city || c, isoDay(n)) || '' : ''}</h3><span>${day.ski ? { in: 'Getting in', easy: 'An easy day' }[day.ski] || 'A ski day' : day.blockDays ? `Excursion day ${day.blockDay} of ${day.blockDays}` : day.continuation ? 'Overnight trip continues' : day.cz ? `${esc(day.rite)} · ${esc(day.sub)}` : day.rite ? day.sub || '' : day.excursion ? 'A day out' : day.off ? 'Your free day' : day.items.length ? `About ${Math.ceil(day.hours)} h` : feTitle(day.edge) || 'Free day'}</span>${day.items.length ? `<small class="day-peek">${day.items.length === 1 ? esc(day.items[0].name) : day.items.length === 2 && swIs(day.items[0]) ? `Then ${esc(day.items[1].name)}` : `${day.items.length} stops · ${esc(labels.slice(0, 3).join(', '))}`}</small>` : ''}${fePeek(day.edge)}${iso ? tkPeek(iso) : ''}${iso && !day.edge?.air && typeof hdFestPeek === 'function' ? hdFestPeek(day.cz?.city || c, iso, day) : ''}${icon('down')}</summary>${iso ? tkDayHtml(iso, day.items) : ''}${iso && !day.edge?.air && typeof hdFestHtml === 'function' ? hdFestHtml(day.cz?.city || c, iso) + (day.cz ? '' : hdClashHtml(c, iso, day, cityDay + 1)) : ''}${day.label && day.label !== labels.join(' / ') ? `<h4 style="font-size:13px;margin:0 0 8px">${esc(day.label)}</h4>` : ''}${day.continuation || day.blockDays || day.cz ? '' : `<button type="button" class="btn light small dy-open" data-action="dy-open" data-id="${c.id}" data-n="${cityDay + 1}">${icon('clock')} Stops and times</button>`}${feAsk(c, cityDay, day)}${iso ? bzDayHtml(iso, day) + wgDayHtml(day) : ''}${czDayHtml(day)}${swDayHtml(c, cityDay + 1)}${fwDayHtml(day)}${day.note ? `<div class="day-context">${foldText(day.note)}</div>` : ''}${day.items.length ? `<p class="muted day-route">${esc(labels.join(' → '))}${(c.id === 'cusco' && cityDay === 0) || day.easy ? ' · keep your first day gentle' : ''}</p>` : day.continuation || day.cz ? '' : day.href ? `<a class="btn light small" href="${day.href}">${icon('walk')} See the walk</a>` : `<p class="muted day-route">${feEmpty(day.edge) || (day.ski ? '' : c.safari ? SR_FREE : 'A free day: rest, wander or add a tour.')}</p>`}${dayStopsHtml(c, day, stopHtml)}${day.extras?.length ? `<details class="day-extras" data-keep="extras-${n}"><summary>${icon('plus')}${day.extras.length} more if you have energy${icon('down')}</summary>${day.extras.map(stopHtml).join('')}</details>` : ''}${dayDirections(day.items, day.excursion ? null : S.stays[c.id])}</details>`,
      );
      n++;
    }
    // A free day before a night ride shows what is left as pictures, on that day's own card.
    const next = C[S.trip[ci + 1]] || tripBack(),
      l = next && leg(c, next),
      left = l?.night && n > past ? tvLeftHtml(sch) : '';
    if (sch.unplaced.length && !left)
      // Left off by a day you set, or by there being too few days.
      put(
        n - 1,
        Object.keys(S.agreed?.[c.id] || {}).length
          ? `<details class="info-note unfit" data-keep="unfit-${c.id}"><summary>${sch.unplaced.length} more place${sch.unplaced.length > 1 ? 's' : ''} not on a day yet${icon('down')}</summary><p>${sch.unplaced.map((p) => esc(p.name)).join(', ')}.</p><p class="muted">Put them on a day with “Stops and times”, or add a day.</p></details>`
          : `<details class="info-note unfit" data-keep="unfit-${c.id}"><summary>${sch.unplaced.length} more place${sch.unplaced.length > 1 ? 's' : ''} if you stay longer${icon('down')}</summary><p>${sch.unplaced.map((p) => esc(p.name)).join(', ')}.</p><p class="muted">Add a day, or save only your favourites.</p></details>`,
      );
    if (l?.ship) {
      const day = czBin(czDay(czNights()));
      put(
        n,
        `<article class="daycard transferday cz-end"><div class="daytitle"><h3>Day ${n} ${datelabel(n) ? '· ' + datelabel(n) : ''} · ${esc(day.rite)}</h3><span>${esc(day.cz.name)} → ${esc(next.name)}</span></div><p class="td-line">${icon('ship')} ${esc(day.sub)}</p>${start ? tkDayHtml(isoDay(n)) : ''}${czDayHtml(day)}</article>`,
      );
      n++;
    } else if (next) {
      const now = n === today,
        pick = tvPickHtml(c, next, 'day'),
        more = `<p class="muted">${esc(tvFlyNote(c, next) || l.note)} ${l.night ? `The day is yours in ${esc(shortName(c))}, the night is the ride.` : 'A whole day is kept free for the move.'}</p>`,
        // Check-out to check-in, seats and bags (src/moveday.js); a flight keeps the short note.
        // The way to go is picked in the route; here it waits in the fold. On the day itself Today
        // has the whole road, so the card only says which way.
        fold = now
          ? ''
          : tvShow(c, next)
            ? `<details class="soft-fold tv-fold" data-keep="tv-${n}"><summary>${vnBoth(c, next) ? `The ${tvLeg(c, next) ? 'ferry' : 'road'}, and tonight` : `Check out, ${tvWord(c, next)}, bags`}</summary>${pick}${tvDayHtml(c, next, start ? isoDay(n) : null)}${tvLeg(c, next) ? '' : more}</details>`
            : `<details class="soft-fold"><summary>More</summary>${pick}${more}</details>`;
      put(
        n,
        `<article class="daycard transferday"><div class="daytitle"><h3>Day ${n} ${datelabel(n) ? '· ' + datelabel(n) : ''} · Travel day</h3><span>${esc(c.name)} → ${esc(next.name)}</span></div><p class="td-line">${icon(tvIcon(c, next))} ${esc(tvMode(c, next))}${l.minutes ? ' · about ' + durationLabel(l.minutes) : ''}</p>${ltStampHtml(c, next) || ''}${start ? tkDayHtml(isoDay(n)) : ''}${start && typeof hdFestHtml === 'function' ? hdFestHtml(next, isoDay(n)) : ''}${left}${fold}</article>`,
      );
      n++;
    }
  }
  const back = tripBack();
  if (inGone) gone += '</details>';
  if (inHtml) html += '</details>';
  inGone = inHtml = at = '';
  if (back)
    put(
      n,
      `<article class="daycard transferday bt-home"><div class="daytitle"><h3>Day ${n} ${datelabel(n) ? '· ' + datelabel(n) : ''} · Going home</h3><span>From ${esc(back.name)}</span></div>${start ? feHomeHtml() + tkDayHtml(isoDay(n)) : ''}</article>`,
    );
  return (
    (gone
      ? `<details class="days-gone" data-keep="days-gone"><summary>${icon('check')}${past === 1 ? 'Day 1' : `Days 1 to ${past}`}${icon('down')}</summary>${gone}</details>`
      : '') + html
  );
}
function cityArrivalDate(id) {
  if (!S.startDate) return null;
  const d = new Date(S.startDate + 'T12:00:00');
  const index = S.trip.indexOf(id);
  let offset = 0;
  for (let i = 0; i < index; i++) offset += (S.days[S.trip[i]] || C[S.trip[i]].days) + 1;
  d.setDate(d.getDate() + offset);
  return d;
}
function intercityLink(a, b, l) {
  if (l.ship) return '';
  if (tvBy(a, b) === 'ferry' && tvUrl(a, b)) return external(tvUrl(a, b), 'Boat times ↗');
  if (/flight|fly|air/i.test(l.mode) || (!l.known && l.distance > 850))
    return external(
      'https://www.google.com/search?q=' +
        encodeURIComponent('flights ' + a.name + ' to ' + b.name),
      'Find flights ↗',
    );
  if (/ferry|boat/i.test(l.mode))
    return external(
      'https://www.google.com/search?q=' +
        encodeURIComponent(a.name + ' ' + b.name + ' official ferry schedule'),
      'Find ferries ↗',
    );
  if (!l.known)
    return external(
      'https://www.google.com/search?q=' +
        encodeURIComponent('how to travel from ' + a.name + ' to ' + b.name),
      'Ways to go ↗',
    );
  return external(
    mapsDirections(
      [S.stays[a.id] || a, S.stays[b.id] || b],
      /train|rail|shinkansen/i.test(l.mode) ? 'transit' : 'driving',
    ),
    'Ways to go ↗',
  );
}
function parkNotice(c) {
  if (!['springdale', 'flagstaff', 'moab', 'jackson', 'mariposa', 'las-vegas'].includes(c.id))
    return c.budgetNote
      ? `<div class="info-note"><strong>Budget scope:</strong> ${esc(c.budgetNote)}</div>`
      : '';
  return `<div class="info-note"><strong>Park travel has a separate budget.</strong> ${esc(c.budgetNote || 'Rental car, fuel and admission/pass costs are extra.')} For 2026, designated parks add USD 100 per eligible non-U.S. resident aged 16+ unless covered by a valid qualifying pass. The nonresident annual pass is USD 250; coverage depends on vehicle/party rules. ${external('https://www.nps.gov/aboutus/nonresident-fees.htm', 'Read current NPS fee and eligibility rules ↗')}</div>`;
}
// The Trip page opens on the trip itself: cover, route map, the cities with what you saved in
// each, and the total. Dates, pace and travellers sit behind "Trip settings".
let tripTab = 'plan',
  tripMap = null;
function listNames(names) {
  return names.length < 3
    ? names.join(' and ')
    : names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
}
// The empty Trip page: a week in a country, already worked out (src/country.js).
const WEEK_IN = {
  Italy: 'rome',
  Portugal: 'lisbon',
  Japan: 'kyoto',
  Mexico: 'oaxaca',
  Greece: 'santorini',
  Thailand: 'chiang-mai',
};
function weekTiles() {
  return `<h2 class="trip-or">A week in…</h2><div class="moodgrid week-in">${Object.entries(WEEK_IN)
    .map(
      ([k, id]) =>
        `<a class="moodtile" href="#/country/${countrySlug(k)}?d=7">${photoTag(id, '', true, true)}<span>${k}</span></a>`,
    )
    .join('')}</div>`;
}
function starterCard(t) {
  const o = budgetOrigin(),
    // A day to move between cities, as the trip itself counts them.
    days = t.days.reduce((a, b) => a + b, t.days.length - 1),
    est = o ? pick(templateCost(t).total) / S.people : 0;
  return `<article class="startercard"><div class="sc-photo">${photoTag(t.cities[0])}</div><div class="sc-body"><h2>${esc(t.title)}</h2><p>${esc(listNames(t.cities.filter((id) => C[id]).map((id) => C[id].name)))}</p><small>${days} days${est ? ` · about ${cash(est)}${S.people > 1 ? ' each' : ''}` : ''}</small><button class="btn light small" data-action="template" data-id="${t.id}">Start with this trip</button></div></article>`;
}
// A stop's saved places, sights first, then food, then shopping, each kind by rank.
function rcSorted(list) {
  const at = (p) => ['see', 'eat', 'shop'].indexOf(p.kind);
  return [...list].sort((a, b) => at(a) - at(b) || comparePlaces(a, b, 'popularity'));
}
function tripCityCard(id, i) {
  const c = C[id],
    l = i ? leg(C[S.trip[i - 1]], c) : null,
    mine = savedIn(id),
    arrivalDate = cityArrivalDate(id),
    m = arrivalDate ? arrivalDate.getMonth() + 1 : 0,
    days = S.days[id] || c.days,
    // The Days step above has the steppers for now, so here the length is only said.
    psHere = typeof psDaysHere === 'function' && psDaysHere(),
    // On the trip: where you have been, and where you are, stay in their place (src/longtrip.js).
    stuck = ltStuck() || 0,
    been = i < stuck - 1,
    held = i < stuck;
  return `${l ? `<div class="leg"><strong>${icon(l.night ? 'moon' : 'route')} ${esc(tvMode(C[S.trip[i - 1]], c))} ${l.minutes ? '· about ' + durationLabel(l.minutes) : ''}</strong>${vnBoth(C[S.trip[i - 1]], c) && !tvLeg(C[S.trip[i - 1]], c) ? '' : intercityLink(C[S.trip[i - 1]], c, l)}${tvPickHtml(C[S.trip[i - 1]], c, 'route')}</div>` : ''}<article class="routecard${been ? ' been' : ''}"><div class="routecardtop"><div class="route-number">${been ? icon('check') : i + 1}</div>${photoTag(id)}<div class="routeinfo"><h3>${esc(c.name)}</h3><p>${psHere || been ? `<span>${days} day${days > 1 ? 's' : ''}</span>` : ''}${mine.length ? `<button class="inline-link rc-saved" data-action="trip-pick" data-id="${id}" data-key="saved">${icon('heart')}${mine.length} saved</button>` : ''}</p></div>${held ? '' : `<div class="reorder"><button data-action="move" data-id="${id}" data-dir="-1" aria-label="Move ${esc(c.name)} earlier" ${i === 0 || i === stuck ? 'disabled' : ''}>${icon('up')}</button><button data-action="move" data-id="${id}" data-dir="1" aria-label="Move ${esc(c.name)} later" ${i === S.trip.length - 1 ? 'disabled' : ''}>${icon('down')}</button><button data-action="trip-toggle" data-id="${id}" aria-label="Remove ${esc(c.name)} from trip">${icon('close')}</button></div>`}</div><div class="rc-places">${rcSorted(
    mine,
  )
    .map(
      (p) =>
        `<button class="rc-place" data-action="place" data-id="${p.id}" aria-label="${esc(p.name)}">${visualTag(p.id)}<b class="rc-kind">${icon(QP_ICON[p.kind] || 'eye')}</b><span>${esc(p.name)}</span></button>`,
    )
    .join(
      '',
    )}<button class="rc-place add" data-action="trip-pick" data-id="${id}" aria-label="${mine.length ? 'Add places' : 'Choose places'} in ${esc(c.name)}"><i>${icon('plus')}</i><span>${mine.length ? 'Add places' : 'Choose places'}</span></button>${
    mine.length
      ? ''
      : `<button class="rc-place add top5" data-action="save-top5" data-id="${id}"><i>${topFive(id)
          .slice(0, 3)
          .map((p) => photoTag(p.id, '', true, true))
          .join('')}</i><span>${icon('heart')} Save the top 5</span></button>`
  }</div>${m && !c.bestMonths.includes(m) && tlToday() < S.startDate ? `<details class="season-warning"><summary>${icon('sun')} About ${new Date(2000, m - 1, 1).toLocaleString('en', { month: 'long' })}</summary><p>${esc(c.seasonNote)}</p></details>` : ''}${psHere || been ? '' : `<div class="actions"><div class="stepper"><button data-action="days" data-id="${id}" data-dir="-1" aria-label="Fewer days in ${esc(c.name)}">${icon('minus')}</button><strong>${days} day${days > 1 ? 's' : ''}</strong><button data-action="days" data-id="${id}" data-dir="1" aria-label="More days in ${esc(c.name)}">${icon('plus')}</button></div></div>`}<details class="rc-more" data-keep="more-${id}"><summary>${vnIn(id) ? 'Campsite' : 'Hotel'} and extras</summary>${vnIn(id) ? vnStopHtml(c) : ''}${stayPanel(c, true)}<div class="budget-custom"><div class="field"><label>${vnIn(id) ? 'Campsite' : 'Hotel'} / person / night (${c.currency})</label><input type="number" min="0" data-lodging="${id}" value="${S.lodging[id] || 0}" aria-label="Hotel per person per night in ${esc(c.name)}"></div><div class="field"><label>Extras / person (${c.currency})</label><input type="number" min="0" data-extra="${id}" value="${S.extra[id] || 0}" aria-label="Extra excursion allowance in ${esc(c.name)}"></div></div></details></article>`;
}
// Before the trip the route comes first, then its days. On the trip it is the other way round:
// what is left of the days, then the route and its settings, which are for changing the plan.
// Dates and people are on the cover, so this line only says what else is set.
function setSaid() {
  const said = [
    !S.startDate && 'No dates yet',
    S.kids && ({ baby: 'A baby along', teen: 'Teenagers along' }[S.kids] || 'Kids along'),
    S.gentle && 'Gentle days',
    S.chair && 'Wheelchair',
    S.work.on && 'Work trip',
    S.ski.on && 'Ski days',
    S.wed.on && 'A wedding',
    S.cruise.on && 'A cruise',
    S.van.on && S.trip.some(vnKnows) && 'Camper van',
    fdOwn() && 'Food card',
  ].filter(Boolean);
  return said.length ? `<small>${said.join(' · ')}</small>` : '';
}
function tripPlanTab(on = false) {
  const cities = `<div class="tripplan"><div class="tripmapwrap"><div id="trip-map" aria-label="Route map"></div><a class="btn light small tm-open" href="#/map/trip">${icon('map')} Open map</a></div><div class="tripcities">${ltTurnHtml() || ''}${ltRouteHtml() || ''}${btBackHtml()}<button class="selectcities" data-action="choose-cities">${icon('plus')} Add another city</button></div></div>`,
    // On the trip the route is for changing the plan, and Day by day above says it: one line.
    route = `${on ? `<details class="route-fold" data-keep="route"><summary>${icon('route')}Route and map${icon('down')}</summary>${cities}</details>` : cities}<details class="trip-settings" data-keep="settings"><summary>${icon('sliders')} Trip settings${setSaid()}</summary><div class="trip-controls"><div class="field"><label for="trip-date">Start date</label><input type="date" id="trip-date" value="${S.startDate}"></div><div class="field"><label for="trip-pace">Daily pace</label><select id="trip-pace">${[
      ['relaxed', 'Unhurried · aim for 5 hours'],
      ['balanced', 'Balanced · aim for 7 hours'],
      ['full', 'Full days · aim for 9 hours'],
    ]
      .map(([v, l]) => `<option value="${v}" ${S.pace === v ? 'selected' : ''}>${l}</option>`)
      .join(
        '',
      )}</select></div><div class="field smallfield"><label for="trip-people">Travellers</label><input type="number" id="trip-people" min="1" max="20" value="${S.people}">${S.kids === 'baby' ? '<small class="kd-not">Not counting the baby</small>' : ''}</div><div class="field"><label for="trip-kids">Kids along</label><select id="trip-kids">${KD_SET.map(([v, l]) => `<option value="${v}" ${S.kids === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div class="field"><label for="trip-gentle">Older or slower walkers</label><select id="trip-gentle"><option value="">No</option><option value="1" ${S.gentle ? 'selected' : ''}>Yes, gentle days</option></select></div><div class="field"><label for="trip-chair">Using a wheelchair</label><select id="trip-chair"><option value="">No</option><option value="1" ${S.chair ? 'selected' : ''}>Yes, step-free ways in</option></select></div>${S.trip.length ? `<div class="field"><span class="fd-set">Working there</span><button type="button" class="btn light small" data-action="bz-open">${icon('work')} ${S.work.on ? 'Change work hours' : 'Add work hours'}</button></div><div class="field"><span class="fd-set">Going to a wedding</span><button type="button" class="btn light small" data-action="wg-open">${icon('rings')} ${S.wed.on ? 'Change the wedding' : 'Add the wedding'}</button></div><div class="field"><span class="fd-set">Going on a cruise</span><button type="button" class="btn light small" data-action="cz-open">${icon('ship')} ${S.cruise.on ? 'Change the cruise' : 'Add the cruise'}</button></div>${S.trip.some(vnKnows) ? `<div class="field"><span class="fd-set">Going by camper van</span><button type="button" class="btn light small" data-action="vn-open">${icon('camper')} ${S.van.on ? 'Change the van' : 'Go by van'}</button></div>` : ''}<div class="field"><span class="fd-set">Allergy or diet</span><button type="button" class="btn light small" data-action="fd-edit" data-id="${S.trip[0]}">${icon('food')} ${fdOwn() ? 'Change food card' : 'Make a food card'}</button></div>` : ''}${ltFirmHtml('set') || ''}</div>${S.trip.length > 2 ? `<button class="btn light small" data-action="optimize">${icon('shuffle')} Suggest visit order</button>` : ''}</details>`,
    days = `<div class="plan-toolbar"><h2>Day by day</h2>${S.hold ? '' : chOpenBtn()}</div>${S.kids && !on ? `<p class="kd-pace">${icon('kids')}<span>${KD_PACE[S.kids]}</span></p>` : ''}${gnAlong() && !on && typeof gnPace === 'function' ? `<p class="kd-pace">${icon('walk')}<span>${gnPace()}</span></p>` : ''}${on ? '' : whPaceHtml() + fdPaceHtml() + bzPaceHtml() + swPaceHtml()}${wgPaceHtml()}${czPaceHtml()}${on ? '' : vnPaceHtml()}<section id="day-plans">${dyCardHtml()}${buildDaysHtml()}</section>`;
  return on ? days + route : route + days;
}
function tripShareTab() {
  return `${poSheetHtml(tpOfPlan())}${BK.on && !S.with ? plWithHtml() : ''}<div class="sharepanel"><h2>${BK.on ? 'Show the plan' : 'Share with friends'}</h2><p>One link shows your route, places and costs.</p><button class="btn" data-action="share">${icon('share')} Share with friends</button></div>${S.hush.on ? '' : `<button type="button" class="btn light small" data-action="qt-open" data-id="start">${icon('gift')} Keep it a surprise</button>`}<details class="trip-more" data-keep="more"><summary>More</summary><div class="more-list"><button data-action="export">${icon('download')} Save a copy</button><button data-action="import">${icon('upload')}Open a copy</button><button data-action="kp-earlier">${icon('clock')} Earlier copies</button><button data-action="csv">${icon('pin')} Export pins for Google My Maps</button><button data-action="print">${icon('print')} Print the plan</button></div></details>`;
}
function renderTrip() {
  dayMemo = new Map();
  try {
    drawTrip();
  } finally {
    dayMemo = null;
  }
}
function drawTrip() {
  headerActive('trip');
  if (asOpen()) return;
  const wait = () =>
    location.hash.startsWith('#/trip') && !$('.trippage') && ($('#app').innerHTML = loadingPage());
  if (!withCities(tripCities(), renderTrip, wait)) return;
  const keep = $('.trippage') && [...$$('.trippage details[open]')].map((d) => d.dataset.keep);
  const hadDays = !!$('.trippage details.daycard');
  if (tripMap) {
    tripMap.remove();
    tripMap = null;
  }
  // The plan is the first stage of the trip on this phone; its log and story are a tap away.
  // With nothing planned or logged here, the trips you log with friends are still listed.
  const trip = tpOfPlan(),
    bar = trip ? tpBarHtml(trip, 'plan') : tpRowHtml(tpTrips(), null);
  if (trip) tpRemember(trip, 'plan');
  else tpPull();
  if (!S.trip.length) {
    $('#app').innerHTML =
      `<div class="wrap trippage">${bar}<div class="pagehead"><div><h1>${bar ? 'Plan a trip' : 'Your trip'}</h1></div>${tpLeafHtml()}</div><div class="actions trip-start"><button class="btn" data-action="choose-cities">${icon('plus')} Choose my own cities</button>${S.past.length ? `<a class="btn ghost" href="#/calendar/all">${icon('calendar')} Trips you took</a>` : ptAddBtn('Add trips you took', 'ghost')}</div>${qtFindHtml()}${hsBringHtml()}${tpTrips().some((t) => t.logged) ? '' : tpExampleHtml()}<div class="home-more">${kindsLink()}${weekendLink()}${whereToLink()}</div>${weekTiles()}<h2 class="trip-or">Or a longer, ready-made trip</h2><div class="starter-grid">${TEMPLATES.slice(0, 2).map(starterCard).join('')}</div><details class="trip-more"><summary>More ready-made trips ${icon('down')}</summary><div class="starter-grid">${TEMPLATES.slice(2).map(starterCard).join('')}</div></details><button class="inline-link trip-import" data-action="import">${icon('upload')}Open a copy of a trip</button>${kpLastSlot()}${footer()}</div>`;
    kpLastFill();
    return;
  }
  // The plan of a trip with friends has their plan beside it: ideas, polls, bookings and more.
  if (tripTab === 'together' && !plTabOn()) tripTab = 'plan';
  // A trip with friends is for all of them: count everyone travelling (only ever upward, so a
  // bigger number set by hand stays).
  const group = plTabOn() ? plGroupSize() : 0;
  if (group > S.people) {
    S.people = group;
    persist();
  }
  const cost = tripCost(),
    days = totalDays() + transferDays(),
    when = trip.starts ? tpRange(trip.starts, trip.ends) : 'Your trip',
    // On the road, Today comes first: a smaller cover, and planning waits under it.
    dates = rdDates(),
    on = Boolean(dates && dates.today >= dates.first && dates.today <= dates.last),
    // Flying out this evening for a first day tomorrow (src/soon.js): the same, with planning under it.
    fly = lmFlyHtml(dates),
    planning = plTripCardHtml() + psCardHtml() + tfCardHtml();
  $('#app').innerHTML =
    `<div class="wrap trippage${on || fly ? ' on' : ''}">${bar}${trip.now === 'story' ? tpNextHtml(trip) : ''}<section class="tripcover"><div class="tc-pics">${poTag(poOf(trip), 'land', photoTag(S.trip[0], '', false))}</div><div class="tc-foot">${landHtml(S.trip.map((id) => C[id].country))}<div class="tc-copy"><span class="eyebrow">${esc(when)}</span><h1>${esc(ltName(S.trip) || listNames(S.trip.map((id) => shortName(C[id]))))}</h1><p>${ltName(S.trip) ? `${S.trip.length} cities · ` : ''}${days} days · ${S.people} traveller${S.people > 1 ? 's' : ''}${S.kids === 'baby' ? ' and a baby' : ''}</p></div><button class="tc-total" data-action="trip-tab" data-id="cost"><small>About</small><b>${cash(cost.est / S.people)}</b>${S.people > 1 || !cost.o || S.cruise.on ? `<small class="tc-each">${[S.people > 1 && 'each', !cost.o && '+ flights', S.cruise.on && !S.cruise.fare && '+ cruise'].filter(Boolean).join(' ')}</small>` : ''}</button></div></section><div class="citytabs triptabs" role="tablist">${[
      ['plan', 'Route'],
      ...(plTabOn() ? [['together', 'Together']] : []),
      ['cost', 'Cost'],
      ['share', 'Share'],
    ]
      .map(
        ([k, l]) =>
          `<button role="tab" aria-selected="${tripTab === k}" class="${tripTab === k ? 'active' : ''}" data-action="trip-tab" data-id="${k}">${l}</button>`,
      )
      .join(
        '',
      )}</div>${S.hush.on ? '<div class="qt-slot"></div>' : ''}<div class="triptab">${tripTab === 'cost' ? mnTripHtml() + tripCostBar() + suCardHtml() + tripReceipt() : tripTab === 'share' ? tripShareTab() : tripTab === 'together' ? plTabHtml() : S.hold ? chHoldHtml() + chCardHtml() + plTripCardHtml() : chCardHtml() + (on ? (ltOverHtml() || '') + rdCardHtml() + (ltClashHtml() || '') + (ltNextHtml() || '') + hsOfferHtml(dates) + mnTodayHtml() + planning : (fly || hsOfferHtml(dates) || kpOfferHtml(dates)) + planning + rdCardHtml() + mnTodayHtml() + twRowHtml(dates)) + tripPlanTab(on)}${qtFindHtml()}</div>${footer()}</div>`;
  if (S.hush.on) withTap(() => dispatchEvent(new Event('qt-card')));
  if (hadDays)
    $$('.trippage details:is(.daycard, .lt-fold)[open]').forEach((d) => d.removeAttribute('open'));
  (keep || []).forEach((k) => $(`.trippage details[data-keep="${k}"]`)?.setAttribute('open', ''));
  if (tripTab === 'plan') {
    tripMapSoon();
    snFill();
  }
}
// The route map sits below Ready to go / Today on phones, and building it costs a layout pass and
// the world outline, so it is built once it nears the screen (at once where it is already there).
let tripMapWatch = null;
function tripMapSoon() {
  tripMapWatch?.disconnect();
  const el = $('#trip-map');
  if (!el) return;
  if (typeof IntersectionObserver === 'undefined') return initTripMap();
  tripMapWatch = new IntersectionObserver(
    (seen) => {
      if (!seen.some((e) => e.isIntersecting)) return;
      tripMapWatch.disconnect();
      tripMapWatch = null;
      if (el.isConnected && !tripMap) initTripMap();
    },
    { rootMargin: '400px 0px' },
  );
  tripMapWatch.observe(el);
}
function rerenderTrip() {
  const y = window.scrollY;
  renderTrip();
  window.scrollTo(0, y);
}
function initTripMap() {
  if (!$('#trip-map') || tripMap) return;
  if (!mapHere()) return withMap(initTripMap);
  tripMap = L.map('trip-map', {
    zoomControl: !isMobile(),
    minZoom: 1,
    maxZoom: 12,
    scrollWheelZoom: false,
    dragging: !mapLetsBy($('#trip-map')),
    attributionControl: true,
  });
  tripMap.createPane('offline-outline');
  tripMap.getPane('offline-outline').style.zIndex = '150';
  worldOutline({
    pane: 'offline-outline',
    style: outlineStyle(),
    interactive: false,
  }).addTo(tripMap);
  tripMap.attributionControl.setPrefix(false);
  foldCredit(tripMap);
  if (S.street && navigator.onLine) streetTiles().addTo(tripMap);
  const pts = S.trip.map((id) => [C[id].lat, C[id].lon]);
  if (pts.length > 1)
    tripMap.fitBounds(mmNear(pts), { padding: [46, 46], maxZoom: 7, animate: false });
  else tripMap.setView(pts[0], 6);
  mmTrip(tripMap, L.layerGroup().addTo(tripMap), S.trip, (id) => (location.hash = '#/city/' + id));
  setTimeout(() => tripMap?.invalidateSize(), 100);
}
// The picker opens on what you already like (cities you looked at or saved places in), then a
// part of the world at a time, so the first look is a few known faces, not 549 rows from Spain.
let pickRegion = 'All';
const PICK_REGIONS = [
  'All',
  'Asia',
  'Europe',
  'North America',
  'South America',
  'Africa',
  'Oceania',
];
function pickRegionChips() {
  return PICK_REGIONS.filter((r) => r === 'All' || CITIES.some((c) => c.region === r))
    .map(
      (r) =>
        `<button class="chip ${pickRegion === r ? 'active' : ''}" data-action="pick-region" data-id="${r}" aria-pressed="${pickRegion === r}">${r === 'All' ? 'Everywhere' : r}</button>`,
    )
    .join('');
}
const pickInRegion = (c) => pickRegion === 'All' || c.region === pickRegion;
// The top cities first (the same order as home's Top cities), then the rest by visitors:
// Paris, Tokyo, Rome, not every Spanish town before the first city outside Spain.
let pickOrderList = null;
function pickOrder() {
  if (pickOrderList) return pickOrderList;
  const r = (c) => cityRanking(c, 'tourism')?.rank ?? Infinity,
    ranked = CITIES.filter((c) => r(c) < Infinity).sort((a, b) => r(a) - r(b)),
    top = new Set(ranked);
  return (pickOrderList = [...ranked, ...citiesByVisits().filter((c) => !top.has(c))]);
}
function pickFinish() {
  const n = S.trip.length;
  return `See my trip · ${n} ${n === 1 ? 'city' : 'cities'} ${icon('arrow')}`;
}
// Cities you have shown a liking for: looked at lately (newest first), then where your saved
// places are. Only on this phone, nothing new is kept for it.
function pickLiked() {
  const ids = [];
  for (const x of (typeof agRead === 'function' && agRead()) || [])
    ids.push(x.k === 'city' ? x.id : P[x.id]?.cityId);
  for (const id of S.saved) ids.push(P[id]?.cityId);
  return [...new Set(ids.filter((id) => id && C[id] && !inTrip(id)))].map((id) => C[id]);
}
function chooseCities() {
  pickRegion = 'All';
  showModal(
    `<div class="modalcontent">${S.trip.length ? '<h2>Add another city</h2>' : '<span class="eyebrow">One city or a grand adventure</span><h2>Where would you like to go?</h2>'}<div class="searchbox" style="margin-bottom:20px">${icon('search')}<input id="choose-city-search" type="search" placeholder="Search destinations…" aria-label="Search destinations to add"></div><div class="pick-regions" id="pick-regions" role="group" aria-label="Part of the world">${pickRegionChips()}</div><div class="compact-citylist" id="choose-city-list">${chooseCityList('')}</div><div class="actions" style="margin-top:20px"><button class="btn" data-action="finish-cities" id="pick-finish"${S.trip.length ? '' : ' hidden'}>${pickFinish()}</button></div></div>`,
    'Choose destinations',
  );
}
// Once a trip has a city, the list leads with what is near it: after Rome, Florence and
// Naples, not Tokyo. Cities already in the trip sit at the top so they can be taken out.
// Typing a sight finds its city too: "eiffel" gives Paris, with the place named under it.
const pickCityNames = (c) => [c.name, c.local?.name, c.country],
  pickCityMore = (c) => c.items.map((p) => p.name);
function pickNote(c, q, fallback) {
  const words = plain(q).split(' ').filter(Boolean);
  if (!words.length || words.every((w) => plain(pickCityNames(c).join(' ')).includes(w)))
    return fallback;
  const p = c.items.find((x) => words.every((w) => plain(x.name).includes(w)));
  return p ? `${p.name} is here` : fallback;
}
function chooseCityList(q) {
  const trip = S.trip.map((id) => C[id]).filter(Boolean),
    pick = (list) => forgive(list, q, 'pick', pickCityNames, pickCityMore),
    row = (c, note) =>
      `<div class="compactcity">${photoTag(c.id)}<div class="text"><h4>${esc(c.name)}</h4><p>${esc(pickNote(c, q, note))}</p></div>${cityAdd(c.id, false, true)}</div>`,
    none = () =>
      pickRegion !== 'All'
        ? `<div class="pick-none"><p>Not in ${esc(pickRegion)}.</p><button class="btn light small" data-action="pick-region" data-id="All">Look everywhere</button></div>`
        : `<div class="pick-none"><p>Not in the guide yet.</p><a class="btn light small" href="#/choose">Help me choose</a></div>`;
  const head = (t) => `<h3 class="compact-head">${t}</h3>`;
  if (!trip.length) {
    const list = pick(pickOrder().filter(pickInRegion)),
      liked = q.trim() ? [] : pickLiked().filter(pickInRegion).slice(0, 6),
      seen = new Set(liked.map((c) => c.id)),
      days = (c) => `${c.country} · ${c.days} day${c.days > 1 ? 's' : ''}`;
    if (!list.length) return none();
    if (list.close) return closeNote(q) + list.map((c) => row(c, days(c))).join('');
    return (
      (liked.length
        ? head('From what you liked') + liked.map((c) => row(c, days(c))).join('')
        : '') +
      (q.trim()
        ? ''
        : head(pickRegion === 'All' ? 'Top cities first' : `${pickRegion}, top cities first`)) +
      list
        .filter((c) => !seen.has(c.id))
        .map((c) => row(c, days(c)))
        .join('')
    );
  }
  const near = (c) => {
    let best = null;
    for (const t of trip) {
      const km = hav(t, c);
      if (!best || km < best.km) best = { km, t };
    }
    return best;
  };
  const nearest = new Map(),
    km = (c) => (nearest.has(c) ? nearest : nearest.set(c, near(c))).get(c).km,
    added = pick(trip),
    // Real matches go nearest first; best guesses for a misspelling keep their own order.
    found = forgive(
      CITIES.filter((c) => !inTrip(c.id) && pickInRegion(c)),
      q,
      'pick',
      pickCityNames,
      pickCityMore,
      (l) => l.sort((a, b) => km(a) - km(b)),
    ),
    rest = found.map((c) => ({ c, n: (km(c), nearest.get(c)) }));
  if (!added.length && !rest.length) return none();
  return (
    (added.length
      ? head('In your trip') +
        added.map((c) => row(c, `${c.country} · ${S.days[c.id] || c.days} days`)).join('')
      : '') +
    (rest.length
      ? head(
          found.close
            ? 'Closest spellings'
            : trip.length === 1
              ? `Near ${esc(shortName(trip[0]))} first`
              : 'Nearest to your trip first',
        ) +
        rest
          .map(({ c, n }) => row(c, `${c.country} · ${tripKm(n.km)} from ${shortName(n.t)}`))
          .join('')
      : '')
  );
}
// "Rome · Vatican City" reads as Rome in a distance line.
function shortName(c) {
  return c.name.split(' · ')[0];
}
function tripKm(km) {
  return km < 100
    ? `${Math.round(km)} km`
    : `${(Math.round(km / 10) * 10).toLocaleString('en')} km`;
}
function applyTemplate(id) {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) return;
  const was = { trip: [...S.trip], days: { ...S.days } };
  for (let i = 0; i < t.cities.length; i++) {
    const id = t.cities[i];
    if (!C[id]) continue;
    if (!inTrip(id)) {
      S.trip.push(id);
      S.days[id] = t.days[i];
    }
  }
  persist();
  closeModal();
  location.hash = '#/trip';
  if (location.hash === '#/trip') renderTrip();
  tripTab = 'plan';
  // One tap on a picture made this, so one tap takes it back.
  toast('Trip added.', {
    label: 'Undo',
    run: () => {
      Object.assign(S, was);
      persist();
      route();
    },
  });
}
// Three real-photo places to start from when nothing is saved yet.
// One top place from each of the first few countries, so the picks show the world's spread.
function starterPlaces(n = 3) {
  const out = [],
    seen = new Set();
  for (const c of CITIES) {
    if (seen.has(c.country)) continue;
    const p = topFive(c.id).find((x) => !ART[x.id]);
    if (p) (out.push(p), seen.add(c.country));
    if (out.length === n) break;
  }
  return out;
}
// "Add places" on a trip stop: a quick list of the city's places with pictures, in a sheet, so
// places can be saved into the trip without leaving it. Tapping a row opens the place itself,
// and the place sheet has a way back to the list at the same spot. The list is src/quicklist.js.
let qpCity = null,
  qpFilter = 'see',
  qpQuery = '',
  qpShown = 30,
  qpScroll = 0;
const QP_ICON = { see: 'eye', eat: 'food', shop: 'bag', saved: 'heart' };
// Called by openPlace: a place opened from the quick list gets a way back to it.
function qpBackButton(c) {
  if (qpCity !== c.id) return;
  const top = $('.modal .place-top');
  top?.insertAdjacentHTML(
    'beforebegin',
    `<button class="inline-link qp-back" data-action="qp-back">${icon('left')} All places in ${esc(c.name)}</button>`,
  );
}
