// "What now?" on Today: a tired group picks the next few hours in one tap. Three moods (eat,
// rest, see) open a short list of the city's places nearest to where you are, with walking
// minutes and a Go button for walking directions. A rain toggle swaps in places under a roof.
// No opening hours in our data, so nothing here claims a place is open: places whose best time
// is another part of the day drop down the list (a dinner spot at 10 am), and Go opens Maps,
// which shows the hours.

const NN_MOODS = [
  ['eat', 'food', 'Eat'],
  ['rest', 'cup', 'Rest'],
  ['see', 'eye', 'See'],
];
const NN_RAIN_KEY = 'tr-near-rain';
// Places checked by hand carry roof (in, out, mix) and when (data/roof.json). For the rest,
// words in a place's name or summary that say it is under a roof, or out in the open.
const NN_IN =
  /museum|galler|aquarium|\bhall\b|theat|cinema|\bmall\b|arcade|depachika|department store|library|planetarium|exhibit|onsen|\bspa\b|bath|hammam|cathedral|church|basilica|mosque|synagogue|chapel|indoor|covered|teahouse|tea house|caf[eé]|coffee|\bbar\b|izakaya|restaurant|bistro|trattoria|\bpub\b|brasserie|opera|concert|underground|catacomb|\bcave|interior|tower|observatory|teamlab|collection|kissaten|ramen|sushi|bakery|patisserie|chocolat|kitchen|tavern/i;
const NN_OUT =
  /\bparks?\b|garden|beach|trail|hik(e|ing)|viewpoint|lookout|bridge|square|piazza|plaza|street|lane|alley|walk|\bhill|mount|\bmt\b|lake|river|island|falls|waterfall|crossing|district|quarter|shrine|torii|bamboo|grove|forest|canal|promenade|boulevard|harbou?r|\bport\b|pier|cliff|valley|ruins|stadium|\bzoo\b|cemetery|outdoor|open-air|on foot|boat|cruise|sunset|sunrise|night view|stroll/i;
// Places to sit down and get your breath back: tea, coffee, sweets, baths, quiet gardens.
const NN_REST =
  /caf[eé]|coffee|tea\b|teahouse|matcha|kissaten|dessert|sweets|pastr|patisserie|gelat|ice cream|bakery|onsen|bath|\bspa\b|hammam|garden|\bpark\b|cloister|courtyard|riverside|waterfront|promenade/i;

let nnState = { cid: '', mood: 'eat', from: '', stop: '' },
  nnHere = null;

// Under a roof (1), out in the open (-1), or can't tell (0).
function nnIndoor(p) {
  if (p.roof) return { in: 1, out: -1, mix: 0 }[p.roof] ?? 0;
  if (p.kind === 'eat' && p.venueType === 'restaurant') return 1;
  const i = NN_IN.test(p.name),
    o = NN_OUT.test(p.name);
  if (i !== o) return i ? 1 : -1;
  const t = `${p.name} ${p.summary || ''}`,
    first = (p.experienceTypes || [])[0];
  let s = (t.match(new RegExp(NN_IN.source, 'gi')) || []).length;
  s -= (t.match(new RegExp(NN_OUT.source, 'gi')) || []).length;
  if (first === 'Nature' || first === 'Viewpoint') s--;
  if (first === 'Art') s++;
  return Math.sign(s);
}

function nnRain() {
  try {
    const r = JSON.parse(localStorage.getItem(NN_RAIN_KEY) || 'null');
    return Boolean(r && r.day === new Date().toDateString());
  } catch (e) {
    return false;
  }
}
function nnSetRain(on) {
  if (on) localStorage.setItem(NN_RAIN_KEY, JSON.stringify({ day: new Date().toDateString() }));
  else localStorage.removeItem(NN_RAIN_KEY);
}

// The part of the day now, as dayparts() counts them: morning, midday, afternoon, evening.
function nnPart(d = new Date()) {
  const h = d.getHours();
  return h < 11 ? 0 : h < 14 ? 1 : h < 17 ? 2 : 3;
}

// "Best in the evening": the first part of the day a place's best time points at.
function nnBest(p) {
  const i = (placeParts(p) || []).indexOf(true);
  return (
    ['Best in the morning', 'Best at midday', 'Best in the afternoon', 'Best in the evening'][i] ||
    ''
  );
}

// Walking minutes: streets wind, so a quarter more than the straight line, at 4.5 km an hour.
function nnWalk(km) {
  return Math.max(1, Math.round((km * 1.25 * 60) / 4.5));
}
function nnWalkText(min) {
  if (min > 45) return 'Ride';
  return min < 10 ? `${min} min` : `${Math.round(min / 5) * 5} min`;
}

// Where the list measures from: your phone's spot when you have shared it, else today's next
// stop, else your stay, else the middle of town.
function nnFroms(c) {
  const out = [];
  if (nnHere && nnHere.cid === c.id && hav(nnHere, c) < 60)
    out.push({ key: 'here', label: 'Where you are', lat: nnHere.lat, lon: nnHere.lon });
  const next = P[nnState.stop];
  if (next && !S.visited.includes(next.id))
    out.push({ key: 'stop', label: next.name, lat: next.lat, lon: next.lon });
  const st = S.stays[c.id];
  if (st && Number.isFinite(st.lat))
    out.push({ key: 'stay', label: 'Your stay', lat: st.lat, lon: st.lon });
  out.push({ key: 'town', label: 'Middle of town', lat: c.lat, lon: c.lon });
  return out;
}
function nnFits(p, mood, rain) {
  if (p.excursion || p.duration > 5 || (whAlong() && whLevel(p) === 0)) return false;
  const roof = nnIndoor(p);
  if (rain && roof < 0) return false;
  if (mood === 'eat') return p.kind === 'eat';
  if (mood === 'rest') {
    const first = (p.experienceTypes || [])[0];
    // Quiet places to sit: cafés, sweets, baths, gardens, and short visits to a temple or church.
    const calm =
      NN_REST.test(p.name) ||
      (p.kind === 'eat' && NN_REST.test(p.cuisine || '')) ||
      (first === 'Nature' && /garden|park/i.test(p.name)) ||
      (first === 'Spiritual' && p.duration <= 1.5);
    if (!calm || p.kind === 'shop') return false;
    // A big park is no rest in the rain; a café or a bath still is.
    return !(rain && roof <= 0);
  }
  return p.kind === 'see' || p.kind === 'shop';
}

// The places for a mood, nearest first; saved and well-timed ones move up, others down.
function nnList(c, mood, from, rain) {
  const part = nnPart(),
    saved = new Set(S.saved);
  const all = (c.items || []).map((x) => P[x.id] || x).filter((p) => Number.isFinite(p.lat)),
    fit = all.filter((p) => nnFits(p, mood, rain));
  // Few calm spots in town (or all of them out in the rain): a quiet gallery or a seat with a
  // drink will do, after the calm ones.
  const extra = new Set();
  if (mood === 'rest' && fit.length < 3)
    for (const p of all) {
      const roof = nnIndoor(p),
        first = (p.experienceTypes || [])[0];
      if (fit.includes(p) || !nnFits(p, p.kind === 'eat' ? 'eat' : 'see', rain)) continue;
      if (p.kind === 'eat' ? roof > (rain ? 0 : -1) : first === 'Art' && roof > 0) extra.add(p);
    }
  fit.push(...extra);
  return fit
    .map((p) => {
      const min = nnWalk(hav(from, p)),
        parts = placeParts(p),
        late = parts && !parts[part];
      let score = min;
      // Food and evenings keep hours: a lunch spot at 9 pm, a museum after dark, often shut.
      if (late) score += mood === 'eat' || part === 3 ? 40 : 15;
      if (extra.has(p)) score += 10;
      if (saved.has(p.id)) score -= 8;
      if (S.visited.includes(p.id)) score += 25;
      if (rain && nnIndoor(p) > 0) score -= 5;
      // Known to clash with a food card at the table: last. Halal by their own word: sooner.
      if (fdClash(p)) score += 300;
      else if (fdHalalSay(p)) score -= 25;
      return { p, min, late, score };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 6);
}

// The three mood buttons inside the Today card. `stops` are today's planned places, if any.
function nnTodayHtml(c, stops = []) {
  if (!c?.items?.length || c.safari) return '';
  const next = stops.find((p) => !S.visited.includes(p.id));
  return `<div class="nn-row"><span class="nn-q">What now?</span><div class="nn-moods${S.kids === 'baby' ? ' nn-four' : ''}">${NN_MOODS.map(
    ([k, ic, label]) =>
      `<button type="button" class="nn-mood" data-action="nn-open" data-id="${c.id}" data-key="${k}"${next ? ` data-stop="${next.id}"` : ''}>${icon(ic)}<span>${label}</span></button>`,
  ).join(
    '',
  )}${S.kids === 'baby' ? `<button type="button" class="nn-mood kd-now" data-action="by-open" data-key="there" data-id="${c.id}">${icon('bottle')}<span>Baby</span></button>` : ''}</div></div>`;
}

function nnGo(from, p, ride) {
  return mapsDirections([from, p], ride ? 'transit' : 'walking');
}

function nnSheet() {
  const c = C[nnState.cid];
  if (!c) return '';
  const rain = nnRain(),
    froms = nnFroms(c),
    from = froms.find((f) => f.key === nnState.from) || froms[0],
    rows = nnList(c, nnState.mood, from, rain),
    st = S.stays[c.id];
  const tabs = NN_MOODS.map(
    ([k, ic, label]) =>
      `<button type="button" class="nn-tab${k === nnState.mood ? ' on' : ''}" data-action="nn-mood" data-key="${k}" aria-pressed="${k === nnState.mood}">${icon(ic)}<span>${label}</span></button>`,
  ).join('');
  // Back to bed is always a fine answer for a tired group.
  const home =
    nnState.mood === 'rest' && st && Number.isFinite(st.lat) && from.key !== 'stay'
      ? `<li class="nn-item nn-home"><span class="nn-pic nn-bed">${icon('moon')}</span><span class="nn-name"><b>Back to your stay</b></span><span class="nn-walk">${icon('walk')}${nnWalkText(nnWalk(hav(from, st)))}</span>${external(nnGo(from, st, nnWalk(hav(from, st)) > 45), 'Go', 'btn light small nn-go')}</li>`
      : '';
  // "Easy alone" only marks places when it sets them apart (not in Tokyo, where nearly all are).
  const soMark = rows.filter(({ p }) => p.kind === 'eat' && soEasy(p)).length * 2 < rows.length;
  const list = rows.length
    ? rows
        .map(
          ({ p, min, late }) =>
            `<li class="nn-item${late ? ' later' : ''}"><button type="button" class="nn-open" data-action="place" data-id="${p.id}" aria-label="${esc(p.name)}: details"><span class="nn-pic">${visualTag(p.id, '', true, true)}</span><span class="nn-name"><b>${esc(p.name)}</b>${fdClash(p) ? `<small class="nn-no">${icon('ban')}${esc(FD_CLASH[fdClash(p).k])}</small>` : fdHalalSay(p) ? `<small>${icon('food')}${esc(fdHalalSay(p))}</small>` : late ? `<small>${icon('clock')}${nnBest(p)}</small>` : S.saved.includes(p.id) ? `<small>${icon('heart')}Saved</small>` : soMark && p.kind === 'eat' && soEasy(p) ? `<small class="nn-solo">${icon('solo')}Easy alone</small>` : ''}</span></button><span class="nn-walk" aria-label="${min > 45 ? 'Too far to walk' : `${min} minutes on foot`}">${icon(min > 45 ? 'train' : 'walk')}${nnWalkText(min)}</span>${external(nnGo(from, p, min > 45), 'Go', 'btn light small nn-go')}</li>`,
        )
        .join('')
    : rain
      ? `<li class="nn-none">${icon('umbrella')}All out in the open here. Try Eat.</li>`
      : `<li class="nn-none">${stillNote('look', 'Nothing close for this one. Try another.')}</li>`;
  const pick = froms
    .map(
      (f) =>
        `<option value="${f.key}"${f.key === from.key ? ' selected' : ''}>${esc(f.label)}</option>`,
    )
    .join('');
  return `<div class="nn-sheet"><h2>What now?</h2><div class="nn-tabs" role="group" aria-label="Mood">${tabs}</div><div class="nn-tools"><label class="nn-from">${icon('pin')}<select id="nn-from" aria-label="Measure from">${pick}</select></label>${froms[0].key === 'here' ? '' : `<button type="button" class="nn-tool" data-action="nn-here">${icon('locate')}<span>Near me</span></button>`}<button type="button" class="nn-tool${rain ? ' on' : ''}" data-action="nn-rain" aria-pressed="${rain}">${icon('umbrella')}<span>Raining</span></button></div><ul class="nn-list">${home}${list}</ul>${nnState.mood === 'eat' && fdOwn() ? `<div class="nn-food">${icon('shield')}<span>We don’t know the kitchens. Show your card.</span>${fdButton(c)}</div>` : ''}${geAskHtml(rows)}<p class="nn-foot">${icon('clock')}Hours in Maps after Go.</p></div>`;
}

function nnRedraw() {
  const s = $('.nn-sheet');
  if (s) s.outerHTML = nnSheet();
}

function nnOpen(cid, mood, stop) {
  if (!C[cid]) return;
  nnState = { cid, mood: mood || 'eat', from: nnState.cid === cid ? nnState.from : '', stop };
  showModal(nnSheet(), 'What now?');
}

function nnLocate() {
  if (!navigator.geolocation) return toast('This browser cannot share your location.');
  const cid = nnState.cid;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const here = { cid, lat: pos.coords.latitude, lon: pos.coords.longitude };
      if (hav(here, C[cid]) > 60) return toast(`You seem to be away from ${C[cid].name}.`);
      nnHere = here;
      nnState.from = 'here';
      nnRedraw();
    },
    () => toast('Location is off. Pick a starting point instead.'),
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
  );
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="nn-"]');
  if (!b) return;
  const a = b.dataset.action;
  if (a === 'nn-open') nnOpen(b.dataset.id, b.dataset.key, b.dataset.stop);
  else if (a === 'nn-mood') {
    nnState.mood = b.dataset.key;
    nnRedraw();
  } else if (a === 'nn-rain') {
    nnSetRain(!nnRain());
    nnRedraw();
  } else if (a === 'nn-here') nnLocate();
});
document.addEventListener('change', (e) => {
  if (e.target.id !== 'nn-from') return;
  nnState.from = e.target.value;
  nnRedraw();
});
