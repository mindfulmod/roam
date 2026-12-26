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
  return dayPlain(f.format(new Date(d + 'T12:00:00Z')));
}
// The person using the app (the sample plays Alex) and whether they travelled on this trip.
const stMe = () => DATA.social?.me || 'alex';
const stMine = (st) => st.travellers.some((t) => t.id === (st.me || stMe()));
const stAvatar = (t, cls = '') => fcAvatar(t, cls, ` title="${esc(t.name)}"`);
// The story on screen (storyModel in story.js), for anything that must know if there is one.
let storyNow = null;
// A passport stamp for a city. Each country keeps its own stamp, the way real ones differ: round
// with the country round the top, a framed postal one, an octagon, a perforated rim, an oval, a
// milestone, a six-sided one or a road shield, in one of three inks. Pressed with uneven ink
// (#st-ink in index.html). Long names are squeezed to fit: the city's to the inner width, the
// country's round the arc.
const stHash = (t) => [...t].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 14);
const ST_FRAMES = [
  '<circle cx="60" cy="60" r="54" /><circle cx="60" cy="60" r="46" class="thin" />',
  '<rect x="5" y="22" width="110" height="76" rx="6" /><rect x="12" y="29" width="96" height="62" rx="2" class="thin dash" />',
  ...[
    (r) =>
      Array.from({ length: 8 }, (_, k) => {
        const a = ((k * 45 + 22.5) * Math.PI) / 180;
        return `${(60 + r * Math.cos(a)).toFixed(1)},${(60 + r * Math.sin(a)).toFixed(1)}`;
      }).join(' '),
  ].map((oct) => `<polygon points="${oct(56)}" /><polygon points="${oct(48)}" class="thin" />`),
  '<circle cx="60" cy="60" r="54" class="perf" /><circle cx="60" cy="60" r="46" class="thin" />',
  '<path d="M4 60a56 43 0 0 1 112 0a56 43 0 0 1-112 0Z" /><path d="M11 60a49 36 0 0 1 98 0a49 36 0 0 1-98 0Z" class="thin" />',
  // A milestone on its two-lane road.
  '<path d="M12 106V54a48 48 0 0 1 96 0v52Z" /><path d="M19 99V54a41 41 0 0 1 82 0v45Z" class="thin" /><path d="M4 113h112" class="thin" /><path d="M4 117h112" class="thin dash" />',
  '<polygon points="4,60 31,13 89,13 116,60 89,107 31,107" /><polygon points="12,60 35,20 85,20 108,60 85,100 35,100" class="thin" />',
  '<path d="M60 7Q38 19 15 11Q-4 74 60 115Q124 74 105 11Q82 19 60 7Z" /><path d="M60 15Q40 25 20 19Q6 72 60 106Q114 72 100 19Q80 25 60 15Z" class="thin" />',
];
// The bare outline of a country's stamp.
const stFrame = (country) => ST_FRAMES[stHash(country) % 8];
// Where a straight-lined stamp prints: the country (baseline, width, largest size), a rule under
// it, the city (baseline, width) and the date.
const ST_LINES = {
  1: [47, 84, 10, 'M30 53h60', 72, 84, 85],
  2: [44, 66, 11, 'M34 51h52', 68, 80, 84],
  4: [47, 62, 10, 'M32 53h56', 70, 88, 83],
  6: [40, 58, 11, 'M34 47h52', 66, 86, 83],
  7: [42, 74, 11, 'M34 49h52', 67, 84, 82],
};
function stStamp(c, date, i) {
  const h = stHash(c.country),
    shape = h % 8,
    // Charcoal ink is the rarer one.
    ink = ['', 'alt', '', 'alt', 'dark'][(h >> 3) % 5],
    tilt = [-7, 5, -3, 8][i % 4],
    country = c.country.toUpperCase(),
    city = shortName(c).toUpperCase(),
    long = city.length > 11 ? ' long' : '',
    squeeze = (w) => (city.length > 7 ? ` textLength="${w}" lengthAdjust="spacingAndGlyphs"` : ''),
    fit = (t, w, max) => Math.min(max, Math.floor((w / (t.length * 0.74)) * 10) / 10),
    cityText = (y, w) =>
      `<text x="60" y="${y}" text-anchor="middle" class="city${long}"${squeeze(w)}>${esc(city)}</text>`,
    dateText = (y) =>
      `<text x="60" y="${y}" text-anchor="middle" class="date">${esc(date.toUpperCase())}</text>`;
  let body = ST_FRAMES[shape];
  if (ST_LINES[shape]) {
    const [y, w, max, rule, cy, cw, dy] = ST_LINES[shape];
    body += `<text x="60" y="${y}" text-anchor="middle" class="rim" style="font-size:${fit(country, w, max)}px">${esc(country)}</text><path d="${rule}" class="thin" />${cityText(cy, cw)}${dateText(dy)}`;
  } else {
    // The country round the top arc.
    const rim = shape ? country : `★ ${country} ★`,
      size = fit(rim, shape === 5 ? 92 : 106, 12),
      arc = shape === 5 ? 'M30 58a30 30 0 0 1 60 0' : 'M26 60a34 34 0 0 1 68 0';
    body += `<path id="st-arc-${c.id}" d="${arc}" fill="none" stroke="none" /><text class="rim" style="font-size:${size}px"><textPath href="#st-arc-${c.id}" startOffset="50%" text-anchor="middle">${esc(rim)}</textPath></text>${shape === 5 ? cityText(72, 72) + dateText(88) : cityText(68, 84) + dateText(86)}`;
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
// The name of a long trip (src/longtrip.js), '' for others.
// Twenty names are no title. Up to six cities are named; then the countries, then the continent.
function ltName(ids) {
  const cs = ids.map((id) => C[id]).filter(Boolean);
  if (cs.length <= 6) return '';
  const lands = [...new Set(cs.map((c) => c.country))];
  if (lands.length < 4) return listNames(lands);
  const parts = new Set(cs.map((c) => c.region));
  return parts.size === 1 ? cs[0].region : `${lands.length} countries`;
}
// A trip named by its cities.
const clNames = (ids) => ltName(ids) || tpTitle(ids.map((id) => shortName(C[id])));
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
// The traveller's home country. With no home set the card speaks to Canadian passports and says so.
const EN_FOR = 'Canada';
const enHome = () => (typeof budgetOrigin === 'function' && budgetOrigin()?.country) || EN_FOR;
// The open trip goes there and back by road or rail: 'train', 'ferry', 'car', '' where the way is
// not known. null for a trip that flies. The Book step and Ready to go ask, so that neither talks
// of flights for a weekend up the road.
function gwLand() {
  const o = budgetOrigin(),
    way = nearHome(o, C[S.trip[0]]);
  return way && nearHome(o, tripEnd()) ? way.by : null;
}
// Money in a currency, the way price tags show it there ("¥1,000", "€20", "$200" in Mexico).
// A bare "$" away from the US could be anyone's dollar: "NT$35", "A$22", "MX$60" (as priceFmt does).
function mnSign(cur, display = 'narrowSymbol') {
  if (cur === 'XPF') return 'code';
  if (display !== 'narrowSymbol' || cur === 'USD') return display;
  try {
    const one = intlFmt('NumberFormat', 'en-US', {
      style: 'currency',
      currency: cur,
      currencyDisplay: display,
    }).format(1);
    return one.startsWith('$') ? 'symbol' : display;
  } catch (e) {
    return display;
  }
}
function mnFmt(n, cur, display = 'narrowSymbol') {
  try {
    // US dollars shown to someone whose own money is another dollar: "US$0.80", not "$0.80".
    const us = cur === 'USD' && budgetCurrency() !== 'USD' ? 'US' : '';
    return (
      us +
      intlFmt('NumberFormat', 'en-US', {
        style: 'currency',
        currency: cur,
        currencyDisplay: mnSign(cur, display),
        maximumFractionDigits: Math.abs(n) < 10 && n % 1 ? 2 : 0,
      }).format(n)
    );
  } catch (e) {
    return `${cur} ${num(Math.round(n))}`;
  }
}
// Long local amounts said short, the way people there say them: "Rp 2M", "UZS 50K" (fits a small box).
function mnShort(n, cur) {
  const full = mnFmt(n, cur);
  if (full.length <= 9 || Math.abs(n) < 1000) return full;
  try {
    return intlFmt('NumberFormat', 'en-US', {
      style: 'currency',
      currency: cur,
      currencyDisplay: mnSign(cur),
      notation: 'compact',
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    })
      .format(n)
      .replace(/\u00a0/g, ' ');
  } catch (e) {
    return full;
  }
}
