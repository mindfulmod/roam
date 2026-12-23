// Friends who did not travel: sharing a trip's story with them, and what they do in it. The rules
// are in the database (supabase/migrations/20261128000300_viewers.sql); the reasons are in
// docs/viewers.md. This file lays out:
//   - the share sheet, for travellers: your own setting, everyone else's, and each friend the
//     story is shared with, with whose yes they are waiting for;
//   - "Let Maya see the trip?" in Needs you;
//   - stories shared with you, in the Feed;
//   - loves, comments and "want to go" on a shared story, and the ripple they make for the
//     travellers.
// Other people's words are always escaped. Loves show as faces, never as a number.
const VW_CHOICES = [
  ['travellers', 'Just us', 'Only the people on the trip.'],
  ['viewers_after', 'Friends we choose, after the trip', 'Opens once the trip is over.'],
  ['viewers_live', 'Friends we choose, while we travel too', 'They follow along as you go.'],
];
// What was last fetched, for the account it was fetched as: trip -> talk, trip -> sharing.
let VWR = { id: '', talk: {}, share: {} };
const vwBox = () => {
  if (VWR.id !== bkMyId()) VWR = { id: bkMyId(), talk: {}, share: {} };
  return VWR;
};
const vwArr = (v) => (Array.isArray(v) ? v : []);
const vwWho = (t) => tsText(t, 40) || 'Someone';

// ---------------------------------------------------------------- stories shared with you
const vwSeen = () => tsStore()?.seen || [];
const vwSeenTrip = (id) => vwSeen().find((t) => t.id === id) || null;
async function vwPullShared() {
  const early = bkSharedEarly;
  bkSharedEarly = null;
  const r = await (early?.id === bkMyId() && Date.now() - early.at < 20000
    ? early.job
    : bkRpc('shared_with_me'));
  if (!r.ok || !Array.isArray(r.data)) return false;
  tsEdit((d) => {
    d.seen = r.data
      .filter((t) => tsId(t?.id))
      .map((t) => ({
        id: t.id,
        title: tsText(t.title, 80) || 'A trip',
        starts: validDate(t.starts_on) ? t.starts_on : '',
        ends: validDate(t.ends_on) ? t.ends_on : '',
        version: Number(t.version) || 0,
        travellers: vwArr(t.travellers).slice(0, 12).map(vwWho),
        cover: tsId(t.cover),
      }));
    // The trip the plan on this phone is for stays: home asks for this before the list of trips.
    const keep = new Set([...d.list.map((t) => t.id), ...d.seen.map((t) => t.id), S.with]);
    for (const id of Object.keys(d.trips))
      if (!keep.has(id) && !d.trips[id].fresh) delete d.trips[id];
  });
  return true;
}
const vwWhen = (t) =>
  t.ends
    ? `${t.ends < tlToday() ? 'ended' : 'ends'} ${stDate(t.ends, { day: 'numeric', month: 'short', year: 'numeric' })}`
    : t.starts
      ? `from ${stDate(t.starts, { day: 'numeric', month: 'short', year: 'numeric' })}`
      : '';
function vwFeedHtml() {
  const list = vwSeen();
  if (!list.length) return '';
  return `<div class="vw-feed" aria-label="Stories shared with you">${list
    .map((t) => {
      const href = `#/story/t-${t.id}`,
        when = vwWhen(t);
      return socPost({
        faces: t.travellers
          .slice(0, 3)
          .map((name) => acctAvatar({ id: vwFriendId(name), name }))
          .join(''),
        line: `<strong>${esc(listNames(t.travellers))}</strong> shared a trip${when ? `<span class="soc-dot">&nbsp;· </span><span class="soc-when">${esc(when)}</span>` : ''}`,
        body: `<a class="soc-frame soc-cover vw-trip" href="${href}"><span class="soc-shot photo vw-cover">${t.cover ? `<img class="tl-photo" data-tlp="${t.cover}" data-trip="${t.id}" alt="Photo from the trip" decoding="async">` : icon('route')}</span><span class="soc-foot"><span><strong>${esc(t.title)}</strong><small>${esc(listNames(t.travellers))}</small></span></span></a>`,
        acts: `<span class="soc-grow"></span><a class="st-act" href="${href}">${icon('route')}<span>Open the story</span></a>`,
      });
    })
    .join('')}</div>`;
}
// Only names come with a shared trip: a friend's own colour is used when the name is a friend's.
const vwFriendId = (name) => ACCT?.people?.find((p) => p.name === name)?.id || name;
// The Feed's "From your friends", once the list of shared stories is in.
function vwFeedPaint() {
  const box = $('#vw-feed');
  if (!box) return;
  box.innerHTML = vwFeedHtml();
  const none = box.closest('.soc-stream')?.querySelector('.soc-none');
  if (none) none.hidden = Boolean(vwSeen().length);
  box.closest('.soc-page')?.querySelector('.soc-end')?.classList.toggle('bare', !vwSeen().length);
  tlpFill(box);
}
function vwFeedPull() {
  vwPullShared().then(
    (ok) => ok && vwFeedPaint(),
    () => {},
  );
}

// ---------------------------------------------------------------- loves, comments, saves
function vwCleanTalk(j) {
  if (!j) return null;
  const row = (x) => ({ stop: tsId(x?.stop), who: tsId(x?.who), name: vwWho(x?.name) });
  return {
    at: Date.now(),
    loves: vwArr(j.loves)
      .map(row)
      .filter((x) => x.stop && x.who),
    saves: vwArr(j.saves)
      .map((x) => ({ ...row(x), when: tsText(x?.at, 40) }))
      .filter((x) => x.stop && x.who),
    comments: vwArr(j.comments)
      .filter((c) => tsId(c?.id) && tsId(c.stop) && tsId(c.by))
      .map((c) => ({
        id: c.id,
        stop: c.stop,
        by: c.by,
        name: vwWho(c.name),
        body: tsText(c.body, 500),
        at: tsText(c.at, 40),
      })),
  };
}
async function vwPullTalk(trip) {
  const r = await bkRpc('trip_talk', { p_trip: trip });
  if (!r.ok) return false;
  vwBox().talk[trip] = vwCleanTalk(r.data);
  return true;
}
const vwTalk = (trip) => vwBox().talk[trip] || null;
// Lays the trip's loves, comments and saves onto a story built from its log (tgStoryBuild).
function vwDress(st) {
  const talk = vwTalk(st.trip),
    me = tsMe(),
    mine = stMine(st);
  st.people = {};
  st.ripples = [];
  for (const d of st.days)
    for (const s of d.stops) {
      const ids = new Set(s.sids || []),
        on = (x) => ids.has(x.stop);
      s.lovers = (talk?.loves || []).filter(on);
      s.talk = (talk?.comments || []).filter(on).map((c) => ({
        id: c.id,
        who: c.by,
        by: c.by === me ? 'You' : c.name,
        real: c.name,
        text: c.body,
        del: c.by === me || mine,
      }));
      for (const x of (talk?.saves || []).filter(on)) {
        st.people[x.who] = { name: x.name, color: acctColor(x.who) };
        if (s.place && x.who !== me)
          st.ripples.push({ place: s.place, who: x.who, after: 'from this story' });
      }
    }
  return st;
}
// Draws a stop's buttons again, and its sheet if it is open, after the talk changed.
function vwRepaint() {
  const m = storyNow;
  if (!m?.st.shared) return;
  vwDress(m.st);
  const fresh = storyModel(m.id);
  if (!fresh) return;
  m.stops.forEach((s, i) => {
    const f = fresh.stops[i];
    if (!f) return;
    Object.assign(s, { lovers: f.lovers, comments: f.comments, ripples: f.ripples });
    const acts = $(`#st-stop-${i} .st-acts`);
    if (acts) acts.outerHTML = stActsHtml(s);
  });
  if ($('.st-sheet') && m.sheet != null && !$('.st-sheet-panel.rip')) {
    const at = $('.st-sheet-scroll')?.scrollTop || 0;
    storyStop(m.sheet, 0, '');
    const sc = $('.st-sheet-scroll');
    if (sc) sc.scrollTop = at;
    $('.st-sheet')?.classList.remove('peek');
  }
}
// The heart on a shared story: who loved the stop, as faces.
function vwLoveBtn(s) {
  const me = tsMe(),
    lovers = s.lovers || [],
    mine = lovers.some((l) => l.who === me),
    names = lovers.map((l) => (l.who === me ? 'you' : l.name));
  return `<button class="st-act vw-love ${mine ? 'on' : ''}" data-action="story-love" data-i="${s.i}" aria-pressed="${mine}" aria-label="Love this stop${names.length ? `. Loved by ${esc(listNames(names))}` : ''}">${icon('heart')}${
    lovers.length
      ? `<span class="st-faces">${lovers
          .slice(0, 3)
          .map((l) => acctAvatar({ id: l.who, name: l.name }, 'tiny'))
          .join('')}</span>`
      : '<span>Love</span>'
  }</button>`;
}
async function vwLove(i) {
  const m = storyNow,
    s = m?.stops[i],
    trip = m?.st.trip,
    me = tsMe(),
    talk = vwTalk(trip);
  if (!s?.sids?.length || !talk) return;
  if (!navigator.onLine) return toast('Loving a stop needs signal.');
  const had = talk.loves.find((l) => l.who === me && s.sids.includes(l.stop));
  if (had) talk.loves = talk.loves.filter((l) => l !== had);
  else talk.loves.push({ stop: s.sids[0], who: me, name: ACCT?.me?.name || 'You' });
  vwRepaint();
  const r = had
    ? await bkRemove('trip_loves', `stop_id=eq.${had.stop}&account_id=eq.${me}`)
    : await tsIns(
        'trip_loves',
        { trip_id: trip, stop_id: s.sids[0], account_id: me },
        'stop_id,account_id',
      );
  if (!r.ok) toast(bkProblem(r));
  await vwPullTalk(trip);
  vwRepaint();
}
// "Want to go" on a friend's story tells its travellers where it sent you.
async function vwSave(id, on) {
  const m = storyNow,
    trip = m?.st.trip,
    me = tsMe();
  if (!m?.st.shared || stMine(m.st)) return;
  const sids = m.stops.filter((s) => s.id === id).flatMap((s) => s.sids || []);
  if (!sids.length) return;
  const r = on
    ? await tsIns(
        'trip_saves',
        { trip_id: trip, stop_id: sids[0], account_id: me },
        'stop_id,account_id',
      )
    : await bkRemove('trip_saves', `stop_id=in.(${sids.join(',')})&account_id=eq.${me}`);
  if (!r.ok && r.status !== 0) toast(bkProblem(r));
  vwPullTalk(trip).then(vwRepaint, () => {});
}
// The comment box under a shared stop's comments.
const vwSayHtml = (s) =>
  `<form class="vw-say" data-i="${s.i}"><label class="sr-only" for="vw-say-${s.i}">Comment on ${esc(s.name)}</label><textarea id="vw-say-${s.i}" name="say" rows="2" maxlength="500" placeholder="${stMine(storyNow.st) ? 'Add a word about this stop' : 'Say something to the travellers'}"></textarea><button class="btn small" type="submit">Send</button></form><p class="filter-note">Seen by the travellers and the friends they share the trip with.</p>`;
async function vwSay(f) {
  const m = storyNow,
    s = m?.stops[Number(f.dataset.i)],
    text = String(new FormData(f).get('say') || '')
      .replace(/\r\n?/g, '\n')
      .trim()
      .slice(0, 500);
  if (!s?.sids?.length || !text) return;
  if (!navigator.onLine) return toast('Sending a comment needs signal. It is still in the box.');
  const btn = f.querySelector('button');
  btn.disabled = true;
  const r = await tsIns('trip_comments', {
    id: tsUuid(),
    trip_id: m.st.trip,
    stop_id: s.sids[0],
    author_id: tsMe(),
    body: text,
  });
  btn.disabled = false;
  if (!r.ok) return toast(bkProblem(r));
  f.reset();
  await vwPullTalk(m.st.trip);
  vwRepaint();
  $('#st-sheet-talk')?.scrollIntoView({ block: 'end' });
}
async function vwUnsay(id) {
  const m = storyNow;
  if (!m?.st.shared || !tsId(id)) return;
  const r = await bkRemove('trip_comments', `id=eq.${id}`);
  if (!r.ok) return toast(bkProblem(r));
  toast(r.data?.length ? 'Comment removed.' : 'That comment was already gone.');
  await vwPullTalk(m.st.trip);
  vwRepaint();
}

// ---------------------------------------------------------------- who can see the story
// The lock line under a shared story's facts.
function vwLockText(st) {
  if (!stMine(st)) return 'Shared with you';
  const sh = vwBox().share[st.trip],
    n = stPeople(st).length,
    seeing = sh?.letting_in ? sh.viewers.filter((v) => vwAllYes(sh, v)).length : 0;
  if (seeing)
    return `The travellers and ${seeing} ${seeing === 1 ? 'friend' : 'friends'} can see this`;
  return n < 2 ? 'Only you can see this so far' : `Only the ${n} travellers can see this`;
}
const vwAllYes = (sh, v) => sh.choices.every((c) => v.yes.includes(c.id));
function vwCleanShare(j) {
  if (!j) return null;
  const choice = (c) => (VW_CHOICES.some((x) => x[0] === c) ? c : 'travellers');
  return {
    trip: tsId(j.trip),
    ends: validDate(j.ends_on) ? j.ends_on : '',
    over: j.over === true,
    open: choice(j.open),
    letting_in: j.letting_in === true,
    choices: vwArr(j.choices)
      .filter((c) => tsId(c?.id))
      .map((c) => ({ id: c.id, name: vwWho(c.name), choice: choice(c.choice) })),
    viewers: vwArr(j.viewers)
      .filter((v) => tsId(v?.id))
      .map((v) => ({
        id: v.id,
        name: vwWho(v.name),
        by: tsId(v.by),
        yes: vwArr(v.yes).filter((x) => tsId(x)),
      })),
  };
}
async function vwPullShare(trip) {
  const r = await bkRpc('trip_sharing', { p_trip: trip });
  if (!r.ok) return false;
  vwBox().share[trip] = vwCleanShare(r.data);
  return true;
}
// One sentence on whether friends can open the story now, and if not, what it waits for.
function vwState(sh) {
  const me = tsMe(),
    shut = sh.choices.filter((c) => c.choice === 'travellers'),
    nameOf = (c) => (c.id === me ? 'You' : c.name);
  if (shut.length) {
    const who = shut.map(nameOf);
    return who.length === sh.choices.length
      ? sh.choices.length === 1
        ? 'Closed. Only you can see it.'
        : 'Closed. Everyone has it on “Just us”.'
      : `Closed for now: ${listNames(who)} ${who.length === 1 && who[0] !== 'You' ? 'has' : 'have'} it on “Just us”.`;
  }
  if (sh.letting_in) return 'Open to the friends every traveller said yes to.';
  const live = sh.choices.filter((c) => c.choice === 'viewers_after').map(nameOf);
  return sh.ends
    ? `Opens to the friends every traveller said yes to after ${stDate(sh.ends, { day: 'numeric', month: 'long' })}, when the trip ends${live.length < sh.choices.length ? `. To open it sooner, ${listNames(live)} would choose “while we travel too”` : ''}.`
    : 'Opens to the friends every traveller said yes to once the trip has an end date and it has passed.';
}
function vwViewerLine(sh, v) {
  const me = tsMe(),
    waiting = sh.choices
      .filter((c) => !v.yes.includes(c.id))
      .map((c) => (c.id === me ? 'you' : c.name));
  if (waiting.length) return `Waiting for ${listNames(waiting)} to say yes`;
  return sh.letting_in ? 'Can see the story' : 'Everyone said yes. Sees it once the trip opens';
}
async function vwShareSheet(trip) {
  if (!bkSignedIn()) return;
  const title = tsTrip(trip)?.title || storyNow?.st.title || 'this trip';
  showModal(
    `<div class="modalcontent vw-sheet"><h2 id="modal-heading">Who can see “${esc(title)}”</h2><p class="lead">Loading…</p></div>`,
    'Who can see this trip',
  );
  const [ok, a] = await Promise.all([vwPullShare(trip), acctLoad().catch(() => null)]);
  const box = $('.modal-backdrop .vw-sheet');
  if (!box) return;
  const sh = vwBox().share[trip];
  if (!ok || !sh) {
    box.innerHTML = `<h2 id="modal-heading">Who can see “${esc(title)}”</h2><p class="lead">${ok ? 'You are no longer on this trip.' : 'Tandem Roads could not be reached. Check your connection.'}</p><div class="actions"><button class="btn" data-action="close-modal">Close</button></div>`;
    return;
  }
  const me = tsMe(),
    mine = sh.choices.find((c) => c.id === me)?.choice || 'travellers',
    others = sh.choices.filter((c) => c.id !== me),
    on = new Set([
      ...(tsLog(trip)?.travellers || []).map((t) => t.id),
      ...sh.viewers.map((v) => v.id),
    ]),
    friends = (a?.people || []).filter((p) => p.relation === 'friend' && !on.has(p.id)),
    label = (c) => VW_CHOICES.find((x) => x[0] === c)[1];
  box.innerHTML =
    `<h2 id="modal-heading">Who can see “${esc(title)}”</h2><p class="lead vw-state">${icon(sh.letting_in && sh.viewers.length ? 'eye' : 'eyeoff')} ${esc(vwState(sh))}</p>` +
    `<fieldset class="vw-choices"><legend>Your choice</legend>${VW_CHOICES.map(([k, t, d]) => `<label class="vw-choice"><input type="radio" name="vw-choice" value="${k}" data-trip="${trip}" ${k === mine ? 'checked' : ''}><span><strong>${t}</strong><small>${d}</small></span></label>`).join('')}</fieldset>` +
    (others.length
      ? `<ul class="tg-who vw-others">${others.map((c) => `<li>${acctAvatar(c)}<span><strong>${esc(c.name)}</strong><small>${esc(label(c.choice))}</small></span></li>`).join('')}</ul><p class="filter-note">The most private choice wins.</p>`
      : '') +
    `<h3>Friends it is shared with</h3>${
      sh.viewers.length
        ? `<ul class="tg-who vw-viewers">${sh.viewers
            .map((v) => {
              const yes = v.yes.includes(me);
              return `<li>${acctAvatar(v)}<span><strong>${esc(v.name)}</strong><small>${esc(vwViewerLine(sh, v))}</small></span>${yes ? '' : `<button class="btn small" data-action="vw-yes" data-id="${v.id}" data-trip="${trip}">Say yes</button>`}<button class="btn small ghost" data-action="vw-more" data-id="${v.id}" data-trip="${trip}" aria-label="More for ${esc(v.name)}">${icon('more')}</button></li>`;
            })
            .join('')}</ul>`
        : `<p class="muted">Nobody yet.</p>`
    }` +
    `<h3>Show it to a friend</h3>${
      friends.length
        ? `<ul class="tg-who">${friends.map((p) => `<li>${acctAvatar(p)}<span><strong>${esc(p.name)}</strong></span><button class="btn small ghost" data-action="vw-suggest" data-id="${p.id}" data-trip="${trip}">Suggest</button></li>`).join('')}</ul>`
        : `<p class="muted">${a?.people?.some((p) => p.relation === 'friend') ? 'Every friend of yours is on the trip or already listed.' : 'Only friends can see a trip. Send someone an invite link first.'}</p>`
    }<ul class="st-rules"><li>Every traveller says yes to each friend. Until then, they are not told.</li><li>Any traveller can hide a photo from friends. You still see it, marked.</li><li>There are no links: friends open it signed in.</li></ul><div class="actions"><button class="btn" data-action="close-modal">Done</button></div>`;
}
function vwViewerMore(trip, id) {
  const sh = vwBox().share[trip],
    v = sh?.viewers.find((x) => x.id === id);
  if (!v) return;
  const yes = v.yes.includes(tsMe());
  showModal(
    `<div class="modalcontent"><h2 id="modal-heading">${esc(v.name)}</h2><div class="soc-people">${yes ? `<button class="soc-personrow" data-action="vw-unyes" data-id="${id}" data-trip="${trip}">${icon('eyeoff')}<strong>Take back your yes</strong><small>${esc(v.name)} stops seeing the story at once, and is not told why. You can say yes again later.</small></button>` : ''}<button class="soc-personrow" data-action="vw-remove" data-id="${id}" data-trip="${trip}">${icon('close')}<strong>Stop sharing with ${esc(v.name)}</strong><small>Their loves and comments on this trip go too. They are not told.</small></button></div><div class="actions"><button class="btn ghost" data-action="vw-share" data-trip="${trip}">Back</button></div></div>`,
    esc(v.name),
  );
}
// For a viewer: why they can see it, and a way to stop.
function vwViewerSheet(st) {
  const names = listNames(stPeople(st).map((t) => t.name));
  showModal(
    `<div class="modalcontent"><h2 id="modal-heading">Shared with you</h2><p class="lead">${esc(names)} chose to show you this trip. Every one of them said yes.</p><ul class="st-rules"><li>Your loves and comments are seen by the travellers and the other friends they share it with.</li><li>“Want to go” puts a place on your own list. Only the travellers see that their story sent you there.</li><li>Any one of them can close it again, and then it leaves your Feed.</li><li>There is no link to it: nobody else can open it.</li></ul><div class="actions"><button class="btn" data-action="close-modal">Got it</button><button class="btn text tl-remove" data-action="vw-leave" data-trip="${esc(st.trip)}">Stop seeing this story</button></div></div>`,
    'Shared with you',
  );
}
async function vwAfter(trip, msg) {
  await Promise.all([vwPullShare(trip), tsPullNeeds()]);
  if ($('.modal-backdrop .vw-sheet') || $('.modal-backdrop [data-action="vw-share"]'))
    vwShareSheet(trip);
  if (storyNow?.st.trip === trip) {
    const lock = $('.st-lock span');
    if (lock) lock.textContent = vwLockText(storyNow.st);
  }
  if (msg) toast(msg);
}

// ---------------------------------------------------------------- needs you
const vwNeedsHtml = (n) =>
  (n?.viewers || [])
    .map(
      (v) =>
        `<article class="soc-need acct-need vw-need"><span class="soc-rowwho">${acctAvatar(v)}<span><strong>Let ${esc(v.name)} see “${esc(v.title)}”?</strong><small>${esc(v.by)} suggested it</small></span></span><div class="soc-need-acts"><button class="btn small" data-action="vw-yes" data-id="${v.id}" data-trip="${v.trip}">Say yes</button><button class="btn small ghost" data-action="vw-no" data-id="${v.id}" data-trip="${v.trip}">No</button></div></article>`,
    )
    .join('');

// ---------------------------------------------------------------- taps
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-action^="vw-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = tsId(b.dataset.id),
    trip = tsId(b.dataset.trip),
    me = tsMe();
  if (!trip || !bkSignedIn()) return;
  if (a === 'vw-share') return vwShareSheet(trip);
  if (a === 'vw-more' && id) return vwViewerMore(trip, id);
  if (a === 'vw-unsay' && id) return vwUnsay(id);
  if (a === 'vw-leave') {
    b.disabled = true;
    const r = await bkRemove('trip_viewers', `trip_id=eq.${trip}&viewer_id=eq.${me}`);
    if (!r.ok) {
      b.disabled = false;
      return toast(bkProblem(r));
    }
    closeModal('user');
    tsEdit((d) => {
      d.seen = (d.seen || []).filter((t) => t.id !== trip);
      delete d.trips[trip];
    });
    location.hash = '#/feed';
    return toast('Done. The story is no longer shared with you.');
  }
  if (!id) return;
  b.disabled = true;
  let r, msg;
  if (a === 'vw-suggest') {
    r = await bkAdd('trip_viewers', { trip_id: trip, viewer_id: id, invited_by: me });
    msg = 'Suggested. Once every traveller says yes, they can see it.';
  } else if (a === 'vw-yes') {
    r = await bkAdd('trip_viewer_approvals', { trip_id: trip, viewer_id: id, traveller_id: me });
    if (r.status === 409) r = { ok: true };
    msg = 'Done. They see it once everyone has said yes and the trip is open.';
  } else if (a === 'vw-unyes') {
    r = await bkRemove(
      'trip_viewer_approvals',
      `trip_id=eq.${trip}&viewer_id=eq.${id}&traveller_id=eq.${me}`,
    );
    msg = 'Your yes is taken back. They can no longer see the story.';
  } else if (a === 'vw-remove' || a === 'vw-no') {
    r = await bkRemove('trip_viewers', `trip_id=eq.${trip}&viewer_id=eq.${id}`);
    msg = a === 'vw-no' ? 'Turned down. They are not told.' : 'No longer shared with them.';
  } else return;
  if (!r.ok) {
    b.disabled = false;
    return toast(bkProblem(r));
  }
  vwAfter(trip, msg);
});
document.addEventListener('change', async (ev) => {
  const el = ev.target;
  if (!el.matches?.('input[name="vw-choice"]')) return;
  const trip = tsId(el.dataset.trip),
    me = tsMe();
  if (!trip) return;
  const r = await bkChange('trip_traveller_settings', `trip_id=eq.${trip}&account_id=eq.${me}`, {
    audience_choice: el.value,
  });
  if (!r.ok || !r.data?.length) {
    toast(r.ok ? 'You are no longer on this trip.' : bkProblem(r));
    return vwShareSheet(trip);
  }
  vwAfter(
    trip,
    el.value === 'travellers'
      ? 'Closed. Only the travellers can see it now.'
      : 'Saved. It opens once everyone on the trip agrees.',
  );
});
document.addEventListener('submit', (ev) => {
  if (!ev.target.matches('.vw-say')) return;
  ev.preventDefault();
  vwSay(ev.target);
});
