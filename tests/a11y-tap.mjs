// Touch targets smaller than 44px on a phone, as "tag.class[action] WxH \"name\"" lines.
// Shared by tests/a11y.test.mjs and tests/a11y-scan.mjs.
export const smallTargets = (page) =>
  page.evaluate(async () => {
    // A target counts as 44px when the four corners of a 42px square round its centre all
    // land on it (or on a part of it), so a stretched touch area counts and a neighbour on top
    // of it does not.
    const out = [],
      seen = new Set();
    const sel =
      'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[tabindex="0"],label:has(input)';
    for (const el of document.querySelectorAll(sel)) {
      if (el.matches('label:has(input) input')) continue;
      // With a sheet open, only the sheet can be touched.
      const sheet = document.querySelector('.modal');
      if (sheet && !sheet.contains(el)) continue;
      let r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el);
      if (
        cs.visibility === 'hidden' ||
        el.closest('[hidden],[aria-hidden=true],.leaflet-control-attribution')
      )
        continue;
      // Links inside a run of text are exempt.
      if (el.tagName === 'A' && cs.display === 'inline' && el.parentElement.closest('p,li'))
        continue;
      if (r.width >= 44 && r.height >= 44) continue;
      const cls =
        typeof el.className === 'string' && el.className.trim()
          ? '.' + el.className.trim().split(/\s+/).join('.')
          : '';
      const sig = el.tagName + cls + (el.dataset.action || '');
      if (seen.has(sig)) continue;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      await new Promise((ok) => requestAnimationFrame(ok));
      r = el.getBoundingClientRect();
      const cx = r.x + r.width / 2,
        cy = r.y + r.height / 2;
      // The card a title button opens counts as its touch area.
      const own = el.classList.contains('cardlink') ? el.closest('article,.minimap') || el : el;
      const lab = el.closest('label');
      const ok = [
        [-21, -21],
        [21, -21],
        [-21, 21],
        [21, 21],
      ].every(([dx, dy]) => {
        const x = Math.min(Math.max(cx + dx, 0), innerWidth - 1),
          y = Math.min(Math.max(cy + dy, 0), innerHeight - 1);
        const h = document.elementFromPoint(x, y);
        return h && (own.contains(h) || (lab && lab.contains(h)));
      });
      if (ok) continue;
      seen.add(sig);
      const name = (
        el.getAttribute('aria-label') ||
        el.textContent ||
        el.getAttribute('placeholder') ||
        ''
      )
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 30);
      out.push(
        `${el.tagName.toLowerCase()}${cls}${el.dataset.action ? '[' + el.dataset.action + ']' : ''} ${Math.round(r.width)}x${Math.round(r.height)} "${name}"`,
      );
    }
    return out;
  });
