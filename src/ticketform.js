// Adding a ticket and changing one: the form behind the pouch in src/tickets.js. Only a tap opens it, so
// it is part of the last script (TAP_FILES).

// The trip's own places, so a ticket for one of them knows where it is.
function tkPlaces() {
  const out = [];
  for (const d of rdDayList()) for (const p of d.items || []) if (validPlace(p.id)) out.push(p);
  return out;
}
function tkForm(id = '', from = null) {
  const t = tkList().find((x) => x.id === id),
    dates = rdDates();
  tkDraft = {
    id: t?.id || '',
    kind: t?.kind || from?.kind || 'train',
    imgs: [...(t?.imgs || [])],
    spot: t?.spot || null,
    found: [],
  };
  const day =
    t?.day ||
    from?.day ||
    (!t && dates
      ? dates.today >= dates.first && dates.today <= dates.last
        ? dates.today
        : dates.first
      : '');
  tkPut(
    `<div class="tk-sheet"><h2>${t ? 'Change ticket' : 'Add a ticket'}</h2>${t ? '' : cfButton('btn light tk-addbtn')}<form class="tk-form" autocomplete="off"><div class="tk-pics">${tkPicsHtml()}</div><div class="tk-kinds" role="group" aria-label="Kind of ticket">${tkKindsHtml()}</div><div class="field"><label for="tk-title">What is it for?</label><input id="tk-title" name="title" maxlength="120" required list="tk-places" placeholder="Train to Kyoto" value="${esc(t?.title || from?.title || '')}"><datalist id="tk-places">${tkPlaces()
      .map((p) => `<option value="${esc(p.name)}"></option>`)
      .join(
        '',
      )}</datalist></div>${tkWhereHtml(t)}<div class="tk-two"><div class="field"><label for="tk-day">Day</label><input id="tk-day" type="date" name="day" value="${esc(day)}"></div><div class="field"><label for="tk-at">Time</label><input id="tk-at" type="time" name="at" value="${esc(t?.at || from?.at || '')}"></div></div><div class="field"><label for="tk-ref">Booking number or note</label><input id="tk-ref" name="ref" maxlength="200" value="${esc(t?.ref || '')}"></div><div class="tk-acts"><button type="submit" class="btn">${t ? 'Save' : 'Keep it'}</button><button type="button" class="btn light" data-action="${t ? 'tk-show' : 'tk-pouch'}" data-id="${esc(id)}">Cancel</button>${t ? `<button type="button" class="btn text" data-action="tk-remove" data-id="${t.id}">${icon('trash')} Remove</button>` : ''}</div></form></div>`,
    t ? 'Change ticket' : 'Add a ticket',
  );
}
const tkKindsHtml = () =>
  Object.entries(TK_KINDS)
    .map(
      ([k, [label, ico]]) =>
        `<button type="button" class="tk-kind${tkDraft.kind === k ? ' on' : ''}" data-action="tk-kind" data-key="${k}" aria-pressed="${tkDraft.kind === k}">${icon(ico)}<span>${label}</span></button>`,
    )
    .join('');
const tkPicsHtml = () =>
  `${tkDraft.imgs
    .map(
      (x, i) =>
        `<span class="tk-pic">${tkImg(x, `Picture ${i + 1}`)}<button type="button" class="iconbtn" data-action="tk-unpic" data-key="${x}" aria-label="Remove picture ${i + 1}">${icon('close')}</button></span>`,
    )
    .join('')}${
    tkDraft.imgs.length < TK_IMGS
      ? `<label class="tk-pick${tkDraft.imgs.length ? ' small' : ''}">${icon('camera')}<span>${tkDraft.imgs.length ? 'Another' : 'Add a screenshot or photo'}</span><input type="file" accept="image/*" multiple class="tk-file" aria-label="Add a screenshot or photo"></label>`
      : ''
  }`;
function tkPicsDraw() {
  const box = $('.tk-pics');
  if (!box || !tkDraft) return;
  box.innerHTML = tkPicsHtml();
  tkFill(box);
}
async function tkPicked(input) {
  const draft = tkDraft,
    files = [...input.files].filter((f) => f.type.startsWith('image/'));
  input.value = '';
  if (!draft) return;
  navigator.storage?.persist?.().catch(() => {});
  let missed = 0;
  for (const f of files.slice(0, TK_IMGS - draft.imgs.length)) {
    try {
      const id = tkUid(),
        blob = await tkShrink(f);
      await tkKeep(id, blob);
      draft.imgs.push(id);
    } catch {
      missed++;
    }
  }
  if (missed) toast('That picture could not be kept on this phone.');
  if (draft === tkDraft) tkPicsDraw();
}
function tkSave(form) {
  const v = new FormData(form),
    title = tlStr(v.get('title'), 120);
  if (!tkDraft) return;
  if (!title) return toast('What is it for?');
  const place = tkPlaces().find((p) => p.name === title)?.id || '',
    was = tkList().find((x) => x.id === tkDraft.id),
    t = tkClean({
      id: tkDraft.id || tkUid(),
      title,
      kind: tkDraft.kind,
      day: String(v.get('day') || ''),
      at: String(v.get('at') || ''),
      ref: v.get('ref'),
      place,
      spot: ['train', 'flight'].includes(tkDraft.kind) ? null : tkDraft.spot,
      imgs: tkDraft.imgs,
    });
  if (!tkWrite([...tkList().filter((x) => x.id !== t.id), t])) return;
  tkDraft = null;
  tkTrain(t, was);
  tkPouch();
  tkChanged();
}
// A train ticket on a travel day also sets that day's "My train", when it has no time yet or still
// has this ticket's old one.
function tkTrain(t, was) {
  const dates = rdDates();
  if (t.kind !== 'train' || !t.day || !t.at || !dates) return;
  const d = rdDayList()[tpDays(dates.first, t.day)];
  const to = d?.to || d?.night;
  if (!to) return;
  // An evening ticket where a night ride goes is that ride.
  if (d.to && t.at >= '17:00') tvNightSet(nightKey(d.city, to), true);
  const key = tvTimeKey(t.day, d.city, to),
    now = lvGet(key);
  if (!now || (was?.day === t.day && now === was.at)) lvSet(key, t.at);
}

// ---------------------------------------------------------------- where it is
// A table or a show the guide does not know has no road to it, so no "leave by". Its address, found
// once on the map search the stay uses (one search a tap), gives it both.
const tkMoves = () => ['train', 'flight'].includes(tkDraft?.kind);
function tkWhereHtml(t) {
  const known = validPlace(t?.place);
  return `<div class="field tk-where"${tkMoves() || known ? ' hidden' : ''}><label for="tk-where">Where is it?</label><div class="tk-find"><input id="tk-where" maxlength="160" placeholder="Name or address" value="${esc(tkDraft.spot?.label || '')}"><button type="button" class="btn light" data-action="tk-find">${icon('search')} Find</button></div><div class="tk-found" role="status">${tkSpotHtml()}</div></div>`;
}
const tkSpotHtml = () =>
  tkDraft.spot
    ? `<p class="tk-spot">${icon('check')}<span>${esc(tkDraft.spot.address || tkDraft.spot.label)}</span></p>`
    : '';
async function tkFind() {
  const q = $('#tk-where')?.value.trim(),
    box = $('.tk-found'),
    draft = tkDraft;
  if (!q || !box || !draft) return;
  if (!navigator.onLine) return void (box.textContent = 'The map search needs signal.');
  const dates = rdDates(),
    day = $('#tk-day').value,
    d = dates && day ? rdDayList()[tpDays(dates.first, day)] : null,
    city = (d?.to || d?.city)?.id || S.trip[0];
  box.textContent = 'Looking…';
  let rows = null;
  try {
    rows = city ? await photonFind(q, city) : [];
  } catch {
    // Said below.
  }
  if (draft !== tkDraft || !box.isConnected) return;
  draft.found = rows || [];
  box.innerHTML = rows?.length
    ? rows
        .slice(0, 4)
        .map(
          (p, i) =>
            `<button type="button" data-action="tk-spot" data-key="${i}">${icon('pin')}<span><b>${esc(p.label)}</b><small>${esc(p.address)}</small></span></button>`,
        )
        .join('')
    : `<p>${rows ? 'Nothing found. Try the street address.' : 'The map search did not answer. Try again in a moment.'}</p>`;
}
function tkRemove(id) {
  const was = tkList();
  if (!tkWrite(was.filter((t) => t.id !== id))) return;
  tkPouch();
  tkChanged();
  toast('Ticket removed.', {
    label: 'Undo',
    run() {
      tkWrite(was);
      if ($('.tk-sheet')) tkPouch();
      tkChanged();
    },
  });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.tk-sheet [data-action^="tk-"]');
  if (!b) return;
  const { action, id, key } = b.dataset;
  if (action === 'tk-find') tkFind();
  else if (action === 'tk-spot' && tkDraft?.found[key]) {
    tkDraft.spot = tkDraft.found[key];
    $('#tk-where').value = tkDraft.spot.label;
    $('.tk-found').innerHTML = tkSpotHtml();
  } else if (action === 'tk-remove') tkRemove(id);
  else if (action === 'tk-kind' && tkDraft) {
    tkDraft.kind = key;
    $('.tk-where').hidden = tkMoves();
    $('.tk-kinds').innerHTML = tkKindsHtml();
    $(`.tk-kind[data-key="${key}"]`)?.focus();
  } else if (action === 'tk-unpic' && tkDraft) {
    tkDraft.imgs = tkDraft.imgs.filter((x) => x !== key);
    tkPicsDraw();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.matches?.('.tk-file')) tkPicked(e.target);
});
// Typing another place lets go of the one found before; Enter searches instead of saving.
document.addEventListener('input', (e) => {
  if (e.target.id !== 'tk-where' || !tkDraft) return;
  tkDraft.spot = null;
  $('.tk-found').innerHTML = '';
});
document.addEventListener('keydown', (e) => {
  if (e.target.id !== 'tk-where' || e.key !== 'Enter') return;
  e.preventDefault();
  tkFind();
});
document.addEventListener('submit', (e) => {
  if (!e.target.matches?.('.tk-form')) return;
  e.preventDefault();
  tkSave(e.target);
});
