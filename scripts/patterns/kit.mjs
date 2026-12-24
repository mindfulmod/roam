// The drawing tools behind the country patterns (see README.md in this folder). A Sheet is one
// tile: whatever runs off one side comes back on the other, so the tile repeats without a seam.
// Everything ends up as strokes in two inks; nothing is filled, so the paper shows through.
export const TAU = Math.PI * 2;
export const rad = (d) => (d * Math.PI) / 180;
export const range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i));
export const lerp = (a, b, t) => a + (b - a) * t;
export const mod = (a, n) => ((a % n) + n) % n;

// The same drawing every time: a small seeded random.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Points of a shape moved, turned (degrees) and scaled.
export const at = (pts, x, y, turn = 0, k = 1, ky = k) => {
  const c = Math.cos(rad(turn)),
    s = Math.sin(rad(turn));
  return pts.map(([a, b]) => [x + a * k * c - b * ky * s, y + a * k * s + b * ky * c]);
};
export const flip = (pts) => pts.map(([x, y]) => [-x, y]);
// A closed ring whose radius follows f(angle).
export const ring = (n, f) =>
  range(n, (i) => {
    const a = (i / n) * TAU,
      r = typeof f === 'function' ? f(a, i) : f;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
export const spiral = (turns, r0, r1, n = turns * 10, start = 0) =>
  range(Math.round(n) + 1, (i) => {
    const t = i / Math.round(n),
      a = rad(start) + t * turns * TAU,
      r = lerp(r0, r1, t);
    return [r * Math.cos(a), r * Math.sin(a)];
  });
// A petal or leaf lying along +x from 0 to `len`, `wide` across.
export const petal = (len, wide, tip = 0.5) => [
  [0, 0],
  [len * tip * 0.5, -wide * 0.4],
  [len * tip, -wide / 2],
  [len * (tip + 1) * 0.5, -wide * 0.32],
  [len, 0],
  [len * (tip + 1) * 0.5, wide * 0.32],
  [len * tip, wide / 2],
  [len * tip * 0.5, wide * 0.4],
];
export const rect = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];
export const middle = (p) => [
  p.reduce((s, q) => s + q[0], 0) / p.length,
  p.reduce((s, q) => s + q[1], 0) / p.length,
];
export const inside = ([x, y], p) => {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > y !== p[j][1] > y &&
      x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      hit = !hit;
  return hit;
};
const area = (p) =>
  p.reduce((s, a, i) => {
    const b = p[(i + 1) % p.length];
    return s + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;
// The part of a convex shape on the side of a line that (nx, ny) points away from.
export const cut = (p, [x, y], [nx, ny]) => {
  const side = (q) => (q[0] - x) * nx + (q[1] - y) * ny,
    out = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      da = side(a),
      db = side(b);
    if (da <= 0) out.push(a);
    if (da < 0 !== db < 0 && da !== db) {
      const t = da / (da - db);
      out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
    }
  });
  return out;
};
// A convex shape drawn in by d on every side; [] once nothing is left.
export const inset = (p, d) => {
  const turn = area(p) > 0 ? 1 : -1;
  let out = p;
  for (let i = 0; i < p.length && out.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length],
      len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.01) continue;
    const n = [(turn * (b[1] - a[1])) / len, (-turn * (b[0] - a[0])) / len];
    out = cut(out, [a[0] - n[0] * d, a[1] - n[1] * d], n);
  }
  return out.length > 2 && Math.abs(area(out)) > 1 ? out : [];
};
// Corners rounded by about r, as points for a smooth curve.
export const round = (p, r) =>
  p.flatMap((b, i) => {
    const a = p[(i + p.length - 1) % p.length],
      c = p[(i + 1) % p.length],
      to = (q) => {
        const l = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1,
          t = Math.min(0.45, r / l);
        return [lerp(b[0], q[0], t), lerp(b[1], q[1], t)];
      },
      m = to(a),
      n = to(c);
    return [m, [(m[0] + n[0] + b[0] * 1.4) / 3.4, (m[1] + n[1] + b[1] * 1.4) / 3.4], n];
  });
// Points at even steps along a line.
export const along = (pts, step, closed = false) => {
  const p = closed ? [...pts, pts[0]] : pts,
    out = [];
  let left = 0;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1],
      dx = p[i][0] - ax,
      dy = p[i][1] - ay,
      len = Math.hypot(dx, dy);
    if (!len) continue;
    for (; left <= len; left += step)
      out.push([ax + (dx * left) / len, ay + (dy * left) / len, Math.atan2(dy, dx)]);
    left -= len;
  }
  if (!closed && left < step && p.length > 1) out.push([...p.at(-1), out.at(-1)?.[2] || 0]);
  return out;
};
// Fewer points, no visible change.
const thin = (p, tol) => {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)],
    len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0,
    k = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = len
      ? Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / len
      : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]);
    if (d > far) [far, k] = [d, i];
  }
  if (far <= tol) return [a, b];
  return [...thin(p.slice(0, k + 1), tol).slice(0, -1), ...thin(p.slice(k), tol)];
};

export class Sheet {
  constructor(name, w, h) {
    Object.assign(this, { w, h, paths: new Map(), hide: null });
    this.r = rng([...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7));
  }
  rnd(a, b) {
    return a + (b - a) * this.r();
  }
  // Shortest distance between two places when the tile repeats.
  far([x, y], [a, b]) {
    const dx = Math.abs(mod(x - a, this.w)),
      dy = Math.abs(mod(y - b, this.h));
    return Math.hypot(Math.min(dx, this.w - dx), Math.min(dy, this.h - dy));
  }
  // A soft random surface that repeats with the tile: sums of waves up to `most` across.
  hills(most = 3, n = 9, least = 1, ratio = 1) {
    const waves = [];
    while (waves.length < n) {
      const kx = Math.round(this.rnd(-most, most) * ratio),
        ky = Math.round(this.rnd(-most, most)),
        k = Math.hypot(kx / ratio, ky);
      if (k >= least && k <= most) waves.push([kx, ky, this.r() * TAU, 1 / (0.6 + k)]);
    }
    const sum = Math.sqrt(waves.reduce((s, v) => s + v[3] ** 2, 0));
    return (x, y) =>
      waves.reduce(
        (s, [kx, ky, p, a]) => s + a * Math.sin(TAU * ((kx * x) / this.w + (ky * y) / this.h) + p),
        0,
      ) / sum;
  }
  // Places spread about, none closer than `gap`.
  scatter(gap, tries = 4000) {
    const out = [];
    for (let i = 0; i < tries; i++) {
      const p = [this.r() * this.w, this.r() * this.h];
      if (out.every((q) => this.far(p, q) >= gap)) out.push(p);
    }
    return out;
  }
  // The land nearest to each place (Voronoi), as shapes.
  cells(seeds) {
    const { w, h } = this;
    return seeds.map(([x, y], i) => {
      let p = rect(x - w / 2, y - h / 2, w, h);
      seeds.forEach(([a, b], j) => {
        for (const ox of [-w, 0, w])
          for (const oy of [-h, 0, h]) {
            if (i === j && !ox && !oy) continue;
            const q = [a + ox, b + oy];
            p = cut(p, [(x + q[0]) / 2, (y + q[1]) / 2], [q[0] - x, q[1] - y]);
          }
      });
      return p.filter((q, k) => {
        const n = p[(k + 1) % p.length];
        return Math.hypot(q[0] - n[0], q[1] - n[1]) > 0.3;
      });
    });
  }

  // ---- Strokes ----
  put(ink, d) {
    if (!this.paths.has(ink)) this.paths.set(ink, []);
    this.paths.get(ink).push(d);
  }
  // One stroke, and its copies where it crosses the tile's edge. `how`: curve, close.
  stroke(pts, ink = 1, curve = false, close = false) {
    if (pts.length < 2) return;
    if (this.hide) {
      const { hide } = this,
        fine = along(curve ? smooth(pts, close) : pts, 0.8, close && !curve);
      let run = [];
      this.hide = null;
      for (const [x, y] of [...fine, [NaN, NaN]]) {
        if (!Number.isNaN(x) && !hide(x, y)) run.push([x, y]);
        else {
          if (run.length > 2) this.stroke(thin(run, 0.12), ink, false);
          run = [];
        }
      }
      this.hide = hide;
      return;
    }
    const { w, h } = this,
      xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1]),
      [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
      E = 0.4;
    for (let i = Math.ceil((-x1 - E) / w); i * w + x0 < w + E; i++)
      for (let j = Math.ceil((-y1 - E) / h); j * h + y0 < h + E; j++)
        this.put(ink, path(at(pts, i * w, j * h), curve, close));
  }
  line(pts, ink) {
    this.stroke(pts, ink);
  }
  shape(pts, ink) {
    this.stroke(pts, ink, false, true);
  }
  curve(pts, ink) {
    this.stroke(pts, ink, true);
  }
  loop(pts, ink) {
    this.stroke(pts, ink, true, true);
  }
  circle(x, y, r, ink) {
    this.loop(at(ring(r > 14 ? 12 : r > 4 ? 8 : 6, r), x, y), ink);
  }
  oval(x, y, rx, ry, turn = 0, ink = 1) {
    this.loop(at(ring(12, 1), x, y, turn, rx, ry), ink);
  }
  arc(x, y, r, a, b, ink) {
    const n = Math.max(2, Math.ceil(Math.abs(b - a) / 24));
    this.curve(
      range(n + 1, (i) => {
        const t = rad(lerp(a, b, i / n));
        return [x + r * Math.cos(t), y + r * Math.sin(t)];
      }),
      ink,
    );
  }
  // A dot: a stroke with no length and a round end, 2r wide.
  dot(x, y, r = 0.9, ink = 1) {
    if (this.hide?.(x, y)) return;
    const { w, h } = this;
    for (const ox of [-w, 0, w])
      for (const oy of [-h, 0, h])
        if (x + ox > -r && x + ox < w + r && y + oy > -r && y + oy < h + r)
          this.put(`${ink}.${r}`, `M${n1(x + ox)} ${n1(y + oy)}h0`);
  }
  // Lines right across the tile, n of them, each bent by f(x, y, i).
  rows(n, f, ink = 1, step = 6) {
    const { w, h } = this,
      m = Math.round(w / step);
    for (let i = 0; i < n; i++) {
      const y = ((i + 0.5) * h) / n;
      this.across(
        range(m + 1, (k) => [(k * w) / m, y + f((k * w) / m, y, i)]),
        typeof ink === 'function' ? ink(i) : ink,
      );
    }
  }
  cols(n, f, ink = 1, step = 6) {
    const { w, h } = this,
      m = Math.round(h / step);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) * w) / n;
      this.across(
        range(m + 1, (k) => [x + f(x, (k * h) / m, i), (k * h) / m]),
        typeof ink === 'function' ? ink(i) : ink,
      );
    }
  }
  // A curve from one edge of the tile to the other, drawn so the ends meet without a kink.
  across(pts, ink) {
    if (this.hide) return this.curve(pts, ink);
    const { w, h } = this,
      down = Math.abs(pts.at(-1)[1] - pts[0][1] - h) < 0.01,
      [dx, dy] = down ? [0, h] : [w, 0],
      p = thin(pts, 0.14),
      all = [[p.at(-2)[0] - dx, p.at(-2)[1] - dy], ...p, [p[1][0] + dx, p[1][1] + dy]],
      side = p.map((q) => q[down ? 0 : 1]),
      size = down ? w : h;
    for (
      let j = Math.ceil((-Math.max(...side) - 0.5) / size);
      j * size + Math.min(...side) < size + 0.5;
      j++
    )
      this.put(ink ?? 1, path(at(all, down ? j * w : 0, down ? 0 : j * h), true, false, true));
  }
  // Lines of equal height over a surface f, one for each level.
  level(f, levels, ink = 1, step = 5) {
    const drawn = this.levels(f, levels, step);
    for (const { pts, closed } of drawn) this.stroke(thin(pts, 0.25), ink, true, closed);
    return drawn;
  }
  levels(f, levels, step = 5) {
    const { w, h } = this,
      nx = Math.round(w / step),
      ny = Math.round(h / step),
      dx = w / nx,
      dy = h / ny,
      v = range(ny + 1, (j) => range(nx + 1, (i) => f(i * dx, j * dy))),
      out = [];
    for (const l of levels) {
      const next = new Map(),
        P = new Map(),
        key = (i, j, side) => `${i},${j},${side}`,
        edge = (i, j, side) => {
          const [a, b] = side ? [v[j][i], v[j + 1][i]] : [v[j][i], v[j][i + 1]],
            t = Math.min(0.98, Math.max(0.02, (l - a) / (b - a))),
            k = key(i, j, side);
          P.set(k, side ? [i * dx, (j + t) * dy] : [(i + t) * dx, j * dy]);
          return k;
        },
        join = (a, b) => {
          for (const [p, q] of [
            [a, b],
            [b, a],
          ])
            next.set(p, [...(next.get(p) || []), q]);
        };
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const up = [v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]].map((x) => x > l),
            c = [];
          if (up[0] !== up[1]) c.push(edge(i, j, 0));
          if (up[1] !== up[2]) c.push(edge(i + 1, j, 1));
          if (up[2] !== up[3]) c.push(edge(i, j + 1, 0));
          if (up[3] !== up[0]) c.push(edge(i, j, 1));
          if (c.length === 2) join(c[0], c[1]);
          if (c.length === 4) {
            const mid = (v[j][i] + v[j][i + 1] + v[j + 1][i + 1] + v[j + 1][i]) / 4 > l;
            if (mid === up[0]) (join(c[0], c[1]), join(c[2], c[3]));
            else (join(c[3], c[0]), join(c[1], c[2]));
          }
        }
      const seen = new Set();
      const walk = (from) => {
        const pts = [];
        let k = from;
        while (k && !seen.has(k)) {
          seen.add(k);
          pts.push(P.get(k));
          k = next.get(k).find((q) => !seen.has(q));
        }
        return pts;
      };
      for (const [k, to] of next)
        if (to.length === 1 && !seen.has(k)) out.push({ l, pts: walk(k) });
      for (const k of next.keys())
        if (!seen.has(k)) {
          const pts = walk(k);
          if (pts.length > 3) out.push({ l, pts, closed: true });
        }
    }
    return out;
  }
  // A shape filled with fine parallel lines.
  hatch(p, turn, gap, ink = 1, start = 0.5) {
    const q = at(p, 0, 0, -turn),
      ys = q.map((a) => a[1]),
      top = Math.max(...ys);
    for (let y = Math.min(...ys) + gap * start; y < top; y += gap) {
      const xs = [];
      q.forEach((a, i) => {
        const b = q[(i + 1) % q.length];
        if (a[1] > y !== b[1] > y) xs.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]));
      });
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2)
        if (xs[i + 1] - xs[i] > 0.6)
          this.line(
            at(
              [
                [xs[i], y],
                [xs[i + 1], y],
              ],
              0,
              0,
              turn,
            ),
            ink,
          );
    }
  }
  // Something set out in rows and columns; every other row (or column) moved along by `slip`.
  grid(nx, ny, f, slip = 0) {
    const dx = this.w / nx,
      dy = this.h / ny;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) f((i + 0.5 + (j % 2) * slip) * dx, (j + 0.5) * dy, i, j);
  }
  // A drawing in letters, as knitters and weavers chart theirs: draw(letter, x, y, i, j) for each.
  chart(rows, draw) {
    const cw = this.w / rows[0].length,
      ch = this.h / rows.length;
    rows.forEach((row, j) => {
      if (row.length !== rows[0].length) throw new Error(`chart row ${j}: ${row.length} letters`);
      [...row].forEach((k, i) => k !== '.' && draw(k, i * cw, j * ch, i, j, cw, ch));
    });
  }
  // Two sets of flat strips crossing at right angles, over and under. The strips lie along the
  // tile's diagonals when `slant` is set; `over(i, j)` says which set shows at a crossing.
  plait(n, band, over, { slant = false, inks = [1, 1], lines = 2, keep = null } = {}) {
    // On the slant the tile is square and holds n strips each way along its sides.
    const s = slant ? this.w / n / Math.SQRT2 : this.w / n,
      turn = slant ? 45 : 0,
      edge = range(lines, (k) => -band / 2 + (band * k) / (lines - 1)),
      span = slant ? 2 * n : n,
      gap = (s - band) / 2;
    for (let i = slant ? 0 : 0; i < span; i++)
      for (let j = slant ? -n : 0; j < (slant ? n : Math.round(this.h / s)); j++) {
        const cx = (i + 0.5) * s,
          cy = (j + 0.5) * s,
          top = over(i, j);
        if (slant) {
          const [[mx, my]] = at([[cx, cy]], 0, 0, 45);
          if (mx < -0.01 || mx >= this.w - 0.01 || my < -0.01 || my >= this.h - 0.01) continue;
          if (keep && !keep(mx, my)) continue;
        }
        for (const e of edge) {
          // Along x over this crossing, or as far as the strip that covers it.
          const hx = top
              ? [
                  [
                    [-s / 2, e],
                    [s / 2, e],
                  ],
                ]
              : [
                  [
                    [-s / 2, e],
                    [-s / 2 + gap, e],
                  ],
                  [
                    [s / 2 - gap, e],
                    [s / 2, e],
                  ],
                ],
            hy = top
              ? [
                  [
                    [e, -s / 2],
                    [e, -s / 2 + gap],
                  ],
                  [
                    [e, s / 2 - gap],
                    [e, s / 2],
                  ],
                ]
              : [
                  [
                    [e, -s / 2],
                    [e, s / 2],
                  ],
                ];
          for (const l of hx)
            if (gap > 0.2 || top) this.line(at(at(l, cx, cy), 0, 0, turn), inks[0]);
          for (const l of hy)
            if (gap > 0.2 || !top) this.line(at(at(l, cx, cy), 0, 0, turn), inks[1]);
        }
      }
  }
}

const n1 = (v) => String(Math.round(v * 10) / 10).replace(/^(-?)0\./, '$1.');
// A run of numbers as short as SVG allows.
const nums = (list) =>
  list.map(n1).reduce((s, t) => s + (s && !t.startsWith('-') ? ' ' : '') + t, '');
function smooth(pts, close) {
  const out = [],
    n = pts.length,
    p = (i) => (close ? pts[mod(i, n)] : pts[Math.min(n - 1, Math.max(0, i))]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8,
        f = (m) =>
          0.5 *
          (2 * b[m] +
            (c[m] - a[m]) * t +
            (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t +
            (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3);
      out.push([f(0), f(1)]);
    }
  }
  out.push(p(close ? 0 : n - 1));
  return out;
}
// Points to an SVG path, each step measured from where the pen really is after rounding.
// `open`: the first and last points only aim the ends, and are not drawn.
function path(pts, curve, close, open = false) {
  const n = pts.length,
    p = (i) => (close ? pts[mod(i, n)] : pts[Math.min(n - 1, Math.max(0, i))]),
    r = (v) => Math.round(v * 10) / 10,
    from = open ? 1 : 0,
    to = open ? n - 2 : close && curve ? n : n - 1;
  let pen = p(from).map(r),
    d = `M${nums(pen)}`,
    last = '';
  for (let i = from; i < to; i++) {
    const c = p(i + 1);
    let cmd, step;
    const end = c.map(r);
    if (curve) {
      const [a, b, e] = [p(i - 1), p(i), p(i + 2)],
        q = [
          b[0] + (c[0] - a[0]) / 6,
          b[1] + (c[1] - a[1]) / 6,
          c[0] - (e[0] - b[0]) / 6,
          c[1] - (e[1] - b[1]) / 6,
          ...end,
        ];
      cmd = 'c';
      step = q.map((v, k) => r(v - pen[k % 2]));
    } else {
      step = [r(end[0] - pen[0]), r(end[1] - pen[1])];
      cmd = step[1] === 0 ? 'h' : step[0] === 0 ? 'v' : 'l';
      if (cmd !== 'l') step = [step[0] || step[1]];
    }
    const t = nums(step);
    d += cmd === last ? (t.startsWith('-') ? t : ' ' + t) : cmd + t;
    last = cmd;
    pen = end;
  }
  return d + (close ? 'z' : '');
}

// The inks, mid-tones from the skylines' own colours: each shows on cream and on charcoal.
export const INKS = {
  orange: '#c8501f',
  gold: '#b98321',
  green: '#5d8056',
  blue: '#4a7c9a',
  clay: '#a9604a',
  bark: '#8a7565',
};
export function svgOf(sheet, inks) {
  const { w, h } = sheet,
    body = [...sheet.paths]
      .sort(([a], [b]) => String(a).localeCompare(String(b)))
      .map(([k, d]) => {
        const [ink, r] = [String(k)[0], Number(String(k).slice(2))];
        return `<path stroke="${INKS[inks[ink - 1]]}"${r ? ` stroke-width="${r * 2}" stroke-linecap="round"` : ''} d="${d.join('')}"/>`;
      })
      .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke-width=".8" stroke-linejoin="round">${body}</svg>`;
}
