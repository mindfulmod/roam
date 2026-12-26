// A cruise as it shows: the line over the days, a day's own card, Today, Ready to go and the suitcase.
// What it does to the days and to Next up is in src/cruise.js.

function czPaceHtml() {
  if (!S.cruise.on) return '';
  const z = czOn(),
    warn = czWarn();
  return `<button type="button" class="kd-pace bz-pace wg-pace" data-action="cz-open">${icon('ship')}<span><b>${esc(S.cruise.ship || 'Your cruise')}</b>${z ? `, ${czNights()} nights${z.day ? ` from ${esc(psDay(z.day))}` : ''}` : ''}</span><small>${z ? 'Change' : 'Add the ports'}</small></button>${
    warn.length
      ? `<ul class="wg-warn">${warn
          .map(
            (x) =>
              `<li>${icon('info')}<span>${esc(x.say)}</span>${x.fix ? `<button type="button" class="btn light small" data-action="cz-fix" data-id="${x.fix}">${{ fit: 'Fit the trip to it', sooner: 'Come a day sooner', longer: 'Stay a day longer' }[x.fix]}</button>` : ''}</li>`,
          )
          .join('')}</ul>`
      : ''
  }`;
}
// What Greece charges each passenger who lands, by month (data/ports.json).
function czFee(d) {
  const f = COSTS.portFees?.[d.fee],
    m = Number((d.date || S.cruise.day).slice(5, 7));
  return f && m ? f[m > 5 && m < 10 ? 2 : [4, 5, 10].includes(m) ? 1 : 0] : 0;
}
// A port day as a road: in, turn back, on board, gone.
const czStep = (now, m, ico, t, small = '', cls = '') =>
  `<li class="${m <= now ? 'past' : ''}${cls}"><i>${icon(ico)}</i><time>${esc(lvClock(m).replace(' ', '\u00a0'))}</time><span>${esc(t)}${small ? `<small>${esc(small)}</small>` : ''}</span></li>`;
function czRoad(d, now = -1) {
  const z = S.cruise;
  if (d.kind === 'on')
    return `<ol class="wg-road">${czStep(now, czTime(z.board) ?? d.to - CZ_BOARD, 'ship', z.board ? 'Board' : 'Be there about now', z.board ? '' : 'Your own time is on the boarding pass')}${czStep(now, d.to, 'wave', 'The ship leaves', 'Check-in shuts one to two hours before')}</ol>`;
  if (d.kind !== 'port') return '';
  return `<ol class="wg-road">${czStep(now, d.at, 'ship', 'The ship is in', d.how === 'tender' ? 'Small boats take you in. Get a number early' : '')}${d.go ? czStep(now, d.by, 'route', 'Turn back', d.known ? '' : 'Ride time not confirmed. Ask on board', ' cz-turn') : ''}${czStep(now, d.back, 'key', 'Back on board')}${czStep(now, d.to, 'wave', 'The ship leaves')}</ol>`;
}
function czTownHtml(d) {
  if (d.kind !== 'port') return '';
  const far = d.go && shortName(d.city) !== shortName({ name: d.name }) && shortName(d.city),
    fee = czFee(d);
  return `${d.say ? `<p class="wg-say">${icon(/train/i.test(d.say) ? 'train' : /foot|walk/i.test(d.say) ? 'walk' : 'bus')}<span><b>${esc(far ? `To ${far}` : 'Into town')}${d.known ? `, ${d.in - d.at - CZ_LAND - (d.how === 'tender' ? CZ_BOAT : 0)} min` : ''}</b><small>${esc(d.say)}${d.url ? ` ${external(d.url, 'Source ↗')}` : ''}</small></span></p>` : '<p class="muted">We couldn’t confirm the way into town. Ask on board.</p>'}${d.how === 'either' ? `<p class="muted">Some ships use small boats here. Ask on board.</p>` : ''}${fee ? `<p class="muted">Greece charges €${fee} each to land here.</p>` : ''}`;
}
const czDayHtml = (day) =>
  !day.cz
    ? ''
    : `<div class="wg-day">${czRoad(day.cz)}${czTownHtml(day.cz)}${
        day.cz.kind === 'sea'
          ? '<p class="muted">Meals and shows are on board.</p>'
          : day.cz.kind === 'off'
            ? `<p class="muted">Cases go outside your door the evening before.</p>`
            : day.cz.kind === 'port' && day.cz.go && !day.items.length
              ? '<p class="muted">Too short for a sight. Stay near the ship.</p>'
              : ''
      }${day.cz.kind === 'port' ? external(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(day.cz.q)}`, `${icon('pin')} Where the ship docks`, 'btn light small') : ''}</div>`;

// ---------------------------------------------------------------- Today
// Our own ship: at the quay with the tandem off to town, off shore with its small boat, or out at sea.
// The sun crosses the day, and at night the windows light up.
function czPic(d, mins) {
  const night = mins >= 1200 || mins < 360,
    sun = Math.round(36 + Math.max(0, Math.min(1, (mins - 360) / 840)) * 258),
    port = d.kind !== 'sea',
    boat = d.how === 'tender',
    x = port && !boat ? 116 : 72,
    ports = (y, n, from) =>
      Array.from({ length: n }, (_, i) => `<circle cx="${from + i * 11}" cy="${y}" r="1.7"/>`).join(
        '',
      ),
    ship = `<g transform="translate(${x} 0)"><g class="cz-ship"><path class="cz-white" d="M22 60h118l-6-11H34ZM36 48h92l-7-10H48ZM52 37h58l-6-9H60Z"/><path class="cz-funnel" d="M78 27l3-14h13l-1 14ZM100 27l2-9h7l-1 9Z"/><path class="cz-hull" d="M4 60h152c8 0 14-3 18-7-2 14-9 28-20 32H24C14 82 7 72 4 60Z"/><path class="cz-band" d="M9 69h158"/><g class="cz-win">${ports(54, 9, 40)}${ports(43, 7, 50)}${ports(33, 4, 63)}</g></g></g>`;
  return `<svg class="cz-pic${night ? ' night' : ''}" viewBox="0 0 330 116" aria-hidden="true" focusable="false">${
    night
      ? '<g class="cz-stars"><circle cx="24" cy="18" r="1.3"/><circle cx="66" cy="8" r="1.3"/><circle cx="238" cy="12" r="1.3"/><circle cx="292" cy="24" r="1.3"/><circle cx="312" cy="8" r="1.3"/></g><path class="cz-moon" d="M40 20a11 11 0 1 0 12 15 9 9 0 0 1-12-15Z"/>'
      : `<circle class="cz-sun" cx="${sun}" cy="${Math.round(16 + Math.abs(sun - 165) / 9)}" r="9"/>`
  }${port ? '<path class="cz-far" d="M0 72c22-22 44-26 66-14 16-10 34-8 48 4 40-8 62-22 98-16 40 6 82 12 118 2v40H0Z"/><path class="cz-town" d="M8 80V62h9v-8l6-6 6 6v14h8V60h10v20ZM54 80V66h12v14Z"/>' : ''}<path class="cz-sea" d="M0 80c18-5 32 4 52 0s34-4 54 0 34 4 54 0 34-4 54 0 34 4 54 0 40-4 62 0v36H0Z"/>${ship}${
    boat
      ? '<g class="cz-boat"><path d="M22 92h34l-5 9H28Z"/><path class="cz-white" d="M30 86h16v6H30Z"/></g>'
      : port
        ? '<path class="cz-quay" d="M0 90h108l8 26H0Z"/><path class="cz-rope" d="M100 90q14 6 26-12"/><g class="cz-bike"><circle cx="30" cy="96" r="7"/><circle cx="62" cy="96" r="7"/><path d="M30 96l8-10h12l9-3M38 86l5 10h8l0-10M59 82l3 14M36 83h5M48 83h5M57 81l5-1"/></g>'
        : ''
  }<path class="cz-wave" d="M0 98c20-5 36 4 58 0s36-4 58 0 36 4 58 0 36-4 58 0 36 4 98-2M190 109c18-4 30 3 48 0s34-4 60 0"/></svg>`;
}
function czTodayHtml(d) {
  if (!d) return '';
  const mins = nuMins(tlNow()),
    // The ship may stay on the clocks of where it set out.
    zone = (c) => (c?.tz ? jlOffset(c.tz, Date.parse(`${d.date}T12:00:00Z`)) : null),
    moved = d.kind === 'port' && !d.lost && zone(d.city) !== zone(C[S.cruise.city]),
    line = (ico, b, small) =>
      `<p class="wg-say">${icon(ico)}<span><b>${esc(b)}</b><small>${esc(small)}</small></span></p>`,
    say =
      d.kind === 'port' && mins >= d.at && mins < d.by
        ? line('camera', 'Got a photo of today’s sheet?', 'It has the port agent’s number')
        : '';
  return `<section class="cz-today" aria-label="${esc(czTitle(d))}">${czPic(d, mins)}${mins < d.to ? czRoad(d, mins) : ''}${mins < d.by ? czTownHtml(d) : ''}${moved ? line('clock', 'Go by the ship’s clock', 'It can differ from the time here and on your phone') : ''}${say}${d.kind === 'port' && mins >= d.by - 60 && mins < d.to + 180 && !nuDone(d.date).includes('cz-back') ? `<button type="button" class="btn light small" data-action="cz-late">${icon('shield')} Running late, or missed the ship?</button>` : ''}${d.kind === 'sea' ? line('phone', 'Phone in flight mode', 'The ship’s own phone network can cost a lot') : ''}</section>`;
}
// The evening before: tomorrow's port, or the ship itself.
function czTomorrow(date) {
  const d = czAt(tpShift(date, 1));
  return !d
    ? ''
    : `<p class="rd-line rd-next">${icon('ship')}<span>Tomorrow: ${esc(d.kind === 'port' ? d.name : czTitle(d))}<br><small>${esc(d.kind === 'on' ? 'Check in online, tags on the cases' : d.kind === 'off' ? 'Cases outside the door tonight. Check your bill' : czSub(d))}</small></span></p>`;
}

// ---------------------------------------------------------------- Ready to go, and the suitcase
function czReadyRow() {
  if (!S.cruise.on) return null;
  const z = czOn(),
    ports = czDays().filter((d) => d.kind === 'port');
  return {
    id: 'cruise',
    ico: 'ship',
    title: S.cruise.ship || 'Your cruise',
    short: !z ? 'Add the ports and hours' : 'Check in online, print the bag tags',
    due: 30,
    more: `${z ? `<ul class="qg-list"><li>Ask the line which papers each port needs, even if you stay on board.</li><li>${ports.length} port${ports.length === 1 ? '' : 's'}: save places there and they lead that day.</li><li>The ship waits for its own tours. It does not wait for you on your own. ${external('https://www.royalcaribbean.com/faq/questions/will-the-ship-wait-for-guests-on-a-shore-excursion', 'Royal Caribbean ↗')}</li></ul>` : ''}<button type="button" class="btn light small" data-action="cz-open">${icon('ship')} Open the cruise</button>`,
  };
}
const czPackRows = () =>
  S.cruise.on
    ? [
        {
          id: 'cz-hand',
          ico: 'ship',
          title: 'Clothes for the first night, in your hand bag',
          why: [],
        },
        {
          id: 'cz-sick',
          ico: 'tummy',
          title: 'Seasickness pills: ask a pharmacist first',
          why: [],
        },
        {
          id: 'cz-copy',
          ico: 'passport',
          title: 'A copy of your passport, for days ashore',
          why: [],
        },
      ]
    : [];
// Beside the travel insurance (src/insure.js).
const czInsure = () =>
  S.cruise.on
    ? `<p class="en-warn">${icon('ship')}<span>Say it is a cruise: cover for care on board, being flown off, and missing the ship. ${external('https://travel.gc.ca/travelling/health-safety/advice-for-travellers/cruise-travel', 'Government of Canada ↗')}</span></p>`
    : '';
