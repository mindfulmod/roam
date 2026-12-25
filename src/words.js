// A few words: the last of the things to enjoy before a trip (src/taste.js). Hello, thank you, excuse me
// and no thanks, one at a time, with the phone saying each aloud where it has the voice.
//
// A new word every few days through the last two weeks, by the calendar alone. Nothing is ticked,
// counted or asked back, and every word is open from the start. The words are Say it's own
// (data/phrases.json, src/say.js): `p` the word and an easy way to say it, `n` a line worth knowing.
// How they are checked: docs/words.md.
const WA_WHEN = {
  hello: 'Walking into a shop or a café.',
  thanks: 'The one you will use most.',
  sorry: 'To get past, or before you ask something.',
  no: 'For sellers. A smile helps.',
};
let waAt = ''; // the word on show, "tokyo|ja:hello"; none: today's
let waSlow = ''; // heard once: the next tap says it slower

// The words of a trip: each language once, in the order of the trip. The more languages, the fewer
// words of each. Not home's, nor one the phone itself is set to.
function waList(home) {
  const mine = [navigator.language, ...(navigator.languages || [])].map((x) => sayLang(x || '')),
    langs = new Map();
  for (const cid of S.trip) {
    const c = C[cid],
      l = c?.country !== home && c?.say?.[0];
    if (!l || langs.has(l.name) || langs.size === 4) continue;
    const want = sayLang(l.voice);
    // Someone who reads Chinese in Mandarin still has Cantonese to learn.
    const known = (x) =>
      x === want || (want !== 'zh-HK' && x !== 'zh-HK' && x.split('-')[0] === want.split('-')[0]);
    if (!mine.some(known)) langs.set(l.name, { cid, l });
  }
  const each = langs.size > 2 ? 2 : 4;
  return [...langs.values()].flatMap(({ cid, l }) =>
    Object.keys(WA_WHEN)
      .filter((k) => l.p[k])
      .slice(0, each)
      .map((k) => ({ cid, l, k, key: `${cid}|${l.code}:${k}` })),
  );
}
const waTitle = (ws) =>
  ws.every((w) => w.l === ws[0].l) ? `A few words in ${ws[0].l.name}` : 'A few words';
const waEn = (k) => SAY_WORDS.find(([x]) => x === k)[1];

// Today's word, `left` days before the trip, shared out over the last `span` days.
function waToday(x, left, span) {
  if (x?.k !== 'say') return null;
  const i = Math.floor(((span - left) * x.ws.length) / span);
  return x.ws[Math.max(0, Math.min(x.ws.length - 1, i))];
}

const waLocal = (w, tag, cls = '') =>
  `<${tag}${cls} lang="${esc(w.l.voice)}" dir="auto">${esc(w.l.p[w.k][0])}</${tag}>`;

function waRow(w) {
  const sound = w.l.p[w.k][1];
  return `<button type="button" class="tw-row" data-action="tw-open">${twArt({ k: 'say', city: w.cid })}<span class="tw-main"><small>While you wait</small>${waLocal(w, 'b')}<span>${esc(waEn(w.k))} in ${esc(w.l.name)}${sound ? `: ${esc(sound)}` : ''}</span></span>${icon('arrow')}</button>`;
}

function waHtml(x, today) {
  // Voices arrive late on some phones: draw again once they are known.
  try {
    if (!speechSynthesis.getVoices().length)
      speechSynthesis.addEventListener('voiceschanged', () => $('.wa-word') && twSheet(), {
        once: true,
      });
  } catch {}
  const w = x.ws.find((y) => y.key === waAt) || today,
    sound = w.l.p[w.k][1],
    langs = x.ws.filter((y, i) => x.ws.findIndex((z) => z.l === y.l) === i),
    chip = (y, on, label) =>
      `<button type="button" class="chip${on ? ' active' : ''}" aria-pressed="${on}" data-action="wa-show" data-key="${esc(y.key)}">${esc(label)}</button>`;
  return `${twArt({ k: 'say', city: w.cid })}${langs.length > 1 ? `<div class="chips wa-langs" role="group" aria-label="Language">${langs.map((y) => chip(y, y.l === w.l, y.l.name)).join('')}</div>` : ''}<p class="tw-kind">${icon('chat')}${esc(waEn(w.k))} in ${esc(w.l.name)}</p>${waLocal(w, 'h2', ' class="wa-word"')}${sound ? `<p class="wa-sound">${esc(sound)}</p>` : ''}${
    sayVoice(w.l.voice)
      ? `<div class="tw-acts"><button type="button" class="btn" data-action="wa-hear" data-key="${esc(w.key)}">${icon('sound')} <span>${waSlow === w.key ? 'Slower' : 'Hear it'}</span></button></div>`
      : ''
  }<p class="tw-line">${esc(w.l.n?.[w.k] || WA_WHEN[w.k])}</p><div class="chips wa-words" role="group" aria-label="Words">${x.ws
    .filter((y) => y.l === w.l)
    .map((y) => chip(y, y === w, waEn(y.k)))
    .join(
      '',
    )}</div><button type="button" class="wa-more" data-action="say" data-id="${w.cid}" data-key="${esc(w.l.code)}">More words ${icon('arrow')}</button>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="wa-"]');
  if (!b) return;
  const { action: a, key } = b.dataset;
  if (a === 'wa-show') {
    const at = b.parentElement.classList.contains('wa-langs') ? '.wa-langs' : '.wa-words';
    waAt = key;
    waSlow = '';
    twOpen = 'words';
    twSheet(`${at} .active`);
  } else if (a === 'wa-hear') {
    const [cid, word] = key.split('|');
    withTap(() => sayPlay(cid, word, { slow: waSlow === key, both: true }));
    waSlow = waSlow === key ? '' : key;
    b.querySelector('span').textContent = waSlow ? 'Slower' : 'Hear it';
  }
});
