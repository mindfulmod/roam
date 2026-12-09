// On your own: travelling alone, or a day apart from the group. The worries that stop people
// going alone are mostly social, not practical: fear of loneliness leads (Klook/YouGov, 21,000
// people in 16 countries: 49% in the Philippines), eating out alone feels exposed until you do it
// (Toast 2025: 79% of solo diners are at ease, lunch is the easiest meal, and they want a small
// table or a bar seat), and most friends made on the road are made where travellers already
// gather (Hostelworld State of Solo Travel: 61% made their first friend in the hostel common room,
// 20% want meet-ups with staff around). Safety has its own card (src/safe.js); this one links to it.
//
// One card on the Practical tab, mostly pictures:
// - Eating alone: how easy it is in the country (three plates), where a lone diner fits in, the
//   city's own places that are easy alone as photo tiles, and "Just me" in big local words to show
//   at the door (data/phrases.json key "one", through sayShow).
// - Meet people: where travellers meet there, and three gentle group things to search for.
// - Let someone know (sfShare) and the After dark card.
// What now? (src/nownear.js) marks the places that are easy alone.
//
// Data: data/solo.json countries{name:{eat 1-3, seat, meet?}}, cities{id:{eat?, seat?, meet?}},
// places{cityId:[placeIds]}; build.mjs merges them into c.solo {eat, seat, meet?, places?}.

const SO_CHECKED = 'Dec 2026';
const SO_EAT = [
  '',
  ['Fewer easy spots for one', 'Harder alone'],
  ['Fine alone at the right places', 'Fine alone'],
  ['Easy to eat alone', 'Easy alone'],
];
// Group things that come with company; each a plain web search, so nothing is sold here.
const SO_MEET = [
  ['walk', 'Walking tour', 'free walking tour'],
  ['food', 'Cooking class', 'cooking class'],
  ['map', 'Food tour', 'street food tour'],
];

const soEasy = (p) => Boolean(p && C[p.cityId]?.solo?.places?.includes(p.id));

// Three small plates, as many full as eating alone is easy.
function soPlates(n) {
  return `<span class="so-plates" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
}

// "Just me" in the city's first language that has it.
function soOneWord(c) {
  const l = (c.say || []).find((x) => x.p?.one);
  return l ? { l, local: l.p.one[0], sound: l.p.one[1] } : null;
}

function soloHtml(c) {
  const s = c.solo;
  if (!s) return '';
  const one = soOneWord(c),
    pics = (s.places || [])
      .map((id) => P[id])
      .filter(Boolean)
      .sort((a, b) => (a.priority || 9) - (b.priority || 9))
      .slice(0, 4);
  const word = one
    ? `<button type="button" class="so-one" data-action="say-show" data-id="${c.id}" data-key="${esc(one.l.code)}:one" aria-label="Just me, one person, in ${esc(one.l.name)}: show it big"><small>${icon('solo')}Show at the door</small><b lang="${esc(one.l.voice)}" dir="auto">${esc(one.local)}</b>${one.sound ? `<span>${esc(one.sound)}</span>` : ''}${icon('expand')}</button>`
    : '';
  const tiles = pics.length
    ? `<h4 class="mv-sub">Easy alone here</h4><ul class="so-pics">${pics
        .map(
          (p) =>
            `<li><button type="button" class="so-pic" data-action="place" data-id="${p.id}"><span class="so-ph">${visualTag(p.id, '', true, true)}</span><b>${esc(p.name)}</b></button></li>`,
        )
        .join('')}</ul>`
    : '';
  const q = (w) =>
    `https://www.google.com/search?q=${encodeURIComponent(`${w} ${c.name} ${c.country}`)}`;
  const meet = SO_MEET.map(
    ([ico, label, w]) =>
      `<a class="so-meet" href="${esc(q(w))}" target="_blank" rel="noopener noreferrer">${icon(ico)}<span>${esc(label)}</span></a>`,
  ).join('');
  return `<section class="solocard" id="qg-solo" aria-labelledby="so-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('solo')}</span><div><h3 id="so-h-${c.id}">On your own</h3><p>Travelling alone, or a day apart</p></div></header><p class="so-eat so-n${s.eat}">${soPlates(s.eat)}<span class="so-eat-t"><b>${esc(SO_EAT[s.eat][0])}</b><small>${esc(s.seat)}</small></span></p>${word}${tiles}<h4 class="mv-sub">Meet people</h4>${s.meet ? `<p class="so-where">${icon('friends')}<span>${esc(s.meet)}</span></p>` : ''}<div class="so-meets">${meet}</div><div class="fd-actions"><button type="button" class="btn small light" data-action="sf-share" data-id="${c.id}">${icon('share')} Let someone know</button>${c.safe ? `<button type="button" class="btn small light" data-action="qg-jump" data-id="${c.id}" data-key="safe">${icon('moon')} After dark</button>` : ''}</div><p class="mv-fine">Checked ${esc(SO_CHECKED)} · ${external('https://en.wikivoyage.org/wiki/Solo_travel', 'Wikivoyage ↗')}</p></section>`;
}
