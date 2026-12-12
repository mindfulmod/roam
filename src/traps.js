// Tricks at the sight. The worry about being scammed is sharpest at the famous places: the fake
// ticket site the week before, the "it's closed today" man at the gate, the rose pushed into a
// hand at the fountain. A city-wide list (After dark's "Tricks to know") is easy to forget by the
// time you stand there, so each busy sight carries its own one or two tricks, said where they
// happen, with what to do, calmly.
//
// - Place sheet: a stamped "Heads-up here" block (tpPlaceHtml), and the real ticket site where
//   lookalike sites are common.
// - Today: one morning line naming today's stop with a trick (tpTodayHtml); taps open the place.
// - Book step (src/bookwhen.js): "Real sites only" for the trip's places with fake ticket sellers.
// - After dark card (src/safe.js): "At the sights" photo chips for the city's places.
//
// Data: data/traps.json places {id: {w: [[kind, what happens, what to do]] (1-2), real?: url}},
// attached by build.mjs as p.trap. Kinds below. Checked against Wikivoyage, Canada's travel
// advice, official ticket pages and news of local rules (Spanish Steps, Gion lanes).

const TP_KIND = {
  tix: ['receipt', 'Fake ticket sellers'],
  photo: ['camera', 'Photo, then a fee'],
  gift: ['hand', 'A “gift”, then a fee'],
  shut: ['ban', '“It’s closed”'],
  guide: ['friends', 'Unasked guides'],
  ride: ['taxi', 'Ride prices'],
  pocket: ['bag', 'Pickpockets'],
  shop: ['coin', 'Tourist prices'],
  talk: ['chat', 'Too friendly'],
  swap: ['wallet', 'Money swap'],
  paw: ['paw', 'Animals'],
  car: ['car', 'Car break-ins'],
  rule: ['sign', 'Local rule'],
};
// "colosseo.it" from the real ticket page's address.
const tpHost = (url) => {
  try {
    return new URL(url).hostname.replace(/^(www|tickets?|ticketing)\./, '');
  } catch {
    return '';
  }
};
const tpRealLink = (url, cls = 'tp-real') =>
  external(url, `${icon('check')}<span>Real tickets: <b>${esc(tpHost(url))}</b></span>`, cls);

// Place sheet: one stamped block with each trick and what to do.
function tpPlaceHtml(p) {
  const t = p?.trap;
  if (!t) return '';
  return `<section class="tp-place" aria-label="Heads-up here"><p class="tp-h">${icon('shield')}Heads-up here</p><ul>${t.w
    .map(([k, what, todo]) => {
      const [ico, word] = TP_KIND[k] || TP_KIND.rule;
      return `<li class="tp-${k}"><span class="tp-ico" aria-hidden="true">${icon(ico)}</span><span><small>${esc(word)}</small><b>${esc(what)}</b><span class="tp-do">${icon('check')}${esc(todo)}</span></span></li>`;
    })
    .join('')}</ul>${t.real ? tpRealLink(t.real) : ''}</section>`;
}

// Today: the first stop with a trick, one line, opens the place. Others ride along as "+N".
function tpTodayHtml(here, d) {
  if (d?.to) return '';
  const list = (d?.items || []).map((p) => P[p.id] || p).filter((p) => p?.trap);
  if (!list.length) return '';
  const p = list[0],
    [k, what] = p.trap.w[0],
    word = (TP_KIND[k] || TP_KIND.rule)[1];
  return `<button type="button" class="rd-line tp-today" data-action="place" data-id="${esc(p.id)}">${icon('shield')}<span><b>${esc(p.name)}</b>: ${esc(word.toLowerCase())}${list.length > 1 ? ` <small>+${list.length - 1} more</small>` : ''}</span><span class="sr-only">. ${esc(what)}</span></button>`;
}

// Book step: the trip's places where lookalike ticket sites are common, each with the real one.
function tpRealHtml(places) {
  const seen = new Set(),
    list = [];
  for (const x of places || []) {
    const p = P[x.id] || x;
    if (p?.trap?.real && !seen.has(p.id)) seen.add(p.id) && list.push(p);
  }
  if (!list.length) return '';
  return `<p class="bw-h tp-bh">${icon('shield')}Buy from the real site</p><ul class="tp-reals">${list
    .map(
      (p) =>
        `<li>${photoTag(p.id, 'tp-pic', true, true)}<span><b>${esc(p.name)}</b>${tpRealLink(p.trap.real, 'tp-real tp-real-s')}</span></li>`,
    )
    .join('')}</ul>`;
}

// After dark card: the city's sights with their own heads-up, as small photo chips.
function tpSightsHtml(c) {
  const list = (c?.items || []).filter((p) => p.trap);
  if (!list.length) return '';
  return `<h4 class="mv-sub">At the sights</h4><div class="tp-chips">${list
    .slice(0, 6)
    .map(
      (p) =>
        `<button type="button" class="tp-chip" data-action="place" data-id="${esc(p.id)}">${photoTag(p.id, 'tp-pic', true, true)}<span><b>${esc(p.name)}</b><small>${icon((TP_KIND[p.trap.w[0][0]] || TP_KIND.rule)[0])}${esc((TP_KIND[p.trap.w[0][0]] || TP_KIND.rule)[1])}</small></span></button>`,
    )
    .join('')}</div>`;
}
