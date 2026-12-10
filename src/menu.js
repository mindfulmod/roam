// Read the menu. A menu in another script is one of the quiet stresses of eating abroad: you sit
// down, nothing on the page means anything, and you either point at random or leave hungry. Two
// small things fix most of it: knowing the handful of marks that say what is in a dish (chicken,
// pork, beef, fish, shrimp, veg, egg, spicy), and knowing the dishes every menu there has, by
// sight as well as by name.
//
// The sheet shows those marks big, as drawn pictures with the local word beside them, then the
// country's eight everyday dishes with what is in them. Picks from My food card (src/food.js)
// carry over: marks for what you don't eat are ringed, and dishes that usually have them sink to
// the end, faded. Japan gets its ticket machine, Korea its order screens. A tap on a dish opens
// pictures of it. Every sheet ends with the one tool that reads any menu: the camera translator.
//
// Data: data/menu.json langs{code:{chicken..spicy: [local, easy way to say it?], note?}} and
// countries{name:{dishes:[[local, latin, meaning, tags]], steps?:{title, rows, words?}}}, attached
// by build.mjs as c.menu (each dish with a photo from data/dish-photos.json gets a fifth field,
// [src, w, h, {t, a, u, l, lu} credit]) {spot:[{code,name,voice,w}], dishes?, steps?, checked}.

const MN_SPOT = [
  ['chicken', 'hen', 'Chicken'],
  ['pork', 'pig', 'Pork'],
  ['beef', 'cow', 'Beef'],
  ['fish', 'fish', 'Fish'],
  ['shell', 'shrimp', 'Shrimp'],
  ['veg', 'leaf', 'Veg'],
  ['egg', 'egg', 'Egg'],
  ['spicy', 'chili', 'Spicy'],
];
const MN_EN = Object.fromEntries(MN_SPOT.map(([k, , en]) => [k, en]));
const MN_ICON = Object.fromEntries(MN_SPOT.map(([k, ic]) => [k, ic]));

// Which marks to watch for, from My food card: "meat" covers chicken, pork and beef.
function mnWatch() {
  const m = fdMine(),
    all = [...m.dont, ...m.allergic],
    w = new Set(all.filter((k) => MN_EN[k]));
  if (all.includes('meat')) ['chicken', 'pork', 'beef'].forEach((k) => w.add(k));
  return w;
}

function mnButton(c, cls = 'btn light small') {
  return c.menu
    ? `<button class="${cls}" data-action="menu" data-id="${c.id}">${icon('list')} Read the menu</button>`
    : '';
}

function mnHtml(c, code) {
  const m = c.menu,
    l = m.spot.find((x) => x.code === code) || m.spot[0],
    lang = ` lang="${esc(l.voice)}" dir="auto"`,
    watch = mnWatch();
  const tabs =
    m.spot.length > 1
      ? `<div class="chips say-langs" role="group" aria-label="Language">${m.spot.map((x) => `<button class="chip${x === l ? ' active' : ''}" aria-pressed="${x === l}" data-action="menu" data-id="${c.id}" data-key="${esc(x.code)}">${esc(x.name)}</button>`).join('')}</div>`
      : '';
  const spot = MN_SPOT.map(([k, ic, en]) => {
    const [local, sound] = l.w[k],
      w = watch.has(k);
    return `<li class="mn-spot${w ? ' mn-watch' : ''}">${icon(ic)}<span><b${lang}>${local
      .split(' · ')
      .map((v) => `<span class="mn-v">${esc(v)}</span>`)
      .join(
        ' · ',
      )}</b><small>${sound ? `${esc(sound)} · ` : ''}${esc(en)}${w ? '<span class="sr-only"> (you don’t eat this)</span>' : ''}</small></span></li>`;
  }).join('');
  const note = l.w.note
    ? `<p class="mn-note">${icon('info')}<span>${esc(l.w.note)}</span></p>`
    : '';
  // Dishes: the ones fine for you first; the rest faded at the end, in their usual order.
  const credits = [];
  const dishes = (m.dishes || [])
    .map((d, i) => ({ d, i, no: d[3].some((t) => watch.has(t)) }))
    .sort((a, b) => a.no - b.no || a.i - b.i)
    .map(({ d: [local, latin, meaning, tags, pic], no }) => {
      const q = encodeURIComponent(`${latin || local} ${c.country} food`),
        has = tags.map((t) => MN_EN[t].toLowerCase()).join(', ');
      if (pic) credits.push([latin || local, pic[3]]);
      return `<li class="mn-dish${no ? ' mn-no' : ''}"><a href="https://www.google.com/search?tbm=isch&amp;q=${q}" target="_blank" rel="noopener noreferrer">${pic ? `<span class="mn-pic"><img class="photo" src="${esc(pic[0])}" width="${pic[1]}" height="${pic[2]}" alt="${esc(latin || local)}" loading="lazy" decoding="async" /></span>` : ''}<b${lang}>${esc(local)}</b>${latin ? `<span class="mn-latin">${esc(latin)}</span>` : ''}<small>${esc(meaning)}</small><span class="mn-tags" role="img" aria-label="${esc(has ? `Usually has: ${has}` : 'Varies')}${no ? '. Has something you don’t eat' : ''}">${tags.map((t) => icon(MN_ICON[t])).join('')}${no ? `<span class="mn-ban">${icon('ban')}</span>` : ''}</span><span class="sr-only">(opens pictures)</span></a></li>`;
    })
    .join('');
  const st = m.steps;
  const steps = st
    ? `<section class="mn-steps"><h3>${esc(st.title)}</h3><ol>${st.rows.map(([ic, t]) => `<li>${icon(ic)}<span>${esc(t)}</span></li>`).join('')}</ol>${st.words?.length ? `<ul class="mn-words">${st.words.map(([w, s, en]) => `<li><b${lang}>${esc(w)}</b><small>${esc(s)} · ${esc(en)}</small></li>`).join('')}</ul>` : ''}</section>`
    : '';
  return `<div class="mn-sheet"><h2>Read the menu</h2>${tabs}<h3 class="mn-sub">Spot these</h3><ul class="mn-spots">${spot}</ul>${note}${dishes ? `<h3 class="mn-sub">On most menus</h3><ul class="mn-dishes">${dishes}</ul>` : ''}${steps}<p class="mn-cam">${icon('camera')}<span>Google Translate’s camera reads any menu. Get ${esc(l.name)} offline first.</span></p><div class="fd-actions">${fdButton(c)}</div><p class="fd-fine">Usual recipes; ask if it matters. Checked ${esc(m.checked || '')}.</p>${credits.length ? `<details class="mn-credits"><summary>Photo credits</summary><ul>${credits.map(([n, k]) => `<li><b>${esc(n)}</b>: ${commonsCredit(k.t, k.a, k.u, k.l, k.lu, 'resized')}</li>`).join('')}</ul></details>` : ''}</div>`;
}

function mnOpen(cid, code) {
  const c = C[cid];
  if (!c?.menu) return;
  const html = mnHtml(c, code),
    at = $('.mn-sheet');
  if (at) at.outerHTML = html;
  else showModal(html, 'Read the menu');
}
