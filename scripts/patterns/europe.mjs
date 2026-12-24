// Europe. Each entry: tile size, two inks, what it is drawn from, and the drawing.
import {
  TAU,
  rad,
  range,
  lerp,
  mod,
  at,
  flip,
  ring,
  spiral,
  petal,
  rect,
  middle,
  inset,
  round,
  along,
} from './kit.mjs';

// Two strands wound round each other down a column: a knitted cable, or a carved rope.
const twist = (s, x, amp, turns, band, ink = 1) => {
  const { h } = s,
    X = (y, k) => x + amp * Math.sin((TAU * turns * y) / h + (k ? Math.PI : 0)),
    m = turns * 14;
  for (const k of [0, 1])
    for (const e of [-band / 2, band / 2]) {
      let run = [];
      for (let i = 0; i <= m * 3; i++) {
        const y = (i * h) / (m * 3),
          // Which strand is in front changes at every crossing.
          front = (Math.floor((turns * 2 * y) / h + 0.5) % 2 === 0) === (k === 0),
          covered = !front && Math.abs(X(y, k) + e - X(y, 1 - k)) < band / 2 + 0.4;
        if (!covered) run.push([X(y, k) + e, y]);
        if (covered || i === m * 3) {
          if (run.length > 2)
            s.curve(
              run.filter((_, q) => q % 3 === 0 || q === run.length - 1),
              ink,
            );
          run = [];
        }
      }
    }
};
// Letters as small crosses, the way a knitting or rug chart is stitched.
const stitched = (s, rows, how = 'v') =>
  s.chart(rows, (k, x, y, i, j, cw, ch) => {
    const ink = k === 'o' ? 2 : 1;
    if (how === 'v')
      s.line(
        [
          [x + 0.6, y + 0.4],
          [x + cw / 2, y + ch - 0.4],
          [x + cw - 0.6, y + 0.4],
        ],
        ink,
      );
    else if (how === 'flat')
      for (const t of [0.22, 0.5, 0.78])
        s.line(
          [
            [x + 0.2, y + ch * t],
            [x + cw - 0.2, y + ch * t],
          ],
          ink,
        );
  });
// Knitting: the plain stitches between show as small dots.
const knitted = (s, rows) => {
  stitched(s, rows);
  s.chart(
    rows.map((r) => r.replace(/[xo]/g, '-').replaceAll('.', 'b').replaceAll('-', '.')),
    (k, x, y, i, j, cw, ch) =>
      s.line([
        [x + cw / 2 - 0.9, y + ch / 2 - 0.5],
        [x + cw / 2, y + ch / 2 + 0.7],
        [x + cw / 2 + 0.9, y + ch / 2 - 0.5],
      ]),
  );
};
const mirror = (half) => half.map((r) => r + [...r].reverse().join('').slice(1));

export default {
  Albania: [
    [108, 116],
    ['clay', 'bark'],
    'The stacked windows of Berat',
    (s) => {
      s.grid(
        3,
        2,
        (x, y) => {
          const w = rect(x - 11, y - 18, 22, 32);
          s.shape(w);
          s.shape(inset(w, 2.6));
          s.line([
            [x, y - 15.4],
            [x, y + 11.4],
          ]);
          for (const t of [-6.5, 2.4])
            s.line([
              [x - 8.4, y + t],
              [x + 8.4, y + t],
            ]);
          s.line([
            [x - 13.5, y + 16.5],
            [x + 13.5, y + 16.5],
          ]);
        },
        0.5,
      );
      for (const y of [2, 60]) {
        s.line(
          [
            [0, y],
            [108, y],
          ],
          2,
        );
        for (let x = 0; x < 108; x += 6) s.arc(x + 3, y, 3, 0, 180, 2);
      }
    },
  ],
  Austria: [
    [96, 96],
    ['bark', 'gold'],
    'Josef Hoffmann’s squares, Vienna',
    (s) => {
      s.grid(2, 2, (x, y, i, j) => {
        if ((i + j) % 2)
          for (const r of [22, 18.5, 15, 11.5, 8, 4.5]) s.shape(rect(x - r, y - r, r * 2, r * 2));
        else
          for (const a of [-1, 0, 1])
            for (const b of [-1, 0, 1]) {
              const q = rect(x + a * 15 - 6, y + b * 15 - 6, 12, 12);
              s.shape(q, 2);
              if ((a + b) % 2 === 0) s.hatch(q, 0, 2.4, 2);
            }
      });
    },
  ],
  Belgium: [
    [120, 120],
    ['blue', 'bark'],
    'Bobbin lace from Bruges',
    (s) => {
      const flowers = [
        [30, 30],
        [90, 90],
      ];
      s.hide = (x, y) => flowers.some((f) => s.far([x, y], f) < 25);
      for (let i = 0; i < 24; i++) {
        s.line(
          [
            [i * 10 - 120, 0],
            [i * 10, 120],
          ],
          2,
        );
        s.line(
          [
            [i * 10, 0],
            [i * 10 - 120, 120],
          ],
          2,
        );
      }
      for (let i = 0; i < 12; i++)
        s.line(
          [
            [0, i * 10 + 5],
            [120, i * 10 + 5],
          ],
          2,
        );
      s.hide = null;
      for (const [x, y] of flowers) {
        s.loop(
          at(
            ring(48, (a) => 24 + 1.6 * Math.cos(16 * a)),
            x,
            y,
          ),
        );
        for (let k = 0; k < 8; k++) {
          s.loop(at(petal(17, 11, 0.62), x, y, k * 45, 1).map((p) => p));
          for (const t of [-0.28, 0, 0.28])
            s.line(
              at(
                [
                  [6, t * 5],
                  [14.5, t * 9],
                ],
                x,
                y,
                k * 45,
              ),
            );
          s.dot(...at([[20.5, 0]], x, y, k * 45 + 22.5)[0], 0.9);
        }
        s.circle(x, y, 3.4);
      }
      for (const [x, y] of [
        [90, 30],
        [30, 90],
      ]) {
        for (const r of [3, 6]) s.circle(x, y, r);
      }
    },
  ],
  'Bosnia and Herzegovina': [
    [120, 120],
    ['clay', 'gold'],
    'Hammered copper trays, Baščaršija',
    (s) => {
      for (const [x, y] of [
        [30, 30],
        [90, 90],
      ]) {
        for (const r of [40, 37.5, 25, 23, 9]) s.circle(x, y, r);
        for (let k = 0; k < 40; k++)
          s.arc(...at([[31.2, 0]], x, y, k * 9)[0], 2.6, k * 9 - 80, k * 9 + 80, 2);
        for (let k = 0; k < 16; k++)
          s.loop(at(petal(13, 4.6, 0.6), ...at([[9.4, 0]], x, y, k * 22.5)[0], k * 22.5));
        for (let k = 0; k < 8; k++) s.arc(...at([[4.8, 0]], x, y, k * 45)[0], 2, 0, 360, 2);
      }
      for (const [x, y] of [
        [90, 30],
        [30, 90],
      ])
        for (const [r, n] of [
          [3, 5],
          [8, 10],
          [13, 16],
        ])
          for (let k = 0; k < n; k++) s.dot(...at([[r, 0]], x, y, (k * 360) / n)[0], 0.8, 2);
    },
  ],
  Bulgaria: [
    [120, 112],
    ['clay', 'green'],
    'Combed glaze on Troyan pottery',
    (s) => {
      // Glaze poured in lines, then drawn through with a point, up and down by turns.
      s.rows(
        28,
        (x, y, i) => {
          const band = Math.floor(i / 7),
            t = ((i % 7) + 0.5) / 7,
            p = Math.abs(Math.sin((Math.PI * x) / 20)),
            q = Math.abs(Math.cos((Math.PI * x) / 20));
          return (
            (band % 2 ? -1 : 1) * (Math.sin(Math.PI * t) * 9 + 3) * (band % 2 ? q ** 0.7 : p ** 0.7)
          );
        },
        (i) => (i % 7 === 3 ? 2 : 1),
        2,
      );
    },
  ],
  Croatia: [
    [180, 150],
    ['bark', 'green'],
    'Dry-stone vineyards at Primošten',
    (s) => {
      const nx = 5,
        ny = 5,
        j = range(nx * ny, () => [s.rnd(-9, 9), s.rnd(-7, 7)]),
        p = (a, b) => {
          const [dx, dy] = j[mod(a, nx) + mod(b, ny) * nx];
          return [a * 36 + dx, b * 30 + dy];
        };
      for (let a = 0; a < nx; a++)
        for (let b = 0; b < ny; b++) {
          const q = [p(a, b), p(a + 1, b), p(a + 1, b + 1), p(a, b + 1)],
            wall = round(inset(q, 1.8), 4);
          s.loop(wall);
          const yard = inset(q, 5.5);
          for (let u = 0.16; u < 1; u += 0.225)
            for (let v = 0.2; v < 1; v += 0.3) {
              if (yard.length < 4) continue;
              const l = [lerp(yard[0][0], yard[3][0], v), lerp(yard[0][1], yard[3][1], v)],
                r = [lerp(yard[1][0], yard[2][0], v), lerp(yard[1][1], yard[2][1], v)];
              const [x, y] = [lerp(l[0], r[0], u), lerp(l[1], r[1], u)];
              s.dot(x, y, 1.2, 2);
            }
        }
    },
  ],
  Cyprus: [
    [96, 96],
    ['bark', 'blue'],
    'The river stitch of Lefkara lace',
    (s) => {
      for (const y0 of [0, 48]) {
        for (const d of [0, 3, 6]) s.line(range(9, (i) => [i * 12, y0 + 10 + d + (i % 2) * 12]));
        for (let i = 0; i < 4; i++) {
          s.hatch(
            [
              [i * 24 + 3, y0 + 5],
              [i * 24 + 21, y0 + 5],
              [i * 24 + 12, y0 + 14.5],
            ].map(([x, y]) => [x + 0, y]),
            90,
            2.2,
            2,
          );
          s.hatch(
            [
              [i * 24 + 0, y0 + 20.5],
              [i * 24 - 9, y0 + 30],
              [i * 24 + 9, y0 + 30],
            ],
            90,
            2.2,
            2,
          );
        }
        for (const y of [y0 + 2.6, y0 + 33])
          s.line([
            [0, y],
            [96, y],
          ]);
        for (let i = 0; i < 16; i++) {
          const q = rect(i * 6 + 1, y0 + 37, 4, 8);
          s.line([
            [q[0][0], q[0][1]],
            [q[2][0], q[2][1]],
          ]);
          s.line([
            [q[1][0], q[1][1]],
            [q[3][0], q[3][1]],
          ]);
        }
        s.line(
          [
            [0, y0 + 35.4],
            [96, y0 + 35.4],
          ],
          2,
        );
        s.line(
          [
            [0, y0 + 46.8],
            [96, y0 + 46.8],
          ],
          2,
        );
      }
    },
  ],
  Czechia: [
    [88, 88],
    ['blue', 'bark'],
    'Cut Bohemian crystal',
    (s) => {
      // Deep mitre cuts cross on the slant; every other field is cut as a star, the rest in hobnails.
      for (let i = -2; i < 4; i++)
        for (const d of [-1.3, 1.3]) {
          s.line([
            [i * 44 + d, 0],
            [i * 44 + 88 + d, 88],
          ]);
          s.line([
            [i * 44 + d, 0],
            [i * 44 - 88 + d, 88],
          ]);
        }
      for (const [x, y] of [
        [0, 22],
        [44, 22],
        [22, 0],
        [22, 44],
        [66, 0],
        [66, 44],
        [0, 66],
        [44, 66],
      ]) {
        const star = (x / 22 + y / 22) % 2 === 1 && x % 44 === 0;
        if (star)
          for (let k = 0; k < 16; k++) {
            const long = k % 4 === 0 ? 18 : k % 2 ? 9.5 : 12;
            s.line(
              at(
                [
                  [2.2, 0],
                  [long, 0],
                ],
                x,
                y,
                k * 22.5,
              ),
            );
          }
        else {
          const q = [
            [x, y - 19],
            [x + 19, y],
            [x, y + 19],
            [x - 19, y],
          ];
          s.hatch(q, 45, 5.4, 2);
          s.hatch(q, -45, 5.4, 2);
        }
      }
    },
  ],
  Denmark: [
    [132, 108],
    ['bark', 'gold'],
    'Woven paper-cord chair seats',
    (s) => {
      s.grid(2, 2, (x, y, i, j) => {
        const [a, b] = [31, 25];
        // Cords run in to the middle from each side and turn a corner on the diagonal.
        for (let k = 0; k < 10; k++) {
          const t = k * 2.6;
          s.line(
            [
              [x - a + t, y - b + t],
              [x + a - t, y - b + t],
            ].map((p) => p),
            (i + j) % 2 ? 1 : 2,
          );
          s.line(
            [
              [x - a + t, y + b - t],
              [x + a - t, y + b - t],
            ],
            (i + j) % 2 ? 1 : 2,
          );
          const u = t + 1.3;
          s.line([
            [x - a + u, y - b + u],
            [x - a + u, y + b - u],
          ]);
          s.line([
            [x + a - u, y - b + u],
            [x + a - u, y + b - u],
          ]);
        }
      });
    },
  ],
  Estonia: [
    [84, 112],
    ['bark', 'blue'],
    'Lily of the valley, Haapsalu lace shawls',
    (s) => {
      for (const [x, y] of [
        [21, 28],
        [63, 84],
      ]) {
        const sprig = [
          [0, 25],
          [-2, 12],
          [1, 0],
          [0, -14],
          [2, -22],
        ];
        s.curve(at(sprig, x, y));
        for (const [px, py, side] of [
          [-1, 14, -1],
          [0, 8, 1],
          [1, 2, -1],
          [0, -4, 1],
          [0, -10, -1],
          [1, -16, 1],
        ]) {
          s.curve(
            at(
              [
                [px, py],
                [px + side * 5, py - 3],
                [px + side * 7, py + 1],
              ],
              x,
              y,
            ),
          );
          // The knots of the shawl, five stitches from one.
          s.loop(at(ring(6, 2.1), x + px + side * 7.2, y + py + 3.2), 2);
        }
        for (const k of [0, 3])
          s.shape([
            [x, y - 31 - k],
            [x + 19 + k * 0.7, y - 2],
            [x, y + 31 + k],
            [x - 19 - k * 0.7, y - 2],
          ]);
      }
      for (const [x, y] of [
        [63, 28],
        [21, 84],
      ])
        for (let k = -5; k <= 5; k++) {
          const r = 12 - Math.abs(k) * 2.4;
          if (r > 0)
            for (let q = -r; q <= r; q += 4.8)
              s.shape([
                [x + q, y + k * 5 - 1.9],
                [x + q + 1.9, y + k * 5],
                [x + q, y + k * 5 + 1.9],
                [x + q - 1.9, y + k * 5],
              ]);
        }
    },
  ],
  'Faroe Islands': [
    [180, 140],
    ['green', 'bark'],
    'Steps of old lava in the sea cliffs',
    (s) => {
      const noise = range(7, () => s.hills(4, 7));
      for (let i = 0; i < 7; i++) {
        const pts = [];
        let last = null;
        for (let x = 0; x <= 180; x += 6) {
          const y = i * 20 + 10 + Math.round(noise[i](mod(x, 180), 0) * 2) * 3.4;
          if (last !== null && y !== last) pts.push([x - 1.5, last]);
          pts.push([x, y]);
          last = y;
        }
        s.line(pts);
        s.line(pts.map(([x, y]) => [x, y + 2.4]));
        // The columns the lava cooled into, and the grass on each step.
        for (const [x, y] of along(pts, 4.5)) {
          const n = noise[i](mod(x + 40, 180), 9);
          s.line(
            [
              [x, y + 2.4],
              [x, y + 6.2 + n * 2.6],
            ],
            2,
          );
        }
      }
    },
  ],
  Finland: [
    [150, 160],
    ['bark', 'green'],
    'Birch trunks',
    (s) => {
      const trunks = [12, 37, 55, 84, 106, 136];
      trunks.forEach((x, i) => {
        const w = [6, 4, 7.5, 5, 8, 4.5][i],
          lean = (y) => 1.6 * Math.sin((TAU * y) / 160 + i * 2);
        s.across(range(17, (k) => [x - w + lean(k * 10), k * 10]));
        s.across(range(17, (k) => [x + w + lean(k * 10), k * 10]));
        for (let y = 4; y < 160; y += s.rnd(4, 11)) {
          const left = s.r() < 0.5,
            l = s.rnd(0.35, 1.1) * w,
            x0 = x + lean(y) + (left ? -w : w);
          s.curve([
            [x0, y],
            [x0 + (left ? l : -l) / 2, y + 0.9],
            [x0 + (left ? l : -l), y + 0.2],
          ]);
        }
        const y = s.rnd(20, 140),
          cx = x + lean(y);
        for (const r of [1, 1.7]) s.oval(cx, y, w * 0.3 * r, 2.1 * r, 0);
      });
      // The undergrowth between them.
      for (const [x, y] of s.scatter(17)) {
        if (trunks.some((t) => Math.abs(t - x) < 12)) continue;
        for (const a of [-115, -90, -65])
          s.curve(
            at(
              [
                [0, 0],
                [4, 0.8],
                [8, 0],
              ],
              x,
              y,
              a,
            ),
            2,
          );
      }
    },
  ],
  France: [
    [120, 120],
    ['gold', 'bark'],
    'Oak parquet at Versailles',
    (s) => {
      for (const r of [59, 51]) s.shape(rect(60 - r, 60 - r, r * 2, r * 2));
      for (const [a, b] of [
        [-59, -51],
        [59, 51],
      ])
        (s.line([
          [60 + a, 60 + a],
          [60 + b, 60 + b],
        ]),
          s.line([
            [60 + a, 60 - a],
            [60 + b, 60 - b],
          ]));
      // Slats at 45 degrees, over and under, inside the frame.
      s.hide = (x, y) => Math.max(Math.abs(x - 60), Math.abs(y - 60)) > 51;
      const step = 24.04,
        band = 8;
      for (let i = -3; i <= 3; i++)
        for (let j = -3; j <= 3; j++) {
          const c = at([[i * step, j * step]], 60, 60, 45)[0],
            over = (i + j) % 2 === 0;
          for (const turn of [45, 135])
            for (const e of [-band / 2, band / 2]) {
              const top = (turn === 45) === over,
                l = top
                  ? [
                      [
                        [-step / 2, e],
                        [step / 2, e],
                      ],
                    ]
                  : [
                      [
                        [-step / 2, e],
                        [-band / 2, e],
                      ],
                      [
                        [band / 2, e],
                        [step / 2, e],
                      ],
                    ];
              for (const q of l) s.line(at(q, ...c, turn));
            }
          const m = at([[(i + 0.5) * step, (j + 0.5) * step]], 60, 60, 45)[0];
          const q = at(rect(-8, -8, 16, 16), ...m, 45);
          s.hatch(q, (i + j) % 2 ? 0 : 90, 3.2, 2);
        }
      s.hide = null;
      for (let k = -46; k <= 46; k += 23)
        for (const t of [53.6, 56.4]) {
          s.line(
            [
              [60 + k - 9, 60 + t],
              [60 + k + 9, 60 + t],
            ],
            2,
          );
          s.line(
            [
              [60 + k - 9, 60 - t],
              [60 + k + 9, 60 - t],
            ],
            2,
          );
          s.line(
            [
              [60 + t, 60 + k - 9],
              [60 + t, 60 + k + 9],
            ],
            2,
          );
          s.line(
            [
              [60 - t, 60 + k - 9],
              [60 - t, 60 + k + 9],
            ],
            2,
          );
        }
    },
  ],
  Germany: [
    [144, 128],
    ['bark', 'clay'],
    'Timber frames of half-timbered houses',
    (s) => {
      const beam = (a, b, w = 5) => {
        const t = Math.atan2(b[1] - a[1], b[0] - a[0]),
          [x, y] = [-Math.sin(t) * (w / 2), Math.cos(t) * (w / 2)];
        s.line([
          [a[0] + x, a[1] + y],
          [b[0] + x, b[1] + y],
        ]);
        s.line([
          [a[0] - x, a[1] - y],
          [b[0] - x, b[1] - y],
        ]);
      };
      for (const y of [3, 67])
        (beam([0, y], [144, y], 6),
          s.line(
            [
              [0, y],
              [144, y],
            ],
            2,
          ));
      for (let i = 0; i < 4; i++)
        for (const [y, k] of [
          [6, i],
          [70, i + 2],
        ]) {
          const x = i * 36 + 4,
            bay = rect(x + 2.5, y, 31, 58),
            kind = k % 4;
          beam([x, y], [x, y + 58]);
          if (kind === 0) {
            s.hide = (a, b) => a < bay[0][0] || a > bay[1][0];
            beam([x, y + 2], [x + 36, y + 56], 4.4);
            beam([x + 36, y + 2], [x, y + 56], 4.4);
            s.hide = null;
          } else if (kind === 1 || kind === 3) {
            beam([x + 2.5, y + 40], [x + 33.5, y + 40], 4);
            const w = rect(x + 8, y + 7, 20, 26);
            s.shape(w);
            s.line([
              [x + 18, y + 7],
              [x + 18, y + 33],
            ]);
            s.line([
              [x + 8, y + 20],
              [x + 28, y + 20],
            ]);
            s.hatch(rect(x + 4, y + 43, 28, 14), 45, 3.4, 2);
          } else {
            for (const f of [1, -1])
              for (const r of [0, 4.6])
                s.curve(
                  at(
                    [
                      [-15.5, 57 - r],
                      [-8 + r * 0.3, 46],
                      [-4 + r * 0.6, 30],
                      [-3 + r * 0.6, 2],
                    ].map(([a, b]) => [a * f, b]),
                    x + 18,
                    y,
                  ),
                  1,
                );
            s.circle(x + 18, y + 47, 5, 2);
            s.circle(x + 18, y + 47, 2.4, 2);
          }
        }
    },
  ],
  Greece: [
    [120, 128],
    ['bark', 'blue'],
    'Scratched house fronts of Pyrgi, Chios',
    (s) => {
      for (const y of [0, 30, 34, 64, 94, 98])
        s.line([
          [0, y],
          [120, y],
        ]);
      for (let i = 0; i < 6; i++) {
        s.hatch(
          [
            [i * 20, 30],
            [i * 20 + 10, 1],
            [i * 20 + 20, 30],
          ],
          0,
          2.6,
        );
        s.line([
          [i * 20, 30],
          [i * 20 + 10, 1],
          [i * 20 + 20, 30],
        ]);
      }
      for (let i = 0; i < 4; i++) {
        const [x, y] = [i * 30 + 15, 49];
        s.circle(x, y, 13.4, 2);
        for (let k = 0; k < 6; k++) s.loop(at(petal(12.4, 6.2), x, y, k * 60), 2);
        for (const a of [1, -1])
          s.hatch(
            [
              [x + 15, y - a * 13],
              [x + 15 + 4, y - a * 14.6],
              [x + 15 - 4, y - a * 14.6],
            ],
            0,
            1.2,
            2,
          );
      }
      for (let i = 0; i < 6; i++) {
        const q = [
          [i * 20 + 10, 65],
          [i * 20 + 20, 79],
          [i * 20 + 10, 93],
          [i * 20, 79],
        ];
        s.shape(q);
        s.hatch(inset(q, 3), i % 2 ? 0 : 90, 2.4);
      }
      for (let i = 0; i < 10; i++) {
        s.shape(rect(i * 12, 98, 12, 15), 2);
        s.hatch(
          [
            [i * 12, 98],
            [i * 12 + 12, 98],
            [i * 12, 113],
          ],
          0,
          2.4,
          2,
        );
        s.hatch(
          [
            [i * 12 + 12, 113],
            [i * 12 + 12, 128],
            [i * 12, 128],
          ],
          0,
          2.4,
        );
      }
      s.line([
        [0, 113],
        [120, 113],
      ]);
    },
  ],
  Hungary: [
    [96, 96],
    ['green', 'gold'],
    'Glazed roof tiles from Zsolnay',
    (s) => {
      for (let j = 0; j < 12; j++)
        for (let i = 0; i < 8; i++) {
          const x = i * 12 + (j % 2) * 6 + 6,
            y = j * 8,
            d = Math.abs(mod(x, 48) - 24) / 6 + Math.abs(mod(y, 48) - 24) / 8,
            ink = Math.round(d) % 3 === 0 ? 2 : 1;
          s.curve(
            [
              [x - 6, y],
              [x - 5.4, y + 5],
              [x, y + 8.4],
              [x + 5.4, y + 5],
              [x + 6, y],
            ],
            ink,
          );
          s.curve(
            [
              [x - 3.7, y + 1.4],
              [x - 3, y + 4],
              [x, y + 6],
              [x + 3, y + 4],
              [x + 3.7, y + 1.4],
            ],
            ink,
          );
          if (ink === 2)
            s.line(
              [
                [x, y + 0.5],
                [x, y + 4],
              ],
              2,
            );
        }
    },
  ],
  Iceland: [
    [120, 150],
    ['bark', 'blue'],
    'The yoke of a lopapeysa sweater',
    (s) =>
      knitted(
        s,
        mirror([
          'x.x.x.x.x.x',
          '...........',
          'x....o....x',
          'xx..ooo..xx',
          'x.xooxoox.x',
          'x..oxxxo..x',
          'xx.xxoxx.xx',
          'x..xooox..x',
          '.x..xox..x.',
          '..x..x..x..',
          'o..x.x.x..o',
          'oo..xxx..oo',
          'ooo..x..ooo',
          'oo...x...oo',
          'o...xxx...o',
          '...x.x.x...',
          '..x..x..x..',
          '.x...x...x.',
          'x....x....x',
          'x.o.....o.x',
          '.ooo...ooo.',
          '..o..x..o..',
          '....xxx....',
          'x.x.x.x.x.x',
          '...........',
        ]).map((r) => r.slice(0, 20)),
      ),
  ],
  Ireland: [
    [132, 120],
    ['bark', 'green'],
    'Cables on an Aran jumper',
    (s) => {
      twist(s, 20, 7.5, 2, 8);
      twist(s, 112, 7.5, 2, 8);
      for (const x of [4, 36, 96, 128])
        for (const d of [-1.3, 1.3])
          s.line([
            [x + d, 0],
            [x + d, 120],
          ]);
      // Diamonds with moss stitch inside.
      const wave = (y) => 22 * Math.abs(mod(y / 60, 1) * 2 - 1);
      for (const f of [1, -1])
        for (const d of [0, 3.4]) s.line(range(5, (i) => [66 + f * (wave(i * 30) + d), i * 30]));
      for (let j = 0; j < 30; j++)
        for (let x = -20; x <= 20; x += 5) {
          const y = j * 4 + 2,
            q = x + (j % 2) * 2.5;
          if (Math.abs(q) < wave(y) - 3)
            s.line(
              [
                [66 + q - 1.1, y],
                [66 + q + 1.1, y],
              ],
              2,
            );
        }
    },
  ],
  Italy: [
    [160, 160],
    ['clay', 'blue'],
    'Marbled paper from Florence',
    (s) => {
      // Colour floated in lines, pulled up and down with a comb, then stirred.
      const n = s.hills(2, 6);
      s.rows(
        36,
        (x, y) => {
          const u = x + 9 * Math.sin((TAU * y) / 80),
            k = Math.cos((TAU * u) / 32);
          return 13 * Math.sign(k) * Math.abs(k) ** 0.75 + 4 * n(x, y);
        },
        (i) => (i % 6 === 2 ? 2 : 1),
        2.5,
      );
    },
  ],
  Latvia: [
    [126, 126],
    ['green', 'clay'],
    'Knitted mittens',
    (s) =>
      knitted(
        s,
        [
          'x...x...x...x...x.x..',
          '.x.x.x.x.x.x.x.x...x.',
          '..x...x...x...x.....x',
          '.....................',
          'o....x....o....x.....',
          '.o..xxx..o.o..xxx..o.',
          '..oxx.xxo...oxx.xxo..',
          '...x.o.x.....x.o.x...',
          '..xx.o.xx...xx.o.xx..',
          '.xx.ooo.xx.xx.ooo.xx.',
          '..xx.o.xx...xx.o.xx..',
          '...x.o.x.....x.o.x...',
          '..oxx.xxo...oxx.xxo..',
          '.o..xxx..o.o..xxx..o.',
          'o....x....o....x.....',
          '.....................',
          '..x...x...x...x.....x',
          '.x.x.x.x.x.x.x.x...x.',
          'x...x...x...x...x.x..',
          '.....................',
          'oo.oo.oo.oo.oo.oo.oo.',
        ].map((r) => r.slice(0, 20)),
      ),
  ],
  Lithuania: [
    [112, 128],
    ['gold', 'bark'],
    'Straw garden mobiles',
    (s) => {
      const gem = (x, y, k, ink) => {
        const [t, b, l, r, f, q] = [
          [0, -16],
          [0, 16],
          [-12, 0],
          [12, 0],
          [-3.4, 3.2],
          [3.4, -3.2],
        ].map((p) => at([p], x, y, 0, k)[0]);
        s.shape([t, r, b, l], ink);
        s.line([l, f, r], ink);
        s.line([t, f, b], ink);
        s.line([l, q, r], ink);
        s.line([t, q, b], ink);
      };
      s.grid(
        2,
        2,
        (x, y) => {
          gem(x, y, 1, 1);
          for (const [a, b] of [
            [-19, -18],
            [19, -18],
            [-19, 18],
            [19, 18],
          ]) {
            gem(x + a * 1.02, y + b, 0.42, 2);
            s.line(
              [
                [x + Math.sign(a) * 12, y],
                [x + a * 1.02, y + b - 6.7],
              ],
              2,
            );
          }
          s.line([
            [x, y + 16],
            [x, y + 24],
          ]);
          s.line([
            [x, y - 16],
            [x, y - 24],
          ]);
        },
        0.5,
      );
    },
  ],
  Malta: [
    [180, 160],
    ['gold', 'blue'],
    'Salt pans on Gozo',
    (s) => {
      const split = (q, n) => {
        const [x, y, w, h] = q;
        if (n === 0 || (w < 34 && h < 34)) return [q];
        const k = s.rnd(0.38, 0.62);
        return w * 0.8 > h
          ? [...split([x, y, w * k, h], n - 1), ...split([x + w * k, y, w * (1 - k), h], n - 1)]
          : [...split([x, y, w, h * k], n - 1), ...split([x, y + h * k, w, h * (1 - k)], n - 1)];
      };
      for (const [x, y, w, h] of split([0, 0, 180, 160], 5)) {
        const q = rect(x, y, w, h).map(([a, b]) => [
          a + 3 * Math.sin(b / 9),
          b + 3 * Math.sin(a / 8 + 1),
        ]);
        s.loop(round(inset(q, 1.6), 7));
        const pool = inset(q, 4.4);
        if (pool.length < 3) continue;
        s.loop(round(pool, 6));
        if (s.r() < 0.6)
          for (let r = 8; r < Math.min(w, h) / 2 - 2; r += 3) {
            const p = inset(q, r);
            if (p.length > 2) s.loop(round(p, 6), 2);
          }
        else
          for (const [a, b] of s.scatter(5, 500))
            if (Math.min(a - x, x + w - a, b - y, y + h - b) > 9) s.dot(a, b, 0.7, 2);
      }
    },
  ],
  Montenegro: [
    [200, 180],
    ['blue', 'green'],
    'Mountains around the Bay of Kotor',
    (s) => {
      const n = s.hills(2, 6),
        f = (x, y) =>
          n(x, y) + 0.32 * Math.sin(TAU * ((2 * x) / 200 + (2 * y) / 180) + 2 * n(x + 60, y + 90));
      s.level(
        f,
        range(15, (i) => 0.02 + i * 0.13),
      );
      s.level(f, [-0.16], 1);
      // The bay lies between: still water.
      s.hide = (x, y) => f(x, y) > -0.3;
      s.rows(30, () => 0, 2, 20);
    },
  ],
  Netherlands: [
    [180, 160],
    ['green', 'blue'],
    'Polder fields and ditches',
    (s) => {
      let x = 0;
      for (const w of [52, 74, 54]) {
        let y = 0;
        const list = w === 52 ? [34, 46, 30, 50] : w === 74 ? [58, 40, 62] : [28, 52, 44, 36];
        list.forEach((h, k) => {
          const q = rect(x + 2.6, y + 1.4, w - 5.2, h - 2.8);
          s.shape(q);
          const kind = (k + (w % 5)) % 3;
          s.hatch(inset(q, 2), kind === 1 ? 90 : 0, kind === 2 ? 5.6 : 3, kind === 2 ? 2 : 1);
          y += h;
        });
        for (const d of [-0.9, 0.9])
          s.line(
            [
              [x + d, 0],
              [x + d, 160],
            ],
            2,
          );
        x += w;
      }
    },
  ],
  'North Macedonia': [
    [96, 112],
    ['bark', 'gold'],
    'Silver filigree from Ohrid',
    (s) => {
      s.grid(
        2,
        2,
        (x, y) => {
          const drop = [
            [0, -26],
            [9, -13],
            [18, 3],
            [12, 18],
            [0, 23],
            [-12, 18],
            [-18, 3],
            [-9, -13],
          ];
          s.loop(at(drop, x, y));
          s.loop(at(drop, x, y, 0, 0.89));
          for (const f of [1, -1]) {
            s.curve(
              at(
                spiral(1.9, 0.6, 6.6, 22, 90).map(([a, b]) => [a * f, b]),
                x + f * 6.9,
                y + 8.5,
              ),
              2,
            );
            s.curve(
              at(
                spiral(1.6, 0.5, 4.2, 18, -90).map(([a, b]) => [a * f, b]),
                x + f * 4.6,
                y - 5,
              ),
              2,
            );
          }
          s.dot(x, y - 14, 1.3);
          s.dot(x, y + 18, 1.1);
          for (const a of [-13, 13]) s.dot(x + a, y - 20, 1.1, 2);
          s.circle(x + 24, y + 26 - 28, 2.2, 2);
        },
        0.5,
      );
    },
  ],
  Norway: [
    [144, 120],
    ['bark', 'blue'],
    'Stockfish drying racks in Lofoten',
    (s) => {
      for (const y0 of [0, 60]) {
        for (let i = 0; i < 3; i++) {
          const x = i * 48 + (y0 ? 24 : 0);
          for (const d of [0, 2])
            (s.line([
              [x + d, y0 + 58],
              [x + 26 + d, y0 + 4],
            ]),
              s.line([
                [x + 48 - d, y0 + 58],
                [x + 22 - d, y0 + 4],
              ]));
        }
        for (const y of [y0 + 12, y0 + 34]) {
          for (const d of [0, 1.8])
            s.line([
              [0, y + d],
              [144, y + d],
            ]);
          for (let i = 0; i < 16; i++) {
            const x = i * 9 + 4.5;
            s.loop(
              at(
                [
                  [0, 0],
                  [2.7, 5],
                  [2, 11],
                  [0.5, 14.5],
                  [2.6, 18.4],
                  [0, 17],
                  [-2.6, 18.4],
                  [-0.5, 14.5],
                  [-2, 11],
                  [-2.7, 5],
                ],
                x,
                y + 1.8,
                0,
                0.95,
              ),
              2,
            );
            s.line(
              [
                [x, y + 5],
                [x, y + 13],
              ],
              2,
            );
          }
        }
      }
    },
  ],
  Poland: [
    [96, 96],
    ['blue', 'green'],
    'Stamped pottery from Bolesławiec',
    (s) => {
      s.grid(2, 2, (x, y) => {
        for (const r of [3.6, 14]) s.circle(x, y, r);
        s.dot(x, y, 1.6);
        for (let k = 0; k < 12; k++) {
          s.dot(...at([[7, 0]], x, y, k * 30)[0], 1, 2);
          s.dot(...at([[10.8, 0]], x, y, k * 30 + 15)[0], 1.3);
        }
        for (let k = 0; k < 16; k++)
          s.arc(...at([[17.2, 0]], x, y, k * 22.5)[0], 3.2, k * 22.5 - 100, k * 22.5 + 100);
      });
      for (const [x, y] of [
        [0, 0],
        [48, 0],
        [0, 48],
        [48, 48],
      ]) {
        for (let k = 0; k < 4; k++) s.loop(at(petal(9, 4.6, 0.6), x, y, k * 90 + 45), 2);
        s.dot(x, y, 1.3);
        for (let k = 0; k < 4; k++) s.dot(...at([[7, 0]], x, y, k * 90)[0], 0.9);
      }
    },
  ],
  Portugal: [
    [200, 170],
    ['green', 'clay'],
    'Vineyard terraces on the Douro',
    (s) => {
      const n = s.hills(2, 7),
        rows = s.levels(
          n,
          range(22, (i) => -2 + i * 0.19),
          4,
        );
      rows.forEach(({ l, pts, closed }) => {
        const wall = Math.round((l + 2) / 0.19) % 2 === 0;
        if (wall)
          s.stroke(
            pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1),
            2,
            true,
            closed,
          );
        else
          for (const [x, y, a] of along(pts, 5.4, closed))
            s.line(
              at(
                [
                  [0, -1.9],
                  [0, 1.9],
                ],
                x,
                y,
                (a * 180) / Math.PI,
              ),
            );
      });
    },
  ],
  Romania: [
    [112, 120],
    ['bark', 'gold'],
    'Carved wooden gates in Maramureș',
    (s) => {
      for (const y0 of [0, 60]) {
        // The rope, then saw teeth, then turned rosettes.
        for (const y of [y0 + 2, y0 + 14])
          s.line([
            [0, y],
            [112, y],
          ]);
        for (let i = 0; i < 14; i++)
          for (const d of [0, 2.6])
            s.curve([
              [i * 8 + d, y0 + 14],
              [i * 8 + 2 + d, y0 + 9],
              [i * 8 + 7 + d, y0 + 7],
              [i * 8 + 9 + d, y0 + 2],
            ]);
        s.line(
          range(29, (i) => [i * 4, y0 + 19 + (i % 2) * 4.4]),
          2,
        );
        s.line(
          range(29, (i) => [i * 4, y0 + 55 - (i % 2) * 4.4]),
          2,
        );
        for (let i = 0; i < 4; i++) {
          const [x, y] = [i * 28 + (y0 ? 14 : 0), y0 + 37];
          for (const r of [11.4, 9.6]) s.circle(x, y, r);
          for (let k = 0; k < 10; k++)
            s.curve(
              at(
                [
                  [1, 0],
                  [5, 2],
                  [9.4, 0],
                ],
                x,
                y,
                k * 36,
              ),
            );
          for (const d of [-2.4, 0, 2.4])
            s.shape(
              [
                [x + 14, y + d * 3 - 2.6],
                [x + 16.4, y + d * 3],
                [x + 14, y + d * 3 + 2.6],
                [x + 11.6, y + d * 3],
              ],
              2,
            );
        }
      }
    },
  ],
  Serbia: [
    [128, 128],
    ['clay', 'bark'],
    'Woven rugs from Pirot',
    (s) =>
      stitched(
        s,
        mirror([
          'xx..oo..xx..oo..x',
          '.xx..oo..xx..oo..',
          '..xx..oo..xx..oo.',
          '...xx..oo..xx..oo',
          '................o',
          'o......xx........',
          'oo....xxxx.....x.',
          'ooo..xx..xx...xx.',
          'oo..xx.oo.xx.xx..',
          'o..xx.oooo.xxx..o',
          '..xx.oo..oo.x..oo',
          '...xx.oooo.xxx..o',
          'o...xx.oo.xx.xx..',
          'oo...xx..xx...xx.',
          'o.....xxxx.....x.',
          '.......xx........',
        ])
          .map((r) => r.slice(0, 32))
          .flatMap((r) => [r]),
        'flat',
      ),
  ],
  Slovakia: [
    [128, 124],
    ['bark', 'clay'],
    'Painted log houses of Čičmany',
    (s) => {
      for (const y of [0, 31, 62, 93])
        for (const d of [0, 2])
          s.line(
            [
              [0, y + d],
              [128, y + d],
            ],
            2,
          );
      for (let i = 0; i < 8; i++) {
        const x = i * 16 + 8;
        // A row to each log: paired hooks, diamonds, nested peaks, leaves.
        for (const f of [1, -1]) {
          s.curve(
            at(
              [
                [0, 24],
                [0, 12],
                [2 * f, 6],
                [5.5 * f, 6],
                [6 * f, 10],
                [3 * f, 11],
              ],
              x,
              4,
            ),
          );
          s.line(
            at(
              [
                [0, 20],
                [5 * f, 16],
              ],
              x,
              4,
            ),
          );
          s.line(
            at(
              [
                [0, 25],
                [5 * f, 21],
              ],
              x,
              4,
            ),
          );
        }
        const q = [
          [x, 36],
          [x + 7, 47],
          [x, 58],
          [x - 7, 47],
        ];
        s.shape(q);
        s.shape(inset(q, 2.4));
        s.dot(x, 47, 1.1);
        s.line(
          [
            [x + 8, 37],
            [x + 8, 57],
          ].map(([a, b]) => [a, b]),
          2,
        );
        s.line([
          [x - 8, 89],
          [x, 67],
          [x + 8, 89],
        ]);
        for (const t of [0.35, 0.6, 0.85])
          s.line([
            [x - 8 * t, 67 + 22 * t],
            [x - 8 * t + 4.6 * t, 67 + 22 * t],
            [x, 67 + 22 * t - 4],
            [x + 8 * t - 4.6 * t, 67 + 22 * t],
            [x + 8 * t, 67 + 22 * t],
          ]);
        for (const t of [98, 105, 112])
          for (const f of [1, -1])
            s.line([
              [x, t + 6],
              [x + 7 * f, t],
            ]);
        s.line([
          [x, 98],
          [x, 121],
        ]);
      }
    },
  ],
  Slovenia: [
    [160, 150],
    ['bark', 'blue'],
    'Stone curtains in the Karst caves',
    (s) => {
      for (const [y0, off] of [
        [0, 0],
        [75, 20],
      ])
        for (let i = 0; i < 6; i++) {
          const x = off + i * 26.67 + s.rnd(-3, 3),
            len = s.rnd(38, 70),
            w = 13;
          for (let k = -5; k <= 5; k++) {
            const t = k / 5;
            s.curve([
              [x + t * w, y0],
              [x + t * w * 0.82, y0 + len * 0.18],
              [x + t * w * 0.4, y0 + len * 0.5 * (1 - 0.12 * t * t)],
              [x + t * 1.6, y0 + len * (1 - 0.22 * t * t)],
            ]);
          }
          s.dot(x, y0 + len + 3.2, 1, 2);
          for (const r of [2.4, 5]) s.arc(x, y0 + 75 - 0.5, r, 180, 360, 2);
        }
    },
  ],
  Spain: [
    [150, 150],
    ['blue', 'orange'],
    'Broken-tile mosaic, Barcelona',
    (s) => {
      s.cells(s.scatter(19)).forEach((c, i) => {
        const q = inset(c, 1.3);
        s.shape(q);
        if (i % 3 === 0) {
          const [x, y] = middle(q);
          s.hatch(inset(q, 2.2), Math.round((x * 7 + y * 3) % 180), 2.8, 2);
        } else if (i % 3 === 1) {
          const p = inset(q, 2.6);
          if (p.length) s.shape(p);
        }
      });
    },
  ],
  Sweden: [
    [96, 96],
    ['gold', 'bark'],
    'Plaited birch-bark baskets',
    (s) => {
      s.plait(4, 14.6, (i, j) => (i + j) % 2 === 0, { slant: true });
      // The grain of the bark along each strip.
      const step = 24 / Math.SQRT2;
      for (let i = 0; i < 8; i++)
        for (let j = -4; j < 4; j++) {
          const [x, y] = at([[(i + 0.5) * step, (j + 0.5) * step]], 0, 0, 45)[0];
          if (x < -0.01 || x >= 95.9 || y < -0.01 || y >= 95.9) continue;
          const turn = (i + j) % 2 === 0 ? 45 : 135;
          for (const [a, b, c] of [
            [-5, -1, -3.4],
            [-1, 5, -0.4],
            [-5.5, 0, 2.8],
            [2.4, 5.6, 4],
          ])
            s.line(
              at(
                [
                  [a, c],
                  [b, c],
                ],
                x,
                y,
                turn,
              ),
              2,
            );
        }
    },
  ],
  Switzerland: [
    [180, 190],
    ['blue', 'bark'],
    'The long bands of the Aletsch glacier',
    (s) => {
      const bend = (y) => 20 * Math.sin((TAU * y) / 190) + 7 * Math.sin((2 * TAU * y) / 190 + 1);
      s.cols(
        36,
        (x, y, i) => bend(y) + 1.3 * Math.sin((TAU * y * 2) / 190 + i),
        (i) => (i % 12 < 3 ? 2 : 1),
        10,
      );
      // Crevasses open across the ice, bowed downhill.
      for (const x of [48, 108, 168])
        for (let y = 0; y < 190; y += 9.5) {
          const l = s.rnd(5, 15);
          s.curve([
            [x + bend(y) - l, y - 2.4],
            [x + bend(y), y + 1.6],
            [x + bend(y) + l, y - 2.4],
          ]);
        }
    },
  ],
  'United Kingdom': [
    [112, 112],
    ['bark', 'green'],
    'Harris Tweed herringbone',
    (s) => {
      for (let c = 0; c < 8; c++)
        for (let k = 0; k < 28; k++) {
          const y = k * 4 + (c % 2) * 2,
            up = c % 2 ? 1 : -1;
          s.line(
            [
              [c * 14 + 0.7, y + 5.6 * up],
              [c * 14 + 13.3, y - 5.6 * up],
            ],
            1,
          );
          if (c === 2 && k % 2)
            s.line(
              [
                [c * 14 + 0.7, y + 2 + 5.6 * up],
                [c * 14 + 13.3, y + 2 - 5.6 * up],
              ],
              2,
            );
        }
      for (const y of [28, 31])
        s.line(
          [
            [0, y],
            [112, y],
          ],
          2,
        );
    },
  ],
};
