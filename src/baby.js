// With a baby: the sheet that answers the first-time worries in a few lines each, opened from Ready
// to go, the With kids card and Today (kdBabyHtml in src/kids.js). Part of the last script
// (TAP_FILES in scripts/app-files.mjs).
//
// What it says comes from pages read in Dec 2026: canada.ca and travel.gc.ca (passport, seat on
// board, safe sleep), CATSA and the European Commission (milk through security), CDC (ears), Air
// Canada and SAS (lap fare, bassinet, stroller). Airlines differ, so it says whose rule it is and to
// ask. Where a country's taxis or trains were not checked (data/baby.json), it says so.

const BY_ROW = (ico, t, sub) =>
  `<li>${icon(ico)}<span><b>${esc(t)}</b><small>${esc(sub)}</small></span></li>`;

// What is known of the city: strollers on board, taxis, where to feed and change.
function byThere(c) {
  const b = c.kids?.baby || {},
    q = (w) =>
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${w} ${c.name} ${c.country}`)}`,
    stops = (b.stops || [])
      .map((s) =>
        s.place && P[s.place]
          ? `<li>${icon('bottle')}<span><button type="button" class="inline-link" data-action="place" data-id="${s.place}">${esc(s.name)}</button><small>${esc(s.what)}</small></span></li>`
          : BY_ROW('bottle', s.name, s.what),
      )
      .join(''),
    find = [
      ['bottle', 'Baby changing', 'baby changing room'],
      ['care', 'Pharmacy', 'pharmacy'],
      ['star', 'Playground', 'playground'],
    ]
      .map(
        ([ico, label, w]) =>
          `<a class="so-meet" href="${esc(q(w))}" target="_blank" rel="noopener noreferrer">${icon(ICONS[ico] ? ico : 'pill')}<span>${label}</span></a>`,
      )
      .join('');
  return `<section class="by-part"><h3>${icon('pram')}In ${esc(shortName(c))}</h3><ul class="lv-list">${BY_ROW('train', 'Stroller on board', b.ride || `Not checked for ${c.country} yet. A small one that folds goes nearly anywhere`)}${BY_ROW('car', 'Taxi', b.taxi || `Not checked for ${c.country} yet. Ask for a child seat when you book, or bring yours`)}${stops}</ul><div class="so-meets by-find">${find}</div></section>`;
}
function bySheet(c, there) {
  const b = c.kids?.baby || {},
    abroad = enHome() !== c.country,
    fly = `<section class="by-part"><h3>${icon('plane')}On the plane</h3><ul class="lv-list">${BY_ROW('ticket', 'A lap or a seat', `${abroad ? 'On a lap: often a tenth of the fare, plus taxes. ' : ''}Safest: their own seat, in a car seat approved for planes`)}${BY_ROW('cot', 'A bassinet', 'Free but few. Ask the day you book: SAS takes up to 11 kg, Air Canada up to 12')}${BY_ROW('pram', 'Stroller and car seat', 'Air Canada takes one of each free, beside your bags. Flying with others? Ask')}${BY_ROW('bottle', 'Milk and baby food', 'More than 100 ml is fine at security in Canada and the EU. Have it at the top of the bag')}${BY_ROW('sound', 'Little ears', 'A feed or a bottle on the way down')}</ul></section>`,
    sleep = `<section class="by-part"><h3>${icon('cot')}Sleep</h3><ul class="lv-list">${BY_ROW('cot', 'A cot in the room', 'Ask each stay, and again the week before. Firm, flat, with nothing soft in it')}${BY_ROW('pram', 'Asleep in the stroller?', 'Keep an eye on them, and move them to the cot when you are back')}</ul></section>`,
    links = [
      ['https://travel.gc.ca/en/travelling/children/air-travel-with-children', 'travel.gc.ca'],
      [
        'https://www.catsa-acsta.gc.ca/en/blog/2026/parent-friendly-guide-airport-security',
        'CATSA',
      ],
      ['https://www.canada.ca/en/public-health/services/safe-sleep/on-the-go.html', 'Safe sleep'],
      [
        'https://www.cdc.gov/yellow-book/hcp/family-travel/traveling-safely-with-infants-and-children.html',
        'CDC',
      ],
      [
        'https://www.aircanada.com/ca/en/ado/home/plan/special-assistance/travelling-with-children.html',
        'Air Canada',
      ],
      ['https://www.flysas.com/se-en/travel-info/travel-with-children/seating-onboard', 'SAS'],
      [b.rideUrl, b.rideFrom],
      [b.taxiUrl, b.taxiFrom],
    ]
      .filter(([u]) => u)
      .map(([u, t]) => external(u, `${esc(t)} ↗`))
      .join(' · ');
  return `<div class="ge-sheet by-sheet"><h2 tabindex="-1">${icon('pram')} With a baby</h2>${there ? byThere(c) + sleep + fly : fly + byThere(c) + sleep}<p class="by-fine">Airlines change their rules: check yours. Read ${esc(KD_CHECKED)} · ${links}</p></div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="by-open"]');
  const c = b && C[b.dataset.id];
  if (c) showModal(bySheet(c, b.dataset.key === 'there'), 'With a baby');
});
