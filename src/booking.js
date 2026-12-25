// Paste a booking, get a ticket. Typing a flight's day, time and code by hand is the chore that
// leaves tickets out of the app, and the day guide is only as good as the times in it. So: copy the
// confirmation email or text, paste it, check it, keep it (src/tickets.js holds the result).
//
// - Read here, by the rules below. A booking holds names, codes and addresses, so the text goes to
//   no server and no AI service, is never stored, and is let go when the sheet closes.
// - Never a guess. A date like 03/04 with nothing to settle it, a "7:30" with no am or pm, two
//   times with no labels: each is asked, with its choices as buttons, and nothing is kept until it
//   is answered. A name it can't find is left blank to fill in.
// - "Find on the map" is a tap of its own and sends only the place's name or address (Photon, as in
//   src/app/15-stay.js).

const CF_MAX = 40000; // characters read; a long email with its small print is well under this
// Month names as bookings write them, in English and the languages of the most visited countries.
const CF_MONTHS = [
  'jan|january|janvier|janv|enero|ene|gennaio|gen|januar|janeiro',
  'feb|february|février|fevrier|févr|febrero|febbraio|februar|fevereiro|fev',
  'mar|march|mars|marzo|märz|marz|março',
  'apr|april|avril|avr|abril|abr|aprile',
  'may|mai|mayo|maggio|mag|maio',
  'jun|june|juin|junio|giugno|giu|juni|junho',
  'jul|july|juillet|juil|julio|luglio|lug|juli|julho',
  'aug|august|août|aout|agosto|ago',
  'sep|sept|september|septembre|septiembre|settembre|set|setembro',
  'oct|october|octobre|octubre|ottobre|ott|okt|oktober|outubro|out',
  'nov|november|novembre|noviembre|novembro',
  'dec|december|décembre|decembre|déc|diciembre|dic|dicembre|dez|dezember|dezembro',
];
const CF_MONTH = new Map(CF_MONTHS.flatMap((x, i) => x.split('|').map((w) => [w, i + 1])));
const CF_M = [...CF_MONTH.keys()].sort((a, b) => b.length - a.length).join('|');
// Weekdays, Sunday first.
const CF_DAYS = [
  'sunday|sun|dimanche|dim|domingo|dom|domenica|sonntag',
  'monday|mon|lundi|lun|lunes|lunedì|lunedi|montag',
  'tuesday|tues|tue|mardi|martes|martedì|martedi|dienstag',
  'wednesday|wed|mercredi|miércoles|miercoles|mercoledì|mercoledi|mittwoch',
  'thursday|thurs|thur|thu|jeudi|jeu|jueves|giovedì|giovedi|gio|donnerstag',
  'friday|fri|vendredi|ven|viernes|vie|venerdì|venerdi|freitag',
  'saturday|sat|samedi|sam|sábado|sabado|sáb|sabato|sab|samstag',
];
const CF_DAY = new Map(CF_DAYS.flatMap((x, i) => x.split('|').map((w) => [w, i])));
const CF_D = [...CF_DAY.keys()].sort((a, b) => b.length - a.length).join('|');
// Not the day you go: when it was booked, what it must be cancelled by, a birthday, a card.
const CF_NOT_DAY =
  /(booked|issued|ordered|order|purchased?|paid|payment|charged|sent|created|invoice|receipt|birth|born|dob|expir\w*|valid until|cancel\w*|refund\w*|change\w*|before|deadline|passport|received|updated|acquisto|acquistato|emesso|emissione|compra|emisión|achat|émis|kaufdatum|gebucht)( (on|date|by|until|till|before|free|made))*\W{0,4}(until|by|before|on)?\W{0,4}$/i;
// Not the time to be there: these are asked of nobody.
const CF_NOT_TIME =
  /(duration|journey time|travel time|flight time|boarding|gate (opens|closes)|gates? close\w*|check-?in (opens|closes)|bag ?drop|layover|connection|stopover|gmt|utc|booked|issued|paid|cancel\w*|until|by|open(ing)?( hours)?|breakfast|last entry|arrive by|be there( by)?|check-?out)\W{0,4}([ap]m)?\W{0,3}$/i;
const CF_DEP =
  /(depart(s|ure|ing)?|dep|leav(es|ing)|partenza|parte|salida|sale|départ|depart|abfahrt|abflug|partida|出発|発)\b.{0,40}$/i;
const CF_ARR = /(arriv(es|al|ing|o|ée|ee)?|arr|lands?|llegada|ankunft|chegada|到着|着)\b.{0,40}$/i;

// ---------------------------------------------------------------- the pieces
const cfIso = (y, m, d) => {
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null;
};
const cfYear = (y) => (y ? (y.length === 2 ? 2000 + Number(y) : Number(y)) : null);
const cfWeekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
function cfTidy(text) {
  return String(text || '')
    .slice(0, CF_MAX)
    .normalize('NFKC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/[‐‑‒–—−]/g, '-')
    .replace(/[’‘]/g, "'")
    .replace(/[*_|>]+(?=\s|$)|(^|\s)[*_|]+/gm, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n');
}
// The words just before a spot: its own line, and the line above when it starts one.
function cfBefore(s, i, n = 48) {
  const line = s.slice(s.lastIndexOf('\n', i - 1) + 1, i);
  if (line.trim().length > 2) return line.slice(-n);
  return (s.slice(0, i).trimEnd().split('\n').at(-1) + ' ' + line).slice(-n);
}
// Every date in the text: { i, end, days: [possible ISO dates], bad: a weekday that disagrees }.
function cfDates(s, ctx) {
  const out = [],
    put = (m, list, wd) => {
      if (out.some((x) => m.index < x.end && m.index + m[0].length > x.i)) return;
      let days = [...new Set(list.filter(Boolean))],
        bad = false;
      if (wd != null && days.length) {
        const fit = days.filter((d) => cfWeekday(d) === wd);
        if (fit.length) days = fit;
        else bad = true;
      }
      if (days.length) out.push({ i: m.index, end: m.index + m[0].length, days, bad, num: false });
      return days.length ? out.at(-1) : null;
    },
    all = (re) => [...s.matchAll(re)],
    wd = `(?:\\b(${CF_D})\\b[.,]{0,2} ?(?:the |le |el )?)?`,
    dayOf = (w) => (w ? CF_DAY.get(w.toLowerCase()) : null),
    mon = (w) => CF_MONTH.get(w.toLowerCase());
  // With no year: the trip's own days first, else the coming year.
  const noYear = (m, d, day) => {
    const y = Number(ctx.today.slice(0, 4)),
      near = [y, y + 1, y + 2].map((x) => cfIso(x, m, d)).filter((x) => x && x >= ctx.today),
      trip = near.filter(
        (x) => ctx.first && x >= cfShift(ctx.first, -2) && x <= cfShift(ctx.last, 2),
      ),
      fit = near.filter((x) => day == null || cfWeekday(x) === day);
    if (trip.length === 1 && (day == null || cfWeekday(trip[0]) === day)) return trip;
    return fit.length
      ? day == null && !ctx.first
        ? near.slice(0, 1)
        : fit.slice(0, 2)
      : near.slice(0, 2);
  };
  for (const m of all(/\b(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b/g))
    put(m, [cfIso(+m[1], +m[2], +m[3])]);
  for (const m of all(/(20\d\d) ?年 ?(\d{1,2}) ?月 ?(\d{1,2}) ?日/g))
    put(m, [cfIso(+m[1], +m[2], +m[3])]);
  // 14 July 2027, 14JUL27, Wed 14 Jul, 14 de julio de 2027
  for (const m of all(
    new RegExp(
      `${wd}\\b(\\d{1,2})(?:st|nd|rd|th|er|º|°|\\.)?[ -]?(?:of |de |di )?(${CF_M})\\b\\.?(?:,? ?(?:de |del )?-?'?(20\\d\\d|\\d\\d(?![\\d:.h])))?`,
      'gi',
    ),
  )) {
    const y = cfYear(m[4]),
      day = dayOf(m[1]);
    put(m, y ? [cfIso(y, mon(m[3]), +m[2])] : noYear(mon(m[3]), +m[2], day), day);
  }
  // A calendar tile: 16 / MAY 2027 / Sunday, each on its own line.
  for (const m of all(
    new RegExp(`\\b(\\d{1,2})\\n(${CF_M})\\b\\.?\\n? ?(20\\d\\d)(?:\\n(${CF_D})\\b)?`, 'gi'),
  ))
    put(m, [cfIso(+m[3], mon(m[2]), +m[1])], dayOf(m[4]));
  // Glued airline style: 14JUL27, 14JUL
  for (const m of all(new RegExp(`\\b(\\d{1,2})(${CF_M})(\\d\\d|20\\d\\d)?\\b`, 'gi'))) {
    const y = cfYear(m[3]);
    put(m, y ? [cfIso(y, mon(m[2]), +m[1])] : noYear(mon(m[2]), +m[1], null));
  }
  // July 14, 2027
  for (const m of all(
    new RegExp(
      `${wd}\\b(${CF_M})\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b(?![:.]\\d)(?:,? (20\\d\\d))?`,
      'gi',
    ),
  )) {
    const day = dayOf(m[1]);
    put(m, m[4] ? [cfIso(+m[4], mon(m[2]), +m[3])] : noYear(mon(m[2]), +m[3], day), day);
  }
  // 14/07/2027 or 07/14/2027: which comes first is settled by the numbers, the weekday, or another
  // date in the same text; otherwise both stay, to be asked.
  for (const m of all(
    new RegExp(`${wd}\\b(\\d{1,2})([/.-])(\\d{1,2})\\3(20\\d\\d|\\d\\d)\\b`, 'gi'),
  )) {
    const y = cfYear(m[5]),
      dm = cfIso(y, +m[4], +m[2]),
      md = m[3] === '.' ? null : cfIso(y, +m[2], +m[4]),
      x = put(m, [dm, md], dayOf(m[1]));
    if (x) Object.assign(x, { num: true, dm, md });
  }
  const sure = out.filter((x) => x.num && x.days.length === 1 && x.dm !== x.md),
    dm = sure.some((x) => x.days[0] === x.dm),
    md = sure.some((x) => x.days[0] === x.md);
  if (dm !== md) for (const x of out) if (x.num && x.days.length === 2) x.days = [dm ? x.dm : x.md];
  return out
    .sort((a, b) => a.i - b.i)
    .map((x) => ({
      ...x,
      // A choice the trip makes likely comes first, but it is still a choice.
      days: x.days.sort((a, b) => cfInTrip(b, ctx) - cfInTrip(a, ctx)),
      no: CF_NOT_DAY.test(cfBefore(s, x.i)) || x.days.every((d) => d < ctx.today),
    }));
}
function cfShift(iso, n) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const cfInTrip = (d, ctx) =>
  Boolean(ctx.first && d >= cfShift(ctx.first, -1) && d <= cfShift(ctx.last, 1));

// Every clock time: { i, end, at: [possible "HH:MM"], dep, arr, no }.
function cfTimes(s, dates) {
  const out = [],
    two = (n) => String(n).padStart(2, '0'),
    // The whole text writes 24 hours when any time says so: 14:05, or 07:30 with its zero.
    day24 = /\b(1[3-9]|2[0-3])[:h]\d\d\b|\b0\d:\d\d\b(?! ?[ap]\.?m)/i.test(s),
    half = /\d ?[ap]\.?m\b/i.test(s),
    put = (m, at) => {
      const end = m.index + m[0].length;
      if ([...out, ...dates].some((x) => m.index < x.end && end > x.i)) return;
      const line = cfBefore(s, m.index),
        last = (re) => line.match(re)?.index ?? -1;
      out.push({
        i: m.index,
        end,
        at,
        dep: last(CF_DEP) > last(CF_ARR),
        arr: last(CF_ARR) > last(CF_DEP) || (last(CF_ARR) >= 0 && last(CF_DEP) < 0),
        till: /\d ?([ap]\.?m\.?)? ?(-|to|until|till) ?$/i.test(
          s.slice(Math.max(0, m.index - 14), m.index),
        ),
        no:
          CF_NOT_TIME.test(line) ||
          (/[+-]$/.test(s.slice(0, m.index)) && /(gmt|utc) ?[+-]$/i.test(line)) ||
          /^ ?(h(ou)?rs?\b(?! ?\d)|min|duration|journey)/i.test(s.slice(end, end + 12)),
      });
    };
  for (const m of s.matchAll(/\b(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))? ?([ap])\.? ?m\b\.?/gi)) {
    const h = (Number(m[1]) % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
    put(m, [`${two(h)}:${m[2] || '00'}`]);
  }
  for (const m of s.matchAll(
    /\b([01]?\d|2[0-3])(?::|h)([0-5]\d)(?::[0-5]\d)?\b(?! ?(h|hrs?|hours?|min)\b)/gi,
  )) {
    const h = Number(m[1]);
    // "7:30" in a text that never shows which half of the day it means. (10:35 with no am or pm
    // anywhere is the 24-hour clock, as timetables write it.)
    const both = !day24 && h >= 1 && h <= (half ? 12 : 9);
    // "7:30 - 9:30 PM" says it for both, unless the start is the later number (11:30 - 1 PM).
    const to = s
      .slice(m.index + m[0].length)
      .match(/^ ?(?:-|to|until) ?(1[0-2]|0?[1-9])(?::[0-5]\d)? ?([ap])\.? ?m\b/i);
    if (both && to) {
      const pm = to[2].toLowerCase() === 'p',
        late = h % 12 > Number(to[1]) % 12 ? !pm : pm;
      put(m, [`${two((h % 12) + (late ? 12 : 0))}:${m[2]}`]);
      continue;
    }
    put(
      m,
      both ? [`${two(h % 12)}:${m[2]}`, `${two((h % 12) + 12)}:${m[2]}`] : [`${two(h)}:${m[2]}`],
    );
  }
  for (const m of s.matchAll(
    /\b(?:alle(?: ore)?|ore|um|às|kl\.?) ?([01]?\d|2[0-3])[.:]([0-5]\d)\b/gi,
  ))
    put(m, [`${two(m[1])}:${m[2]}`]);
  for (const m of s.matchAll(/([01]?\d|2[0-3])時(?:([0-5]?\d)分)?/g))
    put(m, [`${two(m[1])}:${two(m[2] || 0)}`]);
  // Airline short form: DEP 0725.
  for (const m of s.matchAll(
    /\b((?:dep|arr|depart(?:s|ure)?|arriv(?:es?|al)|boarding) ?:? ?)([01]\d|2[0-3])([0-5]\d)\b/gi,
  ))
    put({ index: m.index + m[1].length, 0: m[2] + m[3] }, [`${m[2]}:${m[3]}`]);
  return out.sort((a, b) => a.i - b.i);
}
// The booking's own code, by its label; never a loose number, which might be a card or a phone.
function cfRef(s) {
  const label =
    /(?:\b(?:booking|reservation|confirmation|record locator|order|ticket|pnr|itinerary|codice(?: di)? prenotazione|codice biglietto|c[oó]digo(?: de)? (?:reserva|confirmaci[oó]n)|num[ée]ro de (?:r[ée]servation|dossier)|r[ée]f[ée]rence|buchungs(?:nummer|code))|予約番号)(?: (?:number|code|ref(?:erence)?|no\.?|id|locator|#))*(?: ?\((?:pnr|ref)\))?(?: is)? ?([:#]?\s{0,2}#?)([A-Z0-9][A-Z0-9.-]{3,19})\b/gi;
  for (const m of s.matchAll(label)) {
    const x = m[2].replace(/[.-]+$/, '');
    // All letters only counts as a code after a colon, a # or a new line: "TICKET RECEIPT" is words.
    if (
      (/\d/.test(x) ||
        (/[:#\n]/.test(m[1]) && x === x.toUpperCase() && x.length >= 5 && x.length <= 8)) &&
      !/^20\d\d-\d/.test(x)
    )
      return x;
  }
  return '';
}
const cfHas = (s, re) => (s.match(re) || []).length;
// What kind of booking it is, by its words, or '' when none stand out.
function cfKind(s) {
  const n = {
    flight:
      2 *
        cfHas(
          s,
          /\b(flight|boarding pass|e-?ticket|airlines?|airways|airport|terminal|vuelo|volo|vol|flug)\b/gi,
        ) +
      cfHas(s, /\([A-Z]{3}\)/g),
    train:
      2 *
      cfHas(
        s,
        /\b(trains?|treno|tren|zug|rail(way)?|shinkansen|nozomi|hikari|frecciarossa|freccia\w*|italo|trenitalia|renfe|ave|sncf|tgv|eurostar|thalys|amtrak|via rail|perurail|inca rail|coach|carriage|carrozza|binario|platform|seat reservation)\b|新幹線/gi,
      ),
    stay:
      3 * cfHas(s, /\bcheck-?out\b/gi) +
      2 *
        cfHas(
          s,
          /\b(nights?|hotel|hostel|apartment|guesthouse|ryokan|b&b|airbnb|your stay|room type|notti|noches|nuits)\b/gi,
        ),
    food:
      2 *
      cfHas(
        s,
        /\b(table (for|of)|restaurant|ristorante|restaurante|dinner|lunch|party (of|size)|covers|opentable|tasting menu|bistro|trattoria|osteria|izakaya)\b/gi,
      ),
    sight:
      2 *
      cfHas(
        s,
        /\b(entry|entrance|admission|timed|time slot|museum|gallery|skip[- ]the[- ]line|guided tour|tour|ingresso|entrada|visitors?|exhibition|attraction|experience|concert|show|theatre)\b/gi,
      ),
  };
  if (
    /\b(bus|coach|ferry|boat)\b/i.test(s) &&
    !n.flight &&
    cfHas(s, /\b(bus|ferry|boat|flixbus)\b/gi) > n.train
  )
    return 'other';
  const [a, b] = Object.entries(n).sort((x, y) => y[1] - x[1]);
  return a[1] && a[1] > b[1] ? a[0] : a[1] ? '' : '';
}

// ---------------------------------------------------------------- rides
const CF_FLIGHT = /\b([A-Z]{2}|[A-Z]\d|\d[A-Z]) ?(\d{1,4})\b(?!:|\/|-\d)/g;
// One digit is a real flight (AC 1, Toronto to Tokyo) but just as often a seat, a gate or a row: only
// with the word before it, or on a line of its own.
const cfLoneDigit = (s, m) =>
  m[2].length > 1 ||
  /\b(flight|flug|vuelo|volo|vol)\b\W{0,3}(n[o°.]*\W{0,2})?$/i.test(
    s.slice(Math.max(0, m.index - 16), m.index),
  ) ||
  (/(^|\n)[ \t]*$/.test(s.slice(Math.max(0, m.index - 6), m.index)) &&
    /^[ \t]*(\n|$)/.test(s.slice(m.index + m[0].length)));
const CF_NOT_CODE =
  /^(AM|PM|NO|ID|ST|RD|OF|TO|AT|IN|ON|OR|MR|MS|DR|PO|CA|US|UK|EU|KG|KM|QR|TV|PC|HR)$/;
// One booking can hold several rides: there and back, or a change on the way. Each keeps its own
// stretch of the text.
function cfRides(s, kind, dates, times) {
  const cuts = [];
  for (const m of s.matchAll(
    /^(?:your )?(outbound|return(?:ing)?|inbound|departing flight|returning flight|going|coming back|(?:leg|flight|train|segment|journey|trip|part|tratta|trayecto) \d(?!\d)|andata|ritorno|ida|vuelta|aller|retour)\b[^\n]{0,60}$/gim,
  ))
    if (!/\b(policy|before|within|refund|trip to)\b/i.test(m[0])) cuts.push(m.index);
  const codes = [];
  if (kind === 'flight')
    for (const m of s.matchAll(CF_FLIGHT)) {
      const code = `${m[1]} ${Number(m[2])}`;
      if (
        CF_NOT_CODE.test(m[1]) ||
        !cfLoneDigit(s, m) ||
        dates.some((d) => m.index < d.end && m.index + m[0].length > d.i)
      )
        continue;
      // A flight number is near the word or near its times, not in an address or a price.
      const near = s.slice(Math.max(0, m.index - 30), m.index + 160);
      if (
        !/flight|vol\b|volo|vuelo|flug|\([A-Z]{3}\)|\b[A-Z]{3} ?(-|to|→) ?[A-Z]{3}\b|depart|\d:\d\d/i.test(
          near,
        )
      )
        continue;
      codes.push({ i: m.index, end: m.index + m[0].length, code });
    }
  const first = [...new Map(codes.map((c) => [c.code, c])).keys()];
  const going = times.filter((t) => !t.no);
  let bounds;
  if (first.length > 1) {
    // Listed at the top, then told in full: the telling that has a time after it, or before it.
    const seen = first.map((code) => {
      const at = codes.filter((c) => c.code === code);
      return at.length > 1
        ? (at.findLast((c) => going.some((t) => t.i > c.i && t.i - c.i < 260)) ?? at[0])
        : at[0];
    });
    seen.sort((a, b) => a.i - b.i);
    const lead = going[0] && going[0].i < seen[0].i;
    bounds = seen.map((c, i) =>
      lead
        ? { from: i ? seen[i - 1].end : 0, to: c.end, code: c.code }
        : { from: c.i, to: seen[i + 1]?.i ?? s.length, code: c.code },
    );
  } else if (cuts.length > 1)
    bounds = cuts.map((i, n) => ({ from: i, to: cuts[n + 1] ?? s.length, code: first[0] || '' }));
  else {
    // Two departures under no headings: each from its own date, or from where it is told.
    const deps = going.filter((t) => t.dep);
    bounds = (deps.length ? deps : [null]).map((t, i) => {
      const last = deps[i - 1],
        d = i && dates.findLast((x) => !x.no && x.i > last.end && x.i < t.i);
      return { from: !i ? 0 : d ? d.i : s.lastIndexOf('\n', t.i) + 1, code: first[0] || '' };
    });
    bounds.forEach((b, i) => (b.to = bounds[i + 1]?.from ?? s.length));
  }
  // The same flight number both ways, or none at all, still leaves one stretch each.
  return bounds.map((b) => {
    const mine = (x) => x.i >= b.from && x.i < b.to,
      t = times.filter((x) => !x.no && mine(x)),
      goes = (t.find((x) => x.dep) || t[0])?.i ?? b.to,
      d = dates.filter((x) => !x.no && mine(x)),
      // A date over the ride heads it, unless it already headed the one before.
      head = dates.filter((x) => !x.no && x.i < b.from).at(-1),
      fresh = head && !going.some((x) => x.i > head.i && x.i < b.from);
    return {
      ...b,
      date:
        d.find((x) => x.i < goes) ||
        (fresh && head) ||
        d.find((x) => x.i - goes < 60) ||
        head ||
        d[0],
      times: t,
      text: s.slice(b.from, b.to),
    };
  });
}
// The time to be on board: the one that says so, else the first of a departure and an arrival.
function cfDeparts(times) {
  const dep = times.filter((t) => t.dep);
  if (dep.length) return dep[0].at;
  const open = times.filter((t) => !t.arr);
  if (!open.length) return [];
  if (times.length <= 2) return open[0].at;
  // Several with no words beside them: ask.
  return [...new Set(open.flatMap((t) => t.at))].slice(0, 4);
}
// Where a ride goes, among the trip's cities: named after "to" or an arrow, or as the arrival.
function cfTo(text, ctx) {
  let best = null;
  for (const c of ctx.cities)
    for (const n of [...c.names, ...c.codes]) {
      const word = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        re = new RegExp(
          `(?:\\b(?:to|a|à|para|nach|arriv\\w*|arr|destination)\\b[: ]{1,3}(?:\\d\\d?[:h]\\d\\d(?: ?[ap]m)? ?)?|→ ?|-> ?|[a-z)] - |\\b[A-Z]{3} ?- ?)\\(?(${word})\\b`,
          'gi',
        );
      for (const m of text.matchAll(re)) if (!best || m.index < best.i) best = { i: m.index, c };
    }
  return best?.c || null;
}

// ---------------------------------------------------------------- names and places
const cfLabelled = (s, words) =>
  s
    .match(new RegExp(`^(?:${words}) ?(?::|\\n) ?\\n?(.{2,90})$`, 'im'))?.[1]
    ?.trim()
    .replace(/[.,;]+$/, '') || '';
function cfName(s, kind) {
  const by = {
    stay: "hotel(?: name)?|property(?: name)?|accommodation|your hotel|where|you(?:'|a)re staying at|struttura|alojamiento|hébergement",
    food: 'restaurant(?: name)?|venue|where|ristorante|restaurante',
    sight: 'venue|event|attraction|activity|experience|tour|museum|ticket(?: type)?|what|show',
  }[kind];
  const named = by && cfLabelled(s, by);
  if (named && !/^\d|@/.test(named)) return named;
  const at = s.match(
    /\b(?:(?:[Bb]ooking|[Rr]eservation|[Ss]tay|[Tt]able|[Vv]isit|[Tt]ickets?|[Ee]ntry|[Nn]ights?)(?: is confirmed)?(?: for \d+(?: people| guests)?)? (?:at|for|to)|[Ww]elcome (?:you )?to|[Tt]hank you for (?:booking|choosing)|you're (?:going|off) to) (?:the )?([A-ZÀ-Þ0-9][^\n.!,;:]{2,70}?)(?= (?:is|has|on|for|from|at|in|was)\b|[\n.!,;:]|$)/,
  )?.[1];
  if (
    at &&
    !/^(\d|your|a |an |tonight|table|guests?|people|adults?)/i.test(at) &&
    !CF_MONTH.has(at.split(' ')[0].toLowerCase()) &&
    !CF_DAY.has(at.split(' ')[0].toLowerCase())
  )
    return at.trim();
  if (kind === 'stay')
    for (const l of s.split('\n'))
      if (
        l.length < 60 &&
        /\b(hotel|hostel|hostal|inn|ryokan|b&b|lodge|resort|suites|guesthouse|pension|albergo)\b/i.test(
          l,
        ) &&
        !/[:@?!]|\b(your|our|the hotel|this|confirm\w*|booking|reservation|policy|manage|contact|thank)\b/i.test(
          l,
        )
      )
        return l.trim();
  return '';
}
function cfAddress(s) {
  const a = cfLabelled(
    s,
    'address|hotel address|location|indirizzo|dirección|direccion|adresse|住所',
  );
  return a && !/@|check|\d:\d\d/i.test(a) ? a.slice(0, 160) : '';
}
const cfFlat = (x) =>
  x
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
// A place in the guide the text names in full; the longest name wins, a tie is left alone.
function cfPlace(s, ctx) {
  const t = ` ${cfFlat(s)} `,
    hits = ctx.places
      .map((p) => ({
        p,
        n: p.names.map(cfFlat).filter((n) => n.length >= 5 && t.includes(` ${n} `)),
      }))
      .filter((x) => x.n.length)
      .map((x) => ({ p: x.p, len: Math.max(...x.n.map((n) => n.length)) }))
      .sort((a, b) => b.len - a.len);
  return hits.length && (hits.length === 1 || hits[0].len > hits[1].len) ? hits[0].p : null;
}

// ---------------------------------------------------------------- the whole text
// [{ kind, title, day, at, ref, where, place, days, ats, why }]: `days` and `ats` are the choices to
// ask when they are not certain; '' in day or title is a blank to fill.
function cfRead(raw, ctx) {
  const s = cfTidy(raw),
    dates = cfDates(s, ctx),
    times = cfTimes(s, dates),
    kind = cfKind(s),
    ref = cfRef(s),
    good = dates.filter((d) => !d.no);
  if (s.trim().length < 8 || (!good.length && !times.length && !ref)) return [];
  const one = (list) => (list.length === 1 ? list[0] : ''),
    ask = (list) => (list.length > 1 ? list : null),
    make = (kind, d, ats, more) => ({
      kind: kind || 'other',
      sure: Boolean(kind),
      title: '',
      day: d && !d.bad ? one(d.days) : '',
      days: d ? (d.bad ? d.days : ask(d.days)) : null,
      bad: Boolean(d?.bad),
      at: one(ats),
      ats: ask(ats),
      ref,
      where: '',
      place: '',
      ...more,
    });
  if (kind === 'flight' || kind === 'train') {
    const rides = cfRides(s, kind, dates, times).map((r) => {
      const to = cfTo(r.text, ctx),
        word = kind === 'flight' ? 'Flight' : 'Train';
      // The day you leave: the first one told, before any arrival.
      return make(kind, r.date, cfDeparts(r.times), {
        title: [r.code ? `${word} ${r.code}` : to || kind ? word : '', to && `to ${to.name}`]
          .filter(Boolean)
          .join(' '),
        // The last time told, for a change of planes on the way.
        lands: r.times.length > 1 && r.times.at(-1).at.length === 1 ? r.times.at(-1).at[0] : '',
      });
    });
    // A second date in one ride's text may be the way back, which should not go missing quietly.
    const all = [...new Set(good.flatMap((d) => d.days))].sort();
    if (rides.length === 1 && good.length > 1 && all.at(-1) > cfShift(all[0], 1))
      rides[0].back = true;
    // The same ride told twice is one ticket.
    const seen = [];
    for (const x of rides) {
      const twin = seen.find(
        (y) => y.title === x.title && y.day === x.day && y.at && x.at && y.at !== x.at,
      );
      // One ride with two times (a schedule change): ask which.
      if (twin) ((twin.ats = [twin.at, x.at]), (twin.at = ''));
      else seen.push(x);
    }
    // A later ride that would leave first means a date was matched wrongly: ask, with every date told.
    // Not over the date line, where Osaka 5:30 pm lands in Vancouver at 11 am the same day.
    const early = (a, b) => a.day === b.day && a.lands && a.lands < a.at && b.at >= a.lands;
    seen.forEach((x, i) => {
      if (i && early(seen[i - 1], x)) {
        x.far = true;
        return;
      }
      if (i && x.day && seen[i - 1].day && x.day + x.at < seen[i - 1].day + seen[i - 1].at)
        for (const y of [seen[i - 1], x])
          Object.assign(y, { day: '', days: all.slice(0, 4), bad: false });
    });
    return seen
      .filter((r) => r.day || r.days || r.at || r.ats)
      .filter(
        (r, i, all) =>
          all.findIndex((x) => x.title === r.title && x.day === r.day && x.at === r.at) === i,
      )
      .slice(0, 6)
      .concat(
        rides.length && !rides.some((r) => r.day || r.days || r.at || r.ats) ? [rides[0]] : [],
      );
  }
  if (kind === 'stay') {
    const label = (re) => good.find((d) => re.test(cfBefore(s, d.i))),
      inn = label(/(check-?in|arriv\w*|from|entrada|arrivo)\b.{0,24}$/i),
      out = label(/(check-?out|depart\w*|to|until|salida|partenza)\b.{0,24}$/i),
      from =
        inn ||
        (good.length === 2 && good[0].days[0] < good[1].days[0] ? good[0] : null) ||
        (good.length === 1 && !out ? good[0] : null),
      open = times.find(
        (t) => /check-?in\b.{0,40}$/i.test(cfBefore(s, t.i, 60)) && t.at.length === 1,
      );
    return [
      make(
        'stay',
        from ||
          (good.length
            ? { days: [...new Set(good.flatMap((d) => d.days))].slice(0, 4), bad: true }
            : null),
        [],
        {
          // Asked because there are several, not because a weekday disagrees.
          bad: Boolean(from?.bad),
          title: cfName(s, 'stay').slice(0, 120),
          where: cfAddress(s),
          ref: [ref, open && `check-in from ${tpClock(open.at[0])}`].filter(Boolean).join(' · '),
        },
      ),
    ];
  }
  // A table, an entry, or something else with one day and one time.
  const p = cfPlace(s, ctx),
    named = good.filter((d) =>
      /\b(date|when|day|visit|entry|valid (on|for)|fecha|data|datum|on|for)\W{0,3}$/i.test(
        cfBefore(s, d.i),
      ),
    ),
    pool = named.length ? named : good,
    days = [...new Set(pool.flatMap((d) => d.days))],
    begins = times.filter((t) => !t.no && !t.till && !t.arr),
    said = begins.filter((t) =>
      /\b(time|start\w*|entry|slot|at|from|visit|ora|hora|heure)\b[^\n]{0,12}$/i.test(
        cfBefore(s, t.i),
      ),
    ),
    line = (t) => s.lastIndexOf('\n', t.i),
    // One said to be the start brings the others on its line: "Start times 9 am, 2 pm" is a choice.
    near = begins.filter((t) => said.some((x) => line(x) === line(t))),
    ats = [...new Set((near.length ? near : begins).flatMap((t) => t.at))].slice(0, 4),
    type = kind || (p ? 'sight' : '');
  return [
    make(type, days.length ? { days: days.slice(0, 4), bad: pool.some((d) => d.bad) } : null, ats, {
      title: p && type !== 'food' ? p.name : cfName(s, type || 'sight').slice(0, 120),
      place: p && type !== 'food' ? p.id : '',
      where: p ? '' : cfAddress(s),
    }),
  ];
}
// What the reader needs to know about the trip: its days, and its cities' and places' names.
function cfCtx() {
  const dates = rdDates(),
    cities = [...new Set(S.trip)].map((id) => C[id]).filter(Boolean);
  return {
    today: tlToday(),
    first: dates?.first || '',
    last: dates?.last || '',
    cities: cities.map((c) => ({
      id: c.id,
      name: c.name.split(' · ')[0],
      names: [
        ...new Set([...c.name.split(' · '), c.local?.name].filter((x) => x && /[a-z]/i.test(x))),
      ],
      codes: (c.arrive?.hubs || []).map((h) => h.code).filter(Boolean),
    })),
    places: cities.flatMap((c) =>
      c.items.map((p) => ({
        id: p.id,
        name: p.name,
        names: [p.name, p.local?.name || ''].filter(Boolean),
      })),
    ),
  };
}

// ---------------------------------------------------------------- on the screen
let cfFound = null; // what was read, while it is being checked; never stored
const cfButton = (cls = 'btn light') =>
  `<button type="button" class="${cls} cf-open" data-action="cf-open">${icon('receipt')} Paste a booking</button>`;
function cfOpen(text = '') {
  cfFound = null;
  tkPut(
    `<div class="tk-sheet cf-sheet"><h2>Paste a booking</h2><form class="cf-form" autocomplete="off"><div class="field"><label for="cf-text">Copy the whole confirmation and paste it here</label><textarea id="cf-text" rows="6" maxlength="${CF_MAX}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Flight, train, hotel, table or entry">${esc(text)}</textarea></div><p class="cf-say" role="status"></p><div class="tk-acts"><button type="submit" class="btn">Read it</button><button type="button" class="btn light" data-action="tk-pouch">Cancel</button></div></form><p class="tk-fine">${icon('eyeoff')}Read on this phone. Never sent, never kept</p></div>`,
    'Paste a booking',
  );
  $('#cf-text')?.focus({ preventScroll: true });
}
async function cfGo() {
  const text = $('#cf-text')?.value || '';
  // The trip's stations and airports come with its cities.
  const miss = [...new Set(S.trip)].filter((id) => C[id] && !cityReady(id));
  if (miss.length) await loadCities(miss).catch(() => {});
  if (!$('#cf-text')) return;
  const list = cfRead(text, cfCtx());
  if (!list.length) {
    $('.cf-say').innerHTML =
      `No day or time in that. Try copying more of it, or <button type="button" class="inline-link" data-action="tk-new">add it by hand</button>.`;
    return;
  }
  cfFound = list.map((x, i) => ({ ...x, i, spot: null, rows: [], skip: false, ...cfKept(x) }));
  cfDraw();
}
// The same booking pasted again changes the ticket it made, and keeps that one's pictures.
function cfKept(x) {
  const t = tkList().find(
    (t) =>
      t.kind === x.kind &&
      x.title &&
      cfFlat(t.title) === cfFlat(x.title) &&
      (t.ref === x.ref || t.day === x.day),
  );
  return { was: t?.id || '' };
}
const cfDay = (iso) =>
  dateGB(new Date(iso + 'T12:00:00Z'), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const cfPick = (x, what, list, words) =>
  `<div class="cf-ask" role="group" aria-label="${esc(words)}"><b>${icon('info')}${esc(words)}</b><div>${list
    .map(
      (v) =>
        `<button type="button" class="cf-chip" data-action="cf-pick" data-id="${x.i}" data-key="${what}" data-v="${v}">${esc(what === 'day' ? cfDay(v) : tpClock(v))}</button>`,
    )
    .join('')}</div></div>`;
function cfCard(x) {
  const ctx = cfCtx(),
    out = x.day && ctx.first && !cfInTrip(x.day, ctx),
    moves = TK_RIDES.includes(x.kind),
    place = validPlace(x.place);
  return `<fieldset class="cf-card" data-i="${x.i}"><legend>${icon(TK_KINDS[x.kind][1])}<span>${TK_KINDS[x.kind][0]}</span>${cfFound.length > 1 ? `<button type="button" class="iconbtn" data-action="cf-drop" data-id="${x.i}" aria-label="Leave out ${esc(x.title || TK_KINDS[x.kind][0])}">${icon('close')}</button>` : ''}</legend>${
    x.sure
      ? ''
      : `<div class="cf-ask" role="group" aria-label="What is it?"><b>${icon('info')}What is it?</b><div>${Object.entries(
          TK_KINDS,
        )
          .map(
            ([k, [label]]) =>
              `<button type="button" class="cf-chip" data-action="cf-pick" data-id="${x.i}" data-key="kind" data-v="${k}">${label}</button>`,
          )
          .join('')}</div></div>`
  }<div class="field"><label for="cf-title-${x.i}">What is it for?</label><input id="cf-title-${x.i}" data-cf="title" maxlength="120" value="${esc(x.title)}" placeholder="Give it a name"></div>${
    x.days
      ? cfPick(x, 'day', x.days, x.bad ? 'The weekday doesn’t match. Which day?' : 'Which day?')
      : ''
  }${x.ats ? cfPick(x, 'at', x.ats, moves ? 'When does it leave?' : 'What time?') : ''}<div class="tk-two"><div class="field"${x.days?.length > 1 ? ' hidden' : ''}><label for="cf-day-${x.i}">${x.kind === 'stay' ? 'First night' : 'Day'}</label><input id="cf-day-${x.i}" type="date" data-cf="day" value="${esc(x.day)}"></div>${
    x.kind === 'stay'
      ? ''
      : `<div class="field"${x.ats ? ' hidden' : ''}><label for="cf-at-${x.i}">${moves ? 'Leaves' : 'Time'}</label><input id="cf-at-${x.i}" type="time" data-cf="at" value="${esc(x.at)}"></div>`
  }</div>${x.kind !== 'stay' && !x.at && !x.ats ? `<p class="cf-note">${icon('clock')}No time found. Add it to get “leave by”</p>` : ''}${x.back ? `<p class="cf-note">${icon('info')}There is another date in there. A way back? Add it as its own ticket</p>` : ''}${out ? `<p class="cf-note">${icon('calendar')}Outside your trip’s days</p>` : ''}<div class="field"><label for="cf-ref-${x.i}">Booking number or note</label><input id="cf-ref-${x.i}" data-cf="ref" maxlength="200" value="${esc(x.ref)}"></div>${
    moves || place
      ? ''
      : `<div class="cf-where">${x.spot ? `<p class="tk-spot">${icon('check')}<span>${esc(x.spot.address || x.spot.label)}</span></p>` : `<button type="button" class="btn light small" data-action="cf-map" data-id="${x.i}">${icon('search')} Find on the map</button><small>Sends only its ${x.where ? 'address' : 'name'}, so you get “leave by”</small><div class="tk-found" role="status"></div>`}</div>`
  }</fieldset>`;
}
const cfReady = (x) => Boolean(x.title.trim() && x.day && !x.days && !x.ats && x.sure);
function cfDraw(focus = '') {
  const n = cfFound.length,
    left = cfFound.filter((x) => !cfReady(x)).length;
  tkPut(
    `<div class="tk-sheet cf-sheet"><h2>${left ? 'Nearly there' : n > 1 ? `Found ${n}` : 'Is this right?'}</h2><form class="cf-check" autocomplete="off">${cfFound.map(cfCard).join('')}<div class="tk-acts"><button type="submit" class="btn"${left ? ' disabled' : ''}>${n > 1 ? (n === 2 ? 'Keep both' : `Keep all ${n}`) : 'Keep it'}</button><button type="button" class="btn light" data-action="cf-open">Start again</button></div></form></div>`,
    'Check the booking',
  );
  if (focus) $(focus)?.focus({ preventScroll: true });
}
// Typed changes stay on the draft without redrawing under the finger.
function cfType(input) {
  const x = cfFound?.find((x) => String(x.i) === input.closest('.cf-card')?.dataset.i),
    k = input.dataset.cf;
  if (!x) return;
  x[k] = input.value;
  if (k === 'title') x.place = '';
  if (k === 'day' && x.day && x.days) ((x.days = null), cfDraw(`#cf-day-${x.i}`));
  else if (k === 'at' && x.at && x.ats) ((x.ats = null), cfDraw(`#cf-at-${x.i}`));
  const btn = $('.cf-check [type="submit"]'),
    left = cfFound.some((x) => !cfReady(x));
  if (btn) btn.disabled = left;
}
async function cfMap(x) {
  const box = $(`.cf-card[data-i="${x.i}"] .tk-found`),
    q = (x.where || x.title).trim();
  if (!box) return;
  if (!q) return void (box.textContent = 'Give it a name first.');
  if (!navigator.onLine) return void (box.textContent = 'The map search needs signal.');
  box.textContent = 'Looking…';
  let rows = null;
  const list = rdDayList(),
    dates = rdDates(),
    d = dates && x.day ? list[tpDays(dates.first, x.day)] : null,
    city = (d?.to || d?.city)?.id || S.trip[0];
  try {
    rows = city ? await photonFind(q, city) : [];
  } catch {
    // Said below.
  }
  if (!cfFound?.includes(x) || !box.isConnected) return;
  x.rows = rows || [];
  box.innerHTML = rows?.length
    ? rows
        .slice(0, 4)
        .map(
          (p, i) =>
            `<button type="button" data-action="cf-spot" data-id="${x.i}" data-key="${i}">${icon('pin')}<span><b>${esc(p.label)}</b><small>${esc(p.address)}</small></span></button>`,
        )
        .join('')
    : `<p>${rows ? 'Nothing found. You can add where it is later.' : 'The map search did not answer. You can add where it is later.'}</p>`;
}
function cfKeep() {
  if (!cfFound?.length || cfFound.some((x) => !cfReady(x))) return;
  const list = tkList(),
    made = [];
  for (const x of cfFound) {
    const was = list.find((t) => t.id === x.was),
      t = tkClean({
        id: was?.id || tkUid(),
        title: x.title,
        kind: x.kind,
        day: x.day,
        at: x.kind === 'stay' ? '' : x.at,
        far: x.far,
        ref: x.ref,
        place: x.place,
        spot: x.spot || was?.spot || null,
        imgs: was?.imgs || [],
      });
    if (t) made.push([t, was]);
  }
  if (
    !tkWrite([...list.filter((t) => !made.some(([m]) => m.id === t.id)), ...made.map(([t]) => t)])
  )
    return;
  for (const [t, was] of made) tkTrain(t, was);
  const bed = cfBed(made.map(([t]) => t));
  cfFound = null;
  tkPouch();
  tkChanged();
  toast(
    bed
      ? `Kept. ${bed} is your stay now.`
      : made.length > 1
        ? `${made.length} tickets kept.`
        : 'Ticket kept.',
  );
}
// A hotel found on the map, in a city with no stay yet, is where its days start from.
function cfBed(list) {
  let said = '';
  const dates = rdDates();
  for (const t of list) {
    const d = t.kind === 'stay' && t.spot && dates ? rdDayList()[tpDays(dates.first, t.day)] : null,
      c = d?.to || d?.city;
    if (!c || S.stays[c.id] || hav(c, t.spot) > 80) continue;
    S.stays[c.id] = normalStay({ ...t.spot, label: t.title });
    persist();
    if (typeof dyStayMoved === 'function') dyStayMoved(c.id);
    said = t.title;
  }
  return said;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="cf-"]');
  if (!b) return;
  const { action, id, key, v } = b.dataset;
  if (action === 'cf-open') return cfOpen();
  const x = cfFound?.find((x) => String(x.i) === id);
  if (!x) return;
  if (action === 'cf-pick') {
    x[key] = v;
    if (key === 'day') ((x.days = null), (x.bad = false));
    if (key === 'at') x.ats = null;
    if (key === 'kind') x.sure = true;
    cfDraw(`.cf-card[data-i="${id}"] [data-cf="${key === 'kind' ? 'title' : key}"]`);
  } else if (action === 'cf-drop') {
    cfFound = cfFound.filter((y) => y !== x);
    cfDraw();
  } else if (action === 'cf-map') cfMap(x);
  else if (action === 'cf-spot' && x.rows[key]) {
    x.spot = x.rows[key];
    cfDraw();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.matches?.('.cf-card [data-cf]')) cfType(e.target);
});
// Pasted is read at once; typed or edited waits for "Read it".
document.addEventListener('paste', (e) => {
  if (e.target.id === 'cf-text') setTimeout(cfGo);
});
document.addEventListener('submit', (e) => {
  if (e.target.matches?.('.cf-form')) {
    e.preventDefault();
    cfGo();
  } else if (e.target.matches?.('.cf-check')) {
    e.preventDefault();
    cfKeep();
  }
});
