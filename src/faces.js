// Our own avatars. Every person is a milestone, the rounded stone beside a road: an arched window
// with a two-lane road along its foot. In a row the feet meet, so friends stand on one road.
//
// What is in the window is a short code, kept on the profile and drawn here as SVG:
//   p.<tone>.<hair>.<hair colour>.<hat>.<glasses>.<beard>.<clothes>.<colour>.<behind>   a person
//   a.<animal>.<hat>.<glasses>.<clothes>.<colour>.<behind>                             an animal
// Anyone who has not made one keeps a stone with their initial cut in it: we never guess what a
// real person looks like. The backdrop is always the person's own colour (--who), the one their
// stops and trips carry elsewhere.
//
// Drawn on a 100 grid. Marks in .fc-fine are left out at the smallest sizes (faces.css), where
// the shape of the hair, hat or ears and one colour are what the eye can hold.

const FC_TONES = [
  '#fbdcc4',
  '#f1c3a0',
  '#e0a57c',
  '#c98a5e',
  '#a96b43',
  '#87502f',
  '#653a22',
  '#472817',
];
const FC_HAIRS = [
  '#231d1b',
  '#46301f',
  '#76492a',
  '#b0713a',
  '#dda94f',
  '#b5452a',
  '#8f8a84',
  '#ece7df',
  '#d9698b',
  '#3f7f8c',
];
// Coats, hats and scarves: the road orange first, then the colours of signs and stamps.
const FC_COATS = [
  '#e2622d',
  '#f0b53c',
  '#f4ecdd',
  '#2a2724',
  '#3d7f6e',
  '#3f76ad',
  '#a3476b',
  '#8c5a3c',
];

const fcInk = '#2a2724';
const fcLine = (d, w = 3, c = fcInk, more = '') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const fcFill = (d, c, more = '') => `<path d="${d}" fill="${c}"${more}/>`;
const fcDot = (x, y, r, c = fcInk) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const fcFine = (s) => `<g class="fc-fine">${s}</g>`;
// The parting line of the logo's two lanes, combed through hair, hats and clothes.
const fcLane = (d, w = 1.8, c = '#fff', o = 0.42) => fcFine(fcLine(d, w, c, ` opacity="${o}"`));
const fcShade = (d, o = 0.16) => fcFill(d, '#1b1410', ` opacity="${o}"`);
const fcDark = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 10 < 110;
};

// ---------------------------------------------------------------- behind
const FC_BEHIND = [
  ['Open road', () => fcFill('M0 62Q28 46 54 58T100 50V100H0Z', '#000', ' opacity=".16"')],
  [
    'Mountains',
    () =>
      fcFill('M-20 76 13 24 34 58 50 40 64 58 86 16 122 76V100H-20Z', '#000', ' opacity=".2"') +
      fcFill(
        'M13 24 21 37 16 35 12 40 8 35 4 38ZM86 16 95 31 90 29 86 34 82 28 77 33Z',
        '#fff',
        ' opacity=".8"',
      ),
  ],
  [
    'Sun',
    () =>
      fcFill('M50 -6A44 44 0 1 0 50 82 44 44 0 1 0 50 -6Z', '#ffe2a6', ' opacity=".34"') +
      fcFill('M50 6A32 32 0 1 0 50 70 32 32 0 1 0 50 6Z', '#ffe2a6', ' opacity=".4"'),
  ],
  [
    'Sea',
    () =>
      fcFill('M0 50H100V100H0Z', '#000', ' opacity=".18"') +
      fcLine(
        'M2 58q6-5 12 0t12 0M74 60q6-5 12 0t12 0M4 70q6-5 12 0M84 72q6-5 12 0',
        2.4,
        '#fff',
        ' opacity=".6"',
      ),
  ],
  [
    'City',
    () =>
      fcFill(
        'M0 48H10V30H22V44H28V20H33V12H36V20H40V100H0ZM100 40H92V24H80V36H74V50H64V100H100Z',
        '#000',
        ' opacity=".2"',
      ) +
      fcFine(
        fcFill('M13 36h3v4h-3zM13 45h3v4h-3zM84 30h3v4h-3zM84 39h3v4h-3zM91 48h3v4h-3z', '#ffe2a6'),
      ),
  ],
  [
    'Night',
    () =>
      fcFill('M0 0H100V100H0Z', '#12131c', ' opacity=".42"') +
      fcFill('M84 12A11 11 0 1 0 92 30 9 9 0 0 1 84 12Z', '#ffe2a6') +
      fcFine(
        [
          [14, 26, 1.8],
          [24, 14, 1.4],
          [10, 46, 1.4],
          [90, 46, 1.6],
          [70, 8, 1.4],
        ]
          .map(([x, y, r]) => fcDot(x, y, r, '#fff'))
          .join(''),
      ),
  ],
];

// ---------------------------------------------------------------- clothes
const fcCoat = 'M8 104C8 86 24 78 40 76H60C76 78 92 86 92 104Z';
const FC_WEAR = [
  // The scarf is a road: two lanes with a painted line, wound once and left to fly.
  [
    'Road scarf',
    (c, dark) =>
      fcFill(fcCoat, dark ? '#4a443e' : fcInk) +
      fcFill('M31 73Q50 86 69 73L72 83Q50 97 28 83Z', c) +
      fcFill('M61 82 74 79 80 100H66Z', c) +
      fcShade('M61 82 66 81 71 100H66Z', 0.2) +
      fcFine(
        fcLine(
          'M31 79Q50 91 69 79',
          1.8,
          dark ? '#fff' : fcInk,
          ' stroke-dasharray="5 4" opacity=".7"',
        ),
      ),
  ],
  [
    'Backpack',
    (c, dark) =>
      fcFill(fcCoat, c) +
      fcFill('M40 76Q50 88 60 76L58 74H42Z', '#000', ' opacity=".18"') +
      fcLine('M27 80 31 104M73 80 69 104', 8, dark ? '#e8dfcf' : fcInk) +
      fcFine(fcLine('M27 80 31 104M73 80 69 104', 1.6, dark ? fcInk : '#f7f4ee', ' opacity=".8"')),
  ],
  [
    'Collar',
    (c, dark) =>
      fcFill(fcCoat, c) +
      fcFill('M39 74 50 88 40 94 29 79ZM61 74 50 88 60 94 71 79Z', dark ? '#f4ecdd' : '#fff') +
      fcFine(fcDot(50, 95, 1.7, dark ? '#f4ecdd' : fcInk)),
  ],
  [
    'Stripes',
    (c) =>
      fcFill(fcCoat, '#f7f1e6') +
      fcLine('M20 86Q50 96 80 86M11 97Q50 108 89 97', 5.5, c === '#f4ecdd' ? fcInk : c) +
      fcLine('M38 77Q50 88 62 77', 4, c === '#f4ecdd' ? fcInk : c),
  ],
  [
    'Parka',
    (c, dark) =>
      fcFill(fcCoat, c) +
      fcFill(
        'M24 80C22 66 32 62 36 66 40 78 60 78 64 66 68 62 78 66 76 80 66 92 34 92 24 80Z',
        '#efe3cc',
      ) +
      fcFill('M36 70Q50 86 64 70L62 80Q50 88 38 80Z', '#d2bf9d') +
      fcFine(fcLine('M50 89V104', 2, dark ? '#fff' : fcInk, ' opacity=".6"')),
  ],
  [
    'Camera',
    (c, dark) =>
      fcFill(fcCoat, c) +
      fcFill('M39 75Q50 87 61 75Z', '#000', ' opacity=".16"') +
      fcLine('M34 77 45 94M66 77 55 94', 3, dark ? '#e8dfcf' : fcInk),
  ],
];

// ---------------------------------------------------------------- hair: [name, behind, in front]
const fcCap =
  'M27 45C24 18 40 12 50 12S76 18 73 45C70 36 66 32 60 31 50 33 40 32 34 33 30 36 28 40 27 45Z';
const FC_HAIR = [
  ['Short', null, (c) => fcFill(fcCap, c) + fcLane('M34 24Q46 16 62 20')],
  [
    'Swept',
    null,
    (c) =>
      fcFill(
        'M27 46C22 26 30 16 42 15 50 6 74 8 75 26 76 34 74 40 73 46 71 38 69 34 66 31 54 34 42 32 36 26 34 34 29 38 27 46Z',
        c,
      ) + fcLane('M40 20Q54 26 68 22M44 14Q56 14 66 16'),
  ],
  [
    'Buzz',
    null,
    (c) =>
      fcFill(
        'M28 42C27 22 38 16 50 16S73 22 72 42C69 34 66 29 60 28H40C34 29 31 34 28 42Z',
        c,
        ' opacity=".86"',
      ),
  ],
  [
    'Curls',
    null,
    (c) =>
      [
        [31, 36, 8],
        [29, 26, 8.5],
        [37, 17, 9],
        [49, 13, 10],
        [62, 16, 9.5],
        [70, 25, 9],
        [69, 36, 8],
        [44, 24, 9],
        [57, 24, 9],
      ]
        .map(([x, y, r]) => fcDot(x, y, r, c))
        .join('') +
      fcLane('M34 20a5 5 0 0 1 8-3M50 10a6 6 0 0 1 8 3M64 24a5 5 0 0 1 7 4M42 26a5 5 0 0 1 7-1'),
  ],
  [
    'Afro',
    (c) =>
      fcFill('M50 2C24 2 12 20 14 40 15 56 26 64 34 64H66C74 64 85 56 86 40 88 20 76 2 50 2Z', c),
    (c) =>
      fcFill('M27 44C28 30 38 25 50 25S72 30 73 44C77 26 66 14 50 14S23 26 27 44Z', c) +
      fcLane('M22 26Q32 10 50 9M78 30Q74 20 66 14'),
  ],
  [
    'Bob',
    (c) => fcFill('M50 10C28 10 21 26 22 46L19 68H40V50H60V68H81L78 46C79 26 72 10 50 10Z', c),
    (c) =>
      fcFill('M27 46C24 20 38 12 50 12S76 20 73 46C72 38 70 34 68 32H32C30 34 28 38 27 46Z', c) +
      fcLane('M50 13V31M39 16V31M61 16V31'),
  ],
  [
    'Long',
    (c) =>
      fcFill('M50 9C28 9 21 26 22 46 23 64 16 76 14 90H86C84 76 77 64 78 46 79 26 72 9 50 9Z', c),
    (c) =>
      fcFill('M27 48C24 20 38 11 50 11S76 20 73 48C72 36 62 34 52 20 46 32 30 34 27 48Z', c) +
      fcLane('M31 28Q38 17 48 15M69 28Q64 18 55 15'),
  ],
  [
    'Waves',
    (c) =>
      fcFill(
        'M48 8C28 8 20 22 22 36 14 42 24 50 18 58 10 66 22 72 16 82 30 92 38 84 38 70H62C62 84 70 92 84 82 78 72 90 66 82 58 76 50 86 42 78 36 80 22 70 8 48 8Z',
        c,
      ),
    (c) =>
      fcFill('M27 46C22 20 36 11 50 11S78 20 73 46C71 38 68 30 60 24 50 34 32 32 27 46Z', c) +
      fcLane('M30 32Q34 20 46 16M58 17Q68 21 70 31'),
  ],
  [
    'Bun',
    (c) => fcDot(50, 9, 10.5, c),
    (c) =>
      fcFill('M27 45C25 24 36 15 50 15S75 24 73 45C70 34 60 29 50 29S30 34 27 45Z', c) +
      fcLane('M34 27Q42 19 50 18M66 27Q58 19 50 18M44 7Q50 3 56 7'),
  ],
  [
    'Ponytail',
    (c) =>
      fcFill('M64 14C84 8 96 24 90 44 88 56 92 62 88 72 76 68 74 54 77 42 79 30 74 26 64 24Z', c) +
      fcLane('M76 18Q88 26 84 44 82 56 86 66'),
    (c) =>
      fcFill('M27 45C24 22 36 13 50 13S76 22 73 45C70 34 62 28 52 28 40 28 30 34 27 45Z', c) +
      fcLane('M34 26Q46 16 64 20'),
  ],
  [
    'Braids',
    (c) =>
      [
        [25, 54],
        [23, 64],
        [21, 74],
        [19, 84],
        [75, 54],
        [77, 64],
        [79, 74],
        [81, 84],
      ]
        .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="6.6" ry="6.4" fill="${c}"/>`)
        .join('') + fcLane('M19 60q6 4 9-1M17 70q6 4 9-1M72 59q3 5 9 1M74 69q3 5 9 1'),
    (c) =>
      fcFill('M27 50C22 22 36 12 50 12S78 22 73 50C72 38 62 33 50 24 38 33 28 38 27 50Z', c) +
      fcLane('M50 13V24'),
  ],
  [
    'Locs',
    (c) => fcLine('M28 30 21 72M35 26 30 76M72 30 79 72M65 26 70 76', 8.5, c),
    (c) =>
      fcFill('M26 44C23 20 36 11 50 11S77 20 74 44C70 34 62 31 50 31S30 34 26 44Z', c) +
      fcLane('M34 30 40 15M44 28 47 13M56 28 53 13M66 30 60 15'),
  ],
  [
    'Headscarf',
    (c, k) =>
      fcFill('M50 8C26 8 20 26 21 46 21 66 15 78 14 92H86C85 78 79 66 79 46 80 26 74 8 50 8Z', k),
    (c, k) =>
      `<path fill-rule="evenodd" fill="${k}" d="M50 8C27 8 21 26 22 44 23 66 34 80 50 82 66 80 77 66 78 44 79 26 73 8 50 8ZM50 25C62 25 68 32 68 46 68 60 60 69 50 69S32 60 32 46C32 32 38 25 50 25Z"/>` +
      fcFill('M30 66Q50 86 74 62L84 92H26Z', k) +
      fcShade('M32 68Q50 86 73 64 66 84 48 88 38 84 32 68Z', 0.16) +
      fcFine(
        fcLine(
          'M28 30Q34 16 50 15M36 80Q58 86 74 72',
          1.8,
          fcDark(k) ? '#fff' : fcInk,
          ' opacity=".4"',
        ),
      ),
  ],
  [
    'Turban',
    null,
    (c, k) =>
      fcFill('M25 40C16 20 32 4 50 4S84 20 75 40C68 32 58 27 50 25 42 27 32 32 25 40Z', k) +
      fcShade(
        'M25 40C36 30 58 26 73 14 80 24 78 34 75 40 68 32 58 27 50 25 42 27 32 32 25 40Z',
        0.14,
      ) +
      fcFine(
        fcLine(
          'M27 30Q46 22 64 8M31 18Q42 14 52 6M58 26Q70 22 76 28',
          1.8,
          fcDark(k) ? '#fff' : fcInk,
          ' opacity=".42"',
        ),
      ),
  ],
  ['None', null, () => fcFine(fcLine('M38 22Q44 18 50 18', 2.4, '#fff', ' opacity=".4"'))],
];
const FC_WRAPS = ['Headscarf', 'Turban'];
const fcWrap = (i) => FC_WRAPS.includes(FC_HAIR[i][0]);

// ---------------------------------------------------------------- hats: [name, drawing]
const FC_HATS = [
  ['None', null],
  [
    'Beanie',
    (c, dark) =>
      fcDot(50, 4, 6.5, dark ? '#f4ecdd' : fcInk) +
      fcFill('M26 32C24 12 38 6 50 6S76 12 74 32Z', c) +
      fcFill(
        'M23 27H77A3 3 0 0 1 80 30V36A3 3 0 0 1 77 39H23A3 3 0 0 1 20 36V30A3 3 0 0 1 23 27Z',
        dark ? '#f4ecdd' : fcInk,
      ) +
      fcFine(
        fcLine(
          'M30 29v8M38 29v8M46 29v8M54 29v8M62 29v8M70 29v8',
          1.6,
          dark ? fcInk : '#f7f4ee',
          ' opacity=".55"',
        ),
      ),
  ],
  [
    'Cap',
    (c, dark) =>
      fcFill('M26 33C24 12 38 7 50 7S76 12 74 33Z', c) +
      fcFill('M24 30Q50 24 78 30 92 33 95 39 72 36 50 36 34 36 24 38Z', dark ? '#f4ecdd' : fcInk) +
      fcFine(
        fcDot(50, 7.5, 2.4, dark ? '#f4ecdd' : fcInk) +
          fcLine(
            'M50 9V26M37 12Q34 20 35 28M63 12Q66 20 65 28',
            1.5,
            dark ? '#fff' : fcInk,
            ' opacity=".4"',
          ),
      ),
  ],
  [
    'Sun hat',
    (c, dark) =>
      `<ellipse cx="50" cy="33" rx="43" ry="8.5" fill="${c}"/>` +
      fcFill('M29 32C28 12 38 7 50 7S72 12 71 32Q50 39 29 32Z', c) +
      fcFill('M29 25Q50 32 71 25L71 32Q50 39 29 32Z', dark ? '#f4ecdd' : fcInk),
  ],
  // For the ones who take the name at its word.
  [
    'Bike helmet',
    (c, dark, strap) =>
      (strap ? fcLine('M27 36 38 66M73 36 62 66', 2.6, fcInk) : '') +
      fcFill('M22 37C18 12 36 4 50 4S82 12 78 37Q50 27 22 37Z', c) +
      fcFill(
        'M34 13Q30 20 30 27L36 25Q36 18 40 11ZM47 8H53V22H47ZM66 13Q70 20 70 27L64 25Q64 18 60 11Z',
        dark ? '#f4ecdd' : fcInk,
      ),
  ],
  [
    'Headband',
    (c, dark) =>
      fcFill('M26 29Q50 21 74 29L74 37Q50 29 26 37Z', c) +
      fcFine(
        fcLine(
          'M28 33Q50 25 72 33',
          1.7,
          dark ? '#fff' : fcInk,
          ' stroke-dasharray="5 4" opacity=".75"',
        ),
      ),
  ],
  [
    'Headphones',
    (c) =>
      fcLine('M24 46C20 14 38 6 50 6S80 14 76 46', 5.5, fcInk) +
      fcFill(
        'M18 40H27A3 3 0 0 1 30 43V55A3 3 0 0 1 27 58H24A6 6 0 0 1 18 52ZM82 40H73A3 3 0 0 0 70 43V55A3 3 0 0 0 73 58H76A6 6 0 0 0 82 52Z',
        c === fcInk ? '#f4ecdd' : c,
      ),
  ],
];
const FC_OPEN = ['None', 'Headband', 'Headphones']; // hats the hair shows above

const FC_SPECS = [
  ['None', null],
  [
    'Round',
    () =>
      fcFill(
        'M33 47a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0ZM50 47a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0Z',
        '#fff',
        ' opacity=".28"',
      ) +
      fcLine(
        'M32.5 47a8.2 8.2 0 1 0 16.4 0 8.2 8.2 0 1 0-16.4 0ZM51.1 47a8.2 8.2 0 1 0 16.4 0 8.2 8.2 0 1 0-16.4 0ZM48.9 46h2.2',
        2.4,
      ),
  ],
  [
    'Square',
    () => fcLine('M31.5 41H48V52.5H34.5L31.5 49ZM52 41H68.5V49L65.5 52.5H52ZM48 44h4', 2.6),
  ],
  [
    'Sunglasses',
    () =>
      fcFill(
        'M29 41H71V46C71 53 65 55 60 54.5 54 54 52.5 50 51.5 46H48.5C47.5 50 46 54 40 54.5 35 55 29 53 29 46Z',
        '#1c1917',
      ) + fcLine('M34 45.5 38 44M56 45.5 60 44', 2, '#fff', ' opacity=".6"'),
  ],
];
const FC_BEARDS = [
  ['None', null],
  [
    'Moustache',
    (c) =>
      fcFill(
        'M50 56.5C45 54 39 56 36 61 42 63.5 47 62 50 59.5 53 62 58 63.5 64 61 61 56 55 54 50 56.5Z',
        c,
      ),
  ],
  [
    'Short',
    (c) =>
      `<path fill-rule="evenodd" fill="${c}" d="M28.5 49C30 54 36 56 41 56Q50 53 59 56C64 56 70 54 71.5 49 72 64 62 74 50 74S28 64 28.5 49ZM42 61.5Q50 67.5 58 61.5 50 59.5 42 61.5Z"/>`,
  ],
  [
    'Full',
    (c) =>
      `<path fill-rule="evenodd" fill="${c}" d="M28 47C30 54 36 56 41 56Q50 53 59 56C64 56 70 54 72 47 76 72 64 88 50 90 36 88 24 72 28 47ZM42 61.5Q50 67.5 58 61.5 50 59.5 42 61.5Z"/>` +
      fcLane('M42 72Q44 80 49 85M58 72Q56 80 51 85'),
  ],
];

// ---------------------------------------------------------------- animals: [name, coat, drawing]
// Each is one strong outline, told apart by its ears before anything else.
const fcEyes = (y = 47, dx = 9, r = 3.1, c = fcInk) =>
  fcDot(50 - dx, y, r, c) +
  fcDot(50 + dx, y, r, c) +
  fcFine(fcDot(51 - dx, y - 1, 0.95, '#fff') + fcDot(51 + dx, y - 1, 0.95, '#fff'));
const fcNose = (y, w = 5, c = fcInk) =>
  fcFill(
    `M${50 - w} ${y}Q50 ${y - 2.4} ${50 + w} ${y} ${50 + w * 0.6} ${y + w} 50 ${y + w} ${50 - w * 0.6} ${y + w} ${50 - w} ${y}Z`,
    c,
  );
const fcMouth = (y, w = 6) =>
  fcLine(`M${50 - w} ${y}Q${50 - w / 2} ${y + 4} 50 ${y} ${50 + w / 2} ${y + 4} ${50 + w} ${y}`, 2);
const FC_ANIMALS = [
  [
    'Fox',
    () =>
      fcFill(
        'M22 8 44 24H56L78 8C82 26 82 38 78 48 74 62 62 74 50 78 38 74 26 62 22 48 18 38 18 26 22 8Z',
        '#df6a2c',
      ) +
      fcFill('M26 15 38 25 26 33ZM74 15 62 25 74 33Z', fcInk) +
      fcFill(
        'M22 48C32 46 42 52 50 64 58 52 68 46 78 48 74 62 62 74 50 78 38 74 26 62 22 48Z',
        '#fbf1e2',
      ) +
      fcEyes(46, 11) +
      fcNose(65, 5),
  ],
  [
    'Bear',
    () =>
      fcDot(27, 22, 11, '#7d5236') +
      fcDot(73, 22, 11, '#7d5236') +
      fcDot(27, 22, 5.5, '#c99a72') +
      fcDot(73, 22, 5.5, '#c99a72') +
      fcFill(
        'M50 14C30 14 21 30 22 48 23 66 35 76 50 76S77 66 78 48C79 30 70 14 50 14Z',
        '#7d5236',
      ) +
      `<ellipse cx="50" cy="60" rx="15" ry="12" fill="#e3bf98"/>` +
      fcEyes(43, 11) +
      fcNose(54, 5.5) +
      fcMouth(63.5, 5),
  ],
  [
    'Cat',
    () =>
      fcFill(
        'M23 10 40 21H60L77 10C80 24 80 36 79 48 77 66 64 75 50 75S23 66 21 48C20 36 20 24 23 10Z',
        '#8d8882',
      ) +
      fcFill('M27 17 36 23 27 31ZM73 17 64 23 73 31Z', '#e9b7a5') +
      fcFill('M50 52C42 52 34 58 34 66 40 73 60 73 66 66 66 58 58 52 50 52Z', '#f3ede3') +
      fcLine('M50 20V30M42 21V27M58 21V27', 3.4, '#55504b') +
      fcEyes(45, 11, 3.4) +
      fcNose(55, 3.6, '#c2664f') +
      fcMouth(62, 5) +
      fcFine(
        fcLine('M30 58 16 55M30 63 17 65M70 58 84 55M70 63 83 65', 1.6, '#fff', ' opacity=".8"'),
      ),
  ],
  [
    'Dog',
    () =>
      fcFill(
        'M50 14C32 14 24 28 25 46 26 66 36 77 50 77S74 66 75 46C76 28 68 14 50 14Z',
        '#f1dfc2',
      ) +
      fcFill('M50 14C62 14 72 20 74 36 72 50 62 54 57 48 52 38 54 24 50 14Z', '#b47a45') +
      fcFill(
        'M32 16C18 16 13 34 15 52 17 62 27 60 29 50 30 38 36 28 32 16ZM68 16C82 16 87 34 85 52 83 62 73 60 71 50 70 38 64 28 68 16Z',
        '#8a5630',
      ) +
      fcEyes(44, 10.5) +
      fcNose(54, 6) +
      fcMouth(64, 6) +
      fcFill('M46 67H54V71A4 4 0 0 1 46 71Z', '#d9654f'),
  ],
  [
    'Llama',
    () =>
      fcFill(
        'M33 24C24 12 27 2 32 2 38 4 41 14 41 22ZM67 24C76 12 73 2 68 2 62 4 59 14 59 22Z',
        '#efe2cb',
      ) +
      fcFill(
        'M34 19C30 11 31 7 33 7 36 9 38 15 38 20ZM66 19C70 11 69 7 67 7 64 9 62 15 62 20Z',
        '#d99a86',
      ) +
      fcFill('M34 40C30 54 28 80 26 100H74C72 80 70 54 66 40Z', '#efe2cb') +
      [
        [37, 24, 9],
        [50, 18, 11],
        [63, 24, 9],
        [31, 34, 7],
        [69, 34, 7],
      ]
        .map(([x, y, r]) => fcDot(x, y, r, '#fff8ea'))
        .join('') +
      fcFill(
        'M50 26C36 26 32 38 33 50 34 66 40 76 50 76S66 66 67 50C68 38 64 26 50 26Z',
        '#efe2cb',
      ) +
      fcFill('M50 55C42 55 39 61 40 67 42 74 58 74 60 67 61 61 58 55 50 55Z', '#cfae86') +
      fcEyes(45, 10.5, 3.3) +
      fcFine(fcLine('M36 41 40 40M64 41 60 40', 2)) +
      fcFill('M45.5 60 50 63 54.5 60Z', fcInk) +
      fcMouth(66.5, 4),
  ],
  [
    'Owl',
    () =>
      fcFill(
        'M22 7Q34 22 50 21T78 7C82 24 81 40 80 50 78 68 66 78 50 78S22 68 20 50C19 40 18 24 23 10Z',
        '#8a6246',
      ) +
      fcFill('M50 78C38 78 30 72 28 62H72C70 72 62 78 50 78Z', '#d9b88c') +
      fcDot(37, 42, 14, '#f3e4c8') +
      fcDot(63, 42, 14, '#f3e4c8') +
      fcDot(38, 42, 7, fcInk) +
      fcDot(62, 42, 7, fcInk) +
      fcDot(40, 40, 2.2, '#fff') +
      fcDot(64, 40, 2.2, '#fff') +
      fcFill('M44 50H56L50 62Z', '#eba130') +
      fcFine(fcLine('M37 68q3 4 6 0M47 70q3 4 6 0M57 68q3 4 6 0', 2, '#6a4a36')),
  ],
  [
    'Tortoise',
    () =>
      fcFill('M4 104C4 66 24 50 50 50S96 66 96 104Z', '#5c6b3a') +
      fcLine('M24 60 30 104M76 60 70 104M6 86H94', 3.4, '#8fa05c') +
      fcFill(
        'M50 14C34 14 26 26 27 42 28 60 36 74 50 74S72 60 73 42C74 26 66 14 50 14Z',
        '#a9b56b',
      ) +
      fcFill('M50 14C41 14 34 18 30 25 40 31 60 31 70 25 66 18 59 14 50 14Z', '#87954c') +
      fcEyes(44, 12, 3.6) +
      fcLine('M37 60Q50 68 63 60', 2.6) +
      fcFine(fcDot(47, 53, 1.2) + fcDot(53, 53, 1.2)),
  ],
  [
    'Rabbit',
    () =>
      fcFill(
        'M36 30C24 16 26-6 34-6 44-6 47 14 46 28ZM64 30C76 16 74-6 66-6 56-6 53 14 54 28Z',
        '#e9e1d6',
      ) +
      fcFill(
        'M37 25C31 14 32 0 35 0 40 0 42 14 42 25ZM63 25C69 14 68 0 65 0 60 0 58 14 58 25Z',
        '#e3a596',
      ) +
      fcFill(
        'M50 22C32 22 24 34 25 50 26 66 36 76 50 76S74 66 75 50C76 34 68 22 50 22Z',
        '#e9e1d6',
      ) +
      `<ellipse cx="50" cy="62" rx="13" ry="10" fill="#fffaf2"/>` +
      fcEyes(47, 12, 3.6) +
      fcNose(56, 3.6, '#c2664f') +
      fcMouth(63, 5) +
      fcFill('M46.5 66.5H53.5V72H46.5Z', '#fff') +
      fcFine(fcLine('M50 66.5V72', 1.2)),
  ],
  [
    'Elephant',
    () =>
      fcFill(
        'M34 24C20 10 2 20 4 42 6 62 20 70 32 62ZM66 24C80 10 98 20 96 42 94 62 80 70 68 62Z',
        '#8b97a3',
      ) +
      fcFill(
        'M30 30C20 20 10 28 11 42 13 54 22 60 30 54ZM70 30C80 20 90 28 89 42 87 54 78 60 70 54Z',
        '#dca79a',
      ) +
      fcFill(
        'M50 12C32 12 26 26 28 42 29 54 36 60 40 66 41 76 41 84 46 88 52 90 60 86 58 78 58 72 60 66 62 62 68 56 71 52 72 42 74 26 68 12 50 12Z',
        '#a3aeb9',
      ) +
      fcFill('M37 60 33 72Q38 72 41 66ZM63 60 67 72Q62 72 59 66Z', '#fbf6ec') +
      fcEyes(42, 11.5, 3.2) +
      fcFine(
        fcLine('M43 62Q50 66 58 62M43 69Q50 73 58 69M43 76Q50 80 58 76', 1.8, '#6d7985') +
          fcLine('M42 22Q50 18 58 22', 1.8, '#6d7985'),
      ),
  ],
  [
    'Penguin',
    () =>
      fcFill('M50 9C28 9 20 28 21 48 22 68 34 78 50 78S78 68 79 48C80 28 72 9 50 9Z', '#26272d') +
      fcFill(
        'M50 34C46 24 30 26 30 44 30 62 38 74 50 74S70 62 70 44C70 26 54 24 50 34Z',
        '#fbf6ec',
      ) +
      fcEyes(44, 9.5) +
      fcFill('M41 52Q50 47 59 52 56 61 50 62 44 61 41 52Z', '#eba130') +
      fcFine(fcLine('M42 53Q50 56 58 53', 1.6, '#a9640f')) +
      fcDot(35, 55, 3.4, '#f3b9a2') +
      fcDot(65, 55, 3.4, '#f3b9a2'),
  ],
];
// Where a hat sits on an animal: [across, down, wide]. Ears stay out in front of nothing.
const FC_PERCH = [
  [50, 23, 0.62],
  [50, 17, 0.66],
  [50, 21, 0.62],
  [50, 16, 0.66],
  [50, 17, 0.56],
  [50, 18, 0.66],
  [50, 17, 0.7],
  [50, 25, 0.5],
  [50, 17, 0.6],
  [50, 14, 0.72],
];

// ---------------------------------------------------------------- the code
const FC_PARTS = {
  p: [FC_TONES, FC_HAIR, FC_HAIRS, FC_HATS, FC_SPECS, FC_BEARDS, FC_WEAR, FC_COATS, FC_BEHIND],
  a: [FC_ANIMALS, FC_HATS, FC_SPECS, FC_WEAR, FC_COATS, FC_BEHIND],
};
// Reads a code from anywhere (this phone, a friend's profile): the numbers, or null if it is not one.
function fcRead(code) {
  if (typeof code !== 'string' || code.length > 40) return null;
  const [kind, ...bits] = code.split('.'),
    parts = Object.hasOwn(FC_PARTS, kind) ? FC_PARTS[kind] : null;
  if (!parts || bits.length !== parts.length) return null;
  const n = bits.map((b) => (/^\d{1,2}$/.test(b) ? Number(b) : -1));
  return n.every((v, i) => v >= 0 && v < parts[i].length) ? { kind, n } : null;
}
const fcCode = (kind, n) => [kind, ...n].join('.');

// ---------------------------------------------------------------- drawing
function fcPerson([tone, hair, hairC, hat, specs, beard, wear, coat, behind]) {
  const skin = FC_TONES[tone],
    hc = FC_HAIRS[hairC],
    cc = FC_COATS[coat],
    dark = fcDark(cc),
    h = FC_HAIR[hair],
    // A scarf over the hair keeps its own colour, not the coat's.
    wrap = dark ? '#f0b53c' : coat === 2 ? '#3d7f6e' : cc,
    worn = fcWrap(hair) ? 0 : hat,
    under = !FC_OPEN.includes(FC_HATS[worn][0]),
    deep = tone > 4,
    mark = deep ? '#1a0f0a' : fcInk,
    back = h[1] ? h[1](hc, wrap) : '',
    front = h[2](hc, wrap);
  return (
    FC_BEHIND[behind][1]() +
    // Under a hat the hair is only what shows below its brim.
    (under ? `<svg y="30" width="100" height="72" viewBox="0 30 100 72">${back}</svg>` : back) +
    FC_WEAR[wear][1](cc, dark) +
    fcFill('M41 60H59V77Q50 86 41 77Z', skin) +
    fcShade('M41 66Q50 76 59 66V71Q50 80 41 71Z', 0.2) +
    fcDot(28, 48, 5, skin) +
    fcDot(72, 48, 5, skin) +
    fcFill('M50 17C35 17 28 28 28 43 28 60 37 71 50 71S72 60 72 43C72 28 65 17 50 17Z', skin) +
    fcFine(
      fcFill(
        'M31.5 55a5 3.4 0 1 0 10 0 5 3.4 0 1 0-10 0ZM58.5 55a5 3.4 0 1 0 10 0 5 3.4 0 1 0-10 0Z',
        '#d9543a',
        ` opacity="${deep ? 0.26 : 0.24}"`,
      ),
    ) +
    (FC_BEARDS[beard][1]?.(hc) || '') +
    fcDot(41, 47, 2.9, mark) +
    fcDot(59, 47, 2.9, mark) +
    fcFine(
      fcDot(42, 46, 0.9, '#fff') +
        fcDot(60, 46, 0.9, '#fff') +
        fcLine(
          'M36.5 40Q40.5 37.6 44.5 39.4M55.5 39.4Q59.5 37.6 63.5 40',
          2,
          mark,
          ' opacity=".75"',
        ) +
        fcLine('M51 47.5Q53.5 53 49.5 54', 1.8, mark, ' opacity=".5"'),
    ) +
    (beard > 1
      ? fcFill('M42 61.5Q50 67.5 58 61.5 50 60 42 61.5Z', '#fff')
      : fcLine('M42 60.5Q50 67.5 58 60.5', 2.5, mark)) +
    (under ? `<svg y="30" width="100" height="72" viewBox="0 30 100 72">${front}</svg>` : front) +
    (FC_SPECS[specs][1]?.() || '') +
    (FC_HATS[worn][1]?.(cc, dark, true) || '')
  );
}
function fcAnimal([kind, hat, specs, wear, coat, behind]) {
  const cc = FC_COATS[coat],
    dark = fcDark(cc),
    [x, y, s] = FC_PERCH[kind],
    top = FC_HATS[hat][1];
  return (
    FC_BEHIND[behind][1]() +
    (kind === 6 ? '' : FC_WEAR[wear][1](cc, dark)) +
    FC_ANIMALS[kind][1]() +
    (kind === 6 || kind === 4
      ? `<svg y="70" width="100" height="32" viewBox="0 70 100 32">${FC_WEAR[wear][1](cc, dark)}</svg>`
      : '') +
    (FC_SPECS[specs][1]?.() || '') +
    (top
      ? `<g transform="translate(${x} ${y}) scale(${s}) translate(-50 -31)">${top(cc, dark)}</g>`
      : '')
  );
}
// The stone itself, for someone who has not picked a face: a cap in their colour, their initial.
const fcStoneShape = (color) =>
  fcFill('M-2-2H102V38Q50 30-2 38Z', color) +
  fcFill('M-2 38Q50 30 102 38V102H-2Z', '#f7f1e6') +
  fcLine('M-2 43.5Q50 35.5 102 43.5', 2.2, color);
const fcInitial = (name) => esc(([...String(name || '').trim()][0] || '?').toUpperCase());
function fcPic(code) {
  const r = fcRead(code);
  return r ? `<svg viewBox="0 0 100 100">${(r.kind === 'p' ? fcPerson : fcAnimal)(r.n)}</svg>` : '';
}

// ---------------------------------------------------------------- one picture each
// A drawn face is some thirty shapes, and the feed shows fifty faces. So each face, and each colour
// of stone, is turned into a picture once and reused: one element on the page instead of thirty.
// The picture is dots, not shapes, because the browser lays a drawing out again for every size it
// is shown at. It has enough of them for the biggest avatar on a page (92px) on this screen.
// Until its picture is ready a face is drawn in place, so nobody is ever blank.
const fcPics = new Map(); // what it shows, and whether small: { url, img } once ready, or null
function fcPicture(code, color, tiny) {
  const face = !!fcRead(code);
  if (!face && !/^#[\da-f]{3,8}$/i.test(color)) return '';
  const small = face && tiny,
    key = (face ? code : color) + (small ? ' tiny' : '');
  if (fcPics.has(key)) return fcPics.get(key)?.url || '';
  fcPics.set(key, null);
  const svg = (face ? fcPic(code) : `<svg viewBox="0 0 100 100">${fcStoneShape(color)}</svg>`)
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" ')
    // Styles outside do not reach inside a picture (see .tiny in faces.css).
    .replace('>', small ? '><style>.fc-fine{display:none}</style>' : '>');
  fcDots(svg).then(
    (pic) => fcPics.set(key, pic),
    () => {}, // drawn in place from then on
  );
  return '';
}
async function fcDots(svg) {
  const drawn = new Image(),
    img = new Image(),
    cv = document.createElement('canvas');
  drawn.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
  await drawn.decode();
  cv.width = cv.height = Math.round(100 * Math.min(3, Math.max(1, window.devicePixelRatio || 1)));
  cv.getContext('2d').drawImage(drawn, 0, 0, cv.width, cv.height);
  img.src = URL.createObjectURL(await new Promise((ok) => cv.toBlob(ok)));
  await img.decode();
  // The image is held on to, so it stays ready to show.
  return { url: img.src, img };
}
// What goes in the arch: [its picture, if ready, and what stands inside the element].
function fcLook(code, name, color, cls) {
  // The one in the picker is bigger than its picture would be, and changes with every tap.
  const url = /\bfc-huge\b/.test(cls) ? '' : fcPicture(code, color, /\btiny\b/.test(cls));
  if (fcRead(code)) return [url, url ? '' : fcPic(code)];
  const stone = url ? '' : `<svg viewBox="0 0 100 100">${fcStoneShape('var(--who)')}</svg>`;
  return [url, `${stone}<i>${fcInitial(name)}</i>`];
}

// ---------------------------------------------------------------- whose is it
// Yours on this phone: from your account when signed in, otherwise what you made here.
const fcOwn = () => (bkSignedIn() ? FACES[bkMyId()] : SOCS.profile?.face) || '';
const fcOf = (id) => (SOCIAL.people[id] ? socPerson(id).face : FACES[id]) || '';
// Every avatar in the app is drawn here. `who`: { id, name, color }, and `face` to fix the code.
function fcAvatar(who, cls = '', more = '') {
  const fixed = typeof who.face === 'string',
    id = !fixed && who.id ? String(who.id) : '',
    code = fixed ? who.face : fcOf(id);
  const [url, inside] = fcLook(code, who.name, who.color, cls);
  return `<span class="st-avatar ${cls}"${id ? ` data-av="${esc(id)}" data-name="${esc(who.name)}"` : ''} style="--who:${esc(who.color)}${url ? `;background-image:url(${url})` : ''}"${more} aria-hidden="true">${inside}</span>`;
}
// Faces that arrive, or change, after a page was drawn.
function fcRepaint() {
  $$('.st-avatar[data-av]').forEach((e) => {
    const [url, inside] = fcLook(
      fcOf(e.dataset.av),
      e.dataset.name,
      e.style.getPropertyValue('--who').trim(),
      e.className,
    );
    e.style.backgroundImage = url ? `url(${url})` : '';
    e.innerHTML = inside;
  });
}
// The people you are likely to see next, made ready in a quiet moment after the app opens.
(window.requestIdleCallback || setTimeout)(() => {
  const people = bkSignedIn()
    ? [
        ...Object.values(FACES).map((face) => ({ face })),
        ...ACCT_COLORS.map((color) => ({ color })),
      ]
    : Object.keys(SOCIAL.people).map(socPerson);
  for (const p of people.slice(-30))
    for (const tiny of [false, true]) fcPicture(p.face, p.color || '', tiny);
});

// ---------------------------------------------------------------- picking yours
const fcMe = () => {
  if (!bkSignedIn()) {
    const p = socPerson(socMe());
    return { id: p.id, name: p.name, color: p.color };
  }
  const p = ACCT?.me || { id: bkMyId(), name: '' };
  return { id: p.id, name: p.name, color: acctColor(p.id) };
};
const fcMineButton = () =>
  `<button class="fc-mine" data-action="fc-open" aria-label="Change your avatar">${fcAvatar(fcMe(), 'soc-av big')}<span class="fc-pen">Change</span></button>`;
const fcMineRow = () =>
  `<button class="fc-row" data-action="fc-open">${fcAvatar(fcMe(), 'soc-av mid')}<span><strong>Your avatar</strong><small>A person, an animal or your initial</small></span>${icon('pencil')}</button>`;

const FC_COLOURS = ['Orange', 'Yellow', 'Cream', 'Black', 'Green', 'Blue', 'Plum', 'Brown'];
const FC_HAIR_COLOURS = [
  'Black',
  'Dark brown',
  'Brown',
  'Light brown',
  'Blond',
  'Red',
  'Grey',
  'White',
  'Pink',
  'Teal',
];
// Ready to wear, or a place to start from.
const FC_READY = [
  'p.4.0.0.0.0.0.0.0.0',
  'p.1.6.3.0.0.0.1.3.1',
  'p.2.12.0.0.0.0.0.4.2',
  'p.6.4.0.0.1.0.3.5.3',
  'p.0.8.4.0.0.0.4.1.4',
  'p.5.13.0.0.0.3.2.1.1',
  'p.3.1.0.2.0.0.1.5.5',
  'p.7.11.0.0.0.0.0.1.2',
  'p.1.14.6.0.1.3.2.3.0',
  'p.2.5.0.4.0.0.1.0.3',
  'p.3.3.1.0.3.1.3.6.4',
  'p.0.7.5.3.0.0.0.4.2',
];
const FC_FIRST = 'a.0.0.0.0.4.0';
// The tabs of the picker: [name, which number of the code it changes, which number its colours do].
const FC_TABS = {
  p: [
    ['Ready made', -1],
    ['Skin', 0],
    ['Hair', 1, 2],
    ['Beard', 5, 2],
    ['Glasses', 4],
    ['Hat', 3, 7],
    ['Clothes', 6, 7],
    ['Behind', 8],
  ],
  a: [
    ['Animal', 0],
    ['Hat', 1, 4],
    ['Glasses', 2],
    ['Clothes', 3, 4],
    ['Behind', 5],
  ],
};
let fcNow = null; // the picker while it is open: { kind, p, a, tab }
const fcNowCode = () => (fcNow.kind === 's' ? '' : fcNow[fcNow.kind]);
// The same code with one number changed.
function fcWith(code, at, v) {
  const { kind, n } = fcRead(code);
  n[at] = v;
  return fcCode(kind, n);
}
function fcOpen() {
  const code = fcOf(fcMe().id),
    kind = fcRead(code)?.kind || 's';
  fcNow = { kind, p: FC_READY[0], a: FC_FIRST, tab: 0, was: code };
  if (kind !== 's') fcNow[kind] = code;
  showModal('<div class="modalcontent fc-pick"></div>', 'Your avatar');
  fcDraw();
}
// Tabs that can do nothing right now are left out: a headscarf or turban is the hat.
function fcTabs() {
  const n = fcRead(fcNowCode())?.n;
  return (FC_TABS[fcNow.kind] || []).filter(
    ([t]) => !(fcNow.kind === 'p' && t === 'Hat' && fcWrap(n[1])),
  );
}
function fcDraw() {
  const box = $('.fc-pick');
  if (!box) return;
  const me = fcMe(),
    code = fcNowCode(),
    tabs = fcTabs(),
    [, at, tint] = tabs[fcNow.tab] || tabs[0] || [],
    face = (c, cls = '') => fcAvatar({ ...me, face: c }, 'soc-av ' + cls),
    n = fcRead(code)?.n,
    focus = box.contains(document.activeElement) ? document.activeElement.dataset.key : '',
    across = $('.fc-tabs', box)?.scrollLeft || 0;
  const opt = (c, name, key) =>
    `<button class="fc-opt" data-action="fc-set" data-key="${key}" data-code="${c}" aria-pressed="${c === code}" aria-label="${esc(name)}" title="${esc(name)}">${face(c, 'mid')}</button>`;
  const sw = (c, name, hex, key) =>
    `<button class="fc-sw" data-action="fc-set" data-key="${key}" data-code="${c}" aria-pressed="${c === code}" aria-label="${esc(name)}" title="${esc(name)}" style="--sw:${hex}"></button>`;
  let grid = '',
    colours = '';
  if (n) {
    const parts = FC_PARTS[fcNow.kind];
    grid =
      at < 0
        ? FC_READY.map((c, i) => opt(c, `Ready made ${i + 1}`, 'o' + i)).join('')
        : parts[at]
            .map((x, i) =>
              opt(
                fcWith(code, at, i),
                parts[at] === FC_TONES ? `Skin tone ${i + 1} of ${FC_TONES.length}` : x[0],
                'o' + i,
              ),
            )
            .join('');
    // A headscarf or turban is coloured like the clothes, not like hair.
    const by = parts[at] === FC_HAIR && fcWrap(n[1]) ? 7 : tint,
      hair = parts[by] === FC_HAIRS,
      bare =
        (parts[at] === FC_HATS && !n[at]) ||
        (parts[at] === FC_BEARDS && !n[at]) ||
        (parts[at] === FC_HAIR && FC_HAIR[n[1]][0] === 'None');
    if (by && !bare)
      colours = `<div class="fc-sws" role="group" aria-label="Colour">${parts[by]
        .map((hex, i) =>
          sw(fcWith(code, by, i), (hair ? FC_HAIR_COLOURS : FC_COLOURS)[i], hex, 'c' + i),
        )
        .join('')}</div>`;
  }
  box.innerHTML =
    `<div class="fc-top"><h2 id="modal-heading">Your avatar</h2><div class="fc-big">${face(code, 'fc-huge')}</div>` +
    `<div class="fc-kinds" role="group" aria-label="What to be">${[
      ['p', 'Person'],
      ['a', 'Animal'],
      ['s', 'Initial'],
    ]
      .map(
        ([k, l]) =>
          `<button data-action="fc-kind" data-key="k${k}" data-kind="${k}" aria-pressed="${fcNow.kind === k}">${l}</button>`,
      )
      .join('')}</div></div>` +
    (n
      ? `<div class="fc-tabs" role="group" aria-label="What to change">${tabs.map(([t], i) => `<button data-action="fc-tab" data-key="t${i}" data-i="${i}" aria-pressed="${i === fcNow.tab}">${t}</button>`).join('')}</div>${colours}<div class="fc-grid">${grid}</div>`
      : `<p class="fc-note">Your initial, on a milestone in your colour.</p>`) +
    `<div class="fc-foot">${n ? `<button class="btn ghost" data-action="fc-mix" data-key="mix">${icon('shuffle')} Surprise me</button>` : ''}<button class="btn" data-action="fc-save" data-key="save">Use this</button></div>`;
  const strip = $('.fc-tabs', box);
  if (strip) strip.scrollLeft = across;
  if (focus) box.querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
}
// A surprise that still looks like somebody: most people wear no hat, glasses or beard.
function fcMix(kind) {
  const any = (list) => Math.floor(Math.random() * list.length),
    some = (list, odds) => (Math.random() < odds ? any(list) : 0);
  return fcCode(
    kind,
    kind === 'p'
      ? [
          any(FC_TONES),
          any(FC_HAIR),
          any(FC_HAIRS),
          some(FC_HATS, 0.35),
          some(FC_SPECS, 0.35),
          some(FC_BEARDS, 0.25),
          any(FC_WEAR),
          any(FC_COATS),
          any(FC_BEHIND),
        ]
      : [
          any(FC_ANIMALS),
          some(FC_HATS, 0.5),
          some(FC_SPECS, 0.3),
          any(FC_WEAR),
          any(FC_COATS),
          any(FC_BEHIND),
        ],
  );
}
async function fcSave(btn) {
  const code = fcNowCode();
  if (code === fcNow.was) return closeModal('user');
  if (bkSignedIn()) {
    const id = bkMyId();
    btn.disabled = true;
    const r = await bkChange('profiles', `id=eq.${id}`, { face: code || null });
    btn.disabled = false;
    if (!r.ok || !r.data?.length) return toast(r.ok ? 'That did not save.' : bkProblem(r));
    if (code) FACES[id] = code;
    else delete FACES[id];
    bkFacesKeep();
  } else {
    SOCS.profile = { ...SOCS.profile, face: code };
    socSave();
  }
  if ($('.fc-pick')) closeModal('user');
  fcRepaint();
  toast('Saved.', null, 1600);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="fc-"]');
  if (!b) return;
  const a = b.dataset.action;
  if (a === 'fc-open') return fcOpen();
  if (!fcNow || !$('.fc-pick')) return;
  if (a === 'fc-save') return void fcSave(b);
  if (a === 'fc-kind') {
    fcNow.kind = b.dataset.kind;
    fcNow.tab = 0;
  } else if (a === 'fc-tab') fcNow.tab = Number(b.dataset.i);
  else if (a === 'fc-set') fcNow[fcNow.kind] = b.dataset.code;
  else if (a === 'fc-mix') fcNow[fcNow.kind] = fcMix(fcNow.kind);
  // Dropping the Hat tab under a headscarf must not leave the picker on a tab that is gone.
  if (fcNow.kind !== 's') fcNow.tab = Math.min(fcNow.tab, fcTabs().length - 1);
  fcDraw();
});
