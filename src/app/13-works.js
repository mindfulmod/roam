// Closed for works, or for good. A long renovation is the one closure a weekday list can't say, and
// the one that spoils a day: you travel to a museum that shut for a year. data/works.json holds the
// dated ones (attached by build.mjs as p.works), each confirmed with an official page or two recent
// sources. A place that has closed for good is not marked here: it is taken out and replaced.
//
//   {from, to, until?, part?, good?, what, do?, url}
//   from/to  first and last closed day (YYYY-MM-DD); no `to` = no date to reopen yet
//   until    how the reopening is said when only a season is known ("spring 2028")
//   part     the place stays open, one part of it is shut or covered
//   good     it closes for good at `from` (`until` says it in words: "end of 2027")
//
// Shown on the place sheet, as a pill on the place's card and in the day plan; the starting plan
// leaves out a place that will be shut, and Today counts it as shut (crShutOn in src/crowd.js).
function wkIso(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const wkOver = (w, date) => !!(w.to && w.to < date);
// Shut (the whole place) on that day.
function wkShutOn(p, date) {
  const w = p?.works;
  return !!(w && date && !w.part && (!w.from || w.from <= date) && !wkOver(w, date));
}
// The days that matter for a city: the trip's days there when it has dates, else today.
function wkDays(cid) {
  const at = S.trip.indexOf(cid),
    today = wkIso();
  if (at < 0 || !S.startDate) return [today, today];
  const day = (n) => {
      const d = new Date(S.startDate + 'T12:00:00');
      d.setDate(d.getDate() + n);
      return wkIso(d);
    },
    // Each move between two cities is a day of its own.
    before = S.trip.slice(0, at).reduce((n, id) => n + (S.days[id] || C[id].days) + 1, 0),
    last = day(before + (S.days[cid] || C[cid].days) - 1);
  return last < today ? [today, today] : [day(before), last];
}
// A Sunday market on a stay from Monday to Thursday: none of your days has it.
function wkNoDay(p) {
  const shut = p?.crowd?.shut;
  if (!shut || shut.length < 4 || !S.startDate || !S.trip.includes(p.cityId)) return false;
  const from = tkFirstDay(p.cityId);
  for (let i = 0; i < (S.days[p.cityId] || C[p.cityId].days); i++)
    if (!shut.includes(crWeekday(tpShift(from, i)))) return false;
  return true;
}
// Shut for the whole of the stay, so a starting plan should not offer it.
function wkShutStay(p) {
  if (!p?.works) return wkNoDay(p);
  const [a, b] = wkDays(p.cityId);
  return wkShutOn(p, a) && wkShutOn(p, b);
}
const wkDate = (iso) =>
  intlFmt('DateTimeFormat', 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(iso + 'T12:00:00'),
  );
// "Closed until spring 2028", "Closes 15 Mar 2027", "Closes for good 31 Dec 2027".
function wkWords(w, date) {
  const now = !w.from || w.from <= date,
    end = w.until || (w.to ? wkDate(w.to) : '');
  if (w.part)
    return now ? `Works${end ? ' until ' + end : ' under way'}` : `Works from ${wkDate(w.from)}`;
  if (w.good)
    return now
      ? 'Closed for good'
      : `Closes for good ${w.until ? 'at the ' + w.until : wkDate(w.from)}`;
  if (now) return end ? `Closed until ${end}` : 'Closed for now';
  return `Closes ${wkDate(w.from)}`;
}
// Card pill: only while it is shut on the days that matter.
function wkCardPill(p) {
  if (!wkShutStay(p)) return '';
  return `<span class="pill warm wk-pill">${icon('ban')}${esc(wkWords(p.works, wkDays(p.cityId)[0]))}</span>`;
}
// Place sheet: what is shut, until when, what to do instead, and where that was read.
function wkPlaceHtml(p) {
  const w = p?.works,
    today = wkIso();
  if (!w || wkOver(w, today)) return '';
  const later = w.from > today && (w.until || w.to);
  return `<section class="wk-place${w.part ? ' wk-part' : ''}" aria-label="Closures"><span class="wk-ico" aria-hidden="true">${icon(w.part ? 'info' : 'ban')}</span><div><b>${esc(wkWords(w, today))}</b>${later && !w.good ? `<small>until ${esc(w.until || wkDate(w.to))}</small>` : ''}<p>${esc(w.what)}</p>${w.do ? `<p class="wk-do">${icon('check')}<span>${esc(w.do)}</span></p>` : ''}${external(w.url, 'Check the dates ↗', 'wk-src')}</div></section>`;
}
