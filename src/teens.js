// With teenagers (S.kids 'teen', 13 to 17). Lived through as two parents with a 13 and a 16 year old
// in London for a week. What made it hard was not what makes it hard with little ones:
// - three museums and a church in a row. The plan holds one quiet sight a day (tnQuiet in
//   src/app/06-trip.js, for 6 to 12 as well) and starts from what teenagers like.
// - a first stop at nine. It is ten, unless a ticket says otherwise (src/nextup.js).
// - everyone wanting something else. "Split up for a bit" (src/apartsheet.js) sets where and when to
//   meet again, on one phone and with no account; on a trip shared in the app the group's own way
//   opens instead (src/split.js). Next up then says when to leave.
// - nobody knowing who still counts as a child: 15 at one door, 17 at the next. data/teen.json has
//   that, only as the operator's own page says it. Ages are never asked for or kept, so both are shown,
//   and the trip's cost is still counted at adult prices.
const tnOn = () => S.kids === 'teen';
const tnLink = (x) => external(x.url, `${esc(snHost(x.url))} ↗`);
// "Up to 17: £19, not £38".
const tnWords = (t) =>
  t.ask || `Up to ${t.to}: ${t.now}, not ${t.was}${t.over ? `. Older: ${t.over}` : ''}`;

function tnPlaceHtml(p) {
  const t = tnOn() && p?.teen;
  if (!t) return '';
  return `<p class="sn-place">${icon('ticket')}<span><b>${esc(tnWords(t))}</b><small>${t.note ? `${esc(t.note)} · ` : ''}${tnLink(t)}</small></span></p>`;
}

// Ready to go: who counts as a child, at this trip's sights and on its rides.
function tnReadyRow() {
  if (!tnOn()) return null;
  const sights = [
      ...new Map(
        rdDayList()
          .flatMap((d) => d.items || [])
          .map((p) => [p.id, P[p.id] || p]),
      ).values(),
    ].filter((p) => p.teen),
    rides = S.trip.filter((id) => TEEN.rides[id]),
    rail = snRailCountries().filter((k) => TEEN.trains[k]);
  if (!sights.length && !rides.length && !rail.length) return null;
  const line = (ico, name, words, note) =>
      `<li>${icon(ico)}<span><b>${name}</b><span>${words}</span><small>${note}</small></span></li>`,
    ages = (x) => x.rows.map(([a, w]) => `${esc(a)}: ${esc(w)}`).join('<br>'),
    // The oldest to pay less, where it is the same at every door; else it depends.
    tops = [...new Set(sights.filter((p) => p.teen.to).map((p) => p.teen.to))];
  return {
    id: 'teen',
    ico: 'ticket',
    title: 'Who pays the child price',
    short:
      tops.length === 1
        ? `Up to ${tops[0]}`
        : tops.length
          ? 'Up to 15 or 17, by sight'
          : 'On the way around',
    more: `<ul class="sn-list">${rides
      .map((id) =>
        line(
          TEEN.rides[id].ico,
          esc(TEEN.rides[id].name),
          ages(TEEN.rides[id]),
          tnLink(TEEN.rides[id]),
        ),
      )
      .join('')}${rail
      .map((k) =>
        line('train', `Trains in ${esc(k)}`, ages(TEEN.trains[k]), tnLink(TEEN.trains[k])),
      )
      .join('')}${sights
      .map((p) =>
        line(
          'ticket',
          `<button class="inline-link" data-action="place" data-id="${esc(p.id)}">${esc(p.name)}</button>`,
          esc(tnWords(p.teen)),
          `${p.teen.note ? `${esc(p.teen.note)} · ` : ''}${tnLink(p.teen)}`,
        ),
      )
      .join(
        '',
      )}</ul><p class="mv-fine">Checked ${esc(TEEN.checked)}. Not taken off your trip cost. Bring ID with a birth date.</p>`,
  };
}

// Today, the first two days in a city: the fare someone at the station has to set.
function tnRideHtml(c, since) {
  const r = tnOn() && since < 2 && TEEN.rides[c.id];
  return r ? `<p class="rd-line">${icon(r.ico)}<span>${esc(r.today)}</span></p>` : '';
}
// Today, from late morning: an hour or two apart. Nothing once it is set: Next up has it.
function tnSplitHtml() {
  if (!tnOn() || S.people < 2 || gnApart()) return '';
  return `<button type="button" class="btn light small" data-action="${geTrip() ? 'ge-meet' : 'tn-part'}">${icon('fork')} Split up for a bit</button>`;
}
const tnSplitNow = () => {
  const h = new Date().getHours();
  return h >= 11 && h < 18;
};

document.addEventListener('click', (e) => {
  if (!e.target.closest?.('[data-action="tn-part"]')) return;
  gnForm = { go: '', at: 0, meet: tnMeetAt()[0]?.id || '' };
  withTap(() => showModal(gnPartSheet(), 'Split up for a bit'));
});
