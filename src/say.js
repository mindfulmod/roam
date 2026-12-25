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

// One spelling for a voice's language. Phones write "ja-JP", "ja_JP", "jpn-JPN-f000", "iw-IL".
function sayLang(lang) {
  const [a, b] = String(lang).replace(/_/g, '-').split('-');
  for (const x of [b && `${a}-${b}`, a])
    try {
      if (x) return Intl.getCanonicalLocales(x)[0].replace(/^yue(-HK)?$/, 'zh-HK');
    } catch {}
  return '';
}
// This phone's voice for a language, or undefined. `own`: only one the browser says works on the
// phone itself, not one that sends the words away to be read.
function sayVoice(lang, own = false) {
  try {
    const want = sayLang(lang),
      base = want.split('-')[0],
      list = speechSynthesis.getVoices().filter((v) => !own || v.localService !== false),
      exact = list.find((v) => sayLang(v.lang) === want);
    if (exact || !base || want === 'zh-HK') return exact; // Cantonese is not read in Mandarin
    return list.find((v) => {
      const l = sayLang(v.lang);
      return l.split('-')[0] === base && l !== 'zh-HK';
    });
  } catch {
    return undefined;
  }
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
// Here, not in src/saysheet.js: "Hear it" on Today and While you wait plays before that is loaded.
function sayWord(cid, key) {
  const [code, k] = String(key).split(':'),
    l = C[cid]?.say?.find((x) => x.code === code);
  return l?.p[k] ? { l, k, local: l.p[k][0], sound: l.p[k][1] } : null;
}
// `both`: the man's word, then the woman's. `slow`: for learning it.
function sayPlay(cid, key, { slow = false, both = false } = {}) {
  const w = sayWord(cid, key);
  if (!w) return;
  try {
    speechSynthesis.cancel();
    const v = sayVoice(w.l.voice);
    for (const text of sayTakes(w.local).slice(0, both ? 2 : 1)) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = w.l.voice;
      if (v) u.voice = v;
      u.rate = slow ? 0.55 : 0.85;
      speechSynthesis.speak(u);
    }
  } catch {}
}
// "Obrigado / Obrigada", "ขอบคุณครับ/ค่ะ": what a man says, then what a woman says.
function sayTakes(local) {
  const [man, woman] = local.split('/').map((x) => x.trim());
  if (!woman) return [man];
  return [man, man.endsWith('ครับ') ? man.slice(0, -4) + woman : woman];
}
