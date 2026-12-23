// After the trip (#/story/my-trip-…, #/story/t-…): once your own trip is over, its story opens
// with a little road of three stamps, the same family as "Plan in four steps":
//   Days: one day at a time, tap the day's photo and one word for how it felt. A star marks the
//         best day, whose photo becomes the cover. Picking one photo per day, not from the
//         whole camera roll, keeps the choice small (photo overload is what stalls albums).
//   Story: a title and line drafted from the log and your words ("Calm in Kyoto, tasty in
//          Osaka"), yours to change.
//   Share: a postcard of the trip (cover, route, dates) to send to friends who were not there,
//          and, on a trip logged together, the friends you choose to let see the whole story.
// A trip logged together has no favourites or title here: those belong to the whole group.
// Kept on this phone under WU_KEY, by story id. The log itself is never changed.
const WU_KEY = 'roam-wrapup';
const WU_FEELS = ['Wow', 'Fun', 'Calm', 'Tasty', 'Cosy', 'Lovely', 'Wild', 'Tiring'];
let wuOpen = null,
  wuDay = 0, // the day open in the Days step, of story wuDayOf
  wuDayOf = '',
  wuCard = null; // the postcard of the story open now: { id, url, blob }

function wuAll() {
  try {
    const v = JSON.parse(localStorage.getItem(WU_KEY) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
function wuGet(id) {
  const v = wuAll()[id];
  return {
    fav: Array.isArray(v?.fav) ? v.fav.filter((x) => typeof x === 'string').slice(0, 60) : null,
    title: typeof v?.title === 'string' ? v.title.slice(0, 80) : '',
    blurb: typeof v?.blurb === 'string' ? v.blurb.slice(0, 120) : '',
    day: wuMap(v?.day),
    feel: Object.fromEntries(
      Object.entries(wuMap(v?.feel)).filter(([, w]) => WU_FEELS.includes(w)),
    ),
    best: typeof v?.best === 'string' ? v.best : '',
    done: Array.isArray(v?.done) ? v.done.filter((x) => typeof x === 'string') : [],
    shut: v?.shut === true,
    nudge: { n: Number(v?.nudge?.n) || 0, until: String(v?.nudge?.until || '') },
  };
}
// { "2027-07-12": "…" } with only string values.
const wuMap = (o) =>
  o && typeof o === 'object' && !Array.isArray(o)
    ? Object.fromEntries(Object.entries(o).filter(([, x]) => typeof x === 'string'))
    : {};
function wuSet(id, fn) {
  const all = wuAll(),
    v = wuGet(id);
  fn(v);
  all[id] = v;
  try {
    localStorage.setItem(WU_KEY, JSON.stringify(all));
  } catch {
    // Full or blocked storage: the change lasts until the page is closed.
  }
}

// Lays your picks over a story built from your own log (tlstory.js), before it is drawn.
function wuApply(st, id) {
  const v = wuGet(id),
    stops = st.days.flatMap((d) => d.stops);
  st.allPhotos = stops.flatMap((s) => s.photos.map((x) => x.id));
  st.dayPhotos = Object.fromEntries(
    st.days.map((d) => [d.date, d.stops.flatMap((s) => s.photos.map((x) => x.id))]),
  );
  const name = (s) => (s.place ? P[s.place]?.name : s.name) || '',
    first = name(stops[0]),
    last = name(stops.at(-1));
  for (const d of st.days) {
    if (v.feel[d.date]) d.feel = v.feel[d.date];
    if (v.best === d.date) d.best = true;
  }
  st.draftTitle = st.title;
  st.draftBlurb =
    wuFeelLine(st.days) ||
    (first && last && first !== last ? `From ${first} to ${last}` : st.blurb);
  st.blurb = v.blurb || st.draftBlurb;
  if (v.title) st.title = v.title;
  const picks = st.days.map((d) => v.day[d.date]).filter((x) => x && st.allPhotos.includes(x));
  if (picks.length) {
    // One photo for each day you picked one; a day you skipped keeps all of its photos.
    for (const d of st.days) {
      const x = v.day[d.date];
      if (x && st.dayPhotos[d.date].includes(x))
        for (const s of d.stops) s.photos = s.photos.filter((p) => p.id === x);
    }
    const cover = [v.day[v.best], ...picks].find((x) => x && PHOTO[x]);
    if (cover) st.cover = cover;
  } else if (v.fav?.length) {
    // Picks made before the Days step: favourites from the whole trip, the first is the cover.
    const fav = new Set(v.fav);
    for (const s of stops) s.photos = s.photos.filter((x) => fav.has(x.id));
    const cover = v.fav.find((x) => PHOTO[x] && st.allPhotos.includes(x));
    if (cover) st.cover = cover;
  }
  return st;
}
// "Wow in Tokyo, calm in Kyoto": the first word given in each city (the best day's first),
// three cities at most. Empty with no words.
function wuFeelLine(days) {
  const by = new Map();
  for (const d of [...days.filter((x) => x.best), ...days])
    if (d.feel && d.city && !by.has(d.city)) by.set(d.city, d.feel);
  const parts = [...by].slice(0, 3).map(([c, w], i) => `${i ? w.toLowerCase() : w} in ${c}`);
  return parts.join(', ');
}

// ------------------------------------------------------------------------------ the card
function wuSteps(id, st) {
  const v = wuGet(id),
    shared = Boolean(st.shared);
  return [
    !shared && {
      key: 'days',
      label: 'Days',
      ico: 'camera',
      done: v.done.includes('days') || v.done.includes('fav'),
    },
    !shared && { key: 'story', label: 'Story', ico: 'pencil', done: v.done.includes('story') },
    { key: 'share', label: 'Share', ico: 'share', done: v.done.includes('share') },
  ].filter(Boolean);
}
// The card, for your own trip that is over. Nothing once every stamp is done or it was put away.
function wuCardHtml(id, m) {
  const st = m.st;
  if (!stFromLog(st) || !stMine(st) || st.sample) return '';
  if (tpOfStory(id)?.now !== 'story') return '';
  const v = wuGet(id),
    steps = wuSteps(id, st);
  if (wuDayOf !== id) {
    // A story opens at its first day with nothing picked yet.
    wuDayOf = id;
    wuDay = Math.max(
      0,
      st.days.findIndex((d) => !v.day[d.date] && !v.feel[d.date]),
    );
  }
  if (v.shut || steps.every((s) => s.done)) return '';
  const open = steps.find((s) => s.key === wuOpen) || steps.find((s) => !s.done);
  return `<section class="ps-card wu-card" aria-label="Turn the trip into a story"><button class="iconbtn wu-shut" data-action="wu-shut" aria-label="Not now">${icon('close')}</button>${
    steps.length > 1
      ? `<ol class="ps-road wu-road" style="--n:${steps.length}">${steps
          .map(
            (s) =>
              `<li class="${s.done ? 'done' : ''}${s === open ? ' on' : ''}"><button data-action="wu-step" data-id="${s.key}" aria-pressed="${s === open}" aria-label="${s.label}${s.done ? ', done' : ''}"><span class="ps-dot">${icon(s.done ? 'check' : s.ico)}</span><small>${s.label}</small></button></li>`,
          )
          .join('')}</ol>`
      : `<h2 class="wu-one">${icon('share')} Show friends</h2>`
  }<div class="ps-panel wu-panel">${wuPanel(open.key, id, m)}</div></section>`;
}
function wuPanel(key, id, m) {
  const st = m.st,
    v = wuGet(id);
  if (key === 'days') return wuDaysHtml(st, v);
  if (key === 'story')
    return `<div class="wu-draft">${st.cover && PHOTO[st.cover] ? `<img src="${esc(PHOTO[st.cover].data)}" alt="" decoding="async">` : `<span class="wu-noimg">${icon('route')}</span>`}<div><label class="sr-only" for="wu-title">Title</label><textarea id="wu-title" class="wu-title" rows="1" maxlength="80" enterkeyhint="done" placeholder="${esc(st.draftTitle || '')}">${esc(st.title)}</textarea><label class="sr-only" for="wu-blurb">One line</label><textarea id="wu-blurb" class="wu-blurb" rows="1" maxlength="120" enterkeyhint="done" placeholder="${esc(st.draftBlurb || '')}">${esc(st.blurb)}</textarea></div></div><div class="wu-foot"><span></span><button class="btn" data-action="wu-ok" data-id="story">Looks good</button></div>`;
  const friends = st.shared && bkSignedIn();
  return `<div class="wu-post" data-story="${esc(id)}">${wuCard?.id === id ? `<img src="${wuCard.url}" alt="Postcard of the trip">` : `<span class="wu-wait">${icon('route')}</span>`}</div><div class="wu-acts"><button class="btn" data-action="wu-send">${icon('share')} Send</button><button class="btn ghost" data-action="wu-save">${icon('download')} Save</button>${friends ? `<button class="btn ghost" data-action="wu-friends">${icon('friends')} Who can see it</button>` : ''}</div>`;
}

// One day at a time: its photos (tap one), one word, and a star for the best day.
function wuDaysHtml(st, v) {
  const days = st.days,
    i = Math.min(Math.max(wuDay, 0), days.length - 1),
    d = days[i],
    ids = (st.dayPhotos?.[d.date] || []).filter((x) => PHOTO[x]),
    pick = v.day[d.date],
    many = days.length > 9,
    last = i === days.length - 1;
  const pips =
    days.length < 2
      ? ''
      : many
        ? `<span class="wu-of">${i + 1} / ${days.length}</span>`
        : `<span class="wu-pips" aria-hidden="true">${days.map((x, j) => `<i class="${j === i ? 'on' : v.day[x.date] || v.feel[x.date] ? 'did' : ''}"></i>`).join('')}</span>`;
  return `<div class="wu-days" data-date="${esc(d.date)}"><div class="wu-dayhead">${pips}<span class="wu-dayname"><b>Day ${stDayNo(days, i)}</b>${d.city ? `<span>${esc(d.city)}</span>` : ''}</span>${days.length > 1 ? `<button class="wu-best${v.best === d.date ? ' on' : ''}" data-action="wu-best" aria-pressed="${v.best === d.date}" aria-label="Best day">${icon('star')}</button>` : ''}</div>${
    ids.length
      ? `<div class="wu-strip" role="radiogroup" aria-label="Photo of day ${i + 1}">${ids
          .map(
            (x, n) =>
              `<button class="wu-ph${x === pick ? ' on' : ''}" role="radio" data-action="wu-pick" data-id="${esc(x)}" aria-checked="${x === pick}" aria-label="Photo ${n + 1}"><img src="${esc(PHOTO[x].data)}" alt="" decoding="async"><i aria-hidden="true">${icon('check')}</i></button>`,
          )
          .join('')}</div>`
      : ''
  }<div class="wu-feels" role="radiogroup" aria-label="One word for day ${i + 1}">${WU_FEELS.map((w) => `<button class="chip${v.feel[d.date] === w ? ' active' : ''}" role="radio" data-action="wu-feel" data-id="${w}" aria-checked="${v.feel[d.date] === w}">${w}</button>`).join('')}</div><div class="wu-foot">${i ? `<button class="btn ghost" data-action="wu-dgo" data-id="-1">${icon('left')}<span class="sr-only">Day before</span></button>` : '<span></span>'}${
    last
      ? `<button class="btn" data-action="wu-ok" data-id="days">Done</button>`
      : `<button class="btn${pick || v.feel[d.date] ? '' : ' ghost'}" data-action="wu-dgo" data-id="1">${pick || v.feel[d.date] ? 'Next day' : 'Skip'}</button>`
  }</div></div>`;
}

// ------------------------------------------------------------------------------ the postcard
function wuImg(src) {
  return new Promise((ok) => {
    if (!src) return ok(null);
    const img = new Image();
    if (/^https?:/.test(src) && !src.startsWith(location.origin)) img.crossOrigin = 'anonymous';
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = src;
  });
}
// 1080 x 1350: the cover photo, the route as a two-lane road with a stop per city, the title,
// the dates and the trip in numbers. Drawn on this phone; nothing is sent anywhere.
async function wuPostcard(m) {
  const W = 1080,
    H = 1350,
    cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d'),
    font = getComputedStyle(document.body).fontFamily || 'sans-serif',
    ink = '#2a2724',
    orange = '#c8501f';
  g.fillStyle = '#f6f1e7';
  g.fillRect(0, 0, W, H);
  const box = [56, 56, W - 112, 820];
  g.save();
  g.beginPath();
  g.roundRect(...box, 32);
  g.clip();
  const img = await wuImg(PHOTO[m.st.cover]?.data);
  if (img) {
    const k = Math.max(box[2] / img.width, box[3] / img.height),
      w = img.width * k,
      h = img.height * k;
    g.drawImage(img, box[0] + (box[2] - w) / 2, box[1] + (box[3] - h) / 2, w, h);
  } else {
    const gr = g.createLinearGradient(0, box[1], 0, box[1] + box[3]);
    gr.addColorStop(0, '#e9a073');
    gr.addColorStop(1, orange);
    g.fillStyle = gr;
    g.fillRect(...box);
  }
  g.restore();
  // The road, with a stamp per city (four at most, then "+ n").
  const cities = m.cityIds.map((c) => C[c].name),
    shown = cities.length > 4 ? [...cities.slice(0, 3), `+ ${cities.length - 3}`] : cities,
    y = 960,
    x0 = 120,
    x1 = W - 120;
  g.strokeStyle = orange;
  g.lineWidth = 5;
  for (const dy of [-9, 9]) {
    g.beginPath();
    g.moveTo(x0, y + dy);
    g.lineTo(x1, y + dy);
    g.stroke();
  }
  g.textAlign = 'center';
  g.font = `600 34px ${font}`;
  shown.forEach((name, i) => {
    const x = shown.length === 1 ? W / 2 : x0 + ((x1 - x0) * i) / (shown.length - 1);
    g.fillStyle = '#f6f1e7';
    g.beginPath();
    g.arc(x, y, 26, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = orange;
    g.stroke();
    g.fillStyle = orange;
    g.beginPath();
    g.arc(x, y, 11, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = ink;
    let label = name;
    while (label.length > 3 && g.measureText(label).width > (x1 - x0) / shown.length + 40)
      label = label.slice(0, -2) + '…';
    g.fillText(label, x, y + 72);
  });
  g.textAlign = 'left';
  g.fillStyle = ink;
  g.font = `700 64px ${font}`;
  let title = m.st.title;
  while (title.length > 3 && g.measureText(title).width > W - 120) title = title.slice(0, -2) + '…';
  g.fillText(title, 60, 1155);
  g.fillStyle = '#6f675e';
  g.font = `500 36px ${font}`;
  g.fillText(
    [
      stRange(m),
      `${stSpan(m)} ${stSpan(m) === 1 ? 'day' : 'days'}`,
      `${m.stops.length} ${m.stops.length === 1 ? 'place' : 'places'}`,
    ].join('  ·  '),
    60,
    1215,
  );
  g.fillStyle = orange;
  g.font = `700 30px ${font}`;
  g.textAlign = 'right';
  g.fillText('Tandem Roads', W - 60, H - 48);
  return new Promise((ok) => {
    try {
      cv.toBlob((b) => ok(b), 'image/png');
    } catch {
      // A photo from elsewhere that did not allow drawing: the card goes without it.
      ok(null);
    }
  });
}
async function wuMakeCard(id) {
  if (wuCard?.id === id) return wuCard;
  let blob = await wuPostcard(storyNow);
  if (!blob) {
    const was = storyNow.st.cover;
    storyNow.st.cover = '';
    blob = await wuPostcard(storyNow);
    storyNow.st.cover = was;
  }
  if (!blob) return null;
  if (wuCard) URL.revokeObjectURL(wuCard.url);
  wuCard = { id, blob, url: URL.createObjectURL(blob) };
  return wuCard;
}
function wuFillCard() {
  wuGrow();
  const box = $('.wu-post');
  if (!box || box.querySelector('img')) return;
  const id = box.dataset.story;
  wuMakeCard(id).then((c) => {
    const now = $('.wu-post');
    if (c && now?.dataset.story === id)
      now.innerHTML = `<img src="${c.url}" alt="Postcard of the trip">`;
  });
}
const wuName = () =>
  (storyNow.st.title || 'trip').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') + '.png';
async function wuSend(id) {
  const c = await wuMakeCard(id);
  if (!c) return toast('The postcard could not be made on this phone.');
  const file = new File([c.blob], wuName(), { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: storyNow.st.title });
      wuTick(id, 'share');
    } catch {
      // Closed without sending: nothing to do.
    }
    return;
  }
  wuSave(id);
}
async function wuSave(id) {
  const c = await wuMakeCard(id);
  if (!c) return toast('The postcard could not be made on this phone.');
  const a = document.createElement('a');
  a.href = c.url;
  a.download = wuName();
  document.body.append(a);
  a.click();
  a.remove();
  wuTick(id, 'share');
  toast('Postcard saved.');
}

// ------------------------------------------------------------------------------ back home
// One quiet card on the home page, from the day after a trip ends, for three weeks: soon enough
// that the trip is still fresh (the glow of a holiday fades within weeks), late enough to have
// slept first. "Not now" waits four days; a second "Not now" ends it. Gone once the story is
// shared or its card put away. Never a count, never a red dot.
function wuNudgeHtml() {
  const today = tlToday();
  for (const t of tpTrips()) {
    if (t.now !== 'story' || t.sample || tpBare(t) || !t.story?.startsWith('#/story/')) continue;
    const id = t.story.slice(8),
      since = tpDays(t.to, today),
      v = wuGet(id);
    if (since < 1 || since > 21 || v.shut || v.done.includes('share') || v.nudge.n >= 2) continue;
    if (v.nudge.until && today < v.nudge.until) continue;
    return `<section class="wu-nudge" data-story="${esc(id)}"><a href="${esc(t.story)}">${t.cover && (PHOTO[t.cover] || P[t.cover]) ? photoTag(t.cover) : `<i>${icon('route')}</i>`}<span><strong>Welcome home</strong><small>${esc(t.title)}: a story in three taps</small></span></a><button class="iconbtn" data-action="wu-later" aria-label="Not now">${icon('close')}</button></section>`;
  }
  return '';
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="wu-later"]'),
    box = b?.closest('.wu-nudge');
  if (!box) return;
  const id = box.dataset.story;
  wuSet(id, (v) => {
    v.nudge.n++;
    v.nudge.until = tpShift(tlToday(), 4);
  });
  box.remove();
  toast(
    wuGet(id).nudge.n < 2 ? 'Okay. Once more in a few days.' : 'Okay. It waits under Your trips.',
  );
});

// ------------------------------------------------------------------------------ changes
function wuDraw() {
  const card = $('.wu-card'),
    html = wuCardHtml(storyNow.id, storyNow);
  if (card) card.outerHTML = html || '';
  wuFillCard();
}
// Builds the story again from the log with the picks laid over it, keeping your place.
function wuRebuild(id) {
  const y = window.scrollY,
    st = STORIES[id],
    mine = TL_STORY_ID.exec(id),
    redo = st?.shared ? tgStoryBuild(st.trip) : tlStoryBuild(tpRunOn(mine?.[1])?.run);
  return Promise.resolve(redo).then((built) => {
    if (!built || !location.hash.startsWith(`#/story/${id}`)) return;
    renderStory(id);
    window.scrollTo(0, y);
  });
}
// Only the open step's panel, so the stamps and the page stay still while you go day by day.
function wuPanelDraw() {
  const box = $('.wu-panel');
  if (!box || !storyNow) return wuDraw();
  box.innerHTML = wuPanel(wuOpen || 'days', storyNow.id, storyNow);
  wuGrow();
}
// The title and line wrap onto as many lines as they need (a phone is too narrow for one), but
// stay one line of text: Enter is done, and a pasted line break becomes a space.
const GROW_BOXES = '.wu-draft textarea, .grow1';
const wuOneLine = (x) =>
  String(x || '')
    .replace(/\s+/g, ' ')
    .trim();
function wuGrow(el) {
  for (const t of el ? [el] : document.querySelectorAll(GROW_BOXES)) {
    t.style.height = 'auto';
    // Inside a closed fold it has no size yet.
    if (!t.offsetParent) continue;
    t.style.height = t.scrollHeight + 2 + 'px';
  }
}
document.addEventListener('input', (e) => {
  if (e.target.matches?.(GROW_BOXES)) wuGrow(e.target);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches?.(GROW_BOXES)) {
    e.preventDefault();
    e.target.blur();
  }
});
function wuTick(id, key) {
  wuSet(id, (v) => (v.done = [...new Set([...v.done, key])]));
  wuOpen = null;
  wuDraw();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="wu-"]');
  if (!b || !storyNow) return;
  const a = b.dataset.action,
    id = storyNow.id;
  if (a === 'wu-step') {
    wuOpen = b.dataset.id;
    wuDraw();
  } else if (a === 'wu-shut') {
    wuSet(id, (v) => (v.shut = true));
    wuDraw();
    toast('Put away. Your story stays as it is.', {
      label: 'Undo',
      run() {
        wuSet(id, (v) => (v.shut = false));
        renderStory(id);
      },
    });
  } else if (a === 'wu-dgo') {
    wuDay += Number(b.dataset.id);
    wuPanelDraw();
  } else if (a === 'wu-pick' || a === 'wu-feel' || a === 'wu-best') {
    const date = b.closest('.wu-days')?.dataset.date;
    if (!date) return;
    wuSet(id, (v) => {
      if (a === 'wu-best') v.best = v.best === date ? '' : date;
      else {
        const m = a === 'wu-pick' ? v.day : v.feel;
        if (m[date] === b.dataset.id) delete m[date];
        else m[date] = b.dataset.id;
      }
    });
    wuPanelDraw();
    // A word given on a day whose photo is picked (or that has none) moves on to the next day.
    const v = wuGet(id),
      st = storyNow.st,
      n = st.days.length;
    if (
      a === 'wu-feel' &&
      v.feel[date] &&
      wuDay < n - 1 &&
      (v.day[date] || !st.dayPhotos?.[date]?.some((x) => PHOTO[x]))
    )
      setTimeout(() => {
        if ($('.wu-days')?.dataset.date !== date) return;
        wuDay++;
        wuPanelDraw();
      }, 450);
  } else if (a === 'wu-ok') {
    const key = b.dataset.id;
    if (key === 'story') {
      const st = storyNow.st,
        t = wuOneLine($('#wu-title')?.value),
        l = wuOneLine($('#wu-blurb')?.value);
      wuSet(id, (v) => {
        v.title = t && t !== st.draftTitle ? t : '';
        v.blurb = l && l !== st.draftBlurb ? l : '';
      });
    }
    wuSet(id, (v) => (v.done = [...new Set([...v.done, key])]));
    wuOpen = null;
    if (wuCard?.id === id) {
      URL.revokeObjectURL(wuCard.url);
      wuCard = null;
    }
    wuRebuild(id);
  } else if (a === 'wu-send') wuSend(id);
  else if (a === 'wu-save') wuSave(id);
  else if (a === 'wu-friends') {
    vwShareSheet(storyNow.st.trip);
    wuSet(id, (v) => (v.done = [...new Set([...v.done, 'share'])]));
  }
});
