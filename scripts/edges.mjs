// Draws the app's own edges and lines (src/edges.css): the outline of every card, button, box
// and row, as small pictures the styles stretch round an element with border-image.
//   node scripts/edges.mjs
// Re-run it after changing a drawing here. The names:
//   --edge-card   a map's outline; at the top left corner it opens into two lanes, as in the logo
//   --edge-ticket the plain outline, for a card with a photo in its corner (-small for tiles)
//   --edge-plate  a road sign: an outline with a second, finer one inside. Buttons, chips, tiles
//   --edge-hot    the same sign in orange, under a pointer or a thumb
//   --edge-hot-card  a card's outline in orange, when it is the one picked or needs you
//   --edge-sign   the white inner line of a solid orange sign
//   --edge-field  a line on a landing card: letter marks along the foot. Text boxes and lists
//   --edge-write  the same box while someone is writing in it: its foot is a two-lane road
//   --edge-slot   photo corners with dots between: something can go here
//   --edge-stub   punched holes all the way round, as on a sheet of stamps. Small facts
//   --edge-map    the measured frame round a printed map, light and dark by turns (5px wide)
//   --row-t/-b    a road's centre line, between two rows (above or under an element)
//   --tear-t/-b/-l/-r  a row of punched holes, where a ticket tears
// The corners are drawn for --r-card and --r-plate, so an element with an edge takes that radius.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const R_CARD = 16,
  R_PLATE = 11;
const url = (w, h, body) =>
  `url('data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' fill='none'>${body}</svg>`
    .replace(/'/g, '%27')
    .replace(/#/g, '%23')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E')
    .replace(/ /g, '%20')}')`;
const box = (s, i, r) =>
  `<rect x='${i}' y='${i}' width='${s - 2 * i}' height='${s - 2 * i}' rx='${r - i}'/>`;
const g = (colour, opacity, width, body) =>
  `<g stroke='${colour}' stroke-opacity='${opacity}' stroke-width='${width}'>${body}</g>`;
// Round a corner at the top left, `i` in from the edge, with legs as long as `len`.
const bend = (i, r, len) =>
  `<path d='M${i} ${len}V${r}A${r - i} ${r - i} 0 0 1 ${r} ${i}H${len}'/>`;

function edges({ ink, accent, paper, line, fine }) {
  const card = 80,
    plate = 40,
    slot = 46;
  // The second lane runs beside the outline round the corner and joins it at both ends.
  const slip = `<path d='M1 34C1 28.5 4.5 28.5 4.5 23V16A11.5 11.5 0 0 1 16 4.5H23C28.5 4.5 28.5 1 34 1'/>`;
  const field = (foot) => g(ink, line, 1.2, box(plate, 0.6, R_PLATE)) + foot;
  const around = (pic, slice, repeat = 'stretch') => `${pic} ${slice} / ${slice}px / 0 ${repeat}`;
  // One corner of a photo mount, then turned round to the other three.
  const mount = [0, 90, 180, 270]
    .map(
      (a) =>
        `<path transform='rotate(${a} ${slot / 2} ${slot / 2})' d='M.8 18V${R_PLATE}A${R_PLATE - 0.8} ${R_PLATE - 0.8} 0 0 1 ${R_PLATE} .8H18'/>`,
    )
    .join('');
  const dots = [0, 90, 180, 270]
    .map((a) => `<circle transform='rotate(${a} 23 23)' cx='23' cy='1.2' r='1'/>`)
    .join('');
  // Holes along the edge of a stub: seven round each corner, one for each stretch between.
  const stub = 38;
  const corner = [
    [1.4, 15.6],
    [1.6, 10.2],
    [3.9, 5.2],
    [8.2, 2.1],
    [13.4, 1.4],
  ];
  const holesRound = [0, 90, 180, 270]
    .map(
      (a) =>
        `<g transform='rotate(${a} 19 19)'>${corner.map(([x, y]) => `<circle cx='${x}' cy='${y}' r='1'/>`).join('')}<circle cx='19' cy='1.4' r='1'/></g>`,
    )
    .join('');
  const mapFrame =
    `<rect width='34' height='34' fill='${paper}'/><g fill='${ink}' fill-opacity='.56'>${[0, 90, 180, 270].map((a) => `<path transform='rotate(${a} 17 17)' d='M0 0H5V5H0ZM11 1.4H23V3.6H11Z'/>`).join('')}</g>` +
    g(ink, 0.5, 0.8, box(34, 0.4, 0.4) + box(34, 4.6, 4.6));
  const holes = `<circle cx='4' cy='2' r='1.3' fill='${ink}' fill-opacity='${line + 0.1}'/>`;
  const holesUp = `<circle cx='2' cy='4' r='1.3' fill='${ink}' fill-opacity='${line + 0.1}'/>`;
  const lane = `<path d='M0 .5H28' stroke='${ink}' stroke-opacity='${line * 0.7}' stroke-width='1'/>`;
  return {
    'edge-card': around(
      url(
        card,
        card,
        g(ink, line, 1.2, box(card, 0.6, R_CARD)) +
          g(ink, 1, 1.8, bend(0.9, R_CARD, 34)) +
          g(accent, 1, 1.8, slip),
      ),
      35,
    ),
    'edge-ticket': around(url(card, card, g(ink, line, 1.2, box(card, 0.6, R_CARD))), 24),
    'edge-ticket-small': around(url(plate, plate, g(ink, line, 1.2, box(plate, 0.6, R_PLATE))), 14),
    'edge-plate': around(
      url(
        plate,
        plate,
        g(ink, line + 0.08, 1.2, box(plate, 0.6, R_PLATE)) +
          g(ink, fine, 1, box(plate, 3.5, R_PLATE)),
      ),
      14,
    ),
    'edge-hot': around(
      url(
        plate,
        plate,
        g(accent, 1, 1.5, box(plate, 0.75, R_PLATE)) + g(accent, 0.45, 1, box(plate, 3.5, R_PLATE)),
      ),
      14,
    ),
    'edge-hot-card': around(
      url(card, card, g(accent, 1, 1.6, box(card, 0.8, R_CARD)) + g(accent, 1, 1.8, slip)),
      35,
    ),
    'edge-sign': around(url(plate, plate, g('#ffffff', 0.6, 1, box(plate, 2.9, R_PLATE))), 14),
    'edge-stub': around(
      url(stub, stub, `<g fill='${ink}' fill-opacity='${line + 0.02}'>${holesRound}</g>`),
      16,
      'round',
    ),
    'edge-field': around(
      url(plate, plate, field(g(ink, line + 0.08, 1.2, `<path d='M20 40V36'/>`))),
      14,
      'round',
    ),
    'edge-write': around(
      url(
        plate,
        plate,
        field(
          g(ink, 1, 1.9, `<path d='M.95 29A10 10 0 0 0 11 39.05H29A10 10 0 0 0 39.05 29'/>`) +
            g(accent, 1, 1.9, `<path d='M6 34Q8 35.4 11 35.4H29Q32 35.4 34 34'/>`),
        ),
      ),
      14,
    ),
    'edge-slot': around(
      url(slot, slot, g(ink, 0.62, 1.6, mount) + `<g fill='${ink}' fill-opacity='.4'>${dots}</g>`),
      19,
      'round',
    ),
    'edge-map': `${url(34, 34, mapFrame)} 5 / 5px / 0 round`,
    'row-t': `${url(32, 4, lane)} 2 0 0 / 2px 0 0 / 0 round`,
    'row-b': `${url(32, 4, lane.replace('M0 .5', 'M0 3.5'))} 0 0 2 / 0 0 2px / 0 round`,
    'tear-t': `${url(8, 8, holes)} 4 0 0 / 4px 0 0 / 0 round`,
    'tear-b': `${url(8, 8, holes.replace(`cy='2'`, `cy='6'`))} 0 0 4 / 0 0 4px / 0 round`,
    'tear-l': `${url(8, 8, holesUp)} 0 0 0 4 / 0 0 0 4px / 0 round`,
    'tear-r': `${url(8, 8, holesUp.replace(`cx='2'`, `cx='6'`))} 0 4 0 0 / 0 4px 0 0 / 0 round`,
  };
}
const LIGHT = edges({
  ink: '#22201d',
  accent: '#c8501f',
  paper: '#ffffff',
  line: 0.34,
  fine: 0.13,
});
const DARK = edges({ ink: '#e9e4dc', accent: '#e7764b', paper: '#1c1c1b', line: 0.3, fine: 0.14 });
// The cut edge of a photographic print, with its mat: only stories use it, so it is a late file.
//   --edge-print  scallops all the way round, filled with the mat's own colour (7px wide)
function print({ ink, mat, line }) {
  const S = 28,
    W = 7,
    // Seven bumps along each side, two of them the corners.
    wave = 'q1.75 -2.2 3.5 0'.repeat(7);
  const quarter = (a) =>
    `<path transform='rotate(${a} ${S / 2} ${S / 2})' d='M1.75 1.75${wave}L${S - W} ${W}H${W}Z' fill='${mat}'/>` +
    `<path transform='rotate(${a} ${S / 2} ${S / 2})' d='M1.75 1.75${wave}' stroke='${ink}' stroke-opacity='${line}' stroke-width='.9' stroke-linejoin='round'/>`;
  return {
    'edge-print': `${url(S, S, [0, 90, 180, 270].map(quarter).join(''))} ${W} / ${W}px / 0 round`,
  };
}
const rows = (o, pad) =>
  Object.entries(o)
    .map(([k, v]) => `${pad}--${k}: ${v};\n`)
    .join('');
await writeFile(
  path.join(root, 'src/edges.css'),
  `/* The app's own edges and lines. Drawn by scripts/edges.mjs: change them there, not here. */
:root {
  --r-card: ${R_CARD}px;
  --r-plate: ${R_PLATE}px;
  /* A milestone: arched top, nearly flat foot. Behind icons and step numbers. */
  --r-stone: 50% 50% 18% 18%;
${rows(LIGHT, '  ')}}
:root[data-theme='dark'] {
${rows(DARK, '  ')}}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
${rows(DARK, '    ')}  }
}
`,
);
const PRINT = print({ ink: '#22201d', mat: '#ffffff', line: 0.38 }),
  PRINT_DARK = print({ ink: '#e9e4dc', mat: '#2b2826', line: 0.34 });
await writeFile(
  path.join(root, 'src/print-edge.css'),
  `/* The cut edge and mat of a photographic print. Drawn by scripts/edges.mjs: change it there. */
:root {
  --mat: #ffffff;
${rows(PRINT, '  ')}}
:root[data-theme='dark'] {
  --mat: #2b2826;
${rows(PRINT_DARK, '  ')}}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
    --mat: #2b2826;
${rows(PRINT_DARK, '    ')}  }
}
`,
);
