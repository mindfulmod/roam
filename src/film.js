// A finished trip as a short film, inside its story: about half a minute, one tap to start. The live
// map keeps the top of the screen with the route growing across it; below, everyone rides one long
// tandem past each city's drawn skyline (src/skyline.js, in the month they were there) while the
// trip's photos are laid down one by one.
// Part of the last script (TAP_FILES in scripts/app-files.mjs); the way in is stFilmDoor in story.js.
//
//   - One clock. Everything on screen is worked out from `t`, the second of the film, by fmDraw(t), so
//     pausing, skipping, dragging along the road and playing on all show the same thing.
//   - It is made from the story on screen (storyModel) and nothing else, so it cannot show anyone a
//     place or a photo the story does not. A photo hidden from viewers is left out for the travellers
//     too: a film is what you hold up to someone else.
//   - With reduced motion nothing plays: the same film as a few still pages, turned by hand.
//   - The map is the app's own (Leaflet and street tiles) with its camera moved by hand; the road, the
//     stones and the names are drawn on a sheet over it. Without tiles the drawn countries show.

const FM_GOAL = 30, // seconds, about
  FM_OPEN = 2.4,
  FM_RIDE = 1.9, // from one city to the next
  FM_END = 3.4,
  FM_MOST = 7, // cities with a scene of their own; the road runs through the others
  FM_FAR = 600; // km past which the tandem hangs under a balloon
let FM = null;

const fmClip = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const fmEase = (x) => ((x = fmClip(x)), x * x * (3 - 2 * x));
const fmOut = (x) => 1 - Math.pow(1 - fmClip(x), 3);
const fmMix = (a, b, p) => a + (b - a) * p;

// ---------------------------------------------------------------- the script
// Which photos: from each city its own share, a stop's first before anyone's second, the ones the
// travellers picked (the best day, a day's photo, the most loved) before the rest.
function fmShots(m, run, seen) {
  const picks = stFromLog(m.st) && stMine(m.st) ? wuGet(m.id) : null,
    out = [];
  for (const s of run.stops)
    s.photos
      // The same photo on two stops is shown once.
      .filter((x) => !x.hidden && !seen.has(x.id) && seen.add(x.id))
      .forEach((x, k) => {
        const day = m.days[s.day];
        out.push({
          id: x.id,
          s,
          by: x.by || s.by,
          w:
            (k ? 0 : 6) +
            (x.id === m.st.cover ? 6 : 0) +
            (day.best || picks?.best === day.date ? 3 : 0) +
            (picks && Object.values(picks.day).includes(x.id) ? 5 : 0) +
            Math.min(3, s.loves || s.lovers.length),
        });
      });
  return out;
}
function fmPlan(m) {
  let runs = [];
  for (const s of m.stops) {
    if (runs.at(-1)?.id !== s.cityId) runs.push({ id: s.cityId, stops: [] });
    runs.at(-1).stops.push(s);
  }
  const seen = new Set();
  for (const r of runs) r.all = fmShots(m, r, seen);
  if (runs.length > FM_MOST) {
    const worth = (r) =>
        (r === runs[0] || r === runs.at(-1) ? 1e4 : 0) + r.all.length * 3 + r.stops.length,
      kept = new Set([...runs].sort((a, b) => worth(b) - worth(a)).slice(0, FM_MOST));
    runs = runs.filter((r) => kept.has(r));
  }
  const room = FM_GOAL - FM_OPEN - FM_END - FM_RIDE * (runs.length - 1),
    full = runs.filter((r) => r.all.length),
    bare = runs.length - full.length,
    spare = room - bare * 1.7,
    many = Math.max(
      full.length,
      Math.min(
        full.reduce((n, r) => n + r.all.length, 0),
        Math.floor(spare / 1.5),
      ),
    );
  for (const r of runs) r.n = r.all.length ? 1 : 0;
  for (let k = full.length; k < many; k++) {
    const next = full
      .filter((r) => r.n < r.all.length)
      .sort((a, b) => b.stops.length / (b.n + 1) - a.stops.length / (a.n + 1))[0];
    next.n++;
  }
  const each = many ? fmClip(spare / many, 1.3, 2.4) : 0,
    shots = [];
  let t = FM_OPEN;
  runs.forEach((r, i) => {
    r.i = i;
    r.a = t;
    const kept = new Set([...r.all].sort((a, b) => b.w - a.w).slice(0, r.n));
    r.shots = r.all.filter((x) => kept.has(x));
    r.shots.forEach((x, k) =>
      shots.push(Object.assign(x, { run: r, a: t + k * each, b: t + (k + 1) * each })),
    );
    r.b = t += r.n ? r.n * each : 1.7;
    const days = r.stops.map((s) => s.dayNo);
    r.when =
      days[0] === days.at(-1) ? `Day ${days[0]}` : `Days ${days[0]}\u2060–\u2060${days.at(-1)}`;
    if (i < runs.length - 1) t += FM_RIDE;
  });
  // A city's last photo stays while they set off, and the next one's first is there as they arrive.
  for (const r of runs) {
    if (!r.shots.length) continue;
    if (r.i) r.shots[0].a -= 0.35;
    if (r.i < runs.length - 1) r.shots.at(-1).b += 0.45;
  }
  // What each ride is called: the train or boat someone logged, or how far it was.
  runs.slice(1).forEach((r, i) => {
    const from = runs[i].stops.at(-1),
      to = r.stops[0];
    let km = 0;
    for (let k = from.i; k < to.i; k++) km += stKm(m.stops[k], m.stops[k + 1]);
    r.km = km;
    const rows = m.days.slice(from.day, to.day + 1).flatMap((d) => d.rows),
      between = rows.slice(rows.indexOf(from) + 1, rows.indexOf(to)).filter((x) => x.leg);
    // "Shinkansen, Tokyo to Kyoto": the title above says the rest.
    r.leg = between.length === 1 ? between[0].name.split(',')[0] : '';
  });
  return { runs, shots, end: t, T: t + FM_END, each };
}

// ---------------------------------------------------------------- the ground
const fmUnit = (lat, lon) => {
  const s = Math.sin((fmClip(lat, -85, 85) * Math.PI) / 180);
  return [lon / 360 + 0.5, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
};
// The route in map units (the world is 1 wide), with how far along it every stop is.
function fmRoute(m) {
  const near = mmNear(m.stops.map((s) => [s.lat, s.lon])),
    pts = mmBend(near, 0.06).map(([lat, lon]) => fmUnit(lat, lon)),
    d = [0];
  for (let i = 1; i < pts.length; i++)
    d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return {
    pts,
    d,
    at: near.map(([lat, lon]) => fmUnit(lat, lon)),
    // mmBend puts twelve points in each leg.
    far: (stop) => d[stop * 12],
    day: (k) => m.stops[Math.ceil(k / 12)].day,
  };
}
function fmPoint({ pts, d }, s) {
  let a = 0,
    b = d.length - 1;
  while (b - a > 1) {
    const c = (a + b) >> 1;
    if (d[c] <= s) a = c;
    else b = c;
  }
  const p = d[b] > d[a] ? fmClip((s - d[a]) / (d[b] - d[a])) : 0;
  return [fmMix(pts[a][0], pts[b][0], p), fmMix(pts[a][1], pts[b][1], p)];
}
// Where the camera has to stand for `pts` to fit, with room above for the riders.
function fmView(pts, w, h, { most, whole = false, side = 44 } = {}) {
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]),
    [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
    top = Math.min(70, h * 0.24),
    low = Math.min(38, h * 0.14),
    pad = Math.min(side, w * 0.14);
  let z = Math.min(
    most,
    Math.log2(
      Math.min((w - 2 * pad) / Math.max(1e-9, x1 - x0), (h - top - low) / Math.max(1e-9, y1 - y0)) /
        256,
    ),
  );
  if (whole) z = Math.floor(z + 0.1);
  z = Math.max(0.4, z);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - (top - low) / 2 / (256 * 2 ** z), z };
}
// From one view to another, closing in on one spot the way a real camera does.
function fmBetween(a, b, p) {
  const z = fmMix(a.z, b.z, p),
    [sa, sb, s] = [a.z, b.z, z].map((v) => 2 ** -v),
    f = Math.abs(sb - sa) < 1e-12 || Math.abs(a.z - b.z) < 0.02 ? p : (s - sa) / (sb - sa);
  return { x: fmMix(a.x, b.x, f), y: fmMix(a.y, b.y, f), z };
}
// The countries as shapes on the same 1-wide world, for where there are no street tiles.
let fmLands = null;
function fmLandShapes() {
  if (fmLands || !WORLD) return fmLands;
  fmLands = [];
  for (const { geometry: g } of WORLD.features || [])
    for (const poly of g?.type === 'Polygon' ? [g.coordinates] : g?.coordinates || []) {
      const path = new Path2D(),
        box = [9, 9, -9, -9];
      for (const ring of poly) {
        ring.forEach(([lon, lat], i) => {
          const [x, y] = fmUnit(lat, lon);
          i ? path.lineTo(x, y) : path.moveTo(x, y);
          box[0] = Math.min(box[0], x);
          box[1] = Math.min(box[1], y);
          box[2] = Math.max(box[2], x);
          box[3] = Math.max(box[3], y);
        });
        path.closePath();
      }
      fmLands.push({ path, box });
    }
  return fmLands;
}

// ---------------------------------------------------------------- the riders
// One tandem with a seat for everyone. `step`: from seat to seat; `av`: how big a face is. The foot
// of the wheels is at 0,0; fmPedal turns what turns.
function fmBikeHtml(people, step, av) {
  const n = people.length,
    long = 32 + (n - 1) * step,
    seat = (k) => 8 + k * step,
    each = (f) => people.map((_, k) => f(seat(k))).join(''),
    w = long + 30,
    h = av + 100;
  const line = (d, width, color, more = '') =>
      `<path d="${d}" stroke="${color}" stroke-width="${width}"${more}/>`,
    wheel = (x) =>
      `<g transform="translate(${x} -11)"><g class="fm-wheel"><circle r="9.6" stroke="var(--fm-ink)" stroke-width="2.6"/>${line('M0-8V8M-7-4L7 4M-7 4L7-4', 0.8, 'var(--fm-ink)', ' stroke-opacity=".55"')}</g></g>`,
    mid = long / 2,
    roof = -26 - av;
  return {
    long,
    html: `<svg viewBox="-15 ${8 - h} ${w} ${h}" width="${w}" height="${h}" fill="none" stroke-linecap="round" stroke-linejoin="round"><g class="fm-air">${line(`M2-24L${mid - 15} ${roof - 14}M${long - 5}-26L${mid + 15} ${roof - 14}`, 1.2, 'var(--fm-ink)')}<path d="M${mid} ${roof - 62}C${mid - 30} ${roof - 62} ${mid - 34} ${roof - 32} ${mid - 15} ${roof - 12}H${mid + 15}C${mid + 34} ${roof - 32} ${mid + 30} ${roof - 62} ${mid} ${roof - 62}Z" fill="var(--fm-hot)"/><path d="M${mid} ${roof - 62}C${mid - 13} ${roof - 52} ${mid - 13} ${roof - 28} ${mid - 6} ${roof - 12}H${mid + 6}C${mid + 13} ${roof - 28} ${mid + 13} ${roof - 52} ${mid} ${roof - 62}Z" fill="var(--fm-pale)"/></g>${wheel(0)}${wheel(long)}${line(`M0-11L8-24H${long - 6}L${long}-11M0-11H${seat(n - 1) + 8}L${long - 6}-24${each((x) => `M${x}-24L${x + 8}-11`)}`, 2.6, 'var(--fm-hot)')}${line(`${each((x) => `M${x}-24V-27M${x - 4}-27.5H${x + 4}M${x + 14}-24L${x + 13}-31H${x + 17}`)}M${long - 6}-24L${long - 7}-31H${long - 3}`, 2.2, 'var(--fm-ink)')}<path class="fm-legs" stroke="var(--fm-ink)" stroke-width="3"/></svg><span class="fm-crew">${people.map((p, k) => `<span class="fm-rider" style="left:${seat(k) + 15 - av / 2}px;--av:${av}px">${stAvatar(p)}</span>`).join('')}</span>`,
    // Everyone's feet, a quarter turn apart so they are not one machine.
    legs: (a) =>
      each((x) =>
        [0, Math.PI]
          .map((o) => {
            const q = a + o + x,
              px = x + 8 + 4.4 * Math.cos(q),
              py = -11 + 4.4 * Math.sin(q);
            return `M${x + 1}-26Q${((x + px) / 2 + 7).toFixed(1)} ${((-26 + py) / 2 - 2).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`;
          })
          .join(''),
      ),
  };
}
function fmBikeEl(cls, people, step, av) {
  const { html, long, legs } = fmBikeHtml(people, step, av),
    el = document.createElement('div');
  el.className = 'fm-bike ' + cls;
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = html;
  return {
    el,
    long,
    wheels: [...el.querySelectorAll('.fm-wheel')],
    feet: el.querySelector('.fm-legs'),
    air: el.querySelector('.fm-air'),
    riders: [...el.querySelectorAll('.fm-rider')],
    legs,
  };
}
function fmPedal(b, turn, lift) {
  for (const w of b.wheels)
    w.setAttribute('transform', `rotate(${((turn * 180) / Math.PI) % 360})`);
  b.feet.setAttribute('d', b.legs(turn * 0.5));
  b.air.style.opacity = lift;
  b.air.style.display = lift > 0.01 ? '' : 'none';
}

// ---------------------------------------------------------------- the land they ride through
// Open country between two cities, on the skylines' own 300-high ground: hills, a few trees, and a
// milestone that says how far it was.
function fmCountry(w, seed, snow, km) {
  let r = [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 2 ** 32,
    hill = (high, cls) => {
      const n = Math.max(2, Math.round(w / 260));
      let d = 'M0 246',
        y = high * (0.35 + rnd() * 0.3);
      d += `V${246 - y}`;
      for (let i = 0; i < n; i++) {
        const to = high * (0.3 + rnd() * 0.7),
          a = (w * i) / n,
          b = (w * (i + 1)) / n,
          c = (b - a) * 0.45;
        d += `C${(a + c).toFixed(0)} ${(246 - y).toFixed(0)} ${(b - c).toFixed(0)} ${(246 - to).toFixed(0)} ${b.toFixed(0)} ${(246 - to).toFixed(0)}`;
        y = to;
      }
      return `<path class="${cls}" d="${d}V246Z"/>`;
    };
  let trees = '';
  for (let i = 0; i < w / 170; i++) {
    const x = 30 + rnd() * (w - 60),
      s = 0.6 + rnd() * 0.7;
    if (km && Math.abs(x - w / 2) < 70) continue;
    trees +=
      rnd() < 0.5
        ? `<path transform="translate(${x.toFixed(0)} 246) scale(${s.toFixed(2)})" d="M-3 0V-12H3V0ZM0-66L19-10H-19Z"/>`
        : `<path transform="translate(${x.toFixed(0)} 246) scale(${s.toFixed(2)})" d="M-3 0V-20H3V0ZM0-64C18-64 26-50 21-38C28-26 16-14 0-16C-16-14-28-26-21-38C-26-50-18-64 0-64Z"/>`;
  }
  const stone = km
    ? `<path class="fm-stone" d="M${w / 2 - 34} 247V196a34 34 0 0 1 68 0V247Z"/><text x="${w / 2}" y="209" text-anchor="middle">${num(km)}</text><text class="fm-km" x="${w / 2}" y="233" text-anchor="middle">km</text>`
    : '';
  return `<svg viewBox="0 0 ${w} 300" aria-hidden="true">${hill(120, 'sk-l0')}${hill(66, snow ? 'sk-snow' : 'sk-l1')}<g class="${snow ? 'sk-snow' : 'fm-trees'}">${trees}</g>${stone}</svg>`;
}

// ---------------------------------------------------------------- on screen
const FM_PLAY = 'M8 5.2v13.6L19 12Z',
  FM_PAUSE = 'M7 5h3.6v14H7ZM13.4 5H17v14h-3.6Z',
  FM_AGAIN = 'M5.6 12a6.4 6.4 0 1 0 2.2-4.8',
  fmGlyph = (d, line = false) =>
    `<svg class="fm-glyph" viewBox="0 0 24 24" aria-hidden="true"><path${line ? ' class="line"' : ''} d="${d}"/>${line ? '<path d="M3.2 2.8 9.6 3.6 5.4 9.4Z"/>' : ''}</svg>`;
const fmPrint = (id) =>
  `<span class="st-lay"${stShape(id)}>${stPrint(photoTag(id, '', false))}</span>`;
const fmFan = (shots) =>
  `<div class="fm-fan n${shots.length}">${shots.map((x) => fmPrint(x.id)).join('')}</div>`;

function filmOpen() {
  const m = storyNow;
  if (!m || FM || m.stops.length < 2 || typeof L === 'undefined') return;
  storyPlay(false);
  $('.st-tap') && storyTapClose(false);
  const plan = fmPlan(m),
    people = stPeople(m.st).slice(0, 12),
    n = Math.max(1, people.length),
    holy = m.cityIds.some((id) => PO_HOLY.includes(id)),
    el = document.createElement('div'),
    still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.className = `fm${still ? ' still' : ''}`;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', `${m.st.title}, as a film`);
  const drawn = stPoster(m),
    hid = m.st.days.some((d) =>
      d.stops.some((s) => s.photos?.some((x) => x.hidden && x.id === m.st.cover)),
    ),
    cover = drawn
      ? `<span class="st-lay" style="--r:1.5">${stPrint(poTag(drawn, 'land', ''))}</span>`
      : hid
        ? ''
        : fmPrint(m.st.cover),
    last = [...plan.shots].sort((a, b) => b.w - a.w);
  // The end lays three of them side by side, from different cities where it can.
  const fan = [...last.filter((x, i) => last.findIndex((y) => y.run === x.run) === i), ...last]
    .filter((x, i, all) => all.indexOf(x) === i)
    .slice(0, 3)
    .sort((a, b) => a.a - b.a);
  el.innerHTML =
    `<div class="fm-top"><span>${esc(m.st.title)}</span><button class="iconbtn" data-action="fm-close" aria-label="Close the film">${icon('close')}</button></div>` +
    `<div class="fm-map"><canvas class="fm-land"></canvas><div class="fm-leaf"></div><canvas class="fm-road"></canvas></div>` +
    `<div class="fm-page">${holy ? '' : landHtml(m.cityIds.map((id) => C[id].country))}<div class="fm-head" aria-live="polite"></div><div class="fm-pics"><div class="fm-shot fm-cover"${cover ? '' : ' hidden'}>${cover}</div>${plan.runs
      .map((r) =>
        r.shots.length && !still
          ? ''
          : `<div class="fm-shot fm-stop" data-run="${r.i}">${
              r.shots.length
                ? fmFan(r.shots.slice(0, 3))
                : `<ol class="fm-list">${[...new Set(r.stops.map((s) => s.name))]
                    .slice(0, 4)
                    .map((x) => `<li>${esc(x)}</li>`)
                    .join('')}</ol>`
            }</div>`,
      )
      .join(
        '',
      )}${still ? '' : plan.shots.map((x, k) => `<figure class="fm-shot" data-k="${k}"><figcaption>${esc(x.s.name)}</figcaption></figure>`).join('')}<div class="fm-shot fm-end">${fan.length ? fmFan(fan) : cover}<div class="fm-acts"><button class="btn small" data-action="fm-again">${fmGlyph(FM_AGAIN, true)}<span>Watch again</span></button><button class="btn small ghost" data-action="fm-close">Done</button></div></div></div></div>` +
    `<div class="fm-pano" aria-hidden="true"><div class="fm-world"></div></div>` +
    `<div class="fm-foot"><button class="iconbtn" data-action="fm-play"></button><div class="fm-line"><i class="fm-done"></i>${plan.runs.map((r) => `<i class="fm-mile" style="left:${((r.a / plan.T) * 100).toFixed(2)}%;--day:${stColor(r.stops[0].day)}"></i>`).join('')}<i class="fm-now"></i><input type="range" min="0" max="${still ? plan.runs.length + 1 : Math.round(plan.T * 10)}" step="1" value="0" aria-label="Where in the film"></div><button class="iconbtn" data-action="fm-next" aria-label="Next city">${icon('arrow')}</button></div>`;
  const f = (FM = {
    m,
    el,
    plan,
    still,
    people,
    route: fmRoute(m),
    t: 0,
    page: 0,
    on: false,
    busy: true,
    focus: document.activeElement,
    at: {},
    tones: {},
    figs: [...el.querySelectorAll('figure')],
    stops: [...el.querySelectorAll('.fm-stop')],
    big: fmBikeEl('big', people, Math.min(29, 150 / n), 28),
    small: fmBikeEl('small', people, Math.min(20, 58 / n), 19),
  });
  for (const k of [
    'map',
    'land',
    'leaf',
    'road',
    'head',
    'pics',
    'pano',
    'world',
    'cover',
    'end',
    'done',
    'now',
  ])
    f.at[k] = el.querySelector('.fm-' + k);
  f.at.range = el.querySelector('input');
  f.at.play = el.querySelector('[data-action="fm-play"]');
  f.at.pano.append(f.big.el);
  f.at.map.append(f.small.el);
  // Back closes the film. A link straight to it becomes the story's own address first.
  const page = location.hash.split('/').slice(0, 3).join('/');
  if (location.hash !== page) history.replaceState(history.state, '', page);
  history.pushState({ ...(history.state || {}), roamFilm: 1 }, '');
  f.shut = [...document.body.children].filter(
    (x) => !x.inert && !/^(SCRIPT|STYLE)$/.test(x.tagName),
  );
  document.body.append(el);
  for (const x of f.shut) x.inert = true;
  document.body.classList.add('st-noscroll');
  f.map = L.map(f.at.leaf, {
    zoomControl: false,
    dragging: false,
    touchZoom: false,
    scrollWheelZoom: false,
    doubleClickZoom: false,
    boxZoom: false,
    keyboard: false,
    zoomAnimation: false,
    zoomSnap: 0,
    minZoom: 0,
    maxZoom: 18,
  }).setView([m.stops[0].lat, m.stops[0].lon], 5, { animate: false });
  if (S.street && navigator.onLine)
    streetTiles({ updateWhenZooming: false, updateWhenIdle: true }).addTo(f.map);
  const credit = f.map.attributionControl.getContainer();
  credit.classList.add('st-credit');
  credit.addEventListener('click', (e) => e.target.closest('a') || credit.classList.toggle('open'));
  worldReady();
  fmButton();
  fmLayout();
  f.size = new ResizeObserver(() => FM === f && fmLayout());
  f.size.observe(f.at.map);
  f.at.play.focus({ preventScroll: true });
  // The drawings of its cities and its first photos; whatever is late simply comes in as it can.
  fmFill(0);
  const ready = Promise.allSettled([
    skylineLoad(),
    ...plan.runs.map((r) => loadCity(r.id)),
    ...[...f.at.cover.querySelectorAll('img')].map((x) => x.decode?.()),
  ]);
  Promise.race([ready, new Promise((ok) => setTimeout(ok, 3500))]).then(() => {
    if (FM !== f) return;
    f.busy = false;
    fmWorld();
    fmDraw();
    if (!still) fmGo(true);
    el.classList.add('ready');
  });
  ready.then(() => FM === f && (fmWorld(), fmDraw()));
}

// Sizes, and everything measured in them: where the camera stands for each part, and how wide a city is.
function fmLayout() {
  const f = FM,
    { map, land, road, pano } = f.at,
    dpr = Math.min(2, window.devicePixelRatio || 1),
    w = map.clientWidth,
    h = map.clientHeight;
  if (!w || !h) return;
  Object.assign(f, { w, h, dpr });
  for (const cv of [land, road]) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const css = getComputedStyle(map),
    look = outlineStyle();
  f.tones = {
    paper: css.getPropertyValue('--fm-pale').trim(),
    ink: css.getPropertyValue('--ink').trim(),
    land: look.fillColor,
    edge: look.color,
    font: `650 ${parseFloat(css.fontSize) || 13}px ${css.fontFamily}`,
    size: parseFloat(css.fontSize) || 13,
  };
  f.map.invalidateSize({ animate: false, pan: false });
  const { runs, end } = f.plan,
    at = (r) => r.stops.map((s) => f.route.at[s.i]),
    all = fmView(f.route.pts, w, h, { most: 12, whole: true, side: 52 }),
    city = runs.map((r) => fmView(at(r), w, h, { most: 13, whole: true }));
  f.shotsAt = [{ a: -1, b: -1, to: all }];
  const go = (a, b, to) => f.shotsAt.push({ a, b, to });
  go(FM_OPEN - 1, FM_OPEN + 0.3, city[0]);
  runs.slice(1).forEach((r, i) => {
    const p = runs[i],
      way = f.route.pts.slice(p.stops.at(-1).i * 12, r.stops[0].i * 12 + 1),
      wide = fmView(way, w, h, { most: Math.min(11, city[i].z, city[i + 1].z), side: 60 });
    go(p.b, p.b + 0.75, wide);
    go(r.a - 0.65, r.a + 0.3, city[i + 1]);
  });
  go(end, end + 1.2, all);
  // The land below: a city's strip is four times as wide as it is high, open country between.
  const ph = pano.clientHeight,
    pw = pano.clientWidth,
    strip = ph * 4,
    gap = Math.max(ph * 3.2, pw * 0.7);
  Object.assign(f, { ph, pw, strip, gap, hold: pw * (pw > 700 ? 0.46 : 0.42) });
  const x = (i, part) => pw + i * (strip + gap) + part * strip,
    keys = [[0, x(0, 0) - Math.min(gap, pw) * 0.25]];
  runs.forEach((r, i) => {
    keys.push([r.a, x(i, 0.14)]);
    keys.push([r.b, x(i, i < runs.length - 1 ? 0.84 : 0.5)]);
  });
  keys.push([end + 1.6, x(runs.length - 1, 0.58)]);
  f.ride = fmCurve(keys);
  // Along the route: they ride on to the next photo's place, and wait there while it is shown.
  const far = f.route.far,
    legs = [[0, far(0)]];
  let was = far(0);
  const move = (a, b, to) => {
    if (to <= was) return;
    legs.push([a, was], [b, to]);
    was = to;
  };
  runs.forEach((r, i) => {
    if (i) move(r.a - FM_RIDE + 0.25, r.a - 0.12, far(r.stops[0].i));
    r.shots.forEach((s) => move(Math.max(r.a, s.a - 0.35), s.a + 0.5, far(s.s.i)));
    if (!r.shots.length) move(r.a + 0.2, r.b - 0.2, far(r.stops.at(-1).i));
  });
  move(end + 0.1, end + 1.2, far(f.m.stops.length - 1));
  f.legs = legs;
  f.seen = '';
  if (!f.busy) fmWorld();
  fmDraw();
}
// A smooth line through [time, place] points that never runs backwards (monotone cubic).
function fmCurve(k) {
  const n = k.length,
    d = [],
    g = [];
  for (let i = 0; i < n - 1; i++) d.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]));
  g[0] = d[0];
  g[n - 1] = 0;
  for (let i = 1; i < n - 1; i++)
    g[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (t) => {
    if (t <= k[0][0]) return k[0][1];
    if (t >= k[n - 1][0]) return k[n - 1][1];
    let i = 0;
    while (t > k[i + 1][0]) i++;
    const w = k[i + 1][0] - k[i][0],
      p = (t - k[i][0]) / w,
      q = 1 - p;
    return (
      k[i][1] * (1 + 2 * p) * q * q +
      g[i] * w * p * q * q +
      k[i + 1][1] * p * p * (3 - 2 * p) -
      g[i + 1] * w * p * p * q
    );
  };
}
// Lays the cities and the country between them out, once their drawings are here.
function fmWorld() {
  const f = FM,
    { runs } = f.plan,
    u = f.ph / 300,
    snowy = (r) => {
      const c = C[r.id];
      return typeof citySeason === 'function' && c.climate
        ? citySeason(c, fmMonth(r))?.snow > 0
        : false;
    },
    over = f.strip * 0.12,
    bit = (cls, x, w, inside) =>
      `<div class="${cls}" style="left:${x.toFixed(1)}px;width:${w.toFixed(1)}px">${inside}</div>`,
    open = (x, w, r, km = 0) =>
      bit(
        'fm-open skyline-strip',
        x,
        w,
        fmCountry(Math.round(w / u), f.m.id + r.id + r.i, snowy(r), km),
      );
  let html = open(0, f.pw + over, runs[0]);
  runs.forEach((r, i) => {
    const x = f.pw + i * (f.strip + f.gap),
      c = C[r.id],
      after = runs[i + 1],
      // To the nearest ten, as on a real one.
      km = after ? (after.km < 95 ? Math.round(after.km) : Math.round(after.km / 10) * 10) : 0;
    html += open(x + f.strip - over, (after ? f.gap : f.pw) + 2 * over, after || r, km);
    r.sky =
      typeof skylineSvg === 'function' && c.skyline
        ? skylineSvg(c.id, c.skyline, '', citySeason(c, fmMonth(r)))
        : '';
    html += bit('fm-city skyline-strip', x, f.strip, r.sky);
  });
  const all = f.pw + runs.length * (f.strip + f.gap) + f.pw;
  f.at.world.innerHTML = html + `<div class="fm-tar" style="width:${all.toFixed(0)}px"></div>`;
  f.at.world.style.setProperty('--u', u + 'px');
  f.bits = [...f.at.world.children].slice(0, -1).map((x) => ({
    x,
    a: parseFloat(x.style.left),
    b: parseFloat(x.style.left) + parseFloat(x.style.width),
    on: true,
  }));
}
const fmMonth = (r) => Number(FM.m.days[r.stops[0].day].date.slice(5, 7)) || 0;
// Photos are put on the page a few seconds before they are due.
function fmFill(t) {
  FM.figs.forEach((el, k) => {
    const s = FM.plan.shots[k];
    if (el.dataset.in || t < s.a - 7 || t > s.b + 1) return;
    el.dataset.in = '1';
    el.insertAdjacentHTML('afterbegin', fmPrint(s.id));
  });
}

// ---------------------------------------------------------------- one moment of it
// Where in the script a moment is: the opening, a city, on the way to one, or the end.
function fmPart(t) {
  const { runs, end } = FM.plan;
  if (t < FM_OPEN) return { open: true };
  if (t >= end) return { end: true, run: runs.at(-1) };
  const next = runs.find((r) => t < r.b);
  return t < next.a ? { to: next, run: runs[next.i - 1] } : { run: next, here: true };
}
function fmCamera(t) {
  const list = FM.shotsAt;
  let i = list.length - 1;
  while (i && t < list[i].a) i--;
  const { a, b, to } = list[i];
  if (!i || t >= b) return { ...to, still: true };
  return fmBetween(list[i - 1].to, to, fmEase((t - a) / (b - a)));
}
function fmAlong(t) {
  const k = FM.legs;
  let i = k.length - 1;
  while (i && t < k[i][0]) i--;
  return i === k.length - 1
    ? k[i][1]
    : fmMix(k[i][1], k[i + 1][1], fmEase((t - k[i][0]) / (k[i + 1][0] - k[i][0])));
}
function fmDraw() {
  const f = FM;
  if (!f?.shotsAt) return;
  const { t, plan, at } = f,
    part = fmPart(t),
    run = part.to || part.run || plan.runs[0],
    cam = fmCamera(t),
    s = fmAlong(t);

  // ---- the map
  const seen = `${cam.x},${cam.y},${cam.z}`;
  if (seen !== f.seen) {
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * cam.y))) * 180) / Math.PI;
    // The street tiles go along as they are, and new ones are asked for where the camera rests.
    f.map._move(L.latLng(lat, (cam.x - 0.5) * 360), cam.z, { flyTo: true });
    f.moved = true;
    fmLand(cam);
    f.seen = seen;
  } else if (!f.landed && WORLD) fmLand(cam);
  if (f.moved && (cam.still || !f.on)) {
    f.moved = false;
    f.map._moveEnd(true);
  }
  fmRoad(cam, s, part, run);

  // ---- the riders on it
  const p = fmPoint(f.route, s),
    k = 256 * 2 ** cam.z,
    x = (p[0] - cam.x) * k + f.w / 2,
    y = (p[1] - cam.y) * k + f.h / 2,
    way = part.to && t > part.run.b ? fmClip((t - part.run.b) / FM_RIDE) : 0,
    lift = part.to?.km > FM_FAR ? fmEase(way / 0.25) * fmEase((1 - way) / 0.25) : 0,
    holy = PO_HOLY.includes(run.id) || (part.run && PO_HOLY.includes(part.run.id)),
    ahead = fmPoint(f.route, Math.min(f.route.d.at(-1), fmNext(t))),
    step = f.ride(t),
    turn = step / 9;
  if (Math.abs(ahead[0] - p[0]) * k > 1) f.west = ahead[0] < p[0];
  // They stay inside the map's edges, a little beside the road if they must.
  const wide = f.small.long + 24,
    bx = fmClip(x - f.small.long / 2, 14, f.w - wide + 6);
  f.small.el.style.transform = `translate(${bx.toFixed(1)}px,${(y - 5 - lift * 10).toFixed(1)}px)`;
  f.small.el.classList.toggle('west', Boolean(f.west));
  // At the end they leave the map to the whole road and its names; below, they are still riding.
  // (Opacity and not visibility, here and below: in Safari's engine a drawing that was hidden with
  // visibility is never painted again.)
  f.small.el.style.opacity = holy ? 0 : part.end ? fmClip((plan.end + FM_RIDE - t) / 0.5) : 1;
  fmPedal(f.small, turn, lift);
  f.big.el.style.opacity = holy ? 0 : 1;

  // ---- the land below
  const left = step - f.hold;
  at.world.style.transform = `translate3d(${(-left).toFixed(1)}px,0,0)`;
  for (const b of f.bits || []) {
    const on = b.b > left - 200 && b.a < left + f.pw + 200;
    if (on === b.on) continue;
    b.on = on;
    b.x.style.opacity = on ? '' : 0;
  }
  f.big.el.style.transform = `translate(${(f.hold - f.big.long / 2).toFixed(1)}px,${(-lift * f.ph * 0.16).toFixed(1)}px)`;
  fmPedal(f.big, turn, lift);

  // ---- the photos
  const show = (el, on, o = 1, tf = '') => {
    if (el.hidden === on) el.hidden = !on;
    if (!on) return;
    el.style.opacity = o;
    el.style.transform = tf;
  };
  let jump = null;
  if (at.cover.firstChild) {
    const q = fmEase((t - FM_OPEN + 0.35) / 0.35);
    show(
      at.cover,
      q < 1,
      1 - q,
      `translateY(${(-q * 8).toFixed(1)}%) scale(${(1 - q * 0.04).toFixed(3)})`,
    );
  }
  if (!f.still) fmFill(t);
  f.figs.forEach((el, k) => {
    const shot = plan.shots[k],
      age = t - shot.a,
      gone = t - shot.b + 0.12,
      on = age > 0 && gone < 0.4,
      side = k % 2 ? 1 : -1,
      a = fmOut(age / 0.55),
      q = fmEase(gone / 0.4);
    // A photo's name goes before the balloon rises over it.
    if (on) el.style.setProperty('--fm-name', fmClip(1 - lift * 3));
    if (age > 0 && age < 0.6) jump = { shot, up: Math.sin((Math.PI * age) / 0.6) };
    show(
      el,
      on,
      Math.min(1, age / 0.18) * (1 - q),
      `translate(${(-side * q * 9).toFixed(2)}%,${((1 - a) * 46 - q * 5).toFixed(2)}%) rotate(${(side * ((1 - a) * 7 + 1.1) - side * q * 3).toFixed(2)}deg) scale(${(0.985 + 0.012 * Math.max(0, age)).toFixed(4)})`,
    );
  });
  for (const el of f.stops) {
    const r = plan.runs[el.dataset.run],
      a = f.still ? 1 : fmOut((t - r.a) / 0.5);
    show(el, Boolean(part.here) && part.run === r, a, `translateY(${((1 - a) * 20).toFixed(1)}%)`);
  }
  {
    const a = f.still ? 1 : fmOut((t - plan.end - 0.15) / 0.6);
    show(at.end, Boolean(part.end), a, `translateY(${((1 - a) * 24).toFixed(1)}%)`);
  }
  // Whoever took the photo is up out of the saddle as it is laid down.
  f.people.forEach((who, i) => {
    const by = jump && who.id === jump.shot.by?.id ? jump.up * 8 : 0,
      bob = f.still || t >= plan.end + 1.6 ? 0 : Math.abs(Math.sin(turn * 0.5 + i)) * 1.4;
    f.big.riders[i].style.transform = `translateY(${(-by - bob).toFixed(1)}px)`;
    f.small.riders[i].style.transform = `translateY(${(-by * 0.8).toFixed(1)}px)`;
  });

  // ---- the words, and the road along the foot
  const name = shortName(C[run.id]);
  if (part.open) fmHead('open', f.m.st.title, stRange(f.m));
  else if (part.end) fmHead('end', f.m.st.title, stSum(f.m));
  else if (part.to)
    fmHead('to' + run.i, `On to ${name}`, run.leg || `${num(Math.round(run.km))}\u00a0km`);
  else fmHead('at' + run.i, name, run.when);
  const q = f.still ? f.page / (plan.runs.length + 1) : t / plan.T;
  at.done.style.transform = `scaleX(${q.toFixed(4)})`;
  at.now.style.left = (q * 100).toFixed(2) + '%';
  if (document.activeElement !== at.range || !f.drag)
    at.range.value = f.still ? f.page : Math.round(t * 10);
  const said = part.open ? 'The start' : part.end ? 'The end' : name;
  if (f.said !== said) at.range.setAttribute('aria-valuetext', (f.said = said));
}
// The place on the road they are riding to at a moment, so they face the way they go.
function fmNext(t) {
  return FM.legs.find((k) => k[0] > t + 0.01)?.[1] ?? FM.legs.at(-1)[1];
}
function fmHead(key, title, small) {
  const f = FM;
  if (f.said0 === key) return;
  f.said0 = key;
  f.at.head.innerHTML = `<div class="fm-words${/^(open|end)$/.test(key) ? ' whole' : ''}"><h2>${esc(title)}</h2><p>${esc(small)}</p></div>`;
}
function fmLand(cam) {
  const f = FM,
    g = f.at.land.getContext('2d'),
    k = 256 * 2 ** cam.z,
    list = fmLandShapes();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, f.at.land.width, f.at.land.height);
  if (!list) return;
  f.landed = true;
  const [hw, hh] = [f.w / 2 / k, f.h / 2 / k];
  g.fillStyle = f.tones.land;
  g.strokeStyle = f.tones.edge;
  g.lineWidth = 1 / k;
  // The world repeats sideways, for a trip that crosses the date line.
  for (let o = Math.floor(cam.x - hw); o <= Math.floor(cam.x + hw); o++) {
    g.setTransform(
      k * f.dpr,
      0,
      0,
      k * f.dpr,
      ((o - cam.x) * k + f.w / 2) * f.dpr,
      (-cam.y * k + f.h / 2) * f.dpr,
    );
    for (const { path, box } of list) {
      if (
        box[0] + o > cam.x + hw ||
        box[2] + o < cam.x - hw ||
        box[1] > cam.y + hh ||
        box[3] < cam.y - hh
      )
        continue;
      g.fill(path);
      g.stroke(path);
    }
  }
}
// The piece of a line inside the map, or null. Zoomed in on a city, a road to the next one runs on
// for a hundred screens, and painting all its dashes would be slow.
function fmInside([x0, y0], [x1, y1], w, h) {
  let a = 0,
    b = 1;
  for (const [p, q] of [
    [x0 - x1, x0 + 40],
    [x1 - x0, w + 40 - x0],
    [y0 - y1, y0 + 40],
    [y1 - y0, h + 40 - y0],
  ]) {
    if (!p) {
      if (q < 0) return null;
    } else if (p < 0) a = Math.max(a, q / p);
    else b = Math.min(b, q / p);
  }
  return a < b
    ? [
        [fmMix(x0, x1, a), fmMix(y0, y1, a)],
        [fmMix(x0, x1, b), fmMix(y0, y1, b)],
      ]
    : null;
}
function fmRoad(cam, s, part, run) {
  const f = FM,
    { route, tones, m, w, h } = f,
    g = f.at.road.getContext('2d'),
    k = 256 * 2 ** cam.z,
    to = ([x, y]) => [(x - cam.x) * k + w / 2, (y - cam.y) * k + h / 2];
  g.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.lineJoin = 'round';
  const line = (path, width, color, dash = [], alpha = 1) => {
    g.lineWidth = width;
    g.strokeStyle = color;
    g.setLineDash(dash);
    g.lineCap = dash.length ? 'butt' : 'round';
    g.globalAlpha = alpha;
    g.stroke(path);
    g.globalAlpha = 1;
  };
  const ahead = new Path2D(),
    done = new Map(),
    lay = (path, a, b) => {
      const c = fmInside(a, b, w, h);
      if (!c) return;
      if (path.x !== c[0][0] || path.y !== c[0][1]) path.moveTo(...c[0]);
      path.lineTo(...c[1]);
      [path.x, path.y] = c[1];
    },
    dots = route.pts.map(to),
    here = to(fmPoint(route, s));
  for (let i = 1; i < dots.length; i++) {
    const day = route.day(i);
    if (route.d[i] <= s || route.d[i - 1] < s) {
      if (!done.has(day)) done.set(day, new Path2D());
      lay(done.get(day), dots[i - 1], route.d[i] <= s ? dots[i] : here);
    }
    if (route.d[i] > s) lay(ahead, route.d[i - 1] < s ? here : dots[i - 1], dots[i]);
  }
  line(ahead, 2.2, tones.ink, [2, 7], 0.42);
  // Travelled: two lanes in the day's own colour, with their painted line.
  for (const p of done.values()) line(p, 9, tones.paper);
  for (const [day, p] of done) line(p, 6, stColor(day));
  for (const p of done.values()) line(p, 1.4, '#fff', [5, 6], 0.95);

  const stone = ([x, y], r, color, full, o = 1) => {
    g.globalAlpha = o;
    g.beginPath();
    g.moveTo(x - r, y + r);
    g.lineTo(x - r, y - r * 0.2);
    g.arc(x, y - r * 0.2, r, Math.PI, 0);
    g.lineTo(x + r, y + r);
    g.closePath();
    g.lineWidth = 4.5;
    g.strokeStyle = tones.paper;
    g.stroke();
    g.fillStyle = full ? color : tones.paper;
    g.fill();
    if (!full) {
      g.lineWidth = 2;
      g.strokeStyle = color;
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  g.setLineDash([]);
  // Close up, every place they stopped; from further off, one stone and a name for each city.
  const near = fmClip((cam.z - 8.6) / 0.9),
    taken = [];
  if (near > 0)
    for (const x of m.stops) {
      const at = to(route.at[x.i]);
      if (at[0] < -20 || at[1] < -20 || at[0] > w + 20 || at[1] > h + 20) continue;
      if (taken.some((o) => Math.hypot(o[0] - at[0], o[1] - at[1]) < 13)) continue;
      taken.push(at);
      stone(at, 6, stColor(x.day), route.far(x.i) <= s + 1e-9, near);
    }
  if (near < 1) {
    g.font = tones.font;
    g.textAlign = 'center';
    // The two being ridden between come first, then the rest in order: all the stones, then the names
    // that find room under or beside theirs.
    const first = f.plan.runs.filter((r) => r === run || r === part.run),
      list = [...new Map([...first, ...f.plan.runs].map((r) => [r.id, r])).values()]
        .map((r) => ({ r, at: to(route.at[r.stops[0].i]) }))
        .filter(({ at: [x, y] }) => x > 0 && y > 0 && x < w && y < h),
      stones = [],
      words = [];
    for (const { r, at } of list) {
      if (stones.some((o) => Math.hypot(o[0] - at[0], o[1] - at[1]) < 13)) continue;
      stones.push(at);
      stone(at, 7, stColor(r.stops[0].day), route.far(r.stops[0].i) <= s + 1e-9, 1 - near);
    }
    for (const { r, at } of list) {
      const name = shortName(C[r.id]),
        half = g.measureText(name).width / 2 + 3,
        keep = (x) => fmClip(x, half + 4, w - half - 4),
        low = tones.size,
        spot = [
          [keep(at[0]), at[1] + low + 10],
          [keep(at[0] - half - 11), at[1] + 5],
          [keep(at[0] + half + 11), at[1] + 5],
          [keep(at[0] - half - 4), at[1] + low + 10],
          [keep(at[0] + half + 4), at[1] + low + 10],
        ].find(
          ([x, y]) =>
            y < h - 6 &&
            !stones.some(
              (o) => Math.abs(o[0] - x) < half + 8 && o[1] > y - low - 7 && o[1] < y + 9,
            ) &&
            !words.some((o) => Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < low + 4),
        );
      if (!spot) continue;
      words.push({ x: spot[0], y: spot[1], half });
      g.globalAlpha = 1 - near;
      g.lineWidth = 4;
      g.strokeStyle = tones.paper;
      g.strokeText(name, ...spot);
      g.fillStyle = tones.ink;
      g.fillText(name, ...spot);
    }
    g.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- playing it
function fmButton() {
  const f = FM,
    b = f.at.play,
    over = f.t >= f.plan.T,
    [d, say] = f.still
      ? ['', 'Back']
      : f.on
        ? [FM_PAUSE, 'Pause']
        : over
          ? [FM_AGAIN, 'Watch again']
          : [FM_PLAY, 'Play'];
  b.innerHTML = d ? fmGlyph(d, over && !f.on) : icon('left');
  b.setAttribute('aria-label', say);
  if (f.still) {
    b.disabled = !f.page;
    f.el.querySelector('[data-action="fm-next"]').disabled = f.page > f.plan.runs.length;
  }
  f.el.classList.toggle('paused', !f.on);
}
function fmGo(on) {
  const f = FM;
  if (!f || f.still || f.busy) return;
  if (on && f.t >= f.plan.T) f.t = 0;
  f.on = on;
  f.last = 0;
  f.wait = 0;
  cancelAnimationFrame(f.raf);
  if (on) f.raf = requestAnimationFrame(fmTick);
  else fmDraw();
  fmButton();
}
function fmTick(now) {
  const f = FM;
  if (!f?.on) return;
  const dt = f.last ? Math.min(0.1, (now - f.last) / 1000) : 0;
  f.last = now;
  // A photo still on its way is waited for, a little.
  const due = f.plan.shots.findIndex((x) => x.a >= f.t && x.a < f.t + dt),
    img = due >= 0 ? f.figs[due].querySelector('img') : null;
  if (img && !img.complete && f.wait < 2.5) f.wait += dt;
  else {
    f.t = Math.min(f.plan.T, f.t + dt);
    if (due < 0) f.wait = 0;
    fmDraw();
  }
  if (f.t >= f.plan.T) return fmGo(false);
  f.raf = requestAnimationFrame(fmTick);
}
// Straight to a moment (a still page when nothing moves).
function fmSeek(t) {
  FM.t = fmClip(t, 0, FM.plan.T);
  fmDraw();
  fmButton();
}
function fmPage(k) {
  const f = FM,
    { runs, T } = f.plan;
  f.page = fmClip(k, 0, runs.length + 1);
  fmSeek(!f.page ? 0 : f.page > runs.length ? T : runs[f.page - 1].b - 0.01);
}
// On to the next city, or back to the start of this one (and from its start, to the one before).
function fmSkip(by) {
  const f = FM;
  if (f.still) return fmPage(f.page + by);
  const marks = [0, ...f.plan.runs.map((r) => r.a), f.plan.end];
  fmSeek(
    by > 0
      ? (marks.find((a) => a > f.t + 0.05) ?? f.plan.T)
      : (marks.filter((a) => a < f.t - 0.8).at(-1) ?? 0),
  );
}
function filmClose(how = 'user') {
  const f = FM;
  if (!f) return;
  FM = null;
  cancelAnimationFrame(f.raf);
  f.size.disconnect();
  f.map.remove();
  f.el.remove();
  for (const x of f.shut) x.inert = false;
  if (!$('.st-tap, .st-sheet')) document.body.classList.remove('st-noscroll');
  if (how === 'user' && history.state?.roamFilm) history.back();
  if (how !== 'leave') f.focus?.focus?.({ preventScroll: true });
}
window.addEventListener('popstate', () => FM && !history.state?.roamFilm && filmClose('history'));
document.addEventListener('click', (e) => {
  const a = FM && e.target.closest?.('[data-action^="fm-"]')?.dataset.action;
  if (!a) return;
  if (a === 'fm-close') filmClose();
  else if (a === 'fm-next') fmSkip(1);
  else if (a === 'fm-play') FM.still ? fmSkip(-1) : fmGo(!FM.on);
  else if (a === 'fm-again') {
    if (FM.still) fmPage(0);
    else {
      fmSeek(0);
      fmGo(true);
    }
    FM.at.play.focus({ preventScroll: true });
  }
});
// Dragging along the road at the foot holds the film until you let go.
document.addEventListener('input', (e) => {
  const f = FM;
  if (!f || e.target !== f.at.range) return;
  if (f.still) return fmPage(Number(e.target.value));
  if (!f.drag) f.drag = { on: f.on };
  if (f.on) fmGo(false);
  fmSeek(Number(e.target.value) / 10);
});
document.addEventListener('change', (e) => {
  const f = FM;
  if (!f?.drag || e.target !== f.at.range) return;
  const { on } = f.drag;
  f.drag = null;
  if (on) fmGo(true);
});
// A tap anywhere holds it and starts it again; a swipe sideways goes a city on or back, down closes.
let fmTouch = null;
document.addEventListener('pointerdown', (e) => {
  fmTouch =
    FM &&
    e.isPrimary &&
    e.target.closest?.('.fm') &&
    !e.target.closest('button, a, input, .st-credit')
      ? [e.clientX, e.clientY]
      : null;
});
document.addEventListener('pointerup', (e) => {
  const from = fmTouch;
  fmTouch = null;
  if (!FM || !from || !e.isPrimary) return;
  const dx = e.clientX - from[0],
    dy = e.clientY - from[1];
  if (dy > 90 && dy > Math.abs(dx)) filmClose();
  else if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) fmSkip(dx < 0 ? 1 : -1);
  else if (Math.hypot(dx, dy) < 10)
    FM.still ? fmSkip(dx + from[0] < innerWidth * 0.3 ? -1 : 1) : fmGo(!FM.on);
});
window.addEventListener('keydown', (e) => {
  if (!FM || e.ctrlKey || e.metaKey || e.altKey) return;
  const range = e.target === FM.at.range;
  if (e.key === 'Escape') filmClose();
  else if (e.key === 'ArrowRight' && !range) fmSkip(1);
  else if (e.key === 'ArrowLeft' && !range) fmSkip(-1);
  else if (e.key === ' ' && !e.target.closest?.('button, a')) {
    e.preventDefault();
    fmGo(!FM.on);
  }
});
document.addEventListener('visibilitychange', () => document.hidden && FM?.on && fmGo(false));
