// "Six for today": home's row of cities. It used to be the ten most loved in the world, the same ten
// on every visit, out of more than five hundred. Now six are dealt each day, and each says in a few
// words why it is there:
//   - good in the month ideas are for (ideaMonth), and never where Canada advises against going;
//   - mostly places people have not heard of: one well-known city in six;
//   - spread out: one per country, two at most per continent, no two for the same thing;
//   - at most two because of a city you saved or looked at ("Like Kyoto: temples").
// "Show me six others" turns the cards over to their country's own pattern and deals again. The same
// day deals the same six, so Back finds them where they were. An early file: a first visit's home
// draws it. Help me choose and This or that start from the same deal while nothing is answered.
const FRESH_N = 6,
  FRESH_BLOOM = {
    cherry: 'Cherry blossom',
    apple: 'Apple blossom',
    almond: 'Almond blossom',
    apricot: 'Apricot blossom',
    orange: 'Orange blossom',
    jacaranda: 'Jacaranda in bloom',
    golden: 'Golden shower trees',
    flame: 'Flame trees',
    tulips: 'Tulips',
    lavender: 'Lavender',
    lupins: 'Lupins',
    bluebonnets: 'Bluebonnets',
  };

// The day where you are, as a number: what makes tomorrow's six different.
const freshDay = () => {
  const d = new Date();
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
};
// Even numbers from 0 to 1 that come out the same for the same seed.
function freshDice(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Well known: on the lists of most visited cities, or a big city by its editor's score.
const freshKnown = (c) =>
  Boolean(c.popularity?.tourism || c.popularity?.arrivals || c.mood?.[4] === 3);
// The cities you saved from or looked at lately, newest first.
function freshLiked() {
  const looked = (agRead() || []).map((x) => (x.k === 'city' ? x.id : P[x.id]?.cityId)),
    kept = [...S.saved].reverse().map((id) => P[id]?.cityId);
  return [...new Set([...kept.slice(0, 3), ...looked, ...kept])].filter(validCity);
}
// Why this city, this month: { ico, text, tag }, the most telling reason first. `tag` is the feel it
// is shown for, whose picture the card carries ('' for its own cover).
function freshWhy(c, m, dice, like) {
  const month = MONTHS_LONG[m - 1],
    tags = c.feel || [],
    now = tags.find((t) => {
      const s = feelSeason(c, t);
      return s && s.length < 12 && s.includes(m);
    });
  if (now) return { ico: 'sun', text: `${feelLabel(now)} in ${month}`, tag: now };
  const bloom = (c.bl || []).find(([, months]) => months.includes(m));
  if (bloom) return { ico: 'sun', text: `${FRESH_BLOOM[bloom[0]]} in ${month}`, tag: '' };
  if (like)
    return {
      ico: 'heart',
      text: `Like ${shortName(like.of)}: ${feelLabel(like.tag).toLowerCase()}`,
      tag: like.tag,
    };
  // Its feels take turns, so a city that comes back is not always shown for the same thing. One out
  // of its own season (snow in July) is no reason to go.
  const all = tags.filter((t) => !feelSeason(c, t)),
    sure = all.filter((t) => feelSure(c, t)),
    from = sure.length ? sure : all,
    tag = from[Math.floor(dice() * from.length)] || '',
    calm = 'LS'.includes(COSTS.seasons?.[c.id]?.[m - 1] || 'H');
  if (!tag) return { ico: 'sun', text: `At its best in ${month}`, tag };
  return calm
    ? { ico: 'quiet', text: `${feelLabel(tag)}, fewer crowds`, tag }
    : { ico: 'sun', text: `${feelLabel(tag)}, best in ${month}`, tag };
}
// What the day's deck was dealt from: the cities you liked and planned that morning, and how many
// times you asked for others. Kept for the day, so opening a city or adding it to a trip does not
// change the cards behind you.
let freshToday = null;
function freshStart() {
  const day = freshDay();
  if (freshToday?.day === day) return freshToday;
  try {
    freshToday = JSON.parse(localStorage.getItem('tr-fresh') || 'null');
  } catch {
    freshToday = null;
  }
  if (
    freshToday?.day !== day ||
    !Array.isArray(freshToday.liked) ||
    !Array.isArray(freshToday.trip)
  ) {
    freshToday = { day, liked: freshLiked().slice(0, 3), trip: [...S.trip], deals: 0 };
    freshNote();
  }
  return freshToday;
}
function freshNote() {
  try {
    localStorage.setItem('tr-fresh', JSON.stringify(freshToday));
  } catch {
    /* private browsing: the day's deck lasts while the app is open */
  }
}
// Today's whole deck, six at a time: [{ c, ico, text, tag }], long enough to ask for others a few
// times before a city comes back.
let freshKept = { key: '', deck: [] };
function freshDeck(m = ideaMonth()) {
  const { day, trip, liked: kept } = freshStart(),
    liked = kept.filter(validCity),
    key = `${day}/${m}`;
  if (freshKept.key === key) return freshKept.deck;
  const dice = freshDice(day * 12 + m),
    skip = new Set([...trip, ...liked]),
    like = {};
  for (const id of liked)
    for (const { x, shared } of likeCities(C[id], 16))
      like[x.id] ??= { of: C[id], tag: shared.find((t) => !feelSeason(x, t)) || '' };
  const pool = CITIES.filter(
    (c) =>
      !skip.has(c.id) &&
      !c.warned &&
      PHOTO[c.id] &&
      (bestIn(c, m) || c.feel?.some((t) => feelSeason(c, t)?.includes(m))),
  )
    .map((c) => {
      const l = like[c.id]?.tag ? like[c.id] : null,
        why = freshWhy(c, m, dice, l),
        season = / in /.test(why.text) && why.ico === 'sun' && !/^At its|best in/.test(why.text);
      return {
        c,
        ...why,
        known: freshKnown(c),
        liked: why.ico === 'heart',
        score: dice() + (season ? 0.35 : 0) + (why.ico === 'heart' ? 0.5 : 0),
      };
    })
    .sort((a, b) => b.score - a.score);
  const deck = [];
  while (deck.length < FRESH_N * 8 && pool.length) {
    const hand = [];
    // One well-known city, third in the row; the rules give way only when nobody is left to fit them.
    for (let loose = 0; loose < 3 && hand.length < FRESH_N; loose++)
      for (let i = 0; i < pool.length && hand.length < FRESH_N; ) {
        const x = pool[i],
          ok =
            loose === 2 ||
            (x.known === (hand.length === 2) &&
              !hand.some(
                (y) => y.c.country === x.c.country || (y.tag || y.text) === (x.tag || x.text),
              ) &&
              hand.filter((y) => y.c.region === x.c.region).length < 2 + loose &&
              (!x.liked || hand.filter((y) => y.liked).length < 2));
        if (ok) {
          hand.push(...pool.splice(i, 1));
          i = 0;
        } else i++;
      }
    deck.push(...hand);
  }
  freshKept = { key, deck };
  return deck;
}
// A continent's cities, in season first, the rest after, in an order of the day's own.
function freshOrder(list) {
  const m = ideaMonth(),
    dice = freshDice(freshDay()),
    score = new Map(
      list.map((c) => [
        c.id,
        dice() + (bestIn(c, m) && !c.warned ? 1 : 0) + (freshKnown(c) ? 0.2 : 0),
      ]),
    );
  return [...list].sort((a, b) => score.get(b.id) - score.get(a.id));
}
function freshHand(m) {
  const deck = freshDeck(m),
    hands = Math.max(1, Math.floor(deck.length / FRESH_N)),
    k = (freshStart().deals || 0) % hands;
  return deck.slice(k * FRESH_N, (k + 1) * FRESH_N);
}

function freshCard(x) {
  const c = x.c;
  return `<article class="citycard freshcard" data-action="city" data-id="${c.id}"><div class="cityimage">${photoTag(x.tag ? feelPic(c, x.tag) : c.id, '', true, true)}${cityAdd(c.id, true)}</div><div class="citybody"><h3><button type="button" class="cardlink" aria-label="Explore ${esc(c.name)}">${esc(c.name)}</button></h3><span class="citycountry">${esc(c.country)}</span><span class="fr-why">${icon(x.ico)}${esc(x.text)}</span></div></article>`;
}
// The row. On a trip, or with one planned, "today" would be mistaken for the trip's own day.
function freshRow() {
  const m = ideaMonth(),
    hand = freshHand(m);
  if (hand.length < 3) return '';
  const title = budgetMonth()
    ? `Six for ${MONTHS_LONG[m - 1]}`
    : homeTicket
      ? 'Six for another time'
      : 'Six for today';
  return cityRow(
    title,
    hand,
    `<button class="inline-link fr-deal" data-action="fresh-deal">${icon('shuffle')}Six others</button>`,
    freshCard,
  )
    .replace('class="cityrow"', 'class="cityrow freshrow"')
    .replace('</section>', '<span class="visually-hidden" role="status"></span></section>');
}
// Others: each card turns to its country's pattern, one after another, and back as a new city.
async function freshDeal() {
  const row = $('.freshrow');
  if (!row || row.classList.contains('dealing')) return;
  freshStart().deals++;
  freshNote();
  const old = [...row.querySelectorAll('.freshcard')],
    hand = freshHand(ideaMonth()),
    box = row.querySelector('.hrow'),
    // Read out: the cards change in place, which a screen reader would miss.
    say = () => {
      const el = row.querySelector('[role="status"]');
      if (el) el.textContent = listNames(hand.map((x) => shortName(x.c)));
    };
  box.scrollTo({ left: 0, behavior: 'instant' });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    box.innerHTML = hand.map(freshCard).join('');
    return say();
  }
  row.classList.add('dealing');
  const turns = old.map(async (card, i) => {
    const x = hand[i];
    if (!x) return card.remove();
    const back = document.createElement('i'),
      turn = (from, to, ease) =>
        el.animate(
          {
            transform: [
              `perspective(900px) rotateY(${from}deg)`,
              `perspective(900px) rotateY(${to}deg)`,
            ],
          },
          { duration: 170, delay: from ? 0 : i * 55, easing: ease, fill: 'both' },
        ).finished;
    let el = card;
    back.className = 'fr-back';
    back.style.backgroundImage = `url("${landUrl(x.c.country)}")`;
    await turn(0, 90, 'ease-in');
    const t = document.createElement('template');
    t.innerHTML = freshCard(x);
    el = t.content.firstElementChild;
    el.append(back);
    card.replaceWith(el);
    await turn(-90, 0, 'ease-out');
    await back.animate({ opacity: [1, 1, 0] }, { duration: 420, fill: 'both' }).finished;
    back.remove();
    el.getAnimations().forEach((a) => a.cancel());
  });
  // Another page opened meanwhile: the cards are gone, and so is the reason to finish.
  await Promise.allSettled(turns);
  row.classList.remove('dealing');
  if (row.isConnected) say();
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-action="fresh-deal"]')) freshDeal();
});
