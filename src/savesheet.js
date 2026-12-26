// Changing what is put aside, opened from the savings card (src/saveup.js).
function suEdit() {
  const pot = S.saveup,
    cur = budgetCurrency(),
    show = (n) => (n ? Math.round(fromUSD(toUSD(n, pot.cur || cur))) : ''),
    box = (id, name, label, value, hint) =>
      `<div class="field"><label for="${id}">${label} <small>${esc(cur)}</small></label><input id="${id}" name="${name}" type="number" inputmode="decimal" min="0" step="any" value="${value}" placeholder="${esc(hint)}"></div>`;
  showModal(
    `<form class="modalcontent su-form" novalidate><h2>Your savings</h2>${box('su-have', 'have', 'Put aside or paid so far', show(pot.have), '0')}${box('su-goal', 'goal', 'Your own total, if you have one', show(pot.goal), String(Math.round(suRound(suCost().est))))}${
      S.people > 1 && !S.with
        ? `<div class="su-who" role="radiogroup" aria-label="Who it is for"><label class="chip-radio"><input type="radio" name="all" value="" ${pot.all ? '' : 'checked'}><span>${icon('solo')}My share</span></label><label class="chip-radio"><input type="radio" name="all" value="1" ${pot.all ? 'checked' : ''}><span>${icon('friends')}All ${S.people} of us</span></label></div>`
        : ''
    }<button class="btn" type="submit">${icon('check')} Save</button><p class="su-fine">${icon('eyeoff')} Kept on this device. Friends on the trip never see it.</p></form>`,
    'Your savings',
  );
}
document.addEventListener('submit', (e) => {
  if (!e.target.matches?.('.su-form')) return;
  e.preventDefault();
  const f = new FormData(e.target),
    n = (k) => Number(String(f.get(k) || '').replace(',', '.')) || 0;
  suSet({
    have: n('have'),
    goal: n('goal'),
    all: f.has('all') ? f.get('all') === '1' : S.saveup.all,
  });
  suEasy = null;
  closeModal();
  suRedraw('[data-action="su-edit"]');
});
