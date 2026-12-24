// The Americas. Each entry: tile size, two inks, what it is drawn from, and the drawing.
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

export default {
  Argentina: [
    [160, 170],
    ['blue', 'bark'],
    'The ice front of Perito Moreno',
    (s) => {
      // Pillars of ice, split from top to foot, in three standing rows.
      for (let j = 0; j < 2; j++) {
        const y0 = j * 85,
          n = 16,
          tops = range(n, () => s.rnd(4, 24)),
          xs = range(n, (i) => i * 10 + s.rnd(-2.5, 2.5));
        for (let i = 0; i < n; i++) {
          const x = xs[i],
            next = i + 1 < n ? xs[i + 1] : xs[0] + 160,
            t = tops[i],
            u = tops[(i + 1) % n],
            m = (x + next) / 2;
          s.line(
            [
              [x, y0 + Math.max(t, u) + 3],
              [m - 1, y0 + t],
              [next, y0 + Math.max(u, tops[(i + 2) % n]) + 3],
            ].map((p, k) => (k === 0 ? [x, y0 + Math.max(t, tops[(i + n - 1) % n]) + 3] : p)),
          );
          const crack = range(6, (k) => [
            x + (k ? s.rnd(-1.6, 1.6) : 0),
            y0 + lerp(Math.max(t, tops[(i + n - 1) % n]) + 3, 78, k / 5),
          ]);
          s.line(crack);
          s.line(
            crack.slice(1, 5).map(([a, b]) => [a + 2.2, b]),
            2,
          );
          for (let k = 0; k < 4; k++) {
            const y = y0 + s.rnd(t + 14, 72),
              a = s.rnd(2, 4);
            s.line(
              [
                [x + a, y],
                [m, y + s.rnd(-2.5, 2.5)],
                [next - 2, y + s.rnd(-3, 3)],
              ],
              k % 2 ? 2 : 1,
            );
          }
        }
        s.rows(1, () => 0);
        for (const d of [79, 81.6])
          s.across(
            range(17, (k) => [k * 10, y0 + d + 0.8 * Math.sin((k * TAU) / 4)]),
            2,
          );
      }
    },
  ],
  Bahamas: [
    [200, 170],
    ['blue', 'gold'],
    'Sandbars off the Exumas',
    (s) => {
      // Tide pulls the white sand into long feathered bars.
      const a = s.hills(2, 6),
        b = s.hills(3, 7),
        f = (x, y) =>
          Math.sin(TAU * ((2 * y) / 170 + (1 * x) / 200) + 2.3 * a(x, y)) + 0.3 * b(x, y);
      s.level(f, [-0.9, -0.6, -0.3, 0], 1);
      s.level(f, [0.3, 0.55, 0.8, 1.05], 2);
    },
  ],
  Belize: [
    [190, 180],
    ['blue', 'green'],
    'The Blue Hole and its reef',
    (s) => {
      const wob = (r, k) =>
        ring(22, (a) => r * (1 + 0.05 * Math.sin(3 * a + k) + 0.035 * Math.sin(5 * a + 2 * k)));
      for (const [x, y, r, k] of [
        [62, 62, 30, 1],
        [152, 146, 17, 2.4],
      ]) {
        for (let q = 0; q < 6; q++) s.circle(x, y, r * (0.94 - q * 0.13));
        // Coral grows out from the rim in fingers.
        for (const e of [1.08, 1.4]) s.loop(at(wob(r * e, k), x, y), 2);
        for (let q = 0; q < 44; q++) {
          const a = (q * 360) / 44,
            l = q % 2 ? 1.33 : 1.24;
          s.line(
            at(
              [
                [r * 1.13, 0],
                [r * l, 0],
              ],
              x,
              y,
              a,
            ),
            2,
          );
        }
      }
      const n = s.hills(3, 7),
        clear = (x, y) => s.far([x, y], [62, 62]) < 45 || s.far([x, y], [152, 146]) < 27;
      s.hide = clear;
      s.level(n, [0.3, 0.6, 0.9, 1.2, 1.6], 2);
      s.level(n, [-1.7, -1.3, -0.95, -0.6, -0.25], 1);
      s.hide = null;
    },
  ],
  Bolivia: [
    [170, 160],
    ['bark', 'blue'],
    'Salt ridges on the Salar de Uyuni',
    (s) => {
      s.cells(s.scatter(27)).forEach((c) => {
        const q = inset(c, 1.2),
          edge = along(q, 5, true).map(([x, y]) => [x + s.rnd(-0.7, 0.7), y + s.rnd(-0.7, 0.7)]);
        s.loop(edge);
        const p = inset(c, 3.6);
        if (p.length)
          s.loop(
            along(p, 6, true).map(([x, y]) => [x + s.rnd(-0.8, 0.8), y + s.rnd(-0.8, 0.8)]),
            2,
          );
        const [x, y] = middle(c);
        for (let k = 0; k < 5; k++) s.dot(x + s.rnd(-6, 6), y + s.rnd(-6, 6), 0.6, 2);
      });
    },
  ],
  Brazil: [
    [190, 160],
    ['gold', 'blue'],
    'Dunes and rain pools, Lençóis Maranhenses',
    (s) => {
      const crest = (x, j) =>
        7 * Math.sin((TAU * 2 * x) / 190 + j * 1.9) + 4 * Math.sin((TAU * 3 * x) / 190 + j * 2.7);
      for (let j = 0; j < 4; j++) {
        const y0 = j * 40;
        for (const [d, k] of [
          [0, 1],
          [3, 0.94],
          [6, 0.86],
          [9, 0.76],
          [12, 0.64],
        ])
          s.across(range(39, (i) => [i * 5, y0 + d + k * crest(i * 5, j)]));
        for (let i = 0; i < 3; i++) {
          const x = i * 63.3 + 20 + j * 21,
            y = y0 + 25 + 0.45 * crest(mod(x, 190), j),
            pool = [
              [-20, 1],
              [-10, -5],
              [3, -4],
              [14, -7],
              [23, -1],
              [15, 6],
              [2, 5],
              [-10, 8],
            ];
          for (const k of [1, 0.76, 0.5, 0.24]) s.loop(at(pool, x, y, 0, k), 2);
        }
      }
    },
  ],
  Canada: [
    [200, 190],
    ['green', 'blue'],
    'Lakes of the Canadian Shield',
    (s) => {
      // Ice ground the rock one way; the lakes still lie along it.
      const n = s.hills(4, 14, 1.2),
        f = (x, y) => {
          const u = x / 200,
            v = y / 190;
          return (
            0.7 * n(x, y) +
            0.75 * Math.sin(TAU * (2 * u - 3 * v) + 2 * n(x, y)) +
            0.35 * Math.sin(TAU * (u - 4 * v))
          );
        };
      s.level(f, [0.1, 0.45, 0.85, 1.25], 1);
      s.level(f, [-0.42], 2);
      s.hide = (x, y) => f(x, y) > -0.56;
      s.rows(38, () => 0, 2, 20);
      s.hide = null;
    },
  ],
  Chile: [
    [108, 112],
    ['bark', 'clay'],
    'Larch shingles on Chiloé houses',
    (s) => {
      // Every row is cut to its own shape: round, pointed, notched, scalloped.
      const ends = [
        [
          [-9, 13],
          [-7.4, 20],
          [0, 25],
          [7.4, 20],
          [9, 13],
        ],
        [
          [-9, 15],
          [0, 25],
          [9, 15],
        ],
        [
          [-9, 25],
          [-4.5, 25],
          [-4.5, 17],
          [4.5, 17],
          [4.5, 25],
          [9, 25],
        ],
        [
          [-9, 16],
          [-5.4, 17.4],
          [-3.6, 22],
          [0, 25],
          [3.6, 22],
          [5.4, 17.4],
          [9, 16],
        ],
      ];
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 6; i++) {
          const x = i * 18 + (j % 2) * 9 + 9,
            y = j * 28,
            e = ends[j],
            how = j === 0 || j === 3 ? 'curve' : 'line';
          s[how](at(e, x, y));
          s[how](at(e, x, y - 2.6, 0, 0.86, 1), 2);
          s.line([
            [x - 9, y - 1],
            [x - 9, y + e[0][1]],
          ]);
          // Weathered grain.
          for (const [d, a, b] of [
            [-5, 1, 10],
            [-2, 4, 14],
            [1.4, 0, 9],
            [4.6, 5, 13],
          ])
            s.line(
              [
                [x + d, y + a],
                [x + d, y + b],
              ],
              2,
            );
        }
    },
  ],
  Colombia: [
    [120, 116],
    ['bark', 'gold'],
    'The black and cream bands of the sombrero vueltiao',
    (s) => {
      const band = (rows, y0, u, ink) =>
        rows.forEach((row, j) =>
          [...row.repeat(Math.round(120 / u / row.length))].forEach((k, i) => {
            if (k === 'x')
              for (const t of [0.25, 0.75])
                s.line(
                  [
                    [i * u + 0.2, y0 + (j + t) * u],
                    [(i + 1) * u - 0.2, y0 + (j + t) * u],
                  ],
                  ink,
                );
          }),
        );
      for (const y of [1, 4, 27, 30, 53, 56, 84, 87, 111, 114])
        s.line([
          [0, y],
          [120, y],
        ]);
      band(
        [
          'x....x....',
          'xx..xx...x',
          '.xxxx.x.x.',
          '..xx...x..',
          '.xxxx.x.x.',
          'xx..xx...x',
          'x....x....',
        ],
        5.1,
        3,
        1,
      );
      band(['xxx...', '..x.xx', 'x.x.x.', 'x...x.', 'xxxxx.', '......', '.xxxxx'], 31.1, 3, 1);
      band(
        [
          '...xx...',
          '..x..x..',
          '.x.xx.x.',
          'x.x..x.x',
          'x.x..x.x',
          '.x.xx.x.',
          '..x..x..',
          '...xx...',
        ],
        58.5,
        3,
        2,
      );
      band(
        ['x...x...', 'xx.xxx.x', '.xxx.xxx', 'x.x.x.x.', '.xxx.xxx', 'xx.xxx.x', 'x...x...'],
        88.6,
        3,
        1,
      );
    },
  ],
  'Costa Rica': [
    [132, 132],
    ['orange', 'green'],
    'Painted oxcart wheels from Sarchí',
    (s) => {
      for (const [x, y] of [
        [33, 33],
        [99, 99],
      ]) {
        for (const r of [43, 40.4, 30, 11]) s.circle(x, y, r);
        for (let k = 0; k < 16; k++) {
          const a = k * 22.5;
          s.shape(
            at(
              [
                [11, 0],
                [20, -3.4],
                [30, 0],
                [20, 3.4],
              ],
              x,
              y,
              a,
            ),
            k % 2 ? 2 : 1,
          );
          s.line(
            at(
              [
                [13, 0],
                [28, 0],
              ],
              x,
              y,
              a,
            ),
            k % 2 ? 2 : 1,
          );
          s.arc(...at([[35.2, 0]], x, y, a + 11.25)[0], 4.4, a - 80, a + 102, 2);
          s.dot(...at([[36, 0]], x, y, a + 11.25)[0], 1);
          s.loop(at(petal(8.6, 3.4), x, y, a), 1);
        }
      }
      for (const [x, y] of [
        [99, 33],
        [33, 99],
      ])
        for (let k = 0; k < 8; k++) s.loop(at(petal(13, 6, 0.64), x, y, k * 45), 2);
    },
  ],
  Cuba: [
    [80, 80],
    ['clay', 'green'],
    'Cement floor tiles in old Havana',
    (s) => {
      for (let k = 0; k < 4; k++) {
        const c = (p) => at(p, 40, 40, k * 90);
        // Four tiles make the figure: an eight-pointed middle, scrolling leaves, a ring at the corners.
        s.line(
          c([
            [0, -22],
            [6, -9.3],
            [15.6, -15.6],
          ]),
        );
        s.line(
          c([
            [15.6, -15.6],
            [9.3, -6],
            [22, 0],
          ]),
        );
        s.line(
          c([
            [0, -16.6],
            [4, -6.4],
          ]),
          1,
        );
        for (const f of [1, -1]) {
          s.curve(
            c([
              [25, 1.4 * f],
              [30, 5 * f],
              [31, 11 * f],
              [26, 14 * f],
              [22.6, 10.6 * f],
              [25.4, 8.4 * f],
            ]),
            2,
          );
          s.curve(
            c([
              [25, 1.4 * f],
              [34, 2.6 * f],
              [37.4, 9 * f],
              [34, 17 * f],
              [26, 20 * f],
            ]),
            2,
          );
        }
        for (const r of [17, 14, 6.6]) s.arc(...c([[40, 40]])[0], r, 180 + k * 90, 270 + k * 90);
        for (let i = 0; i < 3; i++)
          s.loop(
            at(
              petal(7, 3.6),
              ...at([[6.8, 0]], ...c([[40, 40]])[0], 195 + k * 90 + i * 30)[0],
              195 + k * 90 + i * 30,
            ),
            1,
          );
        s.line(
          c([
            [40, -23],
            [40, 23],
          ]),
          2,
        );
      }
      for (const r of [5.4, 2.6]) s.circle(40, 40, r);
    },
  ],
  'Dominican Republic': [
    [160, 150],
    ['blue', 'bark'],
    'The clouded veins of larimar stone',
    (s) => {
      const pts = s.scatter(33),
        n = s.hills(4, 9),
        f = (x, y) => {
          const [u, v] = [x + 5 * n(x, y), y + 5 * n(mod(x + 70, 160), mod(y + 40, 150))],
            d = pts.map((p) => s.far([u, v], p)).sort((a, b) => a - b);
          return d[1] - d[0];
        };
      s.level(f, [2.6], 2, 4);
      s.level(f, [7, 13, 20], 1, 5);
    },
  ],
  Ecuador: [
    [144, 144],
    ['gold', 'bark'],
    'The crown of a toquilla straw hat',
    (s) => {
      // Straw starts at the button in the middle and winds out both ways.
      for (const [x, y] of [
        [36, 36],
        [108, 108],
      ]) {
        const n = 26;
        for (let k = 0; k < n; k++)
          for (const f of [1, -1])
            s.curve(
              range(8, (i) => {
                const r = lerp(5, 46, i / 7),
                  a = (k / n) * TAU + f * 0.62 * Math.log(r / 5);
                return [x + r * Math.cos(a), y + r * Math.sin(a)];
              }),
              f > 0 ? 1 : 2,
            );
        for (const r of [5, 3, 46, 48.4]) s.circle(x, y, r);
      }
      s.hide = (x, y) => s.far([x, y], [36, 36]) < 49.5 || s.far([x, y], [108, 108]) < 49.5;
      for (let i = 0; i < 24; i++)
        (s.line(
          [
            [i * 6, 0],
            [i * 6 + 144, 144],
          ],
          2,
        ),
          s.line(
            [
              [i * 6, 0],
              [i * 6 - 144, 144],
            ],
            1,
          ));
      s.hide = null;
    },
  ],
  Guatemala: [
    [120, 128],
    ['blue', 'clay'],
    'Jaspe cloth from Salcajá',
    (s) => {
      // Threads tied and dyed before weaving: small figures with blurred ends between plain stripes.
      for (const [y0, off] of [
        [0, 0],
        [64, 20],
      ]) {
        for (const y of [2, 4.6, 32, 34.6])
          s.line([
            [0, y0 + y],
            [120, y0 + y],
          ]);
        for (let c = 0; c < 3; c++) {
          const x = c * 40 + off,
            half = [4, 5, 6, 3, 11, 12, 11, 4, 5, 6, 7, 8, 5];
          half.forEach((w, r) =>
            s.line(
              [
                [x + 10 - w * 0.8 + s.rnd(-1, 1), y0 + 7 + r * 1.9],
                [x + 10 + w * 0.8 + s.rnd(-1, 1), y0 + 7 + r * 1.9],
              ],
              1,
            ),
          );
          for (let r = 0; r < 13; r++) {
            const w = 9 - Math.abs(r - 6) * 1.3;
            s.line(
              [
                [x + 30 - w + s.rnd(-1, 1), y0 + 7 + r * 1.9],
                [x + 30 + w + s.rnd(-1, 1), y0 + 7 + r * 1.9],
              ],
              2,
            );
          }
        }
        for (let i = 0; i < 20; i++)
          for (const [t, f] of [
            [40, 1],
            [47, -1],
            [54, 1],
          ])
            s.line(
              [
                [i * 6, y0 + t + 2 * f],
                [i * 6 + 3, y0 + t - 2 * f],
                [i * 6 + 6, y0 + t + 2 * f],
              ],
              t === 47 ? 2 : 1,
            );
        for (const y of [59, 61.4])
          s.line(
            [
              [0, y0 + y],
              [120, y0 + y],
            ],
            2,
          );
      }
    },
  ],
  Honduras: [
    [170, 160],
    ['clay', 'green'],
    'Brain coral off Roatán',
    (s) => {
      // Ridge pushes groove away and groove pushes ridge, over and over, until a maze settles.
      const nx = 68,
        ny = 64,
        near = [];
      for (let a = -5; a <= 5; a++)
        for (let b = -5; b <= 5; b++) {
          const d = a * a + b * b;
          if (d < 27) near.push([a, b, Math.exp(-d / 3.4) / 3.4 - Math.exp(-d / 8.6) / 8.6]);
        }
      let u = range(nx * ny, () => s.rnd(-1, 1));
      for (let t = 0; t < 26; t++)
        u = u.map((_, i) => {
          const x = i % nx,
            y = Math.floor(i / nx);
          return Math.tanh(
            5 * near.reduce((v, [a, b, w]) => v + w * u[mod(x + a, nx) + mod(y + b, ny) * nx], 0),
          );
        });
      const f = (x, y) =>
        u[mod(Math.round((x * nx) / 170), nx) + mod(Math.round((y * ny) / 160), ny) * nx];
      s.level(f, [0], 1, 2.5);
    },
  ],
  Jamaica: [
    [180, 150],
    ['blue', 'green'],
    'Ridges of the Blue Mountains in mist',
    (s) => {
      const N = 10,
        line = range(N, (i) => {
          const f = s.hills(7, 12),
            g = s.hills(2, 4);
          return range(
            61,
            (k) =>
              i * 15 +
              15 -
              13 -
              9 * g(mod(k * 3, 180), 0) -
              4.4 * f(mod(k * 3, 180), 0) * (0.6 + 0.4 * g(mod(k * 3 + 50, 180), 0)),
          );
        });
      // Nearer ridges hide what lies behind them.
      const front = (i, k) =>
        Math.min(...range(4, (q) => line[(i + q + 1) % N][k] + (i + q + 1 >= N ? 150 : 0)));
      for (let i = 0; i < N; i++)
        for (const [d, ink] of [
          [0, 1],
          [2.6, 1],
          [6, 2],
          [10.4, 2],
        ]) {
          let run = [];
          for (let k = 0; k <= 60; k++) {
            const y = line[i][k] + d;
            if (y < front(i, k) - 0.8) run.push([k * 3, y]);
            if (y >= front(i, k) - 0.8 || k === 60) {
              if (run.length > 1) s.line(run, ink);
              run = [];
            }
          }
        }
    },
  ],
  Mexico: [
    [96, 108],
    ['clay', 'bark'],
    'Stone fretwork at Mitla',
    (s) => {
      for (let i = 0; i < 2; i++) {
        const x = i * 48;
        // The stepped spiral, drawn twice over so it reads as cut stone.
        const fret = [
          [0, 48],
          [6, 48],
          [6, 42],
          [12, 42],
          [12, 36],
          [18, 36],
          [18, 30],
          [24, 30],
          [24, 6],
          [42, 6],
          [42, 24],
          [33, 24],
          [33, 15],
        ];
        const inner = fret.map(([a, b]) => [a, b]);
        s.line(at(inner, x, 0));
        s.line(
          at(
            [
              [0, 51],
              [9, 51],
              [9, 45],
              [15, 45],
              [15, 39],
              [21, 39],
              [21, 33],
              [27, 33],
              [27, 9],
              [39, 9],
              [39, 21],
              [36, 21],
              [36, 15],
              [33, 15],
            ],
            x,
            0,
          ),
        );
        s.line(
          at(
            [
              [48, 48],
              [42, 48],
              [42, 42],
              [36, 42],
              [36, 36],
              [30, 36],
              [30, 27],
              [45, 27],
              [45, 3],
              [21, 3],
              [21, 27],
              [15, 27],
              [15, 33],
              [9, 33],
              [9, 39],
              [3, 39],
              [3, 45],
              [0, 45],
            ],
            x,
            0,
          ),
          2,
        );
      }
      for (const y of [0, 54, 57, 105])
        s.line([
          [0, y],
          [96, y],
        ]);
      for (let i = 0; i < 4; i++) {
        const x = i * 24;
        for (const [r, ink] of [
          [1, 1],
          [0.66, 2],
          [0.33, 1],
        ]) {
          const st = [
            [12, -21],
            [8, -21],
            [8, -14],
            [4, -14],
            [4, -7],
            [0, -7],
            [0, 7],
            [4, 7],
            [4, 14],
            [8, 14],
            [8, 21],
            [16, 21],
            [16, 14],
            [20, 14],
            [20, 7],
            [24, 7],
            [24, -7],
            [20, -7],
            [20, -14],
            [16, -14],
            [16, -21],
          ];
          s.shape(
            st.map(([a, b]) => [x + 12 + (a - 12) * r, 81 + b * r]),
            ink,
          );
        }
      }
    },
  ],
  Nicaragua: [
    [190, 170],
    ['blue', 'green'],
    'Ometepe, two volcanoes in one lake',
    (s) => {
      const n = s.hills(5, 12),
        cones = [
          [64, 72, 34],
          [126, 98, 27],
        ],
        f = (x, y) => {
          const h = cones.map(([a, b, r]) => {
            const dx = mod(x - a + 95, 190) - 95,
              dy = mod(y - b + 85, 170) - 85,
              d = Math.hypot(dx, dy),
              t = Math.atan2(dy, dx);
            return (r * 1.55 - d - 1.6 * Math.sin(9 * t) * Math.min(1, d / 16)) / 10;
          });
          return Math.log(Math.exp(2 * h[0]) + Math.exp(2 * h[1])) / 2 + 0.16 * n(x, y);
        };
      s.level(
        f,
        range(10, (i) => 0.1 + i * 0.52),
        2,
      );
      for (const [x, y] of cones) for (const r of [2, 3.6]) s.circle(x, y, r, 2);
      s.hide = (x, y) => f(x, y) > -0.25;
      s.rows(30, (x, y, i) => 1.1 * Math.sin((TAU * 6 * x) / 190 + i * 1.7), 1, 5);
      s.hide = null;
    },
  ],
  Panama: [
    [180, 120],
    ['blue', 'bark'],
    'Lock chambers of the canal, from above',
    (s) => {
      for (const [y, off] of [
        [4, 0],
        [64, 45],
      ]) {
        for (const d of [0, 3, 21, 24, 28, 31, 49, 52])
          s.line(
            [
              [0, y + d],
              [180, y + d],
            ],
            d === 24 || d === 28 ? 2 : 1,
          );
        for (const [lane, slip] of [
          [3, 0],
          [31, 22],
        ])
          for (let i = 0; i < 2; i++) {
            const x = off + slip + i * 90;
            // Mitre gates close against the higher water.
            for (const e of [0, 2.4])
              s.line([
                [x + e, y + lane],
                [x + 6 + e, y + lane + 9],
                [x + e, y + lane + 18],
              ]);
            const [a, b] = [x + 17, y + lane + 9];
            if ((i + lane) % 2) {
              for (const k of [1, 0.8])
                s.curve(
                  at(
                    [
                      [0, -5.4],
                      [38, -5.4],
                      [50, -3.6],
                      [58, 0],
                      [50, 3.6],
                      [38, 5.4],
                      [0, 5.4],
                      [0, -5.4],
                    ].map(([p, q]) => [p - 29, q]),
                    a + 29,
                    b,
                    0,
                    k,
                  ),
                  2,
                );
              for (let k = 0; k < 6; k++) s.shape(rect(a + 7 + k * 6, b - 3, 4.6, 6), 2);
            } else
              for (const d of [-5, -1.7, 1.7, 5])
                s.curve(
                  range(9, (k) => [a + k * 7.4, b + d + 0.8 * Math.sin(k * 1.9 + d)]),
                  1,
                );
          }
        for (let x = 3; x < 180; x += 6) for (const d of [1.5, 50.5]) s.dot(x, y + d, 0.6, 2);
      }
    },
  ],
  Paraguay: [
    [128, 128],
    ['bark', 'orange'],
    'Ñandutí, spider-web lace',
    (s) => {
      const web = (x, y, r, kind) => {
        const n = 32;
        for (const k of [1, 0.96]) s.circle(x, y, r * k);
        for (let k = 0; k < n; k++)
          s.line(
            at(
              [
                [r * 0.1, 0],
                [r * 0.96, 0],
              ],
              x,
              y,
              (k * 360) / n,
            ),
            1,
          );
        s.loop(
          at(
            ring(n * 2, (a, i) => r * (i % 2 ? 0.3 : 0.2)),
            x,
            y,
          ),
          2,
        );
        const p = kind ? 8 : 16;
        for (const [a, b] of [
          [0.44, 0.6],
          [0.5, 0.66],
          [0.56, 0.72],
        ])
          s.shape(
            at(
              ring(p * 2, (_, i) => r * (i % 2 ? a : b)),
              x,
              y,
            ),
            2,
          );
        s.loop(
          at(
            ring(n * 2, (a, i) => r * (i % 2 ? 0.9 : 0.82)),
            x,
            y,
          ),
          2,
        );
        for (const k of [0.1, 0.17, 0.38]) s.circle(x, y, r * k);
      };
      for (const [x, y] of [
        [32, 32],
        [96, 96],
      ])
        web(x, y, 31.6, 0);
      for (const [x, y] of [
        [96, 32],
        [32, 96],
      ])
        web(x, y, 31.6, 1);
      for (const [x, y] of [
        [0, 0],
        [64, 0],
        [0, 64],
        [64, 64],
      ]) {
        s.circle(x, y, 6);
        for (let k = 0; k < 12; k++)
          s.line(
            at(
              [
                [1.4, 0],
                [k % 3 ? 6 : 12.6, 0],
              ],
              x,
              y,
              k * 30,
            ),
            1,
          );
      }
    },
  ],
  Peru: [
    [180, 150],
    ['bark', 'gold'],
    'Fitted Inca stones in Cusco',
    (s) => {
      const seeds = [];
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 5; i++)
          seeds.push([(i + (j % 2) * 0.5) * 36 + s.rnd(-7, 7), (j + 0.5) * 30 + s.rnd(-4.6, 4.6)]);
      s.cells(seeds).forEach((c, i) => {
        s.loop(round(inset(c, 0.7), 4));
        const q = inset(c, 3.2);
        if (q.length) s.loop(round(q, 6));
        // The face bulges: light catches the upper edge, and a few stones keep their lifting knobs.
        const [x, y] = middle(c);
        for (const d of [6, 8.6]) {
          const p = inset(c, d);
          if (p.length) {
            const r = round(p, 7),
              top = r.filter((v) => v[1] < y - 1).sort((a, b) => a[0] - b[0]);
            if (top.length > 2) s.curve(top, 2);
          }
        }
        if (i % 4 === 1) for (const f of [-7, 7]) s.arc(x + f, y + 7, 2, 0, 360, 2);
      });
    },
  ],
  'Puerto Rico': [
    [160, 160],
    ['green', 'bark'],
    'Tree ferns in El Yunque',
    (s) => {
      const frond = (x, y, turn, len, ink) => {
        const spine = (t) => [len * t, -len * 0.2 * Math.sin(Math.PI * t * 0.8)];
        s.curve(
          at(
            range(8, (i) => spine(i / 7)),
            x,
            y,
            turn,
          ),
          ink,
        );
        for (let i = 1; i < 18; i++) {
          const t = i / 18,
            [a, b] = spine(t),
            l = len * 0.27 * Math.sin(Math.PI * (0.12 + 0.86 * t)) ** 0.8;
          for (const f of [1, -1])
            s.line(
              at(
                [
                  [a, b],
                  [a + l * 0.68, b + f * l],
                ],
                x,
                y,
                turn,
              ),
              ink,
            );
        }
      };
      const heart = [
        [40, 40],
        [120, 120],
      ];
      for (const [x, y] of heart) {
        for (let k = 0; k < 7; k++)
          frond(...at([[7, 0]], x, y, k * 51.4 + x)[0], k * 51.4 + x, 48, 1);
        s.circle(x, y, 3, 2);
        for (let k = 0; k < 4; k++)
          s.curve(
            at(spiral(1.2, 0.6, 3.6, 12, 40), ...at([[7, 0]], x, y, k * 90 + 20)[0], k * 90),
            2,
          );
      }
      for (const [x, y] of [
        [120, 40],
        [40, 120],
      ])
        for (let k = 0; k < 5; k++)
          frond(...at([[4, 0]], x, y, k * 72 + 10)[0], k * 72 + 10, 26, 2);
    },
  ],
  'United States': [
    [180, 180],
    ['green', 'gold'],
    'Round fields on the Great Plains',
    (s) => {
      // One watering arm turning in each square mile.
      for (const x of [0, 60, 120])
        for (const d of [-0.9, 0.9])
          (s.line(
            [
              [x + d, 0],
              [x + d, 180],
            ],
            2,
          ),
            s.line(
              [
                [0, x + d],
                [180, x + d],
              ],
              2,
            ));
      s.grid(3, 3, (x, y, i, j) => {
        const k = (i * 2 + j * 5) % 9;
        if (k === 4) {
          for (const [a, b] of [
            [-14, -14],
            [14, -14],
            [-14, 14],
            [14, 14],
          ])
            for (const r of [12.6, 9.8, 7, 4.2]) s.circle(x + a, y + b, r);
        } else if (k === 7) s.hatch(rect(x - 27, y - 27, 54, 54), 0, 3.6, 2);
        else {
          const wedge = k % 3 === 2;
          for (let r = 26.6; r > 2; r -= 3.1)
            wedge ? s.arc(x, y, r, 40 + k * 20, 310 + k * 20) : s.circle(x, y, r, 1);
          const a = 40 + k * 41;
          s.line(
            at(
              [
                [0, 0],
                [26.6, 0],
              ],
              x,
              y,
              wedge ? 40 + k * 20 : a,
            ),
            2,
          );
          if (wedge)
            s.line(
              at(
                [
                  [0, 0],
                  [26.6, 0],
                ],
                x,
                y,
                310 + k * 20,
              ),
              2,
            );
          for (const [p, q] of [
            [-1, -1],
            [1, 1],
          ])
            s.line(
              [
                [x + p * 27, y + q * 17],
                [x + p * 27, y + q * 27],
                [x + p * 17, y + q * 27],
              ],
              2,
            );
        }
      });
    },
  ],
  Uruguay: [
    [168, 144],
    ['clay', 'bark'],
    'The waving brick walls of Eladio Dieste',
    (s) => {
      // Straight at the foot, the wall swings further with every course.
      const N = 24,
        y = (x, j) => {
          const c = mod(j, N) / N;
          return j * 6 + 7 * Math.sin(Math.PI * c) * Math.sin((TAU * 2 * x) / 168);
        };
      for (let j = 0; j < N; j++) {
        s.across(range(29, (k) => [k * 6, y(k * 6, j)]));
        for (let x = j % 2 ? 7 : 0; x < 168; x += 14)
          s.line(
            [
              [x, y(x, j)],
              [x, j === N - 1 ? 144 + y(x, 0) : y(x, j + 1)],
            ],
            2,
          );
      }
    },
  ],
};
