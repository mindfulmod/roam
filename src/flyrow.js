// Airport, step by step: the row and the button that open it. The sheet itself is in src/fly.js and
// comes with the last script.

// Ready to go: one row, opened before the first flight abroad.
function flReadyRow() {
  const c = C[S.trip[0]];
  if (!c || c.country === enHome() || gwLand() !== null) return null;
  return {
    id: 'airport',
    ico: 'plane',
    title: 'Airport steps',
    short: 'Leaving to landing, in order',
    more: `<ol class="fl-mini" aria-hidden="true">${['phone', 'bag', 'shield', 'plane', 'passport', 'home'].map((i) => `<li>${icon(i)}</li>`).join('')}</ol><button class="btn light small" data-action="fl-open" data-side="out" data-id="${c.id}">${icon('plane')} Walk me through</button>`,
  };
}

// Today: a button on the first day (landing) and on a flying travel day (leaving).
function flTodayButton(d, i) {
  const fly = d.to && /flight|plane/i.test(d.leg?.mode || '');
  // A small plane from an airstrip has no airport steps: the travel day says it all.
  const day1 = !d.to && (i === 0 || i === feLanding()?.off);
  if ((!day1 && !fly) || (d.to && tvLeg(d.city, d.to)?.kg)) return '';
  const c = d.to || d.city;
  if (day1 && (c.country === enHome() || gwLand() !== null)) return '';
  // Day 1 in the air: the airport is the one at home.
  const side = fly || d.day?.edge?.air || lmAtHome(c) ? 'out' : 'in',
    from = fly ? d.city.id : '';
  return `<button class="btn light small rd-staybtn" data-action="fl-open" data-side="${side}" data-id="${c.id}" data-from="${from}">${icon('plane')} Airport steps</button>`;
}
