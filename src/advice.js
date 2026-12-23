// When the official advice is not to go. Where Canada says to avoid non-essential travel (level 3)
// or all travel (level 4), a person planning meets it before anything they could book: at the top
// of the city's page and of the Hajj and Umrah plans, and as the first row of Ready to go.
//
// Every such country gets the level, its date, a link and the insurance line. A country with
// `alert` in data/guide.json also says why, what to avoid and what to know, in the words of the
// official pages. It says what they say and leaves the choice to the traveller.

const AD_INSURE = 'https://travel.gc.ca/travelling/documents/travel-insurance';
const adDay = (d) =>
  dateGB(new Date(d + 'T12:00:00Z'), { day: 'numeric', month: 'long', year: 'numeric' });
const adOn = (g) => (g?.advisory?.[0] || 0) >= 3;
const adTitle = (country, g) =>
  `Canada’s advice: ${QG.advisory[g.advisory[0]].toLowerCase()} to ${country}`;
// The body: why, what to avoid, what to know, insurance, and the pages themselves.
function adBody(g) {
  const a = g.alert,
    gc = (g.sources || []).find((x) => x.url.includes('travel.gc.ca')),
    row = (ico, html) => `<li>${icon(ico)}<span>${html}</span></li>`;
  return `<ul class="ad-list">${a ? row('info', esc(a.why)) : ''}${a?.avoid ? row('close', `<b>Avoid completely:</b> ${esc(a.avoid)}`) : ''}${(a?.know || []).map(([ico, t]) => row(ico, esc(t))).join('')}${row('shield', `<b>Insurance:</b> many policies don’t pay in a place with this advice. Ask yours, in writing, before you pay for anything. ${external(AD_INSURE, 'About insurance ↗')}`)}</ul>${gc ? external(gc.url, 'Read Canada’s advice ↗', 'btn light small') : ''}<p class="ad-fine">${a ? `Canada’s page was updated ${esc(adDay(a.updated))}. ` : ''}We read it on ${esc(adDay(g.advisory[1]))}. It can change overnight, so look again before you book and before you leave.${a?.also ? ` ${esc(a.also[0])} ${external(a.also[1], a.also[2] + ' ↗')}` : ''}</p>`;
}
// The strip on a city's page (folded) or a journey's (open).
function adHtml(c, open) {
  const g = c?.countryGuide;
  if (!adOn(g) || enHome() === c.country) return '';
  return `<details class="ad-strip" data-keep="advice"${open ? ' open' : ''}><summary>${icon('shield')}<span><b>${esc(adTitle(c.country, g))}</b><small>Read this before you book</small></span>${icon('down')}</summary>${adBody(g)}</details>`;
}
// Ready to go: one row for each such country, before anything to book.
const adReadyRows = () =>
  [...rdCountries()]
    .filter(([n, g]) => adOn(g) && enHome() !== n)
    .map(([n, g]) => {
      // Tied to the advice's date, so newer advice asks to be read again.
      const id = `advice-${n.toLowerCase().replace(/[^a-z]+/g, '-')}-${g.alert?.updated || g.advisory[0]}`;
      return {
        id,
        ico: 'shield',
        title: `Read the advice for ${n}`,
        short: `Canada says ${QG.advisory[g.advisory[0]].toLowerCase()}`,
        due: 500,
        warn: !S.checklist.includes('rd-' + id),
        more: adBody(g),
      };
    });
