// At the beach: the sea is where holidays most often turn to harm, and most of it is avoidable.
// Rip currents drown more beach visitors than anything else; flags differ by country (between the
// red and yellow flags in Australia and the UK, coloured flags most elsewhere); lifeguards are
// rare away from town beaches; some places ban common sunscreens. Pictures say it faster.
//
// - Practical tab (Out and about): "At the beach" (id qg-beach), only in cities with beaches among
//   their places. The beaches as photo chips, the flags drawn with what each means, a rip current
//   drawn with "float, then swim sideways", when lifeguards are on, one local note and the
//   sunscreen rule. Lake and river beaches skip the flags and rips.
// - Today: a day with a beach on it gets one line: swim by the lifeguards, read the flag.
// - Pack for this trip: mineral sunscreen where the common kind is banned.
//
// Data: data/beach.json countries{name:{flags between|colour, guard, note?, reef?}},
// cities{id:{lake?, reef?}}; built in as const BEACH.

const BC = typeof BEACH !== 'undefined' ? BEACH : { countries: {}, cities: {}, sources: [] };
const BC_CHECKED = 'Dec 2026';
const BC_NAME = /beach|playa|praia|plage|spiaggia|plaj/i;
// A place that is a beach to swim at: its name says beach and it is a nature place, not a
// history site such as Omaha Beach.
function bcIsBeach(p) {
  return Boolean(
    p &&
      BC_NAME.test(p.name) &&
      !BC.noswim?.includes(p.id) &&
      (p.experienceTypes || []).some((t) => t === 'Nature' || t === 'Adventure'),
  );
}
function bcBeaches(c) {
  return (c.items || []).filter(bcIsBeach);
}
function bcInfo(c) {
  const x = c && BC.countries[c.country];
  return x ? { ...x, ...(BC.cities[c.id] || {}) } : null;
}

const bcSvg = (body, label = '') =>
  `<svg class="bc-pic" viewBox="0 0 48 48" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'} focusable="false">${body}</svg>`;
// A flag on a pole, in its colours: one colour, or red over yellow.
const bcFlag = (fill, label) =>
  bcSvg(
    `<path d="M12 6v38"/>${
      fill === 'ry'
        ? '<path d="M12 8h24v8H12z" class="bc-red"/><path d="M12 16h24v8H12z" class="bc-yel"/>'
        : `<path d="M12 8h24v16H12z" class="bc-${fill}"/>`
    }`,
    label,
  );
const BC_FLAGS = {
  between: [
    ['ry', 'Swim between these', 'Lifeguards watch here'],
    ['red', 'No swimming', ''],
  ],
  colour: [
    ['grn', 'Calm', ''],
    ['yel', 'Take care', ''],
    ['red', 'No swimming', ''],
    ['pur', 'Jellyfish or stingers', ''],
  ],
};
// A rip from above: the beach, waves either side, the channel pulling out, and the way across.
const BC_RIP = bcSvg(
  '<path d="M4 40h40" class="bc-sand"/><path d="M4 30c4-3 8-3 12 0M32 30c4-3 8-3 12 0M4 20c4-3 8-3 12 0M32 20c4-3 8-3 12 0"/><path d="M24 36V8m-5 5 5-5 5 5" class="bc-red"/><path d="M26 16h12m-4-4 4 4-4 4" class="bc-acc"/>',
);

function beachHtml(c) {
  const x = bcInfo(c),
    spots = bcBeaches(c);
  if (!x || !spots.length) return '';
  const chips = spots
    .slice(0, 4)
    .map(
      (p) =>
        `<button type="button" class="bc-spot" data-action="place" data-id="${p.id}">${photoTag(p.id, '', true, true)}<span>${esc(p.name)}</span></button>`,
    )
    .join('');
  const flags = x.lake
    ? ''
    : `<h4 class="mv-sub">The flags</h4><ul class="bc-flags">${BC_FLAGS[x.flags]
        .map(
          ([f, t, n]) =>
            `<li>${bcFlag(f)}<span><b>${esc(t)}</b>${n ? `<small>${esc(n)}</small>` : ''}</span></li>`,
        )
        .join('')}</ul>`;
  const rip = x.lake
    ? ''
    : `<div class="bc-rip">${BC_RIP}<span><b>Pulled out to sea?</b><small>Float and breathe. Then swim sideways, along the beach, and wave for help.</small></span></div>`;
  const lines = [
    [
      'eye',
      x.lake
        ? 'Swim where locals do, near people'
        : `Lifeguards: ${x.guard.replace(/^./, (s) => s.toLowerCase())}`,
    ],
    x.note && ['info', x.note],
    x.reef && ['sun', x.reef],
  ]
    .filter(Boolean)
    .map(([ico, t]) => `<p class="bc-line">${icon(ico)}<span>${esc(t)}</span></p>`)
    .join('');
  return `<section class="bccard" id="qg-beach" aria-labelledby="bc-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('wave')}</span><div><h3 id="bc-h-${c.id}">At the beach</h3><p>Read the flag, know the rip</p></div></header><div class="bc-spots">${chips}</div>${flags}${rip}${lines}<p class="mv-fine">${[`Checked ${esc(BC_CHECKED)}`, ...(BC.sources || []).map(([t, u]) => external(u, esc(t.split(':')[0]) + ' ↗'))].join(' · ')}</p></section>`;
}

function bcFact(c) {
  const x = bcInfo(c);
  if (!x || !bcBeaches(c).length) return '';
  return prLines(
    `${bcBeaches(c).length} beach${bcBeaches(c).length > 1 ? 'es' : ''}`,
    x.lake
      ? 'Calm water'
      : x.flags === 'between'
        ? 'Swim between the flags'
        : 'Read the flag first',
  );
}

// Today: a beach among today's stops.
function bcTodayHtml(c, d) {
  const x = bcInfo(c),
    look = (d?.items || []).find((p) => BC.noswim?.includes(p.id));
  // A beach to look at, never to swim at: only its warning.
  if (look && x?.note)
    return `<button type="button" class="bc-today" data-action="place" data-id="${look.id}">${icon('wave')}<span><b>No swimming, stay well back</b><small>${esc(x.note)}</small></span>${icon('arrow')}</button>`;
  const spot = (d?.items || []).find(bcIsBeach);
  if (!x || !spot || x.lake) return '';
  const say =
    x.flags === 'between'
      ? 'Swim between the red and yellow flags'
      : 'Read the flag; swim near the lifeguards';
  return `<button type="button" class="bc-today" data-action="qg-jump" data-id="${c.id}" data-key="beach" aria-label="${esc(spot.name)} today: ${esc(say)}">${icon('wave')}<span><b>${esc(spot.name)}</b><small>${esc(say)}</small></span>${icon('arrow')}</button>`;
}

// Pack for this trip: mineral sunscreen where the common kind is banned, for a trip with beaches.
function bcPackRow() {
  const where = [...new Set(S.trip)]
    .map((id) => C[id])
    .filter((c) => c && bcInfo(c)?.reef && c.items && bcBeaches(c).length)
    .map((c) => c.name);
  return where.length
    ? { id: 'reefsun', ico: 'sun', title: 'Mineral (reef-safe) sunscreen', why: where }
    : null;
}
