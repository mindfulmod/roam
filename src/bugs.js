// Bites and bugs: a quiet worry before many trips (will I get eaten alive, is it dengue season,
// do I need malaria tablets, what about the monkeys?) and a real one during them. Most of it is
// known ahead and fixed with a few habits: repellent at the right hours, long sleeves at dusk, a
// tick check after a hike, hands off dogs and monkeys, a look at the bed.
//
// - Practical tab (Out and about): the "Bites and bugs" card (id qg-bugs). Drawn tiles for what
//   bites here (mosquitoes, ticks, animals, sea stingers, bed bugs), the mosquito months as twelve
//   small bars from the city's usual weather, malaria and where, the repellent that works, one
//   local note, and the country's health page.
// - Ready to go: "Bites and bugs" when the trip has dengue, malaria, ticks or rabies (malaria
//   comes due six weeks ahead, for the travel clinic).
// - Pack for this trip: repellent, long sleeves for dusk, a tick remover.
// - Today: in mosquito months, one line on when to put repellent on.
//
// Data: data/bugs.json countries{name:{mos 0-3 (2 dengue, 3 malaria the main risk), malaria?, tick?, rabies?, sea?, note?}}, built in
// as const BUGS (small, so the trip's list works before city details load). Kept in step with each
// country's health line in guide.json. Mosquito months come from c.climate (NASA POWER).

const BB = typeof BUGS !== 'undefined' ? BUGS : { countries: {} };
const BB_CHECKED = 'Dec 2026';
const bbInfo = (c) => (c ? BB.countries[c.country] : null);

const bbSvg = (body) =>
  `<svg class="bb-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const BB_PICS = {
  // A mosquito from the side: body, wings, long legs, the needle.
  mos: bbSvg(
    '<path d="M14 26c5-1 13-1 20 2"/><path d="M34 28c3 1 5 3 6 6" class="bb-acc"/><path d="M20 26c-3-7-1-14 4-16M26 26c1-7 5-12 11-12" class="bb-acc"/><path d="M14 26 6 22M18 27l-5 13M24 27l-1 13M30 28l4 12"/>',
  ),
  tick: bbSvg(
    '<ellipse cx="24" cy="27" rx="9" ry="11"/><circle cx="24" cy="13" r="3.5" class="bb-acc"/><path d="M15 22 7 17M15 28H6M15 33l-7 5M33 22l8-5M33 28h9M33 33l7 5"/>',
  ),
  // A dog's head with a no line: hands off.
  paw: bbSvg(
    '<circle cx="24" cy="30" r="8"/><circle cx="14" cy="18" r="3.5"/><circle cx="21" cy="12" r="3.5"/><circle cx="29" cy="12" r="3.5"/><circle cx="35" cy="18" r="3.5"/><path d="M8 40 40 8" class="bb-acc"/>',
  ),
  jelly: bbSvg(
    '<path d="M10 22a14 12 0 0 1 28 0z"/><path d="M14 22c0 6 3 8 1 14M20 22c0 7 3 10 0 18M28 22c0 7-3 10 0 18M34 22c0 6-3 8-1 14" class="bb-acc"/>',
  ),
  bed: bbSvg(
    '<path d="M6 34V14M6 26h36v8M42 34v-8"/><rect x="10" y="20" width="9" height="6" rx="3"/><circle cx="33" cy="16" r="6" class="bb-acc"/><path d="m37.5 20.5 4.5 4.5" class="bb-acc"/>',
  ),
};
const BB_MOS = [
  ['Hardly any', 'Mosquitoes are rare'],
  ['Summer biters', 'Repellent at dusk'],
  ['Dengue: cover up', 'They bite by day'],
  ['Malaria mosquitoes', 'Cover up at dusk'],
];
// Repellent that works (CDC, Health Canada): one of these, on top of sunscreen.
const BB_SPRAY = 'Repellent with DEET 20–50% or icaridin 20%, over sunscreen';
const BB_MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

// Each month 0 none, 1 about, 2 at their worst: warm enough for mosquitoes to fly, and wet.
function bbMonths(c) {
  const x = bbInfo(c),
    w = c?.climate;
  if (!x || !x.mos || !w) return null;
  return w.hi.map((hi, m) => {
    const mean = (hi + w.lo[m]) / 2;
    if (mean < 13) return 0;
    return mean >= 20 && w.wet[m] >= 8 ? 2 : 1;
  });
}
const bbNowMonth = () => budgetMonth() || new Date().getMonth() + 1;

function bbStrip(c) {
  const ms = bbMonths(c);
  if (!ms) return '';
  const now = bbNowMonth() - 1;
  const say = ['few', 'some', 'many'];
  return `<div class="bb-months" role="img" aria-label="Mosquitoes by month: ${ms.map((v, i) => `${MONTHS[i]} ${say[v]}`).join(', ')}">${ms
    .map(
      (v, i) =>
        `<span class="bb-m bb-m${v}${i === now ? ' bb-now' : ''}"><i></i><small>${BB_MONTHS[i]}</small></span>`,
    )
    .join('')}</div>`;
}

function bbTile(pic, title, note) {
  return `<li class="bb-tile">${BB_PICS[pic]}<b>${esc(title)}</b>${note ? `<small>${esc(note)}</small>` : ''}</li>`;
}

function bugsHtml(c) {
  const x = bbInfo(c);
  if (!x) return '';
  const tiles = [bbTile('mos', ...BB_MOS[x.mos])];
  if (x.sea) tiles.push(bbTile('jelly', 'Sea stingers', 'Swim where the signs say'));
  if (x.tick) tiles.push(bbTile('tick', 'Ticks in woods', 'Check after a hike'));
  if (x.rabies) tiles.push(bbTile('paw', 'No petting', 'Dogs, cats, monkeys'));
  tiles.push(bbTile('bed', 'Check the bed', 'Bag off the floor'));
  const malaria = x.malaria
    ? `<p class="bb-line bb-warn">${icon('pill')}<span><b>Malaria:</b> ${esc(x.malaria)}. ${lmLeft() !== null && lmLeft() < 42 ? 'Ask a travel clinic about tablets now.' : 'Ask a travel clinic about tablets, 6 weeks before.'}</span></p>`
    : '';
  const bite = x.rabies
    ? `<p class="bb-line">${icon('health')}<span>Bitten or scratched? Wash with soap 15 minutes, then a clinic the same day.</span></p>`
    : '';
  const src = c.entry?.src;
  return `<section class="bbcard" id="qg-bugs" aria-labelledby="bb-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('shield')}</span><div><h3 id="bb-h-${c.id}">Bites and bugs</h3><p>What bites here, and when</p></div></header><ul class="bb-tiles">${tiles.join('')}</ul>${x.mos ? `<h4 class="mv-sub">Mosquito months</h4>${bbStrip(c)}` : ''}${malaria}${x.mos >= 1 ? `<p class="bb-line">${icon('drop')}<span>${esc(BB_SPRAY)}</span></p>` : ''}${bite}${x.note ? `<p class="bb-line">${icon('info')}<span>${esc(x.note)}</span></p>` : ''}<p class="mv-fine">${[`Checked ${esc(BB_CHECKED)}`, 'months from usual weather', src && external(src + '#health', 'Health, travel.gc.ca ↗'), external('https://wwwnc.cdc.gov/travel/page/avoid-bug-bites', 'CDC ↗')].filter(Boolean).join(' · ')}</p></section>`;
}

// The Practical tile's lines: the mosquito level, and the next thing to know.
function bbFact(c) {
  const x = bbInfo(c);
  if (!x) return '';
  return prLines(
    BB_MOS[x.mos][0],
    x.tick ? 'Ticks in woods' : x.rabies ? 'No petting animals' : x.sea ? 'Sea stingers' : '',
  );
}

// --------------------------------------------------------------------------- The trip
// Trip cities with something to know: dengue or malaria, ticks, rabies, or biters this month.
function bbTrip() {
  return [...new Set(S.trip)]
    .map((id) => C[id])
    .filter((c) => {
      const x = bbInfo(c);
      return x && (x.mos >= 2 || x.tick || x.rabies);
    });
}

// With a Travel clinic row beside it (`clinic`), malaria is said there: this row is the repellent.
function bbReadyRow(clinic = false) {
  const all = bbTrip();
  if (!all.length) return null;
  const mal = all.filter((c) => bbInfo(c).malaria),
    names = (cs) =>
      `${listNames(cs.slice(0, 2).map((c) => c.name))}${cs.length > 2 ? ` +${cs.length - 2}` : ''}`;
  const bites = all.some((c) => bbInfo(c).mos >= 2 || bbInfo(c).tick || bbInfo(c).rabies);
  const short =
    mal.length && !(clinic && bites)
      ? `Malaria in parts of ${names([...new Map(mal.map((c) => [c.country, c])).values()].map((c) => ({ name: c.country })))}: ask a clinic`
      : all.some((c) => bbInfo(c).mos >= 2)
        ? `Repellent for ${names(all.filter((c) => bbInfo(c).mos >= 2))}`
        : all.some((c) => bbInfo(c).tick)
          ? 'Tick check after hikes'
          : 'Hands off dogs and monkeys';
  // Cities with the same advice share one line.
  const same = new Map();
  for (const c of all) {
    const x = bbInfo(c),
      say = [
        BB_MOS[x.mos][0],
        x.malaria && `malaria: ${x.malaria.replace(/^./, (s) => s.toLowerCase())}`,
        x.tick && 'ticks',
        x.rabies && 'no petting',
      ]
        .filter(Boolean)
        .join(' · ');
    same.set(say, [...(same.get(say) || []), c]);
  }
  const more = `<ul class="ez-rows bb-ready">${[...same]
    .map(
      ([say, cs]) =>
        `<li><span class="sl-rc"><b>${esc(listNames(cs.map((c) => c.name)))}</b><small>${esc(say)}</small></span><button class="inline-link" data-action="qg-jump" data-id="${cs[0].id}" data-key="bugs">Bites and bugs</button></li>`,
    )
    .join('')}</ul>`;
  return {
    id: 'bugs',
    ico: 'shield',
    title: 'Bites and bugs',
    short,
    more,
    due: mal.length && !clinic ? 42 : 7,
  };
}

// Pack for this trip: repellent, long sleeves where malaria is, a tick remover.
function bbPackRows() {
  const all = [...new Set(S.trip)].map((id) => C[id]).filter((c) => bbInfo(c));
  const where = (f) => all.filter(f).map((c) => c.name);
  const rows = [];
  const spray = where((c) => bbInfo(c).mos >= 2);
  if (spray.length)
    rows.push({
      id: 'repel',
      ico: 'drop',
      title: 'Insect repellent (DEET or icaridin)',
      why: spray,
    });
  const mal = where((c) => bbInfo(c).malaria);
  if (mal.length)
    rows.push({ id: 'sleeves', ico: 'shirt', title: 'Light long sleeves for dusk', why: mal });
  const tick = where((c) => bbInfo(c).tick);
  if (tick.length) rows.push({ id: 'tickcard', ico: 'shield', title: 'A tick remover', why: tick });
  return rows.map((r) => (r.why.length >= all.length ? { ...r, why: [] } : r));
}

// Today: in mosquito months where they carry something, when to put repellent on.
function bbTodayHtml(c, date) {
  const x = bbInfo(c),
    ms = bbMonths(c);
  if (!x || !ms) return '';
  const m = Number(date.slice(5, 7)) - 1;
  if (!ms[m] || (x.mos < 2 && ms[m] < 2)) return '';
  const say =
    x.mos === 2
      ? 'Repellent on now: dengue mosquitoes bite by day'
      : x.mos === 3
        ? 'Repellent and sleeves from dusk'
        : 'Repellent before dusk: mosquitoes are out';
  return `<button type="button" class="bb-today" data-action="qg-jump" data-id="${c.id}" data-key="bugs" aria-label="Bites and bugs in ${esc(c.name)}: ${esc(say)}">${BB_PICS.mos}<span><b>Mosquitoes</b><small>${esc(say)}</small></span>${icon('arrow')}</button>`;
}
function bbTodayNow(c) {
  const h = new Date().getHours(),
    x = bbInfo(c);
  return x?.mos === 2 ? h < 11 : h >= 16 && h < 20;
}
