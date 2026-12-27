// "Hear it": one tap on Next up or the big view, and the phone says what is next, when to leave,
// what is missing and what to bring, in a few short sentences.
//
//   - It asks nuPick, brMissing and brList and adds nothing of its own, so what is said can't
//     disagree with what is shown (src/nextup.js, src/bigview.js, src/bring.js).
//   - The phone's own voice only. A browser voice that is read somewhere else is never used, and
//     with no voice on the phone there is no button.
//   - After a place's English name comes its local name in a local voice, where the phone has one.
//     It is always an extra: every sentence is whole without it.
//   - Said out loud in public, so never where you sleep ("your stay") and never a booking number.
//   - It starts only on a tap and stops when the screen locks or the app is put away. An iPhone would
//     otherwise go quiet mid-sentence and carry on, out of date, on unlocking.
//
// What phones allow, and why: docs/hear.md.

const HR_TIP = 'tr-hear-tip'; // "1" once "No sound?" has been said
const HR_WAIT = 6000; // a phone's voice can take a few seconds the first time
let hrLines = null, // what is being said now; held here, as some browsers drop them mid-sentence
  hrWatch = null;

// ---------------------------------------------------------------- the words
// Short forms are for eyes: "1 h 20", "25–40 min", "8:30 am".
const hrPlain = (s) =>
  String(s)
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/(\d)\s*(h|min)?\s*–\s*(?=\d)/g, (_, d, u) => `${d}${u ? ` ${u}` : ''} to `)
    .replace(
      /\b(\d+) h\b(?: (\d+)\b(?! min))?/g,
      (_, h, m) => `${h} hour${h === '1' ? '' : 's'}${m ? ` ${m} min` : ''}`,
    )
    .replace(/\b(\d+) min walk\b/g, '$1 minute walk')
    .replace(/\b(\d+) min\b/g, (_, m) => `${m} minute${m === '1' ? '' : 's'}`)
    .replace(/(\d) (am|pm)\b/g, (_, d, x) => `${d} ${x.toUpperCase()}`);
// Where you sleep, by any name the trip has for it, is "your stay" out loud.
function hrShy(s) {
  const beds = [
    ...Object.values(S.stays).map((x) => x?.label),
    ...tkList().flatMap((t) => (t.kind === 'stay' ? [t.title, t.spot?.label] : [])),
  ].filter((x) => x?.length > 2);
  // The longest first; "Shinjuku" as a stay leaves "Shinjuku Gyoen" alone.
  for (const x of beds.sort((a, b) => b.length - a.length))
    s = s.replace(
      new RegExp(`(^|[\\s:,])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[.,:?])`, 'g'),
      '$1your stay',
    );
  return s;
}
const hrEnd = (s) => {
  const t = hrPlain(hrShy(s || '')).trim();
  return t && t[0].toUpperCase() + t.slice(1) + (/[.!?:]$/.test(t) ? '' : '.');
};
const hrWay = (way) =>
  !way
    ? ''
    : /^\d+ min walk$/.test(way)
      ? `It’s a ${way}`
      : /^(About )?\d/.test(way)
        ? `It’s ${way.replace(/^A/, 'a')}`
        : way;
// "water, hat and sunscreen", not "water and hat and sunscreen". Your own words stay as typed.
const hrList = (list) =>
  listNames(
    list.flatMap((x) => {
      if (x.own) return [x.t];
      if (x.id.startsWith('ticket-'))
        return [
          x.t.replace(/^(Ticket, |Your ticket)/, (m) =>
            m[0] === 'T' ? 'your ticket for ' : 'your ticket',
          ),
        ];
      return x.t
        .replace(', to ', ' to ')
        .replace(/^./, (c) => c.toLowerCase())
        .split(/, | and /);
    }),
  );
// The place's name as it is said there: { t, lang }, or null.
function hrLocal(e) {
  const p = P[nuPlace(e)],
    own = p?.local;
  if (!own?.name || !own.lang) return null;
  const base = (l) => sayLang(l).split('-')[0],
    city = C[p.cityId]?.say?.find((l) => base(l.voice) === base(own.lang));
  return { t: own.name, lang: city?.voice || own.lang };
}
// Everything to say about one Next up line: [{ t, lang? }], in the order you need it.
function hrSay(e, mins, here, today) {
  if (!e) return [{ t: 'Nothing next. The rest of today is yours.' }];
  const far = e.far || e.at >= 1440,
    near = huNear(e),
    at = e.at == null ? '' : lvClock(e.at),
    name = e.title.replace(/^Back to /, 'back to '),
    home = hrShy(e.title) !== e.title,
    starts =
      at &&
      (e.ticket?.kind === 'stay'
        ? `Check-in is at ${at}`
        : e.verb
          ? `${/^Be/.test(e.verb) ? e.verb : `It ${e.verb.toLowerCase()}`} at ${at}`
          : `It ${nuRide(e) ? 'leaves' : 'starts'} at ${at}`),
    first = [],
    then = [];
  if (far) {
    const by = e.by ?? (e.leave == null ? null : e.leave + 1440);
    first.push(`Tomorrow: ${name}`);
    then.push(starts);
    if (e.early) then.push('That’s too early from here. Go tonight, or ask for a later slot');
    else if (by != null)
      then.push(
        `Leave by ${e.by == null ? 'about ' : ''}${lvClock(by)}`,
        nuUp(by - 1440) && `Be ${nuUp(by - 1440)}`,
      );
    else if (e.gate != null) then.push(`Be at the airport by ${lvClock(e.gate)}`);
    then.push(hrWay(e.way));
  } else if (near) {
    first.push(`You’re here: ${name}`);
    then.push(
      e.at > mins ? `${starts}, in ${huSpan(e.at - mins)}` : at && `It started at ${at}`,
      huTicket(e, today) && 'Have your ticket ready',
    );
  } else if (e.now && e.until) {
    first.push(`${e.wed ? `Now: ${name},` : 'At work'} until ${lvClock(e.until)}`);
    then.push(e.after && `After that, ${e.after}`);
  } else if (e.now) {
    first.push(`On now: ${name}`);
    then.push(
      `It started at ${at}`,
      mins < e.at + 60 && e.ticket && 'If you’re late, ask at the door',
    );
  } else if (e.asks) {
    first.push(`Have you been to ${name} yet?`);
    then.push(hrWay(e.way));
  } else if (e.end) first.push(name);
  else if (e.at == null) {
    const go = e.leave != null && e.leave <= mins;
    first.push(e.quiet && !home ? name : `${go ? 'Time to go' : 'Next up'}: ${name}`);
    if (e.leave != null && !go)
      then.push(
        `Leave by about ${lvClock(e.leave)}${e.trip ? '' : `, to be there about ${lvClock(e.about)}`}`,
      );
    // "What time? Then you'll see…" is about a box on the screen.
    then.push(e.set ? 'Add its time, and I can tell you when to leave' : hrWay(e.way));
  } else if (e.at <= mins) {
    first.push(`Now: ${name}`);
    then.push(e.verb ? starts : `It ${nuRide(e) ? 'was due to leave' : 'started'} at ${at}`);
  } else {
    // From where you stand, when the big view knows it.
    const soon = huSooner(e, here),
      by = soon?.by ?? e.by,
      left = by == null ? null : by - mins,
      late = nuLate(soon ? { ...e, ride: soon.ride } : e, mins);
    first.push(`${left !== null && left <= 0 ? 'Time to go' : 'Next up'}: ${name}`);
    then.push(starts);
    if (left === null)
      then.push(
        e.gate != null
          ? `Be at the airport by ${lvClock(e.gate)}`
          : `That’s in ${huSpan(e.at - mins)}`,
      );
    else if (left <= 0) then.push(late && `You’d be there about ${lvClock(late)}`);
    else
      then.push(
        left > 90 ? `Leave by ${lvClock(by)}` : `Leave in ${huSpan(left)}, by ${lvClock(by)}`,
        !soon && hrWay(e.way),
      );
  }
  const lost = brMissing();
  if (lost.length) then.push(`Still missing: ${hrList(lost)}, for ${lost[0].for}`);
  if (!(e.quiet || e.now || e.asks || e.set || near)) {
    const ask = brList(brOuting(e, today)).filter((x) => x.s === undefined);
    if (ask.length) then.push(`Check you have ${hrList(ask)}`);
  }
  const after = e.then || (e.later && `${e.later.title}, at ${lvClock(e.later.at)}`);
  if (after) then.push(`After that, ${after}`);
  const local = home ? null : hrLocal(e);
  return [
    { t: first.map(hrEnd).join(' ') },
    ...(local ? [local] : []),
    { t: then.filter(Boolean).map(hrEnd).join(' ') },
  ].filter((x) => x.t);
}

// ---------------------------------------------------------------- the voice
// The English you use, else any this phone has.
function hrEnglish() {
  const mine = (navigator.languages || []).filter((l) => /^en\b/i.test(l));
  for (const l of [...mine, 'en-US', 'en-GB']) {
    const v = sayVoice(l, true);
    if (v && sayLang(v.lang) === sayLang(l)) return v;
  }
  return sayVoice('en', true);
}
function hrUtter(text, v, rate) {
  const u = new SpeechSynthesisUtterance(text),
    lang = sayLang(v.lang);
  u.lang = lang;
  // By language alone the phone picks the voice its owner set. Only where the browser also has
  // voices that are read elsewhere must one of the phone's own be named.
  if (speechSynthesis.getVoices().some((x) => x.localService === false && sayLang(x.lang) === lang))
    u.voice = v;
  u.rate = rate;
  return u;
}
function hrDraw() {
  for (const b of $$('[data-action="hr-say"]')) b.innerHTML = hrInner();
}
const hrInner = () =>
  hrLines ? `${icon('stop')}<span>Stop</span>` : `${icon('sound')}<span>Hear it</span>`;
// The button, or nothing on a phone with no voice of its own.
const hrBtn = (cls) =>
  hrEnglish()
    ? `<button type="button" class="${cls} no-print" data-action="hr-say">${hrInner()}</button>`
    : '';
function hrStop() {
  if (!hrLines) return;
  hrLines = null;
  clearInterval(hrWatch);
  speechSynthesis.cancel();
  hrDraw();
}
function hrStart() {
  const dates = rdDates(),
    en = hrEnglish();
  if (!dates || !en) return;
  const e = nuPick(dates),
    d = rdDayList()[tpDays(dates.first, dates.today)],
    lines = hrSay(e, nuMins(tlNow()), d.to || d.city, dates.today).flatMap((x) => {
      const v = x.lang ? sayVoice(x.lang, true) : en;
      return v ? [hrUtter(x.t, v, x.lang ? 0.85 : 1)] : [];
    });
  // Cancelling a silent queue makes some Android browsers drop what comes next.
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  hrLines = lines;
  let begun = false,
    quiet = 0;
  const from = Date.now();
  for (const u of lines) u.onstart = () => (begun = true);
  // All in the one tap: an iPhone refuses anything asked for later.
  for (const u of lines) speechSynthesis.speak(u);
  // Some phones never say that a sentence ended, so this looks for itself.
  clearInterval(hrWatch);
  hrWatch = setInterval(() => {
    if (hrLines !== lines) return;
    begun ||= speechSynthesis.speaking && !speechSynthesis.pending;
    if (!begun) {
      if (Date.now() - from < HR_WAIT) return;
      hrStop();
      return toast('Your phone’s voice didn’t start. Try once more.');
    }
    quiet = speechSynthesis.speaking || speechSynthesis.pending ? 0 : quiet + 1;
    if (quiet > 1) hrStop();
  }, 400);
  hrDraw();
  // The app can't tell a silenced phone from a loud one. Said once.
  if (!lvGet(HR_TIP)) {
    lvSet(HR_TIP, '1');
    toast('No sound? Check the volume and silent mode.');
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="hr-say"], [data-action="nu-done"]');
  if (!b) return;
  if (hrLines) hrStop();
  else if (b.dataset.action === 'hr-say') withTap(hrStart);
});
window.addEventListener('hashchange', hrStop);
window.addEventListener('pagehide', hrStop);
document.addEventListener('visibilitychange', () => document.hidden && hrStop());
// Phones hand over their list of voices a moment after they are first asked.
try {
  speechSynthesis.getVoices();
  let had = false;
  const look = () => {
    if (had || !hrEnglish()) return;
    had = true;
    nuRefresh();
    huRefresh();
  };
  speechSynthesis.addEventListener?.('voiceschanged', look);
  setTimeout(look, 1500); // Safari has not always said so
} catch {
  // No speech here: no button.
}
