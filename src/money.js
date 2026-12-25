// Money, made calm. Not knowing what things cost is one of the top reasons people put a trip off,
// and on the road the worry is "am I spending too much?" So:
//   - on a city page, one Money card: what a day costs in the local money and in yours, whether
//     to tip, cash or card, a price check of three everyday amounts, and a few short tips
//   - on a planned trip, once it starts: a tap to note what you spent, and a running total
//     against the plan so far (Cost tab, and one line under Today on the Route tab)
//
// Data: data/money.json per country (tip [0-3, chip], one money note, sources), attached to each
// city's details as c.money by build.mjs. Daily costs are the city's own dailyBudget and
// cashPerDay; exchange rates are COSTS.fx (costs.json, refreshed weekly from data/fx.json), dated by fxAsOf().
// Spending is kept on this phone only (localStorage "tr-spend-v1"), never sent anywhere.

// The general tips, from the Government of Canada's "Travelling and money" page:
// https://travel.gc.ca/en/travelling/money
const MN_TIPS = [
  ['coin', 'When a card machine or ATM asks, pick the local currency. Your own costs more.'],
  ['wallet', 'Use bank ATMs, and take out more, less often: each withdrawal has a fee.'],
  ['phone', 'Tell your bank your travel dates, so your card isn’t blocked.'],
  ['shield', 'Keep cash in two places, and only a few days’ worth.'],
  ['sign', 'Airport and hotel exchange desks give the worst rates.'],
];
const MN_TIP_LABEL = ['No tip', 'Round up', 'About 10%', 'Tip expected'];
const MN_KINDS = [
  ['food', 'Food', 'food'],
  ['move', 'Getting around', 'train'],
  ['see', 'Sights', 'pin'],
  ['shop', 'Shopping', 'bag'],
  ['stay', 'Stay', 'moon'],
  ['other', 'Other', 'coin'],
];
const MN_KIND = Object.fromEntries(MN_KINDS.map((k) => [k[0], k]));

// Money in a currency, the way price tags show it there ("¥1,000", "€20", "$200" in Mexico).
// A bare "$" away from the US could be anyone's dollar: "NT$35", "A$22", "MX$60" (as priceFmt does).
function mnSign(cur, display = 'narrowSymbol') {
  if (cur === 'XPF') return 'code';
  if (display !== 'narrowSymbol' || cur === 'USD') return display;
  try {
    const one = intlFmt('NumberFormat', 'en-US', {
      style: 'currency',
      currency: cur,
      currencyDisplay: display,
    }).format(1);
    return one.startsWith('$') ? 'symbol' : display;
  } catch (e) {
    return display;
  }
}
function mnFmt(n, cur, display = 'narrowSymbol') {
  try {
    // US dollars shown to someone whose own money is another dollar: "US$0.80", not "$0.80".
    const us = cur === 'USD' && budgetCurrency() !== 'USD' ? 'US' : '';
    return (
      us +
      intlFmt('NumberFormat', 'en-US', {
        style: 'currency',
        currency: cur,
        currencyDisplay: mnSign(cur, display),
        maximumFractionDigits: Math.abs(n) < 10 && n % 1 ? 2 : 0,
      }).format(n)
    );
  } catch (e) {
    return `${cur} ${num(Math.round(n))}`;
  }
}
// Long local amounts said short, the way people there say them: "Rp 2M", "UZS 50K" (fits a small box).
function mnShort(n, cur) {
  const full = mnFmt(n, cur);
  if (full.length <= 9 || Math.abs(n) < 1000) return full;
  try {
    return intlFmt('NumberFormat', 'en-US', {
      style: 'currency',
      currency: cur,
      currencyDisplay: mnSign(cur),
      notation: 'compact',
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    })
      .format(n)
      .replace(/\u00a0/g, ' ');
  } catch (e) {
    return full;
  }
}
// Your own money, rounded the way people think about it: CA$9, CA$45, CA$120, CA$1,250.
function mnHome(usd, cur = budgetCurrency()) {
  const v = fromUSD(usd, cur),
    a = Math.abs(v),
    r = a < 20 ? Math.round(v) : a < 1000 ? Math.round(v / 5) * 5 : niceRound(v);
  return mnFmt(r || (v ? Math.sign(v) : 0), cur, 'symbol');
}
const mnSame = (cur) => cur === budgetCurrency() || !COSTS.fx[cur];
// "≈ CA$60–120" beside a local range, or nothing when it is your own money.
function mnHomeRange(r, cur) {
  if (mnSame(cur)) return '';
  const [a, b] = r.map((n) => mnHome(toUSD(n, cur)));
  return a === b ? `≈ ${a}` : `≈ ${a}–${b.replace(/^[^\d]+/, '')}`;
}
function mnRange(r, cur) {
  // Eight-digit amounts (Iranian rials) read as "IRR 61M–130M".
  const f = mnFmt(r[1], cur).length > 12 ? mnShort : mnFmt;
  return r[0] === r[1] ? f(r[0], cur) : `${f(r[0], cur)}–${f(r[1], cur).replace(/^[^\d]+/, '')}`;
}
// Three everyday amounts in the local money, near a coffee, a meal and a big day out.
function mnSteps(cur) {
  const fx = COSTS.fx[cur];
  if (!fx) return [];
  const nice = (x) => {
    const p = 10 ** Math.floor(Math.log10(x)),
      m = x / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  };
  return [...new Set([5, 25, 100].map((usd) => nice(usd / fx)))];
}
function mnCurName(cur) {
  try {
    // "Japanese Yen" reads as a heading; "Japanese yen" as a word.
    const n = intlFmt('DisplayNames', 'en', { type: 'currency' }).of(cur);
    return n.replace(/ (\w+)$/, (_, w) => ' ' + w.toLowerCase());
  } catch (e) {
    return cur;
  }
}

// The glance tile's second line: a day here in your own money.
function mnGlanceHome(c) {
  const t = mnHomeRange(c.dailyBudget, c.currency);
  return t ? `<small class="g-home">${esc(t)}</small>` : '';
}

// The city's Money card, at the top of the Practical tab after the quick guide.
function cityMoney(c) {
  const m = c.money || {},
    k = c.countryGuide || {},
    cur = c.currency,
    home = mnHomeRange(c.dailyBudget, cur),
    tip = m.tip,
    chips = [
      tip &&
        `<span class="mn-chip mn-tip-${tip[0]}" title="Tipping: ${MN_TIP_LABEL[tip[0]]}">${icon('coin')}<small>Tip</small><b>${esc(tip[1])}</b></span>`,
      k.pay &&
        `<span class="mn-chip mn-pay-${k.pay[0]}">${icon('wallet')}<small>Pay</small><b>${esc(['', 'Card is fine', 'Card and cash', 'Mostly cash'][k.pay[0]])}</b></span>`,
      c.cashPerDay &&
        k.pay?.[0] !== 1 &&
        `<span class="mn-chip">${icon('bag')}<small>Cash a day</small><b>${esc(mnRange(c.cashPerDay, cur))}</b></span>`,
    ].filter(Boolean);
  const steps = mnSame(cur) ? [] : mnSteps(cur);
  // Small print for how fresh the conversion is, only when there is one.
  const asOf = home ? `<small class="mn-asof">${esc(fxAsOf(cur, budgetCurrency()))}</small>` : '';
  const check = steps.length
    ? `<div class="mn-check"><h4>${icon('sign')}Price check</h4><ul${steps.some((n) => mnShort(n, cur).length > 7) ? ' class="long"' : ''}>${steps.map((n) => `<li><b>${esc(mnShort(n, cur))}</b><span>≈ ${esc(mnHome(toUSD(n, cur)))}</span></li>`).join('')}</ul>${asOf}</div>`
    : asOf;
  // The country's own words on paying, cash and tipping (data/guide.json) open first, so the
  // quick guide does not say them a second time.
  const cash = c.cashTip
    ? c.cashTip +
      (c.cashPerDay
        ? ` Carry about ${range(c.cashPerDay, cur)} per person a day; it is part of your spending budget, not extra.`
        : '')
    : '';
  const tips = [
    k.pay?.[1] && `<li class="mn-local">${icon('wallet')}<span>${esc(k.pay[1])}</span></li>`,
    cash && `<li class="mn-local">${icon('bag')}<span><b>Cash.</b> ${esc(cash)}</span></li>`,
    k.tip && `<li class="mn-local">${icon('coin')}<span><b>Tipping.</b> ${esc(k.tip)}</span></li>`,
    // Going home owns tax back; Fair prices owns "which money to pick" when it shows that tile.
    m.note &&
      !(/tax-free|tax back|refund/i.test(m.note) && c.leave?.tax && c.leave.tax.how !== 'none') &&
      `<li class="mn-local">${icon('pin')}<span>${esc(m.note)}</span></li>`,
    ...MN_TIPS.filter((x, i) => i || !(c.fair && !mnSame(cur))).map(
      ([i, t]) => `<li>${icon(i)}<span>${esc(t)}</span></li>`,
    ),
  ].filter(Boolean);
  const srcs = [
    ...(m.sources || []),
    {
      title: 'Government of Canada: Travelling and money',
      url: 'https://travel.gc.ca/en/travelling/money',
    },
    ...(home ? MN_FX_SRC : []),
  ];
  return `<section class="moneycard" id="city-money" aria-labelledby="mn-h-${c.id}"><header class="mn-head"><span class="mn-coin" aria-hidden="true">${icon('wallet')}</span><div><h3 id="mn-h-${c.id}">Money</h3><p class="mn-cur">${esc(mnCurName(cur))}</p></div></header><div class="mn-day"><small>A day, each</small><b>${esc(mnRange(c.dailyBudget, cur))}</b>${home ? `<span class="mn-home">${esc(home)}</span>` : ''}<span class="mn-what">${icon('food')}${icon('train')}${icon('pin')}<span>Food, getting around, sights${c.dayFee ? `, ${esc(c.dayFee)}` : ''}</span></span></div>${chips.length ? `<div class="mn-chips">${chips.join('')}</div>` : ''}${check}<details class="soft-fold mn-more"><summary>Money tips</summary><ul class="mn-tips">${tips.join('')}</ul><p class="mn-fine">${esc(c.budgetNote || 'Hotels, flights, shopping and big tours are extra.')} Rough ranges, not quotes.</p><p class="qg-src">${srcs.map((s) => external(s.url, esc(s.title) + ' ↗')).join(' · ')}</p></details></section>`;
}
// Credit for the rates (the Bank of Canada asks to be named; ours are converted through US dollars).
const MN_FX_SRC = [
  {
    title: 'Exchange rates: Bank of Canada',
    url: 'https://www.bankofcanada.ca/rates/exchange/daily-exchange-rates/',
  },
  {
    title: 'European Central Bank',
    url: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html',
  },
];

// ---- Spending on the trip ----------------------------------------------------------------
const MN_KEY = 'tr-spend-v1';
function mnLoad() {
  try {
    const v = JSON.parse(localStorage.getItem(MN_KEY) || '[]');
    return Array.isArray(v)
      ? v.filter(
          (x) =>
            x &&
            /^\d{4}-\d\d-\d\d$/.test(x.d) &&
            Number.isFinite(x.a) &&
            x.a > 0 &&
            COSTS.fx[x.cur] &&
            MN_KIND[x.k],
        )
      : [];
  } catch (e) {
    return [];
  }
}
function mnStore(list) {
  if (!keepWrite(MN_KEY, JSON.stringify(list.slice(-3000))))
    toast('This browser can’t keep spending notes.');
}
// The trip's dates and where today is, or null without a start date.
function mnTrip() {
  const dates = rdDates();
  if (!dates) return null;
  const days = rdDayList(),
    i = tpDays(dates.first, dates.today),
    d = days[Math.min(Math.max(i, 0), days.length - 1)],
    here = d ? d.to || d.city : C[S.trip[0]],
    style = B().style === 'comfort' ? 1 : 0;
  // The plan for one person: each day's city allowance, in US dollars.
  const plan = days.map((x) => toUSD(x.city.dailyBudget[style], x.city.currency));
  const sum = (xs) => xs.reduce((s, v) => s + v, 0);
  const spent = mnLoad().filter((x) => x.d >= dates.first && x.d <= dates.last);
  return {
    ...dates,
    i,
    days: days.length,
    here,
    on: i >= 0,
    planAll: sum(plan),
    planNow: sum(plan.slice(0, Math.min(i + 1, plan.length))),
    spent,
    total: sum(spent.map((x) => toUSD(x.a, x.cur))),
    todayTotal: sum(spent.filter((x) => x.d === dates.today).map((x) => toUSD(x.a, x.cur))),
  };
}
function mnState(t) {
  if (!t.planNow) return ['fit', ''];
  const gap = t.total - t.planNow;
  if (gap <= 0) return ['fit', `${mnHome(-gap)} under plan`];
  if (gap <= t.planNow * 0.1) return ['fit', 'Right on plan'];
  return ['over', `${mnHome(gap)} over plan`];
}

// One line under Today on the Route tab.
function mnTodayHtml() {
  const t = S.trip.length && mnTrip();
  if (!t || !t.on || t.today > t.last) return '';
  // Nothing to count yet while the others are there and you are not (src/comego.js).
  if (!t.todayTotal && cgBefore(rdDates())) return '';
  const [st, says] = mnState(t);
  return `<div class="mn-today"><span class="mn-coin" aria-hidden="true">${icon('wallet')}</span><span class="mn-today-txt"><small>Spent today</small><b>${esc(mnHome(t.todayTotal))}</b></span>${says ? `<span class="fitnote ${st}">${esc(says)}</span>` : ''}<button class="btn small" data-action="mn-add">${icon('plus')} Add</button></div>`;
}

// The Cost tab, once the trip has started: spent so far against the plan so far.
function mnTripHtml() {
  const t = S.trip.length && mnTrip();
  if (!t || (!t.on && !t.spent.length)) return '';
  const [st, says] = mnState(t),
    day = Math.min(t.i + 1, t.days),
    max = Math.max(t.total, t.planAll) || 1,
    w = Math.round((t.total / max) * 100),
    mark = Math.round((t.planNow / max) * 100);
  const byKind = MN_KINDS.map(([k, label, ic]) => [
    label,
    ic,
    t.spent.filter((x) => x.k === k).reduce((s, x) => s + toUSD(x.a, x.cur), 0),
  ]).filter((x) => x[2] > 0);
  const recent = [...t.spent].reverse().slice(0, 30);
  return `<section class="mn-trip" aria-labelledby="mn-trip-h"><div class="mn-trip-top"><div><span class="eyebrow">${t.on && t.today <= t.last ? `Day ${day} of ${t.days}` : 'Your trip'}</span><h2 id="mn-trip-h">Spent ${esc(mnHome(t.total))}</h2><p class="mn-sub">Plan by today ${esc(mnHome(t.planNow))} · whole trip ${esc(mnHome(t.planAll))}</p></div><button class="btn small" data-action="mn-add">${icon('plus')} Add</button></div><div class="mn-bar ${st}" role="img" aria-label="Spent ${esc(mnHome(t.total))}, plan by today ${esc(mnHome(t.planNow))}"><i style="width:${w}%"></i><em style="left:${mark}%"></em></div>${says ? `<p class="fitnote ${st}">${esc(says)}</p>` : ''}${byKind.length ? `<div class="mn-chips">${byKind.map(([l, ic, v]) => `<span class="mn-chip">${icon(ic)}<small>${esc(l)}</small><b>${esc(mnHome(v))}</b></span>`).join('')}</div>` : ''}${recent.length ? `<details class="soft-fold mn-list" data-keep="mn-list"><summary>What you noted (${t.spent.length})</summary><ul>${recent.map((x) => `<li>${icon(MN_KIND[x.k][2])}<span>${esc(MN_KIND[x.k][1])}<small>${esc(+x.d.slice(8) + ' ' + MONTHS[+x.d.slice(5, 7) - 1])}</small></span><b>${esc(mnFmt(x.a, x.cur))}</b><button class="iconbtn" data-action="mn-del" data-id="${x.t}" aria-label="Remove ${esc(mnFmt(x.a, x.cur))} for ${esc(MN_KIND[x.k][1])}">${icon('trash')}</button></li>`).join('')}</ul></details>` : ''}<p class="mn-fine">Just for you, kept on this phone. The plan is the day money for food, getting around and sights.</p></section>`;
}

// The sheet to note one spend: an amount, whose money, what for.
function mnOpenAdd() {
  const t = mnTrip(),
    local = t?.here?.currency || 'USD',
    home = budgetCurrency(),
    curs = [...new Set([local, home])];
  showModal(
    `<form class="modalcontent mn-add" novalidate><h2>What did you spend?</h2><div class="mn-amount"><label class="sr-only" for="mn-amt">Amount</label><input id="mn-amt" name="a" type="number" min="0" step="any" inputmode="decimal" placeholder="0" required>${curs.length > 1 ? `<div class="mn-curs" role="radiogroup" aria-label="Currency">${curs.map((c, i) => `<label class="chip-radio"><input type="radio" name="cur" value="${c}" ${i ? '' : 'checked'}><span>${esc(c)}</span></label>`).join('')}</div>` : `<input type="hidden" name="cur" value="${local}"><span class="mn-onecur">${esc(local)}</span>`}</div><div class="mn-kindpick" role="radiogroup" aria-label="What for">${MN_KINDS.map(([k, l, ic], i) => `<label class="chip-radio"><input type="radio" name="k" value="${k}" ${i ? '' : 'checked'}><span>${icon(ic)}${esc(l)}</span></label>`).join('')}</div><p class="mn-err" role="alert" hidden>Type an amount first.</p><button class="btn" type="submit">${icon('check')} Save</button></form>`,
    'Note spending',
  );
  setTimeout(() => $('#mn-amt')?.focus(), 60);
}
function mnSave(f) {
  const fd = new FormData(f),
    a = Number(String(fd.get('a') || '').replace(',', '.')),
    cur = String(fd.get('cur') || ''),
    k = String(fd.get('k') || 'other'),
    t = mnTrip();
  if (!(a > 0) || a > 1e9 || !COSTS.fx[cur] || !MN_KIND[k] || !t) {
    f.querySelector('.mn-err').hidden = false;
    return;
  }
  // Before or after the trip's dates, a spend counts on the nearest trip day.
  const d = t.today < t.first ? t.first : t.today > t.last ? t.last : t.today;
  const list = mnLoad();
  list.push({ t: Date.now(), d, a, cur, k });
  mnStore(list);
  closeModal();
  if (location.hash.startsWith('#/trip')) rerenderTrip();
  toast(`${mnFmt(a, cur)} noted`);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="mn-"]');
  if (!b) return;
  if (b.dataset.action === 'mn-add') mnOpenAdd();
  else if (b.dataset.action === 'mn-del') {
    const list = mnLoad(),
      gone = list.find((x) => String(x.t) === b.dataset.id);
    if (!gone) return;
    mnStore(list.filter((x) => x !== gone));
    rerenderTrip();
    toast('Removed', {
      label: 'Undo',
      run: () => {
        mnStore([...mnLoad(), gone].sort((x, y) => x.t - y.t));
        rerenderTrip();
      },
    });
  }
});
document.addEventListener('submit', (e) => {
  if (!e.target.matches?.('.mn-add')) return;
  e.preventDefault();
  mnSave(e.target);
});
