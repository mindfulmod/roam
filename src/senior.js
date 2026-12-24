// Lower prices for older travellers, and help at stations (data/senior.json). Only what the
// operator's own page says, and only when older parents are along (S.gentle, src/gentle.js):
// - Place sheet: the over-65 price, or that it is for residents or EU citizens only, so nobody
//   counts on it at the desk.
// - Ready to go: the trip's sights with one, and rail cards where the trip takes a train.
// - Bring: a photo ID on the day of such a sight.
// - Help onto the train, in the "Help at the airport" row.
// It never changes the trip's cost: ages are not known to the app.

const snHost = (url) => new URL(url).hostname.replace(/^www\./, '');
const snLink = (x) => external(x.url, `${esc(snHost(x.url))} ↗`);
// "Over 65: €7.50, not €15", or who alone gets it.
const snWords = (s) =>
  s.who ? `${s.age}: lower price for ${s.who} only` : `${s.age}: ${s.now}, not ${s.was}`;

function snPlaceHtml(p) {
  const s = S.gentle && p?.senior;
  if (!s) return '';
  return `<p class="sn-place">${icon('ticket')}<span><b>${esc(snWords(s))}</b><small>${esc(s.note)} · ${snLink(s)}</small></span></p>`;
}
// A photo ID to show at the desk (src/bring.js).
function snNeedsId(p) {
  return Boolean(S.gentle && p?.senior && !p.senior.who);
}

// Countries where this trip goes from one city to the next by train.
function snRailCountries() {
  return [
    ...new Set(
      S.trip.slice(1).flatMap((id, i) => {
        const [a, b] = [C[S.trip[i]], C[id]];
        return a.country === b.country && !tvDrive(a, b) && tvWord(a, b) === 'train'
          ? [a.country]
          : [];
      }),
    ),
  ];
}

function snReadyRow() {
  if (!S.gentle) return null;
  const seen = new Set(),
    sights = rdDayList()
      .flatMap((d) => d.items || [])
      .map((p) => P[p.id] || p)
      .filter((p) => p.senior && !seen.has(p.id) && seen.add(p.id)),
    lower = sights.filter((p) => !p.senior.who),
    rail = snRailCountries().filter((k) => SENIOR.fares[k]);
  if (!sights.length && !rail.length) return null;
  const short = [
    lower.length && `${lower.length} ${lower.length === 1 ? 'sight' : 'sights'}`,
    rail.length && 'trains',
  ].filter(Boolean);
  const row = (ico, name, words, x) =>
    `<li>${icon(ico)}<span><b>${name}</b><span>${esc(words)}</span><small>${esc(x.note)} · ${snLink(x)}</small></span></li>`;
  return {
    id: 'senior',
    ico: 'ticket',
    title: 'Lower prices for older travellers',
    short: short.length ? `On ${short.join(' and ')}` : 'Who can get them',
    more: `<ul class="sn-list">${sights
      .map((p) =>
        row(
          'ticket',
          `<button class="inline-link" data-action="place" data-id="${esc(p.id)}">${esc(p.name)}</button>`,
          snWords(p.senior),
          p.senior,
        ),
      )
      .join('')}${rail
      .map((k) => row('train', `Trains in ${esc(k)}`, SENIOR.fares[k].title, SENIOR.fares[k]))
      .join(
        '',
      )}</ul><p class="mv-fine">Checked ${esc(SENIOR.checked)}. Not taken off your trip cost.</p>`,
  };
}

// Someone to help with the steps, the bags and the seat, where the trip takes a train.
function snHelpHtml() {
  return snRailCountries()
    .filter((k) => SENIOR.help[k])
    .map((k) => {
      const r = SENIOR.help[k],
        ask = r.tel
          ? `Call <a href="tel:${r.tel.replace(/\s/g, '')}">${esc(r.tel)}</a>`
          : 'Ask on their page';
      return `<p>${icon('train')} <b>Trains in ${esc(k)}</b>: ${esc(r.name)} helps you to your seat${r.free ? ', free' : ''}. ${ask} ${esc(r.when)}.${r.note ? ` ${esc(r.note)}.` : ''} ${snLink(r)}</p>`;
    })
    .join('');
}

// Beside a park pass (src/roads.js).
function snParkHtml(country) {
  const k = S.gentle && SENIOR.parks[country];
  return k ? `<p>${esc(k.text)}. ${snLink(k)}</p>` : '';
}
