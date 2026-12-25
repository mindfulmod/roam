// Choosing your own face (fc-open). Drawing faces is in src/faces.js.
// Part of the last script (TAP_FILES in scripts/app-files.mjs).

const fcCode = (kind, n) => [kind, ...n].join('.');
const FC_COLOURS = ['Orange', 'Yellow', 'Cream', 'Black', 'Green', 'Blue', 'Plum', 'Brown'];
const FC_HAIR_COLOURS = [
  'Black',
  'Dark brown',
  'Brown',
  'Light brown',
  'Blond',
  'Red',
  'Grey',
  'White',
  'Pink',
  'Teal',
];
// Ready to wear, or a place to start from.
const FC_READY = [
  'p.4.0.0.0.0.0.0.0.0',
  'p.1.6.3.0.0.0.1.3.1',
  'p.2.12.0.0.0.0.0.4.2',
  'p.6.4.0.0.1.0.3.5.3',
  'p.0.8.4.0.0.0.4.1.4',
  'p.5.13.0.0.0.3.2.1.1',
  'p.3.1.0.2.0.0.1.5.5',
  'p.7.11.0.0.0.0.0.1.2',
  'p.1.14.6.0.1.3.2.3.0',
  'p.2.5.0.4.0.0.1.0.3',
  'p.3.3.1.0.3.1.3.6.4',
  'p.0.7.5.3.0.0.0.4.2',
];
const FC_FIRST = 'a.0.0.0.0.4.0';
// The tabs of the picker: [name, which number of the code it changes, which number its colours do].
const FC_TABS = {
  p: [
    ['Ready made', -1],
    ['Skin', 0],
    ['Hair', 1, 2],
    ['Beard', 5, 2],
    ['Glasses', 4],
    ['Hat', 3, 7],
    ['Clothes', 6, 7],
    ['Behind', 8],
  ],
  a: [
    ['Animal', 0],
    ['Hat', 1, 4],
    ['Glasses', 2],
    ['Clothes', 3, 4],
    ['Behind', 5],
  ],
};
// the picker while it is open: { kind, p, a, tab }
const fcNowCode = () => (fcNow.kind === 's' ? '' : fcNow[fcNow.kind]);
// The same code with one number changed.
function fcWith(code, at, v) {
  const { kind, n } = fcRead(code);
  n[at] = v;
  return fcCode(kind, n);
}
function fcOpen() {
  const code = fcOf(fcMe().id),
    kind = fcRead(code)?.kind || 's';
  fcNow = { kind, p: FC_READY[0], a: FC_FIRST, tab: 0, was: code };
  if (kind !== 's') fcNow[kind] = code;
  showModal('<div class="modalcontent fc-pick"></div>', 'Your avatar');
  fcDraw();
}
// Tabs that can do nothing right now are left out: a headscarf or turban is the hat.
function fcTabs() {
  const n = fcRead(fcNowCode())?.n;
  return (FC_TABS[fcNow.kind] || []).filter(
    ([t]) => !(fcNow.kind === 'p' && t === 'Hat' && fcWrap(n[1])),
  );
}
function fcDraw() {
  const box = $('.fc-pick');
  if (!box) return;
  const me = fcMe(),
    code = fcNowCode(),
    tabs = fcTabs(),
    [, at, tint] = tabs[fcNow.tab] || tabs[0] || [],
    face = (c, cls = '') => fcAvatar({ ...me, face: c }, 'soc-av ' + cls),
    n = fcRead(code)?.n,
    focus = box.contains(document.activeElement) ? document.activeElement.dataset.key : '',
    across = $('.fc-tabs', box)?.scrollLeft || 0;
  const opt = (c, name, key) =>
    `<button class="fc-opt" data-action="fc-set" data-key="${key}" data-code="${c}" aria-pressed="${c === code}" aria-label="${esc(name)}" title="${esc(name)}">${face(c, 'mid')}</button>`;
  const sw = (c, name, hex, key) =>
    `<button class="fc-sw" data-action="fc-set" data-key="${key}" data-code="${c}" aria-pressed="${c === code}" aria-label="${esc(name)}" title="${esc(name)}" style="--sw:${hex}"></button>`;
  let grid = '',
    colours = '';
  if (n) {
    const parts = FC_PARTS[fcNow.kind];
    grid =
      at < 0
        ? FC_READY.map((c, i) => opt(c, `Ready made ${i + 1}`, 'o' + i)).join('')
        : parts[at]
            .map((x, i) =>
              opt(
                fcWith(code, at, i),
                parts[at] === FC_TONES ? `Skin tone ${i + 1} of ${FC_TONES.length}` : x[0],
                'o' + i,
              ),
            )
            .join('');
    // A headscarf or turban is coloured like the clothes, not like hair.
    const by = parts[at] === FC_HAIR && fcWrap(n[1]) ? 7 : tint,
      hair = parts[by] === FC_HAIRS,
      bare =
        (parts[at] === FC_HATS && !n[at]) ||
        (parts[at] === FC_BEARDS && !n[at]) ||
        (parts[at] === FC_HAIR && FC_HAIR[n[1]][0] === 'None');
    if (by && !bare)
      colours = `<div class="fc-sws" role="group" aria-label="Colour">${parts[by]
        .map((hex, i) =>
          sw(fcWith(code, by, i), (hair ? FC_HAIR_COLOURS : FC_COLOURS)[i], hex, 'c' + i),
        )
        .join('')}</div>`;
  }
  box.innerHTML =
    `<div class="fc-top"><h2 id="modal-heading">Your avatar</h2><div class="fc-big">${face(code, 'fc-huge')}</div>` +
    `<div class="fc-kinds" role="group" aria-label="What to be">${[
      ['p', 'Person'],
      ['a', 'Animal'],
      ['s', 'Initial'],
    ]
      .map(
        ([k, l]) =>
          `<button data-action="fc-kind" data-key="k${k}" data-kind="${k}" aria-pressed="${fcNow.kind === k}">${l}</button>`,
      )
      .join('')}</div></div>` +
    (n
      ? `<div class="fc-tabs" role="group" aria-label="What to change">${tabs.map(([t], i) => `<button data-action="fc-tab" data-key="t${i}" data-i="${i}" aria-pressed="${i === fcNow.tab}">${t}</button>`).join('')}</div>${colours}<div class="fc-grid">${grid}</div>`
      : `<p class="fc-note">Your initial, on a milestone in your colour.</p>`) +
    `<div class="fc-foot">${n ? `<button class="btn ghost" data-action="fc-mix" data-key="mix">${icon('shuffle')} Surprise me</button>` : ''}<button class="btn" data-action="fc-save" data-key="save">Use this</button></div>`;
  const strip = $('.fc-tabs', box);
  if (strip) strip.scrollLeft = across;
  if (focus) box.querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
}
// A surprise that still looks like somebody: most people wear no hat, glasses or beard.
function fcMix(kind) {
  const any = (list) => Math.floor(Math.random() * list.length),
    some = (list, odds) => (Math.random() < odds ? any(list) : 0);
  return fcCode(
    kind,
    kind === 'p'
      ? [
          any(FC_TONES),
          any(FC_HAIR),
          any(FC_HAIRS),
          some(FC_HATS, 0.35),
          some(FC_SPECS, 0.35),
          some(FC_BEARDS, 0.25),
          any(FC_WEAR),
          any(FC_COATS),
          any(FC_BEHIND),
        ]
      : [
          any(FC_ANIMALS),
          some(FC_HATS, 0.5),
          some(FC_SPECS, 0.3),
          any(FC_WEAR),
          any(FC_COATS),
          any(FC_BEHIND),
        ],
  );
}
async function fcSave(btn) {
  const code = fcNowCode();
  if (code === fcNow.was) return closeModal('user');
  if (bkSignedIn()) {
    const id = bkMyId();
    btn.disabled = true;
    const r = await bkChange('profiles', `id=eq.${id}`, { face: code || null });
    btn.disabled = false;
    if (!r.ok || !r.data?.length) return toast(r.ok ? 'That did not save.' : bkProblem(r));
    if (code) FACES[id] = code;
    else delete FACES[id];
    bkFacesKeep();
  } else {
    SOCS.profile = { ...SOCS.profile, face: code };
    socSave();
  }
  if ($('.fc-pick')) closeModal('user');
  fcRepaint();
  toast('Saved.', null, 1600);
}
