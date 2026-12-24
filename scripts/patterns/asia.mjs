// Asia and the Middle East. Each entry: tile size, two inks, what it is drawn from, and the drawing.
import {
  TAU,
  rad,
  range,
  lerp,
  mod,
  at,
  ring,
  spiral,
  petal,
  rect,
  middle,
  inset,
  round,
  along,
  cut,
} from './kit.mjs';

// A polygon of n sides, r to its corners.
const poly = (n, r, turn = 0) => ring(n, r).length && at(ring(n, r), 0, 0, turn);
// Star lattices the joiners' way: from the middle of every side of a grid of polygons, two lines
// set off at the same angle, and each stops where it meets its neighbour's.
const star = (s, p, angle, ink = 1, width = 0) => {
  const [mx, my] = middle(p),
    rays = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      t = Math.atan2(b[1] - a[1], b[0] - a[0]),
      dir = (b[0] - a[0]) * (my - m[1]) - (b[1] - a[1]) * (mx - m[0]) > 0 ? 1 : -1;
    rays.push([m, t + dir * rad(angle)], [m, t + Math.PI - dir * rad(angle)]);
  });
  const n = rays.length;
  for (let i = 0; i < n; i += 2) {
    // The ray leaning towards the next side meets the one that side leans back.
    const [a, ta] = rays[i],
      [b, tb] = rays[(i + 3) % n],
      d = Math.cos(ta) * Math.sin(tb) - Math.sin(ta) * Math.cos(tb),
      k = ((b[0] - a[0]) * Math.sin(tb) - (b[1] - a[1]) * Math.cos(tb)) / d,
      x = [a[0] + k * Math.cos(ta), a[1] + k * Math.sin(ta)];
    if (!width) s.line([a, x, b], ink);
    else
      for (const e of [-width / 2, width / 2]) {
        const off = ([q, t], f) => [q[0] - Math.sin(t) * e * f, q[1] + Math.cos(t) * e * f],
          toMid = Math.hypot(x[0] - mx, x[1] - my) || 1,
          bend = e / Math.sin(Math.acos(Math.max(-1, Math.min(1, Math.cos((ta - tb) / 2)))) || 1);
        s.line(
          [
            off([a, ta], 1),
            [x[0] + ((mx - x[0]) / toMid) * bend, x[1] + ((my - x[1]) / toMid) * bend],
            off([b, tb], -1),
          ],
          ink,
        );
      }
  }
};

export default {
  Armenia: [
    [140, 130],
    ['bark', 'clay'],
    'The basalt columns of Garni gorge',
    (s) => {
      // Looking up at the ends of the columns: near-hexagons, each cooled inwards.
      const seeds = [];
      s.grid(6, 6, (x, y) => seeds.push([x + s.rnd(-2.6, 2.6), y + s.rnd(-2.6, 2.6)]), 0.5);
      s.cells(seeds).forEach((c, i) => {
        s.shape(inset(c, 0.9));
        for (const d of [3, 5.2, 7.4, 9.6]) {
          const q = inset(c, d);
          if (q.length > 2 && (i % 3 || d < 6)) s.shape(q, 2);
        }
      });
    },
  ],
  Azerbaijan: [
    [116, 116],
    ['orange', 'blue'],
    'Shebeke windows in Sheki, set without glue',
    (s) => {
      // Octagons and squares; a star of eight points grows in each octagon.
      const a = 58 / (1 + Math.SQRT2),
        r = a / 2 / Math.sin(Math.PI / 8);
      s.grid(2, 2, (x, y) => {
        star(s, at(poly(8, r, 22.5), x, y), 62, 1, 3);
        s.loop(
          at(
            ring(16, (t, i) => (i % 2 ? 6.4 : 4.6)),
            x,
            y,
          ),
          2,
        );
        s.circle(x, y, 2.4, 2);
        for (let k = 0; k < 8; k++)
          s.shape(
            at(
              [
                [19.5, 0],
                [22.4, 1.8],
                [25.3, 0],
                [22.4, -1.8],
              ],
              x,
              y,
              k * 45 + 22.5,
            ),
            2,
          );
        star(s, at(poly(4, a / Math.SQRT2, 0), x + 29, y + 29), 28, 1, 3);
        s.circle(x + 29, y + 29, 2.2, 2);
      });
    },
  ],
  Bhutan: [
    [126, 120],
    ['clay', 'green'],
    'Brocade woven for a kira',
    (s) => {
      const rows = [
        'xx....x....xx.oooooo.',
        'x....xxx....x........',
        '....xx.xx.....o....o.',
        '...xx.o.xx....oo..oo.',
        '..xx.ooo.xx..o.oooo.o',
        '.xx.oo.oo.xx.oo....oo',
        'xx.oo.x.oo.xx.oo..oo.',
        '.xx.oo.oo.xx.oo....oo',
        '..xx.ooo.xx..o.oooo.o',
        '...xx.o.xx....oo..oo.',
        '....xx.xx.....o....o.',
        'x....xxx....x........',
        'xx....x....xx.oooooo.',
        '.....................',
        'x.x.x.x.x.x.x.x.x.x.x',
        '.....................',
      ];
      s.chart(rows, (k, x, y, i, j, cw, ch) => {
        for (const t of [0.2, 0.5, 0.8])
          s.line(
            [
              [x + cw * t, y + 0.3],
              [x + cw * t, y + ch - 0.3],
            ],
            k === 'o' ? 2 : 1,
          );
      });
      for (const y of [98.6, 111.4, 114.2])
        s.line([
          [0, y],
          [126, y],
        ]);
    },
  ],
  Cambodia: [
    [96, 96],
    ['clay', 'bark'],
    'The checked cotton krama',
    (s) => {
      for (let k = 0; k < 6; k++)
        for (let i = 0; i < 4; i++) {
          const a = k * 16 + 1.2 + i * 2.1,
            ink = k % 3 === 2 ? 2 : 1;
          s.line(
            [
              [a, 0],
              [a, 96],
            ],
            ink,
          );
          s.line(
            [
              [0, a],
              [96, a],
            ],
            ink,
          );
        }
      // Where two bands cross, the cloth is darkest.
      for (let a = 0; a < 6; a++)
        for (let b = 0; b < 6; b++)
          if ((a + b) % 2 === 0) s.hatch(rect(a * 16 + 1.2, b * 16 + 1.2, 6.3, 6.3), 45, 2.1);
    },
  ],
  China: [
    [170, 170],
    ['bark', 'green'],
    'Cracked-ice window lattice, Suzhou gardens',
    (s) => {
      const { w, h } = s,
        bars = [];
      const add = (a, b) => bars.push([a, b]);
      // Two long bent bars each way hold the panel; every bar after runs until it meets another.
      const ys = [
          [0, 40],
          [60, 66],
          [118, 30],
          [170, 40],
        ],
        xs = [
          [30, 0],
          [66, 70],
          [22, 124],
          [30, 170],
        ];
      for (const l of [ys, xs]) for (let i = 1; i < l.length; i++) add(l[i - 1], l[i]);
      const meet = (p, t) => {
        let best = 400;
        const [c, d] = [Math.cos(t), Math.sin(t)];
        for (const [a, b] of bars)
          for (const ox of [-w, 0, w])
            for (const oy of [-h, 0, h]) {
              const [ax, ay, ex, ey] = [
                  a[0] + ox - p[0],
                  a[1] + oy - p[1],
                  b[0] - a[0],
                  b[1] - a[1],
                ],
                den = c * ey - d * ex;
              if (Math.abs(den) < 1e-6) continue;
              const k = (ax * ey - ay * ex) / den,
                u = (ax * d - ay * c) / den;
              if (k > 0.01 && k < best && u >= -0.001 && u <= 1.001) best = k;
            }
        return best;
      };
      for (let i = 0; i < 46; i++) {
        let pick = null;
        for (let q = 0; q < 60; q++) {
          const p = [s.r() * w, s.r() * h],
            room = Math.min(...range(12, (k) => meet(p, (k * TAU) / 12)));
          if (!pick || room > pick.room) pick = { p, room };
        }
        let t = 0,
          short = 1e9;
        for (let q = 0; q < 24; q++) {
          const a = (q * Math.PI) / 24 + s.rnd(-0.1, 0.1),
            l = meet(pick.p, a) + meet(pick.p, a + Math.PI);
          if (l < short) [t, short] = [a, l];
        }
        t += s.rnd(-0.28, 0.28);
        const [f, b] = [meet(pick.p, t), meet(pick.p, t + Math.PI)];
        add(
          [pick.p[0] - Math.cos(t) * b, pick.p[1] - Math.sin(t) * b],
          [pick.p[0] + Math.cos(t) * f, pick.p[1] + Math.sin(t) * f],
        );
      }
      for (const [a, b] of bars) {
        const t = Math.atan2(b[1] - a[1], b[0] - a[0]),
          [x, y] = [-Math.sin(t) * 1.25, Math.cos(t) * 1.25];
        s.line([
          [a[0] + x, a[1] + y],
          [b[0] + x, b[1] + y],
        ]);
        s.line([
          [a[0] - x, a[1] - y],
          [b[0] - x, b[1] - y],
        ]);
      }
      // Plum blossom caught in the ice.
      for (const p of s
        .scatter(62)
        .filter((p) => Math.min(...range(16, (k) => meet(p, (k * TAU) / 16))) > 4.4))
        for (let k = 0; k < 5; k++)
          s.arc(...at([[2.3, 0]], ...p, k * 72)[0], 1.7, k * 72 - 125, k * 72 + 125, 2);
    },
  ],
  Georgia: [
    [100, 128],
    ['bark', 'green'],
    'Carved wooden balconies in Tbilisi',
    (s) => {
      for (const y of [2, 5, 88, 91, 122, 125])
        s.line([
          [0, y],
          [100, y],
        ]);
      for (const x of [0, 50]) {
        for (const d of [-2.4, 2.4])
          s.line([
            [x + d, 5],
            [x + d, 88],
          ]);
        for (const y of [30, 33, 60, 63])
          s.line([
            [x - 4, y],
            [x + 4, y],
          ]);
        // A lobed arch with pierced corners.
        const lobes = [];
        for (let k = 0; k <= 5; k++) {
          const a = rad(180 + k * 36);
          lobes.push([x + 25 + 21 * Math.cos(a), 34 + 23 * Math.sin(a)]);
        }
        for (let k = 0; k < 5; k++) {
          const [a, b] = [lobes[k], lobes[k + 1]],
            m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
            out = [m[0] - x - 25, m[1] - 34],
            l = Math.hypot(...out);
          for (const e of [5.4, 2.6])
            s.curve([a, [m[0] + (out[0] / l) * e, m[1] + (out[1] / l) * e], b]);
        }
        for (const f of [-1, 1]) {
          s.loop(at(petal(9, 5), x + 25 + f * 20.5, 11, f > 0 ? 135 : 45), 2);
          s.circle(x + 25 + f * 11, 9, 1.6, 2);
        }
        for (let k = 0; k < 5; k++) {
          const c = x + 5 + k * 10;
          for (const f of [-1, 1])
            s.curve(
              at(
                [
                  [1 * f, 91],
                  [3.4 * f, 96],
                  [1.2 * f, 101],
                  [3.8 * f, 107],
                  [1.2 * f, 113],
                  [3.4 * f, 118],
                  [1 * f, 122],
                ],
                c,
                0,
              ),
            );
          s.circle(c, 107, 1.4, 2);
          s.line(
            [
              [c + 5, 91],
              [c + 5, 122],
            ],
            2,
          );
        }
      }
    },
  ],
  'Hong Kong SAR': [
    [132, 138],
    ['gold', 'bark'],
    'Bamboo scaffolding',
    (s) => {
      const pole = (pts, down, ink = 1) => {
        for (const d of [-1.6, 1.6])
          s.line(
            pts.map(([x, y]) => (down ? [x + d, y] : [x, y + d])),
            ink,
          );
      };
      for (const [i, x] of [12, 44, 78, 110].entries()) {
        pole(
          [
            [x, 0],
            [x + 1.6, 70],
            [x, 138],
          ],
          true,
        );
        for (let y = 9 + i * 7; y < 138; y += 27)
          for (const d of [-0.7, 0.7])
            s.line([
              [x - 1.8 + (y > 70 ? (138 - y) / 44 : y / 44), y + d],
              [x + 2.6 + (y > 70 ? (138 - y) / 44 : y / 44) - 0.6, y + d],
            ]);
      }
      for (const [i, y] of [10, 34, 56, 80, 102, 126].entries()) {
        pole(
          [
            [0, y],
            [66, y - 1.4],
            [132, y],
          ],
          false,
        );
        for (let x = 24 + i * 5; x < 132; x += 31)
          for (const d of [-0.7, 0.7])
            s.line([
              [x + d, y - 2.6],
              [x + d, y + 1.4],
            ]);
      }
      for (const [a, b] of [
        [
          [0, 138],
          [132, 0],
        ],
      ])
        for (const d of [-2.2, 2.2])
          s.line([
            [a[0] + d, a[1]],
            [b[0] + d, b[1]],
          ]);
      // Nylon ties at the joints.
      for (const x of [12.8, 44.8, 78.8, 110.8])
        for (const y of [9.6, 33.4, 55.2, 79.2, 101.2, 125.8])
          for (const d of [-1.4, 0, 1.4]) {
            s.line(
              [
                [x - 3.4 + d, y - 3.4 - d],
                [x + 3.4 + d, y + 3.4 - d],
              ],
              2,
            );
          }
    },
  ],
  India: [
    [112, 120],
    ['gold', 'clay'],
    'The stairs of the stepwell at Chand Baori',
    (s) => {
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 2; i++) {
          const x = i * 56 + (j % 2) * 28 + 28,
            y = j * 30,
            N = 6;
          for (const f of [1, -1]) {
            const st = [];
            for (let k = 0; k <= N; k++)
              st.push(
                [x + f * (4 + k * 3.8), y + 27 - k * 4],
                [x + f * (4 + (k + 1) * 3.8), y + 27 - k * 4],
              );
            s.line(st);
            s.line(st.map(([a, b]) => [a + f * 1.2, b + 2.2]).slice(0, -1), 2);
            for (let k = 1; k <= N; k++)
              for (const e of [1.3, 2.6])
                s.line(
                  [
                    [x + f * (4 + k * 3.8 + e), y + 27 - k * 4],
                    [x + f * (4 + k * 3.8 + e), y + 29],
                  ],
                  2,
                );
          }
          for (const e of [27, 29])
            s.line([
              [x - 4, y + e],
              [x + 4, y + e],
            ]);
          const n = rect(x - 3.4, y + 12, 6.8, 9);
          s.shape(n);
          s.curve([
            [x - 3.4, y + 12],
            [x, y + 8],
            [x + 3.4, y + 12],
          ]);
        }
    },
  ],
  Indonesia: [
    [72, 72],
    ['bark', 'gold'],
    'Kawung batik from Java',
    (s) => {
      s.grid(2, 2, (x, y) => {
        for (let k = 0; k < 4; k++) {
          const [a, b] = at([[12.9, 0]], x, y, k * 90 + 45)[0];
          s.oval(a, b, 10.4, 6.8, k * 90 + 45);
          s.oval(a, b, 8.4, 5, k * 90 + 45);
          for (const e of [-3.2, 3.2]) s.dot(...at([[e, 0]], a, b, k * 90 + 45)[0], 1.1);
          s.line(
            at(
              [
                [-6, 0],
                [-4.6, 0],
              ],
              a,
              b,
              k * 90 + 45,
            ),
            2,
          );
        }
        s.shape(
          [
            [x, y - 2.4],
            [x + 2.4, y],
            [x, y + 2.4],
            [x - 2.4, y],
          ],
          2,
        );
        for (let k = 0; k < 4; k++)
          s.line(
            at(
              [
                [4, 0],
                [9, 0],
              ],
              x,
              y,
              k * 90,
            ),
            2,
          );
      });
      s.grid(2, 2, (x, y) => s.circle(x + 18, y, 1.7, 2));
      s.grid(2, 2, (x, y) => s.circle(x, y + 18, 1.7, 2));
    },
  ],
  Iran: [
    [128, 128],
    ['gold', 'clay'],
    'Patterned brickwork',
    (s) => {
      // Bricks laid flat, with some turned on end and pushed out to draw diamonds.
      for (let j = 0; j < 16; j++)
        for (let i = 0; i < 16; i++) {
          const d = Math.abs(i - 7.5) + Math.abs(j - 7.5),
            k = Math.floor(d) % 5,
            q = rect(i * 8 + 0.8, j * 8 + 0.8, 6.4, 6.4);
          if (k === 0 || k === 1) {
            s.shape(q);
            s.hatch(q, 90, 1.7);
          } else if ((i + j) % 2)
            for (const t of [2.4, 5.6])
              s.line(
                [
                  [i * 8 + 0.6, j * 8 + t],
                  [i * 8 + 7.4, j * 8 + t],
                ],
                2,
              );
          else
            for (const t of [2.4, 5.6])
              s.line(
                [
                  [i * 8 + t, j * 8 + 0.6],
                  [i * 8 + t, j * 8 + 7.4],
                ],
                2,
              );
        }
    },
  ],
  Iraq: [
    [120, 130],
    ['gold', 'green'],
    'Reed houses of the southern marshes',
    (s) => {
      for (const x of [0, 60]) {
        // Bundles of reeds bent into arches, one behind the next, over a woven screen.
        for (const [r, h] of [
          [27, 58],
          [23.4, 53],
          [17, 44],
          [14, 40],
        ])
          s.curve([
            [x + 30 - r, 74],
            [x + 30 - r * 0.96, 74 - h * 0.5],
            [x + 30 - r * 0.6, 74 - h * 0.88],
            [x + 30, 74 - h],
            [x + 30 + r * 0.6, 74 - h * 0.88],
            [x + 30 + r * 0.96, 74 - h * 0.5],
            [x + 30 + r, 74],
          ]);
        for (let k = 0; k <= 10; k++) {
          const a = rad(182 + k * 17.6),
            c = Math.cos(a),
            t = Math.sin(a);
          s.line([
            [x + 30 + 23.4 * c, 72 + 51 * t],
            [x + 30 + 27 * c, 72 + 55.6 * t],
          ]);
        }
        const door = (a, b) => ((a - x - 30) / 13) ** 2 + ((b - 74) / 38.5) ** 2 > 1 || b > 74;
        s.hide = door;
        for (let k = -8; k < 14; k++)
          (s.line(
            [
              [x + 10 + k * 5, 74],
              [x + 34 + k * 5, 34],
            ],
            2,
          ),
            s.line(
              [
                [x + 50 - k * 5, 74],
                [x + 26 - k * 5, 34],
              ],
              2,
            ));
        s.hide = null;
        s.line([
          [x + 16, 74],
          [x + 44, 74],
        ]);
      }
      for (const y of [79, 82, 125, 128])
        s.line([
          [0, y],
          [120, y],
        ]);
      for (let i = 0; i < 40; i++)
        s.curve(
          [
            [i * 3 + 1.5, 82],
            [i * 3 + 1.5 + Math.sin(i * 1.7) * 1.2, 104],
            [i * 3 + 1.5, 125],
          ],
          i % 4 ? 2 : 1,
        );
      for (const y of [92, 94, 113, 115])
        s.line([
          [0, y],
          [120, y],
        ]);
    },
  ],
  'Israel and Palestine': [
    [170, 150],
    ['bark', 'green'],
    'Olive trees on old stone terraces',
    (s) => {
      const wave = [s.hills(2, 5), s.hills(2, 5), s.hills(2, 5)].map((f) => (x) => 5 * f(x, 0));
      wave.forEach((f, i) => {
        const y0 = i * 50 + 44,
          pts = range(35, (k) => [k * 5, y0 + f(mod(k * 5, 170))]);
        s.across(pts);
        s.across(pts.map(([x, y]) => [x, y + 4]));
        s.across(pts.map(([x, y]) => [x, y + 8]));
        for (const [k, off] of [
          [0, 0],
          [1, 4],
        ])
          for (let x = off; x < 170; x += 8.5)
            s.line([
              [x + k * 2, y0 + f(x) + k * 4],
              [x + k * 2, y0 + f(x) + 4 + k * 4],
            ]);
        for (let k = 0; k < 4; k++) {
          const x = k * 42.5 + 14 + (i % 2) * 20 + s.rnd(-4, 4),
            y = y0 + f(mod(x, 170));
          for (const d of [-1.7, 1.7])
            s.curve([
              [x + d * 1.6, y],
              [x + d * 0.5, y - 5],
              [x + d * 1.5, y - 10],
              [x + d * 3.4, y - 15],
            ]);
          // The crown, leaf by leaf.
          for (let q = 0; q < 34; q++) {
            const a = q * 2.4,
              r = Math.sqrt(q / 34);
            s.line(
              at(
                [
                  [-1.9, 0],
                  [1.9, 0],
                ],
                x + 14 * r * Math.cos(a),
                y - 21 + 9 * r * Math.sin(a),
                (q * 67) % 180,
              ),
              2,
            );
          }
        }
      });
    },
  ],
  Japan: [
    [120, 120],
    ['blue', 'bark'],
    'Sashiko stitching',
    (s) => {
      // Running stitch in straight lines, up and across, each line starting over or under.
      const n = 20,
        u = 6,
        bits = '10110100101101001011',
        flip = '11010010110100101101';
      for (let i = 0; i < n; i++)
        for (let k = 0; k < n; k++) {
          if ((k + Number(bits[i])) % 2)
            s.line(
              [
                [k * u + 0.7, i * u + 3],
                [k * u + u - 0.7, i * u + 3],
              ].map(([x, y]) => [x + 3, y]),
            );
          if ((k + Number(flip[i])) % 2)
            s.line([
              [i * u + 3, k * u + 3.7],
              [i * u + 3, k * u + u + 2.3],
            ]);
        }
    },
  ],
  Jordan: [
    [180, 160],
    ['clay', 'gold'],
    'Banded sandstone at Petra',
    (s) => {
      const a = s.hills(2, 6),
        b = s.hills(4, 8);
      s.rows(
        34,
        (x, y) => 13 * a(x, y) + 2.4 * b(x, y),
        (i) => ([3, 4, 5, 12, 13, 22, 23, 24, 29].includes(i) ? 2 : 1),
        5,
      );
    },
  ],
  Kazakhstan: [
    [112, 112],
    ['clay', 'green'],
    'Ram’s-horn curls on felt syrmak rugs',
    (s) => {
      const horn = (x, y, turn) => {
        const c = [
          [0, 13],
          [0, 4],
          [2.4, -5],
          [9, -10],
          [16, -7],
          [17, 1],
          [11.4, 4.6],
          [7.6, 1],
          [9.6, -2.6],
        ];
        for (const f of [1, -1]) {
          s.curve(
            at(
              c.map(([a, b]) => [a * f + f * 0.9, b]),
              x,
              y,
              turn,
            ),
          );
          s.curve(
            at(
              c.map(([a, b]) => [(a * 1 + 3.2) * f, b * 0.96 + (b < -4 ? -3.4 : 2.6)]).slice(0, 7),
              x,
              y,
              turn,
            ),
          );
        }
      };
      s.grid(2, 2, (x, y) => {
        for (let k = 0; k < 4; k++) {
          const [a, b] = at([[0, -14]], x, y, k * 90)[0];
          s.curve(at(spiral(1.1, 5.2, 1.4, 12, 200), a, b, k * 90));
          s.curve(
            at(
              spiral(1.1, 5.2, 1.4, 12, 200).map(([p, q]) => [-p, q]),
              a,
              b,
              k * 90,
            ),
          );
        }
        s.circle(x, y, 4.4, 2);
        s.circle(x, y, 2.2, 2);
      });
      for (const [x, y] of [
        [0, 0],
        [56, 56],
      ])
        (horn(x, y - 8, 0), horn(x, y + 8, 180));
      for (const [x, y] of [
        [56, 0],
        [0, 56],
      ])
        for (const r of [16, 13, 5])
          s.shape(
            [
              [x, y - r],
              [x + r, y],
              [x, y + r],
              [x - r, y],
            ],
            2,
          );
    },
  ],
  Laos: [
    [180, 170],
    ['blue', 'green'],
    'The Mekong at Si Phan Don, the four thousand islands',
    (s) => {
      const isles = s.scatter(33).map(([x, y]) => [x, y, s.rnd(6, 11)]),
        flow = (x, y) => {
          let f = y;
          for (const [a, b, r] of isles) {
            const dx = (mod(x - a + 90, 180) - 90) / 1.7,
              dy = mod(y - b + 85, 170) - 85;
            f -=
              ((dy * r * r) / Math.max(dx * dx + dy * dy, r * r)) *
              Math.exp(-((dx * dx + dy * dy) / 900));
          }
          return f;
        };
      s.hide = (x, y) =>
        isles.some(
          ([a, b, r]) =>
            (mod(x - a + 90, 180) - 90) ** 2 / 2.89 + (mod(y - b + 85, 170) - 85) ** 2 <
            (r + 0.8) ** 2,
        );
      s.level(
        flow,
        range(52, (i) => -12 + i * 4 + 0.4),
        1,
      );
      s.hide = null;
      for (const [x, y, r] of isles)
        for (const d of [0.8, -2, -4.6]) if (r + d > 1.6) s.oval(x, y, (r + d) * 1.7, r + d, 0, 2);
    },
  ],
  'Macau (China)': [
    [120, 96],
    ['bark', 'blue'],
    'Wave paving at Senado Square',
    (s) => {
      // Small dark and pale stones set by hand in waves.
      for (let b = 0; b < 4; b++) {
        const y = (x, d) => b * 24 + d + 9 * Math.sin((TAU * x) / 60),
          top = range(21, (k) => [k * 6, y(k * 6, 0)]),
          low = range(21, (k) => [k * 6, y(k * 6, 12)]);
        s.across(top);
        s.across(low);
        for (const d of [4, 8]) s.across(range(21, (k) => [k * 6, y(k * 6, d)]));
        for (let r = 0; r < 3; r++)
          for (let x = r % 2 ? 2 : 0; x < 120; x += 4)
            s.line([
              [x, y(x, r * 4)],
              [x, y(x, r * 4 + 4)],
            ]);
        for (let r = 0; r < 2; r++)
          for (let x = 3 + r * 4; x < 120; x += 8)
            s.shape(
              at(
                rect(-1.6, -1.5, 3.2, 3),
                x,
                y(x, 15.6 + r * 5),
                (Math.atan(0.94 * Math.cos((TAU * x) / 60)) * 180) / Math.PI,
              ),
              2,
            );
      }
    },
  ],
  Malaysia: [
    [170, 160],
    ['green', 'bark'],
    'Treetops that never touch, Kepong forest',
    (s) => {
      s.cells(s.scatter(30)).forEach((c) => {
        const q = round(inset(c, 2.4), 10),
          [x, y] = middle(q);
        // The edge of the crown is a run of small tufts; more tufts lie over the top.
        for (const k of [1, 0.66]) {
          const p = along(
            q.map(([a, b]) => [lerp(x, a, k), lerp(y, b, k)]),
            7,
            true,
          );
          for (let i = 0; i + 1 < p.length; i++) {
            if (k < 1 && i % 3 === 2) continue;
            const [[a, b], [u, v]] = [p[i], p[i + 1]],
              m = [(a + u) / 2, (b + v) / 2],
              l = Math.hypot(m[0] - x, m[1] - y) || 1;
            s.curve([
              [a, b],
              [m[0] + ((m[0] - x) / l) * 2.6, m[1] + ((m[1] - y) / l) * 2.6],
              [u, v],
            ]);
          }
        }
        for (let i = 0; i < 5; i++) {
          const [a, b] = q[Math.floor((i * q.length) / 5)];
          s.curve(
            [
              [x, y],
              [lerp(x, a, 0.3) + s.rnd(-1, 1), lerp(y, b, 0.3) + s.rnd(-1, 1)],
              [lerp(x, a, 0.56), lerp(y, b, 0.56)],
            ],
            2,
          );
        }
      });
    },
  ],
  Maldives: [
    [180, 170],
    ['blue', 'gold'],
    'Rings of reef inside rings of reef',
    (s) => {
      const atolls = [
        [48, 48, 34, 27, 17, 12],
        [134, 112, 32, 41, 19, -14],
        [138, 26, 19, 14, 10, 30],
        [42, 126, 24, 20, 13, -20],
      ];
      for (const [cx, cy, rx, ry, n, t] of atolls) {
        for (let k = 0; k < n; k++) {
          const a = (k * 360) / n,
            [x, y] = at([[rx * Math.cos(rad(a)), ry * Math.sin(rad(a))]], cx, cy, t)[0],
            r = 3.6 + 1.5 * Math.sin(k * 2.3),
            turn = (Math.atan2(ry * Math.cos(rad(a)), -rx * Math.sin(rad(a))) * 180) / Math.PI + t;
          s.oval(x, y, r * 1.25, r * 0.85, turn);
          s.oval(x, y, r * 0.75, r * 0.42, turn, k % 3 ? 1 : 2);
        }
        for (const [a, b, r] of [
          [0.2, 0.36, 3],
          [-0.36, -0.1, 4],
          [0.3, -0.36, 2.4],
          [0, 0, 1.6],
          [-0.2, 0.5, 1.8],
        ]) {
          const p = at([[a * rx, b * ry]], cx, cy, t)[0];
          s.circle(...p, r);
          if (r > 2) s.circle(...p, r * 0.45, 2);
        }
      }
      // Swell bends round each atoll.
      s.hide = (x, y) =>
        atolls.some(
          ([a, b, rx, ry]) =>
            (Math.abs(mod(x - a + 90, 180) - 90) / (rx + 10)) ** 2 +
              (Math.abs(mod(y - b + 85, 170) - 85) / (ry + 10)) ** 2 <
            1,
        );
      s.rows(24, (x, y) => 3 * Math.sin((TAU * 2 * x) / 180 + (TAU * y) / 170), 2, 10);
      s.hide = null;
    },
  ],
  Nepal: [
    [84, 84],
    ['bark', 'clay'],
    'Carved lattice windows of the Newar',
    (s) => {
      s.plait(3, 9, (i, j) => (i + j) % 2 === 0, { slant: true });
      const step = 28 / Math.SQRT2;
      for (let i = 0; i < 6; i++)
        for (let j = -3; j < 3; j++) {
          const [x, y] = at([[(i + 0.5) * step, (j + 0.5) * step]], 0, 0, 45)[0];
          if (x > -0.01 && x < 83.9 && y > -0.01 && y < 83.9) {
            s.circle(x, y, 2.6, 2);
            for (let k = 0; k < 4; k++)
              s.line(
                at(
                  [
                    [4.2, 0],
                    [7.6, 0],
                  ],
                  x,
                  y,
                  ((i + j) % 2 ? 45 : 135) + (k % 2) * 180,
                ),
                2,
              );
          }
          const [a, b] = at([[(i + 1) * step, (j + 1) * step]], 0, 0, 45)[0];
          if (a > -0.01 && a < 83.9 && b > -0.01 && b < 83.9)
            for (const r of [4.6, 2.2]) s.shape(at(rect(-r, -r, r * 2, r * 2), a, b, 45), 2);
        }
    },
  ],
  Oman: [
    [160, 150],
    ['blue', 'green'],
    'Falaj channels watering date palms',
    (s) => {
      const main = (y) => 30 + 9 * Math.sin((TAU * y) / 150);
      for (const d of [-2.6, 0, 2.6]) s.across(range(16, (k) => [main(k * 10) + d, k * 10]));
      for (let j = 0; j < 5; j++) {
        const y = j * 30 + 4;
        for (const d of [-1.2, 1.2])
          s.line([
            [main(y) + 2.6, y + d],
            [160 + main(y) - 2.6, y + d],
          ]);
        for (let i = 0; i < 4; i++) {
          const x = 50 + i * 32,
            q = rect(x - 1, y + 4.4, 28, 21);
          for (const d of [-0.9, 0.9])
            s.line([
              [x - 3 + d, y + 1.2],
              [x - 3 + d, y + 27],
            ]);
          s.shape(q, 2);
          if ((i + j) % 3 === 2) s.hatch(inset(q, 2), 0, 3, 2);
          else
            for (let k = 0; k < 9; k++)
              s.curve(
                at(
                  [
                    [1, 0],
                    [5, 0.8],
                    [9, 3],
                  ],
                  x + 13,
                  y + 15,
                  k * 40,
                ),
                2,
              );
        }
      }
    },
  ],
  Philippines: [
    [190, 170],
    ['green', 'blue'],
    'Rice terraces of the Cordillera',
    (s) => {
      const n = s.hills(2, 6),
        f = (x, y) =>
          n(x, y) +
          0.1 * Math.sin(TAU * ((5 * x) / 190 + (2 * y) / 170)) +
          0.08 * Math.sin(TAU * ((3 * x) / 190 - (6 * y) / 170));
      s.level(
        f,
        range(15, (i) => -2 + i * 0.28),
        1,
      );
      s.level(
        f,
        range(15, (i) => -1.9 + i * 0.28),
        2,
      );
    },
  ],
  Qatar: [
    [104, 104],
    ['bark', 'gold'],
    'Carved gypsum panels',
    (s) => {
      s.grid(2, 2, (x, y) => {
        for (const r of [25, 22.6]) s.shape(at(poly(8, r, 22.5), x, y));
        for (const [k, w] of [
          [0, 9],
          [30, 4.4],
        ])
          for (let i = 0; i < 6; i++) s.loop(at(petal(18, w), x, y, i * 60 + k + 30), k ? 2 : 1);
        for (let i = 0; i < 6; i++)
          s.arc(
            ...at([[18, 0]], x, y, i * 60 + 30)[0],
            18,
            i * 60 + 30 + 150.5,
            i * 60 + 30 + 209.5,
            1,
          );
        s.circle(x, y, 19.6);
        s.circle(x, y, 2.4, 2);
      });
      for (const [x, y] of [
        [0, 0],
        [52, 0],
        [0, 52],
        [52, 52],
      ])
        for (const r of [9.4, 6.6, 3])
          s.shape(
            [
              [x, y - r],
              [x + r, y],
              [x, y + r],
              [x - r, y],
            ],
            2,
          );
    },
  ],
  'Saudi Arabia': [
    [112, 120],
    ['clay', 'bark'],
    'Triangle openings in Najdi mud walls',
    (s) => {
      const tri = (x, y, r, ink) =>
        s.shape(
          [
            [x, y - r],
            [x + r * 0.86, y + r * 0.72],
            [x - r * 0.86, y + r * 0.72],
          ],
          ink,
        );
      // Stepped crenels along the top, then triangles stacked in threes.
      const step = [];
      for (let i = 0; i < 4; i++)
        for (const [a, b] of [
          [0, 26],
          [5, 26],
          [5, 18],
          [9, 18],
          [9, 10],
          [14, 2],
          [19, 10],
          [19, 18],
          [23, 18],
          [23, 26],
          [28, 26],
        ])
          step.push([i * 28 + a, b]);
      s.line(step);
      s.line(step.map(([x, y]) => [x, y + 3.4]));
      for (let i = 0; i < 4; i++) {
        const x = i * 28 + 14;
        for (const [a, b] of [
          [0, 48],
          [-7, 62],
          [7, 62],
          [-14, 76],
          [0, 76],
        ])
          (tri(x + a, b, 5.8), tri(x + a, b + 0.3, 3, 2));
        tri(x + 14, 48, 3.4, 2);
        const q = [
          [x, 92],
          [x + 7, 99],
          [x, 106],
          [x - 7, 99],
        ];
        s.shape(q);
        s.shape(inset(q, 2.2), 2);
        s.line(
          [
            [x + 8.5, 99],
            [x + 19.5, 99],
          ],
          2,
        );
      }
      for (const y of [36, 85, 88, 110, 113])
        s.line([
          [0, y],
          [112, y],
        ]);
    },
  ],
  Singapore: [
    [72, 72],
    ['green', 'orange'],
    'Tiles on shophouse five-foot ways',
    (s) => {
      s.shape(rect(0, 0, 72, 72));
      s.shape(rect(3, 3, 66, 66));
      for (let k = 0; k < 4; k++) {
        const c = (p) => at(p, 36, 36, k * 90);
        // A peony in the middle, a quarter flower in each corner, leaves between.
        s.loop(c(petal(17, 13, 0.62)), 2);
        s.loop(c(petal(11, 6.5, 0.62)), 2);
        s.loop(at(petal(15, 7, 0.6), 36, 36, k * 90 + 45), 1);
        s.curve(
          at(
            [
              [15, 0],
              [19, 0],
              [23, 0],
            ],
            36,
            36,
            k * 90 + 45,
          ),
        );
        for (const r of [17, 14.4, 6])
          s.arc(...c([[33, 33]])[0], r, 180 + k * 90, 270 + k * 90, r === 6 ? 2 : 1);
        for (let i = 0; i < 4; i++)
          s.loop(
            at(
              petal(7, 3.6, 0.6),
              ...at([[6.8, 0]], ...c([[33, 33]])[0], 191 + k * 90 + i * 22.6)[0],
              191 + k * 90 + i * 22.6,
            ),
            2,
          );
        for (const f of [1, -1])
          s.curve(
            c([
              [17, 0],
              [23, 4 * f],
              [29, 3 * f],
              [30, 8 * f],
              [26, 9 * f],
            ]),
          );
        s.circle(...c([[27, 0]])[0], 1.8, 2);
      }
      for (const r of [3.8, 1.8]) s.circle(36, 36, r, 2);
    },
  ],
  'South Korea': [
    [170, 160],
    ['blue', 'clay'],
    'Jogakbo wrapping cloths, pieced from scraps',
    (s) => {
      const [a, b, c, d] = [
          [14, 5],
          [92, -9],
          [6, 88],
          [101, 76],
        ],
        go = ([x, y], u, v) => [x + u * 170, y + v * 160];
      let list = [
        [a, b, d, c],
        [b, go(a, 1, 0), go(c, 1, 0), d],
        [c, d, go(b, 0, 1), go(a, 0, 1)],
        [d, go(c, 1, 0), go(a, 1, 1), go(b, 0, 1)],
      ];
      const size = (p) =>
        Math.abs(
          p.reduce(
            (a, q, i) => a + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1],
            0,
          ),
        ) / 2;
      while (list.length < 38) {
        list.sort((a, b) => size(b) - size(a));
        const p = list.shift(),
          xs = p.map((q) => q[0]),
          ys = p.map((q) => q[1]),
          wide = Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys),
          t = rad((wide ? 0 : 90) + s.rnd(-20, 20)),
          o = middle(p),
          m = [o[0] + s.rnd(-5, 5), o[1] + s.rnd(-5, 5)],
          n = [Math.cos(t), Math.sin(t)];
        list.push(cut(p, m, n), cut(p, m, [-n[0], -n[1]]));
      }
      list.forEach((p, i) => {
        s.shape(p);
        const q = inset(p, 1.7);
        if (q.length) s.shape(q);
        if (i % 3)
          s.hatch(
            inset(p, 2.6),
            [0, 90, 0, 90, 45][i % 5],
            [2.2, 3.4, 4.6][i % 3],
            i % 4 === 1 ? 2 : 1,
          );
      });
    },
  ],
  'Sri Lanka': [
    [180, 160],
    ['green', 'clay'],
    'Tea hills around Nuwara Eliya',
    (s) => {
      const n = s.hills(2, 6);
      s.levels(
        n,
        range(20, (i) => -2 + i * 0.215),
      ).forEach(({ l, pts, closed }) => {
        if (Math.round((l + 2) / 0.215) % 5 === 0)
          return s.stroke(
            pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1),
            2,
            true,
            closed,
          );
        // Clipped bushes, side by side along the slope.
        const p = along(pts, 5.2, closed);
        if (p.length > 2)
          for (let i = 0; i + 1 < p.length; i++) {
            const [[x, y, a], [u, v]] = [p[i], p[i + 1]];
            s.curve([
              [x, y],
              [(x + u) / 2 + 2 * Math.sin(a), (y + v) / 2 - 2 * Math.cos(a)],
              [u, v],
            ]);
          }
      });
    },
  ],
  Taiwan: [
    [96, 120],
    ['bark', 'blue'],
    'Old iron window grilles',
    (s) => {
      for (let x = 6; x < 96; x += 12)
        for (const d of [-0.8, 0.8])
          s.line([
            [x + d, 0],
            [x + d, 120],
          ]);
      for (const y of [4, 64])
        for (const d of [-0.8, 0.8])
          s.line([
            [0, y + d],
            [96, y + d],
          ]);
      for (const [x, y] of [
        [24, 34],
        [72, 34],
        [0, 94],
        [48, 94],
      ]) {
        for (const r of [21, 19.2])
          s.shape(
            [
              [x, y - r],
              [x + r, y],
              [x, y + r],
              [x - r, y],
            ],
            2,
          );
        for (const [a, b] of [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ])
          s.curve(
            at(
              [
                [0, 16],
                [2.4, 9],
                [7, 6],
                [10, 1.5],
                [7.6, -0.4],
                [5.6, 2],
              ].map(([p, q]) => [p * a, q * b]),
              x,
              y,
            ),
            2,
          );
        s.circle(x, y, 3, 2);
      }
      for (const [x, y] of [
        [0, 34],
        [48, 34],
        [24, 94],
        [72, 94],
      ])
        for (const f of [1, -1]) {
          s.curve(
            at(
              spiral(1.2, 4.6, 1, 14, 90).map(([a, b]) => [a, b * f]),
              x,
              y - f * 9,
            ),
          );
          s.circle(x, y + f * 20, 2.2, 2);
        }
    },
  ],
  Thailand: [
    [128, 128],
    ['clay', 'gold'],
    'Paper parasols from Bo Sang',
    (s) => {
      const tops = [
        [32, 24, 27],
        [96, 40, 30],
        [40, 88, 31],
        [106, 104, 24],
      ];
      tops.forEach(([x, y, r], n) => {
        // Each parasol lies over the ones before it.
        s.hide = (a, b) => tops.slice(n + 1).some(([p, q, t]) => s.far([a, b], [p, q]) < t + 1.6);
        const ribs = 24;
        s.loop(
          at(
            ring(ribs * 2, (a, i) => (i % 2 ? r : r - 1.6)),
            x,
            y,
          ),
        );
        for (const k of [0.86, 0.5, 0.44]) s.circle(x, y, r * k, 2);
        s.circle(x, y, 2.4);
        for (let k = 0; k < ribs; k++)
          s.line(
            at(
              [
                [k % 2 ? r * 0.44 : 2.6, 0],
                [r - 1.6, 0],
              ],
              x,
              y,
              (k * 360) / ribs,
            ),
          );
      });
      s.hide = null;
    },
  ],
  Türkiye: [
    [170, 160],
    ['blue', 'clay'],
    'The terraced pools of Pamukkale',
    (s) => {
      // Shallow basins spilling over one another, their lips built up in thin layers.
      const nx = [5, 4, 5, 6, 4, 5, 6, 5],
        slip = [0, 13, 30, 5, 22, 9, 18, 25];
      nx.forEach((n, j) => {
        const w = 170 / n,
          y = j * 20;
        for (let i = 0; i < n; i++) {
          const x = i * w + slip[j],
            k = s.rnd(0.8, 1.15),
            lip = (t) => 13 * k * Math.sin(Math.PI * t) ** 0.6;
          for (const d of [0, 1.9, 4])
            s.curve(range(9, (q) => [x + (w * q) / 8, y + d + lip(q / 8) * (1 - d * 0.03)]));
          // Still water behind the lip.
          for (const [d, e] of [
            [4, 0.2],
            [7.4, 0.3],
          ])
            s.curve(
              range(4, (q) => [x + w * lerp(e, 1 - e, q / 3), y - d + lip(lerp(e, 1 - e, q / 3))]),
              2,
            );
        }
      });
    },
  ],
  'United Arab Emirates': [
    [190, 160],
    ['gold', 'clay'],
    'Crescent dunes of the Liwa desert',
    (s) => {
      const dunes = [
        [40, 34, 22],
        [128, 52, 27],
        [66, 98, 26],
        [160, 126, 21],
        [14, 142, 16],
        [108, 138, 14],
      ];
      const horn = (r, k) => [
        [r * 1.25, -r * 1.02 * k],
        [r * 0.3, -r * 0.95 * k],
        [-r * 0.55, -r * 0.55 * k],
        [-r * 0.85, 0],
        [-r * 0.55, r * 0.55 * k],
        [r * 0.3, r * 0.95 * k],
        [r * 1.25, r * 1.02 * k],
      ];
      const lee = (r) => [
        [r * 1.25, -r * 1.02],
        [r * 0.55, -r * 0.62],
        [r * 0.3, 0],
        [r * 0.55, r * 0.62],
        [r * 1.25, r * 1.02],
      ];
      const near = (x, y) =>
        dunes.some(([a, b, r]) => {
          const u = mod(x - a + 95, 190) - 95,
            v = mod(y - b + 80, 160) - 80,
            t = Math.abs(v) / r;
          return t < 1.02 && u > r * (-0.88 + 1.9 * t ** 3) && u < r * (0.36 + 0.9 * t ** 1.6);
        });
      s.hide = near;
      s.rows(
        26,
        (x, y, i) =>
          2.2 * Math.sin((TAU * 3 * x) / 190 + y / 13) + 1.1 * Math.sin((TAU * 7 * x) / 190 + i),
        2,
        6,
      );
      s.hide = null;
      for (const [x, y, r] of dunes) {
        s.curve(at(horn(r, 1), x, y));
        s.curve(at(lee(r), x, y));
        for (const k of [0.8, 0.6, 0.4, 0.2])
          s.curve(
            range(7, (i) => {
              const [a, b] = horn(r, 1)[i],
                [c, d] = [
                  lee(r)[0],
                  lee(r)[1],
                  [r * 0.38, -r * 0.35],
                  lee(r)[2],
                  [r * 0.38, r * 0.35],
                  lee(r)[3],
                  lee(r)[4],
                ][i];
              return [x + lerp(c, a, k), y + lerp(d, b, k)];
            }),
          );
      }
    },
  ],
  Uzbekistan: [
    [120, 140],
    ['blue', 'orange'],
    'Ikat silk from Margilan',
    (s) => {
      // The dye runs a little along each thread, so every edge is feathered.
      const T = 3;
      for (let i = 0; i < 40; i++) {
        const x = i * T + 1.5,
          u = Math.abs(mod(x, 60) - 30),
          n = () => s.rnd(-2.6, 2.6);
        const off = x < 60 ? 0 : 70,
          seg = (a, b, ink) =>
            b - a > 2 &&
            s.line(
              [
                [x, off + a + n()],
                [x, off + b + n()],
              ],
              ink,
            );
        const h = (30 - u) * 1.05;
        if (u < 27) {
          seg(35 - h, 35 - h + 6, 1);
          seg(35 + h - 6, 35 + h, 1);
          if (h > 14)
            (seg(35 - h + 10, 35 - 4 - (h - 14) * 0.2, 2),
              seg(35 + 4 + (h - 14) * 0.2, 35 + h - 10, 2));
          if (u < 5) seg(31.5, 38.5, 1);
        }
        const k = u / 30;
        seg(105 - 24 * k - 4, 105 - 24 * k + 7, 2);
        seg(105 + 24 * k - 7, 105 + 24 * k + 4, 2);
        if (u > 17) seg(105 - (u - 17), 105 + (u - 17), 1);
        if (u < 12)
          (seg(105 - 28 - (12 - u) * 0.3, 105 - 19 + u * 0.6, 1),
            seg(105 + 19 - u * 0.6, 105 + 28 + (12 - u) * 0.3, 1));
      }
    },
  ],
  Vietnam: [
    [160, 150],
    ['bark', 'green'],
    'Lift nets on the river at Hoi An',
    (s) => {
      for (const [x, y] of [
        [40, 42],
        [120, 117],
      ]) {
        // A square net hung by its corners from four bowed poles.
        const P = (u, v) => {
          const sag = 15 * (1 - u * u) * (1 - v * v);
          return [x + (u - v) * 30, y + (u + v) * 13 + sag];
        };
        for (let k = -6; k <= 6; k++) {
          const t = k / 6,
            l = range(7, (i) => -1 + i / 3);
          s.curve(
            l.map((u) => P(u, t)),
            Math.abs(k) === 6 ? 1 : 2,
          );
          s.curve(
            l.map((u) => P(t, u)),
            Math.abs(k) === 6 ? 1 : 2,
          );
        }
        for (const [u, v] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          const [a, b] = P(u, v);
          for (const d of [0, 1.3])
            s.curve([
              [x + d, y - 34],
              [lerp(x, a, 0.6) + d, lerp(y - 34, b, 0.34)],
              [a + d, b],
            ]);
        }
      }
      s.hide = (x, y) =>
        [
          [40, 46],
          [120, 121],
        ].some(
          ([a, b]) =>
            Math.abs(mod(x - a + 80, 160) - 80) / 66 + Math.abs(mod(y - b + 75, 150) - 75) / 40 < 1,
        );
      s.rows(15, (x, y, i) => 1.5 * Math.sin((TAU * 5 * x) / 160 + i * 2), 1, 5);
      s.hide = null;
    },
  ],
};
