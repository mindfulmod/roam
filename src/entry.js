// At the border: papers are the worry people feel most before a trip (forgetting a permit, a
// passport that runs out too soon, a form nobody mentioned until the airport). So each country
// gets a calm card on the Practical tab, and a planned trip's Ready to go list gets three rows
// made from it: Passport (the exact date it must last to), Visa (only what this trip needs, with
// the official site, never a copy site) and Arrival form (online forms some countries want before
// you land).
//
// Data: data/entry.json countries{name:{need, name?, url?, days?, per?, pp:[months, 'in'|'out'] or
// [0], pages?, before?, soon?, note?, form?:{name,url,when,optional?} (or a list of them),
// bring?:[[icon, chip]], yf?, yfRisk?, back?, src}},
// read from the Government of Canada's travel advice pages, so it is for Canadian passports.
// yf is who has to show a yellow fever card: 'all', 'ask' (officials can ask), 'from' (coming from
// a yfRisk country) or a list of the countries it asks about. back is a rule for flying home to
// Canada after being there: {title, text, days, until, url}.
// build.mjs attaches c.entry (CITY_DETAIL). Anyone whose home is elsewhere gets the parts that hold
// for every passport (arrival forms, things to leave at home) and a link to their own government.

// `wait`: days a permit can take to come, `waitIs: 'min'` where that is the latest day to ask for it.
//
// Closer than a renewal by mail: Canada's urgent service, in person, with proof of travel (Dec 2026).
const EN_URGENT =
  'https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-passports/urgent-emergency-passport.html';
const EN_CHECKED = 'Dec 2026';
// What each kind of entry asks of you: a short label and its icon.
const EN_NEED = {
  free: ['No visa', 'check'],
  eta: ['Online permit', 'sign'],
  evisa: ['e-visa first', 'sign'],
  arrival: ['Visa on arrival', 'plane'],
  visa: ['Visa first', 'sign'],
};
// Permits that are announced but not open yet.
const EN_SOON = {
  ETIAS: { when: 'no date yet', url: 'https://travel-europe.europa.eu/etias_en' },
};
// Where people from other homes check their own passport's rules.
const EN_HOME_ADVICE = {
  'United States': 'https://travel.state.gov/content/travel/en/international-travel.html',
  'United Kingdom': 'https://www.gov.uk/foreign-travel-advice',
  Australia: 'https://www.smartraveller.gov.au/destinations',
  'New Zealand': 'https://www.safetravel.govt.nz/destinations',
  Ireland: 'https://www.ireland.ie/en/dfa/overseas-travel/advice/',
};
const EN_ANY = 'https://www.iatatravelcentre.com/';
const enAdvice = (home) => EN_HOME_ADVICE[home] || EN_ANY;

const enOurs = () => enHome() === EN_FOR;

// "6 months after you leave", "Valid for your stay".
function enPassText(pp) {
  const [m, at] = pp || [0];
  if (!m) return 'Valid for your stay';
  return `${m} month${m > 1 ? 's' : ''} ${at === 'in' ? 'when you land' : 'after you leave'}`;
}
const enDays = (e) => (e.days ? `${e.days} days${e.per ? ` in ${e.per}` : ''}` : '');
// "e-visa" -> "E-visa" where a name stands alone as a value.
const enCap = (t) => String(t).replace(/^./, (x) => x.toUpperCase());
// Countries that share one stay allowance (Schengen: 90 days in 180 across all of them).
const enZoneText = (e) => (e.zone ? `All ${e.zone} countries together` : '');

// Carrying ID day to day (travel.gc.ca "Identification"): [tile word, small line, Today line].
// orig: the passport itself; id: valid ID, the passport safest; copy: ID or a copy is fine.
const EN_CARRY = {
  orig: ['Passport on you', 'A copy won’t do', 'Passport on you: a copy won’t do'],
  id: ['ID on you', 'Police can ask', 'Carry ID: police can ask'],
  copy: ['ID or a copy', 'Passport can stay safe', ''],
};
function enCarryTile(e) {
  const x = EN_CARRY[e?.carry];
  return x
    ? `<li class="en-tag en-carry">${icon('passport')}<small>Day to day</small><b>${esc(x[0])}</b><span class="en-when">${esc(x[1])}</span></li>`
    : '';
}
// Today, in More (or up front on arrival day): carry the passport where a copy won't do.
function enTodayHtml(c) {
  const t = EN_CARRY[c?.entry?.carry]?.[2];
  if (!t || enHome() === c.country) return '';
  return `<button type="button" class="lo-today en-today" data-action="qg-jump" data-id="${c.id}" data-key="entry" aria-label="${esc(t)}">${icon('passport')}<span><b>${esc(EN_CARRY[c.entry.carry][0])}</b><small>${esc(EN_CARRY[c.entry.carry][1])}</small></span>${icon('arrow')}</button>`;
}

// One official link, opening outside the app.
const enLink = (url, text) =>
  `<a class="btn light small en-go" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${icon('external')} ${esc(text)}</a>`;

// A country's arrival forms, as a list (most have one, India and a few others two).
const enForms = (e) => [].concat(e?.form || []);
function enFormTile(f, where = '') {
  return `<li class="en-tag en-form"><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${icon('phone')}<small>${where ? `${esc(where)} · ` : ''}${f.optional ? 'Optional' : 'Online form'}</small><b>${esc(f.name)}</b><span class="en-when">${esc(f.when)}</span></a></li>`;
}
// Tanzania's visitor insurance: why, how long, and the official site for the place you reach first.
function enCoverHtml(k, first = '') {
  return `<p class="en-note">${icon('shield')}<span>${esc(k.why)}</span></p><ul class="en-tiles"><li class="en-tag en-form"><a href="${esc(k.at[first] || k.at[''])}" target="_blank" rel="noopener noreferrer">${icon('phone')}<small>Official site</small><b>US$${k.usd} each</b><span class="en-when">Good for ${k.days} days</span></a></li></ul><p class="mv-fine">Checked ${esc(EN_CHECKED)} · ${external(k.src, 'GOV.UK ↗')}</p>`;
}
// Here for work: what a meeting needs, by the same official pages. `work` is read for the countries
// most work trips go to; elsewhere it links to the page.
function enWorkHtml(e, name = '') {
  if (e.need === 'home') return '';
  const w = e.work || {},
    [b, t] =
      w.need === 'free'
        ? ['Meetings: fine', w.days ? `without a visa, up to ${w.days} days` : 'without a visa']
        : w.need === 'visa'
          ? ['For work', 'a business visa is listed']
          : ['For work', 'the rule can differ from a visit'];
  return `<p class="en-note en-work">${icon('work')}<span>${name ? `${esc(name)}. ` : ''}<b>${b}</b>, ${t}. ${w.note ? `${esc(w.note)} ` : ''}${external(w.url || e.src, `${w.url ? 'Official site' : 'Check'} ↗`)}</span></p>`;
}
function enBringHtml(bring) {
  return bring?.length
    ? `<h4 class="mv-sub">Leave at home</h4><ul class="en-bring">${bring.map(([ico, t]) => `<li>${icon(ico)}<span>${esc(t)}</span></li>`).join('')}</ul>`
    : '';
}

// The country's card on the Practical tab.
function entryHtml(c) {
  const e = c.entry;
  if (!e) return '';
  const home = enHome(),
    ours = home === EN_FOR;
  if (e.need === 'home' && ours) return '';
  if (home === c.country) return '';
  const need = EN_NEED[e.need] || EN_NEED.visa;
  const tiles = ours
    ? [
        `<li class="en-tag en-need en-${e.need}">${icon(need[1])}<small>Visa</small><b>${esc(enCap(e.need === 'free' ? need[0] : e.need === 'eta' ? `${e.name} online` : e.name || need[0]))}</b></li>`,
        e.days &&
          `<li class="en-tag">${icon('calendar')}<small>Stay up to</small><b>${esc(enDays(e))}</b>${e.zone ? `<span class="en-when">${esc(enZoneText(e))}</span>` : ''}</li>`,
        `<li class="en-tag">${icon('passport')}<small>Passport</small><b>${esc(enPassText(e.pp))}</b>${e.pages ? `<span class="en-when">${e.pages} blank page${e.pages > 1 ? 's' : ''}</span>` : ''}</li>`,
      ]
    : [
        `<li class="en-tag en-form"><a href="${esc(enAdvice(home))}" target="_blank" rel="noopener noreferrer">${icon('passport')}<small>Visa</small><b>Check for your passport</b><span class="en-when">${esc(home)} advice ↗</span></a></li>`,
      ];
  tiles.push(...enForms(e).map((f) => enFormTile(f)));
  tiles.push(enCarryTile(e));
  const soon = e.soon && EN_SOON[e.soon];
  const fever = enFever().find((x) => x.name === c.country)?.why || EN_YF[e.yf];
  const lines = [
    ours && e.back && enBackOn(e.back) && enBackHtml(e.back),
    fever && `<p class="en-note">${icon('health')}<span>${esc(fever)}</span></p>`,
    e.cover &&
      `<p class="en-note">${icon('shield')}<span><b>${esc(e.cover.name)}</b>, US$${e.cover.usd} each. ${external(e.cover.at[c.id] || e.cover.at[''], 'Official site ↗')}</span></p>`,
    ours && S.work.on && enWorkHtml(e),
    ours && e.note && `<p class="en-note">${icon('info')}<span>${esc(e.note)}</span></p>`,
    soon &&
      `<p class="en-note">${icon('clock')}<span><b>${esc(e.soon)}</b>, a small online permit for Europe, is coming: ${esc(soon.when)}. Nothing to do yet.</span></p>`,
  ].filter(Boolean);
  const go =
    ours && e.url && e.need !== 'free'
      ? `<div class="fd-actions">${enLink(e.url, 'Official site')}</div><p class="en-calm">${icon('shield')}Copy sites charge more. Use this one.</p>`
      : '';
  return `<section class="entrycard" id="qg-entry" aria-labelledby="en-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('passport')}</span><div><h3 id="en-h-${c.id}">At the border</h3><p>Getting into ${esc(c.country)}</p></div></header><ul class="en-tiles">${tiles.filter(Boolean).join('')}</ul>${lines.join('')}${go}${enBringHtml(e.bring)}<p class="mv-fine">${ours ? 'For Canadian passports · ' : ''}Checked ${esc(EN_CHECKED)} · ${external(ours ? e.src : enAdvice(home), ours ? 'travel.gc.ca ↗' : 'Your government ↗')}${ours ? ` · ${external(EN_ANY, 'Other passport? ↗')}` : ''}</p></section>`;
}

// ---------- Yellow fever cards, and rules for coming home ----------

// The card is proof of the vaccine; it counts from 10 days after the jab.
const EN_YF = {
  all: 'Everyone needs a yellow fever card to get in.',
  ask: 'Officials can ask for a yellow fever card.',
};
const EN_YF_CARD =
  'https://www.canada.ca/en/public-health/services/travel-health/yellow-fever.html#select-centre';
// Trip countries where the card is needed, and why: everyone, or because an earlier stop is a
// country with yellow fever (Peru, then Costa Rica).
function enFever(list = enTripCountries()) {
  const out = [];
  for (const x of list) {
    const { yf } = x.e;
    if (!yf) continue;
    // Colombia can ask anyone, and does ask those who come from Brazil (yfFrom).
    const of = x.e.yfFrom || yf,
      from =
        EN_YF[yf] && !x.e.yfFrom
          ? []
          : list.filter(
              (r) =>
                r.e.yfRisk &&
                r.name !== x.name &&
                r.first < x.last &&
                (!Array.isArray(of) || of.includes(r.name)),
            );
    if (EN_YF[yf] && !from.length) {
      out.push({ name: x.name, why: EN_YF[yf], all: yf === 'all' });
      continue;
    }
    if (from.length)
      out.push({
        name: x.name,
        why: `Yellow fever card needed, coming from ${listNames(from.map((r) => r.name))}.`,
        all: true,
      });
  }
  return out;
}

// A rule for flying home still holds on a day (today, or the trip's last day).
const enBackOn = (b, iso = tlToday()) => iso <= b.until;
const enBackHtml = (b) =>
  `<p class="en-warn">${icon('health')}<span><b>${esc(b.title)}.</b> ${esc(b.text)}, until ${esc(enDate(new Date(b.until + 'T12:00:00Z')))}. ${external(b.url, 'The rule ↗')}</span></p>`;
// Trip countries whose rule would catch this trip: home before it ends, within its days of leaving.
function enBackHome(list) {
  const end = list.reduce((m, x) => (x.outDate > m ? x.outDate : m), null);
  return list.filter(
    ({ e, outDate }) =>
      e.back &&
      enBackOn(e.back) &&
      (!end || (enBackOn(e.back, enIso(end)) && (end - outDate) / 864e5 < e.back.days)),
  );
}

// ---------- Ready to go ----------

// Each country on the trip with the first and last day there, and its entry facts.
function enTripCountries() {
  const dates = typeof rdDates === 'function' ? rdDates() : null,
    list = rdDayList(),
    out = new Map();
  list.forEach((d, i) => {
    for (const c of d.to ? [d.city, d.to] : [d.city]) {
      if (!c?.entry) continue;
      const x = out.get(c.country) || {
        name: c.country,
        // On Hajj, only a Hajj visa will do (src/journey.js).
        e: jnEntry(c),
        first: i,
        last: i,
        at: new Set(),
        ship: true,
      };
      x.at.add(i);
      // Only ever called at by ship: the forms for people who fly in may not be asked of you.
      x.ship &&= d.day?.cz?.kind === 'port';
      x.last = i;
      out.set(c.country, x);
    }
  });
  const at = (i) => {
    if (!dates) return null;
    const t = new Date(dates.first + 'T12:00:00Z');
    t.setUTCDate(t.getUTCDate() + i);
    return t;
  };
  const home = enHome();
  // Days in a country count the travel days in and out too, as border officers count them.
  for (const x of out.values()) x.days = x.at.size;
  return [...out.values()]
    .filter((x) => (x.e.need !== 'home' || home !== EN_FOR) && x.name !== home)
    .map((x) => ({ ...x, inDate: at(x.first), outDate: at(x.last) }));
}

// The date the passport has to last to for this trip: the latest any country on it asks.
function enPassNeed(list) {
  let best = null;
  for (const x of list) {
    if (!x.outDate) continue;
    const [m, at] = x.e.pp || [0];
    const d = new Date((at === 'in' ? x.inDate : x.outDate).getTime());
    if (m) enAddMonths(d, m);
    if (!best || d > best.d) best = { d, x };
  }
  return best;
}
// Add months without spilling over: 31 Aug + 6 months is 28 Feb (29 in a leap year), not 3 Mar.
function enAddMonths(d, m) {
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + m);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}
const enIso = (d) => d.toISOString().slice(0, 10);
const enDate = (d) =>
  dateGB(d, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

// The passport's end date, kept on this phone only.
const EN_PASS = 'tr-passport-v1';
function enPassEnd() {
  try {
    const v = localStorage.getItem(EN_PASS) || '';
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  } catch {
    return '';
  }
}
function enPassSave(v) {
  lvSet(EN_PASS, /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
}

// What a permit's wait means this close to the day.
function enWait(e, left) {
  if (e.need === 'visa') return 'visas can take weeks. Ask the embassy before you book.';
  if (e.waitIs === 'min')
    return left < e.wait
      ? `the online one takes ${e.wait}+ days. Ask the consulate before you book.`
      : `ask for it ${e.wait}+ days before you land.`;
  return `can take up to ${e.wait} days. You need it to board.`;
}

// Three rows for Ready to go. ours=false keeps only what holds for every passport.
function enReadyRows() {
  const list = enTripCountries();
  if (!list.length) return [];
  const ours = enOurs(),
    home = enHome(),
    left = lmLeft(),
    hurry = left !== null && left < 30,
    rows = [];
  // Passport: the exact date, and whether the saved passport reaches it.
  const need = ours ? enPassNeed(list) : null,
    end = enPassEnd(),
    pages = Math.max(0, ...list.map((x) => x.e.pages || 0));
  const ok = need && end ? end >= enIso(need.d) : null;
  const byCountry =
    ours && list.length > 1
      ? `<ul class="en-list">${[...enByRule(list)].map(([rule, xs]) => `<li>${icon('passport')}<b>${esc(xs.map((x) => x.name).join(', '))}</b><span>${esc(rule)}</span></li>`).join('')}</ul>`
      : '';
  rows.push({
    id: 'passport',
    ico: 'passport',
    title: 'Passport',
    short:
      ok === false
        ? hurry
          ? 'Get a new one in person, now'
          : 'Renew it: it runs out too soon'
        : need
          ? `Valid to ${enDate(need.d)} or later${pages ? ` · ${pages} blank pages` : ''}`
          : 'Valid 6+ months after you fly home',
    more: `${byCountry}<label class="en-end">${icon('calendar')}<span>My passport runs out</span><input type="date" id="en-pass-end" value="${esc(end)}"></label>${ok === false ? `<p class="en-warn">${icon('info')}<span>${hurry ? `Urgent pick-up is ready by the end of the next business day. Go in person, with proof of your trip. ${external(EN_URGENT, 'How ↗')}` : 'Renewing takes a few weeks.'} ${hurry ? '' : external('https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-passports.html', 'Renew ↗')}</span></p>` : end ? '' : '<p class="en-calm">Kept on this phone only.</p>'}`,
    auto: ok === true,
    warn: ok === false,
  });
  // Visa: only what this trip asks for; a calm "none" otherwise.
  const asks = ours ? list.filter((x) => x.e.need !== 'free') : [],
    soon = [...new Set(list.map((x) => x.e.soon).filter(Boolean))],
    long = ours ? enLongStays(list) : [],
    // Days to go: a permit is for today, and a visa may not come in time.
    now = lmClose() ? asks.filter((x) => x.e.need !== 'arrival') : [],
    ask = now.some((x) => x.e.need === 'visa' || (x.e.waitIs === 'min' && left < x.e.wait)),
    slow = now.filter((x) => x.e.need === 'visa' || x.e.wait),
    // Meetings can ask for more than a visit does.
    jobs = ours && S.work.on ? list.filter((x) => x.e.need !== 'home') : [],
    bring = list
      .flatMap((x) => (x.e.bring || []).map((b) => [...b, x.name]))
      // Vapes have their own row, with what happens if you bring one (smReadyRow in src/smoke.js).
      .filter((b) => b[1] !== 'Vapes' || !smInfo({ country: b.at(-1) })?.vape)
      .filter((b, i, a) => a.findIndex((y) => y[1] === b[1]) === i);
  const visaMore = [
    ours
      ? `<ul class="en-list">${enFreeGrouped(list)
          .map((x) => {
            const n = EN_NEED[x.e.need] || EN_NEED.visa;
            return `<li class="en-${x.e.need}">${icon(n[1])}<b>${esc(x.name)}</b><span>${esc(x.e.need === 'free' ? `${n[0]}${x.e.days ? ` · ${enDays(x.e)}${x.e.zone ? ` (${x.e.zone})` : ''}` : ''}` : enCap(x.e.name || n[0]))}</span>${x.e.need !== 'free' && x.e.url ? `<a class="inline-link" href="${esc(x.e.url)}" target="_blank" rel="noopener noreferrer">Official site ↗</a>` : ''}</li>`;
          })
          .join(
            '',
          )}</ul>${asks.some((x) => x.e.url) ? `<p class="en-calm">${icon('shield')}Copy sites charge more. Use the official one.</p>` : ''}`
      : `<p>${external(enAdvice(home), `Check ${home}’s advice for each country ↗`)}</p>`,
    ...jobs.map((x) => enWorkHtml(x.e, jobs.length > 1 ? x.name : '')),
    ...slow.map(
      (x) =>
        `<p class="en-warn">${icon('clock')}<span><b>${esc(x.name)}</b>: ${enWait(x.e, left)}</span></p>`,
    ),
    ...long.map(
      (x) =>
        `<p class="en-warn">${icon('info')}<span>${esc(x.name)}: ${x.days} days planned, ${x.e.days} allowed${x.zone ? ' in all of them together' : ''}.${x.e.ext ? ` ${esc(x.e.ext)}` : ''}</span></p>`,
    ),
    ...soon.map(
      (s) =>
        `<p class="en-note">${icon('clock')}<span><b>${esc(s)}</b> is coming (${esc(EN_SOON[s]?.when || 'later')}). Nothing to do yet.</span></p>`,
    ),
    bring.length
      ? `<h5 class="en-h">Leave at home</h5><ul class="en-bring">${bring.map(([ico, t, n]) => `<li title="${esc(n)}">${icon(ico)}<span>${esc(t)}</span></li>`).join('')}</ul>`
      : '',
  ].join('');
  rows.push({
    id: 'permit',
    ico: 'sign',
    title: 'Visa',
    short: !ours
      ? 'Check for your passport'
      : long.length
        ? `Too many days in ${long.map((x) => x.name).join(', ')}`
        : asks.length > 2
          ? `Needed for ${asks.map((x) => x.name).join(', ')}`
          : asks.length
            ? asks
                .map(
                  (x) =>
                    `${x.e.short ? x.e.short : x.e.need === 'eta' ? x.e.name : x.e.need === 'evisa' ? 'e-visa' : x.e.need === 'arrival' ? 'visa on arrival' : 'visa'} for ${x.name}`,
                )
                .join(' · ')
                .replace(/^./, (s) =>
                  now.length ? `${ask ? 'Ask the embassy' : 'Apply'} today: ${s}` : s.toUpperCase(),
                )
            : jobs.some((x) => x.e.work?.need !== 'free')
              ? `None for a visit. For work, check ${listNames(jobs.filter((x) => x.e.work?.need !== 'free').map((x) => x.name))}`
              : 'None needed',
    more: visaMore,
    auto: ours && !asks.length && !long.length && jobs.every((x) => x.e.work?.need === 'free'),
    warn: long.length > 0,
    soon: now.length > 0,
  });
  // Arrival forms: the online ones some countries want before you land.
  const forms = list.flatMap((x) =>
    enForms(x.e).map((form) => ({
      name: x.name,
      form: x.ship ? { ...form, when: 'Ask your cruise line if you need it' } : form,
    })),
  );
  if (forms.length)
    rows.push({
      id: 'forms',
      ico: 'phone',
      title: forms.length > 1 ? 'Arrival forms' : 'Arrival form',
      short:
        forms.length > 2
          ? `For ${[...new Set(forms.map((x) => x.name))].join(', ')}`
          : forms.length > 1
            ? forms.map((x) => x.form.name).join(' · ')
            : `${forms[0].form.name} · ${forms[0].form.when.toLowerCase()}`,
      more: `<ul class="en-tiles">${forms.map((x) => enFormTile(x.form, forms.length > 1 ? x.name : '')).join('')}</ul><p class="en-calm">${icon('shield')}Free on the official site.</p>`,
    });
  // An insurance the country itself sells, from the site for where you land first.
  for (const x of list.filter((y) => y.e.cover)) {
    const k = x.e.cover,
      land = rdDayList()[x.first];
    rows.push({
      id: 'cover',
      ico: 'shield',
      title: k.name,
      short: `US$${k.usd} each, before you land`,
      more: enCoverHtml(k, [land?.to, land?.city].find((c) => c?.country === x.name)?.id),
    });
  }
  // A ticket out for an open plan, and what a land border adds (src/longtrip.js).
  if (ours) rows.push(...ltEntryRows(list));
  // Yellow fever card: the vaccine has to be 10 days old, so it comes up with the clinic.
  const fever = enFever(list),
    must = fever.filter((x) => x.all);
  if (fever.length)
    rows.push({
      id: 'yfcard',
      ico: 'health',
      title: 'Yellow fever card',
      short: must.length
        ? `Needed for ${listNames(must.map((x) => x.name))}`
        : `${listNames(fever.map((x) => x.name))} can ask for it`,
      more: `<ul class="en-list">${fever.map((x) => `<li>${icon('health')}<b>${esc(x.name)}</b><span>${esc(x.why)}</span></li>`).join('')}</ul><p class="en-calm">${icon('calendar')}${left !== null && left < 10 ? `One given today counts from ${esc(enDate(new Date(tpShift(tlToday(), 10) + 'T12:00:00Z')))}.` : 'Get the vaccine at least 10 days before.'} ${external(EN_YF_CARD, 'Find a clinic ↗')}</p>`,
    });
  // A rule waiting at home, such as a quarantine: worth knowing before anything is booked.
  const back = ours ? enBackHome(list) : [];
  if (back.length)
    rows.push({
      id: 'back',
      ico: 'home',
      title: back[0].e.back.title,
      short: `After ${listNames(back.map((x) => x.name))}`,
      more: back.map((x) => enBackHtml(x.e.back)).join(''),
    });
  return rows;
}

// Countries grouped by passport rule, so five "6 months when you land" read as one line.
function enByRule(list) {
  const m = new Map();
  for (const x of list) {
    const k = enPassText(x.e.pp);
    m.set(k, [...(m.get(k) || []), x]);
  }
  return m;
}

// The Visa list, with countries that need nothing and share one rule on one line
// ("France, Italy, Spain: No visa · 90 days in 180 (Schengen)").
function enFreeGrouped(list) {
  const out = [],
    seen = new Map();
  for (const x of list) {
    if (x.e.need !== 'free') {
      out.push(x);
      continue;
    }
    const k = `${x.e.days}|${x.e.per}|${x.e.zone}`,
      g = seen.get(k);
    if (g) g.name += `, ${x.name}`;
    else {
      const y = { ...x };
      seen.set(k, y);
      out.push(y);
    }
  }
  return out;
}

// Stays longer than allowed: per country, and per zone where countries share one allowance
// (Schengen counts every day in any of them).
function enLongStays(list) {
  // Schengen days are counted as one set of dates, so a France to Italy travel day counts once.
  const out = [],
    zones = new Map();
  for (const x of list) {
    if (!x.e.days) continue;
    if (!x.e.zone) {
      if (x.days > x.e.days) out.push(x);
      continue;
    }
    const z = zones.get(x.e.zone) || {
      name: `${x.e.zone} countries`,
      zone: x.e.zone,
      at: new Set(),
      e: x.e,
      n: 0,
    };
    for (const i of x.at) z.at.add(i);
    z.days = z.at.size;
    z.n++;
    zones.set(x.e.zone, z);
  }
  for (const z of zones.values())
    if (z.days > z.e.days)
      out.push(z.n > 1 ? z : { ...z, name: list.find((x) => x.e.zone === z.zone).name, zone: '' });
  return out;
}

// The passport date changed: keep it and draw Ready to go again.
function enPassChanged(input) {
  enPassSave(input.value);
  const y = window.scrollY;
  route();
  window.scrollTo(0, y);
}
