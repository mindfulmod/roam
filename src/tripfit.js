// "Does my trip feel right?" Planning stalls on three quiet worries: too many cities for the
// days (one-night stops wear people out), an order that doubles back, and the fear of missing
// the sight everyone talks about. Three stamps answer them at a glance on the Route tab:
// Pace, Way and Big sights. Each opens to one gentle fix (a day here, a shorter way, add or
// skip a sight), and when all three are fine the card is one calm line: you've got the
// essentials. Shown before the trip starts only. Skips live in S.checklist as tf-skip-<place>.
let tfOpen = null,
  tfGood = false, // all was fine at the last draw
  tfWant = null,
  tfWantFor = '';

// Most days one trip can hold: DAYS_MAX a city (the day stepper's top) plus travel days.
const tfMaxDays = () => tfIds().length * DAYS_MAX + transferDays(),
  tfDays = (id) => S.days[id] || C[id].days,
  tfIds = () => S.trip.filter((id) => C[id]),
  tfSkipped = (id) => S.checklist.includes('tf-skip-' + id);

// 0 calm, 1 busy, 2 rushed. A one-day stop only counts where most people stay longer.
function tfPace() {
  const ids = tfIds(),
    short = ids.filter((id) => tfDays(id) < Math.min(2, C[id].days)),
    avg = totalDays() / Math.max(1, ids.length),
    level =
      ids.length < 2
        ? short.length
          ? 1
          : 0
        : avg < 2 || short.length >= 2
          ? 2
          : avg < 2.5 || short.length
            ? 1
            : 0;
  return { level, short };
}

// A shorter way through the cities (first city kept), worth showing past 80 km and 12 %.
function tfWay() {
  const ids = tfIds(),
    best = bestOrder(ids, Math.max(1, ltStuck())),
    now = routeDist(ids),
    save = now - routeDist(best);
  return { best, save, better: ids.length > 2 && save > 80 && save > now * 0.12 };
}

// The must-sees (the editors' first picks) of each city, and whether the days hold them.
function tfBig() {
  const out = [];
  for (const id of tfIds()) {
    const c = C[id],
      top = c.items
        .map((p) => P[p.id])
        .filter((p) => p && p.priority === 1 && p.kind === 'see')
        .slice(0, 5);
    if (!top.length) continue;
    const sch = citySchedule(c),
      inDays = new Set(sch.bins.flatMap((b) => b.items.map((p) => p.id)));
    for (const p of top) {
      const fit = inDays.has(p.id);
      out.push({
        p,
        c,
        fit,
        skipped: !fit && tfSkipped(p.id),
        why: fit ? '' : sch.manual && !saved(p.id) ? 'pick' : 'room',
      });
    }
  }
  return out;
}

// Share N days (travel days included) out over the cities: two days each where most stay that
// long, then up to what suits most, then the rest in proportion.
function tfSplit(n, ids = tfIds(), moves = transferDays()) {
  const avail = n - moves;
  if (avail < ids.length) return null;
  const a = Object.fromEntries(ids.map((id) => [id, 1])),
    w = (id) => C[id].days,
    score = (id) =>
      a[id] >= DAYS_MAX
        ? -Infinity
        : a[id] < Math.min(2, w(id))
          ? 3
          : a[id] < w(id)
            ? 2 - a[id] / w(id)
            : -a[id] / w(id);
  for (let r = avail - ids.length; r > 0; r--) {
    // Ties go to the city most people stay longer in (Sapporo before Nara).
    const id = ids.reduce((m, x) =>
      score(x) > score(m) || (score(x) === score(m) && w(x) > w(m)) ? x : m,
    );
    if (score(id) === -Infinity) break;
    a[id]++;
  }
  return a;
}

function tfTiles() {
  const pace = tfPace(),
    way = tfWay(),
    big = tfBig(),
    ok = big.filter((b) => b.fit || b.skipped).length;
  return [
    {
      key: 'pace',
      ico: 'walk',
      label: 'Pace',
      state: ['Calm', 'Busy', 'Rushed'][pace.level],
      ok: pace.level === 0,
      pace,
    },
    tfIds().length > 2 && {
      key: 'way',
      ico: 'route',
      label: 'Way',
      state: way.better ? 'Zigzag' : 'Smooth',
      ok: !way.better,
      way,
    },
    big.length && {
      key: 'big',
      ico: 'star',
      label: 'Big sights',
      state: `${ok}/${big.length}`,
      ok: ok === big.length,
      big,
    },
  ].filter(Boolean);
}

function tfPanel(t) {
  if (t.key === 'pace') {
    const all = totalDays() + transferDays(),
      want = tfWant ?? all,
      split = tfSplit(want),
      rows = t.pace.short
        .map(
          (id) =>
            `<li>${photoTag(id, '', true, true)}<b>${esc(shortName(C[id]))}</b><small>${icon('clock')}1 day</small><button class="btn light small" data-action="days" data-id="${id}" data-dir="1" aria-label="One more day in ${esc(C[id].name)}">${icon('plus')} 1 day</button></li>`,
        )
        .join('');
    return `<div class="tf-meter" role="img" aria-label="Pace: ${t.state}"><span class="${t.pace.level === 0 ? 'on' : ''}">Calm</span><span class="${t.pace.level === 1 ? 'on' : ''}">Busy</span><span class="${t.pace.level === 2 ? 'on' : ''}">Rushed</span></div>${t.ok ? '' : `<p class="tf-line">${icon('moon')}2–3 days a place feels calm</p>`}${rows ? `<ul class="tf-rows">${rows}</ul>` : ''}<div class="tf-fit"><span>I have</span><span class="ps-step"><button class="iconbtn" data-action="tf-want" data-dir="-1" aria-label="One day fewer">${icon('minus')}</button><b>${want}</b><button class="iconbtn" data-action="tf-want" data-dir="1" aria-label="One day more">${icon('plus')}</button></span><span>days</span><button class="btn small" data-action="tf-fit" data-id="${want}" ${split && want !== all ? '' : 'disabled'}>${icon('check')} Share out</button></div>${
      !split
        ? `<p class="tf-line">${icon('info')}Too few for ${tfIds().length} cities</p>`
        : want - transferDays() < tfIds().length * 2
          ? `<p class="tf-line">${icon('info')}Fewer cities would feel calmer</p>`
          : ''
    }`;
  }
  if (t.key === 'way') {
    const road = (ids) =>
      ids.map((id) => `<span>${esc(shortName(C[id]))}</span>`).join(icon('arrow'));
    return t.ok
      ? `<p class="tf-line">${icon('check')}No doubling back</p><p class="tf-road">${road(tfIds())}</p>`
      : `<p class="tf-road now">${road(tfIds())}</p><p class="tf-road">${road(t.way.best)}</p><div class="tf-fit"><span class="tf-save">${icon('route')}${Math.round(t.way.save).toLocaleString('en')} km less</span><button class="btn small" data-action="tf-way">${icon('shuffle')} Use it</button></div>`;
  }
  const miss = t.big.filter((b) => !b.fit && !b.skipped),
    fit = t.big.filter((b) => b.fit),
    link = (p) =>
      `<button class="inline-link" data-action="place" data-id="${p.id}">${esc(p.name)}</button>`,
    // Sights waiting on a day are one row a city: one "+ 1 day" covers them all.
    rows = [];
  for (const b of miss) {
    const row = b.why === 'room' && rows.find((r) => r.why === 'room' && r.c === b.c);
    row ? row.ps.push(b.p) : rows.push({ why: b.why, c: b.c, ps: [b.p] });
  }
  return `${
    rows.length
      ? `<ul class="tf-rows">${rows
          .map(
            ({ ps, c, why }) =>
              `<li>${visualTag(ps[0].id, '', true, true)}<span class="tf-what"><span class="tf-names">${link(ps[0])}</span><small>${esc(shortName(c))}${ps.length > 1 ? ` · ${ps.length - 1}\u00a0more` : ''}</small></span>${
                why === 'pick'
                  ? `<button class="btn light small tf-add" data-action="tf-add" data-id="${ps[0].id}" aria-label="Add ${esc(ps[0].name)} to your days">${icon('plus')} Add</button>`
                  : `<button class="btn light small" data-action="days" data-id="${c.id}" data-dir="1" aria-label="One more day in ${esc(c.name)}">${icon('plus')} 1 day</button>`
              }<button class="btn ghost small tf-skip" data-action="tf-skip" data-id="${ps.map((p) => p.id).join(' ')}" aria-label="Skip ${esc(ps.map((p) => p.name).join(', '))}">Skip</button></li>`,
          )
          .join('')}</ul>`
      : `<p class="tf-line">${icon('check')}All in your days</p>`
  }<div class="tf-have" aria-label="In your days">${fit
    .slice(0, 8)
    .map((b) => `<span title="${esc(b.p.name)}">${visualTag(b.p.id, '', true, true)}</span>`)
    .join('')}${fit.length > 8 ? `<i>+${fit.length - 8}</i>` : ''}</div>`;
}

// The card, or nothing once the trip has started.
function tfCardHtml() {
  if (!tfIds().length) return '';
  const key = tfIds().join();
  if (key !== tfWantFor) [tfWant, tfWantFor] = [null, key];
  const dates = rdDates();
  if (dates && dates.today >= dates.first) return '';
  const tiles = tfTiles(),
    good = tiles.every((t) => t.ok);
  // The last worry just went: back to the one calm line.
  if (good && !tfGood) tfOpen = null;
  tfGood = good;
  if (good && !tfOpen)
    return `<section class="tf-card tf-good" aria-label="How the trip feels"><button class="tf-okline" data-action="tf-open" data-id="${tiles[0].key}"><span class="tf-stamp">${icon('check')}</span><b>You've got the essentials</b><span class="tf-mini">${tiles.map((t) => icon(t.ico)).join('')}</span></button></section>`;
  const open =
    tfOpen === 'shut'
      ? null
      : tiles.find((t) => t.key === tfOpen) ||
        // One thing asks at a time: while the four steps above still do, or before there are any
        // dates, the tiles say how it is and wait to be tapped.
        (dates && !psOpenStep() ? tiles.find((t) => !t.ok) : null);
  return `<section class="tf-card${good ? ' tf-good' : ''}" aria-label="How the trip feels"><div class="tf-tiles">${tiles
    .map(
      (t) =>
        `<button class="tf-tile${t.ok ? ' ok' : ''}${t === open ? ' on' : ''}" data-action="tf-open" data-id="${t.key}" aria-pressed="${t === open}"><span class="tf-ico">${icon(t.ok ? 'check' : t.ico)}</span><small>${t.label}</small><b>${esc(t.state)}</b></button>`,
    )
    .join('')}</div>${open ? `<div class="tf-panel">${tfPanel(open)}</div>` : ''}</section>`;
}

function tfRedraw() {
  const y = window.scrollY;
  renderTrip();
  window.scrollTo(0, y);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="tf-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  if (a === 'tf-open') {
    const shown = $('.tf-tile.on')?.dataset.id;
    tfOpen = shown !== id ? id : $('.tf-card.tf-good') ? null : 'shut';
  } else if (a === 'tf-want') {
    tfWant = Math.max(
      1,
      Math.min(tfMaxDays(), (tfWant ?? totalDays() + transferDays()) + Number(b.dataset.dir)),
    );
  } else if (a === 'tf-fit') {
    const split = tfSplit(Number(id));
    if (!split) return;
    const before = { ...S.days };
    S.days = { ...S.days, ...split };
    tfWant = null;
    persist();
    toast(`${totalDays() + transferDays()} days shared out`, {
      label: 'Undo',
      run: () => {
        S.days = before;
        persist();
        tfRedraw();
      },
    });
  } else if (a === 'tf-way') {
    const before = [...S.trip];
    S.trip = [...tfWay().best, ...S.trip.filter((x) => !C[x])];
    persist();
    toast('Shorter way set', {
      label: 'Undo',
      run: () => {
        S.trip = before;
        persist();
        tfRedraw();
      },
    });
  } else if (a === 'tf-add') {
    if (!saved(id)) toggleSave(id, true);
  } else if (a === 'tf-skip') {
    const keys = id.split(' ').map((x) => 'tf-skip-' + x);
    S.checklist = [...new Set([...S.checklist, ...keys])];
    persist();
    toast('Skipped. That is fine.', {
      label: 'Undo',
      run: () => {
        S.checklist = S.checklist.filter((x) => !keys.includes(x));
        persist();
        tfRedraw();
      },
    });
  }
  tfRedraw();
});
