// Paste a booking, get a ticket. Typing a flight's day, time and code by hand is the chore that
// leaves tickets out of the app, and the day guide is only as good as the times in it. So: copy the
// confirmation email or text, paste it, check it, keep it (src/tickets.js holds the result).
//
// - Read here, by the rules in src/bookread.js, which only a paste waits for. A booking holds names, codes and addresses, so the text goes to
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
const cfIso = (y, m, d) => {
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null;
};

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
  const here = await loadOwn().then(
    () => true,
    () => false,
  );
  if (!$('#cf-text')) return;
  if (!here) return ($('.cf-say').textContent = 'That did not load. Check your connection.');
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
