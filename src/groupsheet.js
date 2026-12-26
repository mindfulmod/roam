// The group's two sheets, Even up and Meet again: what a tap in src/groupease.js opens, and what their
// forms send. Part of the last script (TAP_FILES).

function geMoneySheet() {
  const plan = gePlan();
  if (!plan) return '';
  const me = plMe(),
    people = plActive(plan),
    curs = geCurrencies(plan),
    f = geMoney;
  if (!f.cur || !curs.includes(f.cur)) f.cur = curs[0] || 'USD';
  if (!f.paid || !people.some((t) => t.id === f.paid)) f.paid = me;
  // A cost starts with the people who are there today: nobody pays for a dinner before they land.
  if (!f.for) {
    const here = cgHere(plan, tlToday());
    f.for = new Set((here.length > 1 && plOnTrip(plan) ? here : people).map((t) => t.id));
  }
  const lines = geMine(plan)
    .map((l) => {
      const out = l.from === me,
        other = out ? l.to : l.from;
      return `<li class="ge-line${out ? ' out' : ''}">${geFace(plan, other)}<span class="ge-line-t">${out ? `You send <b>${esc(geFirst(plan, other))}</b>` : `<b>${esc(geFirst(plan, other))}</b> sends you`}</span><strong class="ge-line-a">${esc(geAmt(l.cents, l.cur))}</strong>${out ? `<button type="button" class="btn small" data-action="ge-sent" data-id="${other}" data-cur="${l.cur}" data-cents="${l.cents}">${icon('check')} Sent it</button>` : ''}</li>`;
    })
    .join('');
  const whats = Object.entries(GE_WHAT)
    .filter(([k]) => k !== 'back')
    .map(
      ([k, [label, ic]]) =>
        `<button type="button" class="ge-chip${f.what === k ? ' on' : ''}" data-action="ge-what" data-key="${k}" aria-pressed="${f.what === k}">${icon(ic)}<span>${label}</span></button>`,
    )
    .join('');
  const who = (name, on, act, tag = () => '') =>
    people
      .map(
        (t) =>
          `<button type="button" class="ge-who${on(t.id) ? ' on' : ''}" data-action="${act}" data-id="${t.id}" aria-pressed="${on(t.id)}">${geFace(plan, t.id)}<span>${esc(geFirst(plan, t.id))}${tag(t.id)}</span></button>`,
      )
      .join('');
  const list = [...plan.spends]
    .reverse()
    .map((x) => {
      const [label, ic] = GE_WHAT[x.what],
        mine = x.by === me || x.paid === me || !x.by;
      return `<li class="ge-cost">${icon(ic)}<span class="ge-cost-t">${geFace(plan, x.paid)}<span>${x.what === 'back' ? `${esc(geFirst(plan, x.paid))} paid ${esc(geFirst(plan, x.for[0]))} back` : `${esc(x.note || label)} <small>for ${x.for.length === people.length ? 'all' : x.for.length}${x.shares && !geByHeads(plan, x) ? ', your own split' : ''}</small>`}</span></span><b>${esc(priceFmt(x.amount, x.currency))}</b>${mine ? `<button type="button" class="pl-x" data-action="ge-unspend" data-id="${x.id}" aria-label="Remove ${esc(label)} ${esc(priceFmt(x.amount, x.currency))}">${icon('close')}</button>` : ''}</li>`;
    })
    .join('');
  return `<div class="ge-sheet ge-money"><h2>${icon('wallet')} Even up</h2>${
    plan.spends.length
      ? lines
        ? `<ul class="ge-lines">${lines}</ul>`
        : `<p class="ge-even">${icon('check')} You’re even</p>`
      : ''
  }<form class="ge-add" autocomplete="off"><div class="ge-amt"><label class="sr-only" for="ge-amount">How much</label><input id="ge-amount" name="amount" inputmode="decimal" placeholder="0" required><label class="sr-only" for="ge-cur">Currency</label><select id="ge-cur" name="cur">${curs.map((c) => `<option${c === f.cur ? ' selected' : ''}>${c}</option>`).join('')}</select></div><div class="ge-chips" role="group" aria-label="What for">${whats}</div><input class="ge-note" name="note" maxlength="80" placeholder="Note (optional)" aria-label="Note"><p class="ge-q">${icon('coin')} Paid</p><div class="ge-whos" role="group" aria-label="Who paid">${who('paid', (id) => f.paid === id, 'ge-paid')}</div><p class="ge-q">${icon('friends')} For</p><div class="ge-whos" role="group" aria-label="Who it was for">${who(
    'for',
    (id) => f.for.has(id),
    'ge-for',
    (id) => (f.own || cgHeads(plan, id) < 2 ? '' : ` <i>+${cgHeads(plan, id) - 1}</i>`),
  )}</div>${geOwnHtml(plan)}<button class="btn" type="submit">${icon('plus')} Add</button></form>${
    list
      ? `<details class="ge-all"><summary>${icon('list')} All costs <small>${plan.spends.length}</small></summary><ul>${list}</ul></details>`
      : ''
  }</div>`;
}
// Split by heads as things stand: nothing to point out.
const geByHeads = (plan, x) => x.for.every((id, i) => x.shares[i] === cgHeads(plan, id));
// Under "For": how it is split, and your own part once there is an amount.
function geOwnHtml(plan) {
  const f = geMoney,
    ids = plActive(plan)
      .map((t) => t.id)
      .filter((id) => f.for.has(id));
  if (ids.length < 2) return '';
  const rows = ids
    .map((id) => {
      const n = geShareOf(plan, id),
        name = esc(geFirst(plan, id)),
        btn = (dir, off) =>
          `<button type="button" data-action="ge-share" data-id="${id}" data-dir="${dir}" aria-label="${dir > 0 ? 'More' : 'Fewer'} shares for ${name}"${off ? ' disabled' : ''}>${icon(dir > 0 ? 'plus' : 'minus')}</button>`;
      return `<li class="ge-share">${geFace(plan, id)}<span>${name}</span><span class="stepper">${btn(-1, n < 2)}<strong>${n}</strong>${btn(1, n > 98)}</span></li>`;
    })
    .join('');
  return `${f.own ? `<p class="ge-q">Shares<small>2 pays twice as much as 1</small></p><ul class="ge-shares">${rows}</ul>` : ''}<p class="ge-part" aria-live="polite">${gePartHtml(plan)}</p><button type="button" class="btn text small" data-action="ge-own">${f.own ? (ids.some((id) => cgHeads(plan, id) > 1) ? 'Back to one share a head' : 'Back to the same for each') : 'Split it another way'}</button>`;
}
function gePartHtml(plan) {
  const f = geMoney,
    me = plMe(),
    amount = Number(String($('#ge-amount')?.value || '').replace(/[^\d.]/g, '')),
    all = [...f.for].reduce((n, id) => n + geShareOf(plan, id), 0);
  return amount > 0 && f.for.has(me)
    ? `Your part <b>${esc(geAmt(Math.round((amount * 100 * geShareOf(plan, me)) / all), f.cur))}</b>`
    : '';
}
function geAddSpend(form) {
  const plan = gePlan();
  if (!plan) return;
  const v = new FormData(form),
    amount = Math.round(Number(String(v.get('amount') || '').replace(/[^\d.]/g, '')) * 100) / 100,
    cur = /^[A-Z]{3}$/.test(v.get('cur') || '') ? v.get('cur') : geMoney.cur,
    who = [...geMoney.for].filter((id) => plActive(plan).some((t) => t.id === id));
  if (!(amount > 0)) return toast('How much was it?');
  if (!who.length) return toast('Pick who it was for.');
  const shares = who.map((id) => geShareOf(plan, id));
  geMoney.cur = cur;
  geMoney.own = null;
  form.reset();
  geQueue([
    {
      k: 'p:gspend',
      row: {
        id: tsUuid(),
        paid_by: geMoney.paid,
        shared_by: who,
        ...(shares.some((n) => n !== shares[0]) ? { shares } : {}),
        amount,
        currency: cur,
        what: geMoney.what,
        note: tlStr(v.get('note') || '', 80) || null,
        day: tlToday(),
      },
    },
  ]);
  toast('Added.');
}

function geSpots() {
  const cid = geCityToday(),
    c = C[cid],
    out = [];
  const st = cid && S.stays[cid];
  if (st && Number.isFinite(st.lat))
    out.push({ key: 'stay', label: st.label || 'Our stay', lat: st.lat, lon: st.lon, ic: 'moon' });
  for (const p of geStopsToday()) out.push({ key: p.id, label: p.name, place: p.id, ic: 'pin' });
  // On a ski day, the foot of the lifts (src/ski.js); in a park, a spot everyone knows (src/parks.js).
  const ski = swMeetSpot() || fwMeetSpot();
  if (ski?.spot) out.unshift(ski.spot);
  if (geMeet.here) out.push({ ...geMeet.here, key: 'here', ic: 'locate' });
  if (!out.length && c) out.push({ key: 'city', label: c.name, lat: c.lat, lon: c.lon, ic: 'pin' });
  return out;
}

function geMeetSheet() {
  const spots = geSpots(),
    f = geMeet;
  if (!spots.some((s) => s.key === f.where)) f.where = spots[0]?.key || '';
  const spl = splFields();
  const whens = [60, 120, 180]
    .map(
      (n) =>
        `<button type="button" class="ge-chip${f.when === n && !f.time ? ' on' : ''}" data-action="ge-when" data-key="${n}" aria-pressed="${f.when === n && !f.time}">${icon('clock')}<span>${esc(geClock(geAfter(n)))}</span></button>`,
    )
    .join('');
  return `<div class="ge-sheet ge-meetsheet"><h2>${icon('friends')} Split up, meet again</h2>${spl.who}<p class="ge-q">${icon('pin')} Meet where</p><div class="ge-spots" role="group" aria-label="Where to meet">${spots
    .map(
      (s) =>
        `<button type="button" class="ge-spot${f.where === s.key ? ' on' : ''}" data-action="ge-where" data-key="${esc(s.key)}" aria-pressed="${f.where === s.key}">${s.place ? `<span class="ge-spot-pic">${visualTag(s.place, '', true, true)}</span>` : `<span class="ge-spot-pic ic">${icon(s.ic)}</span>`}<span>${esc(s.label)}</span></button>`,
    )
    .join(
      '',
    )}${f.here ? '' : `<button type="button" class="ge-spot" data-action="ge-locate"><span class="ge-spot-pic ic">${icon('locate')}</span><span>Where I am</span></button>`}</div><p class="ge-q">${icon('clock')} Meet when</p><div class="ge-chips" role="group" aria-label="When to meet">${whens}<label class="ge-time"><span class="sr-only">Another time</span><input type="time" id="ge-time" value="${esc(f.time)}"></label></div>${spl.otherwise}<button type="button" class="btn" data-action="ge-setmeet">${icon('check')} Set it</button></div>`;
}
// Now plus n minutes, on the next quarter hour, as "HH:MM".
function geAfter(n) {
  const d = new Date(Date.now() + n * 60e3);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  return `${gePad(d.getHours())}:${gePad(d.getMinutes())}`;
}
function geSetMeet() {
  const s = geSpots().find((x) => x.key === geMeet.where);
  if (!s) return toast('Pick where to meet.');
  const at = /^\d\d:\d\d$/.test(geMeet.time) ? geMeet.time : geAfter(geMeet.when);
  // A time earlier than now is tomorrow's.
  const now = new Date(),
    day = new Date(now);
  if (at < `${gePad(now.getHours())}:${gePad(now.getMinutes())}`) day.setDate(day.getDate() + 1);
  const row = { id: tsUuid(), day: tlToday(day), at, label: tlStr(s.label, 120) || 'Here' };
  if (s.place) row.place_id = s.place;
  else if (Number.isFinite(s.lat))
    Object.assign(row, { lat: +s.lat.toFixed(6), lng: +s.lon.toFixed(6) });
  if (geQueue([{ k: 'p:gmeet', row }, ...splOps(row)])) {
    splReset();
    closeModal();
    toast(`Meet at ${geClock(at)}.`);
  }
}
function geLocate() {
  if (!navigator.geolocation) return toast('This browser cannot share your location.');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      geMeet.here = {
        label: 'Where we split',
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
      };
      geMeet.where = 'here';
      geRedrawSheet();
    },
    () => toast('Location is off. Pick a place instead.'),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
  );
}

function geRedrawSheet() {
  const s = $('.ge-sheet');
  // Your days and what you tell the group are sheets of their own.
  if (!s || s.matches('.cg-sheet, .gk-sheet, .mu-sheet')) return;
  const typed = $$('.ge-sheet input').map((e) => [e.id || e.name, e.value]);
  s.outerHTML = geOpen === 'money' ? geMoneySheet() : geMeetSheet();
  for (const [k, v] of typed) {
    const e = $(`.ge-sheet #${k}`) || $(`.ge-sheet [name="${k}"]`);
    if (e && !e.value) e.value = v;
  }
}
document.addEventListener('ge-news', geRedrawSheet);
