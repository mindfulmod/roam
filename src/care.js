// Pharmacy and doctor: "where do I go if I just feel rotten?" Getting sick is the worry travellers
// name most, yet most of the time it's a cold, a bad stomach or a blister: a pharmacy job. Abroad
// nobody knows what the pharmacy looks like, how much the pharmacist can help, where one is open
// at night, or where to see a doctor without a hospital trip.
//
// - Practical tab (Help and going home): "Pharmacy and doctor" in all 116 countries. A drawn
//   sign to look for (green cross, Germany's red A, or the local word), then tiles: how much the
//   pharmacist helps, where one is open late, where to see a doctor; one country line.
// - Today's help sheet (Feeling unwell): the sign small with the late line, so it's there when
//   it's needed.
//
// Data: data/care.json countries{name:{w, k cross|a|word, p 1-3, n, d, ask?, note?}}; ask is the
// name to ask for paracetamol (Tylenol) there, built in as
// const CARE (small, late only).

const PH = typeof CARE !== 'undefined' ? CARE : { countries: {} };
const phInfo = (c) => (c ? PH.countries[c.country] || null : null);
const PH_HELP = [
  '',
  ['See a doctor first', 'Few medicines without a doctor'],
  ['Helps with small things', 'Colds, tummies, blisters'],
  ['Advises and sells most pills', 'Tell them how you feel'],
];

// The sign to look for, drawn: a green cross, the red A, or the word on a plate. Small (Today's
// help sheet) draws the mark only; the word sits beside it, big enough to read.
const phUnits = (w) =>
  [...w].reduce((n, ch) => n + (/[\u3000-\u9fff\uac00-\ud7af]/.test(ch) ? 1 : 0.62), 0);
function phSign(x, small = false) {
  const big = x.k === 'word',
    u = phUnits(x.w),
    size = big ? Math.max(12, Math.min(20, 64 / u)) : 13,
    fit = u * size > 62 ? ' textLength="62" lengthAdjust="spacingAndGlyphs"' : '';
  const word = small
    ? ''
    : `<text class="ph-word" x="40" y="${big ? 40 + size / 2.6 + 6 : 72}" text-anchor="middle" style="font-size:${size.toFixed(1)}px"${fit}>${esc(x.w)}</text>`;
  const body =
    x.k === 'cross'
      ? `<path class="ph-cross" d="${small ? 'M31 17h18v14h14v18H49v14H31V49H17V31h14Z' : 'M31 12h18v13h13v18H49v13H31V43H18V25h13Z'}"/>${word}`
      : x.k === 'a'
        ? `<path class="ph-a" d="${small ? 'M40 14 21 66h10l4-12h10l4 12h10ZM37.3 45 40 36l2.7 9Z' : 'M40 10 22 58h9l4-11h10l4 11h9ZM37.5 39 40 31l2.5 8Z'}"/>${word}`
        : small
          ? `<path class="ph-mini" d="M33 22h14v11h11v14H47v11H33V47H22V33h11Z"/>`
          : `<path class="ph-mini" d="M37 14h6v5h5v6h-5v5h-6v-5h-5v-6h5Z"/>${word}`;
  return `<svg class="ph-sign${small ? ' ph-small' : ''}" viewBox="0 0 80 80" role="img" aria-label="Pharmacy sign: ${esc(x.w)}"><rect class="ph-plate" x="3" y="3" width="74" height="74" rx="14"/>${body}</svg>`;
}

function phTile(ico, title, note, warn) {
  return `<li class="ph-tile${warn ? ' ph-tw' : ''}">${icon(ico)}<b>${esc(title)}</b><small>${esc(note)}</small></li>`;
}

function careHtml(c) {
  const x = phInfo(c);
  if (!x) return '';
  const [help, helpNote] = PH_HELP[x.p];
  const tiles = [
    phTile('pill', help, helpNote, x.p === 1),
    x.ask && phTile('thermo', 'For fever or pain', `Ask for ${x.ask}`),
    phTile('moon', 'Late or Sunday', x.n),
    phTile('health', 'A doctor', x.d),
  ]
    .filter(Boolean)
    .join('');
  const note = x.note ? `<p class="ph-line">${icon('info')}<span>${esc(x.note)}</span></p>` : '';
  return `<section class="phcard" id="qg-care" aria-labelledby="ph-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('health')}</span><div><h3 id="ph-h-${c.id}">Pharmacy and doctor</h3><p>For small things in ${esc(c.country)}</p></div></header><div class="ph-look">${phSign(x)}<span><small>Look for</small><b lang="und">${esc(x.w)}</b></span></div><ul class="ph-tiles">${tiles}</ul>${note}<p class="mv-fine">Checked ${esc(PH.checked || 'Dec 2026')}</p></section>`;
}

function phFact(c) {
  const x = phInfo(c);
  if (!x) return '';
  return prLines(`Look for “${x.w}”`, PH_HELP[x.p][0]);
}

// Small, for Today's help sheet: the sign and where one is open late.
function phMini(c) {
  const x = phInfo(c);
  if (!x) return '';
  return `<div class="ph-mini-row">${phSign(x, true)}<span><small>Pharmacy: look for</small><b>${esc(x.w)}</b><small>${esc(PH_HELP[x.p][0])} · ${esc(x.n)}</small>${x.ask ? `<small>Fever or pain: ask for ${esc(x.ask)}</small>` : ''}</span></div>`;
}
