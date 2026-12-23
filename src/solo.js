// On your own: travelling alone, or a day apart from the group. The worries that stop people
// going alone are mostly social, not practical: fear of loneliness leads (Klook/YouGov, 21,000
// people in 16 countries: 49% in the Philippines), eating out alone feels exposed until you do it
// (Toast 2025: 79% of solo diners are at ease, lunch is the easiest meal, and they want a small
// table or a bar seat), and most friends made on the road are made where travellers already
// gather (Hostelworld State of Solo Travel: 61% made their first friend in the hostel common room,
// 20% want meet-ups with staff around). Safety has its own card (src/safe.js); this one links to it.
//
// One card on the Practical tab, mostly pictures:
// - Eating alone: how easy it is in the country (three plates), where a lone diner fits in, the
//   city's own places that are easy alone as photo tiles, and "Just me" in big local words to show
//   at the door (data/phrases.json key "one", through sayShow).
// - Meet people: where travellers meet there, and three gentle group things to search for.
// - The After dark card (Let someone know lives there and on Today).
// - Sleep easy: the one Where to stay area that is easy alone (central, lit at night, travellers
//   about: the "solo" tag in data/stay.json), and what to look for in the place itself.
// - Meeting people, kept easy: somewhere busy first, your own way home, your drink in sight
//   (Government of Canada, Advice for women travellers; Global Rescue 2025: 44% of solo
//   travellers pick lodging with security around the clock).
// - Out alone: "Back by" sends someone at home where you are and when you'll be back; Today then
//   carries the time and an "I'm back" button (and "+1 h" when it gets close). The time is kept
//   on this phone only (localStorage tr-out); the app sends nothing itself.
// What now? (src/nownear.js) marks the places that are easy alone.
//
// Data: data/solo.json countries{name:{eat 1-3, seat, meet?}}, cities{id:{eat?, seat?, meet?}},
// places{cityId:[placeIds]}; build.mjs merges them into c.solo {eat, seat, meet?, places?}.

const SO_CHECKED = 'Dec 2026';
const SO_EAT = [
  '',
  ['Fewer easy spots for one', 'Harder alone'],
  ['Fine alone at the right places', 'Fine alone'],
  ['Easy to eat alone', 'Easy alone'],
];
// Group things that come with company; each a plain web search, so nothing is sold here.
const SO_MEET = [
  ['walk', 'Walking tour', 'free walking tour'],
  ['food', 'Cooking class', 'cooking class'],
  ['map', 'Food tour', 'street food tour'],
];

// What to look for in a stay, and three easy rules for meeting people. An icon, few words.
const SO_STAY = [
  ['clock', 'Desk open all night'],
  ['friends', 'A lounge to meet'],
  ['key', 'Room number to yourself'],
];
const SO_SAFE = [
  ['sun', 'Meet somewhere busy'],
  ['taxi', 'Your own way home'],
  ['cup', 'Drink in sight'],
];
const SO_OUT_KEY = 'tr-out';

const soEasy = (p) => Boolean(p && C[p.cityId]?.solo?.places?.includes(p.id));

// Three small plates, as many full as eating alone is easy.
function soPlates(n) {
  return `<span class="so-plates" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
}

// "Just me" in the city's first language that has it.
function soOneWord(c) {
  const l = (c.say || []).find((x) => x.p?.one);
  return l ? { l, local: l.p.one[0], sound: l.p.one[1] } : null;
}

function soloHtml(c) {
  const s = c.solo;
  if (!s) return '';
  const one = soOneWord(c),
    pics = (s.places || [])
      .map((id) => P[id])
      .filter(Boolean)
      .sort((a, b) => (a.priority || 9) - (b.priority || 9))
      .slice(0, 4);
  const word = one
    ? `<button type="button" class="so-one" data-action="say-show" data-id="${c.id}" data-key="${esc(one.l.code)}:one" aria-label="Just me, one person, in ${esc(one.l.name)}: show it big"><small>${icon('solo')}Show at the door</small><b lang="${esc(one.l.voice)}" dir="auto">${esc(one.local)}</b>${one.sound ? `<span>${esc(one.sound)}</span>` : ''}${icon('expand')}</button>`
    : '';
  const tiles = pics.length
    ? `<h4 class="mv-sub">Easy alone here</h4><ul class="so-pics">${pics
        .map(
          (p) =>
            `<li><button type="button" class="so-pic" data-action="place" data-id="${p.id}"><span class="so-ph">${visualTag(p.id, '', true, true)}</span><b>${esc(p.name)}</b></button></li>`,
        )
        .join('')}</ul>`
    : '';
  const q = (w) =>
    `https://www.google.com/search?q=${encodeURIComponent(`${w} ${c.name} ${c.country}`)}`;
  const meet = SO_MEET.map(
    ([ico, label, w]) =>
      `<a class="so-meet" href="${esc(q(w))}" target="_blank" rel="noopener noreferrer">${icon(ico)}<span>${esc(label)}</span></a>`,
  ).join('');
  return `<section class="solocard" id="qg-solo" aria-labelledby="so-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('solo')}</span><div><h3 id="so-h-${c.id}">On your own</h3><p>Travelling alone, or a day apart</p></div></header><p class="so-eat so-n${s.eat}">${soPlates(s.eat)}<span class="so-eat-t"><b>${esc(SO_EAT[s.eat][0])}</b><small>${esc(s.seat)}</small></span></p>${word}${tiles}${soStayHtml(c)}<h4 class="mv-sub">Meet people</h4>${s.meet ? `<p class="so-where">${icon('friends')}<span>${esc(s.meet)}</span></p>` : ''}<div class="so-meets">${meet}</div>${soChips(SO_SAFE, 'so-safe', 'Meeting people, kept easy')}${soOutHtml(c)}<div class="fd-actions">${c.safe ? `<button type="button" class="btn small light" data-action="qg-jump" data-id="${c.id}" data-key="safe">${icon('moon')} After dark</button>` : ''}</div><p class="mv-fine">Checked ${esc(SO_CHECKED)} · ${external('https://en.wikivoyage.org/wiki/Solo_travel', 'Wikivoyage ↗')}</p></section>`;
}

// Small icon chips: a word or three each.
function soChips(list, cls, label) {
  return `<ul class="so-chips ${cls}" aria-label="${esc(label)}">${list.map(([ico, t]) => `<li>${icon(ico)}<span>${esc(t)}</span></li>`).join('')}</ul>`;
}

// Sleep: the Where to stay area tagged easy alone, as one photo tile that opens it.
function soStayHtml(c) {
  const areas = c.stayAreas?.areas || [],
    i = areas.findIndex((a) => a.for.includes('solo'));
  const a = areas[i],
    tile = a
      ? `<button type="button" class="so-stay" data-action="qg-jump" data-id="${c.id}" data-key="ws-${c.id}-${i}"><span class="so-ph">${PHOTO[a.photo] ? photoTag(a.photo, '', true, true) : visualTag(a.photo, '', true, true)}</span><span class="so-stay-t"><small>${icon('solo')}Good alone</small><b>${esc(a.name)}</b></span>${icon('arrow')}</button>`
      : '';
  return `<h4 class="mv-sub">Sleep easy</h4>${tile}${soChips(SO_STAY, 'so-look', 'Look for')}`;
}

// ---- Out alone: back by a time ----
// Times are the city's own clock (its time zone, c.tz), so a phone still on home time, or a look
// at the card before the trip, picks the hour as it will be there. Kept as {cid, by, at, byAt}:
// byAt is the exact moment (older records without it fall back to the phone's clock).
function soOut() {
  try {
    const o = JSON.parse(localStorage.getItem(SO_OUT_KEY) || 'null');
    if (!o?.by || !C[o.cid]) return null;
    // Done with once the time is long gone.
    if (Date.now() - soByMs(o) > 12 * 3600e3) {
      soOutSet(null);
      return null;
    }
    return o;
  } catch {
    return null;
  }
}
function soOutSet(o) {
  try {
    if (o) localStorage.setItem(SO_OUT_KEY, JSON.stringify(o));
    else localStorage.removeItem(SO_OUT_KEY);
  } catch {}
}
// The moment of "back by": byAt, else the day it was set (the next one when that hour had gone).
function soByMs(o) {
  if (o.byAt) return o.byAt;
  const [h, m] = o.by.split(':').map(Number),
    d = new Date(o.at);
  d.setHours(h, m, 0, 0);
  if (d.getTime() < o.at - 30 * 60e3) d.setDate(d.getDate() + 1);
  return d.getTime();
}
// Minutes past midnight on the city's clock (the phone's clock when the zone is unknown).
function soWall(cid, ms = Date.now()) {
  const z = C[cid]?.tz;
  if (z && typeof jlOffset === 'function') {
    try {
      const d = new Date(ms + jlOffset(z, ms) * 60e3);
      return d.getUTCHours() * 60 + d.getUTCMinutes();
    } catch {}
  }
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}
const soHM = (min) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const soMin = (by) => {
  const [h, m] = by.split(':').map(Number);
  return h * 60 + m;
};
// "21:00" -> "9 pm", "00:30" -> "12:30 am", "00:00" -> "midnight": the app's 12-hour clock.
function soClock(by) {
  const [h, m] = by.split(':').map(Number);
  if (!h && !m) return 'midnight';
  return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`;
}
// Three times to pick: about two, three and four hours from now there, on the hour.
function soByChoices(cid, ms = Date.now()) {
  const w = soWall(cid, ms),
    h = Math.floor(w / 60) + (w % 60 >= 30 ? 1 : 0);
  return [2, 3, 4].map((n) => soHM(((h + n) % 24) * 60));
}
const soAddHour = (by) => soHM((soMin(by) + 60) % 1440);
// The same hour at home, for the person reading it there (src/athome.js hmDiff).
function soHomeClock(cid, by) {
  const t = typeof hmDiff === 'function' ? hmDiff(C[cid]) : null;
  if (!t || !t.diff) return '';
  const min = (((soMin(by) + Math.round(t.diff * 60)) % 1440) + 1440) % 1440;
  return ` (${soClock(soHM(min))} your time)`;
}

// Today's stops in this city, when the trip is on.
function soStops(cid) {
  const dates = typeof rdDates === 'function' ? rdDates() : null;
  if (!dates || dates.today < dates.first || dates.today > dates.last) return [];
  const d = rdDayList()[tpDays(dates.first, dates.today)];
  return d?.city?.id === cid && d.items ? d.items.map((p) => p.name) : [];
}
function soOutText(cid, by) {
  const c = C[cid],
    st = S.stays[cid],
    stops = soStops(cid),
    later = soAddHour(by);
  return [
    `Out on my own in ${c.name}${stops.length ? `: ${stops.slice(0, 4).join(', ')}` : ''}.`,
    `Back at ${st ? st.label : 'my stay'} by ${soClock(by)}${soHomeClock(cid, by)}.`,
    `No word from me by ${soClock(later)}${soHomeClock(cid, later)}? Please call me.`,
  ].join('\n');
}

// The slot holds either the pick (three times) or, once sent, the running time. On Today the
// pick says what it is for, since there is no "Out alone" heading above it.
function soSlotInner(cid, today, o = soOut()) {
  if (o && o.cid === cid) return soOutNow(o);
  return `<div class="so-out" role="group" aria-label="Back by: tell someone at home"><span class="so-out-l">${icon('clock')}${today ? 'Out alone? Tell home: back by' : 'Back by'}</span>${soByChoices(
    cid,
  )
    .map(
      (t) =>
        `<button type="button" class="so-by" data-action="so-by" data-id="${cid}" data-key="${t}" aria-label="Back by ${soClock(t)}: send it home">${soClock(t)}</button>`,
    )
    .join('')}</div>`;
}
const soSlot = (cid, today = false) =>
  `<div class="so-slot"${today ? ' data-today="1"' : ''} data-id="${cid}">${soSlotInner(cid, today)}</div>`;
function soOutHtml(c) {
  return `<h4 class="mv-sub">Out alone</h4>${soSlot(c.id)}`;
}
// Out now: the time, "I'm back", and "+1 h" once it gets close.
function soOutNow(o, now = Date.now()) {
  const left = soByMs(o) - now,
    late = left < 0,
    close = left < 45 * 60e3,
    t = soClock(o.by);
  return `<div class="so-now${late ? ' late' : ''}" role="group" aria-label="Out alone, back by ${esc(t)}"><span class="so-now-t">${icon(late ? 'clock' : 'solo')}<span><small>${late ? 'Past' : 'Back by'}</small><b>${esc(t)}</b></span></span>${close ? `<button type="button" class="btn light small so-later" data-action="so-later" aria-label="An hour later: tell home">+1 h</button>` : ''}<button type="button" class="btn small so-back" data-action="so-back">${icon('check')}<span>I'm back</span></button></div>`;
}

// Today: a running "back by" leads; travelling alone the pick waits in More (not on a trip
// shared with friends, src/groupease.js geTrip).
function soTodayNow(here) {
  const o = soOut();
  // On your own for the evening while the others are elsewhere (src/split.js): offered up front.
  return Boolean(o && o.cid === here.id) || (splAlone() && new Date().getHours() >= 17);
}
function soTodayHtml(here) {
  if (!here.solo) return '';
  const alone = splAlone() || (S.people === 1 && !(typeof geTrip === 'function' && geTrip()));
  if (!soTodayNow(here) && !alone) return '';
  return `<div class="so-today">${soSlot(here.id, true)}</div>`;
}

function soRedraw() {
  const o = soOut();
  for (const slot of $$('.so-slot')) {
    const html = soSlotInner(slot.dataset.id, Boolean(slot.dataset.today), o);
    // Only when something changed, so a button is not swapped under a finger.
    if (slot.soHtml !== html) {
      slot.innerHTML = html;
      slot.soHtml = html;
    }
  }
}
// Keep the times fresh while the page stays open: the three picks move on with the clock, and a
// running time turns close (+1 h) and then Past on its own.
setInterval(() => {
  if (!document.hidden && document.querySelector('.so-slot')) soRedraw();
}, 60e3);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && document.querySelector('.so-slot')) soRedraw();
});

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-action^="so-"]');
  if (!b) return;
  const a = b.dataset.action;
  if (a === 'so-by') {
    const cid = b.dataset.id,
      by = b.dataset.key,
      at = Date.now(),
      ahead = (((soMin(by) - soWall(cid, at)) % 1440) + 1440) % 1440;
    // A pick left on screen past its hour: show fresh ones rather than mean tomorrow.
    if (ahead > 18 * 60) return soRedraw();
    if (await hmShare(soOutText(cid, by), 'Out alone')) {
      soOutSet({ cid, by, at, byAt: at - (at % 60e3) + ahead * 60e3 });
      soRedraw();
    }
  } else if (a === 'so-later') {
    const o = soOut();
    if (!o) return;
    const by = soAddHour(o.by);
    if (
      await hmShare(
        `Running a bit late. Back by ${soClock(by)}${soHomeClock(o.cid, by)} now.`,
        'Running late',
      )
    ) {
      soOutSet({ ...o, by, byAt: soByMs(o) + 3600e3 });
      soRedraw();
    }
  } else if (a === 'so-back') {
    const o = soOut();
    if (!o) return;
    // Back is back: the time clears even when the message is not sent (share closed).
    const sent = await hmShare(`Back at my stay in ${C[o.cid].name}. All good.`, "I'm back");
    soOutSet(null);
    soRedraw();
    if (sent) toast('Back safe. Rest well.');
  }
});
