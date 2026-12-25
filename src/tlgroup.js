// The screens for logging a trip together, on #/log and around it: choosing which log you are
// on, starting a shared trip from your plan, inviting friends to travel and saying yes to them,
// joining and leaving, suggesting a change to someone else's stop and answering one, "I wasn't
// there", hiding a photo from viewers, and the shared trip as a story. The data and the sending
// are in tlsync.js. Everything other people wrote is escaped before it is shown.
const TG_GROUP = { id: 'group', name: 'the group', color: '#7c7468', ghost: true };

// Which log #/log shows: a shared trip, or the one kept on this phone.
function tgPickLog(params) {
  if (!bkSignedIn()) return '';
  const d = tsStore(),
    want = params?.get?.('trip');
  // "phone" names the log kept on this phone, whatever was picked before.
  if (want === 'phone') {
    if (d.pick !== 'phone') tsPick('phone');
    return '';
  }
  if (tsId(want) && (tsTrip(want) || d.trips[want])) {
    if (d.pick !== want) tsPick(want);
    return want;
  }
  if (d.pick === 'phone') return '';
  if (d.pick && (tsTrip(d.pick) || d.trips[d.pick])) return d.pick;
  // Never chosen: the shared trip happening today, else this phone.
  const today = tlToday(),
    now = tsTrips().find((t) => t.starts && t.starts <= today && (!t.ends || t.ends >= today));
  return now ? now.id : '';
}
const tgName = (log, id) =>
  id === tsMe() ? 'you' : log.travellers.find((t) => t.id === id)?.name || 'someone who left';
// Each traveller's colour on this trip. Six colours picked from the account id would clash on
// most trips of four, so a clash moves the later id (in id order, the same on every phone) to
// the next colour nobody on the trip has.
const tgColors = new WeakMap();
function tgColor(log, id) {
  let map = tgColors.get(log);
  if (!map) {
    map = new Map();
    const taken = new Set();
    for (const t of [...log.travellers].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      let c = acctColor(t.id);
      for (let i = ACCT_COLORS.indexOf(c), n = 0; taken.has(c) && n < ACCT_COLORS.length; n++)
        c = ACCT_COLORS[(i + n + 1) % ACCT_COLORS.length];
      taken.add(c);
      map.set(t.id, c);
    }
    tgColors.set(log, map);
  }
  return map.get(id) || acctColor(id);
}
// A small face: the person's initial in their colour, or the group's for someone who left.
const tgFace = (log, id) => {
  const t = id && log.travellers.find((x) => x.id === id);
  return stAvatar(
    t ? { id, name: t.name, color: tgColor(log, id) } : { ...TG_GROUP, name: 'Someone who left' },
    'tiny',
  );
};
function tgNames(list) {
  const out = list.map((x) => (x === 'you' ? 'you' : x));
  const s = listNames(out);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------- the top of the log
function tgBarHtml() {
  if (!BK.on) return '';
  if (!bkSignedIn())
    return `<p class="tg-signin">${icon('friends')} <span>Travelling with friends? <a class="inline-link" href="#/signin?next=log">Sign in</a> to log the trip together, each from your own phone.</span></p>`;
  const trips = tsTrips(),
    pick = TL?.shared || 'phone',
    needs = tsNeeds();
  const chips =
    `<button class="chip ${pick === 'phone' ? 'active' : ''}" data-action="tg-log" data-id="phone" aria-pressed="${pick === 'phone'}">On this phone</button>` +
    trips
      .map(
        (t) =>
          `<button class="chip ${pick === t.id ? 'active' : ''}" data-action="tg-log" data-id="${t.id}" aria-pressed="${pick === t.id}">${icon('friends')}<span>${esc(t.title)}</span></button>`,
      )
      .join('') +
    // Short once a shared trip is in the row, so three chips fit across a phone.
    (trips.length
      ? `<button class="chip tg-new" data-action="tg-start" aria-label="Start another trip with friends">${icon('plus')}<span>New trip</span></button>`
      : `<button class="chip tg-new" data-action="tg-start">${icon('plus')}<span>Log with friends</span></button>`);
  const invites = (needs?.invites || [])
    .map(
      (i) =>
        `<section class="lg-card tg-invite"><p class="lg-kicker">${icon('friends')} Trip invite</p><h2>${esc(i.by)} invited you to travel on “${esc(i.title)}”</h2><p class="muted">${i.ready ? 'Join and you log it together, each from your own phone. Everyone on the trip sees what you add.' : 'Everyone already on the trip says yes to a new traveller first. You can join once they have.'}</p><div class="lg-row"><button class="btn" data-action="tg-join" data-id="${i.trip}" ${i.ready ? '' : 'disabled'}>Join the trip</button><button class="btn ghost" data-action="tg-no" data-id="${i.trip}">No thanks</button></div></section>`,
    )
    .join('');
  return `<nav class="chips tg-logs" aria-label="Which log">${chips}</nav>${invites}`;
}
// Who is on the shared trip, and anyone waiting for your yes to join it.
function tgPeopleHtml() {
  const v = TL?.view;
  if (!v) return '';
  const log = v.log,
    on = log.travellers.filter((t) => t.status === 'active'),
    asked = log.travellers.filter((t) => t.status === 'invited'),
    who = on.length < 2 ? 'Only you so far' : tgNames(on.map((t) => tgName(log, t.id))),
    waiting = asked.length
      ? ` · ${listNames(asked.map((t) => t.name))} ${asked.length === 1 ? 'is' : 'are'} invited`
      : '';
  return (
    `<div class="tg-people"><span class="tg-faces">${on.map((t) => stAvatar({ ...t, color: tgColor(log, t.id) }, 'tiny')).join('')}</span><span>${esc(who + waiting)}</span><button class="inline-link" data-action="tg-people">${on.length < 2 && !asked.length ? 'Invite friends' : 'Who’s on it'}</button></div>` +
    tgAsksHtml(TL.shared)
  );
}
// Friends waiting for your yes to join a trip: over its log, and over its plan.
const tgAsksHtml = (trip) => {
  const list = (tsNeeds()?.approvals || []).filter((a) => a.trip === trip),
    ids = list.map((a) => a.id);
  // A big family asks one by one; you can let them all in together, each named.
  if (list.length > 1) {
    const by = [...new Set(list.map((a) => a.by))];
    return `<p class="tg-ask">${icon('friends')} <span><strong>${esc(listNames(list.map((a) => a.name)))}</strong> would like to join (${esc(listNames(by))} asked). Everyone on the trip says yes first.</span><button class="btn small" data-action="tg-yes" data-id="${ids.join(' ')}" data-trip="${trip}">Yes to all ${ids.length}</button></p><details class="tg-each"><summary>One by one</summary>${list.map((a) => tgAskHtml(a, trip)).join('')}</details>`;
  }
  return list.map((a) => tgAskHtml(a, trip)).join('');
};
const tgAskHtml = (a, trip) =>
  `<p class="tg-ask">${icon('friends')} <span><strong>${esc(a.name)}</strong> would like to join (${esc(a.by)} asked). Everyone on the trip says yes first.</span><button class="btn small" data-action="tg-yes" data-id="${a.id}" data-trip="${trip}">Say yes</button></p>`;
// Saved on the phone, and whether it has reached everyone yet.
function tgSavedHtml() {
  const trip = TL?.shared;
  if (!trip) return '';
  const n = tsWaiting(trip);
  if (!n) return `${icon('check')} Sent<span class="tl-saved-where"> to everyone</span>`;
  // Bars showing but nothing gets through (trains, thick walls) counts as no signal too.
  if (!navigator.onLine || tsRetryWait)
    return `${icon('clock')} Saved here<span class="tl-saved-where"> · sends later</span>`;
  return `${icon('upload')} Sending ${n}<span class="tl-saved-where"> ${n === 1 ? 'change' : 'changes'}</span>`;
}
function tgSyncLine() {
  const el = $('#tl-sync');
  if (el && TL?.shared) el.innerHTML = tgSavedHtml();
}
const TG_WHAT = {
  place: 'a place you added',
  stop: 'a stop you logged',
  edit: 'a change to a stop',
  close: 'a leaving time',
  unstop: 'removing a stop',
  photo: 'a photo',
  rephoto: 'a photo’s caption',
  unphoto: 'removing a photo',
  hide: 'hiding a photo',
  show: 'showing a photo again',
  fix: 'your suggestion',
  unfix: 'taking back a suggestion',
  answer: 'your answer to a suggestion',
  away: '“I wasn’t there”',
  back: '“I was there after all”',
};
function tgStuckHtml() {
  const list = tsStuck(TL?.shared);
  if (!list.length) return '';
  return `<section class="tg-stuck" role="alert"><h3>${list.length === 1 ? 'One change was not sent' : `${list.length} changes were not sent`}</h3><ul>${list
    .map(
      (s) =>
        `<li><span><strong>${esc(TG_WHAT[s.op.k] || 'A change')}</strong>: ${esc(s.why)}</span><span class="tg-stuck-acts"><button class="btn small" data-action="tg-retry" data-id="${s.at}">Try again</button><button class="btn small ghost" data-action="tg-drop" data-id="${s.at}">Remove it</button></span></li>`,
    )
    .join('')}</ul></section>`;
}

// ---------------------------------------------------------------- one stop in the list
// Who logged it, who was there (when not everyone), each person's note, and suggestions.
function tgStopMeta(s) {
  const log = TL.view.log,
    me = tsMe(),
    active = log.travellers.filter((t) => t.status === 'active').map((t) => t.id),
    loggers = s.loggers.filter(Boolean);
  let line = loggers.length
    ? `<span class="st-by" title="Logged by ${esc(tgNames(loggers.map((id) => tgName(log, id))))}">${loggers.map((id) => tgFace(log, id)).join('')}<span class="sr-only">${esc(tgNames(loggers.map((id) => tgName(log, id))))} logged it</span></span>`
    : `<span class="st-by" title="Logged by someone who left">${stAvatar(TG_GROUP, 'tiny')}<span class="sr-only">Someone who left logged it</span></span>`;
  if (s.away) line += ' · <em class="tg-away-note">you weren’t there</em>';
  else if (s.people.length < active.length)
    line += ` · ${esc(tgNames(s.people.map((id) => tgName(log, id))))} ${s.people.length === 1 && s.people[0] !== me ? 'was' : 'were'} there`;
  const notes = s.notes
    .map(
      (n) =>
        `<p class="tg-note">${s.notes.length > 1 || n.by !== s.by ? `<b>${esc(tgNames([tgName(log, n.by)]))}:</b> ` : ''}${esc(n.text)}</p>`,
    )
    .join('');
  return `<span class="tg-by">${line}</span>${notes}${tgFixesHtml(s)}`;
}
const tgWhen = (c) =>
  [
    c.place ? `at ${esc(tgPlaceName(c.place))}` : '',
    c.day ? esc(stDate(c.day, { weekday: 'short', day: 'numeric', month: 'short' })) : '',
    c.in && c.out
      ? `${tpClock(c.in)} to ${tpClock(c.out)}`
      : c.in
        ? `from ${tpClock(c.in)}`
        : c.out
          ? `until ${tpClock(c.out)}`
          : '',
  ]
    .filter(Boolean)
    .join(', ');
function tgPlaceName(id) {
  if (P[id]) return P[id].name;
  return TL?.view?.log.places.find((p) => p.id === id)?.name || 'another place';
}
function tgFixesHtml(s) {
  const log = TL.view.log,
    me = tsMe(),
    mineRows = new Set(s.rows.filter((r) => r.by === me || !r.by).map((r) => r.id));
  return s.fixes
    .filter(
      (c) => c.status === 'open' || (c.by === me && Date.now() - Date.parse(c.at) < 14 * 864e5),
    )
    .map((c) => {
      const what = c.remove ? 'removing it' : tgWhen(c) || 'a change',
        why = c.reason ? ` <q>${esc(c.reason)}</q>` : '';
      if (c.status !== 'open')
        return c.by === me
          ? `<p class="tg-fix done">${icon('check')} ${c.status === 'accepted' ? 'Your suggestion was taken' : `${esc(tgNames([tgName(log, s.by)]))} kept their version`}: ${what}</p>`
          : '';
      if (c.by === me)
        return `<p class="tg-fix mine">${icon('clock')} <span>You suggested ${what}. Waiting for ${esc(tgName(log, s.rows.find((r) => r.id === c.stop)?.by))}.</span><button class="inline-link" data-action="tg-unfix" data-id="${c.id}">Take back</button></p>`;
      if (mineRows.has(c.stop))
        return `<div class="tg-fix ask"><p>${tgFace(log, c.by)} <span><strong>${esc(tgNames([tgName(log, c.by)]))}</strong> suggests ${what}.${why}</span></p><div class="tg-fix-acts"><button class="btn small" data-action="tg-take" data-id="${c.id}">Take it</button><button class="btn small ghost" data-action="tg-keep" data-id="${c.id}">Keep mine</button></div></div>`;
      return `<p class="tg-fix other">${tgFace(log, c.by)} ${esc(tgNames([tgName(log, c.by)]))} suggested ${what}.</p>`;
    })
    .join('');
}
// Photos in a shared log open a sheet of their own, and say when they are hidden from viewers.
const tgStrip = (s) =>
  s.photos.length
    ? `<div class="tl-strip">${s.photos.map((x) => `<button class="tg-shot ${x.hidden ? 'hid' : ''}" data-action="tg-photo" data-id="${x.id}" aria-label="Open the photo${x.hidden ? ', hidden from viewers' : ''}">${tlpImg(x.id)}${x.hidden ? `<i>${icon('eyeoff')}</i>` : ''}</button>`).join('')}</div>`
    : '';
// Whether you change a stop yourself or suggest the change to whoever logged it.
const tgCanEdit = (s) => !s.rows || s.rows.some((r) => r.by === tsMe() || !r.by);

// ---------------------------------------------------------------- someone else's stop
// Your own note and photos, "I wasn't there", and a change suggested to whoever logged it.
function tgSuggest(uid) {
  const s = TL.log.stops.find((x) => x.uid === uid);
  if (!s) return;
  const log = TL.view.log,
    who = esc(tgNames([tgName(log, s.by)])),
    logged = s.rows.some((r) => r.by === tsMe());
  TL.fixing = { uid, place: '' };
  showModal(
    `<div class="modalcontent lg-modal tl-modal tg-fixsheet"><h2 id="modal-heading">${esc(s.name)}</h2><p class="lead">${esc(stDate(s.date, { weekday: 'long', day: 'numeric', month: 'long' }))} · ${tpClock(s.in)}${s.out ? ' to ' + tpClock(s.out) : ''} · logged by ${who}</p>` +
      `<form class="tg-mynote"><label class="tl-note">Your note<textarea name="note" maxlength="600" rows="2" placeholder="What happened here?">${esc(s.note)}</textarea></label><button class="btn small">Save my note</button></form>` +
      `<div class="tl-fixphotos tg-more"><span>Photos <small>${s.photos.length} of ${TLP_MAX}</small></span>${tgStrip(s)}${tlAddPhoto(s)}</div>` +
      (logged
        ? ''
        : `<div class="tg-more"><button class="st-act" data-action="tg-away" data-id="${s.uid}">${icon(s.away ? 'check' : 'close')}<span>${s.away ? 'I was there after all' : 'I wasn’t there'}</span></button><p class="filter-note">Only the travellers see who was where.</p></div>`) +
      `<h3 class="tg-fixhead">Suggest a change to ${who}</h3><form class="lg-times tg-fix" data-id="${s.uid}"><p class="muted tl-note">${who} logged this stop, so a change to it goes to them. They can take it or keep theirs.</p><label>Arrived<input type="time" name="in" value="${s.in}" required></label><label>Left<input type="time" name="out" value="${s.out}"></label><label class="tl-note">Day<input type="date" name="day" value="${s.date}" required></label><div class="tl-note tg-fixplace"><span>Place</span><strong id="tg-fixplace">${esc(s.name)}</strong><button type="button" class="inline-link" data-action="tg-fix-place">It was somewhere else</button></div><label class="tl-note">Why <small>(optional)</small><input name="reason" maxlength="200" placeholder="We got there earlier" autocomplete="off"></label><div class="actions"><button class="btn">Suggest it</button><button type="button" class="btn text" data-action="tg-fix-remove" data-id="${s.uid}">Suggest removing it</button></div></form></div>`,
    s.name,
  );
  tlpFill($('.tg-fixsheet'));
}
function tgSuggestSend(f) {
  const s = TL.log.stops.find((x) => x.uid === f.dataset.id),
    v = Object.fromEntries(new FormData(f));
  if (!s) return;
  const row = s.rows[0],
    tin = tlTime(v.in),
    out = tlTime(v.out),
    day = validDate(v.day) ? v.day : s.date,
    place = TL.fixing?.uid === s.uid ? TL.fixing.place : '';
  if (!tin) return toast('Add the time you arrived.');
  if (out && stMins(out) <= stMins(tin))
    return toast('The leaving time has to be after the arrival.');
  const fix = {
    id: tsUuid(),
    stop_id: row.id,
    place_id: place || null,
    day: day !== s.date ? day : null,
    arrived_at: tin !== s.in ? tin : null,
    left_at: out && out !== s.out ? out : null,
    remove: false,
    reason: tlStr(v.reason, 200) || null,
  };
  if (!fix.place_id && !fix.day && !fix.arrived_at && !fix.left_at)
    return toast('Change a time, the day or the place first.');
  closeModal('user');
  tgQueue([{ k: 'fix', row: fix }], `Suggested to ${tgName(TL.view.log, row.by)}.`);
}
function tgQueue(ops, msg) {
  const ok = tsQueue(TL.shared, ops);
  tgRedraw();
  if (!ok || !ops.length) return;
  toast(msg, {
    label: 'Undo',
    run() {
      if (!TL?.shared) return;
      tsQueue(TL.shared, tsInvert(ops));
      tgRedraw();
    },
  });
}
function tgRedraw() {
  if (!TL?.shared) return;
  const v = tsVisits(TL.shared);
  if (!v) return renderTripLog(TL.day);
  tsShow(v);
}
// The page's title and the bar under it, as the trip's latest news has them.
function tgHead() {
  const t = $('#tl-title'),
    bar = $('#tg-bar'),
    title = TL.view?.log.trip.title || tsTrip(TL.shared)?.title || 'Our trip';
  if (t && t.textContent !== title) t.textContent = title;
  if (bar) bar.innerHTML = tgBarHtml() + tgPeopleHtml();
}

// ---------------------------------------------------------------- a photo
function tgPhoto(id) {
  const v = TL.view,
    s = v.visits.find((x) => x.photos.some((p) => p.id === id)),
    p = s?.photos.find((x) => x.id === id);
  if (!p) return;
  const log = v.log,
    who = esc(tgNames([tgName(log, p.by)])),
    hid = p.hidden
      ? p.hiddenByMe
        ? 'You hid it from viewers. Only you can show it again.'
        : 'Someone on the trip hid it from viewers. Travellers still see it.'
      : 'Viewers will see it once everyone on the trip agrees to share the trip.';
  showModal(
    `<div class="modalcontent tg-photosheet"><h2 id="modal-heading" class="sr-only">Photo</h2><figure>${tlpImg(p.id, 'big')}<figcaption>${tgFace(log, p.by)} <span>${p.caption ? esc(p.caption) + ' · ' : ''}${who}${p.t ? ' · ' + tpClock(p.t) : ''} · ${esc(s.name)}</span></figcaption></figure><p class="tg-hidnote">${icon(p.hidden ? 'eyeoff' : 'eye')} ${hid}</p><div class="actions">${p.hidden ? (p.hiddenByMe ? `<button class="btn ghost" data-action="tg-show" data-id="${p.id}">${icon('eye')} Show to viewers</button>` : '') : `<button class="btn ghost" data-action="tg-hide" data-id="${p.id}">${icon('eyeoff')} Hide from viewers</button>`}${p.mine ? `<button class="btn text tl-remove" data-action="tg-unphoto" data-id="${p.id}">Remove the photo</button>` : ''}<button class="btn" data-action="close-modal">Done</button></div></div>`,
    'Photo',
  );
  tlpFill($('.tg-photosheet'));
}

// ---------------------------------------------------------------- people
let tgOn = ''; // the trip the sheet is about, opened from the log or from the plan
async function tgPeople(trip = TL?.shared || PL?.trip) {
  if (!tsId(trip)) return;
  tgOn = trip;
  showModal(
    `<div class="modalcontent"><h2 id="modal-heading">Who’s on this trip</h2><p class="lead">Loading…</p></div>`,
    'Who is on this trip',
  );
  const [a] = await Promise.all([
      acctLoad().catch(() => null),
      TL?.shared === trip ? null : tsPullLog(trip).catch(() => null),
    ]),
    log = tsLog(trip);
  if (!log || tgOn !== trip || !$('.modal-backdrop')) return;
  const on = new Set(log.travellers.map((t) => t.id)),
    friends = (a?.people || []).filter((p) => p.relation === 'friend' && !on.has(p.id)),
    asks = (tsNeeds()?.approvals || []).filter((x) => x.trip === trip);
  const body =
    `<ul class="tg-who">${log.travellers
      .map(
        (t) =>
          `<li>${stAvatar({ ...t, color: tgColor(log, t.id) })}<span><strong>${esc(t.name)}${t.id === tsMe() ? ' (you)' : ''}</strong><small>${t.status === 'active' ? 'Travelling' : 'Invited, not joined yet'}</small></span>${asks.some((x) => x.id === t.id) ? `<button class="btn small" data-action="tg-yes" data-id="${t.id}">Say yes</button>` : ''}</li>`,
      )
      .join('')}</ul>` +
    `<h3>Invite a friend to travel</h3>${
      friends.length
        ? `<ul class="tg-who">${friends.map((p) => `<li>${acctAvatar(p)}<span><strong>${esc(p.name)}</strong></span><button class="btn small ghost" data-action="tg-invite" data-id="${p.id}">Invite</button></li>`).join('')}</ul>`
        : `<p class="muted">${a?.people?.some((p) => p.relation === 'friend') ? 'All your friends are on this trip already.' : 'No friends to invite yet.'}</p>`
    }<button class="lg-try vw-door tg-newlink" data-action="acct-invite" data-trip="${trip}">${icon('link')}<span><strong>Invite someone new</strong><small>A link for a friend who is not on Tandem Roads yet. Joining makes you friends and asks them onto this trip.</small></span>${icon('arrow')}</button><p class="filter-note">Everyone says yes before someone joins.</p>` +
    `<button class="lg-try vw-door" data-action="vw-share" data-trip="${trip}">${icon('eye')}<span><strong>Who else can see the story</strong><small>Friends who did not travel, once every one of you says yes.</small></span>${icon('arrow')}</button>` +
    `<div class="actions"><button class="btn" data-action="close-modal">Done</button><button class="btn text tl-remove" data-action="tg-leave">Leave this trip</button></div>`;
  $('.modal-backdrop .modalcontent').innerHTML =
    `<h2 id="modal-heading">Who’s on “${esc(log.trip.title)}”</h2>` + body;
}

// Before leaving: what goes, what stays, and money still between you.
function tgLeaveAsk() {
  const t = tsLog(tgOn)?.trip,
    plan = plView(tgOn),
    owe = plan && geMine(plan).length ? geEvenLine(plan) : '';
  if (!t) return;
  showModal(
    `<div class="modalcontent"><h2 id="modal-heading">Leave “${esc(t.title)}”?</h2><p class="lead">Your photos and notes on it are deleted for everyone. The stops you logged stay, without your name. This cannot be undone.</p>${owe ? `<p class="lead"><b>Even up first:</b> ${esc(owe)}. You won’t see this once you have left.</p>` : ''}<div class="actions"><button class="btn" data-action="close-modal">Stay on the trip</button><button class="btn ghost" data-action="tg-leave-go">Leave the trip</button></div></div>`,
    'Leave the trip',
  );
}

// ---------------------------------------------------------------- starting a shared trip
function tgPlanDates() {
  if (!S.startDate || !S.trip.length) return { starts: '', ends: '' };
  const d = new Date(S.startDate + 'T12:00:00');
  d.setDate(d.getDate() + totalDays() + transferDays() - 1);
  return { starts: S.startDate, ends: tlToday(d) };
}
async function tgStart() {
  if (!bkSignedIn()) return void (location.hash = `#/signin?next=${TL ? 'log' : 'trip'}`);
  if (!navigator.onLine)
    return toast('Starting a shared trip needs signal. Your log keeps working here meanwhile.');
  showModal(
    `<div class="modalcontent"><h2 id="modal-heading">Travel with friends</h2><p class="lead">Loading…</p></div>`,
    'Travel with friends',
  );
  const a = await acctLoad().catch(() => null);
  if (!$('.modal-backdrop')) return;
  const friends = (a?.people || []).filter((p) => p.relation === 'friend'),
    { starts, ends } = tgPlanDates(),
    title = S.trip.length
      ? listNames(S.trip.map((id) => shortName(C[id]))).slice(0, 80)
      : 'Our trip',
    here = tpBringable(starts, ends).length;
  $('.modal-backdrop .modalcontent').innerHTML =
    `<h2 id="modal-heading">Travel with friends</h2><p class="lead">Plan it and log it together, each from your own phone. Only you travellers see it.</p>` +
    `<form class="tg-start acct-form"><div class="field"><label for="tg-title">Trip name</label><input id="tg-title" name="title" maxlength="80" required value="${esc(title)}" autocomplete="off"></div><div class="tg-dates"><div class="field"><label for="tg-from">From</label><input id="tg-from" type="date" name="starts" value="${starts}"></div><div class="field"><label for="tg-to">To</label><input id="tg-to" type="date" name="ends" value="${ends}"></div></div>` +
    `<fieldset class="field tg-friends"><legend>Who’s coming</legend>${
      friends.length
        ? friends
            .map(
              (p) =>
                `<label class="tg-friend"><input type="checkbox" name="who" value="${p.id}">${acctAvatar(p)}<span>${esc(p.name)}</span></label>`,
            )
            .join('')
        : '<p class="muted">Next, you get a link to send each friend.</p>'
    }${friends.length ? '<small>They get an invite. Everyone on a trip says yes to each new traveller.</small>' : ''}</fieldset>` +
    (S.trip.length
      ? `<label class="tg-bring"><input type="checkbox" name="plan" checked><span>It’s the trip planned on this phone (${esc(tpCities(S.trip))}), so the plan joins it</span></label>`
      : '') +
    (here
      ? `<label class="tg-bring"><input type="checkbox" name="bring" checked><span>Move the ${here} ${here === 1 ? 'place' : 'places'} logged on this phone for these dates into it, with their photos</span></label>`
      : '') +
    `<p class="acct-problem" role="alert" hidden></p><div class="actions"><button class="btn" type="submit">Start the trip</button><button class="btn text" type="button" data-action="close-modal">Cancel</button></div></form>`;
}
async function tgStartSend(f) {
  const v = new FormData(f),
    title = tlStr(v.get('title'), 80),
    starts = validDate(v.get('starts')) ? v.get('starts') : null,
    ends = validDate(v.get('ends')) ? v.get('ends') : null,
    who = v.getAll('who').filter((x) => BK_UUID.test(x)),
    problem = (t) => acctShowProblem(f, t);
  if (!title) return problem('Give the trip a name.');
  if (starts && ends && ends < starts) return problem('The trip has to end after it starts.');
  const btn = f.querySelector('[type=submit]');
  btn.disabled = true;
  const r = await bkRpc('create_trip', { p_title: title, p_starts_on: starts, p_ends_on: ends });
  if (!r.ok || !tsId(r.data)) {
    btn.disabled = false;
    return problem(bkProblem(r));
  }
  const trip = r.data,
    me = tsMe();
  // The plan on this phone joins the trip: one trip with a plan, a log and a story (trips.js).
  if (v.get('plan') && S.trip.length) {
    S.with = trip;
    persist();
  }
  tsEdit((d) => {
    d.trips[trip] = { sent: [], fresh: true };
    d.list.unshift({ id: trip, title, starts: starts || '', ends: ends || '', version: 0, n: 1 });
    d.pick = trip;
  });
  let missed = 0;
  for (const id of who) {
    const x = await bkAdd('trip_travellers', {
      trip_id: trip,
      account_id: id,
      status: 'invited',
      invited_by: me,
    });
    if (!x.ok) missed++;
  }
  const moved = v.get('bring')
    ? await tsBringLocal(trip, tpBringable(starts || '', ends || ''))
    : 0;
  await tsPullLog(trip);
  closeModal('user');
  // A trip still to come is planned first: its plan opens, not its log.
  if (starts && starts > tlToday()) {
    await plPull(trip);
    tripTab = 'together';
    const to = S.with === trip ? '#/trip' : `#/plan/${trip}`;
    if (location.hash === to) renderTrip();
    else location.hash = to;
  } else if (location.hash.startsWith('#/log')) renderTripLog('', new URLSearchParams({ trip }));
  else location.hash = `#/log?trip=${trip}`;
  // Nobody picked: the next thing is to ask them along.
  if (!who.length) setTimeout(() => tgPeople(trip), 400);
  toast(
    [
      `“${title}” is ready.`,
      who.length - missed
        ? `${who.length - missed} ${who.length - missed === 1 ? 'friend gets' : 'friends get'} an invite.`
        : '',
      missed
        ? `${missed} ${missed === 1 ? 'invite' : 'invites'} could not be sent; try again from “Who’s on it”.`
        : '',
      moved > 0 ? `${moved} ${moved === 1 ? 'place' : 'places'} moved in.` : '',
    ]
      .filter(Boolean)
      .join(' '),
    null,
    6000,
  );
}

// ---------------------------------------------------------------- the shared trip as a story
const TG_STORY = /^t-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
async function tgStoryBuild(trip) {
  const v = tsVisits(trip);
  if (!v?.visits.length) return null;
  const log = v.log,
    me = tsMe(),
    people = log.travellers
      .filter((t) => t.status === 'active')
      .map((t) => ({
        id: t.id,
        name: t.id === me ? `${t.name} (you)` : t.name,
        color: tgColor(log, t.id),
      })),
    who = (id) => (people.some((t) => t.id === id) ? id : TG_GROUP.id),
    shots = v.visits.flatMap((s) => s.photos);
  await Promise.all(
    shots.map(async (x) => {
      try {
        if (!tlpUrls[x.id]) {
          const rec = (await tsFileGet(x.id).catch(() => null)) || (await tsFetchPhoto(trip, x.id));
          if (rec?.blob) tlpUrls[x.id] = URL.createObjectURL(rec.blob);
        }
        if (tlpUrls[x.id])
          PHOTO[x.id] = {
            data: tlpUrls[x.id],
            alt: 'Photo from the trip',
            own: true,
            r: x.w > 0 && x.h > 0 ? x.w / x.h : 0,
          };
      } catch {
        // A photo that cannot be fetched now is left out of the story.
      }
    }),
  );
  const byDate = {},
    near = (s) => CITIES.filter((c) => c.lat).sort((a, b) => stKm(s, a) - stKm(s, b))[0]?.id || '',
    now = tlNow();
  for (const s of v.visits) {
    const out = s.out || tlT(Math.max(stMins(s.in) + 5, s.date === tlToday() ? stMins(now) : 0));
    (byDate[s.date] ||= []).push({
      uid: s.uid,
      sids: s.rows.map((r) => r.id),
      ...(s.place
        ? { place: s.place }
        : { name: s.name, area: s.area, lat: s.lat, lon: s.lon, osm: s.osm, local: s.local }),
      city: s.city || near(s),
      in: s.in,
      out: tlTime(out) || '23:59',
      // Nobody said when they left: the hour after arriving is a guess, never told as a fact.
      est: s.est,
      by: who(s.by),
      note: s.notes.map((n) => n.text).join(' · '),
      // Your own words apart from the others', for a keepsake of only what is yours.
      myNote: s.notes
        .filter((n) => n.by === me)
        .map((n) => n.text)
        .join(' · '),
      photos: s.photos
        .filter((x) => PHOTO[x.id])
        .map((x) => ({ id: x.id, by: who(x.by), caption: x.caption, hidden: x.hidden })),
    });
  }
  const dates = Object.keys(byDate).sort(),
    cityIds = [...new Set(dates.flatMap((d) => byDate[d].map((s) => s.city)).filter(validCity))],
    names = (list) =>
      list.length < 4
        ? listNames(list)
        : `${list.slice(0, 2).join(', ')} and ${list.length - 2} more`;
  return (STORIES['t-' + trip] = vwDress({
    shared: true,
    trip,
    me,
    title: log.trip.title,
    blurb: 'Logged together as it happened',
    cover:
      shots.find((x) => PHOTO[x.id] && !x.hidden)?.id || v.visits.find((s) => s.place)?.place || '',
    country: [...new Set(cityIds.map((id) => C[id].country))].join(' and '),
    travellers: [...people, TG_GROUP],
    audience: 'travellers',
    viewers: [],
    days: dates.map((d) => ({
      date: d,
      city: [...new Set(byDate[d].map((s) => C[s.city]?.name).filter(Boolean))].join(' and '),
      title: names(byDate[d].map((s) => (s.place ? P[s.place].name : s.name))),
      stops: byDate[d],
    })),
  }));
}
function renderTripStory(trip) {
  headerActive('trip');
  $('#app').innerHTML = loadingPage();
  const at = location.hash;
  if (!bkSignedIn()) return void (location.hash = `#/signin?next=story/t-${trip}`);
  // A friend's story (you are a viewer) comes to you in the Feed, not under Trip.
  const viewing = () => !tsTrip(trip) && tsLog(trip)?.role === 'viewer';
  const show = () =>
    tgStoryBuild(trip).then(
      (st) => {
        if (location.hash !== at) return;
        if (st) return renderStory('t-' + trip);
        if (viewing())
          return void ($('#app').innerHTML =
            `<div class="wrap">${stillBox('start', 'Nothing logged yet', 'Their first place will show up here.', `<a class="btn" href="#/feed">Back to the feed</a>`)}</div>`);
        const t = tpSharedById(trip);
        tpRemember(t, 'story');
        $('#app').innerHTML =
          `<div class="wrap">${tpBarHtml(t, 'story')}${tlNoneBox(`#/log?trip=${trip}`)}${tpExampleHtml()}</div>`;
      },
      () => location.hash === at && ($('#app').innerHTML = loadFailed()),
    );
  if (tsStore()?.trips[trip]?.log) show();
  const had = vwTalk(trip),
    wasMine = Boolean(tsTrip(trip));
  Promise.all([tsPullLog(trip), vwPullTalk(trip), tsTrip(trip) ? vwPullShare(trip) : null]).then(
    ([ok, talk]) => {
      if (location.hash !== at) return;
      if (!tsStore()?.trips[trip]) {
        const seen = !wasMine;
        if (vwSeenTrip(trip)) tsEdit((d) => (d.seen = d.seen.filter((t) => t.id !== trip)));
        return void ($('#app').innerHTML = stillPage(
          'gate',
          'This story isn’t here.',
          seen
            ? 'It is no longer shared with you.'
            : 'You are no longer on this trip, or it was deleted.',
          `<a class="btn" href="${seen ? '#/feed' : '#/log'}">${seen ? 'Back to the feed' : 'Your log'}</a>`,
        ));
      }
      if (ok || !$('.story-page') || (talk && !had)) show();
      else if (storyNow?.st.trip === trip) {
        vwRepaint();
        const lock = $('.st-lock span');
        if (lock) lock.textContent = vwLockText(storyNow.st);
      }
    },
    () => {},
  );
}

// ---------------------------------------------------------------- needs you, on the Feed
// A trip invite carries a picture of where its name points (acctTripCity in account.js).
function tgInvitePic(title) {
  const id = typeof acctTripCity === 'function' ? acctTripCity(title) : '';
  return id
    ? `<span class="tg-invite-pic" aria-hidden="true">${photoTag(id, '', true, true)}</span>`
    : '';
}
function tgNeedsHtml() {
  const n = tsNeeds();
  if (!n) return '';
  return [
    ...n.invites.map(
      (i) =>
        `<article class="soc-need acct-need tg-invite">${tgInvitePic(i.title)}<span class="soc-rowwho">${icon('friends')}<span><strong>${esc(i.by)} invited you to travel</strong><small>${esc(i.title)}</small></span></span><div class="soc-need-acts">${i.ready ? `<button class="btn small" data-action="tg-join" data-id="${i.trip}">Join</button>` : `<span class="tg-wait">${icon('clock')} The others say yes first</span>`}<button class="btn small ghost" data-action="tg-no" data-id="${i.trip}">No thanks</button></div></article>`,
    ),
    ...n.approvals.map(
      (a) =>
        `<article class="soc-need acct-need"><span class="soc-rowwho">${icon('friends')}<span><strong>${esc(a.name)} would like to join</strong><small>${esc(a.title)} · ${esc(a.by)} asked</small></span></span><div class="soc-need-acts"><button class="btn small" data-action="tg-yes" data-id="${a.id}" data-trip="${a.trip}">Say yes</button></div></article>`,
    ),
    vwNeedsHtml(n),
    ...n.corrections.map(
      (c) =>
        `<article class="soc-need acct-need"><a class="soc-rowwho" href="#/log?trip=${c.trip}${c.stop ? '&stop=' + c.stop : ''}">${icon('pencil')}<span><strong>${esc(c.by)} suggested a change</strong><small>To a stop you logged on ${esc(c.title)}</small></span></a><div class="soc-need-acts"><a class="btn small ghost" href="#/log?trip=${c.trip}${c.stop ? '&stop=' + c.stop : ''}">See it</a></div></article>`,
    ),
    ...(n.polls || []).map(
      (p) =>
        `<article class="soc-need acct-need"><a class="soc-rowwho" href="#/plan/${p.trip}">${icon('list')}<span><strong>${esc(p.question)}</strong><small>A poll on ${esc(p.title)} · ${esc(plLeft(p.closes))}</small></span></a><div class="soc-need-acts"><a class="btn small" href="#/plan/${p.trip}">Answer</a></div></article>`,
    ),
    ...(n.due || []).map(
      (d) =>
        `<article class="soc-need acct-need"><a class="soc-rowwho" href="#/plan/${d.trip}">${icon(d.kind === 'booking' ? 'wallet' : 'check')}<span><strong>${esc(d.what)}</strong><small>${d.kind === 'booking' ? 'Book by' : 'Due'} ${esc(plShort(d.due))} · ${esc(d.title)}</small></span></a><div class="soc-need-acts"><a class="btn small ghost" href="#/plan/${d.trip}">See it</a></div></article>`,
    ),
  ].join('');
}
function tgNeedsChanged() {
  tgHeaderCount();
  const box = $('#tg-needs'),
    asks = $('#pl-asks');
  if (box) box.innerHTML = tgNeedsHtml();
  if (asks) asks.innerHTML = tgAsksHtml(PL?.trip);
  const card = $('.pl-card[data-id="together"]');
  if (card) card.outerHTML = plTripCardHtml();
  if (TL && $('#tg-bar')) $('#tg-bar').innerHTML = tgBarHtml() + (TL.shared ? tgPeopleHtml() : '');
  const sec = box?.closest('.soc-needs');
  if (sec) sec.hidden = !sec.querySelector('.soc-need');
}
function tgHeaderCount() {
  if (!bkSignedIn()) return;
  const n = acctNeeds().length + tsNeedCount();
  $$('.feed-count').forEach((e) => {
    e.textContent = n;
    e.toggleAttribute('data-zero', !n);
  });
}
// Fetches what is new for #/log: your trips, what waits for you, and the open trip's log.
function tgWake(trip) {
  tsWatch(Boolean(trip));
  if (!navigator.onLine || !bkSignedIn()) return;
  Promise.all([
    tsPullTrips(),
    tsPullNeeds(),
    trip ? tsPush().then(() => tsPullLog(trip)) : null,
  ]).then(
    () => {
      if (!tgWake.tidied) {
        tgWake.tidied = true;
        tsTidyFiles();
      }
      if (!TL || TL.shared !== trip) return;
      // The first time on this phone, the list of trips arrives after the page is drawn. A trip
      // happening today then opens by itself, as it does on every later visit.
      if (!trip && !TL.catch && !$('.modal-backdrop') && tgPickLog(null))
        return renderTripLog(TL.asked, null);
      tgNeedsChanged();
      if (trip) tsChanged(trip);
    },
    () => {},
  );
}

// ---------------------------------------------------------------- signing out with changes waiting
function tgSignOutAsk(all = false) {
  const n = tsWaiting();
  showModal(
    `<div class="modalcontent"><h2 id="modal-heading">${n} ${n === 1 ? 'change has' : 'changes have'} not been sent yet</h2><p class="lead">They stay on this phone and go as soon as you sign in again with signal. Everyone else’s photos and words are removed from this phone when you sign out.</p><div class="actions"><button class="btn" data-action="close-modal">Stay signed in</button><button class="btn ghost" data-action="acct-signout" data-sure="1"${all ? ' data-all="1"' : ''}>${all ? 'Sign out everywhere' : 'Sign out anyway'}</button></div></div>`,
    'Changes not sent yet',
  );
}

// ---------------------------------------------------------------- taps
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-action^="tg-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id || '',
    me = tsMe();
  // These work from the Feed as well as the log.
  if (a === 'tg-join' && tsId(id)) {
    b.disabled = true;
    const r = await bkRpc('accept_trip_invite', { p_trip: id });
    if (!r.ok) {
      b.disabled = false;
      return toast(bkProblem(r));
    }
    tsEdit((d) => {
      d.pick = id;
      d.trips[id] ||= { sent: [], fresh: true };
    });
    // Its plan too: on a phone with no plan of its own, it becomes the plan here (plAdopt).
    await Promise.all([tsPullTrips(), tsPullNeeds(), tsPullLog(id)]);
    await plPull(id);
    // A trip still to come opens on its plan, where there is something to do; the log waits for
    // the trip itself.
    const starts = tsTrips().find((t) => t.id === id)?.starts || '';
    if (starts > tlToday() && !location.hash.startsWith('#/log')) {
      toast('You’re on the trip. This is the plan you make together.', null, 5000);
      location.hash = `#/plan/${id}`;
      return;
    }
    toast('You’re on the trip. Everything anyone logs shows up here.');
    if (location.hash.startsWith('#/log')) renderTripLog('', new URLSearchParams({ trip: id }));
    else location.hash = `#/log?trip=${id}`;
    return;
  }
  if (a === 'tg-no' && tsId(id)) {
    const r = await bkRemove('trip_travellers', `trip_id=eq.${id}&account_id=eq.${me}`);
    if (!r.ok) return toast(bkProblem(r));
    await tsPullNeeds();
    tgNeedsChanged();
    return toast('Invite turned down.');
  }
  const ids = a === 'tg-yes' ? String(id).split(' ').filter(tsId) : [];
  if (ids.length) {
    const trip = tsId(b.dataset.trip) || TL?.shared || PL?.trip;
    if (!trip) return;
    b.disabled = true;
    for (const who of ids) {
      const r = await bkAdd('trip_traveller_approvals', {
        trip_id: trip,
        invitee_id: who,
        traveller_id: me,
      });
      if (!r.ok && r.status !== 409) {
        b.disabled = false;
        return toast(bkProblem(r));
      }
    }
    await tsPullNeeds();
    tgNeedsChanged();
    if ($('.modal-backdrop') && tgOn === trip) tgPeople(trip);
    return toast('Done. They can join once everyone on the trip has said yes.');
  }
  // Starting a trip, and who is on it, open from the plan too.
  if (a === 'tg-start') return void tgStart();
  if (a === 'tg-people') return void tgPeople();
  if (a === 'tg-invite' && tsId(id) && tgOn) {
    b.disabled = true;
    const trip = tgOn,
      r = await bkAdd('trip_travellers', {
        trip_id: trip,
        account_id: id,
        status: 'invited',
        invited_by: me,
      });
    if (!r.ok) {
      b.disabled = false;
      return toast(bkProblem(r));
    }
    await tsPullLog(trip);
    tgRedraw();
    tgPeople(trip);
    return toast('Invited. Everyone on the trip says yes, then they can join.');
  }
  if (a === 'tg-leave' && tgOn) return tgLeaveAsk();
  if (a === 'tg-leave-go' && tgOn) {
    const trip = tgOn;
    if (!navigator.onLine) return toast('Leaving a trip needs signal.');
    const r = await bkRemove('trip_travellers', `trip_id=eq.${trip}&account_id=eq.${me}`);
    if (!r.ok) return toast(bkProblem(r));
    closeModal('user');
    const mine = S.with === trip && S.startDate > tlToday() && S.startDate;
    tsOffTrip(trip, tsStore()?.trips[trip]);
    // Not going any more: the plan on this phone stops counting down (src/changed.js).
    if (mine) {
      Object.assign(S, { startDate: '', hold: `off:${mine}` });
      persist();
    }
    tsEdit((d) => {
      delete d.trips[trip];
      d.list = d.list.filter((x) => x.id !== trip);
      d.outbox = d.outbox.filter((o) => o.trip !== trip);
      d.stuck = d.stuck.filter((s) => s.op.trip !== trip);
      d.pick = 'phone';
    });
    if (mine) {
      tripTab = 'plan';
      if (location.hash === '#/trip') renderTrip();
      else location.hash = '#/trip';
    } else if (location.hash.startsWith('#/log')) renderTripLog('');
    else location.hash = '#/log?trip=phone';
    return toast('You left the trip.');
  }
  if (!TL) return;
  if (a === 'tg-log') {
    if (id !== 'phone' && !tsId(id)) return;
    tsPick(id);
    renderTripLog('', id === 'phone' ? null : new URLSearchParams({ trip: id }));
    history.replaceState(history.state, '', id === 'phone' ? '#/log' : `#/log?trip=${id}`);
  } else if (!TL.shared) return;
  else if (a === 'tg-retry') {
    tsRetry(Number(id));
    tgRedraw();
  } else if (a === 'tg-drop') {
    tsDrop(Number(id));
    tgRedraw();
  } else if (a === 'tg-take' || a === 'tg-keep') {
    if (!tsId(id)) return;
    tgQueue(
      [{ k: 'answer', fix: id, accept: a === 'tg-take' }],
      a === 'tg-take' ? 'Changed.' : 'Kept yours.',
    );
  } else if (a === 'tg-unfix' && tsId(id)) {
    const c = TL.view.log.corrections.find((x) => x.id === id);
    if (c) tgQueue([{ k: 'unfix', fix: id, row: tgFixRow(c) }], 'Suggestion taken back.');
  } else if (a === 'tg-away') {
    const s = TL.log.stops.find((x) => x.uid === id);
    if (!s) return;
    closeModal('user');
    const rows = s.rows.filter((r) => r.by !== me);
    tgQueue(
      rows.map((r) => ({ k: s.away ? 'back' : 'away', stop: r.id })),
      s.away ? 'Marked: you were there.' : 'Marked: you weren’t there.',
    );
  } else if (a === 'tg-fix-remove') {
    const s = TL.log.stops.find((x) => x.uid === id),
      reason = tlStr($('.tg-fix [name=reason]')?.value || '', 200);
    if (!s) return;
    closeModal('user');
    tgQueue(
      [
        {
          k: 'fix',
          row: { id: tsUuid(), stop_id: s.rows[0].id, remove: true, reason: reason || null },
        },
      ],
      `Suggested to ${tgName(TL.view.log, s.rows[0].by)}.`,
    );
  } else if (a === 'tg-fix-place') {
    const s = TL.log.stops.find((x) => x.uid === TL.fixing?.uid);
    if (!s) return;
    TL.fixing.form = Object.fromEntries(new FormData($('.tg-fix')));
    TL.picking = 'fix';
    tlElse('fix');
  } else if (a === 'tg-photo') tgPhoto(id);
  else if (a === 'tg-hide' || a === 'tg-show') {
    closeModal('user');
    tgQueue(
      [{ k: a === 'tg-hide' ? 'hide' : 'show', photo: id }],
      a === 'tg-hide' ? 'Hidden from viewers.' : 'Viewers can see it again.',
    );
  } else if (a === 'tg-unphoto') {
    const s = TL.log.stops.find((x) => x.photos.some((p) => p.id === id));
    if (!s) return;
    closeModal('user');
    tlChange(() => (s.photos = s.photos.filter((x) => x.id !== id)), 'Photo removed.');
  }
});
// A suggestion as the row it was sent as, so taking it back can be undone.
const tgFixRow = (c) => ({
  id: c.id,
  stop_id: c.stop,
  place_id: c.place || null,
  day: c.day || null,
  arrived_at: c.in || null,
  left_at: c.out || null,
  remove: c.remove,
  reason: c.reason || null,
});
// The place chosen for a suggestion ("it was somewhere else"). A place of your own is made first.
function tgFixPlace(stop) {
  const f = TL.fixing;
  if (!f) return;
  const ops = [],
    pid = tsPlaceFor(TL.view.log, stop, ops);
  if (ops.length && !tsQueue(TL.shared, ops)) return;
  f.place = pid;
  f.placeName = stop.place ? P[stop.place].name : stop.name;
  const keep = f.form || {};
  tgSuggest(f.uid);
  Object.assign(TL.fixing, { place: pid });
  const form = $('.tg-fix');
  if (!form) return;
  for (const [k, val] of Object.entries(keep)) if (form.elements[k]) form.elements[k].value = val;
  $('#tg-fixplace').textContent = f.placeName;
}
document.addEventListener('submit', (ev) => {
  const f = ev.target;
  if (f.matches('.tg-start')) {
    ev.preventDefault();
    tgStartSend(f);
  } else if (f.matches('.tg-fix') && TL?.shared) {
    ev.preventDefault();
    tgSuggestSend(f);
  } else if (f.matches('.tg-mynote') && TL?.shared) {
    ev.preventDefault();
    const s = TL.log.stops.find((x) => x.uid === TL.fixing?.uid),
      note = tlStr(new FormData(f).get('note'), 600);
    if (!s) return;
    closeModal('user');
    if (note === (s.note || '')) return;
    tlChange(() => (s.note = note), note ? 'Note saved.' : 'Note removed.');
  }
});
