// Keeping what you made. The plan lives in this browser's own storage, so three things could lose
// it without a word: two open tabs writing over each other, a save that fails, and a version of the
// app that does not know a place the plan names. Each is dealt with here, before anything is written.
// Saving a copy, bringing one back and the earlier copies are in src/keep.js; the whole picture is
// in docs/keeping-trips.md.
const NOTE_MAX = 8000; // two notes brought together have to fit

// ---------------------------------------------------------------- another tab wrote too
const sameData = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// base: what both tabs started from. What either added stays, what either took out goes. Something
// one took out while the other changed it stays: a change is work, and removing again is one tap.
function merge3List(base, mine, theirs, key = String) {
  if (sameData(mine, base)) return theirs;
  if (sameData(theirs, base)) return mine;
  const at = (list) => new Map(list.map((x) => [key(x), x])),
    b = at(base),
    m = at(mine),
    t = at(theirs),
    changed = (k, x) => b.has(k) && !sameData(b.get(k), x);
  return [
    ...mine
      .filter((x) => t.has(key(x)) || !b.has(key(x)) || changed(key(x), x))
      .map((x) => (t.has(key(x)) && !changed(key(x), x) ? t.get(key(x)) : x)),
    ...theirs.filter((x) => !m.has(key(x)) && (!b.has(key(x)) || changed(key(x), x))),
  ];
}
// Two notes about one place: both, unless one already says what the other does.
const noteBoth = (a = '', b = '') =>
  a.includes(b) ? a : b.includes(a) ? b : `${a}\n${b}`.slice(0, NOTE_MAX);
function merge3Map(base, mine, theirs, both = (a) => a) {
  const out = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const [b, m, t] = [base[k], mine[k], theirs[k]],
      v = sameData(m, b)
        ? t
        : sameData(t, b) || t === undefined
          ? m
          : m === undefined
            ? t
            : both(m, t);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
function merge3State(base, mine, theirs) {
  const out = {};
  for (const k of Object.keys(mine)) {
    const [b, m, t] = [base[k], mine[k], theirs[k]];
    if (Array.isArray(m))
      out[k] = merge3List(
        b || [],
        m,
        t || [],
        k === 'past' || k === 'aside' ? (p) => p.id : String,
      );
    else if (m && typeof m === 'object')
      out[k] = merge3Map(b, m, t, k === 'notes' ? noteBoth : undefined);
    else out[k] = m === b ? t : m;
  }
  return out;
}
// Takes in what another tab saved since this one last looked. True when there was something.
function stateTake() {
  let now, theirs, base;
  try {
    now = localStorage.getItem(STATE_KEY);
    if (now === null || now === stateRaw) return false;
    theirs = cleanState(JSON.parse(now));
  } catch {
    return false;
  }
  try {
    base = cleanState(JSON.parse(stateRaw));
  } catch {
    base = defaultState();
  }
  Object.assign(S, cleanState(merge3State(base, S, theirs)));
  stateRaw = now;
  // A note box open on this page still shows the old words, and typing on would save those.
  $$('textarea[data-note]').forEach((el) => {
    const note = S.notes[el.dataset.note] || '';
    if (note !== el.value) el.value = note;
  });
  return true;
}
// Drawn again only where the plan or a heart shows, and never under something half written.
function stateCame() {
  if (!stateTake()) return;
  updateCounts();
  if ($('.modal-backdrop') || hsBusy() || !/^#?\/?($|trip|saved|calendar|city)/.test(location.hash))
    return;
  const y = window.scrollY;
  route();
  window.scrollTo({ top: y, behavior: 'instant' });
}
window.addEventListener('storage', (e) => e.key === STATE_KEY && stateCame());
// A page the phone had put to sleep heard nothing meanwhile.
window.addEventListener('pageshow', (e) => e.persisted && stateCame());
document.addEventListener('visibilitychange', () => document.hidden || stateCame());

// ---------------------------------------------------------------- a save that fails
// Forecasts are fetched again by themselves, so they make room first.
const KEEP_SPARE = ['tr-wx-fc', 'tr-air-fc'];
const unsaved = new Set(); // what is only on the screen now: the bar at the top says so (bring.js)
function keepWrite(key, text) {
  try {
    if (localStorage.getItem(key) === text && !unsaved.size) return true;
    try {
      localStorage.setItem(key, text);
    } catch {
      KEEP_SPARE.forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(key, text);
    }
    if (unsaved.delete(key)) brFlag();
  } catch {
    unsaved.add(key);
    if (codeDone) brFlag();
    else toast('This could not be saved. Your browser is full or private.');
    return false;
  }
  // The day of the last real change, not of a mark about copies or a forecast.
  if (/^tr-(kept|homescreen|hear-tip|\w+-fc)$/.test(key)) return true;
  try {
    localStorage.setItem('tr-changed', new Date().toISOString());
  } catch {}
  return true;
}
// Text that can't be read is set aside before anything is written over it.
function keepBad(key, text) {
  try {
    if (text && !localStorage.getItem('tr-bad:' + key)) localStorage.setItem('tr-bad:' + key, text);
  } catch {}
}
window.addEventListener('beforeunload', (e) => unsaved.size && e.preventDefault());

// ---------------------------------------------------------------- what this version does not know
// A tab left open through an update, or a phone that kept last week's app, meets places and settings
// newer than itself; and a place can leave the guide. They are not shown, but they are not dropped:
// they stay in the plan and come back with a version that knows them.
const OLD_LISTS = ['trip', 'saved', 'visited'],
  OLD_MAPS = ['days', 'notes', 'stays'],
  isMap = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
function stateWithOld(s) {
  if (!isMap(s.old)) return s;
  const o = s.old,
    out = { ...(isMap(o.more) ? o.more : {}), ...s };
  for (const k of OLD_LISTS)
    if (Array.isArray(o[k])) out[k] = [...(Array.isArray(s[k]) ? s[k] : []), ...o[k]];
  for (const k of OLD_MAPS) if (isMap(o[k])) out[k] = { ...o[k], ...(isMap(s[k]) ? s[k] : {}) };
  return out;
}
function stateOld(s, known) {
  const old = {},
    lost = (id) =>
      typeof id === 'string' &&
      /^[a-z0-9][a-z0-9-]{1,99}$/.test(id) &&
      !validCity(id) &&
      !validPlace(id);
  for (const k of OLD_LISTS) {
    const l = Array.isArray(s[k]) ? [...new Set(s[k])].filter(lost).slice(0, 500) : [];
    if (l.length) old[k] = l;
  }
  for (const k of OLD_MAPS) {
    const l = Object.entries(isMap(s[k]) ? s[k] : {}).filter(
      ([id, v]) => lost(id) && JSON.stringify(v)?.length < 1e4,
    );
    if (l.length) old[k] = Object.fromEntries(l.slice(0, 500));
  }
  const more = Object.entries(s).filter(
    ([k, v]) =>
      /^[a-zA-Z]{1,20}$/.test(k) && !Object.hasOwn(known, k) && JSON.stringify(v)?.length < 2e4,
  );
  if (more.length) old.more = Object.fromEntries(more.slice(0, 20));
  return old;
}
