// Drawn pictures for places with no photo (AM, Dec 2026: "no placeholders"). A place we have no
// free photo of gets a small paper-cut drawing in the skylines' style instead of a grey box: the
// orange sun, layered warm land, the subject in charcoal and, outdoors, the two-lane road. The
// scene comes from what the place is (a waterfall, hot pools, a seafood shack, a music venue...)
// and a seed from its id moves the sun and reshapes the hills, so no two drawings are twins.
// The drawing is 4:3 and fills any frame by cropping its edges, so every subject sits in the
// middle (x 80-240, y 40-200): square thumbnails and wide cards both keep it whole.
function paSeed(id) {
  let h = 2166136261;
  for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
const paR = (n) => Math.round(n * 10) / 10;
// A rolling ridge across the frame, from y `base` with bumps up to `amp` high.
function paRidge(rnd, base, amp, cls, n = 4) {
  const step = 360 / n;
  let d = `M-20 ${base}`;
  for (let i = 0; i < n; i++) {
    const x = -20 + step * i,
      peak = base - amp * (0.45 + rnd() * 0.55);
    d += ` Q${paR(x + step / 2)} ${paR(peak - amp * 0.4)} ${paR(x + step)} ${paR(base - amp * rnd() * 0.3)}`;
  }
  return `<path class="${cls}" d="${d} V240 H-20Z"/>`;
}
// Sharp peaks, for mountains behind pools and lookouts.
function paPeaks(rnd, base, cls) {
  let d = `M-20 ${base}`,
    x = -20;
  while (x < 340) {
    const w = 50 + rnd() * 40;
    d += ` L${paR(x + w / 2)} ${paR(base - 40 - rnd() * 50)} L${paR(x + w)} ${paR(base - rnd() * 12)}`;
    x += w;
  }
  return `<path class="${cls}" d="${d} V240 H-20Z"/>`;
}
const paSun = (rnd, y = 58) => {
  const x = rnd() < 0.5 ? 70 + rnd() * 40 : 210 + rnd() * 40,
    cy = paR(y + rnd() * 14);
  // In dark mode (.sk-night) the last light, a few stars and a moon stand there instead.
  let stars = '';
  for (const [sx, sy, r] of [
    [24, 30, 1.6],
    [58, 84, 1.2],
    [128, 26, 1.4],
    [160, 52, 1.1],
    [196, 22, 1.7],
    [262, 78, 1.2],
    [298, 36, 1.5],
  ])
    if (Math.abs(sx - x) > 26)
      stars += `M${sx} ${sy - 2 * r}l${r} ${r} ${r} ${r} ${-r} ${r} ${-r} ${r} ${-r} ${-r} ${-r} ${-r} ${r} ${-r}z`;
  return (
    `<path class="sk-night pa-glow" d="M-20 104Q70 92 160 102T340 98V240H-20Z"/><path class="sk-night pa-star" d="${stars}"/>` +
    `<path class="sk-night pa-moon" transform="translate(${paR(x)} ${cy}) rotate(50)" d="M0 -19A19 19 0 0 1 0 19A24 24 0 0 0 0 -19Z"/>` +
    `<g class="sk-day"><circle class="pa-sun" cx="${paR(x)}" cy="${cy}" r="22"/><path class="pa-l0" d="M${paR(x - 24)} ${paR(y + 8)}h48v3h-48zM${paR(x - 24)} ${paR(y + 15)}h48v3h-48z"/></g>`
  );
};
// The road along the bottom: charcoal with the orange centre line, as in the logo and skylines.
const paRoad = () =>
  '<path class="pa-road" d="M-20 182 Q160 172 340 182 V200 Q160 190 -20 200Z"/><path class="pa-dash" d="M-20 191.5 Q160 181.5 340 191.5"/>';
const paTree = (x, y, s = 1) =>
  `<path class="pa-front" d="M${x} ${y}c${-9 * s} 0 ${-12 * s} ${-10 * s} ${-6 * s} ${-16 * s}c${-3 * s} ${-9 * s} ${6 * s} ${-16 * s} ${6 * s} ${-16 * s}s${9 * s} ${7 * s} ${6 * s} ${16 * s}c${6 * s} ${6 * s} ${3 * s} ${16 * s} ${-6 * s} ${16 * s}z"/><rect class="pa-front" x="${x - 1}" y="${y - 2}" width="2" height="${6 * s}"/>`;
const paPalm = (x, y) =>
  `<path class="pa-front" d="M${x} ${y}q2-26 8-44l2 1q-5 18-7 43z"/><path class="pa-front" d="M${x + 9} ${y - 44}q-14-6-26 2q12-2 26 0zm0 0q12-10 26-4q-14 0-26 6zm0 0q-6 12-16 16q8-10 14-18zm0 0q10 6 14 18q-8-10-15-17z"/>`;

const PA_SCENES = {
  // Hills, trees and the road: parks, gardens and anything outdoors without a better match.
  hills: (r) =>
    paSun(r) +
    paRidge(r, 128, 46, 'pa-l1') +
    paRidge(r, 158, 36, 'pa-back', 3) +
    paTree(110, 172, 1.1) +
    paTree(128, 174, 0.8) +
    paTree(214, 170, 1.2) +
    paRoad(),
  waterfall: (r) =>
    paSun(r, 46) +
    paRidge(r, 120, 30, 'pa-l1') +
    '<path class="pa-mid" d="M70 200 V96 Q90 70 132 78 L140 86 V170 H180 V86 L188 78 Q230 70 250 96 V200Z"/>' +
    '<path class="pa-water" d="M140 86h40v84h-40z"/><path class="pa-l0" d="M146 86h3v84h-3zm11 0h4v84h-4zm12 0h3v84h-3z"/>' +
    '<ellipse class="pa-water" cx="160" cy="176" rx="58" ry="12"/><path class="pa-l0" d="M124 176h20v2h-20zm52 0h20v2h-20z"/>' +
    paTree(86, 98, 1) +
    paTree(234, 98, 1.1) +
    paTree(100, 100, 0.7) +
    '<path class="pa-back" d="M-20 186 Q160 178 340 186 V240 H-20Z"/>',
  pools: (r) =>
    paSun(r, 44) +
    paPeaks(r, 128, 'pa-l1') +
    paRidge(r, 150, 22, 'pa-back', 3) +
    '<ellipse class="pa-mid" cx="160" cy="166" rx="92" ry="22"/><ellipse class="pa-water" cx="160" cy="164" rx="80" ry="15"/>' +
    '<path class="pa-l0" d="M112 163h26v2h-26zm60 4h30v2h-30z"/>' +
    '<g class="pa-steam"><path d="M128 146c-6-8 6-12 0-22s6-12 0-20"/><path d="M160 142c-6-8 6-12 0-22s6-12 0-20"/><path d="M192 146c-6-8 6-12 0-22s6-12 0-20"/></g>' +
    paRoad(),
  lagoon: (r) =>
    paSun(r, 52) +
    paRidge(r, 126, 26, 'pa-l1') +
    '<path class="pa-water" d="M-20 140 Q160 130 340 140 V188 H-20Z"/><path class="pa-l0" d="M60 152h40v2H60zm120 8h50v2h-50zm-80 14h36v2h-36z"/>' +
    paPalm(92, 170) +
    paPalm(210, 168) +
    '<path class="pa-front" d="M126 170q2-14 0-22h2q2 8 0 22zm6 0q4-10 8-16l1 1q-4 7-7 15zm-12 0q-4-9-8-13l1-1q5 5 8 14z"/>' +
    '<path class="pa-back" d="M-20 176 Q160 166 340 176 V240 H-20Z"/>' +
    paRoad(),
  // A lookout: a ridge falling away, a railing on the edge and someone taking in the view.
  view: (r) =>
    paSun(r, 50) +
    paPeaks(r, 132, 'pa-l1') +
    paRidge(r, 160, 26, 'pa-back', 3) +
    '<path class="pa-mid" d="M-20 150 H170 Q186 152 190 170 L196 240 H-20Z"/>' +
    '<path class="pa-front" d="M112 150h60v3h-60zm2 0v-14h3v14zm20 0v-14h3v14zm20 0v-14h3v14zm-42-14h62v3h-62z"/>' +
    '<circle class="pa-acc" cx="148" cy="118" r="5"/><path class="pa-acc" d="M143 125h10l2 25h-4l-3-14-3 14h-4z"/>',
  // A cliff with a cave cut into it, a light above its door, and steps zigzagging up. No symbol of
  // any one faith: it stands for the Cave of Hira, Buddhist and Hindu caves and monasteries alike.
  cave: (r) =>
    paSun(r, 46) +
    paRidge(r, 118, 24, 'pa-l1') +
    '<path class="pa-mid" d="M40 200 V100 Q60 70 110 66 Q170 60 210 70 Q264 82 280 120 V200Z"/>' +
    '<path class="pa-front pa-lit" d="M144 132 V112 Q160 92 176 112 V132Z"/><circle class="pa-acc" cx="160" cy="88" r="5"/>' +
    '<path class="pa-l0" d="M150 132h20v4h-20zm-12 10h24v4h-24zm20 10h28v4h-28zm-26 10h26v4h-26zm22 10h34v4h-34z"/>' +
    paTree(76, 98, 0.9) +
    paRoad(),
  // A hillside of houses in mixed tints, with a painted stair down the middle.
  barrio: (r) => {
    let h = '';
    const tints = ['pa-l1', 'pa-back', 'pa-water', 'pa-mid'];
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 6; i++) {
        const x = 70 + i * 32 + row * 6,
          y = 100 + row * 26;
        if (i === 2 || i === 3) continue;
        h += `<path class="${tints[Math.floor(r() * 4)]}" d="M${x} ${y + 24}v-18l13-9 13 9v18z"/><rect class="pa-front pa-lit" x="${x + 10}" y="${y + 13}" width="6" height="8"/>`;
      }
    return (
      paSun(r, 44) +
      '<path class="pa-l1" d="M-20 120 Q160 70 340 120 V240 H-20Z"/>' +
      h +
      '<path class="pa-acc" d="M140 98h40v6h-40zm-2 12h44v6h-44zm-2 12h48v6h-48zm-2 12h52v6h-52zm-2 12h56v6h-56zm-2 12h60v6h-60z"/>' +
      paRoad()
    );
  },
  // Stage, spotlight and notes: music halls, clubs and shows.
  music: (r) =>
    paSun(r, 40) +
    paRidge(r, 140, 30, 'pa-l1') +
    '<path class="pa-mid" d="M80 182 V92 Q160 52 240 92 V182Z"/><path class="pa-front" d="M96 182 V100 Q160 70 224 100 V182Z"/>' +
    '<path class="pa-l1" d="M160 96 L132 174 H188Z" opacity=".55"/><path class="pa-acc" d="M110 174h100v8H110z"/>' +
    '<path class="pa-l0" d="M140 120v26a6 5 0 1 1-3-4v-18l22-5v22a6 5 0 1 1-3-4v-15z"/>' +
    '<path class="pa-acc" d="M196 120v18a5 4 0 1 1-3-3v-15h10v3z"/>' +
    paRoad(),
  art: (r) =>
    paSun(r, 46) +
    paRidge(r, 140, 30, 'pa-l1') +
    '<path class="pa-front" d="M128 182 L150 82 h20 L192 182 h-6 L166 96 h-12 L134 182Z"/><rect class="pa-front" x="157" y="80" width="6" height="104"/>' +
    '<rect class="pa-front" x="114" y="96" width="92" height="64" rx="2"/><rect class="pa-l0" x="120" y="102" width="80" height="52"/>' +
    '<circle class="pa-sun" cx="178" cy="118" r="8"/><path class="pa-back" d="M120 154 L146 120 L166 140 L180 128 L200 150 V154Z"/>' +
    '<path class="pa-back" d="M-20 182 Q160 176 340 182 V240 H-20Z"/>',
  // Columns under a pediment: museums, forts, old halls.
  history: (r) =>
    paSun(r, 46) +
    paRidge(r, 136, 30, 'pa-l1') +
    '<path class="pa-front" d="M98 96 L160 66 L222 96Z"/><rect class="pa-front" x="94" y="96" width="132" height="8"/>' +
    '<path class="pa-front" d="M104 108h12v62h-12zm26 0h12v62h-12zm26 0h12v62h-12zm26 0h12v62h-12zm26 0h12v62h-12z"/><rect class="pa-front" x="90" y="170" width="140" height="8"/>' +
    '<circle class="pa-acc" cx="160" cy="84" r="5"/>' +
    paRoad(),
  // A dome and a tower: temples, mosques, churches, shrines.
  spirit: (r) =>
    paSun(r, 44) +
    paRidge(r, 136, 30, 'pa-l1') +
    '<path class="pa-front" d="M116 170 V122 Q116 88 150 84 Q184 88 184 122 V170Z"/><rect class="pa-acc" x="148" y="70" width="4" height="16"/>' +
    '<path class="pa-front" d="M196 170 V84 l6-14 6 14 V170Z"/><path class="pa-l0 pa-lit" d="M142 170 v-24 q8-10 16 0 v24z"/>' +
    paTree(104, 172, 0.9) +
    paRoad(),
  shop: (r) =>
    paSun(r, 44) +
    paRidge(r, 140, 28, 'pa-l1') +
    '<rect class="pa-front" x="100" y="96" width="120" height="78"/><rect class="pa-l0 pa-lit" x="110" y="132" width="44" height="42"/><rect class="pa-l0 pa-lit" x="166" y="132" width="44" height="30"/>' +
    '<path class="pa-acc" d="M94 96 h132 l-6 20 h-120z"/><path class="pa-l0" d="M112 96h12l-1 20h-12zm24 0h12l-1 20h-12zm24 0h12v20h-12zm24 0h12l1 20h-12zm24 0h12l1 20h-12z"/>' +
    paRoad(),
  tech: (r) =>
    paSun(r, 44) +
    paRidge(r, 140, 28, 'pa-l1') +
    '<path class="pa-front" d="M150 178 L156 70 h8 L170 178Z"/><circle class="pa-acc" cx="160" cy="104" r="12"/><rect class="pa-front" x="120" y="128" width="80" height="50"/>' +
    '<path class="pa-l0 pa-lit" d="M128 138h14v8h-14zm22 0h14v8h-14zm22 0h14v8h-14zm-44 16h14v8h-14zm44 0h14v8h-14z"/>' +
    paRoad(),
  // Food: a table top with the orange stripe of the road, and the dish of the day on it.
  plate: () =>
    '<ellipse class="pa-front" cx="160" cy="138" rx="72" ry="30"/><ellipse class="pa-l0" cx="160" cy="134" rx="62" ry="24"/><ellipse class="pa-back" cx="160" cy="132" rx="38" ry="13"/>' +
    '<circle class="pa-acc" cx="148" cy="128" r="7"/><circle class="pa-mid" cx="168" cy="132" r="6"/><circle class="pa-water" cx="160" cy="124" r="5"/>' +
    '<path class="pa-front" d="M76 104h3v30h-3zm-5 0h2v12h-2zm10 0h2v12h-2zM240 102q8 4 6 34h-3z"/>',
  bowl: () =>
    '<g class="pa-steam"><path d="M140 96c-6-8 6-12 0-22s6-12 0-20"/><path d="M160 92c-6-8 6-12 0-22s6-12 0-20"/><path d="M180 96c-6-8 6-12 0-22s6-12 0-20"/></g>' +
    '<path class="pa-front" d="M98 116 H222 Q218 168 160 170 Q102 168 98 116Z"/><ellipse class="pa-back" cx="160" cy="116" rx="62" ry="10"/><path class="pa-acc" d="M104 130h112l-2 6h-108z"/>' +
    '<path class="pa-front" d="M196 116 L236 70 l3 2 -36 44z"/><path class="pa-front" d="M190 116 L226 66 l3 2 -32 48z"/>',
  cup: () =>
    '<g class="pa-steam"><path d="M150 96c-6-8 6-12 0-22s6-12 0-20"/><path d="M170 96c-6-8 6-12 0-22s6-12 0-20"/></g>' +
    '<ellipse class="pa-l0" cx="160" cy="156" rx="52" ry="10"/><path class="pa-front" d="M128 104 H192 V138 Q192 156 160 156 Q128 156 128 138Z"/><path class="pa-front" d="M192 112 q18 0 18 14 t-18 14 v-6 q11 0 11-8 t-11-8z"/>' +
    '<ellipse class="pa-mid" cx="160" cy="104" rx="32" ry="6"/><rect class="pa-acc" x="128" y="118" width="64" height="5"/>' +
    '<path class="pa-mid" d="M82 150 l14-8 14 8 -14 8z M88 136 l14-8 14 8 -14 8z M216 150 l14-8 14 8 -14 8z"/>',
  fruit: () =>
    '<path class="pa-l0" d="M134 76 H186 L180 164 H140Z"/><path class="pa-acc" d="M137 104 H183 L180 164 H140Z"/><path class="pa-outline" d="M134 76 H186 L180 164 H140Z"/>' +
    '<path class="pa-front" d="M166 76 L180 44 l3 1 -13 31z"/><ellipse class="pa-l1" cx="160" cy="78" rx="26" ry="4"/>' +
    '<circle class="pa-sun" cx="96" cy="150" r="16"/><circle class="pa-back" cx="114" cy="158" r="12"/><path class="pa-front" d="M96 134 q4-8 10-8 q-4 6-10 8z"/>' +
    '<path class="pa-mid" d="M206 162 q30-4 42-30 q-10 34-42 30z"/><circle class="pa-water" cx="228" cy="164" r="8"/>',
  crab: () =>
    '<ellipse class="pa-front" cx="160" cy="140" rx="76" ry="28"/><ellipse class="pa-l0" cx="160" cy="136" rx="66" ry="22"/>' +
    '<ellipse class="pa-acc" cx="160" cy="130" rx="30" ry="18"/><path class="pa-acc" d="M132 124 q-14-8-14-24 q8 4 10 10 q2-8 8-10 q-4 10 0 22z M188 124 q14-8 14-24 q-8 4-10 10 q-2-8-8-10 q4 10 0 22z"/>' +
    '<path class="pa-acc" d="M132 138 l-18 6 1 3 19-5z m0 6 l-14 10 2 2 14-9z M188 138 l18 6 -1 3 -19-5z m0 6 l14 10 -2 2 -14-9z"/>' +
    '<circle class="pa-front" cx="152" cy="118" r="2.5"/><circle class="pa-front" cx="168" cy="118" r="2.5"/>' +
    '<path class="pa-water" d="M226 102 q10-16 20 0 q-10 6-20 0z"/>',
};
// Food scenes sit on a table with a window and a far hill behind, so they still feel placed.
const PA_TABLE = (r) =>
  paSun(r, 46) +
  paRidge(r, 110, 24, 'pa-l1', 3) +
  '<path class="pa-mid" d="M-20 150 H340 V240 H-20Z"/><path class="pa-back" d="M-20 150 H340 V156 H-20Z"/>' +
  '<path class="pa-dash" d="M-20 198 H340"/>';
const PA_FOOD = new Set(['plate', 'bowl', 'cup', 'fruit', 'crab']);

function placeArtScene(x) {
  const t = `${x.name} ${x.summary || ''} ${x.cuisine || ''} ${x.wiki || ''}`.toLowerCase(),
    types = x.experienceTypes || [],
    has = (k) => types.includes(k);
  if (x.kind === 'eat' || (has('Food') && !has('Nature') && x.kind !== 'shop')) {
    if (/crab|seafood|fish|oyster|lobster|shrimp|prawn|sushi|ceviche/.test(t)) return 'crab';
    if (/fruit|juice|shake|smoothie|ice cream|gelato|acai/.test(t)) return 'fruit';
    if (/coffee|caf[eé]|chocolat|tea\b|tea room|teahouse|bakery|pastr|cake|dessert/.test(t))
      return 'cup';
    if (/noodle|ramen|pho|soup|curry|rice|dumpling|bowl|stew|hot ?pot|laksa/.test(t)) return 'bowl';
    return 'plate';
  }
  if (/waterfall|falls\b|cascad|cunca|cachoeira|chorro/.test(t)) return 'waterfall';
  if (/hot spring|thermal|termy|mud|bath|onsen|spa\b|pools?\b|hammam/.test(t)) return 'pools';
  if (/cave|cliff|monaster|hermit/.test(t) && has('Spiritual')) return 'cave';
  if (/lagoon|lake|lagoa|cenote|beach|bay\b|swim/.test(t)) return 'lagoon';
  if (/barrio|stair|painted|neighbourhood|neighborhood|quarter|village/.test(t)) return 'barrio';
  if (has('Art') || /gallery|\bart\b|\barts\b/.test(t)) return 'art';
  if (/music|salsa|jazz|club|concert|theat|cinema|show|dance/.test(t) || has('Entertainment'))
    return 'music';
  if (has('Viewpoint') || /lookout|viewpoint|mirador|summit|peak/.test(t)) return 'view';
  if (has('Spiritual')) return 'spirit';
  if (has('Shopping') || x.kind === 'shop') return 'shop';
  if (has('Technology')) return 'tech';
  if (has('History') || has('Architecture')) return 'history';
  return 'hills';
}
function placeArt(x, cls = '') {
  const kind = placeArtScene(x),
    r = paSeed(x.id || x.name),
    body = (PA_FOOD.has(kind) ? PA_TABLE(r) : '') + PA_SCENES[kind](r);
  return `<div class="nophoto pa${cls ? ' ' + cls : ''}" role="img" aria-label="A drawing of ${esc(x.name)}"><svg viewBox="0 0 320 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect class="pa-sky" width="320" height="240"/>${body}</svg></div>`;
}
