// The sheets of phrases and the big cards to show or play (say, say-show, say-here). What pages draw
// of them is in src/say.js.
// Part of the last script (TAP_FILES in scripts/app-files.mjs).

// The way in with a wheelchair (S.chair, src/chair.js), first in Say it where we have the words.
const SAY_CHAIR = [['step', 'A way in with no steps?', 'wheel']];
// "Just me, one person" for eating alone (src/solo.js), shown from the On your own card.
const SAY_ONE = [['one', 'Just me, one person', 'solo']];
let sayAt = null;
function sayCards(c, l) {
  return [...(S.chair ? SAY_CHAIR : []), ...SAY_WORDS]
    .filter(([k]) => l.p[k])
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
  return `<div class="say-sheet"><h2>${esc(l.name)}</h2>${tabs}<div class="say-grid">${sayCards(c, l)}</div><div class="fd-actions">${fdButton(c)}${mnButton(c)}</div></div>`;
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
  const en = [...SAY_WORDS, ...SAY_HELP, ...SAY_ONE, ...SAY_CHAIR].find(([k]) => k === w.k)[1],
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
// "Obrigado / Obrigada", "ขอบคุณครับ/ค่ะ": what a man says, then what a woman says.
function sayTakes(local) {
  const [man, woman] = local.split('/').map((x) => x.trim());
  if (!woman) return [man];
  return [man, man.endsWith('ครับ') ? man.slice(0, -4) + woman : woman];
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
function sayHere(pid) {
  const p = P[pid],
    c = p && C[p.cityId];
  if (!p?.local) return;
  // Voices arrive late on some phones (Chrome on Android): draw again once they are known.
  try {
    if (!speechSynthesis.getVoices().length)
      speechSynthesis.addEventListener(
        'voiceschanged',
        () => $(`.say-driver[data-id="${pid}"]`) && sayHere(pid),
        { once: true },
      );
  } catch {}
  const w = sayHereWords(c),
    voice = sayVoice(p.local.lang || '') || (w && sayVoice(w.l.voice)),
    html = `<div class="say-sheet say-big say-driver" data-id="${p.id}">${sayHereLine(c)}<div class="say-fitbox"><b class="say-huge" lang="${esc(p.local.lang || '')}" dir="auto">${esc(p.local.name)}</b></div><span class="say-en">${icon('pin')} ${esc(p.name)}${p.area ? ` · ${esc(p.area)}` : ''}</span><div class="actions">${voice ? `<button class="btn light" data-action="say-here-play" data-id="${p.id}">${icon('chat')} Play</button>` : ''}${external(mapsPin(p), `${icon('map')} Map`, 'btn light')}<button class="btn light" data-action="place" data-id="${p.id}">${icon('left')} Back</button></div></div>`;
  if ($('.say-driver')) $('.say-driver').outerHTML = html;
  else showModal(html, 'Show a driver');
  sayHereFit();
  if (!sayHereFit.on) {
    sayHereFit.on = true;
    addEventListener('resize', () => $('.say-driver') && sayHereFit());
  }
}
// The name as big as the screen holds, held at arm's length: grow or shrink it until it fills
// the space between the ask and the buttons, words kept whole (turning the phone sideways
// redraws it). Only when even 28px can't hold a word does it break inside one.
function sayHereFit() {
  const box = $('.say-driver .say-fitbox'),
    el = box?.firstElementChild;
  if (!el || !box.clientWidth) return;
  el.style.cssText = 'overflow-wrap: normal';
  const fits = (fs) => {
    el.style.fontSize = `${fs}px`;
    return el.scrollWidth <= box.clientWidth + 1 && el.offsetHeight <= box.clientHeight + 1;
  };
  const best = (lo, hi) => {
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  // A short name ("浅草寺") stays on one line when one line can still be big.
  el.style.whiteSpace = 'nowrap';
  const one = fits(56) ? best(56, 181) : 0;
  el.style.whiteSpace = '';
  if (one) {
    el.style.whiteSpace = 'nowrap';
    fits(one);
    return;
  }
  let lo = 28;
  if (!fits(lo)) {
    el.style.cssText = `font-size: ${lo}px; overflow-wrap: anywhere; hyphens: auto`;
    return;
  }
  fits(best(lo, Math.min(180, Math.floor(box.clientWidth / 2))));
}
// Play says the place's name in its own tongue, then "Please take me here" in the city's.
function sayHerePlay(pid) {
  const p = P[pid],
    w = sayHereWords(p && C[p.cityId]);
  if (!p?.local) return;
  try {
    speechSynthesis.cancel();
    const say = (text, lang) => {
      const v = sayVoice(lang);
      if (!v) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.voice = v;
      u.rate = 0.85;
      speechSynthesis.speak(u);
    };
    say(p.local.name, p.local.lang || '');
    if (w) say(w.local.replace(/\/.*$/, ''), w.l.voice);
  } catch {}
}
