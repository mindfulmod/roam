// Small pieces many pages share: dates, distances, faces, a trip's stamp and name, your corner of
// the header. They were once part of the page that first needed them; here they come with the code
// every page waits for, so that page's own file can come later (LATE_FILES in scripts/app-files.mjs).
const stStacked = () => matchMedia('(max-width: 900px)').matches;
const stMins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
function stDur(m) {
  const h = Math.floor(m / 60),
    r = m % 60;
  return h && r ? `${h} h ${r} min` : h ? `${h} h` : `${r} min`;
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
// The person using the app (the sample plays Alex) and whether they travelled on this trip.
const stMe = () => DATA.social?.me || 'alex';
const stMine = (st) => st.travellers.some((t) => t.id === (st.me || stMe()));
const stAvatar = (t, cls = '') => fcAvatar(t, cls, ` title="${esc(t.name)}"`);
// The story on screen (storyModel in story.js), for anything that must know if there is one.
let storyNow = null;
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
// The people and posts of the sample feed (social.js), and what this device changed about them.
const SOCIAL = DATA.social || { me: '', people: {}, needs: [], feed: [], ripples: [] };
const SOC_KEY = 'tandem-social-v1';
function socDefaults() {
  return {
    done: {},
    hearts: [],
    hidden: [],
    muted: [],
    blocked: [],
    // The two oldest items start as already seen, so the "Earlier" divider has something under it.
    seen: ['f-pick-afuri', 'f-jo-line'],
    lookOff: false,
    lookSkip: [],
    profile: {},
    styleHidden: false,
    next: {},
    // Polls you started, by id: { options: [city ids], to: [friend ids] }.
    polls: {},
    weekly: true,
    replies: true,
  };
}
function socLoad() {
  const d = socDefaults();
  try {
    const s = JSON.parse(localStorage.getItem(SOC_KEY) || 'null');
    if (s && typeof s === 'object' && !Array.isArray(s))
      for (const k of Object.keys(d)) {
        if (Array.isArray(d[k])) {
          if (Array.isArray(s[k])) d[k] = s[k].filter((x) => typeof x === 'string').slice(0, 200);
        } else if (typeof d[k] === 'boolean') {
          if (typeof s[k] === 'boolean') d[k] = s[k];
        } else if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) d[k] = s[k];
      }
  } catch {}
  return d;
}
let SOCS = socLoad();
const socMe = () => SOCIAL.me;
// A person, with this device's own profile edits laid over the sample for "you".
function socPerson(id) {
  const p = SOCIAL.people[id];
  if (!p) return null;
  if (id !== socMe()) return { id, ...p };
  const e = SOCS.profile || {};
  const text = (k, max) =>
    typeof e[k] === 'string' && e[k].trim() ? e[k].trim().slice(0, max) : p[k];
  return {
    id,
    ...p,
    name: text('name', 30),
    home: text('home', 40),
    line: typeof e.line === 'string' ? e.line.trim().slice(0, 90) : p.line,
    face: typeof e.face === 'string' ? e.face : p.face,
    style: Array.isArray(e.style)
      ? e.style.filter((x) => typeof x === 'string' && x.trim()).slice(0, 4)
      : p.style,
  };
}
function socAvatar(id, cls = '') {
  const p = socPerson(id);
  if (!p) return '';
  return fcAvatar(p, 'soc-av ' + cls);
}
// Needs-you items still waiting on this person. Shown as the small number on the Feed tab: it
// counts things to do, not attention received.
function socNeeds() {
  return SOCIAL.needs.filter(
    (n) => !Object.hasOwn(SOCS.done, n.id) && !SOCS.blocked.includes(n.by),
  );
}
function socHeader() {
  if (bkSignedIn()) return acctHeader();
  // Someone arriving with an invite, or signing in, is not shown the sample's avatar and count.
  // A first-time visitor is not handed made-up things to do either: the sample's count waits
  // until they have opened the feed and seen it is a sample.
  const real = BK.on && /^#\/(join|signin)\b/.test(location.hash),
    seen = (() => {
      try {
        return !!localStorage.getItem('tandem-feed-seen');
      } catch {
        return false;
      }
    })(),
    n = real || !seen ? 0 : socNeeds().length;
  $$('.feed-count').forEach((e) => {
    e.textContent = n;
    e.toggleAttribute('data-zero', !n);
  });
  // The sample's "you" (Alex) only shows up top once the feed has said it is a sample, so a
  // first visit does not look signed in as somebody else.
  const me = real || !seen ? null : socPerson(socMe());
  $$('.me-link').forEach((a) => {
    if (me) a.innerHTML = socAvatar(me.id);
    a.hidden = !me;
  });
}
// A stop's length and a small photo, for the lists of logged stops.
const lgSpan = (a, b) => stDur(Math.max(5, stMins(b) - stMins(a)));
const lgThumb = (x, cls = '') =>
  `<span class="lg-thumb ${cls}" style="--pos:${x.pos ?? 50}%">${photoTag(x.id, '', false, true)}</span>`;
// A trip named by its cities.
const clNames = (ids) => tpTitle(ids.map((id) => shortName(C[id])));
// The search box: "where should we go", "group trip". The row that opens the page, or null.
const WT_SAID =
  /^(?:where (?:should|shall|can|do|could) (?:we|us)(?: all)? go|(?:pick|choose|decide) together|(?:a )?(?:group|friends) (?:trip|holiday|vacation)|(?:a )?(?:trip|holiday|vacation) with (?:my )?friends)$/;
// A function, not a const: the search box is there before this file is.
function wtSaid(q) {
  return WT_SAID.test(q)
    ? {
        kind: 'whereto',
        id: '',
        pic: moodCover('bigcity'),
        label: 'Pick together',
        sub: 'One phone, two to six of you',
      }
    : null;
}
const LG_HERE_DAY = 4; // Day 5, Kyoto: the day you log as it happens
const LG_CATCH_DAY = 5; // Day 6, Kyoto: the day you build afterwards from photos
// The mock is scripted around two Kyoto days, so it only opens on a story that has them.
const logCan = (id) =>
  [LG_HERE_DAY, LG_CATCH_DAY].every((d) => STORIES[id]?.days[d]?.city === 'Kyoto');
