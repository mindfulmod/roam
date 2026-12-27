// The van sheet: fetching it and giving it back, where to sleep at each stop, what to book, and the few
// rules visitors trip over. What it does to the plan is in src/van.js.

function vnSheetHtml() {
  const x = vnSpan(),
    v = COSTS.van,
    warn = vnWarn(),
    legs = S.trip.slice(1).map((id, i) => [C[S.trip[i]], C[id]]),
    sea = legs.find(([a, b]) => vnBoth(a, b) && vnRoad(a, b).sea),
    cost = tripCostVan(),
    ends = (side, id, k, t, day, yes) =>
      `<li>${icon('key')}<span><small>${t}</small><b>${esc(shortName(C[id]))}${day ? `, ${esc(psDay(day))}` : ''}</b><small>${side}</small><label class="vn-bed"><input type="checkbox" data-van="${k}"${S.van[k] ? ' checked' : ''}><span>${yes}</span></label></span></li>`,
    book = (ico, t, price, say, links) =>
      `<li>${icon(ico)}<span><b>${t}</b>${price ? `<em>About ${price}</em>` : ''}<small>${say}</small>${links}</span></li>`,
    nzd = (r) =>
      range(
        r.map((n) => fromUSD(n, 'NZD')).map((n) => Math.round(n / 10) * 10),
        'NZD',
      ),
    rent = `https://www.google.com/search?q=${encodeURIComponent(`campervan hire ${shortName(C[x.a])} to ${shortName(C[x.b])}${x.start ? ` ${x.start} to ${x.end}` : ''} self-contained`)}`;
  return `<div class="ge-sheet vn-sheet"><h2 tabindex="-1">${icon('camper')} Camper van</h2>${vnPic(true)}<ul class="sw-book vn-ends">${ends(`Depots open about ${lvClock(VN_OPEN)}`, x.a, 'bed', 'Pick up', x.start, 'First night in a bed. Rest before driving on the left')}${ends(`By ${lvClock(VN_BACK)}`, x.b, 'last', 'Give back', x.end, 'Last night in a bed')}</ul>${warn.length ? `<ul class="wg-warn">${warn.map((w) => `<li>${icon('info')}<span>${esc(w.say)}</span>${w.fix === 'longer' ? '<button type="button" class="btn light small" data-action="vn-fix" data-id="longer">Stay a day longer</button>' : ''}</li>`).join('')}</ul>` : ''}<h3>Where to sleep</h3><div class="vn-stops">${[
    ...new Set(vnStops()),
  ]
    .map(
      (id) =>
        `<details class="soft-fold" data-keep="vn-${id}"><summary>${esc(shortName(C[id]))}<small>${esc(C[id].van?.short || 'Book a campsite')}</small></summary>${vnNightHtml(C[id])}</details>`,
    )
    .join(
      '',
    )}</div><p class="vn-tip">${icon('plug')}<span><b>Every second or third night, a site with power</b><small>Charge up, fill the water, empty the waste</small></span></p><h3>Book</h3><ul class="sw-book">${book(
    'camper',
    'The van',
    cost && nzd(cost.part.hire.map((n, i) => n + cost.part.fee[i])),
    `${x.days} days. Ask for <b>certified self-contained, with a green warrant and a fixed toilet</b>. Diesel vans pay a road charge at the end.`,
    `${external(rent, 'Compare vans ↗')}${external(v.depotSrc, 'Rules of Britz, one big firm ↗')}`,
  )}${
    sea
      ? book(
          'ship',
          'The ferry',
          nzd(vnUsd(v.ferry)),
          'For the van and two people. Not confirmed: fares go by the van’s length and the day. Be there an hour early.',
          `${external('https://www.bluebridge.co.nz/timetable/', 'Bluebridge ↗')}${external('https://www.interislander.co.nz/book/cook-strait-ferry-fares-and-payment-options', 'Interislander ↗')}`,
        )
      : ''
  }${book('moon', 'Campsites', `${nzd(vnUsd(v.site))} a night`, 'With power, for two. Our estimate. Book ahead from December to February.', '')}</ul><details class="soft-fold" data-keep="vn-rules"><summary>Good to know</summary>${vnList(
    [
      ['ban', 'Free camping has rules', 'Fines start at NZ$400. A sign beats an app'],
      ['car', 'Keep left', 'Pull over where it is wide to let others by'],
      [
        'route',
        'Not every road is allowed',
        'Many firms forbid gravel and the Crown Range. Your cover ends there',
      ],
      ['ship', 'You can’t stay in the van at sea', 'Take a jacket and pills up with you'],
      ['drop', 'Waste only at dump stations', 'NZ$800 fine for dumping it'],
      [
        'shield',
        'Ask what you pay if it is damaged',
        'Often NZ$5,000 or more, unless you buy it down',
      ],
    ],
  )}<p class="lv-links">${external(VN_FREE, 'NZ Government: free camping ↗')} · ${external('https://www.newzealand.com/int/driving', 'Driving in New Zealand ↗')}</p></details><p class="sw-fine">Van, fuel and campsite prices are our estimates. Not confirmed: the council rules in Christchurch and the Bay of Islands. Checked ${esc(v.checked)}.</p><div class="actions"><button type="button" class="btn" data-action="close-modal">Done</button><button type="button" class="btn text" data-action="vn-off">Not by van</button></div></div>`;
}
function tripCostVan() {
  const back = tripBack(),
    ids = [...S.trip, ...(back ? [back.id] : [])];
  return routeCost(
    ids.map((id, i) => [id, i < S.trip.length ? S.days[id] || C[id].days : 1]),
    { month: (i) => tripMonth(S.trip[Math.min(i, S.trip.length - 1)]) },
  ).van;
}
function vnKeep(focus) {
  persist();
  if (location.hash.startsWith('#/trip')) rerenderTrip();
  const at = $('.vn-sheet');
  if (!at || !S.van.on) return;
  const open = $$('.vn-sheet details[open]').map((d) => d.dataset.keep);
  at.outerHTML = vnSheetHtml();
  for (const k of open) $(`.vn-sheet [data-keep="${k}"]`)?.setAttribute('open', '');
  ($(focus) || $('.vn-sheet h2'))?.focus({ preventScroll: true });
}
document.addEventListener('change', (e) => {
  const k = e.target.dataset?.van;
  if (!k) return;
  S.van = { ...S.van, [k]: e.target.checked };
  vnKeep(`[data-van="${k}"]`);
});
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="vn-"]'),
    a = b?.dataset.action;
  if (a === 'vn-open') {
    if (!S.van.on) {
      S.van = cleanVan({ on: true });
      vnKeep();
    }
    showModal(vnSheetHtml(), 'Camper van');
  } else if (a === 'vn-fix') {
    const was = { van: S.van, days: { ...S.days } },
      id = vnSpan()?.b;
    if (b.dataset.id === 'last') S.van = { ...S.van, last: true };
    else {
      const at = S.trip.includes(id) ? id : S.trip.at(-1);
      S.days[at] = (S.days[at] || C[at].days) + 1;
    }
    vnKeep();
    toast(
      b.dataset.id === 'last'
        ? 'The van goes back the day before.'
        : `One more day in ${shortName(C[id])}.`,
      {
        label: 'Undo',
        run: () => {
          Object.assign(S, was);
          vnKeep();
        },
      },
    );
  } else if (a === 'vn-off') {
    const was = S.van;
    S.van = { on: false };
    closeModal('user');
    vnKeep();
    toast('No van now.', {
      label: 'Undo',
      run: () => {
        S.van = was;
        vnKeep();
      },
    });
  }
});
