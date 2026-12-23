// The app's icon on the home screen: offered once, in the last week before a trip or during it, on
// a phone, and never again after "Not now". Ready to go keeps a quiet row for whoever wants it later.
//   - Android: the icon opens the same browser's app, so the trip on this phone is already there.
//     Where the browser hands over its own question (beforeinstallprompt), one tap asks it.
//   - iPhone: the icon gets storage of its own and starts empty
//     (https://bugs.webkit.org/show_bug.cgi?id=181849). So the trip is copied first and pasted once
//     in the app: plan, notes, tickets with their pictures, marks and the trip log. It goes by the
//     phone's clipboard or a file, never through a server. A sign-in is not copied.
//     Worth doing early there: Safari may clear a site after seven days of use without a visit,
//     and an app on the home screen is not cleared that way.
// What opens when the icon is tapped is in src/app/15-homescreen.js.
const HS_KEY = 'tr-homescreen'; // '' | 'no' (not now) | 'added'
const HS_DAYS = 7;
const HS_PASTE_MAX = 3e6; // bytes; past this a file is the surer way
let hsCopy = null; // { blob, text, big } made ready when the sheet opens (kpPack in src/keep.js)

// Only the hosted app can be added; the single file has no icon of its own.
const hsPhone = () => !!DATA.detail && (hsIos() || /Android/.test(navigator.userAgent));

// ---------------------------------------------------------------- the offer
function hsOfferHtml(dates) {
  if (!dates || hsApp() || !hsPhone() || lvGet(HS_KEY)) return '';
  const left = tpDays(dates.today, dates.first);
  if (left > HS_DAYS || dates.today > dates.last) return '';
  return `<section class="hs-offer" aria-label="Add to your home screen"><img src="images/brand/icon-192.png" alt="" width="48" height="48"><p><b>Keep your trip one tap away</b><small>An icon that opens on what’s next.</small></p><div class="hs-acts"><button type="button" class="btn small" data-action="hs-add">Add it</button><button type="button" class="btn text small" data-action="hs-no">Not now</button></div></section>`;
}
function hsReadyRow() {
  if (hsApp() || !hsPhone() || hsOfferHtml(rdDates())) return null;
  return {
    id: 'homescreen',
    ico: 'grid',
    title: 'On your home screen',
    short: 'Opens on what’s next',
    auto: lvGet(HS_KEY) === 'added',
    more: `${hsIos() ? '<p>Safari can clear a trip you haven’t opened for a week. The icon keeps it.</p>' : ''}<button type="button" class="btn light small" data-action="hs-add">${icon('plus')} Add the icon</button>`,
  };
}
function hsSet(v) {
  lvSet(HS_KEY, v);
  if (location.hash.startsWith('#/trip')) rerenderTrip();
}
async function hsAdd() {
  if (hsIos()) return hsIosSheet();
  if (!hsAsk) return showModal(hsAndroidHtml(), 'Add to your home screen');
  const ask = hsAsk;
  hsAsk = null; // the browser lets it be asked once
  ask.prompt();
  const { outcome } = await ask.userChoice;
  hsSet(outcome === 'accepted' ? 'added' : 'no');
}
window.addEventListener('appinstalled', () => hsSet('added'));

const hsHead = `<h2 tabindex="-1">${icon('grid')} Add the icon</h2>`;
const hsAndroidHtml = () =>
  `<div class="ca-sheet hs-sheet">${hsHead}<ol class="hs-steps"><li><b>Open your browser’s menu</b></li><li><b>Tap Add to Home screen</b><span>It may say Install app.</span></li></ol><p>Your trip is already in it.</p><button type="button" class="btn" data-action="hs-done">Done</button></div>`;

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

// ---------------------------------------------------------------- in the app: bring it in
// On an iPhone's icon with no trip yet. After a first trip here, it was planned here.
const hsUsed = () =>
  S.trip.length || S.past.length || tkList().length || /"uid"/.test(lvGet(TL_KEY) || '');
function hsBringHtml() {
  if (!hsApp() || !hsIos() || lvGet(HS_KEY) || hsUsed()) return '';
  return `<section class="hs-offer hs-bring" aria-label="Bring your trip"><span class="hs-ico">${icon('route')}</span><p><b>Planned a trip in Safari?</b><small>Copy it there, then paste it here.</small></p><div class="hs-acts"><button type="button" class="btn small" data-action="hs-paste">Paste my trip</button><button type="button" class="btn light small" data-action="import">Open the file</button><button type="button" class="btn text small" data-action="hs-none">No</button></div></section>`;
}
async function hsPaste() {
  let text = '';
  try {
    text = await navigator.clipboard.readText();
  } catch {
    /* not allowed: a box to paste into by hand */
    return hsBoxOpen();
  }
  const got = kpRead(text);
  if (got) hsTake(got);
  else hsBoxOpen(text ? 'That was something else. Copy your trip in Safari first.' : '');
}
function hsBoxOpen(why = '') {
  showModal(
    `<div class="ca-sheet hs-sheet"><h2 tabindex="-1">${icon('route')} Paste your trip</h2>${why ? `<p class="ca-note">${icon('info')}<span>${esc(why)}</span></p>` : ''}<p>In Safari, open Trip, then Add the icon, then Copy my trip. Press and hold here to paste.</p><textarea class="hs-box" rows="3" aria-label="Paste your trip" autocomplete="off" spellcheck="false"></textarea></div>`,
    'Paste your trip',
  );
}
async function hsTake(got) {
  try {
    await kpTake(kpCheck(got));
  } catch (e) {
    toast(e.message);
  }
}

document.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-action^="hs-"]')?.dataset.action;
  if (a === 'hs-add') hsAdd();
  else if (a === 'hs-no') hsSet('no');
  else if (a === 'hs-done') {
    closeModal();
    hsSet('added');
  } else if (a === 'hs-copy') hsCopyTap();
  else if (a === 'hs-file') hsFileTap();
  else if (a === 'hs-paste') hsPaste();
  else if (a === 'hs-none') {
    lvSet(HS_KEY, 'no');
    route();
  }
});
document.addEventListener('input', (e) => {
  if (!e.target.matches?.('.hs-box')) return;
  const got = kpRead(e.target.value);
  if (got) hsTake(got);
  else toast('That is not a trip from this app.');
});
