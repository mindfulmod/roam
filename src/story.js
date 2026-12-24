// Trip stories: a logged trip told as a route on a map and a day-by-day timeline, with the time
// spent at each place and a few picked photos. The first one is a made-up sample (data/stories.json)
// so the format can be judged before accounts and real logging exist.
// The stories themselves (STORIES) and the home page's door into them (storyTile) are in
// trips.js, which the home page loads first.
const LOVES_KEY = 'roam-story-loves';
// One colour per day, so the route reads in order on the map and in the timeline.
const ST_COLORS = [
  '#d1495b',
  '#e07a1f',
  '#a9820c',
  '#3a8f5a',
  '#16808a',
  '#2f6fd0',
  '#6a4fc4',
  '#b0429f',
  '#7a5a43',
];
const stColor = (day) => ST_COLORS[day % ST_COLORS.length];
const stStacked = () => matchMedia('(max-width: 900px)').matches;
let storyMap = null,
  storyNow = null,
  stEditing = false;

const stMins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
function stDur(m) {
  const h = Math.floor(m / 60),
    r = m % 60;
  return h && r ? `${h} h ${r} min` : h ? `${h} h` : `${r} min`;
}
// The same on a stop card's narrow time column: "1 h 40", "2 h", "50 min"; never wraps.
function stDurShort(m) {
  const h = Math.floor(m / 60),
    r = m % 60;
  return h && r ? `${h} h ${String(r).padStart(2, '0')}` : h ? `${h} h` : `${r} min`;
}
function stKm(a, b) {
  const rad = Math.PI / 180,
    dLat = (b.lat - a.lat) * rad,
    dLon = (b.lon - a.lon) * rad;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
// One date formatter per set of options: building an Intl formatter costs far more than using one.
const stDateFmt = new Map();
function stDate(d, opts) {
  const k = JSON.stringify(opts || {});
  let f = stDateFmt.get(k);
  if (!f) stDateFmt.set(k, (f = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts })));
  return f.format(new Date(d + 'T12:00:00Z'));
}
function stLoves() {
  try {
    return new Set(JSON.parse(localStorage.getItem(LOVES_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

// Flattens the story into ordered stops with everything the page needs worked out once.
// The person using the app (the sample plays Alex) and whether they travelled on this trip.
const stMe = () => DATA.social?.me || 'alex';
const stMine = (st) => st.travellers.some((t) => t.id === (st.me || stMe()));
// A story built from a log (yours on this phone, or a trip logged with friends) is changed by
// fixing the log, never in the story editor.
const stFromLog = (st) => Boolean(st.local || st.shared);
// The people on the trip (a shared trip also lists "the group", for stops by someone who left).
const stPeople = (st) => st.travellers.filter((t) => !t.ghost);
// Friends outside the trip, for ripples.
// A shared story names the friends its places reached (viewers.js); the sample names its own.
const stPerson = (id) =>
  storyNow?.st.people?.[id] || DATA.social?.people?.[id] || { name: id, color: '#627572' };
// A trip with one traveller: nobody else logged a stop or took a photo, so the story does not
// keep saying who did. Stops left by someone who has since gone ("the group") still say so.
const stSolo = (st) => stPeople(st).length < 2;
const stShowBy = (st, t) => !st || !stSolo(st) || Boolean(t?.ghost);

// Which day of the trip a day is, counting the ones nobody logged: Day 7 is the seventh day away.
const stDayNo = (days, i) => tpDays(days[0].date, days[i].date) + 1;
const stSpan = (m) => m.days.at(-1).no;
function storyModel(id) {
  const st = (typeof ST_DRAFT !== 'undefined' && ST_DRAFT[id]) || STORIES[id];
  if (!st) return null;
  const who = Object.fromEntries(st.travellers.map((t) => [t.id, t])),
    mine = stMine(st);
  const stops = [],
    days = [];
  st.days.forEach((d, di) => {
    const no = stDayNo(st.days, di),
      day = { ...d, i: di, no, rows: [], mins: 0, places: 0 };
    d.stops.forEach((s) => {
      const mins = stMins(s.out) - stMins(s.in);
      if (s.leg) {
        day.rows.push({ leg: true, name: s.leg, in: s.in, out: s.out, mins, note: s.note });
        return;
      }
      const p = s.place ? P[s.place] : null;
      if (s.place && !p) return;
      const stop = {
        uid: s.uid,
        i: stops.length,
        day: di,
        dayNo: no,
        n: day.places + 1,
        id: p?.id || '',
        name: p?.name || s.name,
        area: p?.area || s.area || '',
        osm: p ? '' : s.osm || '',
        local: p ? p.local : s.local ? { name: s.local } : null,
        cityId: p?.cityId || s.city,
        lat: p?.lat ?? s.lat,
        lon: p?.lon ?? s.lon,
        in: s.in,
        out: s.out,
        mins,
        est: s.est === true,
        by: who[s.by],
        note: s.note || '',
        myNote: s.myNote || '',
        // Travellers see photos hidden from viewers, marked; viewers never get them.
        photos: (s.photos || [])
          .map((x, k) => ({ ...x, k }))
          .filter((x) => PHOTO[x.id] && (mine || !x.hidden))
          .map((x) => ({ ...x, by: who[x.by] })),
        ripples: (st.ripples || []).filter((r) => r.place && r.place === s.place),
        loves: s.loves || 0,
        comments: s.talk || s.comments || [],
        // A shared trip's stop: the rows it was logged as, and who loved it (viewers.js).
        sids: s.sids || [],
        lovers: s.lovers || [],
      };
      stops.push(stop);
      day.rows.push(stop);
      day.mins += mins;
      day.places++;
    });
    days.push(day);
  });
  let km = 0;
  for (let i = 1; i < stops.length; i++) km += stKm(stops[i - 1], stops[i]);
  const cityIds = [...new Set(stops.map((s) => s.cityId))];
  // One screen for the cover, then one per day and per stop, and one for the end, for the
  // tap-through view. A one-day trip needs no screen for its day: the cover gives its date.
  const slides = [{ cover: true }];
  days.forEach((d) => {
    if (days.length > 1) slides.push({ day: d });
    d.rows.filter((r) => !r.leg).forEach((r) => slides.push({ day: d, stop: r }));
  });
  slides.push({ end: true });
  return { id, st, stops, days, km, cityIds, slides };
}

const stAvatar = (t, cls = '') => fcAvatar(t, cls, ` title="${esc(t.name)}"`);
// Who logged a stop, as their face alone. The name is there for screen readers and on hover.
const stByFace = (t) =>
  `<span class="st-by" title="Logged by ${esc(t.name)}">${stAvatar(t, 'tiny')}<span class="sr-only">Logged by ${esc(t.name)}</span></span>`;

// Outside links use our own plain icons: other companies' logos need their permission.
const ST_LINK_ICON = { maps: 'pin', tripadvisor: 'chat' };
const stBrand = (k) => icon(ST_LINK_ICON[k]);
// Outside links for a stop, as two small marks beside its name: where it is, and what others say.
function stLinks(s) {
  const maps = s.id
    ? mapsPin(P[s.id])
    : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${s.lat},${s.lon}`);
  const ta = s.id
    ? 'https://www.tripadvisor.com/Search?q=' + encodeURIComponent(`${s.name} ${P[s.id].cityName}`)
    : '';
  const link = (url, k, label) =>
    external(
      url,
      stBrand(k),
      `st-brand ${k}" title="${label}" aria-label="${esc(s.name)} on ${label}`,
    );
  return `<span class="st-brands">${link(maps, 'maps', 'Google Maps')}${ta ? link(ta, 'tripadvisor', 'Tripadvisor') : ''}</span>`;
}
const stLoveBtn = (s) => {
  if (storyNow.st.shared) return vwLoveBtn(s);
  const mine = stLoves().has(storyNow.id + ':' + s.i);
  return `<button class="st-act ${mine ? 'on' : ''}" data-action="story-love" data-i="${s.i}" aria-pressed="${mine}" aria-label="Love this stop">${icon('heart')}<span>${s.loves + (mine ? 1 : 0) || ''}</span></button>`;
};
// Your own trip's places are places you've been: no "Want to go" on them.
const stWantBtn = (s) => {
  const want = s.id && saved(s.id);
  return s.id && !stMine(storyNow.st)
    ? `<button class="st-act ${want ? 'on' : ''}" data-action="story-want" data-id="${s.id}" aria-pressed="${want}">${icon(want ? 'check' : 'plus')}<span>${want ? 'On my list' : 'Want to go'}</span></button>`
    : '';
};
// The ripple: friends who saved a place from this story, and what happened next. It shows on the
// stop, on its pin and at the top of the story, and is never added up into a score.
const stRipText = (r) =>
  r.went
    ? `<strong>${esc(stPerson(r.who).name)} went</strong>, ${esc(r.after)}`
    : `<strong>${esc(stPerson(r.who).name)} saved it</strong> · ${esc(r.after)}`;
const stRipFace = (r) => stAvatar({ ...stPerson(r.who), id: r.who }, 'tiny');
// Their photo of the same spot: a guide photo stands in, since the sample has no real one.
function stRipLater(r) {
  const g = galleryFor(r.place)[1] || galleryFor(r.place)[0];
  return g ? galleryImg(g, true, '160px') : photoTag(r.place);
}
function stRipLines(s) {
  return s.ripples.length
    ? `<div class="st-rips">${s.ripples.map((r) => `<p class="st-rip ${r.went ? 'went' : ''}"><i class="st-rip-mark">${icon('ripple')}</i>${stRipFace(r)}<span class="st-rip-text">${stRipText(r)}</span>${r.went ? `<span class="st-rip-later">${stRipLater(r)}</span>` : ''}</p>`).join('')}</div>`
    : '';
}
// Names in a sentence: "Maya", "Maya and Leo", "Maya, Leo and Sam".
const stNames = (ids) => {
  const n = [...new Set(ids)].map((id) => stPerson(id).name);
  return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n.at(-1) : n[0] || '';
};
// Their photos of the same spot. The sample has none of its own, so Commons photos of the
// place stand in; `shots` picks which ones.
function stRipShots(r, sizes = '300px') {
  const gal = galleryFor(r.place),
    shots = (r.shots || [1]).map((k) => gal[k]).filter(Boolean);
  return shots.length ? shots.map((g) => galleryImg(g, true, sizes)) : [photoTag(r.place)];
}
// "Where this trip led": one post per place, with everyone it reached. Opening one shows the
// ripple spreading out from the stop, person by person.
function stRipStrip(m) {
  const went = (s) => s.ripples.filter((r) => r.went).length,
    posts = m.stops.filter((s) => s.ripples.length).sort((a, b) => went(b) - went(a));
  if (!posts.length) return '';
  const mine = stMine(m.st);
  return `<section class="st-ripples" aria-labelledby="st-rip-h"><header><i class="st-rip-mark big">${icon('ripple')}</i><div><h2 id="st-rip-h">Where this trip led</h2><p>${mine ? 'Places friends saved from your story.' : 'Places friends saved from this story.'}</p></div></header><div class="st-rip-row">${posts
    .map((s) => {
      const went = s.ripples.filter((r) => r.went),
        later = went.flatMap((r) => stRipShots(r, '200px').slice(0, 2)).slice(0, 3),
        then = s.photos[0] ? photoTag(s.photos[0].id) : photoTag(s.id),
        faces = `<span class="st-faces">${s.ripples.map((r) => stRipFace(r)).join('')}</span>`;
      const line = went.length
        ? `<strong>${esc(stNames(went.map((r) => r.who)))} went to ${esc(s.name)}</strong><small>${went.length > 1 ? 'One after the other' : esc(went[0].after)} · Day ${s.dayNo}, stop ${s.n}</small>`
        : `<strong>${esc(stNames(s.ripples.map((r) => r.who)))} saved ${esc(s.name)}</strong><small>${esc(s.ripples[0].after)} · Day ${s.dayNo}, stop ${s.n}</small>`;
      return `<button class="st-rip-card${went.length ? ' went' : ''}" data-action="story-ripple" data-i="${s.i}" style="--day:${stColor(s.day)}">${
        went.length
          ? `<span class="st-rip-collage n${later.length + 1}"><span>${then}<em>Then</em></span>${later.map((x, j) => `<span>${x}${j ? '' : `<em>Later</em>`}</span>`).join('')}</span>`
          : `<span class="st-rip-one">${then}</span>`
      }<span class="st-rip-copy">${faces}<span>${line}</span></span></button>`;
    })
    .join(
      '',
    )}</div><p class="st-rip-key"><span class="st-pin rip demo" style="--day:var(--teal)" aria-hidden="true"></span> A ring marks each place that led somewhere.</p></section>`;
}
// Photos in a story are prints: each keeps its own shape, whole, on a mat with a cut edge. The shape
// (width over height, --r) comes with the photo; one that is not known yet is read off the photo as
// it arrives. Very long or very tall ones stop at a shape a page can hold.
const stFit = (r) => Math.min(2.4, Math.max(0.56, r));
const stShape = (id, r = PHOTO[id]?.r) =>
  ` data-shape="${esc(id)}"${r > 0 ? ` style="--r:${stFit(r).toFixed(3)}"` : ''}`;
const stPrint = (html) => `<span class="st-print">${html}</span>`;
document.addEventListener(
  'load',
  (e) => {
    const box = e.target.closest?.('[data-shape]'),
      { naturalWidth: w, naturalHeight: h } = e.target;
    if (!box || box.style.getPropertyValue('--r') || !(w > 2 && h > 2)) return;
    const p = PHOTO[box.dataset.shape];
    if (p) p.r = w / h;
    box.style.setProperty('--r', stFit(w / h).toFixed(3));
  },
  true,
);
// A gallery photo's tag says its size, so its print has the right shape from the start.
const stTagShape = (html) => {
  const m = / width="(\d+)" height="(\d+)"/.exec(html);
  return stShape('', m ? m[1] / m[2] : 0);
};
// A stop's photos, laid out as on an album page: two that fit side by side share a row at one
// height; two wide ones step across the page on a phone, so neither shrinks to a strip.
function stPhotosHtml(s) {
  if (!s.photos.length) return '';
  const one = (x) => {
      const inner = `${stPrint(photoTag(x.id))}${stCap(x, s.by)}`;
      return stEditing
        ? edPhotoHtml(s, x, s.photos.indexOf(x))
        : `<button class="st-photo${x.hidden ? ' hid' : ''}"${stShape(x.id)} data-action="story-stop" data-i="${s.i}" data-k="${s.photos.indexOf(x)}" aria-label="${esc(x.caption ? `Open photo: ${x.caption}` : 'Open photo')}">${inner}</button>`;
    },
    rows = s.photos.length % 2 ? [s.photos.slice(0, 1)] : [];
  for (let k = s.photos.length % 2; k < s.photos.length; k += 2)
    rows.push(s.photos.slice(k, k + 2));
  const wide = (row) =>
    row.length > 1 && row.reduce((t, x) => t + stFit(PHOTO[x.id]?.r || 1.33), 0);
  return `<div class="st-photos">${rows
    .map(
      (row) =>
        `<div class="st-prow${wide(row) > 2.6 ? ' step' : ''}">${row.map(one).join('')}</div>`,
    )
    .join('')}</div>`;
}
const stCommentWord = (n) => `${n} comment${n === 1 ? '' : 's'}`;
// A photo's caption on its card: who took it (unless they were the only traveller, or it is the
// one already named on the stop), its words, and whether viewers see it.
function stCap(x, logged) {
  const by = stShowBy(storyNow?.st, x.by) && x.by?.id !== logged?.id,
    text = [x.caption, x.hidden ? 'hidden from viewers' : ''].filter(Boolean).join(' · ');
  return by || text
    ? `<span class="st-cap">${by ? stAvatar(x.by, 'tiny') : ''} ${esc(text)}</span>`
    : '';
}
// A stop in the timeline: its milestone on the day's road, and its words and photos beside it. The
// whole of it opens the stop's own page (storyStop). Time there is a stretch of road, one dash for
// each half hour.
function stStopHtml(s) {
  const st = storyNow?.st,
    by = stShowBy(st, s.by) ? ` ${stByFace(s.by)}` : '',
    area = st?.local
      ? s.id || s.osm
        ? esc(s.area)
        : 'Added by you'
      : `${esc(s.area)}${s.id || st?.shared ? '' : ' · added by the group'}`;
  return `<article class="st-stop${s.ripples.length ? ' has-rip' : ''}" id="st-stop-${s.i}" data-i="${s.i}" ${stEditing ? '' : 'data-action="story-stop"'} style="--day:${stColor(s.day)}"><b class="st-num" aria-label="Stop ${s.n} of day ${s.day + 1}">${s.n}</b><div class="st-body"><div class="st-head"><h4><button class="inline-link" data-action="story-stop" data-i="${s.i}">${esc(s.name)}</button></h4>${stLinks(s)}</div><p class="st-time"><strong>${s.in}</strong>${s.est ? '' : `<i class="st-bar" style="--n:${stDashes(s.mins)}"></i><span aria-label="${stDur(s.mins)} there">${stDurShort(s.mins)}</span>`}</p>${area || by ? `<p class="st-area">${area}${by}</p>` : ''}${typeof socPickBadge === 'function' ? socPickBadge(storyNow.id, s.id) : ''}${s.note ? `<p class="st-note">${esc(s.note)}</p>` : ''}${stPhotosHtml(s)}${stRipLines(s)}${stEditing ? edStopTools(s) : stActsHtml(s)}</div></article>`;
}
// Half hours as dashes of a centre line: always one, never more than fit on the line.
const stDashes = (mins) => Math.min(8, Math.max(1, Math.round(mins / 30)));
const stActsHtml = (s) =>
  `<div class="st-acts">${stLoveBtn(s)}${stWantBtn(s)}${s.comments.length ? `<button class="st-act st-talk" data-action="story-stop" data-i="${s.i}" data-to="comments">${icon('chat')}<span>${stCommentWord(s.comments.length)}</span></button>` : ''}</div>`;

// One day: its road runs down the page from its own milestone, past each stop. A day that starts in
// a new city opens on that city's drawn skyline, whose road turns down into the day's.
function stDayHtml(day) {
  const cities = (d) => d.rows.filter((r) => !r.leg).map((r) => r.cityId),
    before = storyNow?.days[day.i - 1],
    here = cities(day)[0],
    sky = !stEditing && here && (!before || cities(before).at(-1) !== here) ? stSkyHtml(here) : '';
  let html = `${sky}<header class="st-day" id="st-day-${day.i}" data-day="${day.i}"><b class="st-daystone" aria-hidden="true">${day.no}</b><span class="eyebrow">Day ${day.no} · ${stDate(day.date, { weekday: 'short', day: 'numeric', month: 'short' })}${day.feel || day.best ? `<span class="st-feel${day.best ? ' best' : ''}">${day.best ? icon('star') : ''}${esc(day.feel || 'Best day')}</span>` : ''}</span><h3>${esc(day.title)}${stEditing ? `<button class="iconbtn ed-pen" data-action="ed-day" data-day="${day.i}" aria-label="Rename day ${day.i + 1}">${icon('pencil')}</button>` : ''}</h3><p>${esc(day.city)} · ${day.places} ${day.places === 1 ? 'place' : 'places'}</p></header>${stEditing ? '' : spStoryHtml(day)}`;
  day.rows.forEach((r, i) => {
    const prev = day.rows[i - 1];
    if (prev && !r.leg && !prev.leg) {
      const gap = stMins(r.in) - stMins(prev.out);
      if (gap > 0)
        html += `<p class="st-gap"><span>${stDur(gap)}</span><span class="sr-only"> to the next stop</span></p>`;
    }
    html += r.leg
      ? `<div class="st-leg"><i class="st-legmark">${icon('train')}</i><div><strong>${esc(r.name)}</strong><span>${r.in} to ${r.out} · ${stDur(r.mins)}</span>${r.note ? `<p>${esc(r.note)}</p>` : ''}</div></div>`
      : stStopHtml(r);
  });
  if (stEditing)
    html += `<button class="ed-add" data-action="ed-add" data-day="${day.i}">${icon('plus')} Add a place to Day ${day.no}</button>`;
  return `<section class="st-dayroad${sky ? ' from-sky' : ''}" style="--day:${stColor(day.i)}">${html}</section>`;
}
// A city's skyline (src/skyline.js) in a story. It keeps its space and is drawn when it comes near
// the screen, so a trip of nine cities opens as fast as a trip of one.
const stSkyHtml = (cid) =>
  `<div class="st-sky" data-sky-city="${esc(cid)}" aria-hidden="true"></div>`;
function stSkyWatch() {
  const io = (storyNow.skyIO = new IntersectionObserver(
    (list) =>
      list
        .filter((e) => e.isIntersecting)
        .forEach(({ target }) => {
          io.unobserve(target);
          const id = target.dataset.skyCity;
          loadCity(id).then(
            () => {
              if (!target.isConnected || !C[id]) return;
              target.innerHTML = citySkyline(C[id]);
              skylineLoad();
            },
            () => {},
          );
        }),
    { rootMargin: '500px 0px' },
  ));
  $$('.st-sky').forEach((el) => io.observe(el));
}

// A passport stamp for a city. Each country keeps its own stamp, the way real ones differ: a
// round one with the country round the top, a framed postal one, an octagon, or a round one with
// a perforated rim, in one of three inks. Pressed with uneven ink (#st-ink in index.html).
// Long names are squeezed to fit: the city's to the inner width, the country's round the arc.
const stHash = (t) => [...t].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 14);
function stStamp(c, date, i) {
  const h = stHash(c.country),
    shape = h % 4,
    // Charcoal ink is the rarer one.
    ink = ['', 'alt', '', 'alt', 'dark'][(h >> 3) % 5],
    tilt = [-7, 5, -3, 8][i % 4],
    country = c.country.toUpperCase(),
    city = c.name.toUpperCase(),
    long = city.length > 11 ? ' long' : '',
    squeeze = (w) => (city.length > 7 ? ` textLength="${w}" lengthAdjust="spacingAndGlyphs"` : ''),
    fit = (t, w, max) => Math.min(max, Math.floor((w / (t.length * 0.74)) * 10) / 10),
    cityText = (y, w) =>
      `<text x="60" y="${y}" text-anchor="middle" class="city${long}"${squeeze(w)}>${esc(city)}</text>`,
    dateText = (y) =>
      `<text x="60" y="${y}" text-anchor="middle" class="date">${esc(date.toUpperCase())}</text>`;
  let body;
  if (shape === 1) {
    // Framed, like a postmark on a card: straight country line, city, date, a dashed inner frame.
    const size = fit(country, 84, 10);
    body = `<rect x="5" y="22" width="110" height="76" rx="6" /><rect x="12" y="29" width="96" height="62" rx="2" class="thin dash" /><text x="60" y="47" text-anchor="middle" class="rim" style="font-size:${size}px">${esc(country)}</text><path d="M30 53h60" class="thin" />${cityText(72, 84)}${dateText(85)}`;
  } else if (shape === 2) {
    // An octagon, country across the top over a rule.
    const oct = (r) =>
      Array.from({ length: 8 }, (_, k) => {
        const a = ((k * 45 + 22.5) * Math.PI) / 180;
        return `${(60 + r * Math.cos(a)).toFixed(1)},${(60 + r * Math.sin(a)).toFixed(1)}`;
      }).join(' ');
    const size = fit(country, 66, 11);
    body = `<polygon points="${oct(56)}" /><polygon points="${oct(48)}" class="thin" /><text x="60" y="44" text-anchor="middle" class="rim" style="font-size:${size}px">${esc(country)}</text><path d="M34 51h52" class="thin" />${cityText(68, 80)}${dateText(84)}`;
  } else {
    // Round, the country round the top arc; shape 3 has a perforated outer rim.
    const rim = shape === 3 ? country : `★ ${country} ★`,
      size = fit(rim, 106, 12);
    body = `<circle cx="60" cy="60" r="54"${shape === 3 ? ' class="perf"' : ''} /><circle cx="60" cy="60" r="46" class="thin" /><path id="st-arc-${c.id}" d="M26 60a34 34 0 0 1 68 0" fill="none" stroke="none" /><text class="rim"${size < 13 ? ` style="font-size:${size}px"` : ''}><textPath href="#st-arc-${c.id}" startOffset="50%" text-anchor="middle">${esc(rim)}</textPath></text>${cityText(68, 84)}${dateText(86)}`;
  }
  return `<svg class="st-stamp ${ink}" viewBox="0 0 120 120" style="--tilt:${tilt}deg" role="img" aria-label="${esc(c.name)} stamp, ${esc(date)}"><g class="ink">${body}</g></svg>`;
}

// The journey in one line: each city in order with its days. Sits on the cover photo. A trip
// through more than five cities keeps its first two and its last, and folds the rest into one.
function stRibbon(m) {
  let legs = m.cityIds.map((cid) => {
    const ds = m.stops.filter((s) => s.cityId === cid).map((s) => s.dayNo);
    const c = m.stops.find((s) => s.cityId === cid).day;
    return { name: C[cid].name, a: Math.min(...ds), b: Math.max(...ds), c };
  });
  // One city is no journey: the title already names it.
  if (legs.length < 2) return '';
  const route = legs.map((l) => esc(l.name)).join(', then ');
  if (legs.length > 5) {
    const mid = legs.slice(2, -1);
    legs = [
      ...legs.slice(0, 2),
      {
        name: `${mid.length} more`,
        a: Math.min(...mid.map((l) => l.a)),
        b: Math.max(...mid.map((l) => l.b)),
        c: mid[0].c,
      },
      legs.at(-1),
    ];
  }
  return `<ol class="st-ribbon" aria-label="Route: ${route}">${legs.map((l, i) => `<li style="--day:${stColor(l.c)};--i:${i}"><i></i><strong>${esc(l.name)}</strong><span>${l.a === l.b ? `Day ${l.a}` : `Days ${l.a}\u2060–\u2060${l.b}`}</span></li>`).join('')}</ol>`;
}
const stRange = (m) => {
  const a = m.days[0].date,
    b = m.days[m.days.length - 1].date,
    last = stDate(b, { day: 'numeric', month: 'short', year: 'numeric' });
  return a === b ? last : `${stDate(a, { day: 'numeric', month: 'short' })} to ${last}`;
};
// The trip's sums are milestones, side by side on one road.
const stCount = (n, one, many = one) =>
  `<div><strong>${n}</strong><span>${n === 1 ? one : many}</span></div>`;

// The cover and the facts row, on their own so an edit can redraw them in place.
function stHeroHtml(m) {
  const { st } = m,
    range = stRange(m),
    people = stPeople(st),
    names = people.map((t) => esc(t.name)).join(', ');
  return `<section class="shared-hero story-hero">${photoTag(st.cover, '', false)}<div class="shared-hero-copy">${landHtml(m.cityIds.map((id) => C[id].country))}${st.sample ? '<span class="soc-sample">Sample</span>' : ''}<h1>${esc(st.title)}${stEditing ? `<button class="iconbtn ed-pen light" data-action="ed-title" aria-label="Edit the title">${icon('pencil')}</button>` : ''}</h1><p>${esc(range)} · ${esc(st.blurb)}</p><div class="st-people">${people.map((t) => stAvatar(t)).join('')}<span>${names}</span></div>${stRibbon(m)}</div><span class="hero-credit">${photoCredit(st.cover)}</span>${stEditing ? `<button class="btn small light ed-cover" data-action="ed-cover">${icon('camera')} Change cover</button>` : ''}</section>`;
}
function stFactsHtml(m) {
  const { st, stops } = m,
    id = m.id,
    seen = stPeople(st).length + st.viewers.length,
    lock = st.local
      ? 'Only you can see this'
      : st.shared
        ? vwLockText(st)
        : `Only ${seen} people can see this`;
  const km = Math.round(m.km / 10) * 10;
  return `<div class="st-facts"><div class="st-miles">${stCount(stSpan(m), 'day', 'days')}${stCount(m.cityIds.length, 'city', 'cities')}${stCount(stops.length, 'place', 'places')}${km ? stCount(num(km), 'km<span class="sr-only"> between stops</span>') : ''}</div><div class="st-who"><button class="st-lock" data-action="story-audience">${icon('info')}<span>${lock}</span></button>${stFromLog(st) && stMine(st) ? `<a class="btn small ghost ed-open" href="${st.shared ? `#/log?trip=${esc(st.trip)}` : '#/log'}">${icon('pencil')} Fix<span class="ed-long"> it in the log</span></a>` : ''}${stMine(st) && !stEditing && !stFromLog(st) ? `<a class="btn small ghost ed-open" href="#/story/${esc(id)}/edit">${icon('pencil')} Edit<span class="ed-long"> the story</span></a>` : ''}</div></div>`;
}

// The trip in numbers, for its end. A number never wraps away from its word.
const stSum = (m) =>
  [
    `${stSpan(m)}\u00a0${stSpan(m) === 1 ? 'day' : 'days'}`,
    `${m.cityIds.length}\u00a0${m.cityIds.length === 1 ? 'city' : 'cities'}`,
    `${m.stops.length}\u00a0${m.stops.length === 1 ? 'place' : 'places'}`,
  ].join(' · ');
// Where to go from the end of a story: your own trip leads to your next one; a friend's can
// become a plan of your own.
const stNextHtml = (m, cls) =>
  stMine(m.st)
    ? `<a class="${cls}" href="#/trip">${icon('calendar')}<span>Plan your next trip</span></a>`
    : `<button class="${cls}" data-action="story-plan">${icon('plus')}<span>Plan something like this</span></button>`;
// A friend's story ends with its places as pictures, each one tap from your list: the ones you
// loved first, then the ones its travellers loved most. One per place, six at most.
function stPicks(m) {
  if (stMine(m.st)) return [];
  const mine = (s) =>
      m.st.shared ? s.lovers.some((l) => l.who === tsMe()) : stLoves().has(m.id + ':' + s.i),
    seen = new Set();
  return m.stops
    .filter((s) => s.id && !seen.has(s.id) && seen.add(s.id))
    .map((s, j) => ({
      s,
      j,
      w: (mine(s) ? 1000 : 0) + (s.loves || s.lovers.length) * 10 + (s.photos.length ? 5 : 0),
    }))
    .sort((a, b) => b.w - a.w || a.j - b.j)
    .slice(0, 6)
    .map((x) => x.s);
}
const stPickBtn = (id) => {
  const on = saved(id);
  return `<button class="st-pick-btn ${on ? 'on' : ''}" data-action="story-want" data-id="${id}" aria-pressed="${on}" aria-label="${on ? 'On my list' : 'Want to go'}: ${esc(P[id].name)}">${icon(on ? 'check' : 'plus')}</button>`;
};
const stPickCount = (picks) => {
  const n = picks.filter((s) => saved(s.id)).length;
  return n ? `${n} on your list` : 'Tap + to keep a place';
};
function stPicksHtml(m) {
  const picks = stPicks(m);
  if (!picks.length) return '';
  return `<div class="st-picks"><p class="st-picks-head"><strong>Want to go?</strong><span class="st-picks-n">${stPickCount(picks)}</span></p><ul class="st-picks-row">${picks
    .map(
      (s) =>
        `<li class="st-pick" style="--day:${stColor(s.day)}"><button class="st-pick-pic" data-action="story-stop" data-i="${s.i}" aria-label="Open ${esc(s.name)}">${s.photos[0] ? photoTag(s.photos[0].id) : photoTag(s.id)}</button><span class="st-pick-name">${esc(s.name)}</span>${stPickBtn(s.id)}</li>`,
    )
    .join('')}</ul></div>`;
}
// The end of the timeline: everyone who went, standing together where the trip ended. Reading down to it draws the whole route again on the map.
function stEndHtml(m) {
  const last = m.stops.at(-1).cityId;
  return `<section class="st-end" id="st-end"><div class="st-arrive" aria-hidden="true">${stSkyHtml(last)}<span class="st-together">${stPeople(
    m.st,
  )
    .slice(0, 6)
    .map((t) => stAvatar(t))
    .join(
      '',
    )}</span></div><span class="eyebrow">The end</span><h3>${esc(m.st.title)}</h3><p>${esc(stRange(m))} · ${stSum(m)}</p>${stPicksHtml(m)}${keepsakeDoor(m.id, m)}${stNextHtml(m, 'btn')}</section>`;
}

function renderStory(id) {
  // Opening the editor starts the travellers' shared working copy.
  if (
    location.hash.split('/')[3] === 'edit' &&
    STORIES[id] &&
    stMine(STORIES[id]) &&
    !stFromLog(STORIES[id])
  )
    edDraft(id);
  const m = storyModel(id);
  if (!m) {
    $('#app').innerHTML =
      `<div class="wrap"><section class="empty"><h1>This story isn't here.</h1><p class="muted">The link may be old, or the story is no longer shared with you.</p><a class="btn" href="#/">Start exploring</a></section></div>`;
    return;
  }
  // On a first visit the words of its cities may still be on their way (areas, local names). The
  // samples carry theirs with the app.
  if (
    !moreDone &&
    !m.st.sample &&
    !withCities(
      m.cityIds,
      () => renderStory(id),
      () => ($('#app').innerHTML = loadingPage()),
    )
  )
    return;
  storyNow = m;
  const { st, stops, days } = m;
  // Your own story is the last stage of your trip, under Trip; a friend's comes to you in the Feed.
  headerActive(stMine(st) ? 'trip' : 'feed');
  stEditing = location.hash.split('/')[3] === 'edit' && stMine(st) && !stFromLog(st);
  const trip = stEditing ? null : tpOfStory(id);
  if (trip) tpRemember(trip, 'story');
  document.body.classList.toggle('st-editing', stEditing);
  document.title = `${st.title} · Tandem Roads`;
  // Only stops with a leaving time somebody gave, or the next place gave, say how long.
  const timed = stops.filter((s) => !s.est);
  const cityMins = m.cityIds.map((cid) => ({
    c: C[cid],
    mins: timed.filter((s) => s.cityId === cid).reduce((a, s) => a + s.mins, 0),
    date: days[stops.find((s) => s.cityId === cid).day].date,
  }));
  const topMins = Math.max(...cityMins.map((x) => x.mins));
  const longest = [...timed].sort((a, b) => b.mins - a.mins).slice(0, 5);
  // Where the time went, once there is something to compare: two cities, or three stops.
  const bars = cityMins.length > 1 && cityMins.every((x) => x.mins > 0),
    top = timed.length > 2,
    time =
      bars || top
        ? `<div class="st-panel"><h2>Where the time went</h2>${bars ? `<div class="st-citybars">${cityMins.map((x) => `<div class="st-citybar"><span>${esc(x.c.name)}</span><i style="--w:${Math.round((x.mins / topMins) * 100)}%"></i><em>${stDur(x.mins)}</em></div>`).join('')}</div>` : ''}${top ? `<h3>Longest stops</h3><ol class="st-longest">${longest.map((s, k) => `<li style="--n:${k};--day:${stColor(s.day)};--w:${Math.max(8, Math.round((s.mins / longest[0].mins) * 100))}%"><button data-action="story-goto" data-i="${s.i}"><span class="st-long-pic" aria-hidden="true">${stPrint(photoTag(s.photos[0]?.id || s.id))}</span><span class="st-long-name">${esc(s.name)}</span><i class="st-long-bar" aria-hidden="true"></i><em>${stDur(s.mins)}</em></button></li>`).join('')}</ol>` : ''}</div>`
        : '';
  $('#app').innerHTML =
    `<div class="wrap story-page">` +
    tpBarHtml(trip, 'story') +
    stHeroHtml(m) +
    (stEditing ? '' : wuCardHtml(id, m) || '') +
    stFactsHtml(m) +
    (stEditing ? edBanner(m) : stRipStrip(m)) +
    `<div class="story-layout"><div class="story-mapcol"><div class="story-mapbox"><div id="story-map" aria-label="Map of the trip route"></div><div class="story-maptools">${stops.length > 1 ? `<button class="btn small" data-action="story-play" id="story-play" aria-pressed="false">${icon('route')}<span>Play the trip</span></button>` : ''}<span class="story-now" id="story-now" aria-live="polite"></span></div></div><div class="chips story-days${days.length > 1 ? '' : ' one'}" id="story-days"><button class="chip st-playchip" data-action="story-play">${icon('route')}<span>Play</span></button>${days.length > 1 ? `<button class="chip active" data-action="story-day" data-id="all">Whole trip</button>${days.map((d) => `<button class="chip" data-action="story-day" data-id="${d.i}" style="--day:${stColor(d.i)}">Day ${d.no}</button>`).join('')}` : ''}</div></div>` +
    `<div class="story-timeline" id="story-timeline">${days.map((d) => stDayHtml(d)).join('')}${stEditing ? '' : stEndHtml(m)}</div></div>` +
    `<section class="st-after${time ? '' : ' one'}">${time}` +
    `<div class="st-panel st-passport">${landHtml(m.cityIds.map((id) => C[id].country))}<h2>What this trip left behind</h2><p class="muted">${stSolo(st) ? `${esc(st.country)}, filled in on your map.` : `${esc(st.country)}, filled in on ${stPeople(st).length} maps.`}</p><div class="st-stamps">${cityMins.map((x, i) => stStamp(x.c, stDate(x.date, { day: 'numeric', month: 'short', year: 'numeric' }), i)).join('')}</div></div></section>` +
    (st.sample
      ? `<p class="st-samplenote">${icon('info')} This is a sample. The travellers and their notes are made up, and Tandem Roads' own photos stand in for theirs. Loves and your want-to-go list are saved on this device only.</p>`
      : '') +
    footer() +
    '</div>';
  storyMapInit(m);
  storyWatch();
  stSkyWatch();
  wuFillCard();
  if (stEditing) edBar();
  else spStoryFill();
  if (stStacked() && location.hash.split('/')[3] === 'tap') storyTap(0);
}

function storyMapInit(m) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  storyMap = L.map('story-map', {
    zoomControl: !isMobile(),
    minZoom: 2,
    maxZoom: 18,
    attributionControl: true,
    scrollWheelZoom: false,
  });
  storyMap.createPane('offline-outline');
  storyMap.getPane('offline-outline').style.zIndex = '150';
  worldOutline({
    pane: 'offline-outline',
    style: outlineStyle(),
    interactive: false,
  }).addTo(storyMap);
  if (S.street && navigator.onLine) storyTiles();
  storyLayers(m);
  m.calm = calm;
  storyFitAll(false);
  const far = () => {
    storyMap.getContainer().parentElement?.classList.toggle('far', storyMap.getZoom() < 10);
    requestAnimationFrame(storyDeclutter);
  };
  storyMap.on('zoomend', far);
  far();
  // On phones the map credit folds down to a small "i" so it does not cover the route.
  const credit = storyMap.attributionControl.getContainer();
  credit.classList.add('st-credit');
  L.DomEvent.disableClickPropagation(credit);
  credit.addEventListener('click', (e) => {
    if (!e.target.closest('a')) credit.classList.toggle('open');
  });
  setTimeout(() => {
    if (!storyMap) return;
    storyMap.invalidateSize();
    if (storyNow === m && m.active < 0 && !$('.st-tap')) storyFitAll(false);
  }, 120);
}
// Route lines, numbered pins and city labels, in one group so an edit can redraw them in place.
function storyLayers(m) {
  m.layer?.remove();
  m.layer = L.layerGroup().addTo(storyMap);
  const pts = m.stops.map((s) => [s.lat, s.lon]);
  // One line per day, so the day being read stands out from the rest of the route.
  L.polyline(pts, { color: '#6b7a78', weight: 2, opacity: 0.55, dashArray: '2 7' }).addTo(m.layer);
  m.lines = m.days.map((d) =>
    L.polyline(
      m.stops.filter((s) => s.day === d.i).map((s) => [s.lat, s.lon]),
      { color: stColor(d.i), weight: 6, opacity: 0.95, lineJoin: 'round' },
    ).addTo(m.layer),
  );
  // Each day's road has its centre line painted on.
  m.lanes = m.lines.map((l) =>
    L.polyline(l.getLatLngs(), {
      color: '#fff',
      weight: 1.4,
      opacity: 0.95,
      dashArray: '5 6',
      lineCap: 'butt',
      interactive: false,
    }).addTo(m.layer),
  );
  m.markers = m.stops.map((s) =>
    L.marker([s.lat, s.lon], {
      title: `Day ${s.dayNo}, stop ${s.n}: ${s.name}${s.ripples.length ? ` · led ${s.ripples.map((r) => stPerson(r.who).name).join(' and ')} here` : ''}`,
      keyboard: false,
      icon: L.divIcon({
        className: '',
        html: `<div class="st-pin${s.ripples.length ? ' rip' : ''}" data-pin="${s.i}" style="--day:${stColor(s.day)}">${s.n}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      }),
    })
      .on('click', () => {
        const k = m.slides.findIndex((x) => x.stop === s);
        $('.st-tap') ? storyTap(k) : storyGoto(s.i);
      })
      .addTo(m.layer),
  );
  m.bounds = L.latLngBounds(pts);
  storyCityLabels(m);
}

// Street tiles from OpenStreetMap, the same as every other map in the app. They label places in
// the local script; English labels everywhere would need a keyed provider (Esri asks for a key).
function storyTiles(map = storyMap) {
  streetTiles({ updateWhenIdle: true }).addTo(map);
}
// City labels for the zoomed-out view, where single stops are too close together to tell apart.
function storyCityLabels(m) {
  // Cities close enough to overlap at this zoom (Kyoto, Nara, Osaka) share one label.
  const groups = [];
  m.cityIds.forEach((cid) => {
    const mine = m.stops.filter((s) => s.cityId === cid),
      at = { lat: mine[0].lat, lon: mine[0].lon },
      g = groups.find((o) => stKm(o.at, at) < 120);
    if (g) (g.names.push(C[cid].name), g.mine.push(...mine));
    else groups.push({ at, names: [C[cid].name], mine: [...mine] });
  });
  m.tips = [];
  groups.forEach((g) => {
    const ds = g.mine.map((s) => s.dayNo),
      a = Math.min(...ds),
      b = Math.max(...ds),
      lat = g.mine.reduce((t, s) => t + s.lat, 0) / g.mine.length,
      lon = g.mine.reduce((t, s) => t + s.lon, 0) / g.mine.length;
    const mk = L.marker([lat, lon], {
      keyboard: false,
      icon: L.divIcon({
        className: '',
        html: `<div class="st-citydot" style="--day:${stColor(g.mine[0].day)}"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      }),
      zIndexOffset: 2000,
    })
      .bindTooltip(
        `<strong>${esc(g.names.join(' · '))}</strong> ${a === b ? `Day ${a}` : `Days ${a}–${b}`} · ${g.mine.length} ${g.mine.length === 1 ? 'place' : 'places'}`,
        {
          permanent: true,
          direction: 'top',
          offset: [0, -8],
          className: 'st-citytip',
          interactive: true,
        },
      )
      .on('click', () => storyCity(g))
      .addTo(m.layer);
    m.tips.push({ mk, n: g.mine.length });
  });
  m.tips.sort((a, b) => b.n - a.n);
}
// On a long trip seen whole, city labels would pile on top of each other. Where two overlap, the
// one with more places keeps its label and the other waits for a closer zoom (its dot stays).
function storyDeclutter() {
  const m = storyNow;
  if (!m?.tips || !storyMap) return;
  const shown = [];
  for (const { mk } of m.tips) {
    const el = mk.getTooltip()?.getElement();
    if (!el) continue;
    el.classList.remove('st-tip-hid');
    const r = el.getBoundingClientRect(),
      hit = shown.some(
        (o) => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top,
      );
    if (hit) el.classList.add('st-tip-hid');
    else shown.push(r);
  }
}
function storyCity(g) {
  storyPlay(false);
  storyNow.hold = Date.now() + 1200;
  storyMap.fitBounds(L.latLngBounds(g.mine.map((s) => [s.lat, s.lon])), {
    padding: [36, 36],
    maxZoom: 14,
    animate: !storyNow.calm,
  });
}
// The stop nearest the reading line becomes the active one, and the map follows it.
function storyWatch() {
  const m = storyNow;
  m.active = -1;
  m.io = new IntersectionObserver(
    (entries) => {
      // With the tap-through or a stop open on top, the page underneath is not being read.
      if ($('.st-tap') || $('.st-sheet')) return;
      const hit = entries.filter((e) => e.isIntersecting).pop();
      if (!hit || window.scrollY <= 40 || Date.now() <= (m.hold || 0)) return;
      if (hit.target.id === 'st-end') storyEnd();
      else storyActive(Number(hit.target.dataset.i));
    },
    {
      rootMargin: matchMedia('(max-width: 900px)').matches
        ? '-60% 0px -25% 0px'
        : '-42% 0px -50% 0px',
    },
  );
  $$('.st-stop, #st-end').forEach((el) => m.io.observe(el));
}
function storyActive(i, zoom = true) {
  const m = storyNow;
  if (!m || !storyMap || i === m.active) return;
  m.active = i;
  m.ended = false;
  const s = m.stops[i];
  $$('.st-stop.active').forEach((el) => el.classList.remove('active'));
  $('#st-stop-' + i)?.classList.add('active');
  stWalk(s);
  $$('.st-pin.active').forEach((el) => el.classList.remove('active'));
  $(`.st-pin[data-pin="${i}"]`)?.classList.add('active');
  m.markers.forEach((mk, k) => mk.setZIndexOffset(k === i ? 1000 : 0));
  storyDayLines(s.day);
  const now = $('#story-now');
  if (now) now.textContent = `Day ${s.dayNo}, stop ${s.n} · ${s.name}`;
  $$('#story-days .chip').forEach((c) =>
    c.classList.toggle('active', c.dataset.id === String(s.day)),
  );
  storyChipIntoView();
  if (!zoom || Date.now() < (m.hold || 0)) return;
  clearTimeout(m.fly);
  m.fly = setTimeout(() => {
    if (!storyMap) return;
    const far =
      storyMap.getZoom() < 12 || storyMap.distance(storyMap.getCenter(), [s.lat, s.lon]) > 9000;
    if (m.calm || !far)
      storyMap.setView([s.lat, s.lon], Math.max(storyMap.getZoom(), 13), { animate: !m.calm });
    else storyMap.flyTo([s.lat, s.lon], 13, { duration: 0.9 });
  }, 140);
}
// Whoever logged the stop you are reading stands on the road beside it, and walks on as you do.
function stWalk(s) {
  const at = $(`#st-stop-${s.i}`);
  if (!at || stEditing) return;
  const was = $('.st-walk'),
    who = s.by || stPeople(storyNow.st)[0],
    el = was || document.createElement('span'),
    from = was?.getBoundingClientRect().top;
  if (el.dataset.who !== who.id) {
    el.className = 'st-walk';
    el.setAttribute('aria-hidden', 'true');
    el.dataset.who = who.id;
    el.innerHTML = stAvatar(who, 'tiny');
  }
  at.append(el);
  if (storyNow.calm || from == null || !el.animate) return;
  const by = Math.max(-innerHeight, Math.min(innerHeight, from - el.getBoundingClientRect().top));
  el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], {
    duration: 480,
    easing: 'cubic-bezier(0.3, 0.8, 0.3, 1)',
  });
}
function storyDayLines(day) {
  storyNow.lines.forEach((l, k) =>
    l.setStyle(
      day < 0 || k === day
        ? { weight: day < 0 ? 6 : 7, opacity: 0.95 }
        : { weight: 3, opacity: 0.3 },
    ),
  );
  storyNow.lanes.forEach((l, k) => l.setStyle({ opacity: day < 0 || k === day ? 0.95 : 0 }));
  $$('.st-pin[data-pin]').forEach((el) =>
    el.classList.toggle('dim', day >= 0 && storyNow.stops[Number(el.dataset.pin)].day !== day),
  );
}
// Keeps the active day chip visible in its sideways-scrolling row without moving the page.
function storyChipIntoView() {
  rowPickIntoView($('#story-days .chip.active'), $('#story-days .chip:not(.st-playchip)'));
}
// Scrolls so the element sits just under the pinned map on small screens, or mid-screen beside it.
function storyScroll(el) {
  if (!el) return;
  const r = el.getBoundingClientRect(),
    stacked = stStacked();
  // Measured from where the map sits once pinned, which it may not be yet near the top of the page.
  const col = $('.story-mapcol');
  const offset = stacked
    ? parseFloat(getComputedStyle(col).top) + col.offsetHeight + 12
    : Math.max(110, (innerHeight - r.height) / 2);
  window.scrollTo({
    top: r.top + window.scrollY - offset,
    behavior: storyNow?.calm ? 'auto' : 'smooth',
  });
}
function storyGoto(i) {
  storyScroll($('#st-stop-' + i));
  storyActive(i);
  // Stops the cards scrolling past from stealing the highlight on the way there.
  storyNow.hold = Date.now() + 1200;
}
// Whole-trip view, with room left around the route for the city labels and the play button.
// A trip of one place (or a few close together) stops at a neighbourhood's streets.
function storyFitAll(animate) {
  storyMap.fitBounds(storyNow.bounds, {
    paddingTopLeft: [64, 48],
    paddingBottomRight: [64, 62],
    maxZoom: 14,
    animate,
  });
}
// The end of the story: every day lit and the whole route in view, drawn in again day by day.
function storyEnd() {
  const m = storyNow;
  if (!m || !storyMap || m.ended) return;
  m.ended = true;
  m.active = -1;
  clearTimeout(m.fly);
  $$('.st-stop.active, .st-pin.active').forEach((el) => el.classList.toggle('active', false));
  $$('#story-days .chip').forEach((c) => c.classList.toggle('active', c.dataset.id === 'all'));
  const now = $('#story-now');
  if (now) now.textContent = '';
  storyChipIntoView();
  storyDayLines(-1);
  storyFitAll(!m.calm);
  storyDraw();
}
// Draws each day's line in, one after another, like the route on the cover.
function storyDraw() {
  const m = storyNow;
  if (!m || m.calm) return;
  m.lines.forEach((l, k) => {
    const el = l.getElement();
    if (!el) return;
    el.setAttribute('pathLength', '100');
    el.style.setProperty('--k', Math.min(k, 12));
    el.classList.toggle('st-trace', false);
    el.getBoundingClientRect();
    el.classList.toggle('st-trace', true);
    const lane = m.lanes[k].getElement();
    lane?.classList.remove('st-lane-in');
    lane?.style.setProperty('--k', Math.min(k, 12));
    lane?.getBoundingClientRect();
    lane?.classList.add('st-lane-in');
  });
}
function storyDay(id) {
  const m = storyNow;
  if (!m || !storyMap) return;
  storyPlay(false);
  $$('#story-days .chip').forEach((c) => c.classList.toggle('active', c.dataset.id === id));
  if (id === 'all') {
    m.active = -1;
    $$('.st-stop.active, .st-pin.active').forEach((el) => el.classList.remove('active'));
    $('#story-now').textContent = '';
    storyDayLines(-1);
    storyFitAll(!m.calm);
    storyChipIntoView();
    return;
  }
  const dayStops = m.stops.filter((s) => s.day === Number(id));
  m.hold = Date.now() + 1500;
  clearTimeout(m.fly);
  storyActive(dayStops[0].i, false);
  storyMap.fitBounds(L.latLngBounds(dayStops.map((s) => [s.lat, s.lon])), {
    padding: [40, 40],
    maxZoom: 14,
    animate: !m.calm,
  });
  storyChipIntoView();
  storyScroll($('#st-day-' + id));
}
// Play walks through every stop in order, like someone telling the trip.
function storyPlay(on) {
  const m = storyNow;
  if (!m) return;
  clearInterval(m.timer);
  m.timer = null;
  const b = $('#story-play');
  if (b) {
    b.setAttribute('aria-pressed', String(on));
    b.querySelector('span').textContent = on ? 'Pause' : 'Play the trip';
  }
  if (!on) return;
  let i = m.active >= m.stops.length - 1 ? 0 : Math.max(0, m.active);
  storyGoto(i);
  m.timer = setInterval(() => {
    if (i < m.stops.length - 1) return storyGoto(++i);
    // Played to the last stop: on to the end, with the whole route drawn in again.
    storyPlay(false);
    storyScroll($('#st-end'));
    m.hold = Date.now() + 1200;
    storyEnd();
  }, 3200);
}
// Tap-through, for phones: the live map stays on top and follows along, while the lower half
// shows one day or one stop at a time. The page's own map is borrowed while this is open.
function storyTap(k) {
  const m = storyNow;
  if (!m || !storyMap) return;
  storyPlay(false);
  if (k >= m.slides.length) {
    storyTapClose(false);
    $('.st-after')?.scrollIntoView({ block: 'start' });
    return;
  }
  k = Math.max(0, k);
  const was = m.tap ?? -1;
  m.tap = k;
  let el = $('.st-tap');
  if (!el) {
    el = document.createElement('div');
    el.className = 'st-tap';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'The trip, one stop at a time');
    el.innerHTML = `<div class="st-tap-head"><span></span><button class="iconbtn st-tap-x" data-action="story-tap-close" aria-label="Close">${icon('close')}</button></div><div class="story-mapbox st-tap-map"></div><div class="st-tap-road" aria-hidden="true"></div><div class="st-tap-card"></div>`;
    m.tapFocus = document.activeElement;
    // On a phone a stop first peeks up to about half height, so the map and the day stay in
    // view; scrolling the stop, or tapping its top bar, brings it up to full height.
    if (matchMedia('(max-width: 760px)').matches) el.classList.add('peek');
    if (!m.calm) {
      el.classList.add('opening');
      setTimeout(() => el.classList.remove('opening'), 450);
    }
    document.body.append(el);
    document.body.classList.add('st-noscroll');
    el.querySelector('.st-tap-map').append($('#story-map'));
    storyMap.invalidateSize();
    storyMap.fire('zoomend');
    el.querySelector('.st-tap-x').focus({ preventScroll: true });
  }
  const { cover, day, stop, end } = m.slides[k],
    whole = cover || end;
  const dayStops = whole ? [] : m.stops.filter((s) => s.day === day.i);
  const shot = whole ? null : stop ? stop.photos[0] : dayStops.flatMap((s) => s.photos)[0];
  let copy;
  if (cover)
    copy = `<p class="st-tap-when">${esc(stRange(m))}</p><h2>${esc(m.st.title)}</h2><p class="st-tap-area">${esc(m.st.blurb)}</p>${stRibbon(m)}<p class="st-tap-hint">Tap to start ${icon('arrow')}</p>`;
  else if (end)
    copy = `<p class="st-tap-when">The end · ${esc(stRange(m))}</p><h2>${esc(m.st.title)}</h2><p class="st-tap-area">${stSum(m)}</p>${stPicksHtml(m)}<div class="st-tap-acts">${stNextHtml(m, 'st-act')}<button class="st-act" data-action="story-tap-again">${icon('route')}<span>Watch again</span></button></div>`;
  else if (stop) {
    // Who took the photo, or logged the stop, unless they were the only one travelling.
    const who = shot ? shot.by : stop.by,
      by = stShowBy(m.st, who),
      line = [shot ? shot.caption || '' : '', stop.area].filter(Boolean);
    copy = `<p class="st-tap-when"><b class="st-num">${stop.n}</b>${stop.in}${stop.est ? '' : ` · ${stDur(stop.mins)} here`}</p><h2>${esc(stop.name)}</h2>${stop.note ? `<p class="st-tap-note">${esc(stop.note)}</p>` : ''}${by || line.length ? `<p class="st-tap-by">${by ? (shot ? stAvatar(who, 'tiny') + `<span class="sr-only">Photo by ${esc(who.name)}</span>` : stByFace(who)) : ''} ${esc(line.join(' · '))}</p>` : ''}${stop.ripples.length ? `<p class="st-tap-rip">${icon('ripple')} ${stop.ripples.map(stRipText).join(' · ')}</p>` : ''}<div class="st-tap-acts">${stLoveBtn(stop)}${stWantBtn(stop)}<button class="st-act st-tap-more" data-action="story-stop" data-i="${stop.i}"${stop.comments.length ? ` data-to="comments" aria-label="${stCommentWord(stop.comments.length)}">${icon('chat')}<span>${stop.comments.length}</span>` : ` aria-label="More about ${esc(stop.name)}">${icon('list')}`}</button></div>`;
  } else {
    // A long day lists its first six stops; they all follow one by one anyway.
    const list = dayStops.length > 7 ? dayStops.slice(0, 6) : dayStops;
    copy = `<p class="st-tap-when">Day ${day.no} of ${stSpan(m)} · ${stDate(day.date, { weekday: 'short', day: 'numeric', month: 'short' })}</p><h2>${esc(day.title)}</h2><p class="st-tap-area">${esc(day.city)} · ${day.places} ${day.places === 1 ? 'place' : 'places'}</p><ol class="st-tap-list">${list.map((s) => `<li><b class="st-num">${s.n}</b>${esc(s.name)}</li>`).join('')}${dayStops.length > list.length ? `<li class="st-tap-more">and ${dayStops.length - list.length} more</li>` : ''}</ol>`;
  }
  el.style.setProperty('--day', whole ? 'var(--teal)' : stColor(day.i));
  stTapRoad(el.querySelector('.st-tap-road'), m, m.slides[k], dayStops);
  el.querySelector('.st-tap-head span').textContent = cover
    ? 'The whole trip'
    : end
      ? 'The end'
      : `Day ${day.no} · ${day.title}`;
  // Its photos, whole, laid on the page: a day opens on a few of its own (skipping its first
  // stop's, which comes next), a stop on its first.
  const dayShots = !whole && !stop ? dayStops.flatMap((s) => s.photos.slice(0, 1)) : [],
    shots = dayShots.length > 2 ? dayShots.slice(1, 4) : shot ? [shot] : [],
    pics = whole ? [m.st.cover] : shots.map((x) => x.id);
  const card = el.querySelector('.st-tap-card');
  card.classList.remove('side');
  card.innerHTML =
    landHtml((whole ? m.cityIds : [dayStops[0].cityId]).map((id) => C[id].country)) +
    `<div class="st-tap-pic n${pics.length}">${pics.map((id) => `<span class="st-lay"${stShape(id)}>${stPrint(photoTag(id, '', false))}</span>`).join('')}</div>` +
    `<button class="st-tap-zone prev" data-action="story-tap-prev" aria-label="Back"></button><button class="st-tap-zone next" data-action="story-tap-next" aria-label="Next"></button>` +
    `<div class="st-tap-copy${end ? ' end' : ''}">${copy}</div>`;
  // The page turns the way you are going.
  card.style.setProperty('--turn', k < was ? -1 : 1);
  // On a short phone the words of a long day leave no room for its photos: tighten them first, and
  // only then go without the photos, so the map keeps its size.
  const tapCopy = card.querySelector('.st-tap-copy'),
    pic = card.querySelector('.st-tap-pic');
  if (pic.clientHeight < 120) tapCopy.classList.add('tight');
  if (!pics.length || pic.clientHeight < 90) {
    const beside = pics.length === 1 && !end;
    card.classList.toggle('side', beside);
    if (!beside || tapCopy.scrollHeight > tapCopy.clientHeight + 1) {
      card.classList.remove('side');
      pic.classList.add('gone');
    }
  }
  // The map follows: whole route on the cover, the day's stops on a day, then each stop in turn.
  clearTimeout(m.fly);
  if (stop) {
    m.active = -1;
    m.hold = 0;
    storyActive(stop.i);
    return;
  }
  m.active = -1;
  $$('.st-stop.active, .st-pin.active').forEach((x) => x.classList.remove('active'));
  storyDayLines(whole ? -1 : day.i);
  if (whole) {
    storyFitAll(!m.calm);
    if (end) storyDraw();
  } else
    storyMap.fitBounds(L.latLngBounds(dayStops.map((s) => [s.lat, s.lon])), {
      padding: [36, 36],
      maxZoom: 14,
      animate: !m.calm,
    });
}
// The road between the map and the page: the day's stops as milestones, and whoever is telling this
// part walking from one to the next. On the first and last pages it is the whole trip, day by day.
function stTapRoad(box, m, slide, dayStops) {
  const { cover, end, day, stop } = slide,
    whole = cover || end,
    marks = whole ? m.days.map((d) => stColor(d.i)) : dayStops.map(() => stColor(day.i)),
    done = cover ? 0 : end ? marks.length : stop ? stop.n : 0,
    x = (n) => 5 + (90 * n) / (marks.length + (whole ? 1 : 0)),
    key = whole ? 'whole' : String(day.i),
    who = stop?.by || stPeople(m.st)[0];
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.innerHTML = `${marks.map((c, j) => `<i style="--x:${x(j + 1)}%;--day:${c}"></i>`).join('')}<span class="st-tap-walk"></span>`;
  }
  box.querySelectorAll('i').forEach((i, j) => i.classList.toggle('on', j < done));
  const walk = box.querySelector('.st-tap-walk');
  if (walk.dataset.who !== who.id) {
    walk.dataset.who = who.id;
    walk.innerHTML = stAvatar(who, 'tiny');
  }
  walk.style.left = (end ? 95 : x(done)) + '%';
}
// Closing hands the map back to the page and leaves the page at the stop you had reached.
function storyTapClose(follow = true) {
  const el = $('.st-tap'),
    m = storyNow;
  if (!el || !m) return;
  $('.story-mapcol .story-mapbox').prepend($('#story-map'));
  el.remove();
  document.body.classList.remove('st-noscroll');
  storyMap.invalidateSize();
  storyMap.fire('zoomend');
  m.tapFocus?.focus?.({ preventScroll: true });
  const { day, stop, end } = m.slides[m.tap] || {};
  if (follow && end) return storyScroll($('#st-end'));
  if (!follow || !day) return;
  if (stop) {
    m.active = -1;
    storyGoto(stop.i);
  } else storyDay(String(day.i));
}
// The panel that a stop or a ripple opens in, over the story. One history entry, so Back closes it.
function stSheetEl() {
  let el = $('.st-sheet');
  if (!el) {
    el = document.createElement('div');
    el.className = 'st-sheet';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    storyNow.sheetFocus = stOpener || document.activeElement;
    // Which trip-log card it was opened from, if any. Closing only moves the page when you
    // stepped on to another stop from there; from anywhere else it leaves you where you were.
    const card = stOpener?.closest?.('.st-stop');
    storyNow.sheetFrom = card ? Number(card.dataset.i) : -1;
    stOpener = null;
    // On a phone a stop first peeks up to about half height, so the map and the day stay in
    // view; scrolling the stop, or tapping its top bar, brings it up to full height.
    if (matchMedia('(max-width: 760px)').matches) el.classList.add('peek');
    if (!storyNow.calm) {
      el.classList.add('opening');
      setTimeout(() => el.classList.remove('opening'), 450);
    }
    document.body.append(el);
    document.body.classList.add('st-noscroll');
    history.pushState({ ...(history.state || {}), roamStop: 1 }, '');
  }
  el.querySelector('.st-sheet-panel')?.classList.remove('rip');
  return el;
}
// A ripple, opened: the stop at the centre and rings spreading out to everyone it reached, then
// each of their visits as a post with their photos and words, in the order it happened.
function storyRipple(i) {
  const m = storyNow;
  if (!m) return;
  storyPlay(false);
  const s = m.stops[i];
  if (!s?.ripples.length) return storyStop(i);
  const el = stSheetEl();
  el.classList.remove('peek');
  m.sheet = i;
  el.setAttribute('aria-label', 'Where ' + s.name + ' led');
  el.style.setProperty('--day', stColor(s.day));
  const gen = (r, seen = 0) => {
      const via = r.from && s.ripples.find((x) => x.who === r.from);
      return via && seen < 4 ? 1 + gen(via, seen + 1) : 1;
    },
    rings = Math.max(...s.ripples.map((r) => gen(r))),
    when = stDate(m.days[s.day].date, { month: 'long', year: 'numeric' });
  // Faces sit on their ring, spread round it, ring by ring. A line runs to each face from
  // whoever sent them: the stop itself, or the friend whose photos they saw.
  const at = new Map(),
    spots = s.ripples.map((r, j) => {
      const g = gen(r),
        same = s.ripples.filter((x) => gen(x) === g),
        k = same.indexOf(r),
        a = (-90 + 70 * (k - (same.length - 1) / 2) + (g - 1) * 50) * (Math.PI / 180),
        rad = g > 1 ? 140 : 96,
        x = Math.round(rad * Math.cos(a)),
        y = Math.round(rad * Math.sin(a));
      at.set(r.who, [x, y]);
      return `<span class="st-spread-face ${r.went ? 'went' : ''}" style="--x:${x}px;--y:${y}px;--d:${0.35 + 0.45 * g + 0.1 * j}s">${stRipFace(r)}<small>${esc(stPerson(r.who).name)}</small></span>`;
    });
  const lines = s.ripples
    .map((r, j) => {
      const [x, y] = at.get(r.who),
        [x0, y0] = (r.from && at.get(r.from)) || [0, 0];
      const at4 = `x1="${x0}" y1="${y0}" x2="${x}" y2="${y}" style="--d:${0.3 + 0.45 * gen(r) + 0.1 * j}s"`;
      // A road to everyone who went; only its dotted plan to those who are still to go.
      return r.went
        ? `<line ${at4} pathLength="1" class="went"/><line ${at4} class="lane"/>`
        : `<line ${at4} class="plan"/>`;
    })
    .join('');
  const photos = (list) =>
    `<div class="st-rip-photos">${list.map((x) => `<figure${stTagShape(x)}>${stPrint(x)}</figure>`).join('')}</div>`;
  const posts = [
    `<li class="st-rip-post origin"><header><span class="st-faces">${m.st.travellers.map((t) => stAvatar(t, 'tiny')).join('')}</span><span><strong>${esc(stNames(m.st.travellers.map((t) => t.id)))}</strong><small>${esc(when)} · Day ${s.dayNo}, stop ${s.n} of this trip</small></span></header>${s.photos.length ? `<div class="st-rip-photos">${s.photos.map((x) => `<figure${stShape(x.id)}>${stPrint(photoTag(x.id, '', false))}</figure>`).join('')}</div>` : photos([photoTag(s.id)])}${s.note ? `<p>${esc(s.note)}</p>` : ''}</li>`,
    ...s.ripples.map((r) => {
      const who = stPerson(r.who).name,
        via = r.from ? `through ${esc(stPerson(r.from).name)}’s photos` : 'from this story';
      return r.went
        ? `<li class="st-rip-post went" style="--g:${gen(r)}"><header>${stRipFace(r)}<span><strong>${esc(who)} went</strong><small>${esc(r.when)} · ${esc(r.after)}, saved ${via}</small></span></header>${photos(stRipShots(r, '(max-width: 700px) 80vw, 520px'))}${r.note ? `<p>${esc(r.note)}</p>` : ''}</li>`
        : `<li class="st-rip-post saved" style="--g:${gen(r)}"><header>${stRipFace(r)}<span><strong>${esc(who)} saved it</strong><small>${esc(r.when)} · ${esc(r.after)}, ${via}</small></span></header></li>`;
    }),
  ];
  el.innerHTML = `<div class="st-sheet-panel rip"><header class="st-sheet-bar"><button class="iconbtn" data-action="story-stop-close" aria-label="Back to the trip">${icon('left')}</button><span>${icon('ripple')} Where this place led</span><span class="st-sheet-nav"><button class="st-act" data-action="story-stop" data-i="${i}">${icon('list')}<span>The stop</span></button></span></header><div class="st-sheet-scroll"><section class="st-spread rings${rings}" aria-label="${esc(s.name)} reached ${esc(stNames(s.ripples.map((r) => r.who)))}"><svg class="st-spread-lines" viewBox="-200 -165 400 330" aria-hidden="true">${lines}</svg><span class="st-spread-ring r1"></span>${rings > 1 ? '<span class="st-spread-ring r2"></span>' : ''}<span class="st-spread-core">${s.photos[0] ? photoTag(s.photos[0].id) : photoTag(s.id)}</span>${spots.join('')}</section><div class="st-sheet-body"><h2>${esc(s.name)}</h2><p class="st-area">${esc(s.area)} · reached ${esc(stNames(s.ripples.map((r) => r.who)))} so far</p><ol class="st-rip-tl">${posts.join('')}</ol><p class="filter-note">${m.st.sample ? 'A sample: the later photos are Wikimedia Commons pictures of the same place.' : ''}</p></div></div></div>`;
  el.querySelector('.iconbtn').focus({ preventScroll: true });
}
// A stop's own page: its photos, the note, who loved it and what people said. Opens over the
// timeline or the tap-through view, so looking closer never leaves the trip.
function storyStop(i, k = 0, to = '') {
  const m = storyNow;
  if (!m) return;
  storyPlay(false);
  const s = m.stops[i],
    day = m.days[s.day],
    dayStops = m.stops.filter((x) => x.day === s.day);
  const el = stSheetEl(),
    // Nobody else can open a story kept only on this phone, so there is nobody to talk with.
    talk = !m.st.local;
  m.sheet = i;
  el.setAttribute('aria-label', s.name);
  el.style.setProperty('--day', stColor(s.day));
  const n = s.photos.length;
  el.innerHTML = `<div class="st-sheet-panel"><header class="st-sheet-bar"><button class="iconbtn" data-action="story-stop-close" aria-label="Back to the trip">${icon('left')}</button><span><b class="st-num">${s.n}</b>Day ${s.dayNo} · stop ${s.n} of ${dayStops.length}</span><span class="st-sheet-nav"><button class="iconbtn" data-action="story-stop" data-i="${i - 1}" aria-label="Previous stop" ${i ? '' : 'disabled'}>${icon('up')}</button><button class="iconbtn" data-action="story-stop" data-i="${i + 1}" aria-label="Next stop" ${i < m.stops.length - 1 ? '' : 'disabled'}>${icon('down')}</button></span></header><div class="st-sheet-scroll">${
    n
      ? `<div class="st-sheet-photos" id="st-sheet-photos">${s.photos.map((x) => `<figure${stShape(x.id)}><button data-action="story-photo" data-id="${x.id}" aria-label="${esc(x.caption ? `Zoom photo: ${x.caption}` : 'Zoom photo')}">${stPrint(photoTag(x.id, '', false))}</button>${stShowBy(m.st, x.by) ? `<figcaption>${stAvatar(x.by, 'tiny')}<span>${esc(x.caption)}</span><small>${esc(x.by.name)}</small></figcaption>` : x.caption ? `<figcaption><span>${esc(x.caption)}</span></figcaption>` : ''}</figure>`).join('')}</div>${n > 1 ? `<div class="st-sheet-dots" aria-hidden="true">${s.photos.map((_, j) => `<i class="${j === k ? 'on' : ''}"></i>`).join('')}</div>` : ''}`
      : ''
  }<div class="st-sheet-body"><div class="st-head"><h2>${esc(s.name)}</h2>${stLinks(s)}</div>${localName(s)}<p class="st-area">${esc(s.area)} · ${esc(day.city)}${s.id || stFromLog(m.st) ? '' : ' · added by the group'}</p><p class="st-sheet-time">${s.est ? `<strong>${s.in}</strong>` : `<strong>${s.in} to ${s.out}</strong> · ${stDur(s.mins)} here`}${stShowBy(m.st, s.by) ? ` ${stByFace(s.by)}` : ''}</p>${typeof socPickBadge === 'function' ? socPickBadge(storyNow.id, s.id) : ''}${s.note ? `<p class="st-sheet-note">${esc(s.note)}</p>` : ''}${s.id || (m.sheetFrom !== i && !$('.st-tap')) ? `<div class="st-acts">${s.id ? `<button class="st-act" data-action="place" data-id="${s.id}">${icon('book')}<span>Guide entry</span></button>` : ''}${m.sheetFrom !== i && !$('.st-tap') ? `<button class="st-act" data-action="story-find" data-i="${i}">${icon('list')}<span>Show in trip log</span></button>` : ''}</div>` : ''}${stRipSheet(s)}${
    talk
      ? `<section class="st-sheet-talk" id="st-sheet-talk"><h3>${s.comments.length ? stCommentWord(s.comments.length) : 'No comments yet'}</h3>${
          s.comments.length
            ? `<ul>${s.comments.map((c) => `<li>${c.who ? acctAvatar({ id: c.who, name: c.real || c.by }, 'tiny') : fcAvatar({ name: c.by, color: 'var(--muted)' }, 'tiny')}<div><strong>${esc(c.by)}</strong><p>${esc(c.text)}</p></div>${c.del ? `<button class="btn text small vw-unsay" data-action="vw-unsay" data-id="${esc(c.id)}" data-trip="${esc(m.st.trip)}" aria-label="Remove this comment">Remove</button>` : ''}</li>`).join('')}</ul>`
            : ''
        }${m.st.shared ? vwSayHtml(s) : `<p class="filter-note">${m.st.sample ? 'This is a sample, so you cannot add a comment yet. Commenting opens with accounts.' : ''}</p>`}</section>`
      : ''
  }</div></div><footer class="st-sheet-foot st-acts">${stLoveBtn(s)}${stWantBtn(s)}${talk ? `<button class="st-act st-talk" data-action="story-stop" data-i="${i}" data-k="${k}" data-to="comments" aria-label="${s.comments.length ? stCommentWord(s.comments.length) : 'Comment'}">${icon('chat')}<span>${s.comments.length || 'Comment'}</span></button>` : ''}</footer></div>`;
  const row = $('#st-sheet-photos');
  if (row) {
    const mid = (f) => f.offsetLeft - row.offsetLeft + f.offsetWidth / 2,
      prints = [...row.children];
    if (k) row.scrollLeft = mid(prints[k]) - row.clientWidth / 2;
    row.addEventListener(
      'scroll',
      () => {
        const to = row.scrollLeft + row.clientWidth / 2,
          off = prints.map((f) => Math.abs(mid(f) - to)),
          at = off.indexOf(Math.min(...off));
        $$('.st-sheet-dots i').forEach((d, j) => d.classList.toggle('on', j === at));
      },
      { passive: true },
    );
  }
  const grow = () => el.classList.remove('peek');
  el.querySelector('.st-sheet-scroll').addEventListener(
    'scroll',
    (e) => e.target.scrollTop > 2 && grow(),
    { passive: true },
  );
  el.querySelector('.st-sheet-bar').addEventListener(
    'click',
    (e) => !e.target.closest('button') && grow(),
  );
  if (to === 'comments' && talk) {
    grow();
    $('#st-sheet-talk').scrollIntoView({ block: 'start' });
  }
  el.querySelector('.iconbtn').focus({ preventScroll: true });
}
function stRipSheet(s) {
  if (!s.ripples.length) return '';
  return `<section class="st-sheet-rip"><h3>${icon('ripple')} Where this place led <button class="inline-link" data-action="story-ripple" data-i="${s.i}">See it spread</button></h3>${s.ripples
    .map((r) =>
      r.went
        ? `<div class="st-sheet-pair"><figure>${s.photos[0] ? photoTag(s.photos[0].id) : photoTag(s.id)}<figcaption>${stAvatar(s.by, 'tiny')} ${esc(s.by.name)}'s trip · ${esc(stDate(storyNow.days[s.day].date, { month: 'long', year: 'numeric' }))}</figcaption></figure><figure>${stRipLater(r)}<figcaption>${stRipFace(r)} ${esc(stPerson(r.who).name)} · ${esc(r.when)}</figcaption></figure></div><p class="st-sheet-ripnote">${stRipText(r)}, after saving it from this story.${r.note ? ` <q>${esc(r.note)}</q>` : ''}</p>`
        : `<p class="st-sheet-ripnote">${stRipFace(r)} ${stRipText(r)}. Saved from this story.</p>`,
    )
    .join('')}</section>`;
}
function storyStopClose(how = 'user') {
  const el = $('.st-sheet'),
    m = storyNow;
  if (!el) return;
  el.remove();
  if (!$('.st-tap')) document.body.classList.remove('st-noscroll');
  // Going back through history puts the page back where it was when the stop opened, so any
  // move to the stop waits until that has happened.
  let then = (f) => f();
  if (how !== 'history' && history.state?.roamStop) {
    then = (f) => {
      stAfterBack = f;
      setTimeout(() => stAfterBack === f && ((stAfterBack = null), f()), 400);
    };
    history.back();
  }
  if (!m) return;
  // Leave whatever is underneath on the stop that was last open.
  const i = m.sheet;
  if ($('.st-tap')) storyTap(m.slides.findIndex((x) => x.stop?.i === i));
  else if (how === 'find' || (how !== 'leave' && m.sheetFrom >= 0 && i !== m.sheetFrom))
    then(() => storyNow === m && storyGoto(i));
  m.sheetFocus?.focus?.({ preventScroll: true });
}
let stAfterBack = null;
window.addEventListener('popstate', () => {
  if ($('.st-sheet') && !history.state?.roamStop) storyStopClose('history');
  const f = stAfterBack;
  stAfterBack = null;
  if (f) requestAnimationFrame(f);
});
let stOpener = null;
// "Plan something like this": the story's cities become your plan, in the order the trip went
// and with as many days in each. A plan you already have waits (aside.js) or gets these cities at its
// end, as you choose, and either way it can be undone.
function storyPlanLike(mode) {
  const m = storyNow,
    cities = m.cityIds.filter(validCity);
  if (!cities.length) return;
  if (!mode && S.trip.length)
    return showModal(
      `<div class="modalcontent"><h2 id="modal-heading">You already have a trip planned</h2><p class="muted">Your trip has ${S.trip.length} ${S.trip.length === 1 ? 'city' : 'cities'}. Keep both, or add the ${cities.length === 1 ? 'city' : `${cities.length} cities`} of this one to the end of yours?</p><div class="actions"><button class="btn" data-action="story-plan" data-mode="replace">Keep both</button><button class="btn light" data-action="story-plan" data-mode="add">Add to my trip</button></div><p class="filter-note">Either way, your saved places and notes stay.</p></div>`,
      'Plan something like this',
    );
  const days = (c) =>
      Math.min(21, new Set(m.stops.filter((s) => s.cityId === c).map((s) => s.day)).size),
    was = { trip: S.trip, days: { ...S.days } },
    fresh = mode === 'add' ? cities.filter((c) => !S.trip.includes(c)) : cities;
  closeModal();
  location.hash = '#/trip';
  if (!fresh.length) return toast('Its cities are in your trip already.');
  if (mode !== 'add') {
    const plan = { trip: [...cities], days: Object.fromEntries(cities.map((c) => [c, days(c)])) };
    return asStart(plan, 'Your trip follows this one now. Make it your own.');
  }
  S.trip = [...S.trip, ...fresh];
  for (const c of fresh) S.days[c] = days(c);
  persist();
  toast('Its cities are now at the end of your trip.', {
    label: 'Undo',
    run() {
      Object.assign(S, was);
      persist();
      route();
    },
  });
}
function storyAudience() {
  const { st } = storyNow;
  if (st.local)
    return showModal(
      `<div class="modalcontent"><h2 id="modal-heading">Only you can see this</h2><p class="lead">This story is built from your log, which is saved on this phone and nowhere else.</p><ul class="st-rules"><li>Nobody else can open it, and there is no link to it.</li><li>When accounts arrive, you and your travel group decide together who sees your trip, and it starts visible to the travellers only.</li><li>Clearing this browser's data clears the log and its photos.</li></ul><div class="actions"><button class="btn" data-action="close-modal">Got it</button></div></div>`,
      'Who can see this trip',
    );
  if (st.shared) return stMine(st) ? vwShareSheet(st.trip) : vwViewerSheet(st);
  showModal(
    `<div class="modalcontent"><h2 id="modal-heading">Who can see this trip</h2><p class="lead">The travellers decide together, and nobody else can open it.</p><ul class="st-rules"><li><strong>Travellers:</strong> ${st.travellers.map((t) => esc(t.name)).join(', ')}.</li><li><strong>Invited viewers:</strong> ${st.viewers.map(esc).join(', ')}. Each one was approved by every traveller.</li><li>A trip starts visible to its travellers only.</li><li>Opening it up needs a yes from everyone. Any one traveller can close it again at once.</li><li>Any traveller can hide a photo from viewers.</li><li>There are no public links.</li></ul><p class="filter-note">In this sample the people are made up. The rules are the ones Tandem Roads will use.</p><div class="actions"><button class="btn" data-action="close-modal">Got it</button></div></div>`,
    'Who can see this trip',
  );
}
function storyLove(i, b) {
  if (storyNow.st.shared) return vwLove(i);
  const set = stLoves(),
    key = storyNow.id + ':' + i;
  set.has(key) ? set.delete(key) : set.add(key);
  try {
    localStorage.setItem(LOVES_KEY, JSON.stringify([...set]));
  } catch {}
  const on = set.has(key);
  $$(`[data-action="story-love"][data-i="${i}"]`).forEach((x) => {
    x.classList.toggle('on', on);
    x.setAttribute('aria-pressed', String(on));
    // No loves yet shows a bare heart, not a zero.
    x.querySelector('span').textContent = storyNow.stops[i].loves + (on ? 1 : 0) || '';
  });
}
function storyWant(id) {
  toggleSave(id, true);
  const on = saved(id),
    st = storyNow.st;
  if (st.shared) vwSave(id, on);
  if (on) {
    const others = stPeople(st)
      .filter((t) => t.id !== (st.me || stMe()))
      .map((t) => t.name);
    toast(
      stMine(st)
        ? 'On your list.'
        : `On your list. ${others.length > 1 ? others.slice(0, -1).join(', ') + ' and ' + others.at(-1) : others[0]} will see that their story sent you here.`,
    );
  } else toast('Taken off your list.');
  const picks = stPicks(storyNow);
  $$('.st-picks-n').forEach((x) => (x.textContent = stPickCount(picks)));
  $$(`[data-action="story-want"][data-id="${id}"]`).forEach((b) => {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    if (b.matches('.st-pick-btn')) {
      b.innerHTML = icon(on ? 'check' : 'plus');
      b.setAttribute('aria-label', `${on ? 'On my list' : 'Want to go'}: ${P[id].name}`);
    } else
      b.innerHTML = `${icon(on ? 'check' : 'plus')}<span>${on ? 'On my list' : 'Want to go'}</span>`;
    // A ring spreads out from the button: the ripple starting.
    if (on && !storyNow.calm) {
      b.classList.remove('rippling');
      void b.offsetWidth;
      b.classList.add('rippling');
    }
  });
}
// Called by the router before every page change.
function storyLeave() {
  if (storyNow) {
    clearInterval(storyNow.timer);
    clearTimeout(storyNow.fly);
    storyNow.io?.disconnect();
    storyNow.skyIO?.disconnect();
  }
  $('.st-tap')?.remove();
  $('.st-sheet')?.remove();
  $('.ed-bar')?.remove();
  stEditing = false;
  document.body.classList.remove('st-noscroll', 'nav-away', 'st-editing');
  // Leaving mid zoom would let Leaflet's end-of-zoom timer run on a removed map, so end it first.
  if (storyMap?._animatingZoom) storyMap._onZoomTransitionEnd();
  storyMap?.remove();
  storyMap = null;
  storyNow = null;
}
let stLastTap = 0,
  stTapTimer;
// A heart pops on the photo. Double-tapping only ever adds a love; the heart button takes it back.
function stDoubleLove(b, i = storyNow.sheet) {
  if (i == null) return;
  const loved = storyNow.st.shared
    ? storyNow.stops[i].lovers.some((l) => l.who === tsMe())
    : stLoves().has(storyNow.id + ':' + i);
  if (!loved) {
    storyLove(i);
    stBurst($(`[data-action="story-love"][data-i="${i}"]`));
  }
  b.querySelector('.st-pop')?.remove();
  b.insertAdjacentHTML(
    'beforeend',
    `<span class="st-pop" aria-hidden="true">${icon('heart')}</span>`,
  );
  setTimeout(() => b.querySelector('.st-pop')?.remove(), 900);
  try {
    navigator.vibrate?.(12);
  } catch {}
}
// Loving a stop sends a few small hearts up from the button. They float above the page, so a
// redraw of the button (a shared trip repaints once the love is saved) does not cut them short.
function stBurst(b) {
  if (!b || storyNow?.calm) return;
  const r = b.getBoundingClientRect(),
    box = document.createElement('span');
  box.className = 'st-burst';
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = `left:${r.left + 20}px;top:${r.top + r.height / 2}px`;
  box.innerHTML = [-1, 0, 1].map((k) => `<i style="--k:${k}">${icon('heart')}</i>`).join('');
  document.body.append(box);
  setTimeout(() => box.remove(), 900);
  try {
    navigator.vibrate?.(10);
  } catch {}
}
document.addEventListener('click', (e) => {
  // A tap on the dimmed trip around an open stop closes it, like pressing back.
  if (storyNow && e.target.matches('.st-sheet')) return storyStopClose();
  const b = e.target.closest('[data-action^="story-"]');
  if (!b || !storyNow) return;
  // On a card, its own buttons and links act for themselves; anywhere else opens the stop.
  if (b.matches('.st-stop') && e.target.closest('a, button')) return;
  const a = b.dataset.action;
  if (!$('.st-sheet')) stOpener = b;
  if (a === 'story-play') {
    // Phones get the tap-through view, picking up from the stop being read.
    if (stStacked())
      storyTap(
        Math.max(
          0,
          storyNow.slides.findIndex((x) => x.stop?.i === storyNow.active),
        ),
      );
    else storyPlay(!storyNow.timer);
  } else if (a === 'story-tap-next') storyTap(storyNow.tap + 1);
  else if (a === 'story-tap-prev') storyTap(storyNow.tap - 1);
  else if (a === 'story-tap-close') storyTapClose();
  else if (a === 'story-tap-again') storyTap(0);
  else if (a === 'story-plan') storyPlanLike(b.dataset.mode || '');
  else if (a === 'story-day') storyDay(b.dataset.id);
  else if (a === 'story-goto') storyGoto(Number(b.dataset.i));
  else if (a === 'story-audience') storyAudience();
  else if (a === 'story-love') {
    const on = !b.classList.contains('on');
    if (on) stBurst(b);
    storyLove(Number(b.dataset.i), b);
    if (on)
      $$(`[data-action="story-love"][data-i="${b.dataset.i}"]`).forEach((x) =>
        x.classList.add('beat'),
      );
  } else if (a === 'story-want') storyWant(b.dataset.id);
  else if (a === 'story-photo') {
    // Two quick taps love the stop, as on Instagram; one tap still opens the photo, a moment later.
    clearTimeout(stTapTimer);
    if (Date.now() - stLastTap < 300) {
      stLastTap = 0;
      stDoubleLove(b);
    } else {
      stLastTap = Date.now();
      stTapTimer = setTimeout(() => openViewer(b.dataset.id, 0), 300);
    }
  } else if (a === 'story-stop' && b.matches('.st-photo') && b.closest('#story-timeline')) {
    // On a trip-log photo too, two quick taps love the stop; one tap opens it a moment later.
    clearTimeout(stTapTimer);
    const i = Number(b.dataset.i);
    if (Date.now() - stLastTap < 300) {
      stLastTap = 0;
      stDoubleLove(b, i);
    } else {
      stLastTap = Date.now();
      stTapTimer = setTimeout(() => storyNow && storyStop(i, Number(b.dataset.k || 0)), 300);
    }
  } else if (a === 'story-stop' && b.closest('.st-sheet-foot')) {
    $('.st-sheet')?.classList.remove('peek');
    $('#st-sheet-talk')?.scrollIntoView({ block: 'start', behavior: smoothly() });
  } else if (a === 'story-stop')
    storyStop(Number(b.dataset.i), Number(b.dataset.k || 0), b.dataset.to || '');
  else if (a === 'story-stop-close') storyStopClose();
  else if (a === 'story-find') storyStopClose('find');
  else if (a === 'story-ripple') storyRipple(Number(b.dataset.i));
});
// Any deliberate scroll or key press hands control back from Play.
for (const ev of ['wheel', 'touchmove', 'keydown'])
  window.addEventListener(
    ev,
    (e) => {
      if (storyNow?.timer && !e.target.closest?.('#story-play')) storyPlay(false);
    },
    { passive: true },
  );
// Arrow keys and Escape drive the tap-through view.
window.addEventListener('keydown', (e) => {
  if (storyNow && $('.st-sheet')) {
    if (e.key === 'Escape' && !$('.viewer')) storyStopClose();
    return;
  }
  if (!storyNow || !$('.st-tap')) return;
  if (e.key === 'ArrowRight') storyTap(storyNow.tap + 1);
  else if (e.key === 'ArrowLeft') storyTap(storyNow.tap - 1);
  else if (e.key === 'Escape') storyTapClose();
});
// Swipe down closes Play or a stop's page, the way sheets close on a phone; in Play a sideways
// swipe steps to the next or last slide. The map, photo strips and rows that scroll keep their
// own drags, and a stop's page only follows the finger once it is scrolled to its top.
let stSwipe = null;
const stSwipeReset = (s) => {
  if (!s?.panel) return;
  s.panel.style.transition = '';
  s.panel.style.transform = '';
};
document.addEventListener(
  'touchstart',
  (e) => {
    stSwipe = null;
    if (!storyNow || e.touches.length > 1) return;
    const el = e.target.closest?.('.st-tap, .st-sheet');
    if (
      !el ||
      e.target.closest(
        '.st-tap-map, .leaflet-container, .st-sheet-photos, .st-picks-row, input, textarea',
      )
    )
      return;
    const sc = e.target.closest('.st-sheet-scroll');
    if (sc && sc.scrollTop > 0) return;
    const t = e.touches[0];
    stSwipe = { el, x: t.clientX, y: t.clientY, dx: 0, dy: 0, axis: '' };
  },
  { passive: true },
);
document.addEventListener(
  'touchmove',
  (e) => {
    const s = stSwipe;
    if (!s) return;
    const t = e.touches[0];
    s.dx = t.clientX - s.x;
    s.dy = t.clientY - s.y;
    if (!s.axis && Math.hypot(s.dx, s.dy) > 10)
      s.axis = Math.abs(s.dy) > Math.abs(s.dx) ? 'y' : 'x';
    if (s.axis !== 'y') return;
    // Up is the page's own scroll; only a pull down moves the sheet.
    if (s.dy <= 0 && !s.panel) {
      stSwipe = null;
      return;
    }
    if (!s.panel)
      s.panel = s.el.matches('.st-sheet') ? s.el.querySelector('.st-sheet-panel') : s.el;
    s.panel.style.transition = 'none';
    s.panel.style.transform = `translateY(${Math.max(0, s.dy)}px)`;
    if (e.cancelable) e.preventDefault();
  },
  { passive: false },
);
document.addEventListener('touchend', () => {
  const s = stSwipe;
  stSwipe = null;
  if (!s || !storyNow) return stSwipeReset(s);
  if (s.axis === 'y' && s.dy > 90) {
    const close = () => (s.el.matches('.st-tap') ? storyTapClose() : storyStopClose());
    if (storyNow.calm) return close();
    // It carries on down out of sight, then closes.
    s.panel.style.transition = 'transform 0.18s ease-in';
    s.panel.style.transform = 'translateY(100%)';
    setTimeout(close, 170);
    return;
  }
  stSwipeReset(s);
  if (s.axis === 'x' && s.el.matches('.st-tap') && Math.abs(s.dx) > 60)
    storyTap(storyNow.tap + (s.dx < 0 ? 1 : -1));
});
document.addEventListener('touchcancel', () => {
  stSwipeReset(stSwipe);
  stSwipe = null;
});
// In a story the bottom bar steps aside while you read down and returns when you scroll back up.
let stLastY = 0;
window.addEventListener(
  'scroll',
  () => {
    const y = scrollY;
    if (storyNow && Math.abs(y - stLastY) > 10)
      document.body.classList.toggle('nav-away', y > stLastY && y > 120);
    if (Math.abs(y - stLastY) > 10) stLastY = y;
  },
  { passive: true },
);
