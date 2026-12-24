// The app's own everyday movements, made of its three things: tickets, stamps and two-lane roads.
//   - Saving tears a stub off the ticket. It drops into Saved, and the count there turns over.
//   - A city added to the trip sends its milestone to the Trip tab.
//   - Ticking something off presses a stamp on it.
//   - A fold opens like a panel of a road map, and an open tab has its road laid under it.
// (Sheets, messages and page changes: src/app/05-sheets.js, 03-saving.js, 16-events.js, with
// their looks in motion.css.) Rules, for anything added here:
//   - It follows the tap, never holds it up: the app has already done the thing when this starts,
//     and nothing here can be tapped or stands in the way.
//   - Under half a second, and only transform and opacity on anything bigger than a button.
//   - Nothing at all when the device asks for less motion.
const MV_EASE = 'cubic-bezier(0.2, 0.8, 0.3, 1)';

const mvPlay = (el, frames, ms, more = {}) =>
  el?.animate?.(frames, { duration: ms, easing: MV_EASE, ...more });

// Something small that lives above the page for a moment, then goes.
function mvGhost(cls, html, x, y) {
  const g = document.createElement('div');
  g.className = 'mv-ghost ' + cls;
  g.setAttribute('aria-hidden', 'true');
  g.innerHTML = html;
  g.style.left = x + 'px';
  g.style.top = y + 'px';
  document.body.appendChild(g);
  return g;
}

// A count on the tab bar turns over like a mileage counter when its stub or milestone arrives.
function mvArrive(tab) {
  mvPlay(tab.querySelector('.count'), [{ transform: 'translateY(-90%)', opacity: 0 }, {}], 220);
  mvPlay(
    tab.querySelector('.icon'),
    [{ transform: 'none' }, { transform: 'translateY(3px)' }, { transform: 'none' }],
    240,
  );
}

// From the button that was tapped to a tab: up and over, in one curve. Under a sheet, or with the
// tab bar scrolled away, it has nowhere to land, so it only drops off the ticket.
function mvSend(from, name, cls, html, wait = 0) {
  const x = from.left + from.width / 2,
    y = from.top + from.height / 2,
    tab = $(`.nav a[data-nav="${name}"]`),
    box = (tab?.querySelector('.icon') || tab)?.getBoundingClientRect(),
    lands = box && box.width && box.top < innerHeight && box.bottom > 0 && !$('.modal-backdrop'),
    g = mvGhost(cls, `<span><i>${html}</i></span>`, x, y),
    // The outer part goes across, the inner one up and down: together, a curve.
    [across, over] = [g.firstElementChild, g.querySelector('i')],
    opt = { delay: wait, fill: 'both' };
  let last;
  if (lands) {
    const dx = box.left + box.width / 2 - x,
      dy = box.top + box.height / 2 - y,
      up = Math.min(0, dy) - 26;
    mvPlay(across, [{ transform: 'none' }, { transform: `translateX(${dx}px)` }], 460, {
      ...opt,
      easing: 'cubic-bezier(0.5, 0, 0.6, 1)',
    });
    last = mvPlay(
      over,
      [
        { transform: 'rotate(0deg)', easing: 'ease-out' },
        { transform: `translateY(${dy < 0 ? up * 0.6 : -26}px) rotate(-14deg)`, offset: 0.3 },
        { transform: `translateY(${dy}px) rotate(8deg) scale(0.42)`, opacity: 1, offset: 0.96 },
        { transform: `translateY(${dy}px) rotate(8deg) scale(0.4)`, opacity: 0 },
      ],
      460,
      { ...opt, easing: 'cubic-bezier(0.45, 0, 0.7, 1)' },
    );
  } else
    last = mvPlay(
      over,
      [
        { transform: 'rotate(0deg)' },
        { transform: 'translate(-6px, -8px) rotate(-12deg)', opacity: 1, offset: 0.35 },
        { transform: 'translate(-14px, 34px) rotate(-24deg)', opacity: 0 },
      ],
      420,
      opt,
    );
  const done = () => g.remove();
  if (!last) return done();
  last.finished.then(done, done);
  if (lands) last.finished.then(() => mvArrive(tab)).catch(() => {});
}

// The words of a ticket part from its picture along the holes, then sit back.
function mvTear(card) {
  mvPlay(
    card,
    [
      { transform: 'none' },
      { transform: 'translateY(5px) rotate(1.2deg)', offset: 0.35 },
      { transform: 'none' },
    ],
    380,
  );
}

// A postmark: two rings and a tick, pressed where the finger was, fading as the ink dries.
function mvMark(box, hold = 0) {
  const g = mvGhost(
    'mv-mark',
    '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor"><circle cx="24" cy="24" r="22" stroke-width="2"/><circle cx="24" cy="24" r="17.5" stroke-width="1.2" stroke-dasharray="3 2.6"/><path d="m15 24.4 5.6 5.6 12-13M17.4 28.8l3.4 3.4L35 17.4" stroke-width="2"/></svg>',
    box.left + box.width / 2,
    box.top + box.height / 2,
  );
  const a = mvPlay(
    g.firstElementChild,
    [
      { transform: 'rotate(-20deg) scale(1.7)', opacity: 0 },
      { transform: 'rotate(-9deg) scale(0.94)', opacity: 0.9, offset: 0.3 },
      { transform: 'rotate(-9deg)', opacity: 0.85, offset: 0.5 },
      { transform: 'rotate(-9deg)', opacity: 0 },
    ],
    460 + hold,
    { fill: 'both' },
  );
  const done = () => g.remove();
  if (a) a.finished.then(done, done);
  else done();
}

// The box itself is struck: down onto the paper, a hair too far, and level.
function mvStrike(el) {
  mvPlay(
    el,
    [
      { transform: 'rotate(-16deg) scale(1.7)', opacity: 0.3 },
      { transform: 'rotate(0deg) scale(0.88)', opacity: 1, offset: 0.5 },
      { transform: 'none' },
    ],
    300,
  );
}

// What each tap did is read a moment after it, from the app itself, so no button needs a hook.
document.addEventListener(
  'click',
  (e) => {
    if (mvCalm() || !e.target.closest) return;
    const fold = e.target.closest('summary');
    if (fold && !e.target.closest('a, button, input')) return mvFold(fold.parentNode);
    const b = e.target.closest('[data-action]');
    if (!b || b.disabled) return;
    const a = b.dataset.action,
      id = b.dataset.id;
    if (a === 'save' || a === 'save-shop') {
      const has = () => (a === 'save' ? S.saved : S.shops).includes(id);
      if (has()) return;
      const box = b.getBoundingClientRect(),
        words = b.closest('.placecard')?.querySelector('.placebody');
      requestAnimationFrame(() => {
        if (!has()) return;
        mvTear(words);
        mvSend(box, 'saved', 'mv-stub', icon('heart'));
      });
    } else if (a === 'save-top5') {
      const box = b.getBoundingClientRect(),
        was = S.saved.length;
      requestAnimationFrame(() => {
        for (let i = 0; i < Math.min(3, S.saved.length - was); i++)
          mvSend(box, 'saved', 'mv-stub', icon('heart'), i * 80);
      });
    } else if (a === 'trip-toggle') {
      if (inTrip(id)) return;
      const box = b.getBoundingClientRect();
      requestAnimationFrame(() => inTrip(id) && mvSend(box, 'trip', 'mv-stone', icon('pin')));
    } else if (a === 'nu-done' && b.dataset.key !== 'skip') {
      // Done on Today: stamped, and the next ticket feeds up in its place.
      const box = b.getBoundingClientRect();
      requestAnimationFrame(() => {
        mvMark(box, 160);
        mvPlay(
          $('#nu')?.firstElementChild,
          [{ transform: 'translateY(16px)', opacity: 0 }, {}],
          300,
        );
      });
    } else if (a === 'trip-tab' || a === 'city-tab') {
      requestAnimationFrame(() => {
        const on = b.isConnected ? b : $(`.citytabs button.active`);
        if (on?.closest('.citytabs'))
          mvPlay(
            on,
            [{ backgroundSize: '0 2px, 0 2px' }, { backgroundSize: '100% 2px, 100% 2px' }],
            260,
          );
      });
    }
  },
  true,
);

// A fold opens like a panel of a paper map, hinged where its heading is.
function mvFold(d) {
  if (d.tagName !== 'DETAILS' || d.open) return;
  requestAnimationFrame(() => {
    if (!d.open) return;
    for (const x of d.children) {
      if (x.tagName === 'SUMMARY') continue;
      // A panel much taller than the screen would swing too far to be calm.
      const lean = x.offsetHeight > innerHeight ? 0 : -24;
      mvPlay(
        x,
        [
          {
            transform: `perspective(900px) translateY(-6px) rotateX(${lean}deg)`,
            transformOrigin: '50% 0',
            opacity: 0.2,
          },
          { transform: 'perspective(900px)', transformOrigin: '50% 0', opacity: 1 },
        ],
        260,
      );
    }
  });
}

// Ticked off: stamped. Some lists draw themselves again on a tick, so the box is found again.
document.addEventListener(
  'change',
  (e) => {
    const t = e.target;
    if (mvCalm() || t.type !== 'checkbox' || !t.checked || t.closest('.soc-switch')) return;
    const key = Object.entries(t.dataset)[0],
      at = t.closest('label')?.getBoundingClientRect() || t.getBoundingClientRect();
    requestAnimationFrame(() => {
      let now = t;
      if (!t.isConnected && key)
        now = $$('input[type="checkbox"]').find((x) => x.dataset[key[0]] === key[1]);
      if (!now?.checked) return;
      // The tick people see is often a drawing beside a hidden box.
      const drawn =
        getComputedStyle(now).opacity === '0'
          ? now.parentNode.querySelector('.pk-box, .rd-box') ||
            [...now.parentNode.children].find((x) => x !== now)
          : now;
      mvStrike(drawn);
      const box = (drawn || now).getBoundingClientRect();
      mvMark(box.width && box.width < 90 ? box : at);
    });
  },
  true,
);
