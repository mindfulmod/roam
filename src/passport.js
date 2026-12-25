// Your passport (#/passport, or #/passport/<id> for the sample's people): a book you leaf through.
//   - The cover, the page with your face, a list of the countries, then a page for each country in
//     the order you first got there, printed with its own fine-line pattern (scripts/patterns) and
//     the skyline of a city you saw, drawn pale at the foot. Each city of each trip leaves a stamp, so a
//     country you go back to fills up, and one with many runs on to a second page.
//   - Where the next plan goes has a place kept for its stamp. The last page is always blank.
//   - One page at a time on a phone, two side by side on a wide screen. Pages turn by swipe (the
//     page follows the finger), the buttons, the arrow keys, or a tap in the list.
//   - Stamps that came since you last looked are pressed on when the book opens at them.
// Everything is worked out from your trips each time (ptMine in pasttrips.js); only which stamps you
// have seen is kept. Friends never see yours, and it counts nothing on anyone else's.
const PSP_SEEN = 'tr-stamps-seen',
  PSP_FULL = 9, // stamps on a page
  PSP_TURN = 460;
let psp = null; // the open book: { who, pages, at, wide, fresh }
let pspGoing = null; // the page being turned: { anims, end }

// ---------------------------------------------------------------- whose, and what is in it
// Each stamp: { country, city, on (for sorting), date (as printed), href or hand, key }.
function pspMine() {
  const today = tlToday(),
    stamps = [],
    soon = [];
  let first = '';
  for (const t of clMine()) {
    if (t.kind === 'plan') {
      if (t.from > today && t.cities.length) soon.push(t);
      continue;
    }
    if (t.bare || !t.cities.length) continue;
    if (!first || t.from < first) first = t.from;
    for (const city of t.cities) {
      const day = t.rough ? t.from : t.list.find((x) => x.city === city)?.date || t.from;
      // A trip still under way has stamped only the places it has reached.
      if (day > today) continue;
      stamps.push({
        country: C[city].country,
        city,
        on: day,
        date: t.short || stDate(day, { month: 'short', year: 'numeric' }),
        href: t.hand ? '' : t.href,
        hand: t.hand,
        visit: t.key,
        key: `${t.key}|${city}`,
      });
    }
  }
  const next = soon.sort((a, b) => a.from.localeCompare(b.from))[0],
    p = bkSignedIn() ? ACCT?.me : null,
    home = p ? p.home : C[S.budget?.origin]?.name;
  return {
    id: '',
    own: true,
    name: p?.name || '',
    home: home || '',
    since: first.slice(0, 4),
    face: {
      id: p ? bkMyId() : '',
      name: p?.name || '&',
      color: p ? acctColor(bkMyId()) : '#38332d',
    },
    color: '#38332d',
    stamps,
    next: next
      ? {
          cities: next.cities,
          date: stDate(next.from, { month: 'short', year: 'numeric' }),
          href: next.href,
        }
      : null,
  };
}
// Someone in the sample, from what their profile shows.
function pspSample(id) {
  const p = socPerson(id),
    own = id === socMe();
  if (!p || SOCS.blocked.includes(id)) return null;
  const next = p.next.find((n) => validCity(n.city) && (own || n.show));
  return {
    id,
    own: false,
    sample: true,
    name: p.name,
    home: p.home,
    since: String(Math.min(...p.history.map((h) => h.year))),
    face: p,
    color: p.color,
    stamps: p.history.flatMap((h, i) =>
      h.cities.filter(validCity).map((city) => ({
        country: C[city].country,
        city,
        on: `${h.year}-${String(h.month || 1).padStart(2, '0')}`,
        date: socStampDate(h),
        href: h.story && socCanSee(h.story) ? `#/story/${h.story}` : `#/city/${city}`,
        visit: i,
        key: `${id}|${i}|${city}`,
      })),
    ),
    next: next
      ? {
          cities: [next.city],
          date: stDate(next.month + '-01', { month: 'short', year: 'numeric' }),
          href: `#/city/${next.city}`,
        }
      : null,
  };
}
const pspWho = (id) => (id ? (bkSignedIn() ? null : pspSample(id)) : pspMine());

// ---------------------------------------------------------------- the pages
// Countries down a page of the list: fewer on a very short phone, where the book is small.
const pspRows = () => (innerHeight < 640 ? 6 : 8);
// { kind, name, slug, html() } in the order they are bound. The front cover is page 0, so on a wide
// screen odd pages lie on the left and even ones on the right.
function pspPages(w) {
  const lands = new Map();
  for (const s of [...w.stamps].sort((a, b) => a.on.localeCompare(b.on))) {
    if (!lands.has(s.country)) lands.set(s.country, []);
    lands.get(s.country).push(s);
  }
  for (const city of w.next?.cities || []) {
    const { country } = C[city];
    if (!lands.has(country)) lands.set(country, []);
    lands.get(country).push({ country, city, date: w.next.date, href: w.next.href, soon: true });
  }
  const land = [];
  for (const [country, all] of lands)
    for (let i = 0; i < all.length; i += PSP_FULL)
      land.push({
        kind: 'land',
        name: country,
        slug: countrySlug(country) + (i ? `-${i / PSP_FULL + 1}` : ''),
        more: i > 0,
        // How many visits came before this page, so the inks go on taking turns.
        first: [...new Set(all.map((s) => s.visit))].indexOf(all[i].visit),
        stamps: all.slice(i, i + PSP_FULL),
      });
  const names = [...lands.keys()],
    rows = pspRows(),
    // One column while they fit, two when there are more.
    per = names.length > rows ? rows * 2 : rows,
    lists = [];
  for (let i = 0; i < names.length; i += per)
    lists.push({
      kind: 'list',
      name: 'Countries',
      slug: 'list',
      names: names.slice(i, i + per),
      two: per > rows,
      rows,
    });
  const pages = [
    { kind: 'cover', name: 'Cover', slug: 'cover' },
    { kind: 'me', name: w.name || 'You', slug: 'me' },
    ...(names.length > 2 ? lists : []),
    ...land,
    { kind: 'blank', name: 'Blank page', slug: 'blank' },
  ];
  // A right-hand page opposite the last one, so the book never ends on a hole.
  if (pages.length % 2 === 0) pages.push({ kind: 'end', name: 'Blank page', slug: 'end' });
  pages.forEach((p, i) => (p.no = i));
  return pages;
}
const pspStone = (p) => `<span class="psp-no" aria-hidden="true"><i>${p.no}</i></span>`;
// The country's own two inks, those its pattern is drawn in: one visit is stamped in the first, the
// next in the other.
const pspInkOf = (country, n) => LAND_INK[country]?.[n % 2] || '#c8501f';
const pspInk = (country, n = 0) => ` style="--stamp:${pspInkOf(country, n)}"`;
const pspPaper = (p, inside, more = '') =>
  `<div class="psp-page psp-${p.kind} ${p.no % 2 ? 'left' : 'right'}"${more}>${p.kind === 'land' ? '' : PSP_ROADS}${inside}</div>`;
// The paper of every page that is not a country's: two-lane roads winding past one another.
const PSP_ROADS = `<svg class="psp-roads" viewBox="0 0 300 435" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${Array.from(
  { length: 15 },
  (_, i) => {
    const y = i * 34 - 26,
      b = [34, -22, 40, -36, 26][i % 5],
      d = `M-10 ${y}C60 ${y + b} 90 ${y - b} 150 ${y + 8}S240 ${y + b} 310 ${y - 6}`;
    return `<path d="${d}" stroke-width="13" /><path d="${d}" stroke-width="11.4" class="in" /><path d="${d}" stroke-dasharray="7 7" />`;
  },
).join('')}</svg>`;
const pspMark = () =>
  `<svg class="psp-mark" viewBox="20 20 472 472" aria-hidden="true">${$('.brandmark')?.innerHTML || ''}</svg>`;

function pspCover(w, cls = '') {
  return `<div class="psp-page psp-cover right ${cls}" style="--cover:${esc(w.color)}"><b>Tandem Roads</b>${pspMark()}<strong>Passport</strong>${w.name ? `<span>${esc(w.name)}</span>` : ''}<i></i></div>`;
}
// The two lines at the foot of a passport's first page, in our own words.
function pspCode(w) {
  const pad = (t) => (t + '<'.repeat(30)).slice(0, 30),
    up = (t) =>
      t
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '<');
  return `<svg class="psp-code" viewBox="0 0 300 34" aria-hidden="true">${[
    pad(`P<TANDEM<<${up(w.name || 'TRAVELLER')}`),
    pad(`${w.since || ''}<${up(w.home || 'EVERYWHERE')}<<ROADS`),
  ]
    .map((t, i) => `<text x="0" y="${12 + i * 17}" textLength="300">${esc(t)}</text>`)
    .join('')}</svg>`;
}
function pspMe(w, p) {
  const n = new Set(w.stamps.map((s) => s.country)).size,
    cities = new Set(w.stamps.map((s) => s.city)).size,
    row = (k, v) => (v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '');
  return pspPaper(
    p,
    `<div class="psp-id">${fcAvatar(w.face, 'psp-face')}<div><h2 tabindex="-1">${esc(w.name || 'You')}</h2><dl>${row('Home', w.home)}${row('First stamp', w.since)}</dl></div></div>${
      w.own && n
        ? `<p class="psp-sum"><span>${socCount(n, 0)}</span><span>${socCount(cities, 1)}</span><small>${icon('eyeoff')} Only you</small></p>`
        : ''
    }${w.stamps.length ? '' : `<p class="psp-new">Every page is still blank. That’s the good part.</p>`}${pspCode(w)}${pspStone(p)}`,
  );
}
function pspList(w, p, pages) {
  return pspPaper(
    p,
    `<h2 tabindex="-1">Countries</h2><ol class="${p.two ? 'two' : ''}" style="--rows:${p.rows}">${p.names
      .map((n) => {
        const to = pages.find((x) => x.kind === 'land' && x.name === n);
        return `<li${pspInk(n)}><button data-psp="to" data-no="${to.no}">${pspShape(n)}<span>${esc(n)}</span><small>${to.no}</small></button></li>`;
      })
      .join('')}</ol>${pspStone(p)}`,
  );
}
// The outline of a country's stamp, small, beside its name.
const pspShape = (country) =>
  `<svg class="psp-shape" viewBox="0 0 120 120" aria-hidden="true">${stFrame(country)}</svg>`;

// Where stamps land on a page: rows that fill it evenly, each one nudged and turned a little by its
// own name, as a hand would, and always the same way.
const PSP_PLACES = {
  1: [[50, 46, 56]],
  2: [
    [36, 28, 50],
    [63, 68, 50],
  ],
  3: [
    [32, 22, 45],
    [68, 48, 45],
    [33, 76, 45],
  ],
  4: [
    [29, 26, 42],
    [71, 23, 42],
    [30, 72, 42],
    [71, 70, 42],
  ],
};
function pspSpots(n) {
  if (PSP_PLACES[n]) return PSP_PLACES[n];
  const cols = n > 6 ? 3 : 2,
    rows = Math.ceil(n / cols),
    size = cols === 3 ? 30 : 37;
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols),
      inRow = Math.min(cols, n - r * cols),
      x = (100 / cols) * ((i % cols) + 0.5) + (inRow < cols ? (100 / cols) * 0.35 : 0);
    return [x, ((r + 0.5) / rows) * 100, size];
  });
}
// A city's skyline at the foot of the page. How it looks comes with the city's own details, so a
// page waiting for them gets it a moment later.
function pspSky(id) {
  if (!C[id].skyline && !cityReady(id))
    loadCity(id).then(
      () => $$(`.psp-sky[data-city="${id}"]`).forEach((e) => (e.innerHTML = citySkyline(C[id], 0))),
      () => {},
    );
  return `<div class="psp-sky" data-city="${esc(id)}" aria-hidden="true">${citySkyline(C[id], 0)}</div>`;
}
function pspLand(w, p) {
  const spots = pspSpots(p.stamps.length),
    sky = p.stamps.at(-1).city,
    visits = [...new Set(p.stamps.map((s) => s.visit))];
  return pspPaper(
    p,
    `${landHtml([p.name])}<header><h2 tabindex="-1">${esc(p.name)}</h2>${p.more ? '' : `<p>${esc(LAND_FROM[p.name] || '')}</p>`}</header><div class="psp-stamps">${p.stamps
      .map((s, i) => {
        const h = stHash(s.key || s.city),
          [x, y, size] = spots[i],
          at = `left:${(x + ((h % 7) - 3) * (size > 32 ? 0.7 : 0.3)).toFixed(1)}%;top:${(y + (((h >>> 4) % 7) - 3) * 0.7).toFixed(1)}%;--w:${size}cqw;--turn:${((h >>> 8) % 23) - 11}deg;--stamp:${pspInkOf(p.name, p.first + visits.indexOf(s.visit))}`,
          name = `${esc(C[s.city].name)}, ${esc(s.date)}`;
        if (s.soon)
          return `<a class="psp-soon" href="${esc(s.href)}" style="${at}" aria-label="${name}, coming up"><svg viewBox="0 0 120 120" aria-hidden="true">${stFrame(p.name)}</svg><span><b>${esc(shortName(C[s.city]))}</b>${esc(s.date)}</span></a>`;
        const art = stStamp(C[s.city], s.date, 0).replace(
            'class="st-stamp',
            'class="mv-seen st-stamp',
          ),
          fresh = psp?.fresh.has(s.key) ? ' fresh' : '';
        return s.hand
          ? `<button class="psp-st${fresh}" data-action="cl-hand" data-id="${esc(s.hand)}" style="${at}">${art}</button>`
          : `<a class="psp-st${fresh}" href="${esc(s.href)}" draggable="false" style="${at}">${art}</a>`;
      })
      .join('')}</div>${pspSky(sky)}${pspStone(p)}`,
    pspInk(p.name),
  );
}
function pspBlank(w, p) {
  const first = !w.stamps.length;
  return pspPaper(
    p,
    `<div class="psp-ring">${pspMark()}</div>${
      w.own
        ? `<h2 tabindex="-1">${first ? 'Your first stamp goes here' : 'Room for more'}</h2><div class="psp-acts"><button class="btn small" data-action="pt-add">${icon('plus')} ${first ? 'Add a trip you took' : 'Add a trip'}</button>${w.next ? '' : `<a class="btn small ghost" href="#/">Find the next one</a>`}</div>`
        : `<h2 tabindex="-1">Room for more</h2>`
    }${pspStone(p)}`,
  );
}
function pspPage(i) {
  const p = psp.pages[i],
    w = psp.w;
  if (!p) return '';
  if (p.kind === 'cover') return pspCover(w);
  if (p.kind === 'me') return pspMe(w, p);
  if (p.kind === 'list') return pspList(w, p, psp.pages);
  if (p.kind === 'land') return pspLand(w, p);
  if (p.kind === 'blank') return pspBlank(w, p);
  return pspPaper(p, '');
}

// ---------------------------------------------------------------- the open book
const pspWide = () => matchMedia('(min-width: 860px)').matches;
const pspCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// The right-hand page of the two a page lies on; on a phone, the page itself.
const pspSide = (i) => (psp.wide ? i + (i % 2) : i);
const pspLast = () => pspSide(psp.pages.length - 1);
const pspPaint = (side, i) => {
  const el = $(`.psp-${side}`);
  el.innerHTML = i < 0 ? '' : pspPage(i);
};
function pspSettle() {
  if (psp.wide) pspPaint('l', psp.at - 1);
  pspPaint('r', psp.at);
  pspWarm();
  pspPress();
}
// The patterns of the pages on either side are made ready, so a page turns with its print on.
function pspWarm() {
  skylineLoad();
  for (let i = psp.at - 3; i <= psp.at + 3; i++) {
    const p = psp.pages[i];
    if (p?.kind === 'land') landPics[countrySlug(p.name)] ??= landPic(countrySlug(p.name));
  }
}
// What the bar and the address say. The address holds the page, so Back from a story returns to it.
function pspSay() {
  const p = psp.pages[psp.at],
    left = psp.wide ? psp.pages[psp.at - 1] : null,
    names = [...new Set([left, p].filter(Boolean).map((x) => x.name))];
  $('.psp-now').textContent = psp.at ? names.join(' · ') : 'Passport';
  $('.psp-book').classList.toggle('shut', !psp.at);
  $('.psp-prev').disabled = !psp.at;
  $('.psp-next').disabled = psp.at >= pspLast();
  const list = psp.pages.findIndex((x) => x.kind === 'list');
  $('.psp-tolist').disabled = list < 0;
  const path = `passport${psp.w.id ? '/' + psp.w.id : ''}`,
    slug = (left?.kind === 'land' ? left : p).slug;
  history.replaceState(history.state, '', `#/${path}${psp.at ? `?at=${slug}` : ''}`);
  lastHash = location.hash;
}
// Stamps that came since the last look: pressed on once their page lies still, then known.
function pspPress() {
  const l = $$('.psp-side .psp-st.fresh');
  if (!l.length) return;
  l.forEach((e, i) => {
    e.classList.remove('fresh');
    const art = e.querySelector('.st-stamp');
    if (pspCalm()) return;
    art.style.animationDelay = `${120 + i * 160}ms`;
    e.classList.add('press');
  });
  for (const i of [psp.at - 1, psp.at])
    psp.pages[i]?.stamps?.forEach((s) => psp.fresh.delete(s.key));
  if (!pspCalm()) navigator.vibrate?.(12);
}
function pspKnown(stamps) {
  let old = null;
  try {
    old = JSON.parse(localStorage.getItem(PSP_SEEN) || 'null');
    localStorage.setItem(PSP_SEEN, JSON.stringify(stamps.map((s) => s.key).slice(-1500)));
  } catch {
    /* private browsing: nothing is new */
  }
  // The first look at a full passport presses nothing: it is all from before.
  return new Set(
    Array.isArray(old) ? stamps.filter((s) => !old.includes(s.key)).map((s) => s.key) : [],
  );
}

// One leaf on its way over: what it shows, where it starts, and its movement, driven by time after
// a tap and by the finger in a swipe. The page you end on is already the page you are on.
function pspLeaf(to, finger) {
  pspGoing?.end(true);
  const from = psp.at,
    on = to > from,
    leaf = document.createElement('div'),
    paper = '<div class="psp-page left psp-back"></div>';
  leaf.className = 'psp-leaf';
  leaf.inert = true;
  leaf.innerHTML = on
    ? `<div class="psp-f">${pspPage(from)}</div><div class="psp-b">${psp.wide ? pspPage(to - 1) : paper}</div>`
    : `<div class="psp-f">${pspPage(to)}</div><div class="psp-b">${psp.wide ? pspPage(from - 1) : paper}</div>`;
  $('.psp-book').append(leaf);
  // What lies under it: the page being uncovered. The other side changes when the leaf lands on it.
  if (on) pspPaint('r', to);
  else if (psp.wide) pspPaint('l', to - 1);
  const way = ['rotateY(0deg)', 'rotateY(-180deg)'],
    opt = {
      duration: PSP_TURN,
      easing: finger ? 'linear' : 'cubic-bezier(.45,.1,.35,1)',
      fill: 'both',
    },
    anims = [
      leaf.animate({ transform: on ? way : way.toReversed() }, opt),
      ...[...leaf.children].map((x) =>
        x.animate({ opacity: [0, 0.4, 0] }, { ...opt, pseudoElement: '::after' }),
      ),
    ];
  if (finger) anims.forEach((a) => a.pause());
  const go = (pspGoing = {
    from,
    to,
    anims,
    end(there) {
      if (pspGoing !== go) return;
      pspGoing = null;
      anims.forEach((a) => a.cancel());
      // Gone to another page while it was still turning: there is no book to lay it on.
      if (!leaf.isConnected) return;
      leaf.remove();
      psp.at = there ? to : from;
      pspSettle();
      pspSay();
    },
  });
  return go;
}
function pspGo(to, { focus = false } = {}) {
  if (pspGoing) pspGoing.end(true);
  to = Math.max(0, Math.min(pspLast(), pspSide(to)));
  if (to === psp.at) return;
  const done = () => focus && $('.psp-r h2, .psp-l h2')?.focus({ preventScroll: true });
  if (pspCalm()) {
    psp.at = to;
    pspSettle();
    pspSay();
    return done();
  }
  const go = pspLeaf(to, false);
  psp.at = to;
  pspSay();
  go.anims[0].onfinish = () => {
    go.end(true);
    done();
  };
}
const pspStep = (d) => pspGo(psp.at + d * (psp.wide ? 2 : 1));

// The page under a finger or a mouse: it follows, and falls the way it was going.
function pspSwipe(book) {
  let down = null;
  book.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary) return;
    down = { x: e.clientX, y: e.clientY, t: performance.now(), go: null };
  });
  book.addEventListener('pointermove', (e) => {
    if (!down || !e.isPrimary) return;
    const dx = e.clientX - down.x,
      dy = e.clientY - down.y;
    if (!down.on) {
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      down.on = true;
      book.setPointerCapture(e.pointerId);
      const to = psp.at + (dx < 0 ? 1 : -1) * (psp.wide ? 2 : 1);
      down.dir = Math.sign(dx);
      down.x = e.clientX;
      if (to < 0 || to > pspLast()) down.stuck = true;
      else if (pspCalm()) down.to = to;
      else down.go = pspLeaf(to, true);
      return;
    }
    if (!down.go) return;
    const far = Math.max(
      0,
      Math.min(1, (dx * down.dir) / (book.offsetWidth * (psp.wide ? 0.8 : 0.9))),
    );
    down.far = far;
    down.go.anims.forEach((a) => (a.currentTime = far * PSP_TURN));
  });
  const up = (e) => {
    const d = down;
    down = null;
    if (!d?.on) return;
    // The tap that ends a swipe opens nothing.
    const no = (x) => {
      x.stopPropagation();
      x.preventDefault();
    };
    book.addEventListener('click', no, { capture: true, once: true });
    setTimeout(() => book.removeEventListener('click', no, true), 60);
    const quick = (d.far || 0) / Math.max(60, performance.now() - d.t) > 0.0007;
    if (d.to != null && e.type !== 'pointercancel') return pspGo(d.to);
    if (!d.go || pspGoing !== d.go) return;
    const there = e.type !== 'pointercancel' && ((d.far || 0) > 0.25 || (quick && d.far > 0.06));
    d.go.anims[0].onfinish = () => d.go.end(there);
    d.go.anims.forEach((a) => {
      a.playbackRate = there ? 1 : -1.4;
      a.play();
    });
  };
  book.addEventListener('pointerup', up);
  book.addEventListener('pointercancel', up);
}

// ---------------------------------------------------------------- the page it lies on
function renderPassport(id, params) {
  const w = pspWho(id);
  headerActive(id ? 'feed' : 'me');
  if (!w) {
    $('#app').innerHTML =
      `<div class="wrap"><section class="empty"><h1>This passport isn’t here.</h1><p class="muted">A passport is seen only by the person who carries it.</p><a class="btn" href="#/passport">Open yours</a></section></div>`;
    return;
  }
  const title = w.own
    ? 'Your passport'
    : w.id === socMe()
      ? 'Alex’s passport'
      : `${w.name}’s passport`;
  document.title = `${title} · Tandem Roads`;
  pspGoing = null;
  psp = {
    w,
    pages: pspPages(w),
    at: 0,
    wide: pspWide(),
    fresh: w.own ? pspKnown(w.stamps) : new Set(),
  };
  const back = w.id
    ? w.id === socMe()
      ? '#/me'
      : `#/people/${w.id}`
    : bkSignedIn()
      ? '#/me'
      : '#/calendar/all';
  $('#app').innerHTML =
    `<div class="wrap psp"><div class="backline"><a href="${back}">${icon('left')} ${w.id || bkSignedIn() ? 'Profile' : 'All your trips'}</a>${w.sample ? socSample() : ''}</div><h1 class="sr-only">${esc(title)}</h1><div class="psp-stage"><div class="psp-book shut" role="group" aria-label="${esc(title)}"><div class="psp-side psp-l"></div><div class="psp-side psp-r"></div></div></div><div class="psp-bar"><button class="iconbtn psp-prev" data-psp="prev" aria-label="Page before">${icon('left')}</button><button class="psp-tolist" data-psp="list">${icon('list')}<strong class="psp-now" aria-live="polite"></strong><span class="sr-only">, open the list of countries</span></button><button class="iconbtn psp-next" data-psp="next" aria-label="Next page">${icon('arrow')}</button></div>${footer()}</div>`;
  pspSwipe($('.psp-book'));
  const at = psp.pages.findIndex((p) => p.slug === params?.get('at')),
    // With no page asked for: the newest stamp you have not seen, or the page with your face.
    news = psp.pages.findIndex((p) => p.stamps?.some((s) => psp.fresh.has(s.key))),
    open = at > 0 ? at : news > 0 ? news : 1;
  if (at > 0 || pspCalm()) psp.at = pspSide(open);
  pspSettle();
  pspSay();
  // The cover shows for a breath, then opens by itself.
  if (!psp.at) {
    const mine = psp;
    setTimeout(() => psp === mine && !psp.at && $('.psp-book') && pspGo(open), 420);
  }
  if (w.own && bkSignedIn()) {
    const hash = location.hash;
    acctLoad().then(
      () => location.hash === hash && ACCT?.me && !w.name && pspAgain(),
      () => {},
    );
    if (navigator.onLine) tpPull();
  }
}
let pspWait = 0;
const pspLater = () => {
  pspWait = 0;
  pspAgain();
};
// The same book with what has changed since, open at the first new stamp.
function pspAgain() {
  if (!$('.psp-book') || !psp?.w.own) return;
  // Behind the sheet a trip is being put on in, nothing moves until it closes.
  if ($('.modal-backdrop')) return void (pspWait ||= setTimeout(pspLater, 250));
  pspGoing?.end(true);
  const slug = psp.pages[psp.at]?.slug,
    left = psp.fresh;
  psp.w = pspMine();
  psp.pages = pspPages(psp.w);
  psp.fresh = new Set([...left, ...pspKnown(psp.w.stamps)]);
  psp.at = pspSide(
    Math.max(
      1,
      psp.pages.findIndex((p) => p.slug === slug),
    ),
  );
  pspSettle();
  pspSay();
  const news = psp.pages.findIndex((p) => p.stamps?.some((s) => psp.fresh.has(s.key)));
  if (news > 0) pspGo(news);
}
document.addEventListener('trips-changed', pspAgain);
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-psp]');
  if (!b || !psp) return;
  if (b.dataset.psp === 'prev') pspStep(-1);
  else if (b.dataset.psp === 'next') pspStep(1);
  else if (b.dataset.psp === 'to') pspGo(Number(b.dataset.no), { focus: true });
  else
    pspGo(
      psp.pages.findIndex((x) => x.kind === 'list'),
      { focus: true },
    );
});
document.addEventListener('keydown', (e) => {
  if (!$('.psp-book') || $('.modal-backdrop') || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === 'ArrowRight') pspStep(1);
  else if (e.key === 'ArrowLeft') pspStep(-1);
});
matchMedia('(min-width: 860px)').addEventListener('change', () => {
  if (!$('.psp-book') || !psp) return;
  pspGoing?.end(true);
  psp.wide = pspWide();
  if (!psp.wide) $('.psp-l').innerHTML = '';
  psp.at = Math.min(pspLast(), pspSide(psp.at));
  pspSettle();
  pspSay();
});

// ---------------------------------------------------------------- the closed book, elsewhere
// On a profile and among your trips: the shut passport with the latest stamps beside it.
function pspTile(id = '') {
  const w = pspWho(id);
  if (!w) return '';
  // The latest from three countries, or as many as there are.
  const late = [...w.stamps].sort((a, b) => b.on.localeCompare(a.on)),
    one = late.filter((s, i) => late.findIndex((x) => x.country === s.country) === i),
    last = [...new Set([...one, ...late])].slice(0, 3),
    name = w.own ? 'Your passport' : id === socMe() ? 'Passport' : `${w.name}’s passport`;
  return `<a class="psp-tile" href="#/passport${id ? '/' + esc(id) : ''}"><span class="psp-small" aria-hidden="true">${pspCover(w)}</span><span class="psp-tile-r"><strong>${esc(name)}</strong><span class="psp-few" aria-hidden="true">${
    last.length
      ? last
          .map(
            (s, i) =>
              `<span${pspInk(s.country)}>${stStamp(C[s.city], s.date, i).replace('class="st-stamp', 'class="mv-seen st-stamp')}</span>`,
          )
          .join('')
      : `<svg class="psp-shape" viewBox="0 0 120 120">${stFrame('Japan')}</svg>`
  }</span><small>${w.stamps.length ? 'Open' : 'Blank, for now'} ${icon('arrow')}</small></span></a>`;
}
