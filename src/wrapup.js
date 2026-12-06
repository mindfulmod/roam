// After the trip (#/story/my-trip-…, #/story/t-…): once your own trip is over, its story opens
// with a little road of three stamps, the same family as "Plan in four steps":
//   Favourites: tap your best photos. Only they go in the story, the first is its cover.
//   Story: a drafted title and line ("From the first place to the last"), yours to change.
//   Share: a postcard of the trip (cover, route, dates) to send to friends who were not there,
//          and, on a trip logged together, the friends you choose to let see the whole story.
// A trip logged together has no favourites or title here: those belong to the whole group.
// Kept on this phone under WU_KEY, by story id. The log itself is never changed.
const WU_KEY = 'roam-wrapup';
let wuOpen = null,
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
    done: Array.isArray(v?.done) ? v.done.filter((x) => typeof x === 'string') : [],
    shut: v?.shut === true,
  };
}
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
  const name = (s) => (s.place ? P[s.place]?.name : s.name) || '',
    first = name(stops[0]),
    last = name(stops.at(-1));
  st.draftTitle = st.title;
  st.draftBlurb = first && last && first !== last ? `From ${first} to ${last}` : st.blurb;
  st.blurb = v.blurb || st.draftBlurb;
  if (v.title) st.title = v.title;
  if (v.fav?.length) {
    const fav = new Set(v.fav);
    for (const s of stops) s.photos = s.photos.filter((x) => fav.has(x.id));
    const cover = v.fav.find((x) => PHOTO[x] && st.allPhotos.includes(x));
    if (cover) st.cover = cover;
  }
  return st;
}

// ------------------------------------------------------------------------------ the card
function wuSteps(id, st) {
  const v = wuGet(id),
    shared = Boolean(st.shared);
  return [
    !shared &&
      st.allPhotos?.length && {
        key: 'fav',
        label: 'Favourites',
        ico: 'heart',
        done: v.done.includes('fav'),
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
  if (key === 'fav') {
    const fav = v.fav || [];
    return `<p class="wu-hint">${icon('heart')}<span>Tap your best. The first is the cover.</span></p><div class="wu-grid" role="group" aria-label="Your photos">${st.allPhotos
      .filter((x) => PHOTO[x])
      .map((x) => {
        const n = fav.indexOf(x);
        return `<button class="wu-ph${n >= 0 ? ' on' : ''}" data-action="wu-fav" data-id="${esc(x)}" aria-pressed="${n >= 0}" aria-label="Photo ${st.allPhotos.indexOf(x) + 1}"><img src="${esc(PHOTO[x].data)}" alt="" decoding="async"><i aria-hidden="true">${icon('heart')}</i>${n === 0 ? `<em>Cover</em>` : ''}</button>`;
      })
      .join(
        '',
      )}</div><div class="wu-foot"><span class="wu-count" aria-live="polite">${icon('heart')}<b>${fav.length}</b></span><button class="btn" data-action="wu-ok" data-id="fav">Done</button></div>`;
  }
  if (key === 'story')
    return `<div class="wu-draft">${st.cover && PHOTO[st.cover] ? `<img src="${esc(PHOTO[st.cover].data)}" alt="" decoding="async">` : `<span class="wu-noimg">${icon('route')}</span>`}<div><label class="sr-only" for="wu-title">Title</label><input id="wu-title" class="wu-title" maxlength="80" value="${esc(st.title)}" placeholder="${esc(st.draftTitle || '')}"><label class="sr-only" for="wu-blurb">One line</label><input id="wu-blurb" class="wu-blurb" maxlength="120" value="${esc(st.blurb)}" placeholder="${esc(st.draftBlurb || '')}"></div></div><div class="wu-foot"><span></span><button class="btn" data-action="wu-ok" data-id="story">Looks good</button></div>`;
  const friends = st.shared && bkSignedIn();
  return `<div class="wu-post" data-story="${esc(id)}">${wuCard?.id === id ? `<img src="${wuCard.url}" alt="Postcard of the trip">` : `<span class="wu-wait">${icon('route')}</span>`}</div><div class="wu-acts"><button class="btn" data-action="wu-send">${icon('share')} Send</button><button class="btn ghost" data-action="wu-save">${icon('download')} Save</button>${friends ? `<button class="btn ghost" data-action="wu-friends">${icon('friends')} Who can see it</button>` : ''}</div>`;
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
      `${m.days.length} ${m.days.length === 1 ? 'day' : 'days'}`,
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
  } else if (a === 'wu-fav') {
    const x = b.dataset.id;
    wuSet(id, (v) => {
      const f = v.fav || [];
      v.fav = f.includes(x) ? f.filter((y) => y !== x) : [...f, x];
    });
    const fav = wuGet(id).fav;
    $$('.wu-ph').forEach((el) => {
      const n = fav.indexOf(el.dataset.id);
      el.classList.toggle('on', n >= 0);
      el.setAttribute('aria-pressed', String(n >= 0));
      el.querySelector('em')?.remove();
      if (n === 0) el.insertAdjacentHTML('beforeend', '<em>Cover</em>');
    });
    $('.wu-count b').textContent = fav.length;
  } else if (a === 'wu-ok') {
    const key = b.dataset.id;
    if (key === 'story') {
      const st = storyNow.st,
        t = $('#wu-title')?.value.trim() || '',
        l = $('#wu-blurb')?.value.trim() || '';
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
