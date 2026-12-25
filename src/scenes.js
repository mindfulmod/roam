// The drawings for quiet moments that only pages with the rest of the code show (scene() and the
// first four are in src/app/00-icons.js). Same rules: the page's own colours, a road along the
// foot, the tandem somewhere near, nothing that needs reading.
const scTree = (x, y, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${scLine('M0 0V-44M0-26L12-38M0-18L-11-29', 5)}${scFill('M0-104C26-104 38-84 33-66C46-52 32-32 12-36C4-30-6-30-13-36C-34-32-45-53-32-67C-38-86-24-104 0-104Z', 'var(--orange)', 0.55)}</g>`;
Object.assign(SCENES, {
  // A free day: a hammock between two trees, the bike left alone.
  rest: () =>
    scFar +
    scSun(446, 66) +
    scTree(196, 154, 1.15) +
    scTree(352, 154, 1.15) +
    scLine('M196 98Q216 106 226 114M352 98Q332 106 322 114', 2.5) +
    scFill('M224 112Q274 160 324 112Q274 134 224 112Z', 'var(--ink)') +
    scLine('M242 122L296 124', 9, 'var(--orange)', scRound) +
    '<circle cx="307" cy="112" r="8" fill="var(--ink)"/>' +
    scLine('M298 107Q309 98 318 110', 4.5, 'var(--orange)', scRound) +
    scBike(36, 154) +
    scRoad('M-6 162H486'),
  // Before the first place: both on the bike by milestone nought, the pins ahead still hollow.
  start: () =>
    scFar +
    scBike(44, 154, { who: 1 }) +
    scFill('M172 154V122a17 17 0 0 1 34 0V154Z', 'var(--ink)') +
    '<ellipse cx="189" cy="128" rx="6" ry="9" stroke="var(--paper)" stroke-width="3.5"/>' +
    [
      [262, 128, 1],
      [336, 104, 0.85],
      [402, 78, 0.7],
    ]
      .map(
        ([x, y, s]) =>
          `<g transform="translate(${x} ${y}) scale(${s})">${scLine('M0 0C-14-18-18-26-18-34a18 18 0 0 1 36 0C18-26 14-18 0 0Z', 3.5, 'var(--orange)', 'stroke-dasharray="6 5"')}<circle cy="-34" r="5" fill="var(--orange)"/></g>`,
      )
      .join('') +
    scLine('M262 138Q300 140 336 114T402 88T470 60', 3.5, 'var(--ink)', scDots) +
    scRoad('M-6 162H486'),
  // Kept for the people it belongs to: a garden gate, a lamp lit, a house past the hedge.
  gate: () =>
    scFar +
    scFill('M252 98L300 60L348 98V154H252Z', 'var(--orange)', 0.55) +
    scFill('M242 100L300 52L358 100L350 107L300 66L250 107Z', 'var(--ink)') +
    scFill('M288 96h24v22h-24Z', 'var(--paper)') +
    scLine('M300 96V118M288 107H312', 2) +
    scFill(
      'M150 154V118Q162 104 176 114Q190 102 204 114Q222 104 230 120V154Z',
      'var(--ink)',
      0.85,
    ) +
    scFill(
      'M330 154V120Q342 104 358 114Q374 102 390 114Q410 104 420 120V154Z',
      'var(--ink)',
      0.85,
    ) +
    scLine('M238 156V104M322 156V104', 8) +
    scLine(
      'M242 118Q280 98 318 118M242 146H318M256 113V152M272 108V152M288 108V152M304 113V152',
      4,
      'var(--orange)',
    ) +
    scFill('M230 92h16l4 12h-24ZM232 90L238 82L244 90Z') +
    scBike(28, 154) +
    scRoad('M-6 162H486'),
  // Nothing from friends yet: a letterbox by the road, its flag up, one letter on the wing.
  post: () =>
    scFar +
    scSun(70, 88) +
    scLine('M286 156V104', 8) +
    scFill('M238 104V80a22 22 0 0 1 22-22H326V104Z', 'var(--ink)') +
    scFill('M238 104V80a22 22 0 0 1 44 0V104Z') +
    scLine('M250 82H270', 3.5, 'var(--paper)', 'stroke-linecap="round"') +
    scLine('M306 82V38', 4, 'var(--orange)') +
    scFill('M306 36H328L322 45L328 54H306Z') +
    `<g class="sc-fly"><g transform="rotate(-10 176 64)">${scFill('M152 48H200V80H152Z', 'var(--paper)')}${scLine('M152 48H200V80H152ZM152 49L176 68L200 49', 3, 'var(--ink)', 'stroke-linejoin="round"')}</g>${scLine('M150 58Q134 36 116 42Q132 46 138 62M202 48Q214 26 232 30Q218 38 216 54', 3.5, 'var(--ink)', scRound)}</g>` +
    scLine('M124 96Q100 112 72 104', 3, 'var(--ink)', scDots) +
    scBike(354, 154) +
    scRoad('M-6 162H486'),
  // Looked everywhere: a lookout's telescope over empty hills.
  look: () =>
    scFar +
    scSun(396, 88) +
    scLine('M192 156L212 100M232 156L212 100M212 100V152', 5) +
    `<g transform="rotate(-14 212 88)">${scFill('M168 78H236V100H168Z', 'var(--ink)')}${scFill('M236 72H266V106H236Z')}${scFill('M156 82H168V96H156Z')}</g>` +
    scLine('M284 62L316 48M288 74L330 70M286 86L318 92', 3.5, 'var(--ink)', scDots) +
    scLine('M322 26q8-8 14 0q7-8 14 0M366 44q6-6 11 0q5-6 11 0', 3, 'var(--ink)', scRound) +
    scBike(34, 154) +
    scRoad('M-6 162H486'),
  // Out of reach for now: a town high on its hill, the road winding up to it.
  far: () =>
    scFar +
    scFill(
      'M210 162Q300 150 336 82Q352 58 392 58Q432 58 446 86Q460 130 486 146V162Z',
      'var(--orange)',
      0.5,
    ) +
    scFill('M356 62V40H368V28L376 16L384 28V40H392V34H410V62Z', 'var(--ink)') +
    scFill('M362 46h6v8h-6ZM397 42h6v8h-6Z', 'var(--paper)') +
    scLine('M250 152Q330 150 372 132T356 108T410 88T384 66', 4, 'var(--ink)', scDots) +
    scBike(60, 154, { who: 1 }) +
    scRoad('M-6 162H486'),
  // Room for more: an open suitcase, a ticket and a heart on their way in.
  case: () =>
    scFar +
    scSun(74, 92) +
    scFill('M212 112L226 60H350L364 112Z', 'var(--orange)', 0.55) +
    scLine('M212 112L226 60H350L364 112', 4, 'var(--ink)', 'stroke-linejoin="round"') +
    scFill('M204 110H372V154H204Z', 'var(--ink)') +
    scLine('M232 112V152M344 112V152', 5, 'var(--orange)') +
    scLine('M274 126V134H302V126', 4, 'var(--paper)', 'stroke-linejoin="round"') +
    `<g class="sc-fly"><g transform="rotate(-9 262 72)">${scFill('M236 56H290V68a5 5 0 0 0 0 10V90H236V78a5 5 0 0 0 0-10Z', 'var(--paper)')}${scLine('M236 56H290V68a5 5 0 0 0 0 10V90H236V78a5 5 0 0 0 0-10Z', 3)}${scLine('M274 60V88', 2.5, 'var(--orange)', 'stroke-dasharray="4 4"')}</g>${scFill('M322 92C300 78 304 58 316 59Q321 60 322 66Q324 60 329 59C341 59 344 78 322 92Z')}</g>` +
    scRoad('M-6 162H486'),
  // A photo that is not here: a camera on its strap, lens closed.
  photo: () =>
    scFar +
    scSun(392, 84) +
    scLine('M188 84Q240 6 292 84', 3.5, 'var(--ink)') +
    scFill(
      'M172 86a8 8 0 0 1 8-8H208L216 66H264L272 78H300a8 8 0 0 1 8 8V146a8 8 0 0 1-8 8H180a8 8 0 0 1-8-8Z',
      'var(--ink)',
    ) +
    '<circle cx="240" cy="114" r="28" fill="var(--paper)"/><circle cx="240" cy="114" r="22" fill="var(--orange)"/>' +
    scLine('M224 116Q240 128 256 116', 4, 'var(--paper)', scRound) +
    scFill('M284 88h14v8h-14Z') +
    scRoad('M-6 162H486'),
});
// A trip with no place logged on it yet.
const tlNoneBox = (log) =>
  stillBox(
    'start',
    'Nothing logged yet',
    'Tap “I’m here” as you go. Your story builds itself.',
    `<a class="btn" href="${esc(log)}">Log the trip</a>`,
  );
