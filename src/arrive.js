// Getting in, made calm. Landing somewhere new and finding the way to the stay is one of the
// most stressful moments of a trip (research in the "Ease traveller worries" thread), so each
// city can carry a short card: its airports and stations, the easy way into town, how long it
// takes and roughly what it costs (local money, and yours), the tap card to get, and a taxi
// note where one is needed. Shown on the city's Practical tab and, on the day you arrive, in
// the trip's Today card. It sits in the city's detail file, so the trip's offline copy keeps it.
//
// Data: data/arrival.json cities{id:{hubs:[{code?, name, kind, ways:[{by, to, line?, min:[a,b],
// cost?:[a,b], easy?, note?, then?}] (then: the next leg of the way above it), url, rough?}],
// card?, watch?}}, attached as c.arrive by build.mjs. rough: true marks a hub written without reading a
// source page; its card says so instead of claiming a check.
// Costs are in the city's own currency, rounded; times in minutes. Rough, not quotes. A way whose
// fare could not be confirmed, or goes stale within weeks, has no cost, and the card says so.

const AR_ICON = {
  train: 'train',
  metro: 'train',
  tram: 'train',
  cable: 'train',
  bus: 'bus',
  taxi: 'taxi',
  car: 'car',
  ferry: 'ship',
  walk: 'route',
};
const AR_WORD = {
  train: 'Train',
  metro: 'Metro',
  tram: 'Tram',
  cable: 'Cable car',
  bus: 'Bus',
  taxi: 'Taxi',
  car: 'Car',
  ferry: 'Ferry',
  walk: 'Walk',
};
const AR_HUB = { air: 'plane', rail: 'train', bus: 'bus', port: 'ship' };

// "15–20 min", "1 h 20", "2–2½ h": the way a person says it.
function arTime([a, b]) {
  const t = (m) =>
    m < 60
      ? `${m}`
      : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`;
  if (b > 60) return a === b ? t(a) : `${a < 60 ? a + ' min' : t(a)}–${t(b)}`;
  return a === b ? `${a} min` : `${a}–${b} min`;
}
// "¥330", "¥970–1,490", "free", plus your own money underneath when it differs.
function arCost(r, cur) {
  if (!r) return { local: '', home: '' };
  if (!r[1]) return { local: 'Free', home: '' };
  return { local: mnRange(r, cur), home: mnHomeRange(r, cur) };
}

function arWay(w, cur, solo) {
  if (solo && w.easy) w = { ...w, easy: false };
  const k = arCost(w.cost, cur),
    word = AR_WORD[w.by] || w.by;
  const label = `${word}${w.line ? ': ' + w.line : ''} to ${w.to}, ${arTime(w.min)}${k.local ? `, ${k.local}` : ''}${w.easy ? ', the easy way' : ''}`;
  return `<li class="ar-way${w.easy ? ' easy' : ''}${w.then ? ' then' : ''}" aria-label="${esc((w.then ? 'Then ' : '') + label)}"><span class="ar-by" title="${esc(word)}">${icon(AR_ICON[w.by] || 'route')}</span><span class="ar-what"><b>${esc(w.line || word)}${w.easy ? `<span class="ar-easy" title="The easy way">${icon('star')}</span>` : ''}</b><span>${icon('arrow')}${esc(w.to)}</span>${w.note ? `<small>${esc(w.note)}</small>` : ''}</span><span class="ar-tc"><span class="ar-time">${icon('clock')}${esc(arTime(w.min))}</span>${k.local ? `<span class="ar-cost"><b>${esc(k.local)}</b>${k.home ? `<small>${esc(k.home)}</small>` : ''}</span>` : ''}</span></li>`;
}

function arHub(h, cur, open) {
  const head = `<span class="ar-stamp" aria-hidden="true">${icon(AR_HUB[h.kind] || 'pin')}${h.code ? `<b>${esc(h.code)}</b>` : ''}</span><span class="ar-hubname">${esc(h.name)}</span>`;
  return `<details class="ar-hub"${open ? ' open' : ''}><summary>${head}${icon('down')}</summary><ul class="ar-ways">${h.ways.map((w) => arWay(w, cur, h.ways.length === 1)).join('')}</ul></details>`;
}

// The whole card. `today` makes it the slimmer version inside the Today card.
function arriveHtml(c, today = false) {
  const a = c.arrive;
  if (!a?.hubs?.length) return '';
  const cur = c.currency,
    hubs = a.hubs.map((h, i) => arHub(h, cur, i === 0)).join(''),
    extras = [
      a.card && `<li>${icon('card')}<span>${esc(a.card)}</span></li>`,
      a.watch && `<li class="ar-watch">${icon('shield')}<span>${esc(a.watch)}</span></li>`,
    ].filter(Boolean),
    links = a.hubs
      .filter((h, i, xs) => xs.findIndex((x) => x.url === h.url) === i)
      .map((h) => external(h.url, esc(h.code || h.name) + ' ↗'))
      .join(' · ');
  // Say only what the card shows: no star key without a star, no "fares" when it is all free.
  const ways = a.hubs.flatMap((h) => (h.ways.length > 1 ? h.ways : [])),
    paid = a.hubs.some((h) => h.ways.some((w) => w.cost?.[1])),
    key = [
      ways.some((w) => w.easy) && `${icon('star')} the easy way`,
      paid && 'rough fares, each',
      paid &&
        a.hubs.some((h) => h.ways.some((w) => !w.cost)) &&
        'no fare where we could not confirm one',
      // Nothing but blanks to show: say why, so a missing price never reads as a free ride.
      !paid &&
        a.hubs.some((h) => h.ways.some((w) => !w.cost)) &&
        'no fares: we could not confirm any',
      // Hubs written without a source page read (rough) never claim a check.
      a.hubs.every((h) => h.rough)
        ? 'a rough guide, not checked yet'
        : `${a.hubs.some((h) => h.rough) ? 'partly ' : ''}checked ${esc(AR_CHECKED)}`,
    ].filter(Boolean);
  if (!key[0].startsWith('<')) key[0] = key[0][0].toUpperCase() + key[0].slice(1);
  const fine = `<p class="ar-fine">${key.join(' · ')}<br>${links}</p>`;
  // The badge and line say what you arrive at: a station-only town shows a train, not a plane.
  const kinds = new Set(a.hubs.map((h) => h.kind)),
    only = kinds.size === 1 ? [...kinds][0] : '',
    badge = AR_HUB[only] || 'plane',
    from =
      only === 'rail' || only === 'bus'
        ? 'From the station to town'
        : only === 'port'
          ? 'From the port to town'
          : only === 'air'
            ? 'From the airport to town'
            : 'From the airport or station to town';
  if (today)
    return `<div class="ar-today">${S.kids === 'baby' ? `<div class="fd-actions">${kdBabyBtn(c, 'Stroller, taxi, sleep', true)}</div>` : ''}${hubs}${extras.length ? `<ul class="ar-tips">${extras.join('')}</ul>` : ''}</div>`;
  return `<section class="arrivecard" id="city-arrive" aria-labelledby="ar-h-${c.id}"><header class="ar-head"><span class="ar-badge" aria-hidden="true">${icon(badge)}</span><div><h3 id="ar-h-${c.id}">Getting in</h3><p>${from}</p></div></header>${hubs}${extras.length ? `<ul class="ar-tips">${extras.join('')}</ul>` : ''}${fine}</section>`;
}
const AR_CHECKED = 'Dec 2026';
