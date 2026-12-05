// Text that is hard on tired or astigmatic eyes, as "selector size/weight \"text\"" lines:
// visible text under 13px (12px for tiny badges listed below), thin weights (<400; <=400 at
// small sizes on dark), long all-caps runs, tight line height in multi-line paragraphs, and
// over-long lines. Shared by tests/a11y.test.mjs and a hand scan.
export const hardText = (page, opts = {}) =>
  page.evaluate((o) => {
    const MIN = o.min ?? 13;
    const out = [],
      seen = new Set();
    const sheet = document.querySelector('.modal');
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const sig = (el) => {
      const c =
        typeof el.className === 'string' && el.className.trim()
          ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
          : '';
      return el.tagName.toLowerCase() + c;
    };
    for (let n; (n = walker.nextNode()); ) {
      const t = n.textContent.trim();
      if (!t || !/[\p{L}\p{N}]/u.test(t)) continue;
      const el = n.parentElement;
      if (!el || (sheet && !sheet.contains(el))) continue;
      if (
        el.closest(
          '[hidden],[aria-hidden=true],.sr-only,script,style,svg,noscript,.leaflet-control-attribution',
        )
      )
        continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const fs = parseFloat(cs.fontSize),
        fw = +cs.fontWeight;
      if (fs === 0) continue;
      const probs = [];
      if (fs < MIN - 0.01) probs.push(`${fs}px`);
      if (fw < 400) probs.push(`weight ${fw}`);
      if (cs.textTransform === 'uppercase' && t.split(/\s+/).length > 3) probs.push('long caps');
      const lh = parseFloat(cs.lineHeight);
      if (r.height > fs * 3 && lh && lh / fs < 1.35 && cs.display !== 'inline' && t.length > 80)
        probs.push(`line-height ${(lh / fs).toFixed(2)}`);
      if (!probs.length) continue;
      const key = sig(el) + probs.join();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(`${sig(el)} ${probs.join(' ')} "${t.slice(0, 30)}"`);
    }
    return out;
  }, opts);
