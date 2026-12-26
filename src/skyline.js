// City skylines, drawn in the app's own style rather than photographed. Every city gets a strip:
// far land (mountains, hills, a cone, cliffs), a band of everyday buildings in the city's own
// manner, its landmarks drawn as solid shapes with details cut out as negative space (like the
// logo), and the two-lane road along the bottom with the orange line painted on it.
// A city's recipe is a short object in data/skylines.json (see skyKey below); the drawing is made
// here on the phone, so each city costs about 100 bytes of data and no picture download.
// The hosted build serves this file on its own (sky.<hash>.js), fetched the first time a city page
// opens, so the first visit doesn't carry it; citySkyline in 12-city.js places the strip.
//
// Local mark coordinates: origin at the base centre, y goes up as negative numbers, 1 unit = 1 px
// of the 1200 x 300 strip. Marks are filled with even-odd, so a closed subpath inside a shape is a
// cut-out (a window, an arch, the gap between two lanes).

const SKY_W = 1200,
  SKY_H = 300,
  SKY_G = 246;
const skN = (n) => Math.round(n * 10) / 10;

// A symmetric shape: start at (0, y0) on the axis, walk down the right-hand side with segments
// [x, y] (line) or [cx, cy, x, y] (curve), then the left side is the mirror image.
function skSym(y0, segs) {
  let d = `M0 ${skN(y0)}`;
  for (const s of segs)
    d +=
      s.length === 2
        ? `L${skN(s[0])} ${skN(s[1])}`
        : `Q${skN(s[0])} ${skN(s[1])} ${skN(s[2])} ${skN(s[3])}`;
  const ends = [[0, y0], ...segs.map((s) => s.slice(-2))];
  const last = ends[ends.length - 1];
  d += `L${skN(-last[0])} ${skN(last[1])}`;
  for (let i = segs.length - 1; i >= 0; i--) {
    const s = segs[i],
      to = ends[i];
    d +=
      s.length === 2
        ? `L${skN(-to[0])} ${skN(to[1])}`
        : `Q${skN(-s[0])} ${skN(s[1])} ${skN(-to[0])} ${skN(to[1])}`;
  }
  return d + 'Z';
}
const skRect = (x, y, w, h) => `M${skN(x)} ${skN(y)}H${skN(x + w)}V${skN(y + h)}H${skN(x)}Z`;
// A closed polygon from points.
const skPoly = (pts) => 'M' + pts.map((p) => `${skN(p[0])} ${skN(p[1])}`).join('L') + 'Z';
// A round-topped window/arch cut: width w, total height h, bottom at y.
const skArch = (cx, y, w, h) => {
  const r = w / 2;
  return `M${skN(cx - r)} ${skN(y)}V${skN(y - h + r)}A${skN(r)} ${skN(r)} 0 0 1 ${skN(cx + r)} ${skN(y - h + r)}V${skN(y)}Z`;
};
// A pointed (lancet) arch cut.
const skLancet = (cx, y, w, h) =>
  `M${skN(cx - w / 2)} ${skN(y)}V${skN(y - h * 0.62)}Q${skN(cx - w / 2)} ${skN(y - h * 0.9)} ${skN(cx)} ${skN(y - h)}Q${skN(cx + w / 2)} ${skN(y - h * 0.9)} ${skN(cx + w / 2)} ${skN(y - h * 0.62)}V${skN(y)}Z`;
// A dome sitting on y with half-width r and height h, as a closed shape (onion when pinch > 0).
const skDome = (cx, y, r, h, tip = 0, pinch = 0) => {
  if (pinch)
    return `M${skN(cx - r)} ${skN(y)}C${skN(cx - r - pinch)} ${skN(y - h * 0.45)} ${skN(cx - r * 0.2)} ${skN(y - h * 0.7)} ${skN(cx)} ${skN(y - h - tip)}C${skN(cx + r * 0.2)} ${skN(y - h * 0.7)} ${skN(cx + r + pinch)} ${skN(y - h * 0.45)} ${skN(cx + r)} ${skN(y)}Z`;
  return `M${skN(cx - r)} ${skN(y)}C${skN(cx - r)} ${skN(y - h * 0.75)} ${skN(cx - r * 0.45)} ${skN(y - h)} ${skN(cx)} ${skN(y - h)}C${skN(cx + r * 0.45)} ${skN(y - h)} ${skN(cx + r)} ${skN(y - h * 0.75)} ${skN(cx + r)} ${skN(y)}Z${tip ? skRect(cx - 0.8, y - h - tip, 1.6, tip + 1) : ''}`;
};
// A minaret: slim shaft with one or two balconies and a pencil cap.
const skMinaret = (cx, h, w = 5, balconies = 2) => {
  const segs = [];
  const capH = h * 0.14;
  segs.push([w / 2, -h + capH]);
  for (let i = 0; i < balconies; i++) {
    const by = -h + capH + 6 + i * h * 0.24;
    segs.push([w / 2, by], [w / 2 + 2, by + 1], [w / 2 + 2, by + 3], [w / 2, by + 3]);
  }
  segs.push([w / 2 + 0.6, -1], [w / 2 + 1.2, 0]);
  return skShift(skSym(-h, segs), cx);
};
// Move a path sideways (and optionally up) by rewriting its absolute coordinates.
function skShift(d, dx, dy = 0) {
  return d.replace(/([MLQCHVAZ])([^MLQCHVAZa-z]*)/g, (m, c, args) => {
    const n = args.trim()
      ? args
          .trim()
          .split(/[\s,]+/)
          .map(Number)
      : [];
    if (c === 'H') return 'H' + skN(n[0] + dx);
    if (c === 'V') return 'V' + skN(n[0] + dy);
    if (c === 'A')
      return `A${n[0]} ${n[1]} ${n[2]} ${n[3]} ${n[4]} ${skN(n[5] + dx)} ${skN(n[6] + dy)}`;
    return c + n.map((v, i) => skN(v + (i % 2 ? dy : dx))).join(' ');
  });
}

// ---------- Landmarks ----------
// Each mark returns [solid, cut]: solid shapes (they may overlap) and the details cut out of
// them. Cuts are applied through a mask, so they show whatever is behind the mark.
const SKY_MARKS = {
  eiffel: () => [
    skSym(-212, [
      [0.9, -212],
      [0.9, -201],
      [2.6, -201],
      [2.6, -194],
      [4.6, -194],
      [4.6, -191],
      [3.4, -191],
      [5.5, -150, 8.2, -86],
      [12, -86],
      [12, -81],
      [9.6, -81],
      [13, -63, 21, -44],
      [27, -44],
      [27, -39],
      [23, -39],
      [30, -18, 46, 0],
      [33, 0],
      [28, -24, 0, -27],
    ]),
    skPoly([
      [0, -78],
      [5.2, -48],
      [-5.2, -48],
    ]) +
      skPoly([
        [0, -160],
        [2.4, -96],
        [-2.4, -96],
      ]) +
      skRect(-10, -84, 20, 1.2) +
      skRect(-25, -42, 50, 1.2),
  ],
  tokyotower: () => [
    skSym(-150, [
      [0.8, -150],
      [0.8, -128],
      [2.4, -128],
      [2.4, -112],
      [6, -112],
      [6, -104],
      [3.6, -104],
      [5.5, -80, 9.5, -60],
      [15, -60],
      [15, -48],
      [10.5, -48],
      [17, -20, 30, 0],
      [21, 0],
      [16, -16, 0, -20],
    ]),
    skRect(-5, -96, 10, 2) +
      skRect(-7, -80, 14, 2) +
      skRect(-10, -68, 20, 2) +
      skRect(-15, -55, 30, 1.6) +
      skPoly([
        [0, -44],
        [5, -26],
        [-5, -26],
      ]),
  ],
  skytree: () => [
    skSym(-214, [
      [0.7, -214],
      [0.7, -184],
      [2.2, -184],
      [2.2, -168],
      [6.5, -166],
      [6.5, -159],
      [3.4, -159],
      [3.8, -140],
      [9.5, -138],
      [10.5, -133],
      [10.5, -126],
      [4.6, -124],
      [8, -60, 20, 0],
      [12.5, 0],
      [7.5, -30, 2, -70],
      [0, -72],
    ]),
    skRect(-10.5, -131, 21, 1.6) + skRect(-6.5, -163, 13, 1.4) + skRect(-0.6, -120, 1.2, 46),
  ],
  pagoda: (o = {}) => {
    const tiers = o.tiers || 5,
      H = o.h || 96,
      tierH = (H * 0.8) / tiers;
    const segs = [
      [0.9, -H],
      [0.9, -H * 0.8],
    ];
    let cut = '';
    let B = 0;
    for (let i = 0; i < tiers; i++) {
      const yr = -H * 0.8 + i * tierH;
      const R = 13 + i * 3.4;
      B = 7.5 + i * 2.6;
      segs.push(
        [R * 0.4, yr],
        [R - 5, yr + tierH * 0.33, R + 3, yr + tierH * 0.18],
        [R - 3, yr + tierH * 0.42],
        [B, yr + tierH * 0.42],
        [B, yr + tierH],
      );
      cut += skRect(-B + 2.2, yr + tierH * 0.6, 2 * B - 4.4, 1.2);
    }
    segs[segs.length - 1] = [B, -5];
    segs.push([B + 4, -5], [B + 4, 0]);
    for (let i = 0; i < 4; i++) cut += skRect(-1.6, -H * 0.8 + 3 + i * 4, 3.2, 1);
    return [skSym(-H, segs), cut];
  },
  sacrecoeur: () => [
    skRect(-30, -34, 60, 34) +
      skRect(-15, -40, 30, 7) +
      skDome(0, -39, 15, 30) +
      skRect(-4, -76, 8, 7) +
      skDome(0, -75, 4, 7, 7) +
      skRect(-30, -46, 9, 13) +
      skDome(-25.5, -45, 4.5, 9, 4) +
      skRect(21, -46, 9, 13) +
      skDome(25.5, -45, 4.5, 9, 4) +
      skRect(36, -56, 10, 56) +
      skDome(41, -55, 5, 12, 6),
    skArch(-12, -4, 6, 16) +
      skArch(0, -4, 7, 18) +
      skArch(12, -4, 6, 16) +
      skArch(41, -36, 3, 10) +
      skRect(-15, -41, 30, 1.2) +
      skRect(-30, -24, 60, 1.2) +
      [-10, -5, 0, 5, 10].map((x) => skArch(x, -44, 2, 6)).join(''),
  ],
  notredame: () => [
    skRect(-34, -58, 22, 58) +
      skRect(12, -58, 22, 58) +
      skRect(-12, -44, 24, 44) +
      skPoly([
        [34, 0],
        [34, -30],
        [44, -40],
        [104, -40],
        [112, -30],
        [112, 0],
      ]) +
      skPoly([
        [72.6, -40],
        [75.4, -40],
        [74, -96],
      ]) +
      [44, 60, 88, 104]
        .map((x) =>
          skPoly([
            [x - 3, 0],
            [x + 3, 0],
            [x + 3, -18],
            [x, -26],
            [x - 3, -18],
          ]),
        )
        .join(''),
    skLancet(-23, -36, 8, 16) +
      skLancet(23, -36, 8, 16) +
      `M-9 -28a9 9 0 1 0 18 0a9 9 0 1 0 -18 0Z` +
      skLancet(-23, -4, 9, 18) +
      skLancet(0, -4, 10, 20) +
      skLancet(23, -4, 9, 18) +
      skRect(-34, -48, 68, 1.6) +
      skRect(-34, -14 - 12, 0, 0) +
      [52, 66, 80, 96].map((x) => skLancet(x, -10, 4, 14)).join(''),
  ],
  arc: () => [
    skRect(-26, -50, 52, 50) + skRect(-28, -56, 56, 6) + skRect(-25, -60, 50, 4),
    skArch(0, 0, 22, 34) + skRect(-26, -44, 52, 1.4) + skRect(-28, -52, 56, 1),
  ],
  churchspire: (o = {}) => {
    const H = o.h || 92;
    return [
      skSym(-H, [
        [0.6, -H],
        [0.6, -H + 6],
        [5, -H * 0.42],
        [8, -H * 0.42],
        [8, 0],
      ]) +
        skRect(8, -H * 0.3, 26, H * 0.3) +
        skPoly([
          [8, -H * 0.3],
          [34, -H * 0.3],
          [21, -H * 0.44],
        ]),
      skLancet(0, -H * 0.24, 4, 12) +
        `M-2.6 ${-H * 0.34}a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0Z` +
        skLancet(16, -4, 4, 12) +
        skLancet(26, -4, 4, 12) +
        skRect(-8, -H * 0.42 + 3, 16, 1),
    ];
  },
  galata: () => [
    skSym(-108, [
      [0.6, -108],
      [0.6, -100],
      [11, -74],
      [12, -72],
      [12, -66],
      [10.5, -66],
      [10.5, -60],
      [13, -58],
      [13, -54],
      [11.5, -54],
      [13, 0],
    ]),
    skArch(-5.5, -61, 2.4, 5) +
      skArch(0, -61, 2.4, 5) +
      skArch(5.5, -61, 2.4, 5) +
      skArch(0, -20, 4, 10) +
      skArch(0, -38, 3, 8) +
      skRect(-12, -56, 24, 1),
  ],
  mosque: (o = {}) => {
    const s = o.min || 4,
      R = o.r || 30;
    let d =
      skRect(-R - 22, -R * 0.55, 2 * R + 44, R * 0.55) + skRect(-R, -R * 0.75, 2 * R, R * 0.21);
    d += skDome(0, -R * 0.74, R * 0.78, R * 0.7, 9);
    d +=
      skDome(-R * 0.86, -R * 0.54, R * 0.42, R * 0.38, 4) +
      skDome(R * 0.86, -R * 0.54, R * 0.42, R * 0.38, 4);
    d += skDome(-R - 13, -R * 0.54, 6, 6, 2) + skDome(R + 13, -R * 0.54, 6, 6, 2);
    const xs =
      s === 6
        ? [-R - 34, R + 34, -R - 20, R + 20, -R - 48, R + 48]
        : s === 2
          ? [-R - 30, R + 30]
          : [-R - 30, R + 30, -R - 44, R + 44];
    xs.forEach((x, i) => (d += skMinaret(x, (i < 2 ? 1.95 : 1.7) * R + 18, 4.4, i < 2 ? 3 : 2)));
    let c = '';
    for (let i = -2; i <= 2; i++) c += skArch(i * R * 0.33, -3, 4, R * 0.28);
    for (let i = -4; i <= 4; i++) c += skArch(i * R * 0.16, -R * 0.8, 1.4, 3.4);
    c += skRect(-R - 22, -R * 0.42, 2 * R + 44, 1.2);
    return [d, c];
  },
  suspension: (o = {}) => {
    const L = o.w || 300,
      T = o.h || 70,
      a = L * 0.18,
      dk = -22,
      xL = -L / 2 + a,
      xR = L / 2 - a,
      sag = dk - 6 - (T - 30) * 0.2;
    let d = skRect(-L / 2, dk - 4, L, 4);
    for (const x of [xL, xR]) d += skRect(x - 3, -T, 6, T);
    const cab = (x0, y0, cx, cy, x1, y1) =>
      `M${skN(x0)} ${skN(y0)}Q${skN(cx)} ${skN(cy)} ${skN(x1)} ${skN(y1)}L${skN(x1)} ${skN(y1 + 1.6)}Q${skN(cx)} ${skN(cy + 1.6)} ${skN(x0)} ${skN(y0 + 1.6)}Z`;
    d += cab(xL, -T + 2, 0, 2 * sag - (-T + 2), xR, -T + 2);
    d +=
      cab(-L / 2, dk - 4, -L / 2 + a * 0.6, dk - 8, xL, -T + 2) +
      cab(xR, -T + 2, L / 2 - a * 0.6, dk - 8, L / 2, dk - 4);
    for (let x = xL + 10; x < xR - 4; x += 12) {
      const t = (x - xL) / (xR - xL),
        y =
          (1 - t) * (1 - t) * (-T + 2) + 2 * t * (1 - t) * (2 * sag - (-T + 2)) + t * t * (-T + 2);
      d += skRect(x - 0.4, y + 1, 0.8, dk - 4 - y - 1);
    }
    let c = skRect(-L / 2, dk - 2.4, L, 1);
    for (const x of [xL, xR]) c += skRect(x - 1.4, -T + 10, 2.8, T - 36);
    return [d, c];
  },
  archbridge: (o = {}) => {
    const L = o.w || 140,
      n = o.n || 5,
      H = 18;
    let c = '';
    const span = L / n;
    for (let i = 0; i < n; i++) c += skArch(-L / 2 + span * (i + 0.5), 0, span * 0.74, H * 0.8);
    return [
      skRect(-L / 2, -H, L, H) + skRect(-L / 2 - 2, -H - 3, L + 4, 3),
      c + skRect(-L / 2, -H + 1, L, 0.9),
    ];
  },
};

// ---------- Drawn landmarks ----------
// Each city's own landmarks are drawn from short recipes in data/landmarks.json, which travel with
// the city's details (spec.d), so a phone only downloads the ones it shows. A recipe is a string of
// one-letter steps, painted in order. Units are strip px, x from the landmark's centre line, y up
// from the ground.
//   Colours  F ink, S shaded ink, L paper (windows, joints), H open air (a gap that is never lit), O white wall with an ink edge, W warm wall, A orange, Y gold,
//            E green, B blue, K black in both themes
//   T dx dy s  move and scale everything after it (T alone resets)
//   Before a shape:  ~ also mirrored,  x n dx  n copies side by side,  + n dy  n copies upward
//   r cx y w h rect        t cx y w h [lean] triangle   z cx y w top h tapered block
//   d cx y w h dome        o cx y w h onion dome        p cx y w h pointed dome
//   c cx cy r [ry] disc    g cx y w h round arch        n cx y w h pointed arch
//   k cx y w h n battlements      h cx y w h [ridge] curved eaves roof      m cx y w h [n] minaret
//   y x y ... polygon      b x y ... smooth closed shape
//   q cx x y ... outline of the right side, top to bottom, mirrored        e the same, smooth
//   i w x y ... line       j w x y ... smooth line
const SKY_TONES = {
  F: 'f',
  S: 's',
  L: 'l',
  H: 'l sk-gap',
  O: 'o',
  W: 'w',
  A: 'a',
  Y: 'y',
  E: 'e',
  B: 'b',
  K: 'k',
};
// A smooth path through points (Catmull-Rom as cubic curves).
function skSmooth(pts, closed) {
  const n = pts.length,
    at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${skN(pts[0][0])} ${skN(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p, a, b, c] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${skN(a[0] + (b[0] - p[0]) / 6)} ${skN(a[1] + (b[1] - p[1]) / 6)} ${skN(b[0] - (c[0] - a[0]) / 6)} ${skN(b[1] - (c[1] - a[1]) / 6)} ${skN(b[0])} ${skN(b[1])}`;
  }
  return closed ? d + 'Z' : d;
}
// All closed shapes run the same way round, so overlapping ones in one path never cancel out.
const skWound = (pts) => {
  let a = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  });
  return a < 0 ? pts.slice().reverse() : pts;
};
const SKY_SHAPES = {
  r: (x, y, w, h) => skRect(x - w / 2, -y - h, w, h),
  t: (x, y, w, h, lean = 0) =>
    skPoly([
      [x - w / 2, -y],
      [x + lean, -y - h],
      [x + w / 2, -y],
    ]),
  z: (x, y, w, u, h) =>
    skPoly([
      [x - w / 2, -y],
      [x - u / 2, -y - h],
      [x + u / 2, -y - h],
      [x + w / 2, -y],
    ]),
  d: (x, y, w, h) => skDome(x, -y, w / 2, h),
  o: (x, y, w, h) =>
    `M${skN(x - w * 0.36)} ${skN(-y)}C${skN(x - w * 0.72)} ${skN(-y - h * 0.36)} ${skN(x - w * 0.3)} ${skN(-y - h * 0.62)} ${skN(x)} ${skN(-y - h)}C${skN(x + w * 0.3)} ${skN(-y - h * 0.62)} ${skN(x + w * 0.72)} ${skN(-y - h * 0.36)} ${skN(x + w * 0.36)} ${skN(-y)}Z`,
  p: (x, y, w, h) =>
    `M${skN(x - w / 2)} ${skN(-y)}C${skN(x - w * 0.54)} ${skN(-y - h * 0.5)} ${skN(x - w * 0.24)} ${skN(-y - h * 0.78)} ${skN(x)} ${skN(-y - h)}C${skN(x + w * 0.24)} ${skN(-y - h * 0.78)} ${skN(x + w * 0.54)} ${skN(-y - h * 0.5)} ${skN(x + w / 2)} ${skN(-y)}Z`,
  c: (x, y, r, q = r) =>
    `M${skN(x - r)} ${skN(-y)}a${skN(r)} ${skN(q)} 0 1 1 ${skN(2 * r)} 0a${skN(r)} ${skN(q)} 0 1 1 ${skN(-2 * r)} 0Z`,
  g: (x, y, w, h) => skArch(x, -y, w, Math.max(h, w / 2)),
  n: (x, y, w, h) => skLancet(x, -y, w, h),
  k: (x, y, w, h, n) => {
    const s = w / (n * 2 - 1);
    let d = '';
    for (let i = 0; i < n; i++) d += skRect(x - w / 2 + 2 * i * s, -y - h, s, h + 0.4);
    return d;
  },
  h: (x, y, w, h, ridge = 0.5) => {
    const a = w / 2,
      u = (w * ridge) / 2;
    return `M${skN(x - a)} ${skN(-y - h * 0.22)}Q${skN(x - u - (a - u) * 0.35)} ${skN(-y - h * 0.3)} ${skN(x - u)} ${skN(-y - h)}H${skN(x + u)}Q${skN(x + u + (a - u) * 0.35)} ${skN(-y - h * 0.3)} ${skN(x + a)} ${skN(-y - h * 0.22)}Q${skN(x + a * 0.86)} ${skN(-y)} ${skN(x + a * 0.7)} ${skN(-y)}H${skN(x - a * 0.7)}Q${skN(x - a * 0.86)} ${skN(-y)} ${skN(x - a)} ${skN(-y - h * 0.22)}Z`;
  },
  m: (x, y, w, h, n = 2) => skShift(skMinaret(0, h, w, n), x, -y),
};
// Steps that take a run of points rather than a centre and a size.
const SKY_RUNS = {
  y: (p) => skPoly(skWound(p)),
  b: (p) => skSmooth(skWound(p), true),
  i: (p) => 'M' + p.map((v) => `${skN(v[0])} ${skN(v[1])}`).join('L'),
  j: (p) => skSmooth(p, false),
};
// Reads a recipe. Returns { svg, top, half }: the drawing, its height and its half width.
const skDrawn = {};
function skDraw(recipe) {
  if (skDrawn[recipe]) return skDrawn[recipe];
  let tone = 'f',
    out = '',
    open = '',
    openTone = '',
    top = 0,
    half = 0,
    T = [0, 0, 1],
    mirror = false,
    nx = [1, 0],
    ny = [1, 0],
    lit = '';
  // In the evening more than half of its windows are lit (.sk-night in src/night.css). A window is an
  // arch in paper colour, or a small upright block of it that comes in a row.
  // A big piece in paper colour is a white wall or snow, not glass: in the evening it takes the dusk (.sk-th).
  const lamp = skRand(recipe),
    isWall = (k, size) =>
      tone === 'l' && size > (k === 'g' || k === 'n' ? 520 : 130) && !(k === 'c' && size > 1900),
    isWindow = (k, w, h) =>
      tone === 'l' &&
      w <= 14 &&
      h <= 26 &&
      (k === 'g' || k === 'n' || (k === 'r' && nx[0] * ny[0] > 1 && w >= 1.2 && h >= w * 0.7));
  const flush = () => {
    if (open) out += `<path class="sk-t${openTone}" d="${open}"/>`;
    if (lit) out += `<path class="sk-night sk-lit" d="${lit}"/>`;
    open = lit = '';
  };
  const seen = (x, y) => {
    top = Math.max(top, y);
    half = Math.max(half, Math.abs(x));
  };
  for (const [, k, args] of recipe.matchAll(/([a-zA-Z~+])([^a-zA-Z~+]*)/g)) {
    const a = args.trim() ? args.trim().split(/\s+/).map(Number) : [];
    if (SKY_TONES[k]) tone = SKY_TONES[k];
    else if (k === 'T') T = a.length ? [a[0], a[1], a[2] ?? 1] : [0, 0, 1];
    else if (k === '~') mirror = true;
    else if (k === 'x') nx = a;
    else if (k === '+') ny = a;
    else {
      const [tx, ty, s] = T,
        line = k === 'i' || k === 'j',
        run = line || k === 'y' || k === 'b' || k === 'q' || k === 'e';
      for (let v = 0; v < ny[0]; v++)
        for (let u = 0; u < nx[0]; u++)
          for (const side of mirror ? [1, -1] : [1]) {
            const ox = (u - (nx[0] - 1) / 2) * nx[1],
              oy = v * ny[1];
            const X = (x) => tx + s * side * (x + ox),
              Y = (y) => ty + s * (y + oy);
            let d,
              w,
              size = 0;
            if (run) {
              const sym = k === 'q' || k === 'e',
                from = line || sym ? 1 : 0;
              let pts = [];
              for (let i = from; i + 1 < a.length; i += 2) pts.push([a[i], a[i + 1]]);
              if (sym)
                pts = [...pts, ...pts.map(([x, y]) => [-x, y]).reverse()].map(([x, y]) => [
                  x + a[0],
                  y,
                ]);
              pts = pts.map(([x, y]) => [X(x), Y(y)]);
              pts.forEach((p) => seen(p[0], p[1]));
              pts = pts.map(([x, y]) => [x, -y]);
              if (!line)
                size = Math.abs(
                  pts.reduce((sum, [x, y], i) => {
                    const [x2, y2] = pts[(i + 1) % pts.length];
                    return sum + (x * y2 - x2 * y) / 2;
                  }, 0),
                );
              d = SKY_RUNS[k === 'q' ? 'y' : k === 'e' ? 'b' : k](pts);
              w = line ? a[0] * s : 0;
            } else {
              const b = a.slice();
              b[0] = X(a[0]);
              b[1] = Y(a[1]);
              // Counts (battlements, balconies) and the ridge share stay as written.
              const fixed = k === 'k' || k === 'h' || k === 'm' ? 4 : 9;
              for (let i = 2; i < b.length; i++) if (i < fixed) b[i] = a[i] * s;
              if (k === 't' && b[4]) b[4] *= side;
              d = SKY_SHAPES[k](...b);
              size =
                k === 'c' ? 3 * b[2] * (b[3] ?? b[2]) : k === 't' ? (b[2] * b[3]) / 2 : b[2] * b[3];
              if (k === 'c') seen(Math.abs(b[0]) + b[2], b[1] + (b[3] ?? b[2]));
              else seen(Math.abs(b[0]) + b[2] / 2, b[1] + (k === 'z' ? b[4] : b[3]));
            }
            if (line) {
              flush();
              out += `<path class="sk-t${tone} sk-ln" stroke-width="${skN(w)}" d="${d}"/>`;
            } else {
              const ink = isWall(k, size) ? 'l sk-th' : tone;
              if (openTone !== ink) flush();
              openTone = ink;
              open += d;
              if (isWindow(k, a[2] * s, a[3] * s) && lamp() < 0.62) lit += d;
            }
          }
      mirror = false;
      nx = [1, 0];
      ny = [1, 0];
    }
  }
  flush();
  return (skDrawn[recipe] = { svg: out, top, half });
}

// ---------- Land ----------
// Land is a height field (one number per 4 px). Kinds, as [kind, x 0..1, height, width, layer]:
//   alps (a range of sharp peaks), hills (soft), cone (a volcano with a snow cap), mesa, dunes,
//   loaf (a rounded rock), karst (steep rounded towers), cliff (a headland falling to the right).
// Layer 0 is the farthest (palest), 1 the middle distance, 2 the ground the town is built on.
const SKY_STEP = 4,
  SKY_NF = SKY_W / SKY_STEP + 1;
function skAddLand(f, k, x, h, w, rnd) {
  const X = x * SKY_W,
    half = w / 2;
  const put = (i, v) => (f[i] = Math.max(f[i], v));
  const each = (fn) => {
    for (let i = 0; i < SKY_NF; i++) {
      const dx = i * SKY_STEP - X;
      if (Math.abs(dx) <= half) put(i, fn(dx));
    }
  };
  if (k === 'alps') {
    const n = Math.max(2, Math.round(w / 150));
    const peaks = [];
    for (let j = 0; j < n; j++)
      peaks.push([
        X - half + (w * (j + 0.3 + rnd() * 0.4)) / n,
        j === Math.floor(n / 2) ? h : h * (0.5 + rnd() * 0.38),
      ]);
    for (const [px, ph] of peaks) {
      const sl = 0.9 + rnd() * 0.5,
        sr = 0.9 + rnd() * 0.5;
      for (let i = 0; i < SKY_NF; i++) {
        const dx = i * SKY_STEP - px,
          v = ph - Math.abs(dx) * (dx < 0 ? sl : sr) * 0.95;
        if (v > 0 && Math.abs(i * SKY_STEP - X) <= half) put(i, v + (rnd() - 0.5) * 3);
      }
    }
  } else if (k === 'horn')
    each(
      (dx) =>
        h *
        Math.pow(Math.max(0, 1 - Math.abs(dx) / half), dx < 0 ? 1.25 : 0.9) *
        (1 + 0.03 * Math.sin(dx / 5)),
    );
  else if (k === 'cone')
    each((dx) => Math.min(h * 0.97, h * Math.pow(1 - Math.abs(dx) / half, 1.7)));
  else if (k === 'mesa')
    each((dx) => {
      // A butte: sheer walls standing on a skirt of fallen rock.
      const t = 1 - Math.abs(dx) / half;
      return t > 0.22 ? h * (0.97 + 0.03 * Math.sin(dx / 7)) : h * 0.36 * Math.pow(t / 0.22, 0.8);
    });
  else if (k === 'dunes')
    each((dx) => h * Math.pow(Math.sin((Math.PI * (dx + half)) / w), 1.4) * (dx < 0 ? 1 : 0.85));
  else if (k === 'loaf')
    each((dx) => h * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(dx) / half, 6)), 0.5));
  else if (k === 'karst') {
    const n = Math.max(2, Math.round(w / 34));
    for (let j = 0; j < n; j++) {
      const px = X - half + (w * (j + 0.5)) / n + (rnd() - 0.5) * 10,
        ph = h * (0.45 + rnd() * 0.55),
        pw = 14 + rnd() * 12;
      for (let i = 0; i < SKY_NF; i++) {
        const dx = (i * SKY_STEP - px) / pw;
        if (Math.abs(dx) < 1) put(i, ph * Math.pow(1 - dx * dx, 0.35));
      }
    }
  } else if (k === 'cliff')
    each((dx) =>
      dx < half * 0.55
        ? h * Math.min(1, (dx + half) / (half * 0.5)) * (0.92 + 0.08 * Math.sin(dx / 9))
        : h * Math.max(0, 1 - (dx - half * 0.55) / (half * 0.45)) ** 0.4,
    );
  else each((dx) => (h * (Math.cos((Math.PI * dx) / half) + 1)) / 2);
}
function skFieldPath(f, base = SKY_G) {
  let d = '',
    on = false;
  for (let i = 0; i < SKY_NF; i++) {
    const x = i * SKY_STEP;
    if (f[i] > 0.4) {
      if (!on) d += `M${x} ${base}`;
      d += `L${x} ${skN(base - f[i])}`;
      on = true;
    } else if (on) {
      d += `L${x} ${base}Z`;
      on = false;
    }
  }
  return on ? d + `L${SKY_W} ${base}Z` : d;
}
// Snow caps: the top of each cone, cut out just inside its outline with a ragged lower edge.
function skSnow(k, x, h, w, rnd) {
  if (k !== 'cone') return '';
  const X = x * SKY_W,
    half = w / 2,
    top = SKY_G - h * 0.97,
    line = SKY_G - h * 0.72;
  const xAt = (y) => half * (1 - Math.pow((SKY_G - y) / h, 1 / 1.7));
  const inset = 2.6;
  let d = `M${skN(X - xAt(top) + inset)} ${skN(top + inset)}L${skN(X + xAt(top) - inset)} ${skN(top + inset)}`;
  for (let y = top + 6; y < line; y += 6) d += `L${skN(X + xAt(y) - inset)} ${skN(y)}`;
  const xr = xAt(line) - inset,
    teeth = 9;
  for (let j = 0; j <= teeth; j++)
    d += `L${skN(X + xr - (2 * xr * j) / teeth)} ${skN(line - (j % 2 ? 7 + rnd() * 9 : rnd() * 2))}`;
  for (let y = line - 6; y > top + 6; y -= 6) d += `L${skN(X - xAt(y) + inset)} ${skN(y)}`;
  return d + 'Z';
}

// ---------- Everyday buildings ----------
// Styles: metro, city, old (gabled Europe), mansard (Paris), alpine, town, med (flat white),
// asia (tiled eaves), none. Returns [solid, cut]. ground(x) is the height of the land under x.
const SKY_STYLE = {
  metro: [16, 44, 40, 150],
  city: [16, 40, 26, 84],
  old: [12, 24, 26, 50],
  mansard: [22, 44, 38, 52],
  alpine: [14, 22, 20, 34],
  town: [12, 22, 15, 30],
  med: [14, 28, 14, 32],
  asia: [18, 34, 18, 36],
  gable: [11, 18, 30, 50],
};
function skBuildings(style, rnd, keep, ground, scale = 1) {
  let d = '',
    c = '',
    x = -10;
  const P = SKY_STYLE[style];
  if (!P) return ['', ''];
  const [w0, w1, h0, h1] = P;
  const tall = style === 'metro' || style === 'city';
  const spread = style === 'town' || style === 'alpine';
  while (x < SKY_W + 10) {
    const w = w0 + rnd() * (w1 - w0);
    const cx = x + w / 2;
    const k = keep(cx);
    if (k < 0.05) {
      x += w * 0.6;
      continue;
    }
    if (spread && rnd() > k + 0.15) {
      x += w * 0.7;
      continue;
    }
    const g = SKY_G - Math.min(ground(x + 2), ground(x + w - 2));
    const h = (h0 + Math.pow(rnd(), 1.5) * (h1 - h0)) * (tall ? k : 0.75 + k * 0.25) * scale;
    const top = g - h,
      bot = SKY_G;
    if (tall) {
      const r = rnd();
      if (r < 0.16 && h > 80) {
        d +=
          skRect(x, top + 16, w, bot - top - 16) +
          skRect(x + w * 0.18, top, w * 0.64, 17) +
          (rnd() < 0.5 ? skRect(x + w / 2 - 0.6, top - 14, 1.2, 15) : '');
      } else if (r < 0.26)
        d += skPoly([
          [x, bot],
          [x, top + w * 0.35],
          [x + w, top],
          [x + w, bot],
        ]);
      else if (r < 0.32 && h > 70)
        d +=
          skRect(x, top, w, bot - top) +
          skPoly([
            [x + w * 0.25, top],
            [x + w / 2, top - w * 0.5],
            [x + w * 0.75, top],
          ]);
      else if (r < 0.4)
        d += skRect(x, top, w, bot - top) + skRect(x + w * 0.2, top - 5, w * 0.3, 6);
      else d += skRect(x, top, w, bot - top);
      // Two-lane cut down the middle of some towers; window rows in others.
      const q = rnd();
      if (h > 60 && q < 0.3) c += skRect(x + w / 2 - 0.7, top + 8, 1.4, h - 16);
      else if (h > 40 && q < 0.42)
        for (let y = top + 8; y < g - 8; y += 9) c += skRect(x + 3, y, w - 6, 1);
      x += w + (rnd() < 0.3 ? 2 + rnd() * 6 : 0);
    } else if (style === 'mansard') {
      d += skPoly([
        [x, bot],
        [x, top + 10],
        [x + 5, top],
        [x + w - 5, top],
        [x + w, top + 10],
        [x + w, bot],
      ]);
      for (let cc = x + 6; cc < x + w - 6; cc += 10 + rnd() * 8) d += skRect(cc, top - 5, 3, 6);
      for (let cc = x + 6; cc < x + w - 7; cc += 7.5) c += skRect(cc, top + 3.5, 2.2, 4.5);
      for (let y = top + 16; y < g - 6; y += 9)
        for (let cc = x + 6; cc < x + w - 7; cc += 7.5) c += skRect(cc, y, 2.2, 4.5);
      x += w;
    } else if (style === 'old' || style === 'alpine' || style === 'town') {
      const roof = style === 'alpine' ? w * 0.34 : w * (0.45 + rnd() * 0.3);
      if (style === 'alpine' || rnd() < 0.55)
        d += skPoly([
          [x, bot],
          [x, top],
          [x - 2, top],
          [x + w / 2, top - roof],
          [x + w + 2, top],
          [x + w, top],
          [x + w, bot],
        ]);
      else
        d += skPoly([
          [x, bot],
          [x, top],
          [x + 3, top - roof * 0.6],
          [x + w - 3, top - roof * 0.6],
          [x + w, top],
          [x + w, bot],
        ]);
      c += skRect(x + w / 2 - 1.6, top + 4, 3.2, 4.2);
      if (h > 26) c += skRect(x + w / 2 - 1.6, top + 13, 3.2, 4.2);
      x += w + (style === 'old' ? 0.8 : 3 + rnd() * 8);
      if (style !== 'old' && rnd() < 0.35) {
        const r = 6 + rnd() * 5,
          tg = SKY_G - ground(x + r);
        d +=
          `M${skN(x)} ${skN(tg - r * 1.4)}a${skN(r)} ${skN(r * 1.15)} 0 1 0 ${skN(2 * r)} 0a${skN(r)} ${skN(r * 1.15)} 0 1 0 ${skN(-2 * r)} 0Z` +
          skRect(x + r - 0.8, tg - r * 0.6, 1.6, r * 0.6 + SKY_G - tg);
        x += 2 * r + 3;
      }
    } else if (style === 'gable') {
      // Narrow canal houses: stepped, bell or plain pointed gables.
      const r = rnd(),
        gh = w * 0.7;
      if (r < 0.4)
        d += skPoly([
          [x, bot],
          [x, top],
          [x + w * 0.15, top],
          [x + w * 0.15, top - gh * 0.33],
          [x + w * 0.3, top - gh * 0.33],
          [x + w * 0.3, top - gh * 0.66],
          [x + w * 0.42, top - gh * 0.66],
          [x + w * 0.42, top - gh],
          [x + w * 0.58, top - gh],
          [x + w * 0.58, top - gh * 0.66],
          [x + w * 0.7, top - gh * 0.66],
          [x + w * 0.7, top - gh * 0.33],
          [x + w * 0.85, top - gh * 0.33],
          [x + w * 0.85, top],
          [x + w, top],
          [x + w, bot],
        ]);
      else if (r < 0.7)
        d +=
          skRect(x, top, w, bot - top) +
          `M${skN(x + 1)} ${skN(top)}Q${skN(x + w * 0.2)} ${skN(top - gh * 0.3)} ${skN(x + w * 0.3)} ${skN(top - gh * 0.75)}H${skN(x + w * 0.7)}Q${skN(x + w * 0.8)} ${skN(top - gh * 0.3)} ${skN(x + w - 1)} ${skN(top)}Z` +
          skRect(x + w * 0.35, top - gh * 0.95, w * 0.3, gh * 0.22);
      else
        d += skPoly([
          [x, bot],
          [x, top],
          [x + w / 2, top - gh],
          [x + w, top],
          [x + w, bot],
        ]);
      for (let y = top + 3; y < g - 6; y += 9)
        c += skRect(x + w * 0.2, y, w * 0.22, 5) + skRect(x + w * 0.58, y, w * 0.22, 5);
      x += w + 0.5;
    } else if (style === 'med') {
      d += skRect(x, top, w, bot - top);
      if (rnd() < 0.15) d += skDome(x + w / 2, top, w * 0.3, w * 0.3, 2);
      c += skRect(x + 4, top + 5, 3, 4.5);
      if (w > 20) c += skRect(x + w - 8, top + 5, 3, 4.5);
      x += w + (rnd() < 0.4 ? 2 : 0);
    } else if (style === 'asia') {
      d +=
        skRect(x + 2, top + 5, w - 4, bot - top - 5) +
        `M${skN(x - 3)} ${skN(top + 3)}Q${skN(x + 3)} ${skN(top + 6)} ${skN(x + 6)} ${skN(top)}L${skN(x + w - 6)} ${skN(top)}Q${skN(x + w - 3)} ${skN(top + 6)} ${skN(x + w + 3)} ${skN(top + 3)}L${skN(x + w)} ${skN(top + 7)}L${skN(x)} ${skN(top + 7)}Z`;
      c += skRect(x + 4, top + 10, w - 8, 1.1);
      x += w + 4 + rnd() * 6;
    }
  }
  return [d, c];
}

// The highest point of a path we drew (smallest y), from its absolute commands.
function skTop(d) {
  let top = 0;
  d.replace(/([MLQCHVA])([^MLQCHVAZa-z]*)/g, (m, c, a) => {
    const n = a.trim()
      ? a
          .trim()
          .split(/[\s,]+/)
          .map(Number)
      : [];
    if (c === 'H') return m;
    if (c === 'V') top = Math.min(top, n[0]);
    else if (c === 'A') top = Math.min(top, n[6]);
    else for (let i = 1; i < n.length; i += 2) top = Math.min(top, n[i]);
    return m;
  });
  return top;
}

// ---------- The whole strip ----------
function skRand(seed) {
  let a = 7;
  for (const ch of String(seed)) a = (Math.imul(a ^ ch.charCodeAt(0), 2654435761) + 1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const skMask = (id, cut) =>
  cut
    ? `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${SKY_W}" height="${SKY_H}"><rect width="${SKY_W}" height="${SKY_H}" fill="#fff"/><path d="${cut}" fill="#000"/></mask>`
    : '';

// spec: { b: building style, l: [[kind, x, h, w, layer?], ...] land, m: [[mark, x, scale, 'a'|{opts}], ...],
//         d: { name: recipe } the city's own drawn landmarks (added by the build), named in m,
//         w: [[x0, x1], ...] water, sun: x (0..1, or -1 for none), bh: building height scale }
// se: what the month looks like there (citySeason in src/seasons.js); without it, the plain drawing.
// part: [from, to] draws only that stretch of the strip as a town of its own, low at both ends, with
// no sky, sun, water or road: what a trip's poster stands on its hills (src/poster.js).
// A mark has to stand whole in the part, unless it is wider than the part itself.
const skWhole = (spec, k, x, s, [a, b]) => {
  const half = Math.min((b - a) / 2, (spec.d?.[k] ? skDraw(spec.d[k]).half : 26) * s) * 0.94;
  return x * SKY_W - half >= a - 1 && x * SKY_W + half <= b + 1;
};
let skSeq = 0;
function skylineSvg(id, spec, title = '', se = null, part = null) {
  const rnd = skRand(id);
  const uid = 'sk' + skSeq++;
  const water = part ? [] : spec.w || [];
  const ends = (x, t) => Math.max(0, Math.min(1, (x - part[0]) / t, (part[1] - x) / t));
  const inWater = (x) =>
    part
      ? x < part[0] + 12 || x > part[1] - 12
      : water.some(([a, b]) => x > a * SKY_W - 4 && x < b * SKY_W + 4);
  const fields = [0, 1, 2].map(() => new Float32Array(SKY_NF));
  let snow = '';
  for (let [k, x, h, w, layer] of spec.l || []) {
    const L = layer ?? (k === 'cone' || h >= 110 ? 0 : 1);
    // A part keeps the mountains behind the city in sight: they close up behind its landmarks.
    // One that carries a landmark (Seoul's tower) stays under it.
    const carries = (spec.m || []).some(([, at, , o]) => o?.y < 0 && Math.abs(at - x) < 0.06);
    if (part && L < 2 && !carries) {
      const mid = (part[0] + part[1]) / 2;
      x =
        (mid + Math.max(-1, Math.min(1, (x * SKY_W - mid) / 500)) * (mid - part[0]) * 0.4) / SKY_W;
      w = Math.min(w, (part[1] - part[0]) * 1.1);
      h = Math.min(h, (part[1] - part[0]) * 0.6);
    }
    skAddLand(fields[L], k, x, h, w, rnd);
    if (L < 2) snow += skSnow(k, x, h, w, rnd);
  }
  if (part)
    for (const f of fields)
      for (let i = 0; i < SKY_NF; i++) {
        const t = ends(i * SKY_STEP, (part[1] - part[0]) * 0.2);
        f[i] *= t * t * (3 - 2 * t);
      }
  // With a month, the mountain's snow comes down as far as it does that month.
  if (se) snow = '';
  const ground = (x) => fields[2][Math.max(0, Math.min(SKY_NF - 1, Math.round(x / SKY_STEP)))];
  const marks = (spec.m || [])
    .filter(
      ([k, x, s = 1]) =>
        (!se || skStands(k, se)) &&
        !(part && k === 'northernlights') &&
        (!part || skWhole(spec, k, x, s, part)),
    )
    .map(([k, x, s = 1, o]) => ({
      k,
      x: x * SKY_W,
      s,
      o: o && typeof o === 'object' ? o : {},
      acc: o === 'a' || !!(o && o.a),
      own: spec.d?.[k] ? skDraw(spec.d[k]) : null,
    }));
  // Trees that are a city's own mark, drawn as they are that month.
  if (se)
    marks.living = (spec.m || [])
      .filter(([k, x]) => skByMonth(k, se) && (!part || ends(x * SKY_W, 30) === 1))
      .map(([, x, s = 1]) => ({ x: x * SKY_W, s }));
  marks.part = part;
  const keep = (x) => {
    if (inWater(x)) return 0;
    let v = 1;
    for (const m of marks) {
      const dd = Math.abs(x - m.x) / (m.own ? Math.max(20, m.own.half * m.s * 0.62) : 36 * m.s);
      v = Math.min(v, 0.3 + Math.min(0.7, dd * dd * 0.22));
    }
    return (
      v *
      (part
        ? 0.2 + 0.8 * ends(x, (part[1] - part[0]) * 0.34)
        : Math.min(1, 0.5 + Math.min(x, SKY_W - x) / 200))
    );
  };
  const b = spec.b || 'none';
  const tall = b === 'metro' || b === 'city';
  // Tall cities get a paler back row of towers behind the main one.
  // Towers duck where far land is high, so mountains behind a city still read.
  const farH = (x) =>
    Math.max(
      fields[0][Math.round(Math.max(0, Math.min(SKY_W, x)) / SKY_STEP)],
      fields[1][Math.round(Math.max(0, Math.min(SKY_W, x)) / SKY_STEP)],
    );
  const duck = (x) => 1 - 0.75 * Math.min(1, Math.max(0, farH(x) - 40) / 90);
  const back = tall
    ? skBuildings(
        b,
        skRand(id + 'b'),
        (x) =>
          inWater(x)
            ? 0
            : (part
                ? ends(x, (part[1] - part[0]) * 0.4)
                : Math.min(1, 0.5 + Math.min(x, SKY_W - x) / 300)) * duck(x),
        ground,
        1.05,
      )
    : ['', ''];
  const keepMid = tall ? (x) => keep(x) * (0.4 + 0.6 * duck(x)) : keep;
  const mid = skBuildings(b, rnd, keepMid, ground, spec.bh || 1);
  let front = '',
    own = '',
    acc = '',
    cut = '';
  for (const m of marks) {
    if (m.own) {
      // A city's own landmark: placed at the size it was drawn, kept out of the cropped top band.
      // g: 1 stands it on the road, in front of the hill behind it.
      const base = SKY_G - (m.o.g ? 0 : ground(m.x)) + (m.o.y || 0),
        sc = Math.min(m.s, (base - 54) / Math.max(1, m.own.top));
      own += `<g transform="translate(${skN(m.x)} ${skN(base)}) scale(${skN(sc * 100) / 100})">${m.own.svg}</g>`;
      continue;
    }
    const f = SKY_MARKS[m.k];
    if (!f) continue;
    const [s, c] = f(m.o);
    // Landmarks are drawn a size up from their recipe, but not into the top band of sky that wide
    // screens crop off.
    const base = SKY_G - ground(m.x) + (m.o.y || 0);
    const sc = Math.min(m.s * 1.25, Math.max(m.s, (base - 46) / Math.max(1, -skTop(s))));
    const tf = `translate(${skN(m.x)} ${skN(base)}) scale(${skN(sc * 100) / 100})`;
    const el = `<path transform="${tf}" d="${s}"/>`;
    if (m.acc) acc += el;
    else front += el;
    if (c) cut += `<path transform="${tf}" d="${c}"/>`;
  }
  let wat = '';
  for (const [a, bb] of water) {
    const x0 = a * SKY_W,
      x1 = bb * SKY_W;
    for (let i = 0; i < 4; i++) {
      const y = SKY_G - 3.5 - i * 5.5,
        inset = 6 + i * 16 + rnd() * 12;
      if (x1 - x0 > 2 * inset + 8) wat += skRect(x0 + inset, y, x1 - x0 - 2 * inset, 1.5);
    }
  }
  const night = se && (se.light === 'polar' || se.light === 'short');
  // The sun sits in open sky: away from tall landmarks, inside the part a phone shows.
  const landAt = (x) => Math.max(farH(x - 28), farH(x), farH(x + 28));
  let sx = null;
  const bright = se && (se.light === 'long' || se.light === 'midnight');
  if (spec.sun !== -1 || bright) {
    if (spec.sun != null && spec.sun !== -1) sx = spec.sun * SKY_W;
    else {
      let best = -Infinity;
      for (let i = 0; i < 12; i++) {
        const x = (0.2 + rnd() * 0.6) * SKY_W;
        let gap = Math.min(...marks.map((m) => Math.abs(m.x - x) / Math.max(0.5, m.s)), 999);
        // A low sun looks for a dip between the mountains first.
        if (bright) gap -= 3 * landAt(x);
        if (gap > best) ((best = gap), (sx = x));
      }
    }
  }
  let sunCut = '';
  // High summer in the far north: the sun hangs low over the town and hardly sets.
  const low = se && (se.light === 'long' || se.light === 'midnight' || se.light === 'short'),
    // Low, but never behind the hills.
    sy = low ? Math.max(96, Math.min(168, SKY_G - landAt(sx ?? 0) - 26)) : 124,
    sr = se?.heat ? 38 : 30;
  for (const [y, h] of [
    [8, 2.2],
    [15, 2.8],
    [23, 3.4],
  ])
    sunCut += skRect(sx - 40, sy + y, 80, h);
  let sun =
    sx === null || se?.light === 'polar'
      ? ''
      : `<mask id="${uid}s" maskUnits="userSpaceOnUse" x="0" y="0" width="${SKY_W}" height="${SKY_H}"><rect width="${SKY_W}" height="${SKY_H}" fill="#fff"/><path d="${sunCut}"/></mask><circle class="sk-sun${bright ? ' sk-up' : ''}" cx="${skN(sx)}" cy="${sy}" r="${sr}" mask="url(#${uid}s)"/>`;
  let dash = '';
  for (let x = 8; x < SKY_W; x += 30) dash += skRect(x, SKY_G + 8.2, 15, 1.8);
  const frontCut = cut
    ? `<mask id="${uid}f" maskUnits="userSpaceOnUse" x="0" y="0" width="${SKY_W}" height="${SKY_H}"><rect width="${SKY_W}" height="${SKY_H}" fill="#fff"/><g fill="#000">${cut}</g></mask>`
    : '';
  // Everything the month adds, each in its place between the layers.
  const on = se
      ? skSeason(id, se, { fields, marks, inWater, ground, sx: sx ?? SKY_W / 2, sy, sr })
      : { sky: '', caps: '', trees: '', verge: '', falls: '' },
    // Snow on the roofs: the same outline in white behind, the building set down a little.
    white = (d, mask) =>
      se?.snow && d ? `<path class="sk-snow" d="${d}"${mask ? ` mask="url(#${mask})"` : ''}/>` : '',
    down = se?.snow ? ` transform="translate(0 ${se.snow === 2 ? 6 : 3})"` : '',
    // Lamps lit in the windows while the days are short.
    // In dark mode most of them are lit every month.
    lamps = (d) =>
      !d
        ? ''
        : night
          ? `<path class="sk-lamps" d="${d}"/>`
          : `<path class="sk-lamps sk-night" d="${skLit(d, skRand(id + 'lit'))}"/>`;
  const midD = skFieldPath(fields[2]) + mid[0];
  const eve = part
    ? { sky: '', street: '' }
    : skEvening(id, se, { marks, inWater, bright, sx, sy });
  if (part) ((on.sky = on.clouds = on.falls = dash = ''), (sun = ''));
  return (
    `<svg class="skyline${se?.snow === 2 ? ' sk-deep' : ''}" viewBox="0 0 ${SKY_W} ${SKY_H}" preserveAspectRatio="xMidYMax slice" role="img" aria-label="${title}">` +
    `<g class="sk-eve">${eve.sky}</g>` +
    on.sky +
    sun +
    (on.clouds || '') +
    skMask(uid + 'n', snow) +
    `<path class="sk-l0" d="${skFieldPath(fields[0])}"${snow ? ` mask="url(#${uid}n)"` : ''}/>` +
    `<path class="sk-l1" d="${skFieldPath(fields[1])}"/>` +
    on.caps +
    (wat ? `<path class="sk-water" d="${wat}"/>` : '') +
    skMask(uid + 'b', back[1]) +
    (back[0]
      ? white(back[0]) +
        `<g${down}>${lamps(back[1])}<path class="sk-back" d="${back[0]}" mask="url(#${uid}b)"/></g>`
      : '') +
    skMask(uid + 'm', mid[1]) +
    white(midD) +
    `<g${down}>${lamps(mid[1])}<path class="sk-mid" d="${midD}"${mid[1] ? ` mask="url(#${uid}m)"` : ''}/></g>` +
    on.trees +
    eve.street +
    frontCut +
    `<g${cut ? ` mask="url(#${uid}f)"` : ''}><g class="sk-front">${front}</g>${acc ? `<g class="sk-acc">${acc}</g>` : ''}</g>` +
    (own
      ? (se?.snow ? `<g class="sk-own sk-iced">${own}</g>` : '') +
        `<g class="sk-own"${se?.snow ? ` transform="translate(0 ${se.snow === 2 ? 3.4 : 2})"` : ''}>${own}</g>`
      : '') +
    on.verge +
    (part
      ? ''
      : `<path class="sk-road" d="M0 ${SKY_G}h${SKY_W}v7.6H0ZM0 ${SKY_G + 11.6}h${SKY_W}v7.6H0Z"/><path class="sk-line" d="${dash}"/>`) +
    on.falls +
    `</svg>`
  );
}

// ---------- The evening ----------
// The same street after sunset, for dark mode: the last light in flat bands over the roofs, stars and
// a moon, windows and street lamps lit. All of it is in every drawing and only shows in the dark
// (.sk-night in src/night.css), so nothing is drawn again when the phone changes over.
// Two windows in three.
const skLit = (d, rnd) =>
  d
    .split(/(?=M)/)
    .filter(() => rnd() < 0.66)
    .join('');
const skStar = (x, y, r) =>
  `M${skN(x)} ${skN(y - 2 * r)}L${skN(x + r * 0.5)} ${skN(y - r * 0.5)}L${skN(x + 2 * r)} ${skN(y)}L${skN(x + r * 0.5)} ${skN(y + r * 0.5)}L${skN(x)} ${skN(y + 2 * r)}L${skN(x - r * 0.5)} ${skN(y + r * 0.5)}L${skN(x - 2 * r)} ${skN(y)}L${skN(x - r * 0.5)} ${skN(y - r * 0.5)}Z`;
function skEvening(id, se, { marks, inWater, bright, sx, sy }) {
  const rnd = skRand(id + 'evening');
  let sky = '',
    street = '';
  // The glow, a band at a time, each a little closer to the ground.
  for (const [n, y] of [118, 156, 190, 220].entries()) {
    const a = 5 + rnd() * 6,
      b = rnd() < 0.5 ? a : -a;
    sky += `<path class="sk-night sk-dusk${n}" d="M0 ${y}C200 ${skN(y - b)} 400 ${skN(y - b)} 600 ${y}S1000 ${skN(y + b)} 1200 ${y}V${SKY_G}H0Z"/>`;
  }
  // Stars, unless it is raining or snowing, the night is white, or the month has drawn its own.
  if (!bright && !se?.falls && !['polar', 'short'].includes(se?.light)) {
    let d = '';
    for (let i = 0; i < 24; i++) {
      const x = ((i + rnd()) / 24) * SKY_W,
        y = 62 + rnd() * 78;
      if (sx === null || Math.abs(x - sx) > 48) d += skStar(x, y, 0.8 + rnd() * 1.3);
    }
    sky += `<path class="sk-night sk-star" d="${d}"/>`;
  }
  // The young moon of an evening, where the sun stood. Its lit side leans as it does there: to the
  // right in the far north, lying like a boat at the equator, to the left in the south.
  if (sx !== null && !bright && se?.light !== 'polar' && se?.falls !== 'rain')
    sky += `<path class="sk-night sk-moon" transform="translate(${skN(sx)} ${skN(sy - 14)}) rotate(${skN(90 - (se?.lat ?? 40))})" d="M0 -23A23 23 0 0 1 0 23A29 29 0 0 0 0 -23Z"/>`;
  // Street lamps, clear of the landmarks and the water.
  let posts = '',
    bulbs = '',
    halos = '';
  for (let x = 30 + rnd() * 40; x < SKY_W - 20; x += 88 + rnd() * 26) {
    if (inWater(x)) continue;
    if (marks.some((m) => Math.abs(m.x - x) < (m.own ? m.own.half * m.s * 0.9 : 26 * m.s)))
      continue;
    posts += `M${skN(x)} ${SKY_G}v-25q0 -5 5 -5h3`;
    bulbs += skCirc(x + 9, SKY_G - 28.6, 2.7);
    halos += skCirc(x + 9, SKY_G - 28.6, 11);
  }
  if (posts)
    street = `<path class="sk-night sk-post" d="${posts}"/><path class="sk-night sk-halo" d="${halos}"/><path class="sk-night sk-lamps" d="${bulbs}"/>`;
  return { sky, street };
}

// ---------- The month ----------
// What a season adds to a city's drawing. The landmarks themselves never change: snow lies on the
// town and the hills around them, trees stand between the houses, and rain or petals fall in open sky.

// Some cities' own marks belong to a season themselves. A flowering tree is drawn as it is that month
// (SKY_TREES); the others only stand while they are really there.
const SKY_TREES = ['sakura', 'sakuratk', 'cherrytree', 'maple'];
const SKY_LIVING = {
  tulips: (se) => se.bloom === 'tulips',
  lavender: (se) => se.bloom === 'lavender',
  snowmansap: (se) => se.snow,
  igloo: (se) => se.snow,
  // Ropes that hold the pines of Kanazawa under snow, up from November to March.
  yukitsuri: (se) => se.m >= 11 || se.m <= 3,
  // Dark nights from autumn to spring; in the darkest months the lights fill the sky instead.
  northernlights: (se) => se.hours <= 14.5 && !se.aurora,
  // Puffins are ashore to nest from April to August; the lakes freeze and the bears sleep.
  puffin: (se) => se.m >= 4 && se.m <= 8,
  canoe: (se) => se.snow < 2,
  blackbear: (se) => se.snow < 2,
};
// A maple in its autumn red is its own drawing; any other tree is drawn by the month.
const skByMonth = (k, se) => SKY_TREES.includes(k) && !(k === 'maple' && se.tree === 'gold');
const skStands = (k, se) => !skByMonth(k, se) && (!SKY_LIVING[k] || SKY_LIVING[k](se));

// The white part of the hills: from just inside the ridge down to a ragged line `from` px above
// the road, or, on a mountain, down to its snow line.
function skCaps(f, from, rnd) {
  let d = '',
    run = [];
  const end = () => {
    if (run.length > 1)
      d +=
        'M' +
        run.map(([x, v]) => `${x} ${skN(SKY_G - v + 2.4)}`).join('L') +
        'L' +
        run
          .slice()
          .reverse()
          .map(([x, v], i) => {
            const tooth = i % 3 === 1 ? 4 + rnd() * 12 : -rnd() * 4;
            return `${x} ${skN(SKY_G - Math.min(v - 2.4, Math.max(0, from + tooth)))}`;
          })
          .join('L') +
        'Z';
    run = [];
  };
  for (let i = 0; i < SKY_NF; i++)
    if (f[i] > from + 3) run.push([i * SKY_STEP, f[i]]);
    else end();
  end();
  return d;
}

// One street tree, h tall, standing at x on y. Returns [trunk lines, crown, lighter crown].
function skTree(x, y, h, kind, rnd) {
  const at = (dx, dy) => `${skN(x + dx * h)} ${skN(y - dy * h)}`,
    s = rnd() < 0.5 ? -1 : 1;
  if (kind === 'bare')
    return [
      `M${at(0, 0)}L${at(0.01 * s, 0.5)}L${at(-0.1 * s, 0.97)}M${at(0, 0.32)}L${at(0.2 * s, 0.66)}L${at(0.22 * s, 0.9)}M${at(0.12 * s, 0.53)}L${at(0.34 * s, 0.7)}M${at(0, 0.42)}L${at(-0.22 * s, 0.7)}L${at(-0.27 * s, 0.86)}M${at(-0.12 * s, 0.57)}L${at(-0.35 * s, 0.68)}M${at(0, 0.6)}L${at(0.1 * s, 0.93)}`,
      '',
      '',
    ];
  const puff = (dx, dy, r) => skCirc(x + dx * h, y - dy * h, r * h);
  return [
    `M${at(0, 0)}L${at(0, 0.5)}M${at(0, 0.28)}L${at(0.16 * s, 0.48)}`,
    puff(0, 0.7, 0.29) + puff(0.24 * s, 0.56, 0.2) + puff(-0.23 * s, 0.58, 0.22),
    puff(-0.07 * s, 0.79, 0.13) + puff(0.24 * s, 0.61, 0.08) + puff(-0.26 * s, 0.63, 0.09),
  ];
}

const SKY_FIELDS = {
  tulips: ['a', 'y', 'a'],
  lavender: ['v', 'v', 'v'],
  lupins: ['v', 'p', 'v'],
  bluebonnets: ['b', 'b', 'v'],
};
function skSeason(id, se, { fields, marks, inWater, ground, sx, sy, sr }) {
  const rnd = skRand(id + 'season'),
    out = { sky: '', caps: '', trees: '', verge: '', falls: '' },
    path = (cls, d) => (d ? `<path class="${cls}" d="${d}"/>` : ''),
    line = (cls, d, w) => (d ? `<path class="${cls}" stroke-width="${w}" d="${d}"/>` : ''),
    // Open sky: away from the landmarks and their tops.
    clear = (x, r) =>
      marks.every((m) => Math.abs(m.x - x) > r + (m.own ? m.own.half * m.s : 24 * m.s)),
    // A ring round the sun; round a low one, only the half above it.
    ring = (r, w, half) =>
      `<path class="sk-glow" stroke-width="${w}" d="M${skN(sx - r)} ${skN(sy)}a${r} ${r} 0 0 1 ${2 * r} 0${half ? '' : `a${r} ${r} 0 0 1 ${-2 * r} 0`}"/>`;

  // Light. Long evenings and the midnight sun widen in rings; heat stands around the sun.
  if (se.light === 'midnight')
    out.sky += [46, 64, 84, 106].map((r, i) => ring(r, 5 - i, true)).join('');
  else if (se.light === 'long') out.sky += ring(46, 5, true) + ring(64, 3.4, true);
  else if (se.heat) out.sky += ring(sr + 11, 4) + ring(sr + 24, 2.6);
  if (se.aurora) {
    // The northern lights: three curtains, each a band with a soft foot.
    [
      [70, 26, 'e'],
      [96, 20, 'b'],
      [54, 13, 'e'],
    ].forEach(([y, tall, tone], n) => {
      const pts = [];
      for (let x = -20; x <= SKY_W + 40; x += 60)
        pts.push([x, y + 17 * Math.sin(x / (118 + n * 23) + n * 2.1) + (rnd() - 0.5) * 7]);
      const back = pts
        .map(([x, v]) => [x, v + tall * (0.75 + 0.35 * Math.sin(x / 71 + n))])
        .reverse();
      out.sky += `<path class="sk-aur sk-a${tone}" d="${skSmooth(pts)}L${skSmooth(back).slice(1)}Z"/>`;
    });
  }
  if (se.light === 'polar' || se.light === 'short') {
    let d = '';
    for (let i = 0; i < 26; i++) {
      const x = 20 + rnd() * (SKY_W - 40),
        y = 48 + rnd() * 80,
        r = 1.1 + rnd() * 1.5;
      if (se.light === 'short' && Math.abs(x - sx) < 60) continue;
      d += skStar(x, y, r);
    }
    out.sky += path('sk-star', d);
  }

  // Snow on the land behind.
  if (se.cap) {
    // The highest of the land is the mountain the snow line was worked out for.
    const top = Math.max(...fields[0], ...fields[1]);
    for (const f of fields.slice(0, 2)) out.caps += skCaps(f, top * (1 - se.cap), rnd);
    out.caps = path('sk-cap', out.caps);
  }

  // Trees along the street, in front of the houses and behind the landmarks.
  const tone = { fresh: 'fresh', green: 'green', gold: 'gold' }[se.tree] || se.tree;
  if (se.tree) {
    const wood = [],
      crowns = [[], [], []],
      lights = [];
    const plant = (x, h, y = SKY_G) => {
      const [t, c, l] = skTree(x, y, h, se.tree, rnd);
      wood.push(t);
      // Autumn turns tree by tree: orange, gold and red.
      crowns[se.tree === 'gold' ? Math.floor(rnd() * 3) : 0].push(c);
      lights.push(l);
    };
    // In flower or in autumn colour they are what you came to see: taller, and closer in.
    const show = !['bare', 'fresh', 'green'].includes(se.tree);
    for (let x = 16 + rnd() * 24; x < SKY_W - 10; x += 34 + rnd() * (show ? 30 : 52)) {
      const h = (show ? 46 : 34) + rnd() * (show ? 24 : 16);
      if (inWater(x - 14) || inWater(x + 14) || rnd() < (show ? 0.05 : 0.14)) continue;
      if (
        marks.some(
          (m) =>
            Math.abs(m.x - x) < (m.own ? m.own.half * m.s * (show ? 0.74 : 0.92) : 26 * m.s) &&
            m.k !== 'pine',
        )
      )
        continue;
      plant(x, h);
      // A pair, now and then, the second one smaller.
      if (rnd() < 0.4 && !inWater(x + 40)) plant(x + 19, h * 0.72);
    }
    for (const m of marks.living || []) plant(m.x, 66 * m.s, SKY_G - ground(m.x));
    out.trees =
      line('sk-wood', wood.join(''), se.tree === 'bare' ? 1.7 : 2.4) +
      crowns.map((c, n) => path(`sk-tree sk-${tone}${n || ''}`, c.join(''))).join('') +
      path(`sk-tree sk-${tone}-lit`, lights.join(''));
  }
  // Flower fields along the road.
  if (SKY_FIELDS[se.bloom]) {
    const [a, b, c] = SKY_FIELDS[se.bloom],
      heads = { [a]: '', [b]: '', [c]: '' };
    let stems = '';
    for (let x = 4; x < SKY_W; x += 8.5) {
      const X = x + rnd() * 4,
        h = 9 + rnd() * 5,
        t = [a, b, c][Math.floor(rnd() * 3)],
        y = SKY_G - h;
      if (inWater(X)) continue;
      stems += `M${skN(X)} ${SKY_G}V${skN(y)}`;
      heads[t] +=
        se.bloom === 'tulips'
          ? `M${skN(X - 2.7)} ${skN(y - 5)}L${skN(X - 1.2)} ${skN(y - 3)}L${skN(X)} ${skN(y - 6)}L${skN(X + 1.2)} ${skN(y - 3)}L${skN(X + 2.7)} ${skN(y - 5)}Q${skN(X + 3)} ${skN(y + 1.6)} ${skN(X)} ${skN(y + 1.6)}Q${skN(X - 3)} ${skN(y + 1.6)} ${skN(X - 2.7)} ${skN(y - 5)}Z`
          : `M${skN(X - 2.3)} ${skN(y + 4)}Q${skN(X - 2)} ${skN(y - 3)} ${skN(X)} ${skN(y - 7)}Q${skN(X + 2)} ${skN(y - 3)} ${skN(X + 2.3)} ${skN(y + 4)}Z`;
    }
    out.verge +=
      line('sk-stem', stems, 1.2) +
      Object.entries(heads)
        .map(([t, d]) => path(`sk-fl-${t}`, d))
        .join('');
  }
  // Snow along the road, in soft heaps.
  if (se.snow) {
    const deep = se.snow === 2 ? 7 : 3.4;
    let d = `M0 ${SKY_G}`;
    for (let x = 0; x < SKY_W; x += 40) {
      const h = inWater(x + 20) ? (marks.part ? 0 : 0.4) : deep * (0.55 + rnd() * 0.75);
      d += `Q${x + 20} ${skN(SKY_G - 2 * h)} ${x + 40} ${SKY_G - (h > 1 ? 1.4 : 0)}`;
    }
    out.verge += path('sk-snow', d + `V${SKY_G}Z`);
  }

  // What falls: three layers, so they can drift in at their own pace when the page opens.
  const layers = ['', '', ''],
    scatter = (n, y0, y1, draw) => {
      for (let i = 0; i < n; i++) {
        const x = ((i + rnd()) / n) * SKY_W,
          y = y0 + rnd() * (y1 - y0);
        layers[i % 3] += draw(x, y, i);
      }
    };
  let cls = '';
  if (se.falls === 'snow') {
    cls = 'sk-flakes';
    scatter(se.snow === 2 ? 84 : 48, 44, 236, (x, y) => skCirc(x, y, 1.5 + rnd() * 1.7));
  } else if (se.falls === 'rain') {
    cls = 'sk-rain';
    scatter(90, 78, 226, (x, y) => {
      const l = 8 + rnd() * 9;
      return `M${skN(x)} ${skN(y)}l${skN(-l * 0.32)} ${skN(l)}`;
    });
    // Clouds, paper-cut, over the sun and wherever the sky is open.
    let clouds = '';
    const cloud = (x, y, s) => {
      clouds += `M${skN(x - 44 * s)} ${skN(y)}a${skN(13 * s)} ${skN(13 * s)} 0 0 1 ${skN(9 * s)} ${skN(-24 * s)}a${skN(20 * s)} ${skN(20 * s)} 0 0 1 ${skN(37 * s)} ${skN(-9 * s)}a${skN(17 * s)} ${skN(17 * s)} 0 0 1 ${skN(30 * s)} ${skN(10 * s)}a${skN(12 * s)} ${skN(12 * s)} 0 0 1 ${skN(8 * s)} ${skN(23 * s)}Z`;
    };
    cloud(sx + 12, sy - 4, 0.95);
    for (let i = 0; i < 9; i++) {
      const x = 70 + i * 132 + rnd() * 50;
      if (Math.abs(x - sx) > 110 && clear(x, 34)) cloud(x, 84 + rnd() * 22, 0.6 + rnd() * 0.35);
    }
    out.clouds = path('sk-cloud', clouds);
  } else if (['pink', 'white', 'violet', 'yellow', 'red', 'gold'].includes(se.tree)) {
    cls = `sk-drift sk-${tone}`;
    scatter(30, 150, 240, (x, y, i) => {
      if (inWater(x)) return '';
      const a = 2 + rnd() * 1.4,
        b = i % 2 ? 1 : -1;
      return `M${skN(x - a * 1.3)} ${skN(y)}q${skN(a)} ${skN(-a * 1.3 * b)} ${skN(a * 2.6)} ${skN(b)}q${skN(-a)} ${skN(a * 1.5 * b)} ${skN(-a * 2.6)} ${skN(-b)}Z`;
    });
  }
  if (cls)
    out.falls = layers
      .map((d, n) => `<path class="sk-fall sk-fall${n} ${cls}" d="${d}"/>`)
      .join('');
  // Heat shimmer over the road.
  if (se.heat) {
    let d = '';
    for (let i = 0; i < 16; i++) {
      const x = 30 + i * 74 + rnd() * 26,
        y = 226 + (i % 3) * 6;
      d += `M${skN(x)} ${y}q8 -4 16 0t16 0t16 0`;
    }
    out.falls += line('sk-shimmer', d, 1.6);
  }
  return out;
}

// ---------- More landmarks: shared kinds ----------
const skCirc = (cx, cy, r) =>
  `M${skN(cx - r)} ${skN(cy)}a${skN(r)} ${skN(r)} 0 1 0 ${skN(2 * r)} 0a${skN(r)} ${skN(r)} 0 1 0 ${skN(-2 * r)} 0Z`;
// Battlements along the top edge y of a wall from x0 to x1.
const skCren = (x0, x1, y, t = 4) => {
  let d = '';
  const n = Math.max(2, Math.round((x1 - x0) / (t * 2)));
  const step = (x1 - x0) / n;
  for (let i = 0; i < n; i++) d += skRect(x0 + i * step, y - t, step * 0.55, t + 0.5);
  return d;
};
const skTri = (cx, y, w, h) =>
  skPoly([
    [cx - w / 2, y],
    [cx, y - h],
    [cx + w / 2, y],
  ]);
const skMany = (xs, f) => xs.map(f).join('');
Object.assign(SKY_MARKS, {
  // Gothic cathedral front: two towers (spires: o.spires), rose window, portals.
  cathedral: (o = {}) => {
    const H = o.h || 70,
      sp = o.spires;
    let d =
      skRect(-30, -H, 18, H) +
      skRect(12, -H, 18, H) +
      skRect(-12, -H * 0.72, 24, H * 0.72) +
      skTri(0, -H * 0.72, 24, 12);
    if (sp) d += skTri(-21, -H, 18, sp) + skTri(21, -H, 18, sp);
    else d += skCren(-30, -12, -H, 3) + skCren(12, 30, -H, 3);
    if (o.nave)
      d += skPoly([
        [30, 0],
        [30, -H * 0.5],
        [34, -H * 0.56],
        [30 + o.nave, -H * 0.56],
        [30 + o.nave, 0],
      ]);
    let c =
      skCirc(0, -H * 0.5, 6) +
      skLancet(0, -3, 9, 20) +
      skLancet(-21, -3, 7, 15) +
      skLancet(21, -3, 7, 15);
    c +=
      skLancet(-21, -H * 0.62, 5, 13) +
      skLancet(21, -H * 0.62, 5, 13) +
      skRect(-30, -H * 0.36, 60, 1.2);
    if (o.nave) c += skMany([0.3, 0.55, 0.8], (t) => skLancet(30 + o.nave * t, -6, 4, 14));
    return [d, c];
  },
  // Renaissance dome on a drum with a lantern (St Peter's, Florence, capitols); o.r size, o.body.
  bigdome: (o = {}) => {
    const R = o.r || 26,
      bw = o.body ?? R * 2.6;
    let d =
      skRect(-bw / 2, -R * 0.9, bw, R * 0.9) + skRect(-R * 0.82, -R * 1.45, R * 1.64, R * 0.58);
    d += o.ribbed
      ? skPoly([
          [-R * 0.78, -R * 1.42],
          [-R * 0.55, -R * 2.05],
          [-R * 0.12, -R * 2.32],
          [R * 0.12, -R * 2.32],
          [R * 0.55, -R * 2.05],
          [R * 0.78, -R * 1.42],
        ])
      : skDome(0, -R * 1.42, R * 0.78, R * 0.92);
    d +=
      skRect(-R * 0.13, -R * 2.62, R * 0.26, R * 0.34) +
      skDome(0, -R * 2.6, R * 0.15, R * 0.14, R * 0.2);
    if (o.cols) d += skTri(0, -R * 0.9, bw * 0.5, R * 0.35);
    let c =
      skMany([-0.55, -0.27, 0, 0.27, 0.55], (t) =>
        skArch(t * R * 1.4, -R * 0.98, R * 0.12, R * 0.34),
      ) + skRect(-bw / 2, -R * 0.62, bw, 1.2);
    c += skMany([-2, -1, 0, 1, 2], (i) => skRect(i * bw * 0.18 - 1.5, -R * 0.5, 3, R * 0.45));
    if (o.ribbed)
      c += skMany([-0.42, 0, 0.42], (t) =>
        skRect(t * R - 0.6, -R * 2.18 + Math.abs(t) * R * 0.5, 1.2, R * 0.62),
      );
    return [d, c];
  },
  // Orthodox church with onion domes (o.n domes: 1, 3 or 5).
  onion: (o = {}) => {
    const n = o.n || 3;
    let d =
      skRect(-26, -40, 52, 40) +
      skTri(0, -40, 52, 8) +
      skRect(-8, -64, 16, 24) +
      skDome(0, -63, 11, 22, 10, 3);
    if (n >= 3)
      d +=
        skRect(-23, -54, 9, 14) +
        skDome(-18.5, -53, 7, 14, 7, 2) +
        skRect(14, -54, 9, 14) +
        skDome(18.5, -53, 7, 14, 7, 2);
    if (o.tower) d += skRect(34, -62, 12, 62) + skDome(40, -61, 6, 14, 7, 2);
    let c =
      skArch(0, -3, 8, 16) +
      skArch(-15, -14, 4, 12) +
      skArch(15, -14, 4, 12) +
      skArch(0, -46, 3, 10);
    c += skRect(-26, -30, 52, 1.2);
    return [d + skRect(-0.7, -102, 1.4, 10) + skRect(-3, -99, 6, 1.2), c];
  },
  // Square bell tower with an open belfry and a pyramid roof (Italy, Spain, Latin America).
  campanile: (o = {}) => {
    const H = o.h || 96,
      w = o.w || 16;
    let d = skRect(-w / 2, -H * 0.86, w, H * 0.86) + skRect(-w / 2 - 1.5, -H * 0.86, w + 3, 3);
    d +=
      o.top === 'dome'
        ? skDome(0, -H * 0.86, w * 0.45, H * 0.12, 4)
        : skTri(0, -H * 0.86, w, H * 0.14);
    let c =
      skArch(-w * 0.2, -H * 0.66, w * 0.24, H * 0.13) +
      skArch(w * 0.2, -H * 0.66, w * 0.24, H * 0.13);
    c +=
      skMany([0.25, 0.42, 0.55], (t) => skRect(-w / 2, -H * t, w, 1)) + skRect(-1, -H * 0.36, 2, 5);
    return [d, c];
  },
  // Clock tower (Gothic, with a spire); clock face cut out.
  clocktower: (o = {}) => {
    const H = o.h || 110;
    let d =
      skRect(-8, -H * 0.62, 16, H * 0.62) +
      skRect(-10, -H * 0.76, 20, H * 0.16) +
      skRect(-8.5, -H * 0.82, 17, H * 0.06);
    d += skPoly([
      [-8.5, -H * 0.82],
      [-3, -H * 0.97],
      [-1, -H * 0.97],
      [0, -H],
      [1, -H * 0.97],
      [3, -H * 0.97],
      [8.5, -H * 0.82],
    ]);
    let c =
      skCirc(0, -H * 0.69, 6.4) +
      skRect(-0.5, -H * 0.69 - 5, 1, 5) +
      skRect(-0.5, -H * 0.69 - 0.5, 4, 1);
    c +=
      skMany([-4, 0, 4], (x) => skRect(x - 1, -H * 0.58, 2, H * 0.5)) +
      skLancet(-4, -H * 0.785, 2.4, H * 0.025);
    return [d, c];
  },
  // Castle: keep, towers with battlements; o.cone gives the towers pointed roofs.
  castle: (o = {}) => {
    const W = o.w || 70,
      H = o.h || 50;
    let d =
      skRect(-W / 2, -H * 0.5, W, H * 0.5) +
      skRect(-W * 0.18, -H, W * 0.36, H) +
      skRect(-W / 2, -H * 0.72, 11, H * 0.72) +
      skRect(W / 2 - 11, -H * 0.72, 11, H * 0.72);
    if (o.cone)
      d +=
        skTri(-W / 2 + 5.5, -H * 0.72, 13, 14) +
        skTri(W / 2 - 5.5, -H * 0.72, 13, 14) +
        skTri(0, -H, W * 0.36 + 3, 16);
    else
      d +=
        skCren(-W / 2, -W / 2 + 11, -H * 0.72, 3) +
        skCren(W / 2 - 11, W / 2, -H * 0.72, 3) +
        skCren(-W * 0.18, W * 0.18, -H, 3.5) +
        skCren(-W / 2, W / 2, -H * 0.5, 3);
    let c =
      skArch(0, 0, 8, 13) +
      skLancet(0, -H * 0.72, 3, 7) +
      skLancet(-W / 2 + 5.5, -H * 0.5, 2.4, 6) +
      skLancet(W / 2 - 5.5, -H * 0.5, 2.4, 6);
    return [d, c];
  },
  // A long fortress wall with towers (old towns, kasbahs). o.w length.
  fortwall: (o = {}) => {
    const W = o.w || 160,
      H = o.h || 22;
    let d = skRect(-W / 2, -H, W, H) + skCren(-W / 2, W / 2, -H, 3);
    const n = Math.max(2, Math.round(W / 50));
    for (let i = 0; i <= n; i++) {
      const x = -W / 2 + (W * i) / n;
      d +=
        skRect(x - 6, -H - 10, 12, H + 10) +
        (o.round ? skDome(x, -H - 10, 6, 6) : skCren(x - 6, x + 6, -H - 10, 3));
    }
    return [d, skArch(0, 0, 10, 14) + skRect(-W / 2, -H * 0.5, W, 1)];
  },
  lighthouse: () => [
    skPoly([
      [-7, 0],
      [-4.6, -54],
      [4.6, -54],
      [7, 0],
    ]) +
      skRect(-7, -58, 14, 4) +
      skRect(-4.4, -68, 8.8, 10) +
      skDome(0, -68, 5, 5, 3),
    skRect(-6.4, -18, 12.8, 5) + skRect(-5.6, -38, 11.2, 5) + skRect(-3, -66, 6, 5),
  ],
  windmill: () => {
    const bl = (a) => {
      const r = (Math.PI * a) / 180,
        cx = 0,
        cy = -46;
      const pt = (l, s) => [
        cx + Math.cos(r) * l - Math.sin(r) * s,
        cy + Math.sin(r) * l + Math.cos(r) * s,
      ];
      return skPoly([pt(3, -1), pt(34, -1), pt(34, 5), pt(9, 5), pt(9, 1), pt(3, 1)]);
    };
    return [
      skPoly([
        [-12, 0],
        [-8, -40],
        [0, -50],
        [8, -40],
        [12, 0],
      ]) +
        bl(20) +
        bl(110) +
        bl(200) +
        bl(290),
      skArch(0, 0, 5, 9) + skCirc(0, -30, 2) + skCirc(0, -46, 1.6),
    ];
  },
  // Buddhist stupa: white dome, square harmika, spire of rings (Nepal, Sri Lanka, Myanmar).
  stupa: (o = {}) => {
    const R = o.r || 30;
    let d =
      skRect(-R - 8, -6, 2 * R + 16, 6) +
      skRect(-R - 3, -11, 2 * R + 6, 5) +
      skDome(0, -11, R, R * 0.9);
    d +=
      skRect(-R * 0.2, -R * 1.08, R * 0.4, R * 0.24) +
      skPoly([
        [-R * 0.16, -R * 1.08],
        [-1.2, -R * 1.9],
        [1.2, -R * 1.9],
        [R * 0.16, -R * 1.08],
      ]) +
      skRect(-0.6, -R * 2.05, 1.2, R * 0.2);
    let c =
      skRect(-R - 8, -8.5, 2 * R + 16, 1.2) +
      skMany([0.2, 0.36, 0.52, 0.68], (t) =>
        skRect(-R * 0.25, -R * 1.08 - R * 0.82 * t, R * 0.5, 0.9),
      );
    if (o.eyes)
      c +=
        skPoly([
          [-R * 0.17, -R * 0.96],
          [-R * 0.05, -R * 0.99],
          [-R * 0.05, -R * 0.93],
        ]) +
        skPoly([
          [R * 0.17, -R * 0.96],
          [R * 0.05, -R * 0.99],
          [R * 0.05, -R * 0.93],
        ]);
    return [d, c];
  },
  // Thai/Lao/Burmese chedi: a bell rising into a long tapering spire.
  chedi: (o = {}) => {
    const H = o.h || 110,
      R = H * 0.2;
    return [
      skSym(-H, [
        [0.5, -H],
        [R * 0.12, -H * 0.62],
        [R * 0.25, -H * 0.56],
        [R * 0.25, -H * 0.5],
        [R * 0.6, -H * 0.46, R * 0.95, -H * 0.24],
        [R * 1.05, -H * 0.16],
        [R * 1.25, -H * 0.14],
        [R * 1.25, -H * 0.08],
        [R * 1.55, -H * 0.08],
        [R * 1.55, 0],
      ]),
      skMany([0.66, 0.72, 0.78, 0.84], (t) => skRect(-R * 0.3, -H * t, R * 0.6, 0.9)) +
        skRect(-R * 1.25, -H * 0.115, R * 2.5, 1.2) +
        skRect(-R * 0.25, -H * 0.53, R * 0.5, 1),
    ];
  },
  // Khmer / Thai prang: corncob towers (o.n = 1, 3 or 5) on a terrace (Angkor, Wat Arun).
  prang: (o = {}) => {
    const n = o.n || 1,
      H = o.h || 90;
    const tower = (cx, h) => {
      const segs = [
        [0.5, -h],
        [1.6, -h * 0.9],
      ];
      for (let i = 0; i < 5; i++) {
        const y = -h * (0.86 - i * 0.075),
          w = h * (0.05 + i * 0.022);
        segs.push([w, y + h * 0.02], [w * 0.86, y + h * 0.05]);
      }
      segs.push([h * 0.16, -h * 0.45], [h * 0.16, -h * 0.3], [h * 0.19, -h * 0.3], [h * 0.19, 0]);
      return skShift(skSym(-h, segs), cx);
    };
    let d = skRect(-H * (n > 1 ? 1.15 : 0.4), -H * 0.12, H * (n > 1 ? 2.3 : 0.8), H * 0.12);
    if (n >= 5) d += tower(-H * 0.9, H * 0.66) + tower(H * 0.9, H * 0.66);
    if (n >= 3) d += tower(-H * 0.5, H * 0.78) + tower(H * 0.5, H * 0.78);
    d += tower(0, H);
    return [
      d,
      skRect(-H * 1.15, -H * 0.07, H * 2.3, 1.2) + skArch(0, -H * 0.12, H * 0.07, H * 0.12),
    ];
  },
  // Hindu temple: curved shikhara tower with an amalaka cap and a hall in front.
  shikhara: (o = {}) => {
    const H = o.h || 84;
    let d = skSym(-H, [
      [0.6, -H],
      [0.6, -H * 0.95],
      [H * 0.06, -H * 0.94],
      [H * 0.12, -H * 0.9],
      [H * 0.12, -H * 0.88],
      [H * 0.09, -H * 0.86],
      [H * 0.2, -H * 0.5, H * 0.21, -H * 0.3],
      [H * 0.24, -H * 0.3],
      [H * 0.24, 0],
    ]);
    d +=
      skRect(H * 0.24, -H * 0.3, H * 0.42, H * 0.3) +
      skPoly([
        [H * 0.24, -H * 0.3],
        [H * 0.66, -H * 0.3],
        [H * 0.5, -H * 0.46],
        [H * 0.36, -H * 0.46],
      ]);
    let c =
      skMany([0.4, 0.52, 0.64, 0.76], (t) => skRect(-H * 0.2, -H * t, H * 0.4, 1)) +
      skArch(0, -2, H * 0.09, H * 0.16) +
      skMany([0.33, 0.45, 0.57], (t) => skArch(H * t + H * 0.04, -3, H * 0.05, H * 0.12));
    return [d, c];
  },
  // Mughal tomb: big onion dome on a drum, chhatris, four minarets (o.min false to drop them).
  mughal: (o = {}) => {
    const R = o.r || 22;
    let d =
      skRect(-R * 1.9, -R * 1.5, R * 3.8, R * 1.5) +
      skRect(-R * 0.75, -R * 1.85, R * 1.5, R * 0.36) +
      skDome(0, -R * 1.84, R * 0.95, R * 1.35, R * 0.4, R * 0.18);
    d +=
      skRect(-R * 1.55, -R * 1.85, R * 0.5, R * 0.36) +
      skDome(-R * 1.3, -R * 1.84, R * 0.3, R * 0.35, 2) +
      skRect(R * 1.05, -R * 1.85, R * 0.5, R * 0.36) +
      skDome(R * 1.3, -R * 1.84, R * 0.3, R * 0.35, 2);
    if (o.min !== false)
      for (const x of [-R * 2.7, R * 2.7])
        d +=
          skPoly([
            [x - 2.6, 0],
            [x - 2, -R * 2.6],
            [x + 2, -R * 2.6],
            [x + 2.6, 0],
          ]) +
          skRect(x - 3.4, -R * 2.6, 6.8, 2) +
          skDome(x, -R * 2.6, 3.2, 4, 2);
    let c =
      skLancet(0, -R * 0.15, R * 0.6, R * 1.1) +
      skLancet(-R * 1.25, -R * 0.15, R * 0.4, R * 0.55) +
      skLancet(R * 1.25, -R * 0.15, R * 0.4, R * 0.55) +
      skLancet(-R * 1.25, -R * 0.85, R * 0.4, R * 0.5) +
      skLancet(R * 1.25, -R * 0.85, R * 0.4, R * 0.5);
    if (o.min !== false)
      c += skMany(
        [-R * 2.7, R * 2.7],
        (x) => skRect(x - 3, -R * 1.9, 6, 1) + skRect(x - 3, -R * 1.1, 6, 1),
      );
    return [d, c];
  },
  // Arab/Maghreb mosque: square minaret beside a low hall and dome (Koutoubia style).
  sqminaret: (o = {}) => {
    const H = o.h || 96,
      w = o.w || 15;
    let d =
      skRect(-w / 2, -H * 0.8, w, H * 0.8) +
      skCren(-w / 2, w / 2, -H * 0.8, 2.6) +
      skRect(-w * 0.28, -H * 0.94, w * 0.56, H * 0.14) +
      skDome(0, -H * 0.94, w * 0.26, w * 0.25, 4);
    if (o.hall !== false)
      d += skRect(w / 2, -H * 0.22, 60, H * 0.22) + skDome(w / 2 + 30, -H * 0.22, 12, 12, 4);
    let c =
      skLancet(0, -H * 0.62, w * 0.36, H * 0.12) +
      skLancet(0, -H * 0.4, w * 0.3, H * 0.1) +
      skRect(-w / 2, -H * 0.72, w, 1);
    if (o.hall !== false)
      c += skMany([0.2, 0.4, 0.6, 0.8], (t) => skLancet(w / 2 + 60 * t, -2, 5, H * 0.12));
    return [d, c];
  },
  // Persian mosque: tall blue dome on a drum, a big iwan arch and two slim minarets.
  persian: (o = {}) => {
    const R = o.r || 24;
    let d =
      skRect(-R * 2.2, -R * 1.1, R * 4.4, R * 1.1) +
      skRect(-R * 0.9, -R * 1.9, R * 1.8, R * 0.8) +
      skRect(-R * 0.8, -R * 2.4, R * 1.6, R * 0.5) +
      skDome(0, -R * 2.38, R * 0.9, R * 1.1, R * 0.3, R * 0.1);
    d += skRect(-R * 2.7, -R * 1.5, R * 0.9, R * 1.5);
    for (const x of [-R * 1.6, R * 1.6])
      d +=
        skRect(x - 2.6, -R * 3.2, 5.2, R * 3.2) +
        skRect(x - 4, -R * 3.2, 8, 3) +
        skDome(x, -R * 3.2, 3, 4, 2);
    let c =
      skLancet(0, 0, R * 1.1, R * 1.6) +
      skRect(-R * 0.8, -R * 2.2, R * 1.6, 1.2) +
      skMany([-R * 1.6, R * 1.6], (x) => skRect(x - 2.6, -R * 2.4, 5.2, 1));
    return [d, c];
  },
  // Maya step pyramid with a temple on top.
  mayan: (o = {}) => {
    const W = o.w || 90,
      H = o.h || 70,
      st = o.steps || 6;
    let d = '';
    for (let i = 0; i < st; i++) {
      const w = W * (1 - (i / st) * 0.62);
      d += skRect(-w / 2, -H * 0.82 * ((i + 1) / st), w, (H * 0.82) / st + 0.5);
    }
    d += skRect(-W * 0.14, -H, W * 0.28, H * 0.19) + skRect(-W * 0.16, -H - 2, W * 0.32, 3);
    const c =
      skMany([-1, 1], (s) => skRect(s * W * 0.055 - 0.6, -H * 0.82, 1.2, H * 0.82)) +
      skArch(0, -H * 0.82, W * 0.06, H * 0.1);
    return [d, c];
  },
  pyramid: (o = {}) => {
    const W = o.w || 120;
    // The shaded face is a band of fine cut lines.
    let c = '';
    for (let i = 1; i < 9; i++)
      c += skRect(W * 0.02, -W * 0.64 * (i / 9), W * 0.5 * (1 - i / 9) - 1, 0.9);
    return [skTri(0, 0, W, W * 0.64), c];
  },
  obelisk: (o = {}) => {
    const H = o.h || 110;
    return [
      skPoly([
        [-H * 0.045, 0],
        [-H * 0.033, -H * 0.9],
        [0, -H],
        [H * 0.033, -H * 0.9],
        [H * 0.045, 0],
      ]) + skRect(-H * 0.08, -H * 0.05, H * 0.16, H * 0.05),
      '',
    ];
  },
  // Greek temple: steps, columns (cut as gaps), pediment. o.ruin drops the roof.
  greek: (o = {}) => {
    const W = o.w || 80,
      n = o.cols || 8,
      H = W * 0.36;
    let d =
      skRect(-W / 2 - 4, -4, W + 8, 4) +
      skRect(-W / 2 - 2, -7, W + 4, 3) +
      skRect(-W / 2, -H, W, H - 7);
    if (!o.ruin) d += skRect(-W / 2 - 1, -H - 6, W + 2, 6) + skTri(0, -H - 6, W + 2, W * 0.13);
    let c = '';
    const step = W / n;
    for (let i = 0; i < n - 1; i++)
      c += skRect(-W / 2 + step * (i + 1) - step * 0.3, -H + 2, step * 0.6, H - 9);
    if (o.ruin) c += skRect(-W / 2 + step * 3.3, -H, step * 1.6, 9);
    return [d, c];
  },
  colosseum: (o = {}) => {
    const W = o.w || 120,
      H = 52;
    let d = skPoly([
      [-W / 2, 0],
      [-W / 2, -H * 0.72],
      [-W * 0.1, -H],
      [W * 0.5, -H],
      [W / 2, 0],
    ]);
    let c = '';
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 9; i++)
        c += skArch(-W / 2 + (W * (i + 0.5)) / 9, -2 - r * 14, W * 0.055, 10);
    c += skMany([0, 1, 2], (r) => skRect(-W / 2, -15 - r * 14, W, 1));
    return [d, c];
  },
  aqueduct: (o = {}) => {
    const W = o.w || 160,
      n = o.n || 8;
    let c = '';
    for (let i = 0; i < n; i++)
      c +=
        skArch(-W / 2 + (W * (i + 0.5)) / n, 0, (W / n) * 0.7, 30) +
        skArch(-W / 2 + (W * (i + 0.5)) / n, -34, (W / n) * 0.6, 12);
    return [skRect(-W / 2, -52, W, 52), c + skRect(-W / 2, -48, W, 1)];
  },
  torii: (o = {}) => {
    const W = o.w || 56,
      H = W * 0.9;
    return [
      skRect(-W * 0.34, -H * 0.82, W * 0.08, H * 0.82) +
        skRect(W * 0.26, -H * 0.82, W * 0.08, H * 0.82) +
        skRect(-W * 0.44, -H * 0.7, W * 0.88, H * 0.06) +
        `M${skN(-W / 2)} ${skN(-H * 0.94)}Q${skN(0)} ${skN(-H * 0.86)} ${skN(W / 2)} ${skN(-H * 0.94)}L${skN(W * 0.47)} ${skN(-H * 0.84)}Q${skN(0)} ${skN(-H * 0.78)} ${skN(-W * 0.47)} ${skN(-H * 0.84)}Z` +
        skRect(-2, -H * 0.82, 4, H * 0.12),
      '',
    ];
  },
  // Japanese temple hall: big curved hip roof (o.two for a second roof).
  jtemple: (o = {}) => {
    const W = o.w || 80,
      H = W * 0.6;
    const roof = (w, y, h) =>
      `M${skN(-w / 2 - 6)} ${skN(y)}Q${skN(-w / 2 + 4)} ${skN(y + 2)} ${skN(-w * 0.32)} ${skN(y - h)}L${skN(w * 0.32)} ${skN(y - h)}Q${skN(w / 2 - 4)} ${skN(y + 2)} ${skN(w / 2 + 6)} ${skN(y)}L${skN(w / 2)} ${skN(y + 3)}L${skN(-w / 2)} ${skN(y + 3)}Z`;
    let d =
      skRect(-W * 0.42, -H * 0.42, W * 0.84, H * 0.42) +
      roof(W, -H * 0.42, H * 0.32) +
      skRect(-W * 0.32, -H * 0.8, W * 0.64, 2.5);
    if (o.two)
      d += skRect(-W * 0.28, -H * 0.92, W * 0.56, H * 0.18) + roof(W * 0.64, -H * 0.9, H * 0.22);
    const c =
      skMany([-0.27, -0.09, 0.09, 0.27], (t) => skRect(W * t - 0.9, -H * 0.34, 1.8, H * 0.34)) +
      skRect(-W * 0.42, -H * 0.36, W * 0.84, 1.2);
    return [d, c];
  },
  // Japanese castle keep: stone base and stacked white walls with curved gables.
  jcastle: (o = {}) => {
    const W = o.w || 64;
    let d = skPoly([
      [-W / 2, 0],
      [-W * 0.44, -W * 0.3],
      [W * 0.44, -W * 0.3],
      [W / 2, 0],
    ]);
    let y = -W * 0.3,
      w = W * 0.8,
      c = '';
    for (let i = 0; i < 4; i++) {
      const h = W * 0.16;
      d +=
        skRect(-w / 2, y - h, w, h) +
        `M${skN(-w / 2 - 5)} ${skN(y - h + 1)}Q${skN(-w / 2)} ${skN(y - h - 1)} ${skN(-w * 0.3)} ${skN(y - h - 6)}L${skN(w * 0.3)} ${skN(y - h - 6)}Q${skN(w / 2)} ${skN(y - h - 1)} ${skN(w / 2 + 5)} ${skN(y - h + 1)}Z`;
      if (i % 2 === 0) d += skTri(0, y - h - 5, w * 0.36, 7);
      c += skMany([-0.25, 0, 0.25], (t) => skRect(w * t - 1.6, y - h * 0.62, 3.2, h * 0.32));
      y -= h + 6;
      w *= 0.78;
    }
    d += skRect(-1.2, y - 4, 2.4, 5);
    return [d, c];
  },
  // Chinese gate / pavilion with stacked upturned roofs (o.tiers).
  cgate: (o = {}) => {
    const W = o.w || 80,
      t = o.tiers || 2;
    let d = skRect(-W / 2, -W * 0.26, W, W * 0.26),
      y = -W * 0.26,
      w = W * 0.96,
      c =
        skArch(0, 0, W * 0.16, W * 0.2) +
        skArch(-W * 0.3, 0, W * 0.1, W * 0.14) +
        skArch(W * 0.3, 0, W * 0.1, W * 0.14);
    for (let i = 0; i < t; i++) {
      const h = W * 0.1;
      d +=
        skRect(-w * 0.4, y - h, w * 0.8, h + 1) +
        `M${skN(-w / 2 - 7)} ${skN(y - h - 2)}Q${skN(-w / 2 + 4)} ${skN(y - h)} ${skN(-w * 0.36)} ${skN(y - h - 9)}L${skN(w * 0.36)} ${skN(y - h - 9)}Q${skN(w / 2 - 4)} ${skN(y - h)} ${skN(w / 2 + 7)} ${skN(y - h - 2)}L${skN(w / 2)} ${skN(y - h + 1)}L${skN(-w / 2)} ${skN(y - h + 1)}Z`;
      c += skMany([-0.24, -0.08, 0.08, 0.24], (k) => skRect(w * k - 0.7, y - h + 2, 1.4, h - 3));
      y -= h + 9;
      w *= 0.74;
    }
    return [d, c];
  },
  // Temple of Heaven style round hall: three round roofs and a gilt finial.
  roundhall: () => {
    let d = skRect(-46, -8, 92, 8) + skRect(-40, -14, 80, 6),
      y = -14,
      c = skRect(-46, -5, 92, 1);
    for (const [w, h] of [
      [60, 18],
      [50, 14],
      [38, 12],
    ]) {
      d +=
        skRect(-w * 0.36, y - h, w * 0.72, h + 1) +
        `M${skN(-w / 2)} ${skN(y - h)}Q${skN(-w * 0.2)} ${skN(y - h - 12)} ${skN(0)} ${skN(y - h - 14)}Q${skN(w * 0.2)} ${skN(y - h - 12)} ${skN(w / 2)} ${skN(y - h)}Z`;
      c += skMany([-0.22, -0.07, 0.07, 0.22], (k) => skRect(w * k - 0.7, y - h + 3, 1.4, h - 5));
      y -= h + 10;
    }
    return [d + skRect(-1.4, y - 8, 2.8, 8) + skCirc(0, y - 8, 2.4), c];
  },
  // TV / observation tower: shaft with a pod (o.ball for a sphere pod like Berlin).
  tvtower: (o = {}) => {
    const H = o.h || 170,
      p = o.pod ?? 0.68;
    let d =
      skPoly([
        [-5, 0],
        [-2.6, -H * p],
        [2.6, -H * p],
        [5, 0],
      ]) +
      skRect(-1.6, -H * 0.98, 3.2, H * (0.98 - p) + 2) +
      skRect(-0.5, -H, 1, 4);
    d += o.ball
      ? skCirc(0, -H * p - 6, 11)
      : skPoly([
          [-6, -H * p + 4],
          [-13, -H * p - 2],
          [-13, -H * p - 8],
          [-7, -H * p - 14],
          [7, -H * p - 14],
          [13, -H * p - 8],
          [13, -H * p - 2],
          [6, -H * p + 4],
        ]);
    let c = o.ball ? skRect(-11, -H * p - 7, 22, 1.4) : skRect(-13, -H * p - 5.6, 26, 1.4);
    return [d, c + skRect(-0.5, -H * p + 10, 1, H * p - 24)];
  },
  // Ferris wheel on an A-frame.
  wheel: (o = {}) => {
    const R = o.r || 40;
    let d =
      skCirc(0, -R - 6, R) +
      skPoly([
        [-R * 0.5, 0],
        [-1.5, -R - 6],
        [1.5, -R - 6],
        [R * 0.5, 0],
        [R * 0.5 - 3, 0],
        [0, -R - 0],
        [-R * 0.5 + 3, 0],
      ]);
    let c = skCirc(0, -R - 6, R - 2.2);
    let spokes = '';
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      d += skCirc(Math.cos(a) * R, -R - 6 + Math.sin(a) * R, 2.6);
      spokes += skPoly([
        [0, -R - 6],
        [
          Math.cos(a) * (R - 2) - Math.sin(a) * 0.5,
          -R - 6 + Math.sin(a) * (R - 2) + Math.cos(a) * 0.5,
        ],
        [
          Math.cos(a) * (R - 2) + Math.sin(a) * 0.5,
          -R - 6 + Math.sin(a) * (R - 2) - Math.cos(a) * 0.5,
        ],
      ]);
    }
    return [d + spokes + skCirc(0, -R - 6, 3), c];
  },
  // A statue on a plinth (generic figure), o.h height.
  statue: (o = {}) => {
    const H = o.h || 60;
    return [
      skRect(-H * 0.12, -H * 0.3, H * 0.24, H * 0.3) +
        skRect(-H * 0.15, -H * 0.33, H * 0.3, 3) +
        skSym(-H, [
          [H * 0.03, -H],
          [H * 0.045, -H * 0.94],
          [H * 0.03, -H * 0.9],
          [H * 0.07, -H * 0.86],
          [H * 0.08, -H * 0.6],
          [H * 0.06, -H * 0.33],
        ]),
      skRect(-H * 0.15, -H * 0.2, H * 0.3, 1),
    ];
  },
});

// ---------- Nature and small things ----------
// A ring with a real hole (outer clockwise, inner the other way) so spokes can cross it.
const skRing = (cx, cy, r1, r2) =>
  skCirc(cx, cy, r1) +
  `M${skN(cx - r2)} ${skN(cy)}a${skN(r2)} ${skN(r2)} 0 1 1 ${skN(2 * r2)} 0a${skN(r2)} ${skN(r2)} 0 1 1 ${skN(-2 * r2)} 0Z`;
SKY_MARKS.wheel = (o = {}) => {
  const R = o.r || 40,
    cy = -R - 6;
  let d =
    skRing(0, cy, R, R - 2.2) +
    skPoly([
      [-R * 0.5, 0],
      [-1.5, cy],
      [1.5, cy],
      [R * 0.5, 0],
      [R * 0.5 - 3, 0],
      [0, cy + 6],
      [-R * 0.5 + 3, 0],
    ]) +
    skCirc(0, cy, 3);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      cs = Math.cos(a),
      sn = Math.sin(a);
    d +=
      skCirc(cs * R, cy + sn * R, 2.6) +
      skPoly([
        [-sn * 0.45, cy + cs * 0.45],
        [cs * R - sn * 0.45, cy + sn * R + cs * 0.45],
        [cs * R + sn * 0.45, cy + sn * R - cs * 0.45],
        [sn * 0.45, cy - cs * 0.45],
      ]);
  }
  return [d, ''];
};
Object.assign(SKY_MARKS, {
  palm: (o = {}) => {
    const H = o.h || 60,
      lean = o.lean ?? 8;
    let d = `M-1.6 0Q${skN(lean * 0.2)} ${skN(-H * 0.5)} ${skN(lean - 1.2)} ${skN(-H)}L${skN(lean + 1.2)} ${skN(-H)}Q${skN(lean * 0.2 + 3)} ${skN(-H * 0.5)} 1.6 0Z`;
    const tx = lean,
      ty = -H;
    for (const [a, l] of [
      [-170, 26],
      [-140, 24],
      [-100, 18],
      [-60, 24],
      [-20, 26],
      [15, 20],
      [160, 20],
    ]) {
      const r = (a * Math.PI) / 180,
        ex = tx + Math.cos(r) * l,
        ey = ty + Math.sin(r) * l * 0.7 + l * 0.35;
      const mx = tx + Math.cos(r) * l * 0.5,
        my = ty + Math.sin(r) * l * 0.5 - 4;
      d += `M${skN(tx)} ${skN(ty)}Q${skN(mx)} ${skN(my - 3)} ${skN(ex)} ${skN(ey)}Q${skN(mx)} ${skN(my + 2)} ${skN(tx)} ${skN(ty + 2.5)}Z`;
    }
    return [d, ''];
  },
  pine: (o = {}) => {
    const H = o.h || 40;
    return [
      skPoly([
        [0, -H],
        [H * 0.16, -H * 0.62],
        [H * 0.1, -H * 0.62],
        [H * 0.24, -H * 0.3],
        [H * 0.16, -H * 0.3],
        [H * 0.3, -H * 0.08],
        [H * 0.04, -H * 0.08],
        [H * 0.04, 0],
        [-H * 0.04, 0],
        [-H * 0.04, -H * 0.08],
        [-H * 0.3, -H * 0.08],
        [-H * 0.16, -H * 0.3],
        [-H * 0.24, -H * 0.3],
        [-H * 0.1, -H * 0.62],
        [-H * 0.16, -H * 0.62],
      ]),
      '',
    ];
  },
  // A stand of pines: o.n trees over o.w px.
  forest: (o = {}) => {
    const n = o.n || 7,
      W = o.w || 120;
    let d = '';
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + (W * (i + 0.5)) / n,
        H = 26 + ((i * 37) % 23);
      d += skShift(SKY_MARKS.pine({ h: H })[0], x);
    }
    return [d, ''];
  },
  acacia: (o = {}) => {
    const H = o.h || 44,
      W = o.w || 70;
    return [
      `M-1.6 0L-1.2 ${-H * 0.6}L${-W * 0.18} ${-H * 0.82}L${-W * 0.16} ${-H * 0.84}L0 ${-H * 0.68}L${W * 0.2} ${-H * 0.86}L${W * 0.22} ${-H * 0.84}L1.4 ${-H * 0.58}L1.8 0Z` +
        `M${-W / 2} ${-H * 0.84}Q${-W * 0.36} ${-H * 1.02} ${-W * 0.05} ${-H}Q${W * 0.3} ${-H * 1.06} ${W / 2} ${-H * 0.86}Q${W * 0.2} ${-H * 0.8} 0 ${-H * 0.82}Q${-W * 0.25} ${-H * 0.78} ${-W / 2} ${-H * 0.84}Z`,
      '',
    ].map((s) => s.replace(/(\d+\.\d{2,})/g, (m) => skN(+m)));
  },
  baobab: (o = {}) => {
    const H = o.h || 56;
    return [
      `M-7 0Q-5 ${-H * 0.5} -5 ${-H * 0.8}L-12 ${-H * 0.95}L-10 ${-H}L-3 ${-H * 0.88}L0 ${-H * 1.02}L3 ${-H * 0.88}L10 ${-H}L12 ${-H * 0.95}L5 ${-H * 0.8}Q5 ${-H * 0.5} 7 0Z`.replace(
        /(\d+\.\d{2,})/g,
        (m) => skN(+m),
      ),
      '',
    ];
  },
  giraffe: () => [
    skPoly([
      [-12, 0],
      [-11, -14],
      [-13, -20],
      [-12, -24],
      [6, -26],
      [9, -30],
      [15, -52],
      [14, -56],
      [19, -58],
      [22, -55],
      [18, -53],
      [12, -28],
      [10, -20],
      [9, -14],
      [10, 0],
      [8, 0],
      [6, -14],
      [-6, -14],
      [-8, 0],
      [-10, 0],
      [-10, -12],
    ]),
    skCirc(-2, -21, 1.8) + skCirc(4, -20, 1.6) + skCirc(12, -36, 1.2),
  ],
  elephant: () => [
    `M-24 0V-14Q-26 -32 -6 -34Q8 -35 14 -28Q22 -30 24 -22Q26 -10 22 0H18Q20 -10 18 -16Q16 -10 14 -6V0H8V-8H-12V0H-18V-8Q-20 -4 -20 0Z` +
      'M21 -18Q26 -10 22 -2L20 -2Q23 -10 19 -16Z',
    skCirc(15, -24, 1),
  ],
  camel: () => [
    `M-22 -26Q-26 -22 -24 -18L-20 -18L-16 -10V0H-13V-10L-8 -14H6L10 -10V0H13V-12Q16 -18 18 -24Q22 -32 26 -34L30 -32L28 -30Q24 -28 22 -20Q20 -14 16 -12H14Q12 -24 6 -26Q2 -34 -4 -26Q-8 -34 -14 -28Z`,
    '',
  ],
  saguaro: (o = {}) => {
    const H = o.h || 50;
    return [
      skRect(-3.5, -H, 7, H) +
        skCirc(0, -H, 3.5) +
        `M-3.5 ${-H * 0.4}H-12V${-H * 0.7}a3.2 3.2 0 0 1 6.4 0V${-H * 0.52}H-3.5Z` +
        `M3.5 ${-H * 0.52}H12V${-H * 0.84}a3.2 3.2 0 0 0 -6.4 0V${-H * 0.62}H3.5Z`,
      skRect(-0.5, -H + 2, 1, H - 4),
    ].map((s) => s.replace(/(\d+\.\d{2,})/g, (m) => skN(+m)));
  },
  // Natural stone arch (Arches, Moab).
  rockarch: (o = {}) => {
    const W = o.w || 80,
      H = o.h || 50;
    return [
      `M${-W / 2} 0Q${-W / 2} ${-H} ${-W * 0.1} ${-H}Q${W * 0.45} ${-H * 1.05} ${W / 2} 0H${W * 0.3}Q${W * 0.28} ${-H * 0.62} 0 ${-H * 0.66}Q${-W * 0.3} ${-H * 0.62} ${-W * 0.32} 0Z`,
      '',
    ];
  },
  // Hoodoos: a cluster of stacked rock spires (Bryce, Cappadocia fairy chimneys with o.caps).
  hoodoos: (o = {}) => {
    const n = o.n || 6,
      W = o.w || 120;
    let d = '';
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + (W * (i + 0.5)) / n,
        H = (o.h || 50) * (0.6 + ((i * 53) % 34) / 68),
        w = (o.h || 50) * 0.13 + ((i * 7) % 5);
      d += o.caps
        ? skPoly([
            [x - w, 0],
            [x - w * 0.55, -H * 0.6],
            [x - w * 0.3, -H * 0.86],
            [x, -H],
            [x + w * 0.3, -H * 0.86],
            [x + w * 0.55, -H * 0.6],
            [x + w, 0],
          ])
        : skPoly([
            [x - w, 0],
            [x - w * 0.7, -H * 0.3],
            [x - w, -H * 0.36],
            [x - w * 0.6, -H * 0.62],
            [x - w * 0.8, -H * 0.7],
            [x - w * 0.4, -H],
            [x + w * 0.4, -H],
            [x + w * 0.8, -H * 0.7],
            [x + w * 0.6, -H * 0.62],
            [x + w, -H * 0.36],
            [x + w * 0.7, -H * 0.3],
            [x + w, 0],
          ]);
    }
    return [d, ''];
  },
  // Waterfall: a cliff with falling water cut as vertical lanes (o.w width, o.h height).
  falls: (o = {}) => {
    // Rock either side, the falling water as solid lanes with gaps, and a lip of rock on top.
    const W = o.w || 120,
      H = o.h || 60,
      f = o.fw || W * 0.5;
    let d =
      skPoly([
        [-W / 2, 0],
        [-W / 2, -H + 6],
        [-W * 0.3, -H],
        [-f / 2, -H],
        [-f / 2, 0],
      ]) +
      skPoly([
        [f / 2, 0],
        [f / 2, -H],
        [W * 0.3, -H],
        [W / 2, -H + 8],
        [W / 2, 0],
      ]);
    d += skRect(-f / 2, -H, f, 4);
    for (let x = -f / 2 + 1; x < f / 2 - 1.5; x += 4.4)
      d += skRect(x, -H + 4, 2.2, H - 12 - ((x * 7) % 5));
    d += `M${skN(-f / 2)} 0Q${skN(-f / 4)} -12 0 -8Q${skN(f / 4)} -14 ${skN(f / 2)} 0Z`;
    return [d, ''];
  },
  balloon: (o = {}) => {
    const R = o.r || 12,
      y = -(o.alt || 120);
    return [
      skDome(0, y + R * 0.3, R, R * 1.3) +
        `M${-R} ${y + R * 0.3}Q${-R * 0.7} ${y + R * 1.1} ${-R * 0.25} ${y + R * 1.5}H${R * 0.25}Q${R * 0.7} ${y + R * 1.1} ${R} ${y + R * 0.3}Z` +
        skRect(-R * 0.22, y + R * 1.7, R * 0.44, R * 0.36),
      skRect(-R * 0.3, y + R * 1.5, R * 0.6, R * 0.2) + skRect(-0.7, y - R * 0.9, 1.4, R * 2.3),
    ].map((s) => s.replace(/(\d+\.\d{2,})/g, (m) => skN(+m)));
  },
  sailboat: (o = {}) => {
    const s = o.s || 1;
    return [
      skPoly([
        [-16 * s, -4 * s],
        [16 * s, -4 * s],
        [11 * s, 0],
        [-12 * s, 0],
      ]) +
        skPoly([
          [1 * s, -6 * s],
          [1 * s, -40 * s],
          [15 * s, -7 * s],
        ]) +
        skPoly([
          [-1 * s, -9 * s],
          [-1 * s, -34 * s],
          [-12 * s, -9 * s],
        ]),
      '',
    ];
  },
  // Traditional boat with a curved hull (dhow / longtail / junk with o.junk).
  boat: (o = {}) => [
    `M-24 -8Q-18 0 -8 0H14Q22 -2 28 -12L24 -9Q12 -6 -4 -7Z` +
      (o.junk
        ? skPoly([
            [-12, -9],
            [-14, -34],
            [-2, -36],
            [0, -9],
          ]) +
          skPoly([
            [4, -8],
            [3, -28],
            [14, -30],
            [15, -9],
          ])
        : skPoly([
            [-4, -8],
            [-4, -42],
            [16, -10],
          ])),
    o.junk
      ? skMany([-26, -20, -14], (y) => skRect(-14, y, 14, 1)) +
        skMany([-22, -16], (y) => skRect(3, y, 12, 1))
      : '',
  ],
  moai: (o = {}) => {
    const n = o.n || 3;
    let d = '';
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 22;
      d += skPoly([
        [x - 7, 0],
        [x - 8, -30],
        [x - 9, -40],
        [x - 6, -46],
        [x + 6, -46],
        [x + 7, -40],
        [x + 9, -36],
        [x + 6, -34],
        [x + 7, -26],
        [x + 7, 0],
      ]);
    }
    return [
      skRect(-n * 12, -4, n * 24, 4) + d,
      skMany([...Array(n).keys()], (i) => skRect((i - (n - 1) / 2) * 22 - 5, -38, 7, 1.4)),
    ];
  },
  // Rainforest tree: a broad emergent crown on a tall trunk.
  bigtree: (o = {}) => {
    const H = o.h || 70;
    return [
      skRect(-2, -H * 0.7, 4, H * 0.7) +
        `M-26 ${-H * 0.66}Q-30 ${-H * 0.84} -14 ${-H * 0.86}Q-10 ${-H} 4 ${-H * 0.96}Q18 ${-H} 22 ${-H * 0.84}Q32 ${-H * 0.8} 26 ${-H * 0.66}Z`.replace(
          /(\d+\.\d{2,})/g,
          (m) => skN(+m),
        ),
      '',
    ];
  },
  // Northern lights: three soft bands in the sky (draw with 'a' for the accent colour).
  aurora: () => {
    let d = '';
    for (let i = 0; i < 3; i++)
      d += `M${-180 + i * 30} ${-150 + i * 14}C-80 ${-210 + i * 10} 40 ${-120 + i * 12} 180 ${-190 + i * 14}L180 ${-186 + i * 14}C40 ${-114 + i * 12} -80 ${-204 + i * 10} ${-180 + i * 30} ${-146 + i * 14}Z`;
    return [d, ''];
  },
  // Thatched round huts (East/Southern Africa, Pacific).
  huts: (o = {}) => {
    const n = o.n || 3;
    let d = '';
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 30,
        s = 0.8 + ((i * 3) % 3) * 0.12;
      d +=
        skRect(x - 10 * s, -12 * s, 20 * s, 12 * s) +
        skPoly([
          [x - 15 * s, -11 * s],
          [x, -30 * s],
          [x + 15 * s, -11 * s],
        ]);
    }
    return [d, skMany([...Array(n).keys()], (i) => skArch((i - (n - 1) / 2) * 30, 0, 5, 8))];
  },
  // Houses on stilts over water (Pacific, Southeast Asia, Maldives).
  stilts: (o = {}) => {
    const n = o.n || 3;
    let d = '';
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 34;
      d +=
        skRect(x - 11, -24, 22, 12) +
        skPoly([
          [x - 15, -23],
          [x, -38],
          [x + 15, -23],
        ]) +
        skRect(x - 9, -12, 1.6, 12) +
        skRect(x + 7.4, -12, 1.6, 12) +
        skRect(x - 0.8, -12, 1.6, 12);
    }
    return [d + skRect(-n * 17, -13, n * 34, 1.8), ''];
  },
});

// ---------- Famous landmarks ----------
Object.assign(SKY_MARKS, {
  shard: () => [
    skPoly([
      [-24, 0],
      [-5, -176],
      [-2, -170],
      [0, -186],
      [3, -172],
      [6, -178],
      [24, 0],
    ]),
    skPoly([
      [0, -160],
      [1, -160],
      [12, 0],
      [11, 0],
    ]) +
      skPoly([
        [-8, -110],
        [-7, -110],
        [-16, 0],
        [-17, 0],
      ]),
  ],
  towerbridge: () => {
    const t = (x) =>
      skRect(x - 10, -70, 20, 70) +
      skPoly([
        [x - 10, -70],
        [x - 7, -84],
        [x, -92],
        [x + 7, -84],
        [x + 10, -70],
      ]) +
      skMany([-8, 8], (dx) => skRect(x + dx - 1.5, -94, 3, 26) + skTri(x + dx, -94, 3, 6));
    let d =
      t(-40) +
      t(40) +
      skRect(-30, -62, 60, 7) +
      skRect(-100, -22, 200, 4) +
      skPoly([
        [-100, -18],
        [-50, -48],
        [-50, -44],
        [-100, -16],
      ]) +
      skPoly([
        [100, -18],
        [50, -48],
        [50, -44],
        [100, -16],
      ]);
    const c =
      skMany([-40, 40], (x) => skLancet(x, -26, 7, 20) + skLancet(x, -50, 5, 12)) +
      skRect(-30, -59, 60, 1.2);
    return [d, c];
  },
  pisa: () => {
    let d =
        skPoly([
          [-11, 0],
          [-11, -82],
          [11, -82],
          [11, 0],
        ]) +
        skRect(-8, -92, 16, 10) +
        skDome(0, -92, 8, 4),
      c = '';
    for (let r = 0; r < 7; r++) {
      d += skRect(-12, -10 - r * 11.5, 24, 1.6);
      c += skMany([-6, 0, 6], (x) => skArch(x, -1.5 - r * 11.5, 3, 7.5));
    }
    return [skRot(d, 5.5), skRot(c, 5.5)];
  },
  milanduomo: () => {
    let d = skPoly([
      [-70, 0],
      [-70, -34],
      [-36, -50],
      [0, -62],
      [36, -50],
      [70, -34],
      [70, 0],
    ]);
    for (let x = -66; x <= 66; x += 12)
      d += skPoly([
        [x - 1.6, -34 - (1 - Math.abs(x) / 70) * 28],
        [x, -54 - (1 - Math.abs(x) / 70) * 28],
        [x + 1.6, -34 - (1 - Math.abs(x) / 70) * 28],
      ]);
    d +=
      skPoly([
        [-3, -60],
        [0, -112],
        [3, -60],
      ]) + skCirc(0, -114, 1.6);
    const c =
      skMany([-48, -24, 0, 24, 48], (x) => skLancet(x, -4, x ? 9 : 12, x ? 22 : 28)) +
      skMany([-58, -36, 36, 58], (x) => skLancet(x, -32, 4, 10));
    return [d, c];
  },
  sagrada: () => {
    let d = skRect(-60, -40, 120, 40),
      c = '';
    const sp = (x, h, w = 9) =>
      skPoly([
        [x - w / 2, -36],
        [x - w * 0.32, -h * 0.85],
        [x, -h],
        [x + w * 0.32, -h * 0.85],
        [x + w / 2, -36],
      ]) + skCirc(x, -h - 2, 2.4);
    for (const [x, h] of [
      [-52, 120],
      [-40, 132],
      [40, 132],
      [52, 120],
      [-14, 150],
      [14, 150],
      [0, 190, 16],
    ])
      d += sp(x, h, h > 180 ? 16 : 9);
    for (const [x, h] of [
      [-52, 120],
      [-40, 132],
      [40, 132],
      [52, 120],
      [-14, 150],
      [14, 150],
    ])
      for (let y = 50; y < h - 26; y += 9) c += skRect(x - 1, -y, 2, 4);
    c += skMany([-30, 0, 30], (x) => skLancet(x, -2, 12, 30));
    return [d, c];
  },
  brandenburg: () => {
    let d =
      skRect(-46, -6, 92, 6) +
      skRect(-44, -46, 88, 8) +
      skRect(-24, -52, 48, 6) +
      skRect(-42, -38, 84, 32);
    d +=
      skPoly([
        [-10, -52],
        [-8, -62],
        [8, -62],
        [10, -52],
      ]) + skRect(-1, -66, 2, 4);
    let c = '';
    for (let i = 0; i < 5; i++) c += skRect(-36 + i * 16, -38, 8, 32);
    return [d, c + skRect(-44, -42, 88, 1)];
  },
  empire: () => [
    skSym(-200, [
      [0.6, -200],
      [0.6, -170],
      [3, -168],
      [3, -150],
      [6, -148],
      [6, -138],
      [9, -136],
      [9, -124],
      [12, -122],
      [12, -110],
      [16, -108],
      [16, -92],
      [24, -90],
      [24, 0],
    ]),
    skMany([-14, -7, 0, 7, 14], (x) => skRect(x - 0.6, -88, 1.2, 84)) +
      skMany([-6, 0, 6], (x) => skRect(x - 0.5, -106, 1, 14)),
  ],
  chrysler: () => {
    let d = skRect(-16, -100, 32, 100) + skRect(-11, -118, 22, 18);
    for (let i = 0; i < 5; i++)
      d += skPoly([
        [-11 + i * 2.2, -118 - i * 9],
        [0, -136 - i * 9],
        [11 - i * 2.2, -118 - i * 9],
      ]);
    d += skPoly([
      [-1.2, -150],
      [0, -190],
      [1.2, -150],
    ]);
    let c = '';
    for (let i = 0; i < 5; i++)
      c += skMany([-5, 0, 5], (x) =>
        skPoly([
          [x - 1.2, -116 - i * 9],
          [x, -121 - i * 9],
          [x + 1.2, -116 - i * 9],
        ]),
      );
    return [d, c + skMany([-10, 0, 10], (x) => skRect(x - 0.6, -96, 1.2, 92))];
  },
  onewtc: () => [
    skPoly([
      [-22, 0],
      [-22, -30],
      [-15, -190],
      [15, -190],
      [22, -30],
      [22, 0],
    ]) + skRect(-0.8, -232, 1.6, 42),
    skPoly([
      [0, -186],
      [-14, -32],
      [-13, -32],
      [0, -180],
    ]) +
      skPoly([
        [0, -186],
        [14, -32],
        [13, -32],
        [0, -180],
      ]),
  ],
  liberty: () => [
    skPoly([
      [-16, 0],
      [-12, -38],
      [12, -38],
      [16, 0],
    ]) +
      skRect(-9, -44, 18, 6) +
      skPoly([
        [-6, -44],
        [-7, -72],
        [-4, -86],
        [4, -86],
        [6, -72],
        [7, -44],
      ]) +
      skCirc(0, -90, 4) +
      skPoly([
        [-3, -93],
        [-8, -100],
        [-2, -96],
        [0, -103],
        [2, -96],
        [8, -100],
        [3, -93],
      ]) +
      skPoly([
        [4, -80],
        [6, -112],
        [9, -112],
        [8, -80],
      ]) +
      skPoly([
        [5, -112],
        [7.5, -122],
        [10, -112],
      ]),
    skMany([-8, -3, 2, 7], (x) => skRect(x, -32, 2, 24)),
  ],
  spaceneedle: () => [
    skPoly([
      [-12, 0],
      [-3, -110],
      [3, -110],
      [12, 0],
      [9, 0],
      [0, -96],
      [-9, 0],
    ]) +
      skPoly([
        [-22, -116],
        [-6, -110],
        [6, -110],
        [22, -116],
        [16, -124],
        [-16, -124],
      ]) +
      skRect(-1, -150, 2, 26),
    skRect(-19, -118.5, 38, 1.4),
  ],
  cntower: () => [
    skPoly([
      [-8, 0],
      [-3.4, -138],
      [3.4, -138],
      [8, 0],
    ]) +
      skPoly([
        [-12, -136],
        [-14, -142],
        [-10, -150],
        [10, -150],
        [14, -142],
        [12, -136],
      ]) +
      skRect(-4, -168, 8, 8) +
      skPoly([
        [-2, -160],
        [-1, -214],
        [1, -214],
        [2, -160],
      ]),
    skRect(-14, -144, 28, 1.4) + skRect(-0.5, -126, 1, 110),
  ],
  willis: () => [
    skRect(-24, -110, 48, 110) +
      skRect(-24, -150, 32, 40) +
      skRect(-8, -186, 32, 76) +
      skRect(-8, -196, 16, 10) +
      skRect(-4, -214, 1.4, 18) +
      skRect(3, -210, 1.4, 14),
    skRect(-8.6, -150, 1.2, 150) + skRect(7.4, -186, 1.2, 186),
  ],
  transamerica: () => [
    skPoly([
      [-15, 0],
      [-2.5, -160],
      [0, -174],
      [2.5, -160],
      [15, 0],
    ]) +
      skPoly([
        [-14, -60],
        [-20, -82],
        [-11, -82],
      ]) +
      skPoly([
        [14, -60],
        [20, -82],
        [11, -82],
      ]),
    skRect(-0.5, -150, 1, 146),
  ],
  opera: () => {
    const shell = (x, w, h, t = 1) =>
      `M${skN(x)} 0Q${skN(x + w * 0.1 * t)} ${skN(-h * 0.9)} ${skN(x + w * t)} ${skN(-h)}Q${skN(x + w * 0.75 * t)} ${skN(-h * 0.4)} ${skN(x + w * 0.9 * t)} 0Z`;
    const d =
      skRect(-80, -10, 170, 10) +
      shell(-70, 44, 54) +
      shell(-38, 40, 64) +
      shell(-8, 38, 58) +
      shell(28, 32, 48) +
      shell(52, 28, 38) +
      shell(70, 18, 24);
    return [d, skRect(-80, -6, 170, 1.2)];
  },
  harbourbridge: () => {
    const W = 280;
    let d =
      skRect(-W / 2, -26, W, 4) + skRect(-W / 2 - 4, -46, 16, 46) + skRect(W / 2 - 12, -46, 16, 46);
    d += `M${-W / 2 + 12} -24Q0 -150 ${W / 2 - 12} -24L${W / 2 - 22} -24Q0 -128 ${-W / 2 + 22} -24Z`;
    d += `M${-W / 2 + 12} -40Q0 -168 ${W / 2 - 12} -40L${W / 2 - 12} -36Q0 -162 ${-W / 2 + 12} -36Z`;
    let c = skArch(-W / 2 + 4, -4, 6, 18) + skArch(W / 2 - 4, -4, 6, 18);
    for (let x = -W / 2 + 30; x < W / 2 - 20; x += 14)
      d += skRect(
        x - 0.6,
        -24 - (1 - Math.pow(x / (W / 2), 2)) * 60,
        1.2,
        (1 - Math.pow(x / (W / 2), 2)) * 60,
      );
    return [d, c];
  },
  burjkhalifa: () => {
    const segs = [
      [0.5, -232],
      [0.5, -214],
      [1.6, -212],
      [1.6, -196],
      [3, -194],
      [3, -176],
      [5, -174],
      [5, -150],
      [7.5, -148],
      [7.5, -122],
      [10, -120],
      [10, -94],
      [13, -92],
      [13, -64],
      [16, -62],
      [16, -34],
      [19, -32],
      [19, 0],
    ];
    return [
      skSym(-232, segs),
      skRect(-0.6, -200, 1.2, 196) + skMany([-9, 9], (x) => skRect(x - 0.5, -88, 1, 84)),
    ];
  },
  burjalarab: () => [
    `M-20 0V-8H-14Q-12 -100 18 -146L22 -146V-8H26V0Z` +
      skRect(16, -162, 1.6, 16) +
      skPoly([
        [18, -112],
        [40, -110],
        [40, -104],
        [18, -104],
      ]),
    `M-6 -12Q-4 -90 16 -132V-12Z`,
  ],
  petronas: () => {
    const t = (x) =>
      skSym(-176, [
        [0.6, -176],
        [0.6, -150],
        [3, -148],
        [3, -138],
        [5.5, -136],
        [5.5, -122],
        [8, -120],
        [8, -102],
        [10.5, -100],
        [10.5, -80],
        [13, -78],
        [13, 0],
      ]).replace(/(-?\d+(\.\d+)?) (-?\d+(\.\d+)?)/g, (m, a, _, b) => `${skN(+a + x)} ${b}`);
    return [
      t(-26) + t(26) + skRect(-14, -84, 28, 4),
      skRect(-26.6, -130, 1.2, 126) + skRect(25.4, -130, 1.2, 126),
    ];
  },
  mbs: () => {
    const tw = (x) =>
      skPoly([
        [x - 10, 0],
        [x - 9, -100],
        [x + 9, -104],
        [x + 10, 0],
      ]);
    let d = tw(-50) + tw(0) + tw(50) + `M-70 -112Q-72 -104 -66 -102H70Q76 -104 74 -112Z`;
    return [d, skMany([-50, 0, 50], (x) => skRect(x - 0.5, -96, 1, 92))];
  },
  supertrees: () => {
    let d = '';
    for (const [x, h] of [
      [-36, 64],
      [-10, 90],
      [16, 74],
      [40, 56],
    ])
      d += skPoly([
        [x - 3, 0],
        [x - 1.6, -h * 0.7],
        [x - 13, -h],
        [x + 13, -h],
        [x + 1.6, -h * 0.7],
        [x + 3, 0],
      ]);
    return [d + skRect(-40, -64, 60, 1.6), ''];
  },
  bocTower: () => [
    skPoly([
      [-20, 0],
      [-20, -120],
      [-10, -150],
      [2, -170],
      [12, -150],
      [20, -128],
      [20, 0],
    ]) +
      skRect(-1, -200, 1.4, 30) +
      skRect(4, -190, 1.4, 22),
    skPoly([
      [0, -10],
      [-18, -40],
      [0, -70],
      [18, -40],
    ]).replace(/Z$/, 'Z') +
      skPoly([
        [-1, -76],
        [-18, -104],
        [-1, -132],
      ]) +
      skPoly([
        [1, -76],
        [18, -104],
        [1, -132],
      ]),
  ],
  pearltower: () => [
    skCirc(0, -48, 18) +
      skCirc(0, -134, 12) +
      skCirc(0, -174, 5) +
      skRect(-3.4, -200, 6.8, 140) +
      skRect(-0.7, -226, 1.4, 26) +
      skPoly([
        [-26, 0],
        [-4, -40],
        [-1, -38],
        [-20, 0],
      ]) +
      skPoly([
        [26, 0],
        [4, -40],
        [1, -38],
        [20, 0],
      ]) +
      skRect(-13, -66, 4, 66) +
      skRect(9, -66, 4, 66),
    skRect(-18, -49, 36, 1.4) + skRect(-12, -135, 24, 1.4),
  ],
  shanghaitower: () => [
    `M-22 0Q-24 -120 -10 -230Q2 -232 14 -222Q20 -110 22 0Z`,
    `M10 -220Q12 -120 6 -4H8Q16 -120 12 -220Z`,
  ],
  taipei101: () => {
    const segs = [
      [0.5, -232],
      [0.5, -205],
      [3, -203],
      [3, -196],
      [7, -196],
    ];
    let y = -196;
    for (let i = 0; i < 8; i++) (segs.push([10, y + 20], [7.5, y + 20.5]), (y += 21));
    segs.push([14, y + 2], [14, -30], [17, -28], [17, 0]);
    return [
      skSym(-232, segs),
      skMany([...Array(8).keys()], (i) => skRect(-8, -175 + i * 21 - 1, 16, 1)) + skCirc(0, -40, 4),
    ];
  },
  christ: () => [
    skPoly([
      [-4, 0],
      [-6, -46],
      [-38, -52],
      [-38, -56],
      [-6, -58],
      [-4, -64],
      [4, -64],
      [6, -58],
      [38, -56],
      [38, -52],
      [6, -46],
      [4, 0],
    ]) +
      skCirc(0, -68, 4.4) +
      skRect(-7, -6, 14, 6),
    skRect(-0.5, -44, 1, 36),
  ],
  indiagate: () => [
    skRect(-22, -64, 44, 64) +
      skRect(-25, -70, 50, 6) +
      skRect(-14, -78, 28, 8) +
      skDome(0, -78, 8, 4),
    skArch(0, 0, 18, 42) + skRect(-22, -54, 44, 1.2) + skRect(-25, -66, 50, 1),
  ],
  qutub: () => {
    const segs = [
      [2.6, -120],
      [3.4, -100],
      [6, -98],
      [6, -96],
      [5, -96],
      [7, -74],
      [9, -72],
      [9, -70],
      [8, -70],
      [10.5, -42],
      [12.5, -40],
      [12.5, -38],
      [11.5, -38],
      [14, 0],
    ];
    return [
      skSym(-124, [[1, -124], [1.4, -120], ...segs]),
      skMany([-6, -2, 2, 6], (x) => skRect(x - 0.5, -36, 1, 32)),
    ];
  },
  gatewayindia: () => [
    skRect(-40, -54, 80, 54) +
      skRect(-30, -64, 60, 10) +
      skMany([-34, 34], (x) => skRect(x - 6, -76, 12, 22) + skDome(x, -76, 6, 6, 3)) +
      skMany([-14, 0, 14], (x) => skDome(x, -64, 4, 4, 2)),
    skLancet(0, 0, 22, 44) +
      skLancet(-30, -16, 8, 18) +
      skLancet(30, -16, 8, 18) +
      skLancet(-30, -40, 6, 10) +
      skLancet(30, -40, 6, 10),
  ],
  belem: () => [
    skRect(-14, -56, 28, 56) +
      skCren(-14, 14, -56, 3) +
      skRect(-9, -76, 18, 20) +
      skCren(-9, 9, -76, 2.5) +
      skMany([-12, 12], (x) => skRect(x - 2.5, -64, 5, 8) + skDome(x, -64, 2.5, 4, 2)) +
      skRect(14, -24, 30, 24) +
      skCren(14, 44, -24, 3),
    skArch(0, -40, 8, 10) +
      skArch(-4, -62, 3, 6) +
      skArch(4, -62, 3, 6) +
      skMany([20, 29, 38], (x) => skArch(x, -8, 3, 8)),
  ],
  parliamenthu: () => {
    let d =
      skRect(-110, -34, 220, 34) +
      skRect(-24, -60, 48, 26) +
      skDome(0, -60, 22, 26) +
      skPoly([
        [-3, -84],
        [0, -112],
        [3, -84],
      ]);
    for (const x of [-100, -70, -40, 40, 70, 100])
      d += skRect(x - 3, -50, 6, 16) + skTri(x, -50, 7, 12);
    const c =
      skMany([-90, -75, -60, -45, 45, 60, 75, 90], (x) => skLancet(x, -6, 5, 16)) +
      skMany([-12, -4, 4, 12], (x) => skLancet(x, -40, 3, 12)) +
      skRect(-110, -26, 220, 1);
    return [d, c];
  },
  atomium: () => {
    let d = '';
    const pts = [
      [0, -18],
      [0, -112],
      [-26, -48],
      [26, -48],
      [-26, -82],
      [26, -82],
      [0, -65],
    ];
    for (const [x, y] of pts.slice(1))
      d += skPoly([
        [-1.2, -65],
        [x - 1.2, y],
        [x + 1.2, y],
        [1.2, -65],
      ]);
    d +=
      skPoly([
        [-1.6, 0],
        [-1.6, -65],
        [1.6, -65],
        [1.6, 0],
      ]) +
      skPoly([
        [-26, 0],
        [-22, -40],
        [-20, -40],
        [-22, 0],
      ]) +
      skPoly([
        [26, 0],
        [22, -40],
        [20, -40],
        [22, 0],
      ]);
    for (const [x, y] of pts.slice(1)) d += skCirc(x, y, 9);
    return [d, skMany(pts.slice(1), ([x, y]) => skRect(x - 8, y - 0.6, 16, 1.2))];
  },
  treasury: () => {
    let d = `M-70 0V-150Q-50 -170 0 -172Q50 -170 70 -150V0Z`;
    let c =
      skMany([-26, -14, 14, 26], (x) => skRect(x - 4, -48, 8, 48)) +
      skRect(-6, -40, 12, 40) +
      skRect(-38, -56, 76, 3) +
      skPoly([
        [-38, -59],
        [0, -74],
        [38, -59],
      ]);
    c +=
      skMany([-24, 24], (x) => skRect(x - 7, -120, 14, 46)) +
      skRect(-6, -122, 12, 48) +
      skPoly([
        [-8, -122],
        [0, -132],
        [8, -122],
      ]);
    return [d, c];
  },
  capitol: () => SKY_MARKS.bigdome({ r: 26, body: 150, cols: true }),
  kingdomcentre: () => [
    skPoly([
      [-20, 0],
      [-20, -110],
      [-8, -170],
      [8, -170],
      [20, -110],
      [20, 0],
    ]),
    `M-11 -150Q0 -116 11 -150L7 -168H-7Z`,
  ],
  sphere: () => [
    skDome(0, -10, 40, 76) +
      skPoly([
        [-40, -10],
        [-38, 0],
        [38, 0],
        [40, -10],
      ]),
    skMany([0.2, 0.4, 0.6, 0.8], (t) =>
      skRect(
        -40 * Math.sqrt(1 - Math.pow(1 - t, 2)),
        -10 - 76 * t,
        80 * Math.sqrt(1 - Math.pow(1 - t, 2)),
        1,
      ),
    ),
  ],
  scottmon: () => [
    skSym(-110, [
      [0.6, -110],
      [3, -84],
      [6, -82],
      [6, -76],
      [8, -60],
      [12, -58],
      [12, -50],
      [15, -48],
      [18, 0],
    ]) +
      skMany([-14, 14], (x) =>
        skPoly([
          [x - 2, -40],
          [x, -66],
          [x + 2, -40],
        ]),
      ),
    skLancet(0, 0, 16, 34) + skLancet(0, -50, 5, 12) + skLancet(0, -68, 3, 8),
  ],
  genbaku: () => {
    const d =
      skRect(-34, -38, 68, 38) +
      skRect(-12, -56, 24, 18) +
      `M-12 -56Q-12 -76 0 -78Q12 -76 12 -56H10Q10 -74 0 -76Q-10 -74 -10 -56Z` +
      skRect(-1, -78, 2, 22) +
      skPoly([
        [-10, -64],
        [10, -64],
        [10, -63],
        [-10, -63],
      ]);
    return [
      d,
      skMany([-26, -18, 18, 26], (x) => skRect(x - 2, -32, 4, 8)) +
        skMany([-26, -18, 18, 26], (x) => skRect(x - 2, -18, 4, 8)) +
        skRect(-8, -52, 16, 10) +
        skPoly([
          [34, -38],
          [22, -38],
          [34, -20],
        ]),
    ];
  },
  porttower: () => [
    `M-12 0Q-2 -60 -10 -120H10Q2 -60 12 0Z` + skRect(-11, -126, 22, 6) + skRect(-1, -136, 2, 10),
    skMany([0.2, 0.4, 0.6, 0.8], (t) => skRect(-10, -t * 120, 20, 1)),
  ],
  // Twisting tower with a crown (generic modern landmark; o.h)
  spire: (o = {}) => {
    const H = o.h || 150;
    return [
      skPoly([
        [-14, 0],
        [-12, -H * 0.82],
        [0, -H],
        [12, -H * 0.82],
        [14, 0],
      ]),
      skRect(-0.6, -H * 0.8, 1.2, H * 0.76),
    ];
  },
  // A slender modern landmark tower with stepped top (generic for city centres).
  tower: (o = {}) => {
    const H = o.h || 130,
      w = o.w || 22;
    return [
      skRect(-w / 2, -H, w, H) +
        skRect(-w * 0.3, -H - 10, w * 0.6, 10) +
        skRect(-0.6, -H - 28, 1.2, 18),
      skRect(-0.7, -H + 6, 1.4, H - 12),
    ];
  },
  angel: () => [
    skRect(-10, -16, 20, 16) +
      skRect(-4, -96, 8, 80) +
      skRect(-6, -98, 12, 3) +
      skPoly([
        [-2, -98],
        [-1, -112],
        [-9, -110],
        [-2, -116],
        [0, -124],
        [2, -116],
        [9, -110],
        [1, -112],
        [2, -98],
      ]),
    skRect(-10, -10, 20, 1) + skMany([0.3, 0.6], (t) => skRect(-4, -16 - 80 * t, 8, 1)),
  ],
  // Huayna Picchu over Machu Picchu terraces is land; this is a fortress-church (Cusco cathedral).
  colonial: (o = {}) => {
    const W = o.w || 80;
    let d = skRect(-W / 2, -34, W, 34) + skTri(0, -34, W * 0.36, 10);
    for (const x of [-W / 2 + 8, W / 2 - 8])
      d += skRect(x - 8, -66, 16, 66) + skDome(x, -66, 6, 8, 5) + skRect(x - 9, -52, 18, 2);
    return [
      d,
      skArch(0, 0, 12, 22) +
        skMany([-W / 2 + 8, W / 2 - 8], (x) => skArch(x, -54, 6, 10)) +
        skCirc(0, -28, 3),
    ];
  },
});
// Turn a path's absolute points about the origin by deg degrees (only M/L/Q/C/Z/H/V/A shapes we draw
// with M/L/Z, which is what skRot is used on).
function skRot(d, deg) {
  const r = (deg * Math.PI) / 180,
    cs = Math.cos(r),
    sn = Math.sin(r);
  // expand H/V/arches first by converting rect & arch helpers' commands
  let px = 0,
    py = 0;
  return d.replace(/([MLHVQCAZ])([^MLHVQCAZa-z]*)/g, (m, c, a) => {
    const n = a.trim()
      ? a
          .trim()
          .split(/[\s,]+/)
          .map(Number)
      : [];
    const T = (x, y) => `${skN(x * cs - y * sn)} ${skN(x * sn + y * cs)}`;
    if (c === 'Z') return 'Z';
    if (c === 'H') return ((px = n[0]), 'L' + T(px, py));
    if (c === 'V') return ((py = n[0]), 'L' + T(px, py));
    if (c === 'A')
      return (
        (px = n[5]),
        (py = n[6]),
        `A${n[0]} ${n[1]} ${n[2] + deg} ${n[3]} ${n[4]} ${T(px, py)}`
      );
    const out = [];
    for (let i = 0; i < n.length; i += 2) out.push(T(n[i], n[i + 1]));
    px = n[n.length - 2];
    py = n[n.length - 1];
    return c + out.join(' ');
  });
}

Object.assign(SKY_MARKS, {
  geyser: (o = {}) => {
    // A narrow jet opening into a cloud of steam (circles), with the steam's folds cut in.
    const H = o.h || 90;
    let d =
      skPoly([
        [-20, 0],
        [-12, -6],
        [12, -6],
        [20, 0],
      ]) +
      skPoly([
        [-3, -5],
        [-2, -H * 0.6],
        [2, -H * 0.6],
        [3, -5],
      ]);
    for (const [x, y, r] of [
      [0, 0.62, 0.1],
      [-6, 0.72, 0.12],
      [7, 0.75, 0.11],
      [-2, 0.86, 0.13],
      [10, 0.88, 0.09],
      [-12, 0.84, 0.08],
    ])
      d += skCirc(x, -H * y, H * r);
    return [d, skMany([0.7, 0.8], (t) => skRect(-H * 0.12, -H * t, H * 0.24, 1))];
  },
  // White travertine terraces stepping down a hill (Pamukkale).
  terraces: (o = {}) => {
    const W = o.w || 200,
      n = 6;
    let d = '',
      c = '';
    for (let i = 0; i < n; i++) {
      const w = W * (1 - i * 0.14),
        y = -i * 9;
      d += `M${skN(-w / 2)} ${y}Q${skN(-w / 2)} ${y - 9} ${skN(-w / 2 + 8)} ${y - 9}H${skN(w / 2 - 8)}Q${skN(w / 2)} ${y - 9} ${skN(w / 2)} ${y}Z`;
      c += skRect(-w / 2 + 6, y - 7.5, w - 12, 1.2);
    }
    return [d, c];
  },
  deadtree: () => [
    `M-2 0L-1.5 -20L-14 -34L-12 -36L-1 -25L-2 -44L1 -44L1.5 -24L12 -38L14 -36L2 -18L2 0Z`,
    '',
  ],
  abraj: () => {
    let d =
      skRect(-60, -70, 120, 70) +
      skRect(-20, -150, 40, 80) +
      skRect(-16, -186, 32, 36) +
      skRect(-12, -200, 24, 14) +
      skPoly([
        [-8, -200],
        [-2, -228],
        [2, -228],
        [8, -200],
      ]);
    d +=
      skRect(-50, -108, 22, 38) +
      skRect(28, -108, 22, 38) +
      `M-4 -236a5 5 0 1 0 8 -2a4 4 0 1 1 -8 2Z`;
    return [
      d,
      skCirc(0, -168, 11) +
        skRect(-0.6, -176, 1.2, 8) +
        skRect(-0.6, -168.6, 6, 1.2) +
        skRect(-60, -40, 120, 1.2),
    ];
  },
  stari: () => [
    skRect(-62, -46, 16, 46) +
      skRect(46, -46, 16, 46) +
      skTri(-54, -46, 18, 10) +
      skTri(54, -46, 18, 10) +
      `M-46 -30Q0 -92 46 -30V-22Q0 -82 -46 -22Z` +
      skRect(-80, -30, 34, 30) +
      skRect(46, -30, 34, 30),
    skArch(-54, -6, 6, 14) + skArch(54, -6, 6, 14),
  ],
  // A little white church with a dome (Greek islands); 'a' paints the dome.
  chapel: (o = {}) => [
    o.domeOnly
      ? skDome(0, -24, 10, 11, 4)
      : skRect(-14, -24, 28, 24) +
        skDome(0, -24, 10, 11, 4) +
        skRect(12, -36, 6, 12) +
        skTri(15, -36, 6, 4),
    o.domeOnly ? '' : skArch(0, 0, 6, 12) + skArch(15, -26, 2.4, 5),
  ],
  gondola: () => [
    `M-34 -4Q-20 2 10 -1Q26 -3 34 -14L36 -16L35 -12Q30 -2 12 2Q-20 4 -38 -2Z` +
      skPoly([
        [-36, -2],
        [-40, -10],
        [-38, -10],
        [-34, -4],
      ]) +
      skPoly([
        [18, -4],
        [22, -30],
        [23.4, -30],
        [20, -4],
      ]),
    '',
  ],
  belfry: (o = {}) => {
    const H = o.h || 120;
    let d =
      skRect(-12, -H * 0.62, 24, H * 0.62) +
      skRect(-9, -H * 0.84, 18, H * 0.22) +
      skPoly([
        [-9, -H * 0.84],
        [-5, -H * 0.94],
        [0, -H],
        [5, -H * 0.94],
        [9, -H * 0.84],
      ]) +
      skMany([-12, 12], (x) => skRect(x - 2, -H * 0.68, 4, 6));
    return [
      d,
      skLancet(0, -H * 0.66, 6, H * 0.12) +
        skLancet(-4, -H * 0.42, 3, H * 0.1) +
        skLancet(4, -H * 0.42, 3, H * 0.1) +
        skRect(-12, -H * 0.52, 24, 1) +
        skArch(0, 0, 8, 14),
    ];
  },
  // Rock-hewn church in the shape of a cross, seen from the side as a block with a cross on top.
  rockchurch: () => [
    skPoly([
      [-34, 0],
      [-34, -30],
      [34, -30],
      [34, 0],
    ]) +
      skRect(-3, -48, 6, 18) +
      skRect(-9, -42, 18, 5),
    skMany([-20, 0, 20], (x) => skArch(x, -4, 6, 14)) +
      skMany([-26, 26], (x) => skArch(x, -20, 4, 6)),
  ],
});
// The spotted pumpkin on its pier (Naoshima).
SKY_MARKS.pumpkin = () => {
  let c = '';
  for (const [x, y, r] of [
    [-12, -16, 2.6],
    [-4, -22, 3],
    [5, -21, 2.8],
    [13, -15, 2.4],
    [-14, -8, 2],
    [0, -12, 2.6],
    [11, -7, 2.2],
    [-6, -6, 1.8],
    [-1, -29, 1.6],
  ])
    c += skCirc(x, y, r);
  return [
    skRect(-40, -2, 80, 2) +
      `M-20 -2Q-24 -20 -10 -28Q-4 -30 0 -27Q4 -30 10 -28Q24 -20 20 -2Z` +
      skRect(-1.6, -34, 3.2, 7),
    c,
  ];
};
