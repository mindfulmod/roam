// How to put the icon on the home screen, step by step (src/homescreen.js offers it). Part of the last
// script (TAP_FILES).
const HS_PASTE_MAX = 3e6; // bytes; past this a file is the surer way
let hsCopy = null; // { blob, text, big } made ready when the sheet opens (kpPack in src/keep.js)

const hsHead = `<h2 tabindex="-1">${icon('grid')} Add the icon</h2>`;
function hsAndroidHtml() {
  return `<div class="ca-sheet hs-sheet">${hsHead}<ol class="hs-steps"><li><b>Open your browser’s menu</b></li><li><b>Tap Add to Home screen</b><span>It may say Install app.</span></li></ol><p>Your trip is already in it.</p><button type="button" class="btn" data-action="hs-done">Done</button></div>`;
}

// ---------------------------------------------------------------- iPhone: copy, add, paste
function hsIosHtml() {
  const c = hsCopy,
    file = `<button type="button" class="btn${c?.big ? '' : ' text small'}" data-action="hs-file">${icon('download')} Save ${c?.big ? 'my trip' : 'it as a file instead'}</button>`;
  return `<div class="ca-sheet hs-sheet">${hsHead}<ol class="hs-steps"><li><b>${c?.big ? 'Save' : 'Copy'} your trip</b><span>The icon starts empty, so your plan and tickets come along this way.</span>${
    c?.done
      ? `<p class="hs-ok" role="status">${icon('check')} ${c.done}</p>`
      : c?.big
        ? file
        : `<button type="button" class="btn" data-action="hs-copy" ${c ? '' : 'disabled'}>${icon('list')} Copy my trip</button>${c ? file : ''}`
  }</li><li><b>Tap Share, then Add to Home Screen</b><span>Share may be under the three dots. Leave Open as Web App on.</span></li><li><b>Open the icon, tap ${c?.big || c?.file ? 'Open the file' : 'Paste my trip'}</b><span>From then on use the icon: changes here won’t follow.${bkSignedIn() ? ' Sign in there again for trips with friends.' : ''}</span></li></ol><p class="ca-fine">${icon('shield')} It holds your booking numbers and notes. Only paste it into this app.</p>${c?.done ? '<button type="button" class="btn light" data-action="hs-done">Done</button>' : ''}</div>`;
}
function hsIosDraw() {
  const at = $('.hs-sheet');
  if (at) at.outerHTML = hsIosHtml();
}
async function hsIosSheet() {
  hsCopy = null;
  showModal(hsIosHtml(), 'Add to your home screen');
  // Made ready first: Safari only lets a tap copy what is there at that moment.
  const { blob } = await kpPack(),
    big = blob.size > HS_PASTE_MAX;
  hsCopy = { blob, big, text: big ? '' : await blob.text() };
  hsIosDraw();
}
async function hsCopyTap() {
  if (!hsCopy) return;
  try {
    await navigator.clipboard.writeText(hsCopy.text);
    hsCopy.done = 'Copied';
  } catch {
    hsCopy.big = true;
    toast('Could not copy. Save it as a file instead.');
  }
  hsIosDraw();
}
async function hsFileTap() {
  const done = await kpSend(hsCopy.blob, 'Tandem-Roads-Trip.json');
  if (!done) return;
  kpSaved();
  Object.assign(hsCopy, { done, file: true });
  hsIosDraw();
}
