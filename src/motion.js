// Motion that belongs to Tandem Roads: moments that grow with how rare they are.
//   - Stamps land: each stamp on a profile or story is pressed onto the page as it scrolls in.
//   - The stamp lands big: the first place you log in a new country on a trip stamps the screen.
//   - Time bars grow: a story's longest stops and city times grow in as they scroll in.
//   - Numbers roll up: a story's or profile's totals count up from zero the first time you see them.
// Everything here is skipped when the device asks for less motion, and nothing runs off screen.
// One watcher looks at the page after each redraw, so pages need no hooks of their own.
const mvCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let mvIO = null,
  mvQueued = false;
// Numbers already rolled, by page and value, so a redraw of the same page doesn't roll them again.
const mvRolled = new Set();

function motionStart() {
  const app = document.getElementById('app');
  if (!app || !('IntersectionObserver' in window) || !('MutationObserver' in window)) return;
  mvIO = new IntersectionObserver(
    (es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue;
        mvIO.unobserve(e.target);
        if (e.target.classList.contains('mv-wait')) mvLand(e.target);
        else if (e.target.classList.contains('mv-bars')) e.target.classList.add('mv-grow');
        else mvRoll(e.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  new MutationObserver(() => {
    if (mvQueued) return;
    mvQueued = true;
    requestAnimationFrame(() => {
      mvQueued = false;
      mvScan(app);
    });
  }).observe(app, { childList: true, subtree: true });
  mvScan(app);
}

function mvScan(app) {
  if (mvCalm()) return;
  // Stamps, a row at a time: each waits faintly in place until it lands.
  app.querySelectorAll('.st-stamp:not(.mv-seen)').forEach((s) => {
    s.classList.add('mv-seen', 'mv-wait');
    const row = [...s.parentNode.children].filter((x) => x.classList.contains('st-stamp'));
    s.style.setProperty('--mv-i', String(row.indexOf(s) % 4));
    mvIO.observe(s);
  });
  // Time bars on a story grow from nothing when they scroll in, one after another.
  app.querySelectorAll('.st-longest:not(.mv-bars), .st-citybars:not(.mv-bars)').forEach((b) => {
    b.classList.add('mv-bars');
    mvIO.observe(b);
  });
  const page = location.hash.split('?')[0];
  app.querySelectorAll('.st-facts strong, .soc-counts strong').forEach((n) => {
    if (n.dataset.mv) return;
    const v = n.textContent.trim();
    n.dataset.mv = v;
    // Only plain whole numbers roll ("560", "1,240"); anything else stays as written.
    if (!/^\d[\d,]*$/.test(v) || v === '0') return;
    const key = page + '|' + v + '|' + n.nextElementSibling?.textContent;
    if (mvRolled.has(key)) return;
    mvRolled.add(key);
    mvIO.observe(n);
  });
}

function mvLand(s) {
  s.classList.remove('mv-wait');
  s.classList.add('mv-land');
  s.addEventListener('animationend', () => s.classList.remove('mv-land'), { once: true });
}

// Counts up to the number with a quick start and a soft finish, keeping its width so the
// line doesn't shuffle while it rolls.
function mvRoll(n) {
  const end = n.dataset.mv,
    to = Number(end.replace(/,/g, '')),
    t0 = performance.now(),
    ms = Math.min(900, 420 + to * 6);
  n.style.minWidth = n.offsetWidth + 'px';
  n.style.display = 'inline-block';
  const step = (t) => {
    if (!n.isConnected) return;
    const k = Math.min(1, (t - t0) / ms),
      v = Math.round(to * (1 - Math.pow(1 - k, 3)));
    n.textContent = k < 1 ? v.toLocaleString('en-US') : end;
    if (k < 1) requestAnimationFrame(step);
    else n.style.minWidth = n.style.display = '';
  };
  requestAnimationFrame(step);
}

// The big stamp: pressed onto the middle of the screen, then lifted away. Tapping clears it.
// With less motion asked for it simply shows and fades.
function mvBigStamp(city, date, words = `First stop in ${city?.country}`) {
  if (!city) return;
  document.querySelector('.mv-bigstamp')?.remove();
  const x = document.createElement('div');
  x.className = 'mv-bigstamp' + (mvCalm() ? ' calm' : '');
  x.setAttribute('role', 'status');
  x.innerHTML = `${stStamp(city, date, 0)}<p>${esc(words)}</p>`;
  x.addEventListener('click', () => x.remove());
  document.body.appendChild(x);
  setTimeout(() => x.isConnected && x.classList.add('away'), 2100);
  setTimeout(() => x.remove(), 2700);
  if (!mvCalm()) navigator.vibrate?.(18);
}
