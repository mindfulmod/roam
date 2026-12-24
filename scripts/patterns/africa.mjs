// Africa and the islands around it. Each entry: tile size, two inks, what it is drawn from, and the drawing.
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
} from './kit.mjs';

export default {
  Botswana: [
    [136, 136],
    ['bark', 'gold'],
    'Coiled baskets from the Okavango',
    (s) => {
      for (const [x, y] of [
        [34, 34],
        [102, 102],
      ]) {
        for (let r = 4; r <= 47; r += 3.6) s.circle(x, y, r);
        // Dyed stitches climb from coil to coil and back: a star of eight points, and a second inside.
        for (let c = 1; c < 12; c++) {
          const r = 4 + c * 3.6,
            n = Math.round((TAU * (r + 1.8)) / 2.4);
          for (let k = 0; k < n; k++) {
            const t = Math.abs(2 * mod((k * 8) / n, 1) - 1),
              out = r > 22 + 14 * t && r < 31 + 14 * t;
            if (out || (r < 8 + 13 * t && r > 2 + 13 * t))
              s.line(
                at(
                  [
                    [r + 0.3, 0],
                    [r + 3.3, 0],
                  ],
                  x,
                  y,
                  (k * 360) / n,
                ),
                out ? 1 : 2,
              );
          }
        }
      }
      for (const [x, y] of [
        [102, 34],
        [34, 102],
      ])
        for (const r of [3, 6.4, 9.8, 13.2, 16.6]) s.circle(x, y, r, 2);
    },
  ],
  Egypt: [
    [72, 72],
    ['bark', 'clay'],
    'Turned-wood mashrabiya screens',
    (s) => {
      // Balls and spindles from the lathe, pegged together without a nail.
      s.grid(3, 3, (x, y) => {
        s.circle(x, y, 4.4);
        s.circle(x, y, 1.8, 2);
        for (const a of [0, 90]) {
          const p = [
            [4.2, -1.4],
            [6.4, -1.2],
            [8.4, -2.9],
            [12, -3.5],
            [15.6, -2.9],
            [17.6, -1.2],
            [19.8, -1.4],
          ];
          s.curve(at(p, x, y, a));
          s.curve(
            at(
              p.map(([u, v]) => [u, -v]),
              x,
              y,
              a,
            ),
          );
          for (const u of [10.6, 13.4])
            s.line(
              at(
                [
                  [u, -3.2],
                  [u, 3.2],
                ],
                x,
                y,
                a,
              ),
              2,
            );
        }
        for (let k = 0; k < 4; k++)
          s.line(
            at(
              [
                [4.6, 0],
                [9, 0],
              ],
              x,
              y,
              45 + k * 90,
            ),
            2,
          );
        s.circle(x + 12, y + 12, 2.6, 2);
      });
    },
  ],
  Ethiopia: [
    [112, 112],
    ['gold', 'green'],
    'Split-bamboo walls of Dorze houses',
    (s) => {
      // Two over, two under, one step along each row.
      const n = 14,
        u = 8;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const across = mod(i + j, 4) < 2,
            [x, y] = [i * u, j * u];
          if (across) {
            for (const d of [1, 4, 7])
              s.line(
                [
                  [x, y + d],
                  [x + u, y + d],
                ],
                d === 4 ? 2 : 1,
              );
            if (mod(i + j, 4) === 0)
              s.line([
                [x, y + 1],
                [x, y + 7],
              ]);
          } else {
            for (const d of [1, 4, 7])
              s.line(
                [
                  [x + d, y],
                  [x + d, y + u],
                ],
                d === 4 ? 2 : 1,
              );
          }
        }
    },
  ],
  Ghana: [
    [120, 128],
    ['gold', 'green'],
    'Kente strips from Bonwire',
    (s) => {
      for (let i = 0; i < 5; i++) {
        const x = i * 24,
          off = i % 2 ? 32 : 0;
        for (const d of [0.7, 23.3])
          s.line([
            [x + d, 0],
            [x + d, 128],
          ]);
        for (const y0 of [off, off + 64]) {
          // A plain warp-striped length, then a block of weft.
          for (const d of [5, 7, 11, 13, 17, 19])
            s.line(
              [
                [x + d, y0 + 1],
                [x + d, y0 + 31],
              ],
              d > 8 && d < 16 ? 2 : 1,
            );
          for (let k = 0; k < 14; k++) {
            const y = y0 + 33.4 + k * 2.2,
              t = Math.min(k, 13 - k),
              kind = (i + (y0 >= 64 ? 1 : 0)) % 3;
            if (kind === 0) {
              const w = 1.4 + Math.floor(t / 1.4) * 2.2;
              s.line(
                [
                  [x + 12 - w, y],
                  [x + 12 + w, y],
                ],
                2,
              );
              if (12 - w > 5)
                (s.line([
                  [x + 1.4, y],
                  [x + 9.4 - w, y],
                ]),
                  s.line([
                    [x + 14.6 + w, y],
                    [x + 22.6, y],
                  ]));
            } else if (kind === 1) {
              const z = Math.floor(k / 3.5) % 2;
              for (const q of [0, 1, 2])
                if ((q + z) % 2 === 0)
                  s.line(
                    [
                      [x + 1.6 + q * 7, y],
                      [x + 8 + q * 7, y],
                    ],
                    1,
                  );
                else
                  s.line(
                    [
                      [x + 2.6 + q * 7, y],
                      [x + 7 + q * 7, y],
                    ],
                    2,
                  );
            } else
              s.line(
                [
                  [x + 1.6, y],
                  [x + 22.4, y],
                ],
                Math.floor(k / 2) % 2 ? 2 : 1,
              );
          }
        }
      }
    },
  ],
  Kenya: [
    [108, 132],
    ['bark', 'green'],
    'Carved doors of Lamu',
    (s) => {
      for (const x of [0, 54]) {
        for (const d of [2, 5, 25, 28])
          s.line([
            [x + d, 0],
            [x + d, 132],
          ]);
        for (let j = 0; j < 4; j++) {
          // Rosettes up the centre post, linked by leaves.
          const y = j * 33 + 16.5 + (x ? 16.5 : 0),
            c = x + 15;
          for (const r of [8.6, 2.6]) s.circle(c, y, r);
          for (let k = 0; k < 8; k++)
            s.loop(at(petal(5.4, 3, 0.6), ...at([[2.8, 0]], c, y, k * 45)[0], k * 45));
          for (const f of [1, -1])
            for (const g of [1, -1])
              s.curve(
                at(
                  [
                    [0, 9.4],
                    [3.4, 11.6],
                    [7.6, 11],
                    [8, 15.4],
                    [3, 16.4],
                  ].map(([a, b]) => [a * f, b * g]),
                  c,
                  y,
                ),
                2,
              );
        }
        // A chain on the frame, then a plain planked leaf with its bosses.
        for (let y = 0; y < 132; y += 11) {
          s.oval(x + 34, y + 5.5, 3, 6.4, 0, 2);
          s.dot(x + 34, y, 0.9, 2);
        }
        for (const d of [40, 50])
          s.line([
            [x + d, 0],
            [x + d, 132],
          ]);
        for (let y = 11; y < 132; y += 22) for (const r of [2.8, 1.2]) s.circle(x + 45, y, r);
      }
    },
  ],
  Madagascar: [
    [160, 150],
    ['bark', 'green'],
    'Stone needles of the Tsingy',
    (s) => {
      for (let j = 0; j < 3; j++) {
        const y0 = j * 50 + 50;
        let x = s.rnd(-6, 0);
        const end = x + 160;
        while (x < end - 4) {
          const w = Math.min(end - x, s.rnd(8, 15)),
            h = s.rnd(30, 54),
            m = x + w * s.rnd(0.35, 0.65);
          const left = [
              [x, y0],
              [x + (m - x) * 0.35, y0 - h * 0.4],
              [x + (m - x) * 0.7, y0 - h * 0.78],
              [m, y0 - h],
            ],
            right = [
              [m, y0 - h],
              [lerp(m, x + w, 0.35), y0 - h * 0.74],
              [lerp(m, x + w, 0.62), y0 - h * 0.42],
              [x + w, y0],
            ];
          s.line(left);
          s.line(right);
          // Rain has cut each blade into flutes.
          for (const t of [0.22, 0.42, 0.62, 0.8]) {
            const a = lerp(x, x + w, t);
            s.line(
              [
                [a, y0 - 1],
                [lerp(a, m, 0.38), y0 - h * 0.36],
                [lerp(a, m, 0.72), y0 - h * (0.6 + 0.1 * Math.abs(0.5 - t))],
              ],
              t > 0.5 ? 2 : 1,
            );
          }
          x += w;
        }
      }
    },
  ],
  Mauritius: [
    [180, 160],
    ['clay', 'gold'],
    'The coloured earth of Chamarel',
    (s) => {
      // Bare humps of clay, combed downhill by rain, banded across by colour.
      const n = s.hills(2, 6),
        e = 0.8,
        dx = (x, y) => (n(x + e, y) - n(x - e, y)) / (2 * e),
        dy = (x, y) => (n(x, y + e) - n(x, y - e)) / (2 * e);
      const used = [],
        free = (p) => used.every((q) => s.far(p, q) > 3.3);
      for (const p0 of s.scatter(5, 4000)) {
        if (!free(p0)) continue;
        const pts = [p0];
        for (let k = 0, p = p0; k < 24; k++) {
          const [a, b] = [dx(...p), dy(...p)],
            l = Math.hypot(a, b);
          if (l < 0.006) break;
          p = [p[0] - (a / l) * 1.8, p[1] - (b / l) * 1.8];
          if (!free(p)) break;
          pts.push(p);
        }
        if (pts.length < 5) continue;
        used.push(...pts);
        s.curve(pts.filter((_, i) => i % 3 === 0));
      }
      s.level(
        n,
        range(7, (i) => -1.5 + i * 0.5),
        2,
      );
    },
  ],
  Morocco: [
    [150, 140],
    ['bark', 'orange'],
    'Dye pits of the Fez tanneries',
    (s) => {
      const seeds = [];
      s.grid(5, 5, (x, y) => seeds.push([x + s.rnd(-2, 2), y + s.rnd(-2, 2)]), 0.5);
      s.cells(seeds).forEach((c, i) => {
        const [x, y] = seeds[i],
          r = 10.6 + s.rnd(-0.8, 0.8);
        s.loop(round(inset(c, 0.8), 6));
        const wob = (k) =>
          at(
            ring(10, (a) => k * (1 + 0.03 * Math.sin(3 * a + i))),
            x,
            y,
          );
        for (const k of [r, r - 1.9]) s.loop(wob(k));
        // Each vat full to its own depth.
        const kind = i % 4;
        if (kind === 0) for (const k of [r - 4.2, r - 6.4, r - 8.6]) s.loop(wob(k), 2);
        else if (kind === 1)
          s.hatch(
            ring(14, r - 3.6).map(([a, b]) => [a + x, b + y]),
            0,
            2.2,
            2,
          );
        else if (kind === 2) for (const k of [r - 3.8, r - 5.4]) s.arc(x, y, k, 20, 200, 2);
      });
    },
  ],
  Namibia: [
    [180, 170],
    ['clay', 'green'],
    'Fairy circles in the desert grass',
    (s) => {
      const rings = s.scatter(34).map(([x, y]) => [x, y, s.rnd(8.4, 12)]);
      for (const [x, y, r] of rings) {
        s.loop(
          at(
            ring(14, () => r * s.rnd(0.95, 1.05)),
            x,
            y,
          ),
        );
        // Taller grass stands round the rim.
        const n = Math.round(r * 2.6);
        for (let k = 0; k < n; k++)
          s.line(
            at(
              [
                [r + 0.8, 0],
                [r + s.rnd(3, 5), s.rnd(-1, 1)],
              ],
              x,
              y,
              (k * 360) / n,
            ),
            2,
          );
        for (let k = 0; k < 4; k++)
          s.dot(...at([[s.rnd(0, r * 0.7), 0]], x, y, s.rnd(0, 360))[0], 0.5);
      }
      for (const [x, y] of s.scatter(5.6, 3000))
        if (rings.every(([a, b, r]) => s.far([x, y], [a, b]) > r + 6.4))
          for (const a of [-1.3, 1.3])
            s.line(
              [
                [x, y],
                [x + a, y - 3],
              ],
              2,
            );
    },
  ],
  Rwanda: [
    [96, 112],
    ['bark', 'clay'],
    'Raised zigzags of imigongo',
    (s) => {
      for (const [y0, f] of [
        [0, 1],
        [56, -1],
      ])
        for (let k = 0; k < 7; k++) {
          const y = y0 + k * 4;
          s.line(
            range(5, (i) => [i * 24, y + (i % 2 === (f > 0 ? 0 : 1) ? 0 : 28)]),
            k === 2 || k === 3 || k === 4 ? 2 : 1,
          );
        }
      for (const [y0, off] of [
        [42, 0],
        [98, 24],
      ])
        for (let i = 0; i < 2; i++)
          for (const r of [11.4, 8, 4.6, 1.6]) {
            const x = i * 48 + off;
            s.shape(
              [
                [x, y0 - r * 1.17],
                [x + r, y0],
                [x, y0 + r * 1.17],
                [x - r, y0],
              ],
              1,
            );
          }
    },
  ],
  Senegal: [
    [180, 170],
    ['blue', 'green'],
    'Tidal creeks of the Saloum delta',
    (s) => {
      const n = s.hills(3, 9),
        m = s.hills(5, 9),
        f = (x, y) => Math.abs(n(x, y) + 0.28 * m(x, y));
      s.level(f, [0.09, 0.2], 1);
      // Mangroves crowd the banks and thin out behind.
      for (const { pts, closed } of s.levels(f, [0.34]))
        for (const [x, y] of along(pts, 4.6, closed)) s.circle(x, y, 1.5, 2);
      for (const { pts, closed } of s.levels(f, [0.56]))
        for (const [x, y] of along(pts, 7, closed)) s.dot(x, y, 0.9, 2);
      for (const { pts, closed } of s.levels(f, [0.82]))
        for (const [x, y] of along(pts, 10, closed)) s.dot(x, y, 0.6, 2);
    },
  ],
  Seychelles: [
    [160, 144],
    ['green', 'gold'],
    'Pleated palm fans, Vallée de Mai',
    (s) => {
      const fans = [
        [40, 60, 52, -90],
        [120, 132, 52, -90],
      ];
      fans.forEach(([x, y, r, turn]) => {
        const ribs = 22,
          tip = (k) => {
            const a = lerp(-128, 128, k / ribs);
            return at(
              [[r * (k % 2 ? 1 : 0.86) * (1 - 0.0011 * Math.abs(a)), 0]],
              x,
              y,
              turn + a,
            )[0];
          };
        s.line(range(ribs + 1, tip));
        for (let k = 0; k <= ribs; k++) {
          const [a, b] = tip(k);
          s.line(
            [
              [lerp(x, a, 0.09), lerp(y, b, 0.09)],
              [a, b],
            ],
            k % 2 ? 1 : 2,
          );
        }
        for (const t of [0.4, 0.42])
          s.line(
            range(ribs + 1, (k) =>
              tip(k).map((v, i) => lerp([x, y][i], v, t * (k % 2 ? 1 : 1.12))),
            ),
            2,
          );
        for (const d of [-1, 1])
          s.line([
            [x + d, y + 3],
            [x + d * 0.8, y + 25],
          ]);
      });
      for (const [x, y] of [
        [120, 44],
        [40, 116],
      ])
        for (let k = 0; k < 11; k++)
          s.line(
            at(
              [
                [2, 0],
                [k % 2 ? 19 : 15, 0],
              ],
              x,
              y,
              -90 + (k - 5) * 24,
            ),
            1,
          );
    },
  ],
  'South Africa': [
    [136, 136],
    ['clay', 'green'],
    'Proteas from the fynbos',
    (s) => {
      for (const [x, y] of [
        [34, 40],
        [102, 108],
      ]) {
        // Bracts in rings, each tucked behind the one inside.
        for (const [n, a, b, w, ink] of [
          [14, 25, 37, 7.4, 1],
          [12, 16, 28.4, 7, 1],
          [10, 8, 18.6, 5.4, 1],
        ])
          for (let k = 0; k < n; k++) {
            const t = (k * 360) / n + (n === 12 ? 15 : 0);
            s.curve(
              at(
                [
                  [a * 0.92, -w * 0.52],
                  [lerp(a, b, 0.55), -w * 0.5],
                  [b, 0],
                  [lerp(a, b, 0.55), w * 0.5],
                  [a * 0.92, w * 0.52],
                ],
                x,
                y,
                t,
              ),
              ink,
            );
            s.line(
              at(
                [
                  [a, 0],
                  [b - 2.6, 0],
                ],
                x,
                y,
                t,
              ),
              ink,
            );
          }
        for (let k = 0; k < 22; k++)
          s.dot(...at([[Math.sqrt(k) * 1.45, 0]], x, y, k * 137.5)[0], 0.7);
      }
      for (const [x, y] of [
        [102, 36],
        [34, 104],
      ])
        for (let k = 0; k < 7; k++) {
          s.loop(
            at(petal(17, 6.4, 0.6), ...at([[3, 0]], x, y, k * 51.4 - 90)[0], k * 51.4 - 90),
            2,
          );
          s.line(
            at(
              [
                [5, 0],
                [16, 0],
              ],
              x,
              y,
              k * 51.4 - 90,
            ),
            2,
          );
        }
    },
  ],
  Tanzania: [
    [168, 140],
    ['green', 'blue'],
    'Seaweed farms off Zanzibar',
    (s) => {
      // Lines strung between stakes in the shallows, a tuft tied every hand's width.
      for (const [x0, y0, w, n] of [
        [8, 8, 68, 5],
        [92, 34, 66, 6],
        [14, 82, 62, 5],
        [94, 112, 58, 3],
      ])
        for (let k = 0; k < n; k++) {
          const y = y0 + k * 9.6;
          s.line([
            [x0, y],
            [x0 + w, y + 2],
          ]);
          for (const e of [0, w])
            s.line([
              [x0 + e, y - 3 + (e ? 2 : 0)],
              [x0 + e, y + 3.4 + (e ? 2 : 0)],
            ]);
          for (let x = 5; x < w - 2; x += 5.6)
            for (const a of [55, 90, 125])
              s.curve(
                at(
                  [
                    [0, 0],
                    [2.4, 0.7],
                    [4.8, -0.2],
                  ],
                  x0 + x,
                  y + (2 * x) / w,
                  a + 6 * Math.sin(x + k),
                ),
                1,
              );
        }
      s.hide = (x, y) =>
        [
          [8, 0, 68, 58],
          [92, 26, 66, 66],
          [14, 74, 62, 58],
          [94, 104, 58, 38],
        ].some(([a, b, w, h]) => mod(x - a + 5, 168) < w + 10 && mod(y - b, 140) < h);
      s.rows(23, (x, y, i) => 1.4 * Math.sin((TAU * 6 * x) / 168 + i * 1.3), 2, 5);
      s.hide = null;
    },
  ],
  Tunisia: [
    [112, 132],
    ['blue', 'bark'],
    'Studded doors of Sidi Bou Said',
    (s) => {
      for (const [x, dy] of [
        [28, 0],
        [84, 66],
      ]) {
        const y = 62 + dy,
          dots = (pts, gap, r = 1.05) => along(pts, gap).forEach(([a, b]) => s.dot(a, b, r));
        const arch = (r, foot) => [
          [x - r, y + foot],
          ...range(13, (k) => [
            x + r * Math.cos(rad(180 + k * 15)),
            y - 24 + r * Math.sin(rad(180 + k * 15)),
          ]),
          [x + r, y + foot],
        ];
        for (const r of [25, 22.6]) s.line(arch(r, 40));
        dots(arch(18.6, 37), 4.2);
        for (const d of [-0.9, 0.9])
          s.line([
            [x + d, y - 46],
            [x + d, y + 40],
          ]);
        s.line([
          [x - 25, y + 40],
          [x + 25, y + 40],
        ]);
        // Nails set out in lozenges, fans and rings.
        for (const f of [1, -1]) {
          const c = x + f * 9.6;
          dots(
            [
              [c, y - 18],
              [c + 6, y - 8],
              [c, y + 2],
              [c - 6, y - 8],
              [c, y - 18],
            ],
            2.92,
            0.8,
          );
          s.circle(c, y - 8, 2.2, 2);
          for (let k = 0; k < 10; k++) s.dot(...at([[5.8, 0]], c, y + 14, k * 36)[0], 0.8, 2);
          s.dot(c, y + 14, 1.5);
          dots(
            range(7, (k) => at([[6, 0]], c, y + 34, 180 + k * 30)[0]),
            2.6,
            0.8,
          );
          s.circle(x + f * 4.4, y + 1.5, 1.7, 2);
        }
        dots(
          range(9, (k) => [
            x + 11 * Math.cos(rad(180 + k * 22.5)),
            y - 25 + 11 * Math.sin(rad(180 + k * 22.5)),
          ]),
          3.4,
          0.8,
        );
      }
      for (const [x, y] of [
        [84, 57],
        [28, 123],
      ])
        for (const r of [9, 6.6])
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
  Uganda: [
    [160, 150],
    ['clay', 'bark'],
    'Beaten bark cloth',
    (s) => {
      // The grooved mallet leaves close ridges, never quite parallel.
      const a = s.hills(2, 5),
        b = s.hills(6, 12),
        hole = [
          [46, 52, 12, 15],
          [120, 112, 15, 10],
        ];
      s.hide = (x, y) =>
        hole.some(
          ([p, q, u, v]) =>
            ((mod(x - p + 80, 160) - 80) / u) ** 2 + ((mod(y - q + 75, 150) - 75) / v) ** 2 < 1.25,
        );
      s.rows(
        50,
        (x, y) => 6 * a(x, y) + 0.5 * b(x, y),
        (i) => (i % 9 < 2 ? 2 : 1),
        8,
      );
      s.hide = null;
      // Holes are patched from the same tree, with long stitches.
      for (const [x, y, u, v] of hole) {
        const p = at(ring(14, 1), x, y, 0, u, v);
        s.loop(p, 2);
        for (let k = 0; k < 14; k++)
          s.line(
            [
              [lerp(x, p[k][0], 0.8), lerp(y, p[k][1], 0.8)],
              [lerp(x, p[k][0], 1.18), lerp(y, p[k][1], 1.18)],
            ],
            2,
          );
        s.hatch(at(ring(14, 1), x, y, 0, u * 0.72, v * 0.72), 90, 3, 1);
      }
    },
  ],
  Zimbabwe: [
    [144, 130],
    ['bark', 'clay'],
    'The chevron wall of Great Zimbabwe',
    (s) => {
      const course = (y, h, k) => {
        let x = s.rnd(-6, 0);
        const x0 = x;
        s.across(range(13, (i) => [i * 12, y + 0.7 * Math.sin((TAU * (i + k)) / 6)]));
        while (x < x0 + 140) {
          const w = s.rnd(9, 17);
          if (x + w > x0 + 138) break;
          s.line([
            [x, y + 0.6],
            [x + s.rnd(-0.5, 0.5), y + h - 0.6],
          ]);
          x += w;
        }
      };
      [0, 8, 15.5, 23.5, 31, 87, 95, 102.5, 110.5, 118].forEach((y, k) =>
        course(y, k === 9 ? 12 : 7.6, k),
      );
      // Two bands of tilted blocks, set in the wall's upper courses.
      for (const [y, f] of [
        [43, 1],
        [64, -1],
      ]) {
        for (let i = 0; i < 12; i++) {
          const q = [
            [i * 12, y + (f > 0 ? 19 : 1)],
            [i * 12 + 6, y + (f > 0 ? 1 : 19)],
            [i * 12 + 12, y + (f > 0 ? 19 : 1)],
          ];
          s.line(q, 2);
          s.line(
            q
              .map(([a, b], n) => [a, b + (n === 1 ? 5 * f : 5 * f)])
              .map(([a, b], n) => (n === 1 ? [a, b] : [a + (n ? -1.7 : 1.7), b - 5 * f])),
            2,
          );
        }
      }
      for (const y of [42, 63.6, 85])
        s.line([
          [0, y],
          [144, y],
        ]);
    },
  ],
};
