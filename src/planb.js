// Plan B: what if the phone is lost? The phone holds the tickets, the map, the stay's address,
// the bank and the way to call for help, so losing it abroad feels like losing everything. Most
// of that fear goes away with a few small things done before leaving, and one sheet of paper.
//
// - Ready to go: "If you lose your phone", a row of small ticks (Find My on, a screen lock, a
//   second card kept apart, a passport photo in your email, one number by heart, the paper copy).
// - The paper copy: a sheet to print or save as a PDF with each city's dates and stay address,
//   the emergency numbers in each country, the insurer and, from Canada, the 24/7 line for
//   Canadians abroad. Blank lines for what only you know.
//
// Ticks live with the plan (S.checklist, ids "pb-*"), counted by the Home while away code
// (src/away.js). Nothing leaves the phone.

const PB_ITEMS = [
  // [id, icon, title, note, days before it is worth doing]
  ['find', 'locate', 'Find My turned on', 'Find, lock or wipe it from any browser', 7],
  ['lock', 'key', 'A screen lock and SIM PIN', 'Keeps your bank and mail closed', 7],
  ['card', 'card', 'A second card, kept apart', 'Not in the same wallet or bag', 7],
  ['pass', 'passport', 'A passport photo in your email', 'Speeds up a new one at the embassy', 7],
  ['num', 'phone', 'One number by heart', 'Or written in your wallet', 3],
  ['paper', 'print', 'The paper copy', 'Stays and help numbers, on paper', 3],
];
const PB_NONE = 'Find My, a second card, a paper copy';
const PB_DONE = 'Your plan B is ready';
// Global Affairs Canada's Emergency Watch and Response Centre (travel.gc.ca/emergency).
const PB_CANADA = {
  tel: '+1 613 996 8885',
  sms: '+1 613 686 3658',
  mail: 'SOS@international.gc.ca',
};

function pbList() {
  return PB_ITEMS.map(([id, ico, title, note, due]) => ({
    id,
    ico,
    title,
    note,
    due,
    on: S.checklist.includes('pb-' + id),
  }));
}

function pbReadyRow() {
  if (!S.trip.length) return null;
  const list = pbList(),
    done = list.filter((x) => x.on).length,
    dates = typeof rdDates === 'function' ? rdDates() : null,
    left = dates ? tpDays(dates.today, dates.first) : null,
    next = list.find((x) => !x.on);
  const short =
    done === list.length
      ? PB_DONE
      : done
        ? `${done} of ${list.length} · next: ${next.title.toLowerCase()}`
        : PB_NONE;
  return {
    id: 'planb',
    ico: 'phone',
    title: 'If you lose your phone',
    short,
    more: `${awRowHtml(list, left, 'pb', PB_DONE, PB_NONE)}<div class="fd-actions pb-acts"><button type="button" class="btn light small" data-action="pb-paper">${icon('print')} Make the paper copy</button></div>`,
    auto: done === list.length,
  };
}

// Each trip city once, in order, with its first and last date when the trip has a start date.
function pbStops() {
  const dates = typeof rdDates === 'function' ? rdDates() : null,
    out = [];
  if (!dates) {
    for (const id of S.trip) if (C[id] && out.at(-1)?.c.id !== id) out.push({ c: C[id] });
    return out;
  }
  rdDayList().forEach((d, i) => {
    const day = new Date(dates.first + 'T12:00:00Z');
    day.setUTCDate(day.getUTCDate() + i);
    const iso = day.toISOString().slice(0, 10),
      c = d.to || d.city,
      last = out.at(-1);
    if (last && last.c.id === c.id) last.to = iso;
    else out.push({ c, from: iso, to: iso });
  });
  return out;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="pb-"]');
  if (!b) return;
  if (b.dataset.action === 'pb-paper') ownDone && pbPaper();
  else if (b.dataset.action === 'pb-print') ownDone && pbPrint();
});
