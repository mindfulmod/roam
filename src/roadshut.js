// If a road closes (from src/winroads.js): what to do at the barrier, opened by a tap, so it comes
// with the later script. The region's own words are in data/winter-roads.json, `shut`.

const WR_STUCK =
  'https://www.canada.ca/en/services/policing/emergencies/preparedness/get-prepared/hazards-emergencies/winter-storms/how-prepare.html';

// A road shut for the snow: two lanes running into the white, tall snow poles, the barrier down.
function wrShut() {
  return `<svg class="wr-shut" viewBox="0 0 320 120" aria-hidden="true" focusable="false"><path class="wr-hill" d="M0 56 46 30l30 16 44-34 40 30 34-18 44 26 36-14 46 24v64H0Z"/><path class="wr-snow" d="M0 62c60-10 110-6 160-6s110-4 160 6v58H0Z"/><path class="wr-tar" d="M146 57h28l66 63H80Z"/><path class="wr-mid" d="M160 60v5M160 71v8M160 100v14"/><path class="wr-pole" d="M128 66V44M112 82V52M192 66V44M208 82V52"/><path class="wr-post" d="M74 108V78M246 108V78"/><path class="wr-bar" d="M70 88h180"/><path class="wr-stripe" d="M90 88h16M126 88h16M178 88h16M214 88h16"/><circle class="wr-lamp" cx="160" cy="88" r="7"/></svg>`;
}

function wrShutOpen(id) {
  const c = C[id],
    w = c?.winter;
  if (!w) return;
  const sos = wxAmbulance(c);
  showModal(
    `<div class="wx-sheet wr-sheet"><h2>If a road closes</h2>${wrShut()}<ol class="wx-steps">${[
      ['ban', 'Never drive past the barrier', 'Turn back to the last town'],
      [
        'eye',
        'See when it opens',
        `Or if there is another way${w.call ? `. By phone: ${w.call}` : ''}`,
      ],
      ['home', 'Stay another night', 'Tell both stays, and the airline if you have a flight'],
      [
        'car',
        'Stuck in the snow?',
        `Stay in the car. Keep the tail pipe clear${sos ? `. Call ${sos}` : ''}`,
      ],
    ]
      .map(wxStep)
      .join(
        '',
      )}</ol>${w.shut ? `<p class="wx-local">${icon('pin')}<span>${esc(w.shut.say)}</span></p>` : ''}${wrLinks(w)}<p class="pk-foot">${[
      w.shut?.src,
      ['Government of Canada', WR_STUCK],
    ]
      .filter(Boolean)
      .map(([t, u]) => external(u, `${esc(t)} ↗`))
      .join(' · ')}</p></div>`,
    'If a road closes',
  );
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="wr-shut"]');
  if (b) wrShutOpen(b.dataset.id);
});
