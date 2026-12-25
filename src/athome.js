'use strict';
// Home, far away: feeling far from home, and keeping the people there calm. Built from:
//   - the homesickness research on students and campers (Thurber & Walton 2012; American Camp
//     Association briefing): it is common and normal, it eases when people keep busy, talk to
//     someone they trust and write home, and when contact is planned rather than constant
//   - our own judgement on the rest: a family worries less with the route once and a short
//     "all good" at an agreed rhythm, and the hard part of calling home far away is the clock
// So:
//   - Ready to go, row "Home": when both of you are awake (two lanes: here and home, the shared
//     hours lit), how often you will check in, and the route sent home once
//   - Today: the time at home, a good time to call, an "I'm OK" message in one tap, and three
//     faces for how today feels; the low one opens "Go easy today" (call, taste of home, a calm
//     spot nearby)
// Messages leave only through the phone's own share sheet: no link to the trip, no location.
// The rhythm, the faces and the days sent stay on this phone (localStorage), never synced.

const HM_AWAKE = [8, 22], // hours both sides are fine to call
  HM_PLAN_KEY = 'tr-home-plan',
  HM_SENT_KEY = 'tr-home-sent',
  HM_PLANS = [
    ['day', 'Every evening'],
    ['few', 'Every few days'],
    ['move', 'When I move on'],
  ],
  HM_FACES = [
    ['good', 'Good day'],
    ['ok', 'Okay day'],
    ['low', 'Low day'],
  ];
// Food that tastes like home, as a Maps search, by home country. Our own picks.
const HM_TASTE = {
  Canada: ['Brunch', 'Diner'],
  'United States': ['Diner', 'Burger'],
  Mexico: ['Mexican food', 'Tacos'],
  Colombia: ['Latin American food', 'Arepas'],
  Peru: ['Peruvian food', 'Ceviche'],
  Brazil: ['Brazilian food', 'Churrasco'],
  'United Kingdom': ['Full breakfast', 'Pub'],
  Ireland: ['Full breakfast', 'Irish pub'],
  France: ['French bakery', 'Bistro'],
  Netherlands: ['Bakery', 'Pancakes'],
  Germany: ['German bakery', 'Beer garden'],
  Spain: ['Tapas', 'Spanish food'],
  'United Arab Emirates': ['Lebanese food', 'Shawarma'],
  India: ['Indian food', 'Vegetarian thali'],
  Singapore: ['Hawker food', 'Chinese food'],
  'Hong Kong SAR': ['Cantonese food', 'Dim sum'],
  'South Korea': ['Korean food', 'Korean BBQ'],
  Japan: ['Japanese food', 'Ramen'],
  Australia: ['Brunch', 'Flat white'],
  'New Zealand': ['Brunch', 'Flat white'],
  'South Africa': ['Brunch', 'Grill'],
  Kenya: ['African food', 'Indian food'],
  Nigeria: ['African food', 'Nigerian food'],
};

function hmGet(key, fallback = '') {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
const hmSet = (key, value) => lvSet(key, value);
const hmPlan = () => hmGet(HM_PLAN_KEY);
function hmSent() {
  try {
    return JSON.parse(hmGet(HM_SENT_KEY, '[]'));
  } catch {
    return [];
  }
}
function hmMarkSent(date) {
  hmSet(HM_SENT_KEY, JSON.stringify([...new Set([...hmSent(), date])].sort().slice(-60)));
}
const hmMoodKey = (date) => `tr-mood:${date}`;

// Home's name for the lanes: the budget home city, else just "Home".
function hmHomeName(home) {
  return home.name && home.name !== 'home' ? home.name : 'Home';
}

// Hours home is ahead of (negative: behind) the city, at a moment.
function hmDiff(c, ms = Date.now()) {
  const home = jlHome();
  if (!home || !c?.tz) return null;
  return { home, diff: (jlOffset(home.zone, ms) - jlOffset(c.tz, ms)) / 60 };
}
const hmWrap = (h) => ((h % 24) + 24) % 24;
const hmAwake = (h) => h >= HM_AWAKE[0] && h < HM_AWAKE[1];
// The local hours (half-hour steps) when both here and home are awake, as runs [from, to].
function hmWindows(diff) {
  const runs = [];
  for (let h = HM_AWAKE[0]; h < HM_AWAKE[1]; h += 0.5) {
    if (!hmAwake(hmWrap(h + diff))) continue;
    const last = runs.at(-1);
    if (last && last[1] === h) last[1] = h + 0.5;
    else runs.push([h, h + 0.5]);
  }
  return runs;
}
// The longest shared stretch, or null when there is none.
function hmBest(diff, busy = null) {
  const runs = hmWindows(diff);
  // Not in the middle of a meeting (src/busy.js).
  const free = busy
    ? runs
        .flatMap(([a, b]) => [
          [a, Math.min(b, busy[0])],
          [Math.max(a, busy[1]), b],
        ])
        .filter(([a, b]) => b - a >= 0.5)
    : runs;
  return free.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0] || null;
}
const hmSpan = (r) => jlSpan(r);

// Two lanes from 6 am to midnight here: the city's waking hours and home's, the hours they share
// lit in the accent. A two-lane road, like the logo.
function hmLanesHtml(c, diff, home) {
  const pos = (a, b) => `left:${((a - 6) / 18) * 100}%;width:${((b - a) / 18) * 100}%`;
  const homeRuns = [];
  for (let h = 6; h < 24; h += 0.5) {
    if (!hmAwake(hmWrap(h + diff))) continue;
    const last = homeRuns.at(-1);
    if (last && last[1] === h) last[1] = h + 0.5;
    else homeRuns.push([h, h + 0.5]);
  }
  const both = hmWindows(diff),
    best = hmBest(diff),
    label = best
      ? `Good to call: ${hmSpan(best)} in ${c.name}, ${hmSpan(best.map((h) => hmWrap(h + diff)))} in ${hmHomeName(home)}`
      : 'No waking hours in common';
  return `<div class="hm-lanes" role="img" aria-label="${esc(label)}"><span class="hm-lane-n">${esc(c.name)}</span><div class="hm-lane"><span class="hm-seg" style="${pos(...HM_AWAKE)}"></span>${both.map((r) => `<span class="hm-seg on" style="${pos(...r)}"></span>`).join('')}</div><span class="hm-lane-n">${esc(hmHomeName(home))}</span><div class="hm-lane">${homeRuns.map((r) => `<span class="hm-seg" style="${pos(...r)}"></span>`).join('')}${both.map((r) => `<span class="hm-seg on" style="${pos(...r)}"></span>`).join('')}</div><p class="hm-axis" aria-hidden="true"><span></span><span><i>noon</i><i>6 pm</i></span></p></div>`;
}

// The line under the lanes: when to call, in both clocks.
function hmCallLine(c, diff, home) {
  const best = hmBest(diff);
  if (!best)
    return `<p class="hm-call">${icon('moon')}One of you will be up late. Send a note instead.</p>`;
  return `<p class="hm-call">${icon('phone')}<span><b>${hmSpan(best)}</b> here <small>${hmSpan(best.map((h) => hmWrap(h + diff)))} in ${esc(hmHomeName(home))}</small></span></p>`;
}

// The trip's cities with their dates, for the route sent home once.
function hmRoute() {
  const dates = rdDates();
  if (!dates) return S.trip.map((id) => ({ c: C[id] })).filter((x) => x.c);
  const out = [],
    fmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
    day = (i) => {
      const d = new Date(dates.first + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() + i);
      return fmt.format(d);
    };
  rdDayList().forEach((d, i) => {
    if (d.to) return;
    const last = out.at(-1);
    if (last && last.c === d.city) last.to = day(i);
    else out.push({ c: d.city, from: day(i), to: day(i) });
  });
  return out;
}
// "10–13 Jul", "30 Jul–2 Aug", "4 Aug".
function hmDays(a, b) {
  const [da, ma] = a.split(' '),
    [db, mb] = b.split(' ');
  return a === b ? a : ma === mb ? `${da}–${db} ${mb}` : `${a}–${b}`;
}
function hmRouteText() {
  const plan = HM_PLANS.find(([k]) => k === hmPlan());
  return [
    'My trip:',
    ...hmRoute().map((r) => `${r.c.name}${r.from ? ` · ${hmDays(r.from, r.to)}` : ''}`),
    plan && `I'll check in ${plan[1].toLowerCase().replace('when i', 'when I')}.`,
  ]
    .filter(Boolean)
    .join('\n');
}

// Ready to go: the "Home" row.
function hmReadyRow() {
  const c = C[S.trip[0]];
  if (!c) return null;
  const at = Date.parse((S.startDate || tlToday()) + 'T12:00:00Z'),
    t = hmDiff(c, at),
    far = t && t.diff !== 0,
    best = far && hmBest(t.diff),
    plan = HM_PLANS.find(([k]) => k === hmPlan());
  const short = [
    far ? (best ? `Calls ${hmSpan(best)}` : 'Notes, not calls') : 'Same clock as home',
    plan ? plan[1] : 'Agree a check-in',
  ].join(' · ');
  const chips = HM_PLANS.map(
    ([k, label]) =>
      `<button type="button" class="hm-chip${k === hmPlan() ? ' on' : ''}" data-action="hm-plan" data-key="${k}" aria-pressed="${k === hmPlan()}">${esc(label)}</button>`,
  ).join('');
  const long = rdDates()?.span >= 14;
  const more = `<div class="hm">${far ? `<h5>${icon('clock')}Good time to call</h5>${hmLanesHtml(c, t.diff, t.home)}${hmCallLine(c, t.diff, t.home)}` : ''}<h5>${icon('phone')}I'm OK, how often?</h5><div class="hm-chips" role="group" aria-label="How often you check in">${chips}</div><button type="button" class="btn light small" data-action="hm-route">${icon('share')} Send home my route</button>${long ? `<p class="hm-tip">${icon('cup')}<span>Long trip: plan a slow day each week.</span></p>` : ''}<p class="hm-fine">Sent from your phone. No link, no location.</p></div>`;
  return { id: 'home', ico: 'home', title: 'Home', short, more, auto: Boolean(plan) };
}

// Today: the time at home, when to call, "I'm OK" and how today feels.
function hmTodayShow(c, i, date) {
  const t = hmDiff(c),
    h = new Date().getHours() + new Date().getMinutes() / 60,
    callNow = t && t.diff !== 0 && hmAwake(h) && hmAwake(hmWrap(h + t.diff)),
    sent = hmSent().includes(date),
    plan = hmPlan(),
    last = hmSent().at(-1),
    since = last ? tpDays(last, date) : 99,
    due =
      !sent &&
      ((plan === 'day' && h >= 17) ||
        (plan === 'few' && since >= 3) ||
        (plan === 'move' && (rdDayList()[i]?.to || i === 0))),
    low = hmGet(hmMoodKey(date)) === 'low';
  return Boolean(callNow || due || low || h >= 19);
}
function hmTodayHtml(c, i, date) {
  if (!c) return '';
  const t = hmDiff(c),
    now = new Date(),
    h = now.getHours() + now.getMinutes() / 60,
    sent = hmSent().includes(date),
    mood = hmGet(hmMoodKey(date));
  let clock = '';
  if (t && t.diff !== 0) {
    const at = new Intl.DateTimeFormat('en-US', {
        timeZone: t.home.zone,
        hour: 'numeric',
        minute: '2-digit',
      })
        .format(now)
        .toLowerCase()
        .replace(/\s/g, ' '),
      job = bzOn(date),
      best = hmBest(t.diff, job),
      good = !(job && h >= job[0] && h < job[1]) && hmAwake(h) && hmAwake(hmWrap(h + t.diff));
    clock = `<span class="hm-clock">${icon('home')}<span><small>${esc(hmHomeName(t.home))}</small><b>${esc(at)}</b></span></span>${good ? `<span class="hm-good">${icon('phone')}Good time to call</span>` : best ? `<span class="hm-later">${icon('phone')}Call ${esc(hmSpan(best))} here</span>` : ''}`;
  }
  const faces = HM_FACES.map(
    ([k, label]) =>
      `<button type="button" class="hm-face hm-f-${k}${mood === k ? ' on' : ''}" data-action="hm-mood" data-key="${k}" data-id="${c.id}" aria-pressed="${mood === k}" aria-label="${label}">${hmFace(k)}</button>`,
  ).join('');
  return `<div class="hm-today" data-date="${date}" data-day="${i}">${clock ? `<div class="hm-top">${clock}</div>` : ''}<div class="hm-row"><button type="button" class="btn small hm-ok${sent ? ' sent' : ''}" data-action="hm-ok" data-id="${c.id}">${icon(sent ? 'check' : 'heart')}<span>${sent ? 'Sent' : "I'm OK"}</span></button><span class="hm-faces" role="group" aria-label="How's today?">${faces}</span></div></div>`;
}
// Three small faces, drawn here: the mouth bends with the day.
function hmFace(k) {
  const mouth = { good: 'M8.5 14.2q3.5 3.2 7 0', ok: 'M8.8 15h6.4', low: 'M8.5 16.4q3.5-3 7 0' }[k];
  return `<svg class="icon hm-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6" class="hm-f"/><circle cx="9.2" cy="10" r="1.2" class="hm-e"/><circle cx="14.8" cy="10" r="1.2" class="hm-e"/><path d="${mouth}" class="hm-m"/></svg>`;
}

// "All good in Kyoto. Day 5 of 12."
function hmOkText(cid, i) {
  const d = rdDayList()[i],
    n = rdDayList().length,
    mood = hmGet(hmMoodKey(tlToday()));
  const late = d?.night && nuTicked(tlToday()) != null,
    where = d?.to || late ? `On my way to ${(d.to || d.night).name}` : `All good in ${C[cid].name}`;
  return `${where}${mood === 'good' ? ' 🙂' : ''}. Day ${i + 1} of ${n}.`;
}

async function hmShare(text, title) {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return true;
    } catch (e) {
      if (e?.name === 'AbortError') return false;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied. Paste it to home.');
    return true;
  } catch {
    showModal(
      `<div class="help-sheet"><h2>${esc(title)}</h2><p class="sf-msg">${esc(text).replace(/\n/g, '<br>')}</p></div>`,
      title,
    );
    return true;
  }
}

// "Go easy today": the low face's sheet. Call when you both are up, a taste of home, a calm spot.
function hmComfortHtml(cid) {
  const c = C[cid],
    t = hmDiff(c),
    home = budgetOrigin(),
    taste = [...(HM_TASTE[home?.country] || []), 'Bakery', 'Supermarket']
      .filter((x, j, a) => a.indexOf(x) === j)
      .slice(0, 4),
    maps = (q) =>
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q + ' near me')}`;
  const call =
    t && t.diff !== 0
      ? `${hmLanesHtml(c, t.diff, t.home)}${hmCallLine(c, t.diff, t.home)}`
      : `<p class="hm-call">${icon('phone')}<span><b>Same clock as home</b></span></p>`;
  return `<div class="hm-sheet"><h2>Go easy today</h2><p class="hm-lead">Missing home is normal. It often passes in a day or two.</p><section class="hm-part"><h3>${icon('phone')}Call someone</h3>${call}</section><section class="hm-part"><h3>${icon('food')}A taste of home</h3><div class="hm-tastes">${taste.map((q) => external(maps(q), `${esc(q)} ↗`, 'hm-chip')).join('')}</div></section><section class="hm-part"><h3>${icon('cup')}Somewhere calm</h3><button type="button" class="btn light small" data-action="hm-calm" data-id="${cid}">${icon('bench')} Near me</button></section><p class="hm-tip">${icon('walk')}<span>Keep small habits: the same coffee, a walk, an early night.</span></p></div>`;
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-action^="hm-"]');
  if (!b) return;
  const a = b.dataset.action;
  if (a === 'hm-plan') {
    const k = hmPlan() === b.dataset.key ? '' : b.dataset.key;
    hmSet(HM_PLAN_KEY, k);
    const row = b.closest('.rd-row'),
      r = hmReadyRow();
    b.parentElement.querySelectorAll('.hm-chip').forEach((x) => {
      const on = x.dataset.key === k;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', on);
    });
    if (row && r) {
      row.querySelector('.rd-short').textContent = r.short;
      const tick = row.querySelector('.rd-tick input');
      if (tick && tick.checked !== Boolean(k)) {
        tick.checked = Boolean(k);
        rdTicked(tick);
      }
    }
  } else if (a === 'hm-route') {
    hmShare(hmRouteText(), 'My trip');
  } else if (a === 'hm-ok') {
    const box = b.closest('.hm-today'),
      date = box?.dataset.date || tlToday(),
      i = Number(box?.dataset.day || 0);
    if (await hmShare(hmOkText(b.dataset.id, i), "I'm OK")) {
      hmMarkSent(date);
      b.classList.add('sent');
      b.innerHTML = `${icon('check')}<span>Sent</span>`;
    }
  } else if (a === 'hm-mood') {
    const box = b.closest('.hm-today'),
      date = box?.dataset.date || tlToday(),
      k = b.dataset.key;
    hmSet(hmMoodKey(date), k);
    box?.querySelectorAll('.hm-face').forEach((x) => {
      const on = x.dataset.key === k;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', on);
    });
    if (k === 'low') showModal(hmComfortHtml(b.dataset.id), 'Go easy today');
    else toast(k === 'good' ? 'Lovely. Tell home?' : 'Go gently today.');
  } else if (a === 'hm-calm') {
    closeModal();
    nnOpen(b.dataset.id, 'rest');
  }
});
