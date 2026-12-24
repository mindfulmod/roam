// Australia, New Zealand and the Pacific islands. Drawn from landscape and everyday craft; marks that
// belong to a people (tattoo, sand drawing, ancestral painting) are left to them.
import { TAU, rad, range, lerp, mod, at, ring, petal, along } from './kit.mjs';

export default {
  Australia: [
    [200, 170],
    ['orange', 'green'],
    'Long red dunes of the Simpson Desert',
    (s) => {
      // Ridges run on side by side; here and there two join.
      const n = s.hills(2, 5),
        base = range(10, (i) => i * 17 + 6);
      base.forEach((y, i) => {
        const f = (x) => 5 * n(x, y) + 1.6 * Math.sin((TAU * 3 * x) / 200 + i * 2);
        for (const d of [0, 2.2, 4.8]) s.across(range(26, (k) => [k * 8, y + d + f(k * 8)]));
        if (i % 3 === 1) {
          const x0 = 30 + i * 22;
          s.curve(
            range(9, (k) => {
              const x = x0 + k * 7,
                t = k / 8;
              return [x, y - (1 - t) ** 1.6 * 10.5 + f(mod(x, 200))];
            }),
          );
          s.curve(
            range(9, (k) => {
              const x = x0 + k * 7 + 1,
                t = k / 8;
              return [x, y + 2.4 - (1 - t) ** 1.6 * 10.5 + f(mod(x, 200))];
            }),
          );
        }
        for (let x = i * 13; x < 200 + i * 13; x += 21) {
          const v = y + 11 + f(mod(x, 200));
          for (const a of [-140, -110, -70, -40])
            s.line(
              at(
                [
                  [0.4, 0],
                  [3, 0],
                ],
                x,
                v,
                a,
              ),
              2,
            );
        }
      });
    },
  ],
  'Cook Islands': [
    [120, 120],
    ['green', 'orange'],
    'Leaf-cut tivaevae quilts',
    (s) => {
      const leaf = [
        [8, 0],
        [13, -6],
        [19, -5],
        [21, -12],
        [28, -10],
        [31, -16],
        [37, -10],
        [43, -9],
        [47, 0],
      ];
      for (const [x, y] of [
        [30, 30],
        [90, 90],
      ]) {
        for (let k = 0; k < 4; k++)
          for (const f of [1, -1]) {
            s.curve(
              at(
                leaf.map(([a, b]) => [a, b * f]),
                x,
                y,
                k * 90 + 45,
                0.86,
              ),
            );
            s.curve(
              at(
                [
                  [10, 0],
                  [15, -3],
                  [22, -5.6],
                  [30, -8],
                  [38, -4.4],
                ].map(([a, b]) => [a, b * f]),
                x,
                y,
                k * 90 + 45,
                0.86,
              ),
              1,
            );
            s.curve(
              at(
                [
                  [5, 0],
                  [11, -4.6],
                  [19, -4.4],
                  [26, 0],
                ].map(([a, b]) => [a, b * f]),
                x,
                y,
                k * 90,
              ),
              2,
            );
          }
        for (let k = 0; k < 4; k++)
          (s.line(
            at(
              [
                [8, 0],
                [36, 0],
              ],
              x,
              y,
              k * 90 + 45,
            ),
          ),
            s.line(
              at(
                [
                  [8, 0],
                  [22, 0],
                ],
                x,
                y,
                k * 90,
              ),
              2,
            ));
        for (const r of [4.6, 2.2]) s.circle(x, y, r, 2);
      }
      // Running stitches hold the leaves to the cloth.
      for (const [x, y] of [
        [90, 30],
        [30, 90],
      ])
        for (const r of [8, 13.6]) {
          const n = Math.round(r * 1.7);
          for (let k = 0; k < n; k++) s.arc(x, y, r, (k * 360) / n, ((k + 0.55) * 360) / n, 2);
        }
    },
  ],
  Fiji: [
    [160, 160],
    ['orange', 'blue'],
    'Sea fans on the soft-coral reefs',
    (s) => {
      const fan = (x, y, turn, len, deep, ink) => {
        const grow = (px, py, a, l, k) => {
          if (k === 0 || l < 1.6) return;
          const bend = s.rnd(-9, 9),
            q = at([[l, 0]], px, py, a)[0];
          s.curve([[px, py], at([[l * 0.5, l * 0.05 * bend * 0.2]], px, py, a)[0], q], ink);
          for (const f of [1, -1])
            grow(...q, a + f * s.rnd(13, 27) + bend * 0.4, l * s.rnd(0.72, 0.92), k - 1);
        };
        grow(x, y, turn, len, deep);
      };
      for (const [x, y] of [
        [40, 80],
        [120, 160],
      ])
        fan(x, y, -90, 18, 7, 1);
      for (const [x, y] of [
        [120, 74],
        [40, 154],
        [84, 86],
        [4, 6],
      ])
        fan(x, y, -90, 9.6, 5, 2);
    },
  ],
  'French Polynesia': [
    [128, 112],
    ['green', 'gold'],
    'Plaited coconut-palm leaves',
    (s) => {
      // Each leaf split down its rib, the leaflets folded over one another.
      for (let c = 0; c < 4; c++) {
        const x = c * 32;
        for (const d of [-1.3, 1.3])
          s.line(
            [
              [x + d, 0],
              [x + d, 112],
            ],
            2,
          );
        for (let k = 0; k < 8; k++) {
          const y = k * 14 + (c % 2) * 7;
          for (const d of [0, 2.4, 9.4])
            (s.line([
              [x + 1.3, y + d],
              [x + 16, y + d - 12],
            ]),
              s.line([
                [x + 30.7, y + d],
                [x + 16, y + d - 12],
              ]));
          s.line(
            [
              [x + 5, y + 3.4],
              [x + 16, y - 5.6],
              [x + 27, y + 3.4],
            ],
            2,
          );
        }
      }
    },
  ],
  'New Zealand': [
    [200, 180],
    ['blue', 'green'],
    'Braided rivers of Canterbury',
    (s) => {
      // Water parts and meets again round bars of gravel.
      const strand = [
          [20, 2, 0.3, 15],
          [34, 3, 2.1, 12],
          [46, 2, 3.9, 16],
          [60, 3, 5.2, 11],
          [72, 1, 1.2, 14],
        ],
        at0 = (x, [y, k, p, a]) =>
          y +
          a * Math.sin((TAU * k * x) / 200 + p) +
          3 * Math.sin((TAU * (k + 3) * x) / 200 + p * 2);
      for (const oy of [0, 90])
        strand.forEach((t, i) => {
          const w = [2.6, 1.6, 3, 1.4, 2][i];
          for (const d of [-w, 0, w])
            s.across(
              range(34, (k) => [(k * 200) / 33, oy + at0((k * 200) / 33 + oy, t) + d]),
              1,
            );
        });
      const wet = (x, y) =>
        [0, 90].some((oy) =>
          strand.some((t) => Math.abs(mod(y - oy - at0(x + oy, t) + 90, 180) - 90) < 4.6),
        );
      for (const [x, y] of s.scatter(7, 2500))
        if (!wet(x, y)) s.dot(x, y, s.r() < 0.4 ? 0.9 : 0.6, 2);
    },
  ],
  Samoa: [
    [112, 112],
    ['bark', 'clay'],
    'Coconut-fibre lashings that hold up a fale',
    (s) => {
      for (const [x, y] of [
        [28, 28],
        [84, 84],
      ]) {
        // Two round posts cross; cord is wound over them on both slants, thread beside thread.
        s.hide = (a, b) =>
          Math.abs(mod(a - x + 56, 112) - 56) + Math.abs(mod(b - y + 56, 112) - 56) < 27;
        for (const d of [-9, -4, 4, 9])
          (s.line([
            [x + d, y - 56],
            [x + d, y + 56],
          ]),
            s.line([
              [x - 56, y + d],
              [x + 56, y + d],
            ]));
        s.hide = null;
        for (let a = -1; a <= 1; a++)
          for (let b = -1; b <= 1; b++) {
            const c = [x + (a - b) * 9.2, y + (a + b) * 9.2],
              turn = (a + b) % 2 ? 45 : -45;
            s.hatch(
              [
                [c[0], c[1] - 8.8],
                [c[0] + 8.8, c[1]],
                [c[0], c[1] + 8.8],
                [c[0] - 8.8, c[1]],
              ],
              turn,
              2.4,
              (a + b) % 2 ? 1 : 2,
            );
          }
        s.shape([
          [x, y - 28.4],
          [x + 28.4, y],
          [x, y + 28.4],
          [x - 28.4, y],
        ]);
      }
    },
  ],
  Vanuatu: [
    [190, 180],
    ['bark', 'orange'],
    'The ash slopes of Mount Yasur',
    (s) => {
      for (const [x, y, R] of [
        [60, 62, 62],
        [152, 150, 44],
      ]) {
        for (const r of [5, 8.4, 11])
          s.loop(
            at(
              ring(16, (a) => r * (1 + 0.07 * Math.sin(3 * a + x))),
              x,
              y,
            ),
            2,
          );
        // Rain gullies start at the rim and fork on the way down.
        const n = 26;
        for (let k = 0; k < n; k++) {
          const a = (k * 360) / n,
            sway = s.rnd(-5, 5),
            split = R * s.rnd(0.42, 0.6),
            end = R * s.rnd(0.84, 1);
          const p = (r, t) => at([[r, 0]], x, y, a + t)[0];
          s.curve([p(13, 0), p(lerp(13, split, 0.5), sway * 0.4), p(split, sway * 0.7)]);
          for (const f of [-1, 1])
            s.curve([
              p(split, sway * 0.7),
              p(lerp(split, end, 0.5), sway + f * 2.4),
              p(end, sway + f * 3.6),
            ]);
        }
      }
      const n = s.hills(4, 9);
      s.hide = (x, y) => s.far([x, y], [60, 62]) < 65 || s.far([x, y], [152, 150]) < 47;
      s.rows(40, (x, y) => 4 * n(x, y), 1, 8);
      s.hide = null;
    },
  ],
};
