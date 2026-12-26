// Leave times in your calendar: the sheet itself. What goes in it, the file and the rows that open it
// are in src/calalert.js.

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
