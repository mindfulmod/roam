// Step-free: can a wheelchair, a walker or a stroller get in? For travellers who use a chair or
// can't do steps, the first question about any sight is the way in. We only show what a source
// says (OpenStreetMap's wheelchair tag, else Wikidata), never a guess, and always say so.
//
// - Place sheet: one line (wcPlaceHtml): step-free / partly / steps at the way in, an accessible
//   toilet when on record, the mapper's own note, and where it comes from.
// - Easy on the legs card (src/legs.js): "Step-free way in" and "Steps at the way in" folds of
//   the city's sights (wcLegsHtml).
// - Day plan (06-trip.js): with "Go easy on my legs" on, each stop with a record wears a small
//   mark (wcStopPill), so a day with steps shows before you set out.
//
// Data: data/access.json places{id: [level 0-2, toilet 0|1, note, source]} as p.step (MORE_ITEM),
// fetched by scripts/fetch-access.mjs. source "n123"/"w123"/"r123" is an OpenStreetMap object,
// "wd:Q123" a Wikidata item.

const WC_WORDS = ['Steps at the way in', 'Partly step-free', 'Step-free way in'];
const WC_SHORT = ['Steps', 'Partly step-free', 'Step-free'];

function wcSource(src) {
  if (!src) return '';
  if (src.startsWith('wd:'))
    return external(`https://www.wikidata.org/wiki/${src.slice(3)}`, 'Wikidata ↗');
  const kind = { n: 'node', w: 'way', r: 'relation' }[src[0]];
  return kind
    ? external(`https://www.openstreetmap.org/${kind}/${src.slice(1)}`, 'OpenStreetMap ↗')
    : '';
}

// Place sheet: one calm line, only when a source says something.
function wcPlaceHtml(p) {
  const s = p?.step;
  if (!s) return '';
  const [level, toilet, note, src] = s;
  return `<div class="wc-place wc-l${level}"><span class="wc-ico" aria-hidden="true">${icon(level ? 'wheel' : 'stairs')}</span><span><b>${WC_WORDS[level]}</b>${note ? `<small>${esc(note)}</small>` : ''}${toilet ? `<small class="wc-loo">${icon('check')}Accessible toilet</small>` : ''}<small class="wc-src">Mapped on ${wcSource(src) || 'OpenStreetMap'} · call ahead to be sure</small></span></div>`;
}

// The city's sights that have a record, by level.
function wcPlaces(c) {
  return c.items
    .map((x) => P[x.id])
    .filter((p) => p?.step)
    .sort((a, b) => (a.priority || 9) - (b.priority || 9));
}

function wcRow(p) {
  const [level, toilet, note] = p.step;
  return `<li><button type="button" class="ez-row wc-row wc-l${level}" data-action="place" data-id="${p.id}"><span class="ez-pic">${photoTag(p.id, '', true, true)}</span><span class="ez-words"><b>${esc(p.name)}</b><small>${note ? esc(note) : WC_SHORT[level]}</small>${toilet ? `<small class="wc-loo">${icon('check')}Accessible toilet</small>` : ''}</span></button></li>`;
}

// Easy on the legs card: folds of the city's sights by their way in.
function wcLegsHtml(c) {
  const all = wcPlaces(c);
  if (!all.length) return '';
  const free = all.filter((p) => p.step[0] === 2),
    part = all.filter((p) => p.step[0] === 1),
    steps = all.filter((p) => p.step[0] === 0);
  const fold = (list, ic, title) =>
    list.length
      ? `<details class="help-fold ez-fold wc-fold"><summary>${icon(ic)}<span>${title} (${list.length})</span>${icon('down')}</summary><ul class="ez-rows">${list.map(wcRow).join('')}</ul></details>`
      : '';
  return `<h4 class="mv-sub">Getting in with a chair</h4>${fold(free, 'wheel', 'Step-free way in')}${fold(part, 'wheel', 'Partly step-free')}${fold(steps, 'stairs', 'Steps at the way in')}<p class="wc-fine">From mappers on OpenStreetMap and Wikidata. Sights not listed have no record yet.</p>`;
}

// Day plan stop: a small mark when going easy and the stop has a record.
function wcStopPill(p) {
  const s = P[p.id]?.step || p.step;
  if (!s || !ezEasy()) return '';
  return `<span class="pill wc-pill wc-l${s[0]}">${icon(s[0] ? 'wheel' : 'stairs')}${WC_SHORT[s[0]]}${s[1] ? ' · toilet' : ''}</span>`;
}
