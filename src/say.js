// Say it: seven words in the local language, for the worry "I won't be understood". Each is a
// big card: the local script to show someone, an easy way to say it, and the phone's own voice
// where it has one for that language. Tapping a card fills the screen with the words alone, to
// hold up to a driver or a shop. Data in data/phrases.json, attached to each city as c.say.
const SAY_WORDS = [
  ['hello', 'Hello', 'sun'],
  ['thanks', 'Thank you', 'heart'],
  ['sorry', 'Excuse me', 'friends'],
  ['help', 'Help!', 'shield'],
  ['toilet', 'Toilet?', 'drop'],
  ['price', 'How much?', 'coin'],
  ['no', 'No, thanks', 'close'],
];
// Words for when something goes wrong (src/help.js), shown there rather than in Say it.
const SAY_HELP = [
  ['pharmacy', 'Pharmacy', 'health'],
  ['doctor', 'I need a doctor', 'health'],
];
// "Just me, one person" for eating alone (src/solo.js), shown from the On your own card.
const SAY_ONE = [['one', 'Just me, one person', 'solo']];
let sayAt = null;

// Whether this phone can read a language aloud.
function sayVoice(lang) {
  try {
    const want = lang.toLowerCase(),
      base = want.split('-')[0];
    return speechSynthesis
      .getVoices()
      .find(
        (v) =>
          v.lang.toLowerCase().replace('_', '-') === want ||
          v.lang.toLowerCase().startsWith(base + '-'),
      );
  } catch {
    return null;
  }
}

function sayCards(c, l) {
  return SAY_WORDS.filter(([k]) => l.p[k])
    .map(([k, en, ico]) => {
      const [local, sound] = l.p[k],
        voice = sayVoice(l.voice);
      return `<div class="say-card${k === 'help' ? ' say-help' : ''}"><button class="say-main" data-action="say-show" data-id="${c.id}" data-key="${esc(l.code)}:${k}" aria-label="${esc(en)} in ${esc(l.name)}: show it big"><span class="say-en">${icon(ico)}${esc(en)}</span><b class="say-local" lang="${esc(l.voice)}" dir="auto">${esc(local)}</b>${sound ? `<span class="say-sound">${esc(sound)}</span>` : ''}</button>${voice ? `<button class="iconbtn say-play" data-action="say-play" data-id="${c.id}" data-key="${esc(l.code)}:${k}" aria-label="Play ${esc(en)} aloud">${icon('chat')}</button>` : ''}</div>`;
    })
    .join('');
}

function sayHtml(c, code) {
  const l = c.say.find((x) => x.code === code) || c.say[0];
  const tabs =
    c.say.length > 1
      ? `<div class="chips say-langs" role="group" aria-label="Language">${c.say.map((x) => `<button class="chip${x === l ? ' active' : ''}" aria-pressed="${x === l}" data-action="say" data-id="${c.id}" data-key="${esc(x.code)}">${esc(x.name)}</button>`).join('')}</div>`
      : '';
  return `<div class="say-sheet"><h2>${esc(l.name)}</h2>${tabs}<div class="say-grid">${sayCards(c, l)}</div><div class="fd-actions">${fdButton(c)}</div></div>`;
}

function sayOpen(cid, code) {
  const c = C[cid];
  if (!c?.say?.length) return;
  sayAt = { cid, code: code || c.say[0].code };
  // Voices arrive late on some phones: draw again once they are known.
  try {
    if (!speechSynthesis.getVoices().length)
      speechSynthesis.addEventListener(
        'voiceschanged',
        () => sayAt?.cid === cid && $('.say-sheet') && sayOpen(sayAt.cid, sayAt.code),
        { once: true },
      );
  } catch {}
  if ($('.say-sheet')) $('.say-sheet').outerHTML = sayHtml(c, sayAt.code);
  else showModal(sayHtml(c, sayAt.code), 'Say it');
}

function sayWord(cid, key) {
  const [code, k] = String(key).split(':'),
    l = C[cid]?.say?.find((x) => x.code === code);
  return l?.p[k] ? { l, k, local: l.p[k][0], sound: l.p[k][1] } : null;
}

// The words alone, as large as the screen allows.
// From the help sheet, "Back" returns there.
function sayShow(cid, key) {
  const w = sayWord(cid, key);
  if (!w) return;
  const en = [...SAY_WORDS, ...SAY_HELP, ...SAY_ONE].find(([k]) => k === w.k)[1],
    fromHelp = SAY_HELP.some(([k]) => k === w.k),
    inSheet = Boolean($('.say-sheet') || $('.help-sheet')),
    back = !inSheet
      ? `<button class="btn light" data-action="close-modal">${icon('left')} Back</button>`
      : fromHelp
        ? `<button class="btn light" data-action="help" data-id="${cid}">${icon('left')} Back</button>`
        : `<button class="btn light" data-action="say" data-id="${cid}" data-key="${esc(w.l.code)}">${icon('left')} All words</button>`,
    html = `<div class="say-sheet say-big"><b class="say-huge" lang="${esc(w.l.voice)}" dir="auto">${esc(w.local)}</b>${w.sound ? `<span class="say-sound">${esc(w.sound)}</span>` : ''}<span class="say-en">${esc(en)}</span>${back}</div>`;
  const at = $('.say-sheet') || $('.help-sheet');
  if (at) at.outerHTML = html;
  else showModal(html, en);
  sayFit();
}

// Big words stay whole: a long word ("Reisekrankenversicherung") shrinks the text until it fits
// on its line, rather than breaking mid-word. Past 32px it hyphenates instead of shrinking more.
// CJK and Thai still break between letters or at phrases (CSS on .say-huge).
function sayFit(el = $('.say-huge')) {
  if (!el || !el.clientWidth) return;
  el.style.cssText = 'overflow-wrap: normal; max-width: 100%';
  let fs = parseFloat(getComputedStyle(el).fontSize);
  while (el.scrollWidth > el.clientWidth + 1 && fs > 32) {
    fs = Math.max(32, Math.floor(fs * 0.92));
    el.style.fontSize = `${fs}px`;
  }
  if (el.scrollWidth > el.clientWidth + 1)
    el.style.cssText += '; hyphens: auto; overflow-wrap: anywhere';
}

function sayPlay(cid, key) {
  const w = sayWord(cid, key);
  if (!w) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(w.local.replace(/\/.*$/, ''));
    u.lang = w.l.voice;
    const v = sayVoice(w.l.voice);
    if (v) u.voice = v;
    u.rate = 0.85;
    speechSynthesis.speak(u);
  } catch {}
}

// Show a driver: a place's name in its own script, filling the screen, under "Please take me
// here" in the city's language. For the worry "the driver won't know where I mean". Only places
// with a local name (p.local) get the button; the words line is left out where the language has
// no "here" phrase yet.
function sayHereWords(c) {
  const l = c?.say?.find((x) => x.p.here);
  return l ? { l, local: l.p.here[0], sound: l.p.here[1] } : null;
}
function sayHereBtn(p) {
  return p?.local
    ? `<button type="button" class="say-here-btn" data-action="say-here" data-id="${p.id}">${icon('taxi')}<span>Show a driver</span></button>`
    : '';
}
function sayHereLine(c) {
  const w = sayHereWords(c);
  return w
    ? `<p class="say-here-ask"><b lang="${esc(w.l.voice)}" dir="auto">${esc(w.local)}</b>${w.sound ? `<span class="say-sound">${esc(w.sound)}</span>` : ''}</p>`
    : '';
}
function sayHere(pid) {
  const p = P[pid],
    c = p && C[p.cityId];
  if (!p?.local) return;
  const w = sayHereWords(c),
    voice = w && sayVoice(w.l.voice);
  showModal(
    `<div class="say-sheet say-big say-driver">${sayHereLine(c)}<b class="say-huge" lang="${esc(p.local.lang || '')}" dir="auto">${esc(p.local.name)}</b><span class="say-en">${icon('pin')}${esc(p.name)}${p.area ? ` · ${esc(p.area)}` : ''}</span><div class="actions">${voice ? `<button class="btn light" data-action="say-play" data-id="${c.id}" data-key="${esc(w.l.code)}:here">${icon('chat')} Play</button>` : ''}${external(mapsPin(p), `${icon('map')} Map`, 'btn light')}<button class="btn light" data-action="place" data-id="${p.id}">${icon('left')} Back</button></div></div>`,
    'Show a driver',
  );
  sayFit();
}
