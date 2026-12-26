// Good to know: the sheet with your switches, one for each thing you could tell the group. What is
// not on this phone yet has a way to add it. What telling does is in src/tells.js.
// Part of the last script (TAP_FILES in scripts/app-files.mjs).
function gkSheet() {
  const have = gkHave(),
    add = (kind, action, ico, name, sub) =>
      have[kind]
        ? gkSwitch(kind, true)
        : `<button type="button" class="ge-row" data-action="${action}" data-id="${esc(S.trip[0] || '')}">${icon(ico)}<span><b>${name}</b><small>${sub}</small></span>${icon('plus')}</button>`;
  return `<div class="ge-sheet gk-sheet"><h2 tabindex="-1">${icon('friends')} Tell the group</h2><p class="ge-q">Days, places and menus then fit you on their phones too</p>${add('food', 'fd-edit', 'food', 'An allergy or a diet?', 'Make a food card')}${add('work', 'bz-open', 'work', 'Working on this trip?', 'Add your hours')}${have.pace ? gkSwitch('pace', true) : ''}<p class="cg-note">${icon('eyeoff')} Only the people on this trip, until it is over</p><button type="button" class="btn" data-action="close-modal">${icon('check')} Done</button></div>`;
}
document.addEventListener('click', (e) => {
  if (e.target.closest?.('[data-action="gk-open"]')) showModal(gkSheet(), 'Tell the group');
});

// One switch; on the food card and in work hours it says who it is for.
function gkSwitch(kind, sheet = false) {
  if (!geTrip() || !gkHave()[kind]) return '';
  const on = Boolean(gkMine()?.[kind]),
    [ico, name] = GK_TELL[kind];
  return `<button type="button" class="gk-tell" role="switch" aria-checked="${on}" data-action="gk-tell" data-key="${kind}">${icon(sheet ? ico : 'friends')}<span><b>${sheet ? name : 'Tell the group'}</b><small>${
    sheet
      ? esc(
          gkWords({ [kind]: gkHave()[kind] })
            .map(([, t]) => t)
            .join('. '),
        )
      : 'Only the people on this trip see it'
  }</small></span><i class="gk-knob" aria-hidden="true"></i></button>`;
}
