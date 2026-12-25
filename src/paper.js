// The trip on paper (Trip, Share, More, Print the plan): a sheet of its own rather than the screen
// with its buttons taken off. Each city opens with its drawn skyline, each day stands on a
// milestone, each place has a box to tick, and there is room to write. No photos: paper copies are
// often black and white, and ink costs money. The paper copy for a lost phone (src/planb.js) wears
// the same head and foot. Always in the light colours, whatever the app's theme.

const ppHead = (small) =>
    `<div class="pp-brand">${$('.brandmark')?.outerHTML || ''}<span>tandem<i>roads</i></span>${small ? `<small>${esc(small)}</small>` : ''}</div>`,
  ppRoad = '<i class="pp-road" aria-hidden="true"></i>',
  ppDay = (iso, weekday = 'short') =>
    dateGB(new Date(iso + 'T12:00:00Z'), {
      ...(weekday ? { weekday } : {}),
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });

function ppTripHtml() {
  const first = S.startDate || '',
    iso = (n) => {
      if (!first) return '';
      const d = new Date(first + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() + n - 1);
      return d.toISOString().slice(0, 10);
    },
    total = totalDays() + transferDays(),
    calls = new Map(S.trip.map((id) => [C[id].country, C[id].countryGuide?.emergency]));
  const side = (n) =>
    `<div class="pp-side"><b class="pp-stone">${n}</b>${first ? `<span>${esc(ppDay(iso(n)))}</span>` : ''}</div>`;
  const tickets = (n) =>
    (first ? tkOfDay(iso(n)) : [])
      .map(
        (t) =>
          `<li class="pp-ticket"><span>${t.at ? esc(tpClock(t.at)) : 'Booked'}</span><b>${esc(t.title)}</b></li>`,
      )
      .join('');
  const stop = (day, p) => {
    const at = day.at?.[p.id];
    return `<li><i class="pp-tick" aria-hidden="true"></i><div><b>${esc(p.name)}</b>${p.local?.name ? ` <span lang="${esc(p.local.lang || '')}">${esc(p.local.name)}</span>` : ''}<small>${esc([at && tpClock(at), p.area, `${p.duration} h`].filter(Boolean).join(' · '))}</small>${S.notes[p.id] ? `<em>${esc(S.notes[p.id])}</em>` : ''}</div></li>`;
  };
  let n = 0,
    out = '';
  S.trip.forEach((id, i) => {
    const c = C[id],
      stay = S.stays[id],
      // You arrive on the travel day, and sleep there that night.
      from = Math.max(1, n + (i ? 0 : 1)),
      days = citySchedule(c)
        .bins.map((day) => {
          n++;
          const more = (day.extras || []).map((p) => p.name).join(', ');
          return `<section class="pp-day">${side(n)}<ul>${tickets(n)}${day.items.map((p) => stop(day, p)).join('')}${day.items.length ? '' : `<li class="pp-free">${esc(day.continuation ? 'Overnight trip continues' : day.label || 'A free day')}</li>`}${more ? `<li class="pp-more">With energy left: ${esc(more)}</li>` : ''}<li class="pp-line" aria-hidden="true"></li></ul></section>`;
        })
        .join(''),
      when = first
        ? from === n
          ? ppDay(iso(n))
          : `${ppDay(iso(from))} to ${ppDay(iso(n))}`
        : from === n
          ? `Day ${n}`
          : `Days ${from} to ${n}`,
      next = C[S.trip[i + 1]];
    out += `<section class="pp-city"><header>${citySkyline(c)}<h2>${esc(c.name)}${c.local?.name ? ` <span lang="${esc(c.local.lang || '')}">${esc(c.local.name)}</span>` : ''}</h2><p>${esc(when)}</p><p class="pp-stay"><b>Stay</b>${stay ? `<span>${esc([stay.label, stay.address].filter(Boolean).join(', '))}</span>` : '<i aria-hidden="true"></i>'}</p>${S.notes[id] ? `<p class="pp-note">${esc(S.notes[id])}</p>` : ''}</header>${days}</section>`;
    if (next) {
      n++;
      const l = leg(c, next);
      out += `<section class="pp-day pp-go">${side(n)}<div>${ppRoad}<b>${esc(c.name)} to ${esc(next.name)}</b><small>${esc([l.mode, l.minutes && `about ${durationLabel(l.minutes)}`].filter(Boolean).join(' · '))}</small><ul>${tickets(n)}</ul></div></section>`;
    }
  });
  const help = [...calls]
    .filter(([, x]) => x)
    .map(([land, x]) => `<li><b>${esc(land)}</b> ${esc(x)}</li>`)
    .join('');
  return `<header class="pp-top">${landHtml([...calls.keys()])}${ppHead()}<h1>${esc(clNames(S.trip))}</h1><p>${esc([first && `${ppDay(first, '')} to ${ppDay(iso(total), '')} ${iso(total).slice(0, 4)}`, `${total} days`, S.people > 1 && `${S.people} travellers`].filter(Boolean).join(' · '))}</p></header>${out}<footer>${help ? `<h2>If you need help</h2><ul class="pp-help">${help}</ul>` : ''}${ppRoad}</footer>`;
}

async function ppPrintTrip() {
  // The skylines are a file of their own; with no signal the sheet goes without them.
  await skylineLoad();
  $('#pp')?.remove();
  const box = document.createElement('div');
  box.id = 'pp';
  box.className = 'pp';
  box.innerHTML = ppTripHtml();
  document.body.append(box);
  await landReady(box);
  const title = document.title,
    done = () => {
      window.removeEventListener('afterprint', done);
      // An iPhone says it is done while its preview is still being drawn.
      setTimeout(() => {
        document.body.classList.remove('pp-on');
        document.title = title;
      }, 1000);
    };
  document.body.classList.add('pp-on');
  // The name a saved PDF gets.
  document.title = `${clNames(S.trip)} · Tandem Roads`;
  window.addEventListener('afterprint', done);
  window.print();
}

// ---- If you lose your phone: the paper copy (its row is in src/planb.js)
// Global Affairs Canada's Emergency Watch and Response Centre (travel.gc.ca/emergency).
const PB_CANADA = {
  tel: '+1 613 996 8885',
  sms: '+1 613 686 3658',
  mail: 'SOS@international.gc.ca',
};
// Each trip city once, in order, with its first and last date when the trip has a start date.
function pbStops() {
  const dates = typeof rdDates === 'function' ? rdDates() : null,
    out = [];
  if (!dates) {
    for (const id of S.trip) if (C[id] && out.at(-1)?.c.id !== id) out.push({ c: C[id] });
    return out;
  }
  rdDayList().forEach((d, i) => {
    const day = new Date(dates.first + 'T12:00:00Z');
    day.setUTCDate(day.getUTCDate() + i);
    const iso = day.toISOString().slice(0, 10),
      c = d.to || d.city,
      last = out.at(-1);
    if (last && last.c.id === c.id) last.to = iso;
    else out.push({ c, from: iso, to: iso });
  });
  return out;
}

const pbDay = (iso) =>
  dateGB(new Date(iso + 'T12:00:00Z'), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
const pbBlank = (label) =>
  `<p class="pb-blank"><span>${esc(label)}</span><i aria-hidden="true"></i></p>`;

function pbPaperHtml() {
  const stops = pbStops(),
    home = typeof budgetOrigin === 'function' ? budgetOrigin() : null,
    canada = !home || home.country === 'Canada',
    ins = typeof hpIns === 'function' ? hpIns() : null,
    seen = new Set();
  const cities = stops
    .map((s) => {
      const stay = S.stays[s.c.id];
      return `<li class="pb-city"><div class="pb-when"><b>${esc(s.c.name)}</b>${s.from ? `<small>${esc(s.from === s.to ? pbDay(s.from) : `${pbDay(s.from)} – ${pbDay(s.to)}`)}</small>` : ''}</div>${stay ? `<div class="pb-stay"><b>${esc(stay.label)}</b>${stay.address ? `<span>${esc(stay.address)}</span>` : ''}</div>` : pbBlank('Stay')}</li>`;
    })
    .join('');
  const calls = stops
    .filter((s) => s.c.country !== home?.country && !seen.has(s.c.country) && seen.add(s.c.country))
    .map(
      (s) =>
        `<li><b>${esc(s.c.country)}</b><span>${esc(s.c.countryGuide?.emergency || '112')}</span></li>`,
    )
    .join('');
  const insurer = ins?.phone
    ? `<li><b>${esc(ins.name || 'Insurer')}</b><span>${esc(ins.phone)}${ins.policy ? ` · policy ${esc(ins.policy)}` : ''}</span></li>`
    : '';
  const gac = canada
    ? `<li><b>Canadians abroad, 24/7</b><span><em class="pb-nw">${PB_CANADA.tel}</em> (collect calls OK) · text <em class="pb-nw">${PB_CANADA.sms}</em> · ${PB_CANADA.mail}</span></li>`
    : '';
  return `<div class="pb-paper"><header class="pb-top">${ppHead()}${ppRoad}<h2>If my phone is lost</h2><p class="pb-noprint">Print it, or save it as a PDF and email it to yourself. Keep the paper apart from your phone.</p></header><h3>Where I sleep</h3><ul class="pb-cities">${cities}</ul><h3>Help numbers</h3><ul class="pb-calls">${calls}${insurer}${gac}</ul>${ins?.phone ? '' : pbBlank('Insurer’s 24/7 number')}${pbBlank('Someone at home')}${pbBlank('My bank’s lost card line')}${pbBlank('Passport number')}<ol class="pb-steps"><li>Lock it: icloud.com/find or google.com/android/find, from any computer.</li><li>Call your bank, then your phone company to block the SIM.</li><li>A police report helps with insurance.</li></ol><div class="fd-actions pb-noprint"><button type="button" class="btn" data-action="pb-print">${icon('print')} Print or save as PDF</button></div>${ppRoad}</div>`;
}

function pbPaper() {
  showModal(pbPaperHtml(), 'Paper copy');
}

// Print only the paper: the page behind it steps aside while the print dialog is open.
function pbPrint() {
  document.body.classList.add('pb-printing');
  const done = () => {
    document.body.classList.remove('pb-printing');
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="pb-"]');
  if (!b) return;
  if (b.dataset.action === 'pb-paper') pbPaper();
  else if (b.dataset.action === 'pb-print') pbPrint();
});
