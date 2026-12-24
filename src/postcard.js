// A postcard from today (the Postcard tile beside today's photos, src/snap.js): one of your own
// photos, whole, with the city's stamp, its drawn skyline and a few words, to send with the phone's
// own share menu. The card turns with the photo: a wide photo sits above the words, a tall one
// beside them. Drawn on this phone; nothing is uploaded, and it works with no signal (sending it
// waits for the app you send it with). The city and the date are on the card, never the exact
// place, because it is sent while you are still there. A friend's photo is never offered.
// Drawn with the helpers of src/keepsake.js, and served in the same file (KEEP_FILE).
const PC_SHORT = 1200, // the card's short side; the long one follows the photo
  PC_M = 44,
  PC_MAX = 100;
let pcNow = null; // { shots, trip, id, words: null until you write some, base, run }

const pcShot = () => pcNow.shots.find((x) => x.id === pcNow.id),
  pcHello = () => `Hello from ${C[pcShot().cityId].name}`,
  pcWords = () => pcNow.words ?? pcHello();

function pcOpen(shots, trip) {
  pcClose();
  if (!shots.length) return;
  pcNow = { shots, trip, id: shots[0].id, words: null, base: null, run: 0 };
  showModal(pcSheetHtml(), 'Postcard');
  pcMake();
}
function pcClose() {
  if (!pcNow) return;
  if (pcNow.base) pcNow.base.width = pcNow.base.height = 0;
  pcNow = null;
}
function pcSheetHtml() {
  const { shots, id } = pcNow;
  return `<div class="modalcontent pc-sheet"><h2 class="sr-only">Postcard</h2><div class="pc-stage" aria-busy="true"><canvas class="pc-card" width="1200" height="1470" role="img" aria-label="Your postcard"></canvas><span class="wu-wait">${icon('postcard')}</span></div><label class="sr-only" for="pc-words">Your words</label><textarea id="pc-words" class="pc-words grow1" rows="1" maxlength="${PC_MAX}" enterkeyhint="done" placeholder="A few words">${esc(pcWords())}</textarea><div class="wu-acts pc-acts"><button type="button" class="btn" data-action="pc-send" disabled>${icon('share')} Send</button><button type="button" class="btn ghost" data-action="pc-save" disabled>${icon('download')} Save</button></div>${
    shots.length > 1
      ? `<div class="ks-strip pc-strip" role="group" aria-label="Photo to send">${shots
          .map(
            (x, i) =>
              `<button type="button" class="wu-ph${x.id === id ? ' on' : ''}" data-action="pc-pick" data-id="${esc(x.id)}" aria-pressed="${x.id === id}" aria-label="Photo ${i + 1}">${tlpImg(x.id).replace('<img ', `<img data-trip="${esc(pcNow.trip)}" `)}<i aria-hidden="true">${icon('check')}</i></button>`,
          )
          .join('')}</div>`
      : ''
  }</div>`;
}

// Draws the card without its words, then the words over it. A newer photo stops an older drawing.
async function pcMake() {
  const now = pcNow,
    run = ++now.run,
    stage = $('.pc-stage'),
    gone = () => pcNow !== now || now.run !== run || !stage?.isConnected,
    acts = (off) => $$('.pc-acts button').forEach((b) => (b.disabled = off));
  acts(true);
  stage.setAttribute('aria-busy', 'true');
  stage.querySelector('.ks-fail')?.remove();
  wuGrow($('#pc-words'));
  tlpFill($('.pc-sheet'));
  try {
    const shot = pcShot(),
      [img] = await Promise.all([
        tlpUrl(shot.id, now.trip).then(wuImg),
        ksTools([shot.cityId], pcWords()),
      ]);
    if (gone()) return;
    if (!img) throw new Error('no photo');
    const base = await pcBase(img, C[shot.cityId], shot.date);
    if (gone()) return;
    now.base = base.cv;
    now.box = base.box;
    pcWrite();
    acts(false);
  } catch {
    if (gone()) return;
    stage.insertAdjacentHTML('beforeend', `<p class="ks-fail">That photo could not be opened.</p>`);
  }
  stage.removeAttribute('aria-busy');
}
// The paper with the photo, the stamp, and the skyline on its road. `box` is where the words go.
async function pcBase(img, c, date) {
  const S1 = PC_SHORT,
    M = PC_M,
    side = S1 - 2 * M,
    a = img.width / img.height,
    tall = a < 1,
    // Whole, unless it is a very long strip.
    [pw, ph] = tall ? [side * Math.max(a, 0.56), side] : [side, side / Math.min(a, 2)],
    panel = tall ? 760 : 570,
    W = Math.round(tall ? M + pw + panel : S1),
    H = Math.round(tall ? S1 : M + ph + panel),
    p = ksCanvas(W, H, 1, KS_CREAM),
    // The panel the words, stamp and skyline share.
    x = tall ? M + pw : 0,
    y = tall ? 0 : M + ph,
    road = H - 62,
    scale = tall ? 0.78 : 1,
    size = 260,
    skyTop = road - 200 * scale;
  // The country's own pattern, pale on the paper (landHtml in src/app/12-city.js), three times its
  // size on a page, since the card is seen at about a third of its width.
  const land = await wuImg(landUrl(c.country));
  if (land) {
    const tile = ksCanvas(land.width, land.height, 3, 'transparent').cv,
      g = tile.getContext('2d');
    g.drawImage(land, 0, 0, land.width, land.height);
    p.g.save();
    p.g.globalAlpha = 0.2;
    p.g.fillStyle = p.g.createPattern(tile, 'repeat');
    p.g.fillRect(0, 0, W, H);
    p.g.restore();
  }
  await ksSkyline(p, c, x, road, W - x, scale, tall ? 0.05 : 0);
  ksRoad(
    p,
    (g) => {
      g.moveTo(tall ? x + M : -20, road);
      g.lineTo(W + 20, road);
    },
    scale,
  );
  ksCover(p.g, img, M, M, pw, ph, 10);
  await ksStamp(
    p,
    { c, stamp: stDate(date, { day: 'numeric', month: 'short', year: 'numeric' }) },
    1,
    W - M - size / 2,
    (tall ? M : y + 26) + size / 2,
    size,
  );
  ksText(p.g, 'Tandem Roads', W - M, H - 20, 22, {
    weight: 700,
    color: KS_ORANGE,
    align: 'right',
  });
  const top = tall ? M + size + 20 : y + 30;
  return {
    cv: p.cv,
    box: { x: x + M, y: top, w: W - x - 2 * M - (tall ? 0 : size + 24), h: skyTop - top - 20 },
  };
}
// The words, as big as they fit, in the middle of their space. Drawn again at every letter.
function pcWrite() {
  const cv = $('.pc-card');
  if (!cv || !pcNow?.base) return;
  const { base, box } = pcNow,
    text = wuOneLine(pcWords()),
    g = cv.getContext('2d');
  cv.width = base.width;
  cv.height = base.height;
  g.drawImage(base, 0, 0);
  cv.setAttribute(
    'aria-label',
    `Postcard: your photo, the ${C[pcShot().cityId].name} stamp and skyline${text ? `, and “${text}”` : ''}`,
  );
  if (!text) return;
  let size = 100,
    rows = 1;
  for (; size > 40; size -= 4) {
    ksFont(g, size, 700, true);
    rows = Math.floor(box.h / (size * 1.12));
    if (
      ksWrap(g, text, box.w).length <= rows &&
      ksWords(text).every((t) => g.measureText(t).width <= box.w)
    )
      break;
  }
  const { lines } = ksFit(g, text, box.w, rows, size, size),
    // Arabic, Hebrew and their kin read from the right.
    rtl = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(text);
  g.direction = rtl ? 'rtl' : 'ltr';
  let y = box.y + (box.h - lines.length * size * 1.12) / 2 + size * 0.86;
  for (const l of lines) {
    ksText(g, l, rtl ? box.x + box.w : box.x, y, size, {
      weight: 700,
      show: true,
      align: rtl ? 'right' : 'left',
    });
    y += size * 1.12;
  }
}
function pcPick(id) {
  if (id === pcNow.id || !pcNow.shots.some((x) => x.id === id)) return;
  pcNow.id = id;
  $$('.pc-strip .wu-ph').forEach((b) => {
    b.classList.toggle('on', b.dataset.id === id);
    b.setAttribute('aria-pressed', b.dataset.id === id);
  });
  if (pcNow.words === null) $('#pc-words').value = pcHello();
  pcMake();
}
async function pcHand(send) {
  const cv = $('.pc-card'),
    city = C[pcShot().cityId].name,
    blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.92));
  if (!blob) return toast('The postcard could not be made on this phone.');
  const name = `Postcard-${city}`.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/-$/, '') + '.jpg';
  ksGive(blob, name, `Postcard from ${city}`, send);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.pc-sheet [data-action^="pc-"]');
  if (!b || !pcNow) return;
  if (b.dataset.action === 'pc-pick') pcPick(b.dataset.id);
  else pcHand(b.dataset.action === 'pc-send');
});
document.addEventListener('input', (e) => {
  if (e.target.id !== 'pc-words' || !pcNow) return;
  pcNow.words = e.target.value;
  pcWrite();
  // A letter from an alphabet not used yet brings its part of the font.
  document.fonts?.load('700 60px "Familjen Grotesk"', pcNow.words).then(pcWrite, () => {});
});
