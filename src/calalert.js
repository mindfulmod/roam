// The trip's leave-by times in the phone's own calendar, so a locked phone can say "time to go".
//
// A web app can't wake a phone by itself: browsers have no alarm that works with the app closed, and
// push needs a server (docs/locked-phone-alerts.md). The calendar every phone has can. So this makes
// one calendar file (.ics) with everything that has a time, each starting when to leave.
//
//   - It is a copy: a plan changed later is not changed there. What was put in the file is kept in
//     `tr-leave-times`, so Today can say "2 changed" and the next file holds only those.
//   - Whether a calendar keeps the file's alerts is up to that calendar, and the app can't see it.
//     So nothing here promises one, and "Try one first" lets each phone show what it does.
//   - Times go in as UTC, from the clock of the city you are in, so they are right wherever it is added.
//   - Booking numbers stay out of it: calendars are often shared.

const CA_KEY = 'tr-leave-times'; // { uid: "Leave for Sushi counter, 6:45 pm" }, everything put in a file so far

function caSent() {
  try {
    // It once shared a name with the Calendar page's own choices (tr-calendar); only times end in minutes.
    const old = () =>
      Object.entries(JSON.parse(localStorage.getItem('tr-calendar') || '{}') || {}).filter(
        ([k, v]) => /-\d{7,}$/.test(k) && typeof v === 'string',
      );
    const all = JSON.parse(localStorage.getItem(CA_KEY) || 'null') || Object.fromEntries(old());
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}
// Everything still to come with a time: [{ uid, day, title, start, end, at, by, where }].
function caList(now = Date.now()) {
  const dates = rdDates(),
    out = [];
  if (!dates || dates.today > dates.last) return out;
  const list = rdDayList();
  // A flight out the evening before the first day (src/soon.js).
  const fly = lmOut(dates)[0],
    zone = budgetOrigin()?.zone;
  if (fly && zone && !nuDone(fly.day).includes(fly.id)) {
    const utc = (m) => {
        const local = Date.parse(fly.day + 'T00:00:00Z') + m * 60e3;
        return local - jlOffset(zone, local) * 60e3;
      },
      at = nuMins(fly.at),
      start = utc(lmGate(at));
    if (start > now)
      out.push({
        uid: `${fly.id}-${start / 60e3}`,
        day: fly.day,
        title: `Airport: ${fly.title}`,
        ico: 'plane',
        start,
        end: utc(at),
        at,
        by: null,
        where: '',
      });
  }
  list.forEach((d, i) => {
    const noon = new Date(dates.first + 'T12:00:00Z');
    noon.setUTCDate(noon.getUTCDate() + i);
    const day = noon.toISOString().slice(0, 10);
    if (day < dates.today) return;
    const here = d.to || d.city,
      done = nuDone(day),
      events = nuTimed(dates, list, day, 0, null).sort((a, b) => a.at - b.at),
      ride = d.to && events.find(nuRide);
    let last = null; // the timed thing before, when you go on from there and not from the stay
    for (const e of events) {
      if (done.includes(nuId(e))) continue;
      // Until the train goes you are still in the city it leaves: its stay, and its clock.
      const at = ride && e.at <= ride.at ? d.city : here,
        stay = nuPoint(S.stays[at.id]);
      if (e.go) {
        const by = nuBy(e.at, last && e.at - last.at < 240 ? last.go : stay, e.go, at);
        e.by = by == null ? null : nuFive(by);
        last = e;
      }
      const zone = e.home ? budgetOrigin()?.zone : at.tz,
        utc = (m) => {
          const local = Date.parse(day + 'T00:00:00Z') + m * 60e3;
          return zone
            ? local - jlOffset(zone, local) * 60e3
            : new Date(`${day}T00:00:00`).getTime() + m * 60e3;
        },
        start = utc(e.by ?? (e.home ? e.gate : e.at));
      if (start <= now) continue;
      out.push({
        uid: `${nuId(e)}-${start / 60e3}`.replace(/[^\w-]/g, '_'),
        day,
        title: e.home ? `Airport: ${e.title}` : e.by == null ? e.title : `Leave for ${e.title}`,
        ico: e.ico,
        start,
        end: Math.max(utc(e.at), start + 15 * 60e3),
        at: e.at,
        by: e.by ?? null,
        where: e.go?.name || e.go?.address || e.go?.label || '',
      });
    }
  });
  return out;
}
// What the calendar does not have yet, and what it has that is no longer so.
function caState() {
  const list = caList(),
    sent = caSent(),
    has = new Set(list.map((x) => x.uid)),
    now = Date.now() / 60e3;
  return {
    list,
    fresh: list.filter((x) => !sent[x.uid]),
    stale: Object.entries(sent)
      .filter(([uid]) => !has.has(uid) && Number(uid.split('-').at(-1)) > now)
      .map(([, t]) => tlStr(t, 140)),
    used: Object.keys(sent).length > 0,
  };
}

// ---------------------------------------------------------------- the file
const caText = (s) =>
  String(s)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
// Lines end at 75 bytes and go on after a space (RFC 5545), never inside a letter.
function caFold(line) {
  const enc = new TextEncoder();
  let out = '',
    n = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (n + b > 73) {
      out += '\r\n ';
      n = 1;
    }
    out += ch;
    n += b;
  }
  return out;
}
const caStamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');
function caFile(events) {
  const alarm = (min, t) => [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${caText(t)}`,
    `TRIGGER:-PT${min}M`,
    'END:VALARM',
  ];
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Tandem Roads//Trip//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      ...events.flatMap((x) => [
        'BEGIN:VEVENT',
        `UID:${x.uid}@tandemroads.com`,
        `DTSTAMP:${caStamp(Date.now())}`,
        `DTSTART:${caStamp(x.start)}`,
        `DTEND:${caStamp(x.end)}`,
        `SUMMARY:${caText(x.title)}`,
        ...(x.where ? [`LOCATION:${caText(x.where)}`] : []),
        ...(x.by != null ? [`DESCRIPTION:${caText(`${lvClock(x.at)} there`)}`] : []),
        'TRANSP:TRANSPARENT', // never shows you as busy
        ...alarm(10, x.title),
        ...alarm(0, x.title),
        'END:VEVENT',
      ]),
      'END:VCALENDAR',
    ]
      .map(caFold)
      .join('\r\n') + '\r\n'
  );
}
// True once the file has been handed over. On an iPhone's home screen app a download goes nowhere
// you can see, so there it is the share sheet; Chrome refuses to share .ics files, so elsewhere it
// is a download, which the phone offers to open.
async function caHand(events, name) {
  const text = caFile(events),
    file = new File([text], name, { type: 'text/calendar' });
  if (navigator.standalone && navigator.canShare?.({ files: [file] }))
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e?.name === 'AbortError') return false;
    }
  download(name, text, 'text/calendar');
  return true;
}

// ---------------------------------------------------------------- the sheet
const caHow = () =>
  navigator.standalone
    ? 'Save it to Files, then open it there and tap Add All.'
    : hsIos()
      ? 'Open the file from Safari’s downloads arrow, then tap Add All.'
      : 'Open the file when it has downloaded, then add the events.';
function caSheetHtml(after = '') {
  const { list, fresh, stale, used } = caState(),
    days = [...new Set(fresh.map((x) => x.day))];
  const rows = days
    .map(
      (d) =>
        `<li class="ca-day"><b>${esc(tkDayWord(d))}</b><ul>${fresh
          .filter((x) => x.day === d)
          .map(
            (x) =>
              `<li>${icon(x.ico)}<time>${esc(lvClock(x.by ?? x.at))}</time><span>${esc(x.title)}</span></li>`,
          )
          .join('')}</ul></li>`,
    )
    .join('');
  return `<div class="ca-sheet"><h2 tabindex="-1">${icon('calendar')} Leave times in your calendar</h2><p>Your phone’s calendar can tell you when it’s time to go, even with this app closed.</p>${
    after ? `<p class="ca-note" role="status">${icon('check')}<span>${esc(after)}</span></p>` : ''
  }${
    stale.length
      ? `<p class="ca-note">${icon('info')}<span>No longer right, delete from your calendar: <b>${esc(listNames(stale))}</b></span></p>`
      : ''
  }${
    fresh.length
      ? `<ul class="ca-list">${rows}</ul><button type="button" class="btn" data-action="ca-add">${icon('calendar')} Add ${used ? (fresh.length > 1 ? `the ${fresh.length} new` : 'the new one') : fresh.length > 1 ? `all ${fresh.length}` : 'it'}</button>`
      : `<p class="ca-none">${list.length ? 'Every time in your plan is in the file you made.' : 'Nothing in your plan has a time yet. Add a ticket, or a time to a stop.'}</p>`
  }<button type="button" class="btn light" data-action="ca-try">${icon('clock')} Try one first</button><p class="ca-fine">Alerts depend on your calendar’s own settings. “Try one” adds a test for 15 minutes from now, so you can see what your phone does.</p>${
    stale.length || used
      ? `<button type="button" class="btn text ca-again" data-action="ca-all">Start again with all of them</button>`
      : ''
  }</div>`;
}
function caDraw(after) {
  const at = $('.ca-sheet');
  if (at) {
    at.outerHTML = caSheetHtml(after);
    $('.ca-sheet h2')?.focus({ preventScroll: true });
  } else showModal(caSheetHtml(after), 'Leave times in your calendar');
}
async function caAdd() {
  const { fresh, list } = caState();
  if (!fresh.length || !(await caHand(fresh, 'trip-leave-times.ics'))) return;
  // Old days fall away; the ones still ahead that changed stay, to be named until they pass.
  const now = Date.now() / 60e3,
    keep = Object.entries(caSent()).filter(([uid]) => Number(uid.split('-').at(-1)) > now);
  lvSet(
    CA_KEY,
    JSON.stringify(
      Object.fromEntries([
        ...keep,
        ...list.map((x) => [x.uid, `${x.title}, ${lvClock(x.by ?? x.at)}`]),
      ]),
    ),
  );
  caDraw(caHow());
  if (location.hash.startsWith('#/trip')) rerenderTrip();
}
async function caTry() {
  const start = Math.ceil(Date.now() / 60e3 + 15) * 60e3,
    ok = await caHand(
      [
        {
          uid: `try-${start / 60e3}`,
          title: 'Tandem Roads test: time to go',
          start,
          end: start + 15 * 60e3,
          by: null,
          where: '',
        },
      ],
      'test-alert.ics',
    );
  if (ok)
    caDraw(
      `${caHow()} Then lock your phone: if nothing shows within 15 minutes, turn on alerts in your calendar’s settings.`,
    );
}

// ---------------------------------------------------------------- where it is opened from
// Today: folded in More, up front when the plan has moved on from what the calendar says.
function caTodayHtml() {
  const { list, fresh, stale, used } = caState(),
    n = Math.max(fresh.length, stale.length);
  if (!list.length && !stale.length) return '';
  return `<button type="button" class="rd-line ca-today" data-action="ca-open">${icon('calendar')}<span><b>${
    used && n ? `${n} time${n > 1 ? 's' : ''} changed` : 'Leave times in your calendar'
  }</b><small>${used ? (n ? 'Your calendar still has the old plan' : 'Up to date with your plan') : 'So a locked phone can tell you'}</small></span></button>`;
}
const caMoved = () => {
  const { fresh, stale, used } = caState();
  return used && fresh.length + stale.length > 0;
};
function caReadyRow() {
  const { list, fresh, used } = caState();
  if (!list.length) return null;
  return {
    id: 'calendar',
    ico: 'calendar',
    title: 'Leave times in your calendar',
    short: used
      ? fresh.length
        ? `${fresh.length} new or changed`
        : 'Up to date'
      : 'So a locked phone can tell you',
    more: `<div class="fd-actions"><button type="button" class="btn light small" data-action="ca-open">${icon('calendar')} ${list.length} time${list.length > 1 ? 's' : ''}</button></div>`,
  };
}
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-action^="ca-"]')?.dataset.action;
  if (a === 'ca-open') caDraw();
  else if (a === 'ca-add') caAdd();
  else if (a === 'ca-try') caTry();
  else if (a === 'ca-all') {
    lvSet(CA_KEY, '{}');
    caDraw('Delete the old ones from your calendar first, or you will have them twice.');
  }
});
