// Your insurer's number, typed once (src/help.js shows it). Part of the last script (TAP_FILES).

function hpInsForm(cid) {
  const x = hpIns() || {},
    back = $('.help-sheet') && cid ? 'help' : '';
  const html = `<div class="help-sheet hp-form"><h2>Your insurer</h2><p class="help-calm">For when you need a doctor. Kept on this phone only.</p><label>Name<input id="hp-name" autocomplete="off" maxlength="40" value="${esc(x.name || '')}" placeholder="e.g. Blue Cross"></label><label>24/7 phone<input id="hp-phone" type="tel" inputmode="tel" maxlength="24" value="${esc(x.phone || '')}" placeholder="On your policy card"></label><label>Policy number<input id="hp-policy" autocomplete="off" maxlength="40" value="${esc(x.policy || '')}"></label><div class="fd-actions"><button class="btn" data-action="hp-ins-save" data-id="${esc(cid)}" data-key="${back}">${icon('check')} Save</button>${x.phone ? `<button class="btn light" data-action="hp-ins-clear" data-id="${esc(cid)}" data-key="${back}">${icon('trash')} Remove</button>` : ''}</div></div>`;
  const at = $('.help-sheet');
  if (at) at.outerHTML = html;
  else showModal(html, 'Your insurer');
}
function hpInsSave(cid, back, clear) {
  const v = (id) => ($(`#${id}`)?.value || '').trim().slice(0, 40);
  const x = clear ? null : { name: v('hp-name'), phone: v('hp-phone'), policy: v('hp-policy') };
  if (x && hpTel(x.phone).replace('+', '').length < 5) {
    $('#hp-phone')?.focus();
    toast('Add the phone number from your policy');
    return;
  }
  lvSet(HP_INS, x ? JSON.stringify(x) : '');
  // Saving a number means the insurance is sorted: tick it in Ready to go.
  if (x && !S.checklist.includes('rd-insurance')) {
    S.checklist = [...S.checklist, 'rd-insurance'];
    persist();
  }
  if (back === 'help' && cid) return helpOpen(cid);
  closeModal();
  if ($('.rd-ready')) route();
  else hpRedraw();
  toast(x ? 'Saved on this phone' : 'Removed');
}
