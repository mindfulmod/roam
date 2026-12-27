// A finished trip to keep or give: one picture of it, and a small book to print.
//   The picture (8 x 10): the trip's name, up to four of your photos, its stamps, and one road that
//     winds down the page through every city, each city's drawn skyline standing on it.
//     The small things you spotted on the way are stuck between the two.
//   The book: a cover, the way you went on a map, the days with their photos, places, notes and what
//     you spotted, and the stamps. As a PDF whose pages are half a sheet of the paper sold where you live, or laid
//     out two to a side so a home printer's sheets fold into a booklet.
// Everything is drawn on this phone and saved as a file; nothing is sent anywhere. Only your own
// photos are used, never the guide's: those need a credit beside them. Photos hidden on a shared trip
// stay out, and the friends' photos and notes come in only when you ask for them.
// The hosted build serves this file on its own (KEEP_FILE), fetched the first time it is needed
// (keepsakeLoad in src/wrapup.js), with the skyline drawings.
const KS_INK = '#2a2724',
  KS_SOFT = '#6f675e',
  KS_ORANGE = '#c8501f',
  KS_CREAM = '#f6f1e7',
  KS_PICS = 4,
  KS_BOOK_W = 1240,
  KS_M = 100;
// Paper is always light, so the drawings wear their light colours whatever the app's theme.
const KS_SKY_CSS =
  '.sk-night{display:none}.sk-sun,.sk-acc{fill:#c8501f}.sk-l0{fill:#f1dccd}.sk-l1{fill:#e9c7ae}.sk-back{fill:#e2b9a0}' +
  '.sk-water{fill:#d99a78}.sk-mid{fill:#c99273}.sk-front{fill:#2a2724}.sk-road,.sk-line{display:none}' +
  '.sk-own path{fill:currentColor}.sk-own .sk-ln{fill:none;stroke:currentColor;stroke-linejoin:round}' +
  '.sk-tf,.sk-to{color:#2a2724}.sk-ts{color:#6f5a4e}.sk-tl{color:PAPER}.sk-tw{color:#c99273}' +
  '.sk-ta{color:#c8501f}.sk-ty{color:#d99a2b}.sk-te{color:#4d6b4a}.sk-tb{color:#3f6d8c}.sk-tk{color:#171513}' +
  '.sk-own .sk-to:not(.sk-ln){fill:PAPER;stroke:currentColor;stroke-width:1.5;stroke-linejoin:round}';
// The month's own colours (src/seasons.css), light like the rest.
const KS_SEASON_CSS =
  '.sk-snow{fill:#cfdde5}.sk-deep .sk-l0{fill:#e2e8ea}.sk-deep .sk-l1{fill:#d3dcdf}.sk-cap{fill:#eaf1f5}' +
  '.sk-iced path,.sk-iced .sk-to:not(.sk-ln){color:#cfdde5!important;fill:#cfdde5!important}.sk-iced .sk-ln{fill:none!important}' +
  '.sk-wood,.sk-stem,.sk-rain,.sk-shimmer,.sk-glow{fill:none;stroke-linecap:round;stroke-linejoin:round}' +
  '.sk-wood{stroke:#6f5a4e}.sk-stem{stroke:#4d6b4a}.sk-rain{stroke:#7d9fb3;stroke-width:1.7}.sk-cloud{fill:#c8d3d8}' +
  '.sk-glow{stroke:#c8501f;opacity:.32}.sk-shimmer{stroke:#c8501f;opacity:.5}.sk-flakes{fill:#a9bfcb}' +
  '.sk-fresh{fill:#a9b876}.sk-green,.sk-yellow-lit{fill:#7d9470}.sk-pink,.sk-fl-p{fill:#eda9b6}.sk-pink-lit{fill:#f8d0d6}.sk-white{fill:#7d9470}.sk-white-lit{fill:#fff}.sk-drift.sk-white{fill:#a9bfcb}' +
  '.sk-violet,.sk-fl-v{fill:#9c7fc0}.sk-red,.sk-gold2{fill:#c9402a}' +
  '.sk-yellow,.sk-gold1,.sk-fl-y,.sk-lamps,.sk-star{fill:#d99a2b}.sk-gold,.sk-fl-a{fill:#e7764b}.sk-fl-b{fill:#3f6d8c}' +
  '.sk-fresh-lit,.sk-green-lit,.sk-violet-lit,.sk-red-lit,.sk-gold-lit{fill:#fff;opacity:.22}' +
  '.sk-aur{opacity:.42}.sk-ae{fill:#5fa58a}.sk-ab{fill:#3f6d8c}';
const KS_STAMP_CSS =
  'circle,rect,polygon,path:not([stroke="none"]){fill:none;stroke:currentColor;stroke-width:3}' +
  '.thin{stroke-width:1!important}.dash{stroke-dasharray:3 2.5}' +
  '.perf{stroke-width:5!important;stroke-dasharray:1.6 3.2}' +
  'text{fill:currentColor;font-weight:800}.rim{font-size:13px;letter-spacing:.12em}' +
  '.city{font-size:15px;letter-spacing:.04em}.city.long{font-size:13px}.date{font-size:7.5px;letter-spacing:.1em}';

// ------------------------------------------------------------------------------ what goes in it
// One shape for a trip told as a story and one put on by hand, whatever is known of each.
function ksFromStory(m) {
  const id = m.id,
    st = m.st,
    keep = wuGet(id).keep,
    me = st.me || stMe(),
    mineOnly = Boolean(st.shared) && !keep.all,
    ours = (x) => !mineOnly || (x.by?.id || x.by) === me,
    hidden = new Set(m.stops.flatMap((s) => s.photos.filter((x) => x.hidden).map((x) => x.id))),
    inStory = new Set(m.stops.flatMap((s) => s.photos.filter(ours).map((x) => x.id))),
    spotted = spStoryDays(m);
  const days = m.days.map((d) => {
    const stops = d.rows.filter((r) => !r.leg),
      all = st.dayPhotos?.[d.date] || stops.flatMap((s) => s.photos.filter(ours).map((x) => x.id));
    return {
      no: d.no,
      date: d.date,
      city: d.city,
      cityId: stops[0]?.cityId || '',
      feel: d.feel || '',
      best: Boolean(d.best),
      rows: stops.map((s) => ({
        t: s.in,
        name: s.name,
        note: mineOnly ? s.myNote : s.note,
      })),
      photos: all.filter((x) => PHOTO[x]?.own && !hidden.has(x)),
      spots: keep.spots ? spotted[d.i] || [] : [],
    };
  });
  const cities = m.cityIds.filter(validCity).map((cid) => {
    const on = m.stops.filter((s) => s.cityId === cid),
      ds = on.map((s) => s.dayNo),
      a = Math.min(...ds),
      b = Math.max(...ds);
    return {
      c: C[cid],
      when: m.days.length < 2 ? '' : a === b ? `Day ${a}` : `Days ${a}–${b}`,
      stamp: stDate(m.days[on[0].day].date, { day: 'numeric', month: 'short', year: 'numeric' }),
      // The skyline is drawn as it was that month.
      month: Number(m.days[on[0].day].date.slice(5, 7)),
      n: on.length,
    };
  });
  const path = m.stops.map((s) => s.cityId).filter((x, i, l) => validCity(x) && x !== l[i - 1]);
  const people = stPeople(st)
    .map((t) => t.name.replace(/ \(you\)$/, ''))
    .filter((n) => n !== 'You');
  return {
    id,
    title: st.title,
    // A line nobody wrote says nothing on paper.
    line: /^Logged /.test(st.blurb || '') ? '' : st.blurb || '',
    when: stRange(m),
    days,
    cities,
    path,
    people,
    shared: Boolean(st.shared),
    all: keep.all,
    // Whether there is anything to ask about, shown or not.
    spotted: Object.keys(spotted).length > 0,
    cover: st.cover,
    poster: poOfStory(id),
    chosen: inStory,
    sums: [
      [stSpan(m), stSpan(m) === 1 ? 'day' : 'days'],
      [cities.length, cities.length === 1 ? 'city' : 'cities'],
      [m.stops.length, m.stops.length === 1 ? 'place' : 'places'],
    ],
  };
}
// A trip from before the app: its cities, when it was as far as you know, and its few photos.
function ksFromPast(p) {
  const cities = p.cities.filter(validCity).map((cid) => ({
    c: C[cid],
    when: '',
    stamp: ptShort(p),
    month: p.rough && p.rough !== 'month' ? 0 : Number(p.from.slice(5, 7)),
    n: 1,
  }));
  return {
    id: 'past-' + p.id,
    title: clNames(p.cities),
    line: '',
    when: ptLabel(p),
    days: [{ photos: p.photos.filter((x) => PHOTO[x]?.own), rows: [] }],
    cities,
    path: cities.map((x) => x.c.id),
    people: [],
    shared: false,
    past: true,
    cover: p.photos[0],
    poster: poSpec({
      key: 'past:' + p.id,
      cities: p.cities.map((id) => ({ id, days: 1 })),
      from: p.from,
      who: [poMe()],
    }),
    chosen: new Set(p.photos),
    sums: [],
  };
}
const ksAllPhotos = (k) => [...new Set(k.days.flatMap((d) => d.photos))];
// The book's photos: the ones in the story, less those you took out, plus those you put in.
function ksBookPics(k) {
  const v = wuGet(k.id).keep;
  return new Set(
    ksAllPhotos(k).filter((x) => (k.chosen.has(x) ? !v.off.includes(x) : v.on.includes(x))),
  );
}
// The picture's four: yours if you chose, else the cover, then one from each city, then the rest
// spread over the days.
function ksPicturePics(k) {
  const all = ksAllPhotos(k),
    v = wuGet(k.id).keep;
  if (v.pic) return v.pic.filter((x) => all.includes(x)).slice(0, KS_PICS);
  const from = k.days.map((d) => ({ d, l: d.photos.filter((x) => k.chosen.has(x)) })),
    out = all.includes(k.cover) ? [k.cover] : [],
    seen = new Set(from.filter((x) => x.l.includes(k.cover)).map((x) => x.d.cityId));
  const take = (x) => x && !out.includes(x) && out.push(x);
  for (const { d, l } of from)
    if (l.length && !seen.has(d.cityId)) {
      seen.add(d.cityId);
      take(l[0]);
    }
  for (let i = 0; i < 9; i++) for (const { l } of from) take(l[i]);
  return out.slice(0, KS_PICS);
}

// What you spotted, as drawings: they come with the cities' details, so only after ksReady.
const ksSpots = (d) => (d.spots || []).map(spById).filter(Boolean);
// The picture's few: one from each day, then the rest in turn.
function ksPictureSpots(k, most = 7) {
  const days = k.days.map(ksSpots),
    out = [];
  for (let i = 0; days.some((l) => l[i]); i++) for (const l of days) if (l[i]) out.push(l[i]);
  return out.slice(0, most);
}

// ------------------------------------------------------------------------------ drawing helpers
const ksFace = () => getComputedStyle(document.body).fontFamily || 'sans-serif',
  ksShow = () => getComputedStyle(document.body).getPropertyValue('--display') || ksFace();
// Everything the drawings need, once: the skylines' code, each city's own drawing, the heading
// font in the letters used, and the outline of the world for the map.
const ksReady = (k) =>
  Promise.all([
    ksTools(
      k.cities.map((x) => x.c.id),
      [k.title, ...k.cities.map((x) => x.c.name), 'Day 1'].join(' '),
    ),
    worldReady(),
  ]);
async function ksTools(cityIds, words) {
  await Promise.all([
    skylineLoad(),
    loadCities(cityIds).catch(() => {}),
    document.fonts?.load(`700 60px "Familjen Grotesk"`, words).catch(() => {}),
  ]);
}
function ksCanvas(w, h, scale, paper) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * scale);
  cv.height = Math.round(h * scale);
  const g = cv.getContext('2d');
  if (!g) throw new Error('no canvas');
  g.scale(cv.width / w, cv.height / h);
  g.imageSmoothingQuality = 'high';
  g.fillStyle = paper;
  g.fillRect(0, 0, w, h);
  return { cv, g, w, h, k: scale, paper };
}
const ksFont = (g, size, weight = 500, show = false) =>
  (g.font = `${weight} ${size}px ${show ? ksShow() : ksFace()}`);
function ksText(g, text, x, y, size, o = {}) {
  ksFont(g, size, o.weight, o.show);
  g.fillStyle = o.color || KS_INK;
  g.textAlign = o.align || 'left';
  g.fillText(text, x, y);
}
// Words, with a dot between two ("Rome · Vatican City") kept on the line it ends.
const ksWords = (text) =>
  String(text || '')
    .replaceAll(' · ', '\u00a0· ')
    .trim()
    .split(/[ \t\r\n]+/);
// Lines no wider than w in the font set now. A word too long for a line (or a language written
// without spaces) breaks where it must. `max` lines at most, the last one ending in "…".
function ksWrap(g, text, w, max = Infinity) {
  const out = [],
    wide = (t) => g.measureText(t).width > w;
  let line = '';
  for (const word of ksWords(text)) {
    const next = line ? line + ' ' + word : word;
    if (!wide(next)) {
      line = next;
      continue;
    }
    if (line) out.push(line);
    line = '';
    for (const ch of word)
      if (line && wide(line + ch)) {
        out.push(line);
        line = ch;
      } else line += ch;
  }
  if (line) out.push(line);
  if (out.length <= max) return out;
  const cut = out.slice(0, max);
  let last = [...cut[max - 1]];
  while (last.length > 1 && wide(last.join('') + '…')) last = last.slice(0, -1);
  cut[max - 1] = last.join('').trimEnd() + '…';
  return cut;
}
// The biggest size at which `text` fits in `lines` lines. Returns { size, lines }.
function ksFit(g, text, w, lines, from, to, weight = 700, show = true) {
  for (let size = from; size >= to; size -= 4) {
    ksFont(g, size, weight, show);
    const l = ksWrap(g, text, w),
      word = Math.max(...ksWords(text).map((x) => g.measureText(x).width));
    if (l.length > lines || word > w) continue;
    // Two lines share the words evenly: no last word left alone.
    let even = w;
    while (l.length > 1 && even > w / 2 && ksWrap(g, text, even - 20).length === l.length)
      even -= 20;
    return { size, lines: ksWrap(g, text, Math.max(even, word)) };
  }
  ksFont(g, to, weight, show);
  return { size: to, lines: ksWrap(g, text, w, lines) };
}
const ksSvg = (svg) => wuImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
// A city's skyline, `w` wide with its road's middle at y, showing the `span` units around the
// centre of its 1200. Its ends fade out rather than stop.
const KS_ROAD = 255.6,
  KS_TOP = 36;
async function ksSkyline(p, c, x, y, w, scale, fade = 0.07, month = 0) {
  if (!c.skyline || typeof skylineSvg !== 'function') return;
  const span = Math.min(1200, w / scale),
    h = (SKY_G - KS_TOP + 0.5) * scale,
    W = Math.round(span * scale * p.k),
    H = Math.round(h * p.k),
    se = citySeason(c, month),
    svg = skylineSvg(c.id, c.skyline, '', se).replace(
      /^<svg class="([^"]*)"[^>]*>/,
      `<svg class="$1" xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${600 - span / 2} ${KS_TOP} ${span} ${SKY_G - KS_TOP + 0.5}" preserveAspectRatio="none"><style>${KS_SKY_CSS.replaceAll('PAPER', p.paper)}${se ? KS_SEASON_CSS : ''}</style>`,
    ),
    img = await ksSvg(svg);
  if (!img) return;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  g.drawImage(img, 0, 0, W, H);
  if (fade) {
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(fade, '#000');
    gr.addColorStop(1 - fade, '#000');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  const wide = span * scale;
  p.g.drawImage(cv, x + (w - wide) / 2, y - (KS_ROAD - KS_TOP) * scale, wide, h);
}
// The two-lane road along a path (a function that lays the path down on g), at the skylines' size.
function ksRoad(p, lay, scale) {
  const { g } = p;
  g.save();
  g.lineJoin = 'round';
  for (const [color, w, dash] of [
    [KS_INK, 19.2 * scale, []],
    [p.paper, 4 * scale, []],
    [KS_ORANGE, 2 * scale, [15 * scale, 15 * scale]],
  ]) {
    g.beginPath();
    lay(g);
    g.strokeStyle = color;
    g.lineWidth = w;
    g.setLineDash(dash);
    g.stroke();
  }
  g.restore();
}
const KS_INKS = { '': KS_ORANGE, alt: '#b26a12', dark: KS_INK };
async function ksStamp(p, city, i, cx, cy, size) {
  const px = Math.round(size * p.k),
    svg = stStamp(city.c, city.stamp, i),
    ink = /class="st-stamp (\w*)"/.exec(svg)?.[1] || '',
    tilt = Number(/--tilt:(-?\d+)deg/.exec(svg)?.[1] || 0),
    rough = $('#st-ink')?.outerHTML || '',
    img = await ksSvg(
      svg
        .replace(
          /^<svg[^>]*>/,
          `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 120 120" color="${KS_INKS[ink] || KS_ORANGE}" font-family="${esc(ksFace())}"><style>${KS_STAMP_CSS}</style>${rough}`,
        )
        .replace('class="ink"', rough ? 'filter="url(#st-ink)"' : ''),
    );
  if (!img) return;
  const { g } = p;
  g.save();
  g.translate(cx, cy);
  g.rotate((tilt * Math.PI) / 180);
  g.globalAlpha = 0.9;
  g.drawImage(img, -size / 2, -size / 2, size, size);
  g.restore();
}
// Stamps in as many rows as fill the box best.
async function ksStamps(p, cities, x, y, w, h, most = 9) {
  const list = cities.slice(0, most),
    n = list.length;
  let best = { size: 0, cols: 1 };
  for (let cols = 1; cols <= n; cols++) {
    const size = Math.min(w / cols, h / Math.ceil(n / cols));
    if (size > best.size) best = { size, cols };
  }
  const { cols } = best,
    size = Math.min(best.size, 330),
    rows = Math.ceil(n / cols);
  for (const [i, c] of list.entries()) {
    const r = Math.floor(i / cols),
      inRow = Math.min(cols, n - r * cols);
    await ksStamp(
      p,
      c,
      i,
      x + w / 2 + ((i % cols) - (inRow - 1) / 2) * size,
      y + h / 2 + (r - (rows - 1) / 2) * size,
      size * 0.88,
    );
  }
}
const ksShots = {}; // photos open for drawing now, by id
async function ksShot(id) {
  return (ksShots[id] ??= await wuImg(PHOTO[id]?.data));
}
const ksShotsDrop = () => Object.keys(ksShots).forEach((x) => delete ksShots[x]);
// A photo filling a box (its middle, a little above centre when it is tall).
function ksCover(g, img, x, y, w, h, r = 18) {
  const k = Math.max(w / img.width, h / img.height),
    iw = img.width * k,
    ih = img.height * k;
  g.save();
  g.beginPath();
  if (r) g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
  g.clip();
  g.drawImage(img, x + (w - iw) / 2, y + (h - ih) * 0.4, iw, ih);
  g.restore();
}

// A drawing on its cream tile, cut out with a white edge like a sticker. (x, y) is its middle.
async function ksSticker(p, s, x, y, size, tilt = 0) {
  const px = Math.round(size * 0.88 * p.k),
    img = await ksSvg(
      spArt(s).replace(
        '<svg ',
        `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" `,
      ),
    );
  if (!img) return;
  const { g } = p,
    half = size / 2,
    tile = (grow, color) => {
      g.beginPath();
      g.roundRect(-half - grow, -half - grow, size + 2 * grow, size + 2 * grow, size * 0.16 + grow);
      g.fillStyle = color;
      g.fill();
    };
  g.save();
  g.translate(x, y);
  g.rotate((tilt * Math.PI) / 180);
  tile(size * 0.06 + 1.5, '#cfc3b0');
  tile(size * 0.06, '#ffffff');
  tile(0, '#f1e6d3');
  g.drawImage(img, -half * 0.88, -half * 0.88, size * 0.88, size * 0.88);
  g.restore();
}
// Photo corners, as in an album: a photo sits in four of them, each with the orange line.
function ksMount(g, x, y, w, h, s = 30) {
  const out = s / 6;
  g.save();
  g.lineWidth = s / 11;
  for (const [cx, cy, a, b] of [
    [x - out, y - out, 1, 1],
    [x + w + out, y - out, -1, 1],
    [x + w + out, y + h + out, -1, -1],
    [x - out, y + h + out, 1, -1],
  ]) {
    const line = (k) => {
      g.beginPath();
      g.moveTo(cx + a * s * k, cy);
      g.lineTo(cx, cy + b * s * k);
    };
    line(1.25);
    g.lineTo(cx, cy);
    g.closePath();
    g.fillStyle = KS_INK;
    g.fill();
    line(0.92);
    g.strokeStyle = KS_ORANGE;
    g.stroke();
  }
  g.restore();
}
const ksPhoto = (g, img, x, y, w, h, s) => {
  ksCover(g, img, x, y, w, h, 0);
  ksMount(g, x, y, w, h, s);
};
// A torn-out block of postage stamps on asphalt: `paper` punched with half-round holes all round.
function ksPunched(g, X, Y, w0, h0, paper) {
  const r = 6,
    [x, y, w, h] = [X + 12, Y + 12, w0 - 24, h0 - 24],
    walk = (len) => len / Math.round(len / 21);
  g.save();
  g.fillStyle = KS_INK;
  g.fillRect(X, Y, w0, h0);
  g.beginPath();
  g.rect(x, y, w, h);
  for (let i = 0, d = walk(w); i <= Math.round(w / d); i++)
    for (const cy of [y, y + h]) {
      g.moveTo(x + d * i + r, cy);
      g.arc(x + d * i, cy, r, 0, Math.PI * 2, true);
    }
  for (let i = 1, d = walk(h); i < Math.round(h / d); i++)
    for (const cx of [x, x + w]) {
      g.moveTo(cx + r, y + d * i);
      g.arc(cx, y + d * i, r, 0, Math.PI * 2, true);
    }
  g.clip('evenodd');
  g.fillStyle = paper;
  g.fillRect(x, y, w, h);
  g.restore();
}
// The countries' own patterns side by side, pale on the paper (landHtml in src/app/12-city.js does
// it on a page). `size` is how much bigger than there.
async function ksLand(p, countries, x, y, w, h, size = 3, much = 0.2) {
  const list = [...new Set(countries)].slice(0, 4),
    each = w / list.length;
  for (const [i, land] of list.entries()) {
    const img = await wuImg(landUrl(land));
    if (!img) continue;
    const tile = ksCanvas(img.width, img.height, size, 'transparent').cv,
      { g } = p;
    tile.getContext('2d').drawImage(img, 0, 0, img.width, img.height);
    g.save();
    g.globalAlpha = much;
    g.fillStyle = g.createPattern(tile, 'repeat');
    g.fillRect(x + each * i, y, each, h);
    g.restore();
  }
}
const ksDrawn = async (k) =>
  k.poster ? [await poDraw(k.poster, 'land').catch(() => null)].filter(Boolean) : [];
// A trip's poster to send: the drawing (`art`, from poDraw) in a printed margin, its name under it.
async function ksPosterSheet(art, { title, when }) {
  await document.fonts?.ready;
  const W = 1200,
    M = 44,
    w = W - 2 * M,
    h = Math.round((w * art.height) / art.width),
    H = M + h + 236,
    p = ksCanvas(W, H, 1, '#fffdf8'),
    { g } = p;
  g.drawImage(art, M, M, w, h);
  g.strokeStyle = KS_INK;
  g.lineWidth = 3;
  g.strokeRect(M, M, w, h);
  const head = ksFit(g, title, w, 2, 104, 48);
  let y = M + h + 22;
  for (const l of head.lines) {
    y += head.size * 1.0;
    ksText(g, l, M, y, head.size, { weight: 700, show: true });
  }
  if (when) ksText(g, when, M, H - 42, 32, { color: KS_SOFT });
  ksLogo(p, W - M, H - 42, 30);
  return p.cv;
}
// The logo and the name, as in the app's top bar, ending at x (or centred on it).
function ksLogo(p, x, y, size = 26, align = 'right') {
  const { g } = p,
    [a, b] = ['tandem', 'roads'],
    paths = [...($('.brandmark')?.querySelectorAll('path') || [])].map((e) => e.getAttribute('d')),
    m = size * 1.5;
  ksFont(g, size, 700);
  const wa = g.measureText(a).width;
  ksFont(g, size, 400);
  const all = m + size * 0.2 + wa + g.measureText(b).width,
    left = align === 'right' ? x - all : x - all / 2;
  g.save();
  g.translate(left, y + size * 0.12 - m * 0.8);
  g.scale(m / 512, m / 512);
  paths.forEach((d, i) => {
    g.fillStyle = i ? '#e7764b' : KS_INK;
    g.fill(new Path2D(d));
  });
  g.restore();
  const tx = left + m + size * 0.2;
  ksText(g, a, tx, y, size, { weight: 700 });
  ksText(g, b, tx + wa, y, size, { weight: 400 });
}

// The winding road with every city on it, from y down. Returns how tall it is; with `p` null it
// only measures. Cities that do not fit are counted at the end.
const KS_LABEL = 46;
function ksWindPlan(n, w, room) {
  let best = null;
  for (let cols = 1; cols <= 3; cols++) {
    const rows = Math.ceil(n / cols);
    // Each turn is half a circle as wide as a row is tall, so rows and turns settle together.
    let scale = 1;
    for (let i = 0; i < 12; i++) {
      const pitch = scale * 220 + KS_LABEL,
        turn = rows > 1 ? pitch / 2 : 0,
        cell = (w - 2 * turn) / cols;
      scale = Math.min(cell / 820, (room / rows - KS_LABEL) / 220, 1.2);
    }
    if (scale > 0.1 && (!best || scale > best.scale + 0.02))
      best = { cols, rows, scale, pitch: scale * 220 + KS_LABEL };
  }
  return best;
}
async function ksWind(p, k, x, y, w, plan) {
  const { g } = p,
    { cols, rows, scale, pitch } = plan,
    turn = rows > 1 ? pitch / 2 : 0,
    x0 = x + turn,
    x1 = x + w - turn,
    road = (r) => y + pitch * r + (KS_ROAD - KS_TOP) * scale,
    cell = (x1 - x0) / cols,
    list = k.cities.slice(0, cols * rows);
  for (const [i, city] of list.entries()) {
    const r = Math.floor(i / cols),
      inRow = Math.min(cols, list.length - r * cols),
      width = (x1 - x0) / inRow,
      j = r % 2 ? inRow - 1 - (i % cols) : i % cols;
    // A row with fewer cities gives each more room, not a bigger drawing.
    await ksSkyline(
      p,
      city.c,
      x0 + width * j,
      road(r),
      Math.min(width, 1200 * scale),
      scale,
      undefined,
      city.month,
    );
  }
  // In at one edge of the paper and out at the other: the journey goes on.
  ksRoad(
    p,
    (c) => {
      c.moveTo(-20, road(0));
      for (let r = 0; r < rows; r++) {
        const right = r % 2 === 0;
        if (r === rows - 1) c.lineTo(right ? p.w + 20 : -20, road(r));
        else {
          c.lineTo(right ? x1 : x0, road(r));
          c.arc(right ? x1 : x0, road(r) + turn, turn, -Math.PI / 2, Math.PI / 2, !right);
        }
      }
    },
    scale,
  );
  for (const [i, city] of list.entries()) {
    const r = Math.floor(i / cols),
      inRow = Math.min(cols, list.length - r * cols),
      width = (x1 - x0) / inRow,
      j = r % 2 ? inRow - 1 - (i % cols) : i % cols,
      cx = x0 + width * (j + 0.5),
      ty = road(r) + 10 * scale + 31;
    let size = 27,
      name = city.c.name,
      when = city.when;
    const measure = () => {
      ksFont(g, size, 700, true);
      const a = g.measureText(name).width;
      ksFont(g, size - 4, 500);
      return [a, when ? g.measureText('  ' + when).width : 0];
    };
    let [a, b] = measure();
    while (a + b > cell - 14 && size > 19) {
      size--;
      [a, b] = measure();
    }
    if (a + b > cell - 14) {
      when = '';
      ksFont(g, size, 700, true);
      name = ksWrap(g, name, cell - 14, 1)[0];
      [a, b] = measure();
    }
    ksText(g, name, cx - (a + b) / 2, ty, size, { weight: 700, show: true });
    if (when) ksText(g, '  ' + when, cx - (a + b) / 2 + a, ty, size - 4, { color: KS_SOFT });
  }
}

// ------------------------------------------------------------------------------ the picture
const ksSums = (k) => k.sums.map(([n, w]) => `${n} ${w}`);
async function ksPicture(k, ids = ksPicturePics(k), scale = 1) {
  await ksReady(k);
  const W = 1080,
    H = 1350,
    M = 60,
    p = ksCanvas(W, H, scale, KS_CREAM),
    { g } = p,
    w = W - 2 * M;
  await ksLand(
    p,
    k.cities.map((x) => x.c.country),
    0,
    0,
    W,
    H,
  );
  // The name of the trip, and when.
  const head = ksFit(g, k.title, w, 2, 88, 52);
  let y = 44;
  for (const l of head.lines) {
    y += head.size * 1.02;
    ksText(g, l, M, y, head.size, { weight: 700, show: true });
  }
  y += 50;
  ksText(g, [k.when, ...ksSums(k)].join('  ·  '), M, y, 30, { color: KS_SOFT });
  y += 34;
  const found = ksPictureSpots(k),
    strip = found.length ? 124 : 0,
    foot = 50,
    shots = (await Promise.all(ids.map(ksShot))).filter(Boolean);
  // With no photo of yours, the trip's drawn poster has the photo's place.
  if (!shots.length) shots.push(...(await ksDrawn(k)));
  const n = Math.min(k.cities.length, 15),
    // The more photos, the more of the page they get.
    room = (H - y - foot - strip) * (shots.length ? 0.6 : 0.72),
    plan = ksWindPlan(n, w, room),
    windH = plan.pitch * plan.rows,
    windY = H - foot - windH,
    boxH = windY - y - 6 - strip;
  // Photos beside a page of stamps: the photo nearest a tile's shape takes that tile.
  const gap = 24,
    tiles = [],
    half = (boxH - gap) / 2;
  let stamps;
  if (!shots.length) stamps = [M, y, w, boxH];
  else {
    const side = shots.length === 4 ? 520 : 440,
      big = w - side - gap,
      sx = M + big + gap,
      q = (side - gap) / 2;
    tiles.push([M, y, shots.length === 1 ? w : big, boxH]);
    // One photo has the whole width, with the stamps on a card laid over its corner.
    if (shots.length === 1) stamps = [M + w - 284, y + boxH - 284, 260, 260];
    else if (shots.length === 4) {
      tiles.push([sx, y, q, half], [sx + q + gap, y, q, half], [sx, y + half + gap, q, half]);
      stamps = [sx + q + gap, y + half + gap, q, half];
    } else if (shots.length === 3) {
      tiles.push([sx, y, side, half], [sx, y + half + gap, q, half]);
      stamps = [sx + q + gap, y + half + gap, q, half];
    } else {
      tiles.push([sx, y, side, half]);
      stamps = [sx, y + half + gap, side, half];
    }
  }
  const left = shots.slice();
  for (const t of tiles) {
    const off = (i) => Math.abs(Math.log(i.width / i.height / (t[2] / t[3])));
    // The first photo is the cover: it keeps the big tile.
    const img = t === tiles[0] ? left[0] : left.reduce((a, b) => (off(b) < off(a) ? b : a));
    left.splice(left.indexOf(img), 1);
    ksPhoto(g, img, ...t);
  }
  ksPunched(g, ...stamps, '#fffdf8');
  await ksStamps(p, k.cities, stamps[0] + 20, stamps[1] + 20, stamps[2] - 40, stamps[3] - 40);
  await ksWind(p, k, M, windY, w, plan);
  // Stickers side by side under the photos, no two at the same angle.
  const every = Math.min(w / Math.max(found.length, 1), 150);
  for (const [i, s] of found.entries())
    await ksSticker(
      p,
      s,
      W / 2 + (i - (found.length - 1) / 2) * every,
      y + boxH + 74,
      92,
      [-5, 3, -2, 6, -4, 2, 5][i],
    );
  if (k.cities.length > n)
    ksText(g, `and ${k.cities.length - n} more`, M, H - 24, 24, { color: KS_SOFT });
  ksLogo(p, W - M, H - 20, 25);
  return p.cv;
}

// ------------------------------------------------------------------------------ the book
// Letter paper where it is the paper sold (North America and a few more), A4 elsewhere. A page is
// half a sheet either way.
const KS_LETTER = ['Canada', 'United States', 'Mexico', 'Philippines', 'Colombia', 'Chile'];
function ksPaper() {
  const home = typeof budgetOrigin === 'function' ? budgetOrigin()?.country : '',
    letter = home
      ? KS_LETTER.includes(home)
      : /-(CA|US|MX|PH|CO|CL)\b/i.test(navigator.language || '');
  // In points, 72 to the inch: the page, half of a landscape sheet.
  return letter ? { name: 'Letter', w: 396, h: 612 } : { name: 'A4', w: 420.94, h: 595.28 };
}
const ksPageH = () => {
  const s = ksPaper();
  return Math.round((KS_BOOK_W * s.h) / s.w);
};
const ksPage = () => ksCanvas(KS_BOOK_W, ksPageH(), 1, '#ffffff');
// Rows of whole photos, as big as fit in w x h. Nothing is cut off. Returns a box for each.
function ksRows(shots, w, h, gap = 30) {
  const n = shots.length,
    asp = shots.map((i) => i.width / i.height);
  let best = null;
  for (let cut = 0; cut < 1 << (n - 1); cut++) {
    const rows = [[0]];
    for (let i = 1; i < n; i++) cut & (1 << (i - 1)) ? rows.push([i]) : rows.at(-1).push(i);
    const hs = rows.map((r) => (w - gap * (r.length - 1)) / r.reduce((a, i) => a + asp[i], 0)),
      free = h - gap * (rows.length - 1),
      k = Math.min(1, free / hs.reduce((a, b) => a + b, 0)),
      area = rows.reduce((a, r, j) => a + r.reduce((s, i) => s + asp[i] * (hs[j] * k) ** 2, 0), 0);
    if (free > 0 && (!best || area > best.area)) best = { area, rows, hs: hs.map((x) => x * k) };
  }
  const out = [];
  let y = 0;
  best.rows.forEach((r, j) => {
    const rh = best.hs[j],
      rw = r.reduce((a, i) => a + asp[i] * rh, 0) + gap * (r.length - 1);
    let x = (w - rw) / 2;
    for (const i of r) {
      out[i] = [x, y, asp[i] * rh, rh];
      x += asp[i] * rh + gap;
    }
    y += rh + gap;
  });
  return { boxes: out, h: y - gap };
}
// Each page is a function that draws itself, so a long book never holds more than one at a time.
function ksPages(k) {
  const H = ksPageH(),
    W = KS_BOOK_W,
    M = KS_M,
    w = W - 2 * M,
    we = k.people.length > 1 ? 'we' : 'I',
    keep = ksBookPics(k),
    pages = [{ alt: `Cover: ${k.title}`, draw: () => ksPageCover(k, keep) }];
  if (k.cities.length > 1)
    pages.push({ alt: `The way ${we} went`, draw: () => ksPageRoute(k, `The way ${we} went`) });

  // The days. Lines are measured once, then flow from page to page. A day with photos starts its
  // own page; days without share one.
  const g = ksCanvas(8, 8, 1, '#fff').g,
    foot = 330;
  let page = null,
    lastCity = '';
  const open = () => {
      page = { items: [], y: M, foot: null, stamps: [], days: [] };
      const mine = page;
      pages.push({
        get alt() {
          return mine.days.map((d) => `Day ${d.no}, ${d.city}`).join('; ');
        },
        draw: () => ksPageDays(mine),
      });
    },
    space = () => H - M - page.y - (page.foot ? foot : 0),
    add = (h, draw) => {
      page.items.push({ y: page.y, draw });
      page.y += h;
    };
  for (const d of k.days) {
    const ids = d.photos.filter((x) => keep.has(x)),
      city = k.cities.find((x) => x.c.id === d.cityId),
      fresh = city && city.c.id !== lastCity,
      lines = [];
    lastCity = d.cityId || lastCity;
    for (const r of d.rows) {
      ksFont(g, 34, 700);
      const name = ksWrap(g, r.name, w - 150);
      ksFont(g, 32, 400);
      const note = r.note ? ksWrap(g, r.note, w - 150) : [];
      name.forEach((t, i) => lines.push({ t, name: true, at: i ? '' : r.t, h: 46 }));
      note.forEach((t) => lines.push({ t, h: 43 }));
      if (lines.length) lines.at(-1).h += 18;
    }
    // What you spotted that day: stickers with their names, five to a row, after the places.
    const found = ksSpots(d),
      each = w / 5;
    ksFont(g, 25, 600);
    for (let i = 0; i < found.length; i += 5) {
      const row = found.slice(i, i + 5).map((s) => ({ s, name: ksWrap(g, s.name, each - 22, 3) })),
        deep = Math.max(...row.map((x) => x.name.length));
      lines.push({ row, each, h: 190 + deep * 31 });
    }
    const textH = lines.reduce((a, l) => a + l.h, 0),
      headH = 176;
    // A day joins the page before it if it fits there whole: a quiet one after anything, one with
    // photos only after quiet days, and with room for them to be big.
    const need = headH + 46 + textH + (ids.length ? 700 : 0) + (fresh && !page?.foot ? foot : 0);
    if (!page || (ids.length && page.pics) || space() < need) open();
    else page.y += 46;
    page.days.push(d);
    page.pics ||= ids.length > 0;
    if (fresh) {
      if (page.foot || space() >= foot + headH + Math.min(textH, 300)) page.foot = city;
      page.stamps.push({ city, i: k.cities.indexOf(city), y: page.y });
    }
    add(headH, (p, y) => ksDayHead(p, d, y, fresh ? w - 230 : w));
    if (ids.length) {
      const first = ids.length > 6 ? 4 : ids.length,
        room = Math.max(space() - textH - 34, (H - 2 * M) * 0.44);
      page.y += layPhotos(page, ids.slice(0, first), Math.min(room, space()), add);
      page.y += 34;
      page.more = ids.slice(first);
    }
    for (const l of lines) {
      if (space() < l.h - 18) {
        const more = page.more;
        page.more = null;
        open();
        page.days.push(d);
        page.pics = ids.length > 0;
        page.more = more;
        add(74, (p, y) =>
          ksText(p.g, `Day ${d.no}`, M, y + 40, 40, { weight: 700, show: true, color: KS_ORANGE }),
        );
      }
      add(l.h, (p, y) => ksLine(p, l, y));
    }
    // The rest of a day with many photos fills pages of its own.
    const rest = page.more || [];
    page.more = null;
    for (let i = 0; i < rest.length; i += 6) {
      open();
      page.days.push(d);
      page.pics = true;
      layPhotos(page, rest.slice(i, i + 6), H - 2 * M, add);
    }
    // Space left over is the city's.
    if (!page.foot && city && space() > foot + 20) page.foot = city;
  }
  pages.push({ alt: 'The stamps', draw: () => ksPageEnd(k, we) });
  return pages;

  // Photos lay themselves out when drawn, once their shapes are known; here only the space is
  // kept. Sizes come from ksSizes, filled before the pages are made.
  function layPhotos(pg, ids, room, put) {
    const shots = ids.map((x) => ksSizes[x] || { width: 4, height: 3 }),
      lay = ksRows(shots, w, room);
    put(0, async (p, y) => {
      for (const [i, id] of ids.entries()) {
        const img = await ksShot(id),
          [bx, by, bw, bh] = lay.boxes[i];
        if (img) ksPhoto(p.g, img, M + bx, y + by, bw, bh, 34);
      }
    });
    return lay.h;
  }
}
const ksSizes = {}; // each photo's width and height, by id
async function ksMeasure(ids) {
  for (const id of ids)
    if (!ksSizes[id]) {
      const i = await wuImg(PHOTO[id]?.data);
      if (i) ksSizes[id] = { width: i.width, height: i.height };
    }
}
function ksDayHead(p, d, y, w) {
  const { g } = p;
  ksText(g, `Day ${d.no}`, KS_M, y + 72, 84, { weight: 700, show: true });
  const when = [d.city, stDate(d.date, { weekday: 'short', day: 'numeric', month: 'short' })],
    feel = [d.feel, d.best && 'best day'].filter(Boolean).join(', ');
  ksFont(g, 34, 500);
  const line = ksWrap(g, when.filter(Boolean).join('  ·  '), w, 1)[0],
    at = g.measureText(line).width;
  ksText(g, line, KS_M, y + 128, 34, { color: KS_SOFT });
  if (!feel) return;
  const word = feel[0].toUpperCase() + feel.slice(1);
  ksFont(g, 34, 700);
  // The word beside the date, or beside the day when the line is full.
  if (at + 50 + g.measureText(word).width <= w)
    ksText(g, word, KS_M + at + 40, y + 128, 34, { weight: 700, color: KS_ORANGE });
  else {
    ksFont(g, 84, 700, true);
    const x = KS_M + g.measureText(`Day ${d.no}`).width + 36;
    ksText(g, word, x, y + 70, 34, { weight: 700, color: KS_ORANGE });
  }
}
async function ksLine(p, l, y) {
  const { g } = p,
    x = KS_M + 150;
  if (l.row) {
    for (const [i, { s, name }] of l.row.entries()) {
      const cx = KS_M + l.each * i + 78;
      await ksSticker(p, s, cx, y + 88, 136, [-3, 2, -2, 3, -1][i]);
      name.forEach((t, j) => ksText(g, t, cx - 72, y + 202 + j * 31, 25, { weight: 600 }));
    }
    return;
  }
  if (l.at) {
    ksText(g, l.at, KS_M, y + 34, 28, { color: KS_SOFT });
    // A milestone beside each place.
    g.beginPath();
    g.roundRect(KS_M + 107, y + 12, 18, 22, [9, 9, 2, 2]);
    g.fillStyle = KS_ORANGE;
    g.fill();
  }
  if (l.name) ksText(g, l.t, x, y + 35, 34, { weight: 700 });
  else ksText(g, l.t, x, y + 32, 32, { weight: 400, color: '#4a443e' });
}
async function ksPageDays(pg) {
  const p = ksPage();
  if (pg.foot) await ksFoot(p, pg.foot);
  for (const s of pg.stamps) await ksStamp(p, s.city, s.i, p.w - KS_M - 90, s.y + 68, 196);
  for (const it of pg.items) await it.draw(p, it.y);
  return p.cv;
}
// A city along the foot of a page, its road running off both edges.
async function ksFoot(p, { c, month }, y = p.h - 70, scale = 1) {
  await ksSkyline(p, c, 0, y, p.w, Math.max(scale, p.w / 1200), 0, month);
  ksRoad(
    p,
    (g) => {
      g.moveTo(-20, y);
      g.lineTo(p.w + 20, y);
    },
    p.w / 1200,
  );
}
async function ksPageCover(k, keep) {
  const p = ksPage(),
    { g, w: W, h: H } = p,
    M = KS_M,
    w = W - 2 * M,
    all = ksAllPhotos(k),
    id = [k.cover, ...ksPicturePics(k), ...all].find((x) => keep.has(x)),
    img = id ? await ksShot(id) : (await ksDrawn(k))[0],
    main = k.cities.slice().sort((a, b) => b.n - a.n)[0],
    lands = k.cities.map((x) => x.c.country);
  let y;
  if (img) {
    y = Math.round(H * 0.56);
    await ksLand(p, lands, 0, y, W, H - y, 3, 0.18);
    ksCover(g, img, 0, 0, W, y, 0);
  } else {
    // No photo: the stamps stand in for it.
    y = Math.round(H * 0.5);
    g.fillStyle = KS_CREAM;
    g.fillRect(0, 0, W, y);
    await ksLand(p, lands, 0, 0, W, y);
    await ksStamps({ ...p, paper: KS_CREAM }, k.cities, M, M, w, y - 2 * M);
  }
  if (main) await ksFoot(p, main);
  const head = ksFit(g, k.title, w, 2, 124, 64);
  y += 34;
  for (const l of head.lines) {
    y += head.size * 1.02;
    ksText(g, l, M, y, head.size, { weight: 700, show: true });
  }
  y += 62;
  ksText(g, k.when, M, y, 38, { color: KS_SOFT });
  if (k.people.length) {
    ksFont(g, 38, 500);
    y += 54;
    ksText(g, ksWrap(g, listNames(k.people), w, 1)[0], M, y, 38, { color: KS_SOFT });
  }
  return p.cv;
}
async function ksPageRoute(k, title) {
  const p = ksPage(),
    { g, w: W, h: H } = p,
    M = KS_M,
    w = W - 2 * M;
  ksText(g, title, M, M + 72, 84, { weight: 700, show: true });
  const top = M + 120,
    mapH = 620,
    n = Math.min(k.cities.length, 15),
    room = H - top - mapH - 120,
    plan = ksWindPlan(n, w, room);
  ksMap(p, k, M, top, w, mapH);
  const windH = plan.pitch * plan.rows;
  await ksWind(p, k, M, top + mapH + 60 + (room - windH) / 2, w, plan);
  return p.cv;
}
// The countries as paper shapes and the trip as a road between its cities, where they really are.
function ksMap(p, k, x, y, w, h) {
  const { g } = p,
    // Across the date line the far side counts on past 180.
    raw = k.path.map((id) => C[id]),
    lons = raw.map((c) => c.lon),
    wrap = Math.max(...lons) - Math.min(...lons) > 180,
    lon = (v) => (wrap && v < 0 ? v + 360 : v),
    pts = raw.map((c) => [lon(c.lon), c.lat]),
    mid = (a) => (Math.max(...a) + Math.min(...a)) / 2,
    [cx, cy] = [mid(pts.map((a) => a[0])), mid(pts.map((a) => a[1]))],
    squash = Math.max(0.25, Math.cos((cy * Math.PI) / 180)),
    wide = (Math.max(...pts.map((a) => a[0])) - Math.min(...pts.map((a) => a[0]))) * squash,
    tall = Math.max(...pts.map((a) => a[1])) - Math.min(...pts.map((a) => a[1])),
    // At least about 1,600 km across, so a coast you would know is in view.
    s = Math.min(w / Math.max(wide * 1.5, 15), h / Math.max(tall * 1.6, 9)),
    X = (v) => x + w / 2 + (v - cx) * squash * s,
    Y = (v) => y + h / 2 - (v - cy) * s,
    been = new Set(raw.map((c) => SOC_WORLD[c.country] || c.country));
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = '#dde8ea';
  g.fillRect(x, y, w, h);
  g.lineJoin = 'round';
  for (const f of WORLD?.features || []) {
    const geo = f.geometry,
      polys = geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates;
    g.beginPath();
    for (const off of wrap ? [0, 360] : [0])
      for (const rings of polys)
        for (const ring of rings) {
          // The outline has few points; curves through their middles make it a cut-out, not a crystal.
          const c = ring.slice(0, -1).map(([a, b]) => [X(a + off), Y(b)]),
            half = (i) => {
              const [a, b] = [c[i % c.length], c[(i + 1) % c.length]];
              return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            };
          g.moveTo(...half(0));
          for (let i = 1; i <= c.length; i++) g.quadraticCurveTo(...c[i % c.length], ...half(i));
          g.closePath();
        }
    g.fillStyle = been.has(f.properties.name) ? '#efc9ae' : '#f3ede1';
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    g.stroke();
  }
  const at = pts.map(([a, b]) => [X(a), Y(b)]);
  ksRoad(
    { ...p, paper: '#ffffff' },
    (c) =>
      at.forEach(([a, b], i) => {
        if (!i) return c.moveTo(a, b);
        const [u, v] = at[i - 1];
        // A gentle bend, so the way there and the way back do not lie on each other.
        c.quadraticCurveTo((a + u) / 2 - (b - v) * 0.12, (b + v) / 2 + (a - u) * 0.12, a, b);
      }),
    0.62,
  );
  // Names go where they cover neither a dot nor another name; one with no room is left to the
  // road below, which names every city.
  const dots = [...new Map(k.path.map((id, i) => [id, at[i]]))],
    taken = dots.map(([, [a, b]]) => [a - 15, b - 15, a + 15, b + 15]),
    hits = (r) =>
      r[0] < x + 8 ||
      r[2] > x + w - 8 ||
      r[1] < y + 8 ||
      r[3] > y + h - 8 ||
      taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1]);
  for (const [, [a, b]] of dots) {
    g.beginPath();
    g.arc(a, b, 13, 0, Math.PI * 2);
    g.fillStyle = '#fff';
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = KS_ORANGE;
    g.stroke();
  }
  ksFont(g, 32, 700, true);
  g.textAlign = 'left';
  for (const [id, [a, b]] of dots) {
    const tw = g.measureText(C[id].name).width,
      spot = [
        [a + 24, b - 17],
        [a - 24 - tw, b - 17],
        [a - tw / 2, b - 56],
        [a - tw / 2, b + 20],
      ].find(([u, v]) => !hits([u, v, u + tw, v + 36]));
    if (!spot) continue;
    taken.push([spot[0], spot[1], spot[0] + tw, spot[1] + 36]);
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.strokeText(C[id].name, spot[0], spot[1] + 28);
    g.fillStyle = KS_INK;
    g.fillText(C[id].name, spot[0], spot[1] + 28);
  }
  g.restore();
  // The measured frame of a printed map, light and dark by turns.
  const f = 11,
    turns = (len) => 2 * Math.round(len / 52) + 1;
  g.save();
  g.fillStyle = '#fff';
  g.strokeStyle = KS_INK;
  g.lineWidth = 2;
  for (const at of [y, y + h - f]) g.fillRect(x, at, w, f);
  for (const at of [x, x + w - f]) g.fillRect(at, y, f, h);
  g.fillStyle = KS_INK;
  for (let i = 0, n = turns(w); i < n; i += 2)
    for (const at of [y, y + h - f]) g.fillRect(x + (w / n) * i, at, w / n, f);
  for (let i = 0, n = turns(h); i < n; i += 2)
    for (const at of [x, x + w - f]) g.fillRect(at, y + (h / n) * i, f, h / n);
  g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  g.strokeRect(x + f, y + f, w - 2 * f, h - 2 * f);
  g.restore();
}
async function ksPageEnd(k, we) {
  const p = ksPage(),
    { g, w: W, h: H } = p,
    M = KS_M,
    w = W - 2 * M,
    main = k.cities.at(-1);
  ksText(g, we === 'we' ? 'Our stamps' : 'My stamps', M, M + 72, 84, { weight: 700, show: true });
  // A block of stamps on the country's own paper.
  const sheet = [M, M + 130, w, H - M - 130 - 620];
  await ksLand(
    p,
    k.cities.map((x) => x.c.country),
    0,
    0,
    W,
    H,
    3,
    0.14,
  );
  ksPunched(g, ...sheet, '#fffdf8');
  g.strokeStyle = KS_INK;
  g.lineWidth = 3;
  g.strokeRect(sheet[0] + 40, sheet[1] + 40, sheet[2] - 80, sheet[3] - 80);
  await ksStamps(p, k.cities, M + 56, M + 186, w - 112, sheet[3] - 112, 16);
  const y = H - 480;
  k.sums.forEach(([n, word], i) => {
    const x = M + (w / 3) * i;
    ksText(g, String(n), x, y, 96, { weight: 700, show: true, color: KS_ORANGE });
    ksText(g, word, x, y + 48, 34, { color: KS_SOFT });
  });
  if (main) await ksFoot(p, main);
  ksLogo(p, W / 2, H - 16, 26, 'center');
  return p.cv;
}
// Pages to write on, for a folded booklet: its pages come in fours.
async function ksPageNotes() {
  const p = ksPage(),
    { g, w: W, h: H } = p;
  ksText(g, 'And also', KS_M, KS_M + 72, 84, { weight: 700, show: true });
  g.strokeStyle = '#cfc6b8';
  g.lineWidth = 3;
  g.setLineDash([3, 11]);
  g.lineCap = 'round';
  for (let y = KS_M + 230; y < H - KS_M; y += 92) {
    g.beginPath();
    g.moveTo(KS_M, y);
    g.lineTo(W - KS_M, y);
    g.stroke();
  }
  return p.cv;
}
const ksJpeg = (cv, q = 0.9) =>
  new Promise((ok, no) => {
    cv.toBlob(
      (b) => {
        // Frees the drawing at once: iPhones allow only so much canvas at a time.
        cv.width = cv.height = 0;
        b ? ok(b) : no(new Error('could not draw'));
      },
      'image/jpeg',
      q,
    );
  });

// ------------------------------------------------------------------------------ the file
// A PDF of whole-page JPEGs. `sheets` is a list of pages, each { w, h, pics: [{ blob, x, w }] } in
// points; every picture keeps its own size in pixels (iw, ih).
function ksPdf(sheets, title) {
  const parts = [],
    at = [],
    enc = new TextEncoder();
  let size = 0;
  const put = (x) => {
      const b = typeof x === 'string' ? enc.encode(x) : x;
      parts.push(b);
      size += b.size ?? b.length;
    },
    obj = (n, body) => {
      at[n] = size;
      put(`${n} 0 obj\n`);
      for (const b of [].concat(body)) put(b);
      put('\nendobj\n');
    },
    // Text in UTF-16, so a title in any script reads right.
    hex = (t) =>
      '<FEFF' +
      Array.from({ length: t.length }, (_, i) =>
        t.charCodeAt(i).toString(16).padStart(4, '0'),
      ).join('') +
      '>';
  put('%PDF-1.4\n');
  put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  let n = 4;
  const kids = [],
    // A picture used twice (pages to write on) is in the file once.
    seen = new Map();
  for (const s of sheets) {
    const refs = [];
    let draw = '';
    for (const pic of s.pics) {
      if (!seen.has(pic.blob)) {
        seen.set(pic.blob, n);
        obj(n++, [
          `<</Type/XObject/Subtype/Image/Width ${pic.iw}/Height ${pic.ih}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${pic.blob.size}>>stream\n`,
          pic.blob,
          '\nendstream',
        ]);
      }
      const r = seen.get(pic.blob);
      refs.push(`/I${r} ${r} 0 R`);
      draw += `q ${pic.w} 0 0 ${s.h} ${pic.x} 0 cm /I${r} Do Q\n`;
    }
    obj(n, `<</Length ${draw.length}>>stream\n${draw}endstream`);
    obj(
      n + 1,
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${s.w} ${s.h}]/Contents ${n} 0 R/Resources<</XObject<<${refs.join(' ')}>>>>>>`,
    );
    kids.push(`${n + 1} 0 R`);
    n += 2;
  }
  obj(1, '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</DisplayDocTitle true>>>>');
  obj(2, `<</Type/Pages/Count ${kids.length}/Kids[${kids.join(' ')}]>>`);
  obj(3, `<</Title ${hex(title)}/Creator(Tandem Roads)>>`);
  const start = size;
  put(
    `xref\n0 ${n}\n0000000000 65535 f \n` +
      Array.from(
        { length: n - 1 },
        (_, i) => String(at[i + 1]).padStart(10, '0') + ' 00000 n \n',
      ).join('') +
      `trailer\n<</Size ${n}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${start}\n%%EOF\n`,
  );
  return new Blob(parts, { type: 'application/pdf' });
}
// Two pages to a side, in the order that reads right once the pile is folded down the middle.
// Pages come in fours: ones to write on go in before the last.
const ksFoldOrder = (n) =>
  Array.from({ length: n / 4 }, (_, s) => [
    [n - 1 - 2 * s, 2 * s],
    [2 * s + 1, n - 2 - 2 * s],
  ]).flat();
async function ksBookFile(fold) {
  const { w, h } = ksPaper(),
    size = { iw: KS_BOOK_W, ih: ksPageH() },
    title = ksNow.k.title,
    list = ksNow.pages.slice();
  if (!fold)
    return ksPdf(
      list.map((blob) => ({ w, h, pics: [{ blob, x: 0, w, ...size }] })),
      title,
    );
  if (list.length % 4) {
    const blank = await ksJpeg(await ksPageNotes());
    while (list.length % 4) list.splice(-1, 0, blank);
  }
  return ksPdf(
    ksFoldOrder(list.length).map((two) => ({
      w: w * 2,
      h,
      pics: two.map((i, side) => ({ blob: list[i], x: side * w, w, ...size })),
    })),
    title,
  );
}

// ------------------------------------------------------------------------------ the sheet
let ksNow = null; // { src, k, tab, run, pic: { blob, url }, pages: [blob], urls }
const KS_PIC_SCALE = 2400 / 1080; // 8 x 10 inches at 300 dots to the inch
function ksOpenSheet(src, tab) {
  ksClose();
  ksNow = { src, k: src(), tab: tab === 'book' ? 'book' : 'picture', run: 0, pages: [], urls: [] };
  if (ksNow.k.past) ksNow.tab = 'picture';
  showModal(ksSheetHtml(), 'Keep the trip');
  ksMake();
}
function ksClose() {
  if (!ksNow) return;
  ksNow.run = -1;
  ksNow.urls.forEach((u) => URL.revokeObjectURL(u));
  ksNow = null;
  ksShotsDrop();
}
const ksUrl = (blob) => {
  const u = URL.createObjectURL(blob);
  ksNow.urls.push(u);
  return u;
};
function ksSheetHtml() {
  const { k, tab } = ksNow,
    all = ksAllPhotos(k),
    book = tab === 'book',
    on = book ? ksBookPics(k) : new Set(ksPicturePics(k)),
    seg = (key, ico, label) =>
      `<button type="button" class="tp-stage${tab === key ? ' on' : ''}" data-action="ks-tab" data-id="${key}" aria-pressed="${tab === key}">${icon(ico)}${label}</button>`;
  return `<div class="modalcontent ks-sheet"><h2 class="sr-only">Keep the trip</h2>${
    k.past
      ? ''
      : `<div class="tp-bar ks-tabs" style="--n:2">${seg('picture', 'camera', 'Picture')}${seg('book', 'book', 'Book')}</div>`
  }<div class="ks-stage ${book ? 'is-book' : 'is-pic'}" style="--page:${KS_BOOK_W}/${ksPageH()}" aria-busy="true"><span class="wu-wait">${icon('route')}</span></div><p class="ks-of" role="status"></p><div class="wu-acts ks-acts"><button type="button" class="btn" data-action="ks-send" disabled>${icon('share')} Send</button><button type="button" class="btn ghost" data-action="ks-save" disabled>${icon('download')} Save</button>${
    book
      ? `<button type="button" class="btn ghost" data-action="ks-fold" disabled>${icon('print')} Print and fold</button>`
      : ''
  }</div><p class="ks-tip">${
    book
      ? `Print and fold: ${ksPaper().name} paper, both sides, flip on the short edge.`
      : 'Prints sharp at 8 × 10 inches.'
  }</p>${
    k.shared
      ? `<label class="ks-all"><input type="checkbox" data-ks-all${k.all ? ' checked' : ''}><span>Everyone’s photos and notes<small>${k.all ? 'Ask them before you give it away.' : 'Only yours for now.'}</small></span></label>`
      : ''
  }${
    k.spotted
      ? `<label class="ks-all"><input type="checkbox" data-ks-spots${wuGet(k.id).keep.spots ? ' checked' : ''}><span>Small things you spotted</span></label>`
      : ''
  }${
    all.length
      ? `<div class="ks-pick"><h3>Photos<small>${book ? '' : `up to ${KS_PICS}`}</small></h3><div class="ks-strip" role="group" aria-label="Photos to use">${all
          .map(
            (x, i) =>
              `<button type="button" class="wu-ph${on.has(x) ? ' on' : ''}" data-action="ks-pick" data-id="${esc(x)}" aria-pressed="${on.has(x)}" aria-label="Photo ${i + 1}"><img src="${esc(PHOTO[x].data)}" alt="" loading="lazy" decoding="async"><i aria-hidden="true">${icon('check')}</i></button>`,
          )
          .join('')}</div></div>`
      : ''
  }</div>`;
}
// Draws what the open tab shows. A newer change stops an older drawing where it is.
async function ksMake() {
  const now = ksNow,
    run = ++now.run,
    stage = $('.ks-stage'),
    gone = () => ksNow !== now || now.run !== run || !stage?.isConnected;
  const ready = () => {
    stage.removeAttribute('aria-busy');
    $$('.ks-acts button').forEach((b) => (b.disabled = false));
  };
  try {
    if (now.tab === 'picture') {
      const cv = await ksPicture(now.k, ksPicturePics(now.k), KS_PIC_SCALE),
        blob = await ksJpeg(cv, 0.92);
      if (gone()) return;
      now.pic = blob;
      stage.innerHTML = `<img src="${ksUrl(blob)}" alt="${esc(`${now.k.title}: photos, stamps and a road through ${listNames(now.k.cities.map((x) => x.c.name))}`)}">`;
      return ready();
    }
    await ksReady(now.k);
    await ksMeasure(ksBookPics(now.k));
    if (gone()) return;
    const pages = ksPages(now.k),
      done = [];
    stage.innerHTML = `<div class="ks-pages" tabindex="0" role="group" aria-label="The book, ${pages.length} pages">${pages.map(() => `<span class="ks-page">${icon('route')}</span>`).join('')}</div>`;
    const slots = $$('.ks-page', stage);
    for (const [i, pg] of pages.entries()) {
      const blob = await ksJpeg(await pg.draw());
      ksShotsDrop();
      if (gone()) return;
      done.push(blob);
      slots[i].innerHTML = `<img src="${ksUrl(blob)}" alt="${esc(pg.alt)}">`;
      $('.ks-of').textContent =
        i + 1 < pages.length ? `Page ${i + 1} of ${pages.length}` : `${pages.length} pages`;
    }
    now.pages = done;
    ready();
  } catch {
    if (gone()) return;
    stage.removeAttribute('aria-busy');
    stage.innerHTML = `<p class="ks-fail">It could not be drawn on this phone.</p>`;
  }
}
// Draws the sheet again with a change in it, keeping your place in it.
function ksAgain() {
  const box = $('.ks-sheet');
  if (!box) return;
  const modal = box.closest('.modal'),
    y = modal.scrollTop,
    x = $('.ks-strip')?.scrollLeft || 0,
    tall = $('.ks-stage').offsetHeight,
    at = document.activeElement?.closest?.(
      '.ks-sheet [data-action], [data-ks-all], [data-ks-spots]',
    ),
    find = at?.dataset.action
      ? `[data-action="${at.dataset.action}"]${at.dataset.id ? `[data-id="${CSS.escape(at.dataset.id)}"]` : ''}`
      : at?.matches('[data-ks-spots]')
        ? '[data-ks-spots]'
        : '[data-ks-all]';
  ksNow.urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  ksNow.pages = [];
  ksNow.pic = null;
  ksNow.k = ksNow.src();
  box.outerHTML = ksSheetHtml();
  $('.ks-stage').style.minHeight = tall + 'px';
  if ($('.ks-strip')) $('.ks-strip').scrollLeft = x;
  modal.scrollTop = y;
  if (at) $('.ks-sheet ' + find)?.focus({ preventScroll: true });
  ksMake().then(() => $('.ks-stage')?.style.removeProperty('min-height'));
}
const ksName = (tail) =>
  (ksNow.k.title || 'trip').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') + tail;
// Hands the file over: the share sheet for Send, and always on an iPhone, where it is the only way
// into Photos (a download lands in Files) and to a printer; a download otherwise.
// False when the share sheet was closed without choosing.
async function ksGive(blob, name, title, send) {
  const file = new File([blob], name, { type: blob.type });
  if ((send || hsIos()) && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
    } catch (e) {
      if (e?.name === 'AbortError') return false;
      download(name, blob, blob.type);
    }
  } else {
    download(name, blob, blob.type);
    toast('Saved.');
  }
  return true;
}
async function ksHand(blob, name, send) {
  const { id, past, title } = ksNow.k;
  if ((await ksGive(blob, name, title, send)) && !past) wuTick(id, 'share');
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest?.('.ks-sheet [data-action^="ks-"]');
  if (!b || !ksNow) return;
  const a = b.dataset.action,
    { k } = ksNow,
    book = ksNow.tab === 'book';
  if (a === 'ks-tab') {
    if (ksNow.tab === b.dataset.id) return;
    ksNow.tab = b.dataset.id;
    ksAgain();
    $('.ks-stage')?.style.removeProperty('min-height');
  } else if (a === 'ks-pick') {
    const x = b.dataset.id;
    if (!book) {
      const l = ksPicturePics(k);
      if (!l.includes(x) && l.length >= KS_PICS)
        return toast(`${KS_PICS} fit. Take one out first.`);
      const next = l.includes(x) ? l.filter((y) => y !== x) : [...l, x];
      wuSet(k.id, (v) => (v.keep.pic = next));
    } else
      wuSet(k.id, ({ keep: v }) => {
        const key = k.chosen.has(x) ? 'off' : 'on';
        v[key] = v[key].includes(x) ? v[key].filter((y) => y !== x) : [...v[key], x];
      });
    ksAgain();
  } else if (a === 'ks-send' || a === 'ks-save') {
    const blob = book ? await ksBookFile(false) : ksNow.pic;
    ksHand(blob, ksName(book ? '-book.pdf' : '.jpg'), a === 'ks-send');
  } else if (a === 'ks-fold') ksHand(await ksBookFile(true), ksName('-to-fold.pdf'), false);
});
document.addEventListener('change', (e) => {
  if (!e.target.matches?.('[data-ks-all], [data-ks-spots]') || !ksNow) return;
  const on = e.target.checked;
  if (e.target.matches('[data-ks-spots]')) {
    wuSet(ksNow.k.id, (v) => (v.keep.spots = on));
    return ksAgain();
  }
  // Photos chosen for the picture were chosen from the others: start that choice afresh.
  wuSet(ksNow.k.id, (v) => Object.assign(v.keep, { all: on, pic: null }));
  ksAgain();
});

// ---------------------------------------------------------------- the Share tab's poster, sent
let poSheet = null; // { key, blob, url }
async function poSheetMake() {
  const trip = tpOfPlan(),
    spec = poOf(trip),
    key = spec && [poKey(spec, 'tall'), trip.title, trip.from, trip.to].join(' ');
  if (!spec) return null;
  if (poSheet?.key === key) return poSheet;
  const cv = await ksPosterSheet(await poDraw(spec, 'tall'), {
      title: listNames(S.trip.filter(validCity).map((id) => shortName(C[id]))),
      when: trip.starts ? tpRange(trip.starts, trip.ends) : '',
    }),
    blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.92));
  if (!blob) return null;
  if (poSheet) URL.revokeObjectURL(poSheet.url);
  return (poSheet = { key, blob, url: URL.createObjectURL(blob) });
}
async function poHand(send) {
  const p = await poSheetMake().catch(() => null);
  if (!p) return toast('The poster did not load. Check your connection and try again.');
  const file = new File([p.blob], 'trip-poster.jpg', { type: 'image/jpeg' });
  if (send && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (e) {
      if (e?.name === 'AbortError') return; // closed without sending
    }
  }
  const a = document.createElement('a');
  a.href = p.url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  toast('Poster saved.');
}
