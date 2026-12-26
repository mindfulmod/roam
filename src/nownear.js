// "What now?" on Today: a tired group picks the next few hours in one tap. Three moods (eat,
// rest, see) open a short list of the city's places nearest to where you are, with walking
// minutes and a Go button for walking directions. A rain toggle swaps in places under a roof.
// No opening hours in our data, so nothing here claims a place is open: places whose best time
// is another part of the day drop down the list (a dinner spot at 10 am), and Go opens Maps,
// which shows the hours. The sheet itself is in src/nownearsheet.js.

const NN_MOODS = [
  ['eat', 'food', 'Eat'],
  ['rest', 'cup', 'Rest'],
  ['see', 'eye', 'See'],
];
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

// Walking minutes: streets wind, so a quarter more than the straight line, at 4.5 km an hour.
function nnWalk(km) {
  return Math.max(1, Math.round((km * 1.25 * 60) / 4.5));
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
