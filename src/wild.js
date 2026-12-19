// Animals around: a bison on the road, a monkey eyeing your sunglasses, a deer that bows then
// bites. Meeting wild animals is half the joy of a place and a real worry: how close is too close,
// can I feed it, what about my food? Parks set distances in law; most visitors never hear them.
//
// - Practical tab (Out and about): "Animals around" in 39 cities with animals you will meet. One
//   row per animal: a drawing, the distance to keep where there is a set one, one short do.
// - Pack for this trip: bear spray in grizzly country, to buy there (it can't go on a plane).
//
// Data: data/wild.json cities{id: [[kind, gap, line]]}, spray [ids], built in as const WILD.

const WD = typeof WILD !== 'undefined' ? WILD : { cities: {}, spray: [] };
const wdList = (c) => (c ? WD.cities[c.id] || [] : []);

const wdSvg = (body) =>
  `<svg class="wd-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
// [name, drawing]
const WD_KIND = {
  bear: [
    'Bears',
    wdSvg(
      '<path d="M8 34c0-8 6-14 14-14h8c5 0 8 3 9 7l3 1c2 1 2 4 0 5l-4 1v4H8z"/><circle cx="34" cy="20" r="3" class="wd-acc"/><path d="M14 38v4M24 38v4M32 38v4"/>',
    ),
  ],
  bison: [
    'Bison',
    wdSvg(
      '<path d="M6 36V26c0-7 6-12 14-12 4 0 6 2 8 4h6c4 0 7 3 7 7v5l-4 2-2-4h-3v8"/><path d="M6 36h28M12 36v6M30 36v6"/><path d="M36 18c2-2 4-2 5 0" class="wd-acc"/>',
    ),
  ],
  elk: [
    'Elk and deer',
    wdSvg(
      '<path d="M10 40V28c0-4 3-6 7-6h12l5-6 4 2-3 8v14"/><path d="M14 40v-6M32 40v-6"/><path d="M34 16l-4-8M34 16l2-9M30 8l-4 1M36 7l4-2" class="wd-acc"/>',
    ),
  ],
  moose: [
    'Moose',
    wdSvg(
      '<path d="M8 40V27c0-4 3-6 7-6h12l6 3 5 6-2 3-6-2v9"/><path d="M13 40v-6M30 40v-6"/><path d="M30 20c-3-6 0-10 4-10 0 4 3 6 6 6 0 3-3 5-6 5" class="wd-acc"/>',
    ),
  ],
  monkey: [
    'Monkeys',
    wdSvg(
      '<circle cx="24" cy="18" r="9"/><circle cx="13" cy="18" r="3"/><circle cx="35" cy="18" r="3"/><path d="M20 21c2 2 6 2 8 0" class="wd-acc"/><path d="M16 27c-4 4-4 10 0 14h16c4-4 4-10 0-14"/><path d="M38 34c4 0 6 3 4 6" class="wd-acc"/>',
    ),
  ],
  deer: [
    'Deer',
    wdSvg(
      '<path d="M12 40V28c0-4 3-6 7-6h10l4-6 4 2-2 8v14"/><path d="M16 40v-6M31 40v-6"/><circle cx="21" cy="29" r="1.5" class="wd-acc"/><circle cx="26" cy="31" r="1.5" class="wd-acc"/><path d="M34 15l-2-5M36 16l3-4" class="wd-acc"/>',
    ),
  ],
  croc: [
    'Crocodiles',
    wdSvg(
      '<path d="M4 28c6-4 14-6 22-6h10l8 3-6 2H26c-8 0-14 3-22 3z"/><path d="M30 25l1 2M34 25l1 2" class="wd-acc"/><path d="M4 36c4 2 8 2 12 0s8-2 12 0 8 2 12 0" class="wd-acc"/>',
    ),
  ],
  lizard: [
    'Komodo dragons',
    wdSvg(
      '<path d="M6 30c4-6 10-8 18-8h8l8 4-8 2h-8c-6 0-10 4-16 4z"/><path d="M14 30l-3 6M24 28l2 7M18 24l-2-5M28 22l2-5"/><path d="M40 26l4 1" class="wd-acc"/>',
    ),
  ],
  seal: [
    'Seals and sea lions',
    wdSvg(
      '<path d="M8 38c2-10 8-16 14-18 2-6 8-8 12-6 2 2 2 5 0 7l-4 1c0 6-2 12-6 16z"/><circle cx="32" cy="16" r="1.5" class="wd-acc"/><path d="M6 40h36" class="wd-acc"/>',
    ),
  ],
  turtle: [
    'Turtles and monk seals',
    wdSvg(
      '<path d="M10 30c0-8 6-14 14-14s14 6 14 14z"/><path d="M38 28l5-2c2 0 2 3 0 4l-5 1"/><path d="M14 30l-4 6M30 30l4 6"/><path d="M18 22l6 6 6-6M24 28v2" class="wd-acc"/>',
    ),
  ],
  squirrel: [
    'Squirrels',
    wdSvg(
      '<path d="M20 40c-6 0-8-4-8-8 0-6 6-8 6-14 0-4 3-7 7-7 3 0 5 2 5 5l3 2-3 2v6c0 6-4 14-10 14z"/><path d="M12 32c-6-2-8-10-4-16 4 4 6 8 6 12" class="wd-acc"/>',
    ),
  ],
  elephant: [
    'Elephants',
    wdSvg(
      '<path d="M8 40V24c0-6 5-10 12-10h8c6 0 10 4 10 10v6c0 3 2 5 4 5"/><path d="M14 40v-6M28 40v-6"/><path d="M18 16c-4 2-4 10 2 10" class="wd-acc"/>',
    ),
  ],
  jeep: [
    'On safari',
    wdSvg(
      '<path d="M4 32v-8l6-6h20l6 6h6v8z"/><path d="M12 18v6M24 18v6"/><circle cx="13" cy="33" r="4" class="wd-acc"/><circle cx="35" cy="33" r="4" class="wd-acc"/>',
    ),
  ],
};

function wildHtml(c) {
  const list = wdList(c);
  if (!list.length) return '';
  const rows = list
    .map(([kind, gap, line]) => {
      const [name, pic] = WD_KIND[kind];
      return `<li class="wd-row">${pic}<span class="wd-say"><b>${esc(name)}</b><small>${esc(line)}</small></span>${gap ? `<span class="wd-gap" aria-label="Keep ${esc(gap)} away"><b>${esc(gap)}</b><small>away</small></span>` : ''}</li>`;
    })
    .join('');
  const spray = WD.spray?.includes(c.id)
    ? `<p class="wd-line">${icon('bag')}<span>Bear spray can’t fly: buy or rent it here.</span></p>`
    : '';
  return `<section class="wdcard" id="qg-wild" aria-labelledby="wd-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('paw')}</span><div><h3 id="wd-h-${c.id}">Animals around</h3><p>Enjoy them from a little way off</p></div></header><ul class="wd-rows">${rows}</ul><p class="wd-line">${icon('ban')}<span>${list.some(([, , l]) => /^Feed only/.test(l)) ? 'Back away if they come at you.' : 'Never feed them. Back away if they come at you.'}</span></p>${spray}<p class="mv-fine">Checked ${esc(WD.checked || 'Dec 2026')} · park rules</p></section>`;
}

function wdFact(c) {
  const list = wdList(c);
  if (!list.length) return '';
  const [kind, gap] = list[0];
  return prLines(WD_KIND[kind][0], gap ? `${gap} away` : '');
}

// Pack for this trip: bear spray in grizzly country, bought there.
function wdPackRows() {
  const stops = typeof pkStops === 'function' ? pkStops() : [];
  const where = stops.filter((s) => WD.spray?.includes(s.c.id)).map((s) => s.c.name);
  if (!where.length) return [];
  return [{ id: 'bearspray', ico: 'paw', title: 'Bear spray, bought there', why: where }];
}
