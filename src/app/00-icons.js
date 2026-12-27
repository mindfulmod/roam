// The app's own icons, drawn the way the logo is: every line is a two-lane road, a band split
// down the middle by a thin gap, with one lane or mark in the accent colour. On a 24 grid:
//   d  the main band (current colour)      a  an accent band (--icon-acc, orange by default)
//   n  a band without the gap              f  accent dots    m  solid shapes in the main colour
// The gaps are masks (iconMasks), cut once for each icon, so they show whatever sits behind.
const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const ICONS = {
  arrow: { d: 'M4 12h14.5M13 6.5l5.5 5.5-5.5 5.5' },
  left: { d: 'M20 12H5.5M11 6.5 5.5 12l5.5 5.5' },
  up: { d: 'm5.5 15.5 6.5-6.5 6.5 6.5' },
  down: { d: 'm5.5 8.5 6.5 6.5 6.5-6.5' },
  check: { d: 'm4 12.5 5.2 5.2L20 7' },
  plus: { d: 'M12 4v16M4 12h16' },
  minus: { d: 'M4 12h16' },
  close: { d: 'm5.5 5.5 13 13M18.5 5.5l-13 13' },
  more: { f: ring(5, 12, 2.1) + ring(12, 12, 2.1) + ring(19, 12, 2.1) },
  pin: { d: 'M19 9.8c0 5.6-7 11.2-7 11.2s-7-5.6-7-11.2a7 7 0 0 1 14 0Z', f: ring(12, 9.8, 2.3) },
  heart: { d: 'M12 20.2 4.2 12.6a4.9 4.9 0 0 1 6.9-6.9l.9.9.9-.9a4.9 4.9 0 0 1 6.9 6.9Z' },
  info: { d: ring(12, 12, 9), n: 'M12 11v6', f: ring(12, 7.3, 1.6) },
  pencil: { d: 'M4 20v-4.2L15.6 4.2l4.2 4.2L8.2 20Z', a: 'M13 6.8l4.2 4.2' },
  solo: { d: 'M5.5 21a6.5 6.5 0 0 1 13 0' + ring(12, 8.2, 3.6), a: 'M19.2 3.2v3.6M17.4 5h3.6' },
  // A grown-up and a little one, side by side.
  kids: {
    d: 'M2.5 21a5.5 5.5 0 0 1 11 0' + ring(8, 7.5, 3.3),
    a: 'M14.6 21a3.4 3.4 0 0 1 6.8 0' + ring(18, 13.4, 2.2),
  },
  // A pram, a bottle and a cot, for the smallest traveller (src/baby.js).
  pram: {
    d: 'M4 10.5h15a7.5 7.5 0 0 1-15 0Z' + ring(7.5, 20, 1.6) + ring(15.5, 20, 1.6),
    a: 'M11.5 10.5V3a7.5 7.5 0 0 1 7.5 7.5M4 10.5 2.5 6',
  },
  bottle: {
    d: 'M8 9h8v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2ZM9.5 9V6.5h5V9',
    a: 'M8 15h4.5M12 6.5V3',
  },
  cot: { d: 'M3.5 5v15.5M20.5 5v15.5M3.5 9h17M3.5 17h17', a: 'M8 9v8M12 9v8M16 9v8' },
  friends: {
    d: 'M2.5 21a5.5 5.5 0 0 1 11 0' + ring(8, 8.5, 3.2),
    a: 'M14.5 15.8A5.5 5.5 0 0 1 21.5 21' + ring(16, 8.5, 3.2),
  },
  // Why a sight ranks (rankWhy in 11-ranking.js): an old gateway, and a milestone with a flag on it.
  arch: { d: 'M3.5 21V6.5h17V21M8 21v-6a4 4 0 0 1 8 0v6', a: 'M2.5 3.8h19' },
  waypost: { d: 'M6 21v-7a5 5 0 0 1 10 0v7M3.5 21h15', a: 'M11 9V3h8.5l-2.4 2.3 2.4 2.3H11' },
  camera: {
    d: 'M3 8.5a2 2 0 0 1 2-2h2.6L9.2 4h5.6l1.6 2.5H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
    a: ring(12, 13.2, 3.3),
  },
  postcard: { d: 'M3 5.5h18v13H3Z', a: 'M15 8.8h2.8v3.4H15Z', n: 'M6.3 10h5M6.3 14h7.5' },
  map: {
    d: 'M3 6.2 9 3.5l6 2.7 6-2.7v14.3L15 20.5l-6-2.7-6 2.7Z',
    a: 'M6.6 14.8c1.6-2.6 3.4-2.6 5-.9s3.4 1.6 5.4-2.3',
  },
  compass: { d: 'M3 12.5h18M5.5 21 11 12.5M18.5 21 13 12.5', a: 'M7.5 12.5a4.5 4.5 0 0 1 9 0' },
  route: {
    d: 'M4.5 21c0-5 5-6 7.5-8.5S14.3 7 11.5 3',
    a: 'M10.5 21c0-5 5-6 7.5-8.5S20.3 7 17.5 3',
  },
  sun: {
    a: ring(12, 12, 4.2),
    d: 'M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6',
  },
  search: { d: ring(10.5, 10.5, 6.5) + 'M20.5 20.5l-5-5' },
  list: {
    d: 'M9.5 6h11M9.5 12h11M9.5 18h11',
    f: ring(4.2, 6, 1.7) + ring(4.2, 12, 1.7) + ring(4.2, 18, 1.7),
  },
  external: { d: 'M10.5 4.5H4.5v15h15v-6', a: 'M14 4h6v6M20 4l-8 8' },
  star: { d: 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z' },
  ripple: {
    f: ring(8.5, 15.5, 2.2),
    d: 'M8.5 9a6.5 6.5 0 0 1 6.5 6.5',
    a: 'M8.5 3.5a12 12 0 0 1 12 12',
  },
  link: {
    d: 'M10 14a4.5 4.5 0 0 0 6.4 0l2.6-2.6a4.5 4.5 0 0 0-6.4-6.4l-1 1',
    a: 'M14 10a4.5 4.5 0 0 0-6.4 0L5 12.6a4.5 4.5 0 0 0 6.4 6.4l1-1',
  },
  // A phone that holds the trip: kept for no signal.
  kept: {
    d: 'M7.5 2.8h9a1.7 1.7 0 0 1 1.7 1.7v15a1.7 1.7 0 0 1-1.7 1.7h-9a1.7 1.7 0 0 1-1.7-1.7v-15a1.7 1.7 0 0 1 1.7-1.7Z',
    a: 'm9 12.2 2.2 2.2 4-4.4',
  },
  download: { d: 'M4 15.5v4.5h16v-4.5', a: 'M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5' },
  upload: { d: 'M4 15.5v4.5h16v-4.5', a: 'M12 15V4M7.5 8.5 12 4l4.5 4.5' },
  share: { d: 'M7 11H4.5v9.5h15V11H17', a: 'M12 15V3.5M7.5 8 12 3.5 16.5 8' },
  wallet: { d: 'M3.5 7.5h17V20h-17Z', a: 'M3.5 7.5 15 4v3.5', f: ring(16, 13.8, 1.7) },
  locate: {
    d: ring(12, 12, 6.8) + 'M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22',
    f: ring(12, 12, 2.4),
  },
  sliders: { d: 'M4 7h16M4 17h16', f: ring(9, 7, 2.9) + ring(15, 17, 2.9) },
  eye: {
    d: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z',
    f: ring(12, 12, 2.8),
  },
  eyeoff: {
    d: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z',
    a: 'M4 4l16 16',
  },
  chat: {
    d: 'M4 4.5h16V16h-8.5L7 20v-4H4Z',
    f: ring(8.5, 10.3, 1.4) + ring(12, 10.3, 1.4) + ring(15.5, 10.3, 1.4),
  },
  sound: {
    d: 'M3.5 9.3h4L13 5v14l-5.5-4.3h-4Z',
    a: 'M16 9.2a4 4 0 0 1 0 5.6M18.6 6.6a7.6 7.6 0 0 1 0 10.8',
  },
  stop: { d: 'M5.5 5.5h13v13h-13Z' },
  clock: { d: ring(12, 12, 9), a: 'M12 7v5.2l3.4 2.2' },
  trash: { d: 'M3.5 6.5h17M6 6.5l1 13.5h10l1-13.5', a: 'M9 6.5V3.5h6v3' },
  shuffle: {
    d: 'M3 7h4l10 10h3.5M3 17h4l2.8-2.8M14.2 9.8 17 7h3.5',
    a: 'M18 4.5 20.5 7 18 9.5M18 14.5l2.5 2.5-2.5 2.5',
  },
  calendar: { d: 'M4 5.5h16V20H4ZM4 10.5h16M8.5 3v4.5M15.5 3v4.5', f: ring(15.5, 15.3, 2) },
  book: {
    d: 'M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Zm0 0V20',
  },
  film: {
    d: 'M3 5h18v14H3Z',
    a: 'M10 9.2v5.6l4.6-2.8Z',
  },
  music: {
    d: 'M9 17.5V5l10.5-2v12.5',
    f: ring(6.6, 17.8, 2.6) + ring(17.1, 15.8, 2.6),
  },
  train: {
    d: 'M6.5 3.5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2ZM4.5 10.5h15M7.5 21l2-3.5M16.5 21l-2-3.5',
    f: ring(8.3, 14, 1.3) + ring(15.7, 14, 1.3),
  },
  // A Ferris wheel ("wheel" is the wheelchair).
  fair: {
    d: ring(12, 10, 7.5) + 'M12 10 7.5 21.5M12 10l4.5 11.5M5 21.5h14',
    a: 'M4.5 10h15M12 2.5V10M6.7 4.7 12 10l5.3-5.3',
    f: ring(12, 10, 1.7),
  },
  // A chairlift chair on its cable.
  ski: { d: 'M12 6.5V12M5 12v5.5h14V12M5 21.5h14', a: 'M3 8.5 21 3.5' },
  // A present, its ribbon tied on top.
  gift: {
    d: 'M4 9.5h16v3.5H4ZM5.5 13h13v7.5h-13Z',
    a: 'M12 9.5v11M12 9.5c-1.5-4.5-5.5-5-5.5-2.6 0 1.8 2.6 2.6 5.5 2.6ZM12 9.5c1.5-4.5 5.5-5 5.5-2.6 0 1.8-2.6 2.6-5.5 2.6Z',
  },
  // Two rings, one laid over the other.
  rings: { d: ring(8.8, 14.5, 5.6), a: ring(15.4, 14.5, 5.6) + 'M13.2 5.5h4.4l-2.2 3.2Z' },
  work: { d: 'M3 8h18v12H3Z', a: 'M8.5 8V4.5h7V8', f: ring(12, 14, 1.9) },
  bag: { d: 'M4.5 8h15l-1 12.5h-13Z', a: 'M8.5 8V6.5a3.5 3.5 0 0 1 7 0V8' },
  home: { d: 'M3.5 11.5 12 4l8.5 7.5M5.5 10v10.5h13V10', a: 'M10 20.5V15h4v5.5' },
  key: { d: ring(7.5, 12, 4) + 'M11.5 12h9.5', a: 'M17 12v3.5M20.5 12v2.5' },
  ticket: {
    d: 'M3 6.5h18v3.6a2 2 0 0 0 0 3.8v3.6H3v-3.6a2 2 0 0 0 0-3.8Z',
    a: 'M14.5 9v1.6M14.5 13.4V15M7 12h4',
  },
  receipt: {
    d: 'M5.5 3h13v18l-2.2-1.6-2.2 1.6-2.1-1.6-2.1 1.6-2.2-1.6-2.2 1.6Z',
    a: 'M9 8.5h6M9 12.5h6',
  },
  globe: {
    d: ring(12, 12, 9) + 'M3 12h18',
    a: 'M12 3c4.5 4.8 4.5 13.2 0 18-4.5-4.8-4.5-13.2 0-18',
  },
  food: { d: 'M7 3v5.5a2.2 2.2 0 0 0 4.4 0V3M9.2 10.7V21', a: 'M18 21V3c-2.8 2-3.7 5.3-3.7 9H18' },
  print: { d: 'M6.5 17H3.5V9h17v8h-3M7 9V3.5h10V9', a: 'M7 13.5h10V21H7Z' },
  expand: { d: 'M14 4h6v6M10 20H4v-6', a: 'M20 4l-6.5 6.5M4 20l6.5-6.5' },
  zoomin: { d: ring(10.5, 10.5, 6.5) + 'M20.5 20.5l-5-5', a: 'M10.5 7.8v5.4M7.8 10.5h5.4' },
  zoomout: { d: ring(10.5, 10.5, 6.5) + 'M20.5 20.5l-5-5', a: 'M7.8 10.5h5.4' },
  // A fork in the road, one way taken: This or that.
  fork: { d: 'M12 21.5V13L5 3.5', a: 'M12 13l7-9.5' },
  grid: { d: 'M3.5 3.5h7v7h-7ZM13.5 13.5h7v7h-7Z', a: 'M13.5 3.5h7v7h-7ZM3.5 13.5h7v7h-7Z' },
  moon: { d: 'M20.5 14A8.5 8.5 0 1 1 10 3.5a6.5 6.5 0 0 0 10.5 10.5Z' },
  shield: {
    d: 'M12 3 4.5 6v6c0 4.5 3.2 7.6 7.5 9 4.3-1.4 7.5-4.5 7.5-9V6Z',
    a: 'm8.5 12 2.5 2.5 4.5-5',
  },
  drop: {
    d: 'M12 3.5s-6.5 7-6.5 11a6.5 6.5 0 0 0 13 0c0-4-6.5-11-6.5-11Z',
    a: 'M8.8 14.8a3.2 3.2 0 0 0 3.2 3.2',
  },
  cup: {
    d: 'M4 9.5h12.5V14a5.5 5.5 0 0 1-5.5 5.5H9.5A5.5 5.5 0 0 1 4 14Z',
    a: 'M16.5 11h1.3a2.6 2.6 0 0 1 0 5.2h-1.6M8.5 3.5v3M12.5 3.5v3',
  },
  // A drink here (src/drink.js): a wine glass.
  glass: { d: 'M7 3.5h10l-.4 4.8a4.6 4.6 0 0 1-9.2 0ZM12 13v7.5M8.5 20.5h7', a: 'M7.4 7h9.2' },
  // Flying a drone (src/drone.js): a body with four rotors.
  drone: {
    d: 'M9.5 9.5h5v5h-5ZM9.5 9.5 7.5 7.5M14.5 9.5l2-2M9.5 14.5l-2 2M14.5 14.5l2 2',
    a: ring(6, 6, 2.8) + ring(18, 6, 2.8) + ring(6, 18, 2.8) + ring(18, 18, 2.8),
  },
  // Smoking and vapes (src/smoke.js): a cigarette with a wisp.
  smoke: {
    d: 'M3.5 15.5h14v3.5h-14Z',
    a: 'M17.5 15.5h3v3.5h-3M18 12.5c-1.6-1.4.8-2.8-.6-4.4M15 12.5c-1.2-1 .6-2-.4-3',
  },
  // If there's a strike (src/strike.js): a megaphone.
  megaphone: { d: 'M4 10v4h3l9 5V5L7 10Z', a: 'M19 9a4 4 0 0 1 0 6M7 14l1.5 5H11l-1-4.4' },
  cloud: {
    d: 'M7.2 18.5a4.3 4.3 0 0 1-.7-8.55 5.8 5.8 0 0 1 11.1-1.2 4.9 4.9 0 0 1 .3 9.75Z',
    a: 'M9.6 14.6a2.6 2.6 0 0 1 2.6-2.6',
  },
  storm: {
    d: 'M7.2 15.5a4.3 4.3 0 0 1-.7-8.55 5.8 5.8 0 0 1 11.1-1.2 4.9 4.9 0 0 1 .3 9.75',
    a: 'M13 12.5l-2.6 4.3h3.4l-2.6 4.7',
  },
  snow: {
    d: 'M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5',
    a: 'M9.3 4.2 12 6.6l2.7-2.4M9.3 19.8 12 17.4l2.7 2.4',
  },
  umbrella: {
    d: 'M3 12.5a9 9 0 0 1 18 0Z',
    a: 'M12 12.5v6a2.2 2.2 0 0 1-4.4 0M12 2v1.5',
  },
  walk: {
    d: 'M10.5 21 12.8 14l-2.5-3.5 1-4.5 3.2 3 3 1.2M12.8 14l3.2 7',
    a: 'M11.3 6 7.5 8.5v3.8',
    f: ring(13.2, 3.6, 1.9),
  },
  plug: { d: 'M6.5 8h11v4a5.5 5.5 0 0 1-11 0ZM12 17.5V21', a: 'M9.5 3.5V8M14.5 3.5V8' },
  paw: {
    d: 'M12 12.5c-3 0-5.5 3.5-5.5 5.5 0 1.6 1.4 2.5 3 2 1-.3 1.6-.6 2.5-.6s1.5.3 2.5.6c1.6.5 3-.4 3-2 0-2-2.5-5.5-5.5-5.5Z',
    f: ring(5.5, 10.5, 1.9) + ring(9.3, 6, 1.9) + ring(14.7, 6, 1.9) + ring(18.5, 10.5, 1.9),
  },
  health: { d: 'M9 3.5h6V9h5.5v6H15v5.5H9V15H3.5V9H9Z', a: 'M9.5 12h1.5l1-2 1.5 4 1-2h1' },
  // Feeling unwell (src/help.js): a thermometer, a tummy, lungs, a rash, an ambulance.
  thermo: { d: 'M10 4.8a2 2 0 0 1 4 0v8.9a4 4 0 1 1-4 0Z', a: 'M12 8.5v7', f: ring(12, 17, 1.5) },
  tummy: {
    d: 'M8.5 3.5V7c0 1.6-1.2 2.2-2.6 3.4C4.6 11.6 4 13.2 4 15c0 3.4 2.8 5.5 6.2 5.5 4.8 0 9.3-3.4 9.3-8.6 0-3-1.9-5-4.3-5-1.9 0-3 1.2-3.5 2.6',
    a: 'M8 15.6c1.4 1 3.4 1 4.8-.2',
  },
  lungs: {
    d: 'M10 9C8.2 6.5 4.2 7.2 4 12.6c-.2 4.4.6 6.9 3.2 6.9 2.2 0 2.8-1.5 2.8-4.4ZM14 9c1.8-2.5 5.8-1.8 6 3.6.2 4.4-.6 6.9-3.2 6.9-2.2 0-2.8-1.5-2.8-4.4Z',
    a: 'M12 3.5v7',
  },
  rash: {
    d: ring(12, 12, 8.8),
    f: ring(9, 9.6, 1.4) + ring(14.6, 9.2, 1.4) + ring(10.2, 15, 1.4) + ring(15.2, 14.4, 1.4),
  },
  ambulance: {
    d: 'M2.5 6.5h11.5v10.5H2.5ZM14 10h3.8l3.7 3.8v3.2H14',
    a: 'M8.2 8.8v5.4M5.5 11.5h5.4',
    f: ring(6.5, 18.6, 1.7) + ring(17.3, 18.6, 1.7),
  },
  coin: {
    d: ring(12, 12, 9),
    a: 'M14.6 9.2c-.5-1-1.5-1.6-2.6-1.6-1.5 0-2.6.8-2.6 2 0 2.8 5.2 1.5 5.2 4.4 0 1.2-1.1 2.2-2.6 2.2-1.2 0-2.3-.6-2.8-1.6M12 5.8v1.8M12 16.2V18',
  },
  sign: { d: 'M12 21v-9.5M4 4h12l3.5 3.2L16 10.5H4Z', a: 'M7 7.2h6.5' },
  shirt: { d: 'M8.5 3.5 3.5 6l1.8 4 2.2-1v11.5h9V9l2.2 1 1.8-4-5-2.5a3.5 3.5 0 0 1-7 0Z' },
  plane: {
    d: 'M12 2.5c1 0 1.6 1 1.6 2.4v4.6l7.4 4.3v2l-7.4-2.2v4.3l2.2 1.7v1.6l-3.8-.9-3.8.9v-1.6l2.2-1.7v-4.3L3 15.8v-2l7.4-4.3V4.9c0-1.4.6-2.4 1.6-2.4Z',
  },
  bus: {
    d: 'M5.5 3.5h13A1.5 1.5 0 0 1 20 5v12.5H4V5a1.5 1.5 0 0 1 1.5-1.5ZM4 11h16M6.5 17.5V21M17.5 17.5V21',
    a: 'M7.5 7h9',
    f: ring(8, 14.3, 1.2) + ring(16, 14.3, 1.2),
  },
  taxi: {
    d: 'M3.5 17.5v-4l2-5h13l2 5v4ZM3.5 13.5h17',
    a: 'M9.5 8.5V5.5h5v3',
    f: ring(7.5, 20, 1.6) + ring(16.5, 20, 1.6),
  },
  ship: {
    d: 'M3 14h18l-2.5 5.5h-13ZM6 14V9.5h12V14',
    a: 'M12 9.5V4.5h4.5',
  },
  card: { d: 'M3 6h18v12.5H3Z', a: 'M3 10.2h18', f: ring(16.8, 14.6, 1.5) },
  camper: {
    d: 'M3 17.5v-11h11.5V10h3.8l2.7 4v3.5ZM14.5 10v7.5',
    a: 'M6 10.3h5',
    f: ring(7.3, 19, 1.9) + ring(17, 19, 1.9),
  },
  car: {
    d: 'M3.5 16.5v-4l2-5h13l2 5v4ZM3.5 12.5h17',
    f: ring(7.5, 19.3, 1.9) + ring(16.5, 19.3, 1.9),
  },
  phone: {
    d: 'M5 3.5h3.8l1.7 4.5-2.4 1.6a11 11 0 0 0 6.3 6.3l1.6-2.4 4.5 1.7v3.8a2 2 0 0 1-2 2A16 16 0 0 1 3 5.5a2 2 0 0 1 2-2Z',
  },
  passport: { d: 'M5.5 3h13v18h-13Z' + ring(12, 10.5, 3.6), a: 'M9 17h6' },
  // Manners (src/manners.js): the things the do and don't tiles are about.
  shoe: {
    d: 'M3 18.5h18v-2.4c0-1.2-.9-2.2-2.1-2.4L14.2 13 11 8H5.5L3 9.6Z',
    a: 'M8.4 10.6l-1.7 1.6M11 12.6l-1.7 1.6',
  },
  torii: { a: 'M2.5 5.2c3.6 1.3 15.4 1.3 19 0', d: 'M4.5 9.6h15M7 6.5V21M17 6.5V21' },
  temple: {
    d: 'M2.5 11c3.4-.8 7-3.4 9.5-7 2.5 3.6 6.1 6.2 9.5 7M5.5 21v-8.2M18.5 21v-8.2M3 21h18',
    a: 'M10 21v-5.2h4V21',
  },
  dome: { d: 'M4.5 21v-8.5h15V21M3 21h18M6.3 12.5a5.7 5.7 0 0 1 11.4 0', a: 'M12 6.8V2.5' },
  // A paper festival lantern on its cord.
  lantern: {
    d: 'M9 6h6c4.6 3.4 4.6 9.1 0 12.5H9C4.4 15.1 4.4 9.4 9 6Z',
    a: 'M12 2.2v2.6M12 19.8v2.4M9.4 12.2h5.2',
  },
  onsen: {
    d: 'M3 14.5h18c0 3.6-4 6.2-9 6.2s-9-2.6-9-6.2',
    a: 'M8 11.5c-1.6-1.6 1.6-2.9 0-4.6M12 11.5c-1.6-1.6 1.6-2.9 0-4.6M16 11.5c-1.6-1.6 1.6-2.9 0-4.6',
  },
  queue: {
    d: 'M5 21V9.5M12 21V9.5M19 21V9.5M2.5 21h19',
    a: 'M5 11c2.3 2.6 4.7 2.6 7 0s4.7-2.6 7 0',
  },
  sticks: { d: 'M3 12.5h18c0 4.6-4 8-9 8s-9-3.4-9-8', a: 'M8.5 9.5 14 3M12.5 9.5 19.5 4.5' },
  hand: {
    m: 'M7.8999999999999995 5.5h0a1.3 1.3 0 0 1 1.3 1.3v6.21h-2.6v-6.21a1.3 1.3 0 0 1 1.3 -1.3ZM11.100000000000001 3.5h0a1.3 1.3 0 0 1 1.3 1.3v8.21h-2.6v-8.21a1.3 1.3 0 0 1 1.3 -1.3ZM14.3 4h0a1.3 1.3 0 0 1 1.3 1.3v7.71h-2.6v-7.71a1.3 1.3 0 0 1 1.3 -1.3ZM17.5 6h0a1.3 1.3 0 0 1 1.3 1.3v5.71h-2.6v-5.71a1.3 1.3 0 0 1 1.3 -1.3ZM6.6 12.5h12.2v3.5c0 3-2.4 5.5-5.4 5.5h-1.4c-3 0-5.4-2.5-5.4-5.5Z',
    a: 'M7.4 16.2 4.2 12.4',
  },
  ban: { d: ring(12, 12, 8.5), a: 'M6 6l12 12' },
  wifi: {
    d: 'M3 9.5a13 13 0 0 1 18 0M6.3 13a8.3 8.3 0 0 1 11.4 0',
    a: 'M9.5 16.3a3.6 3.6 0 0 1 5 0',
    f: ring(12, 19.6, 1.4),
  },
  contrast: { d: ring(12, 12, 9), m: 'M12 3a9 9 0 0 1 0 18Z' },
  stairs: { d: 'M2.5 20.5h5v-5h4.5v-5h4.5v-5h5', a: 'M3.5 13 14.5 3.5' },
  bench: { d: 'M3 13h18M5.5 13v6.5M18.5 13v6.5', a: 'M4.5 8.5h15' },
  // A wheelchair: head, back down to the seat, leg out to the footrest; the big wheel in accent.
  wheel: {
    d: 'M9 7.5v6.5h6.2l2.6 5.5h2.2',
    f: ring(9, 4, 1.9),
    a: 'M6.2 12.4a5.2 5.2 0 1 0 8.4 6.1',
  },
  lift: { d: 'M5 3h14v18H5Z', a: 'M9 10.5l3-3.2 3 3.2M9 13.5l3 3.2 3-3.2' },
  // Travel insurance (src/insure.js): a peak with a snow cap, waves, a dive mask, a paraglider's
  // wing, a scooter.
  // Dolomite towers: Alta Via 1.
  towers: {
    d: 'M2.5 20 5.5 13V8l1.8-2.2L9 8v4l1.4-1V5.2l2-2.7 2 2.7V11l1.5 1V8.6l1.6-1.9 1.6 1.9V13l2.4 7Z',
    a: 'M12.4 2.5v7',
  },
  peak: { d: 'M2.5 20 9.5 6.5l4.2 7.6 2.6-3.6 5.2 9.5Z', a: 'M7.5 10.4 9.5 6.5l2 3.9' },
  wave: {
    d: 'M2.5 9.5c2.4 0 2.4-2.5 4.75-2.5S9.6 9.5 12 9.5s2.4-2.5 4.75-2.5 2.35 2.5 4.75 2.5',
    a: 'M2.5 15.5c2.4 0 2.4-2.5 4.75-2.5S9.6 15.5 12 15.5s2.4-2.5 4.75-2.5 2.35 2.5 4.75 2.5',
  },
  // A road of bends, for winding drives (src/ride.js).
  // Medicines (src/meds.js): a capsule split in two, and a pen-style syringe.
  pill: {
    d: 'M8.55 20.55a3.6 3.6 0 0 1-5.1-5.1l12-12a3.6 3.6 0 0 1 5.1 5.1Z',
    a: 'M9.45 9.45l5.1 5.1',
  },
  needle: {
    d: 'M14 5l5 5M16.5 7.5l-9 9-2.5.5.5-2.5 9-9M5.3 18.7 3.5 20.5',
    a: 'M10.5 11.5l2 2',
  },
  bend: {
    d: 'M6.5 20.5c0-3.4 11-2.6 11-6.3S6.5 11.6 6.5 7.9c0-2.4 3-3.4 5.5-4.4',
    a: 'M12 3.5h4.2M12 3.5l2.4 2.6',
  },
  mask: {
    d: 'M3 8h15.5v6a2.5 2.5 0 0 1-2.5 2.5h-2.3L10.8 14 8 16.5H5.5A2.5 2.5 0 0 1 3 14Z',
    a: 'M21 18V4.5',
  },
  chute: { d: 'M3 10.5a9 5.5 0 0 1 18 0', a: 'M3 10.5l9 8 9-8', f: ring(12, 19.5, 1.7) },
  scooter: {
    d: ring(5.5, 17.5, 2.6) + ring(18.5, 17.5, 2.6) + 'M8.1 17.5h7.6l2.8-7.5',
    a: 'M18.5 10 17.2 5h-2.7',
  },
  // Read the menu (src/menu.js): what is in a dish, one mark each.
  hen: {
    m: 'M12.9 13.4C9.9 11 10.1 6.3 13.2 4.3c3-1.9 6.9-.3 7.4 3.2.5 3.6-2.6 6.6-7.7 5.9Z',
    a: 'M12.6 13.2 7.4 18.4',
    f: ring(5.6, 17.6, 1.6) + ring(6.6, 19.9, 1.6),
  },
  pig: {
    d: ring(12, 13, 7.5) + 'M6.4 8 5 3.5l4.8 2.4M17.6 8 19 3.5l-4.8 2.4',
    a: 'M8.3 15.6a3.7 2.5 0 1 0 7.4 0a3.7 2.5 0 1 0 -7.4 0',
    m: ring(10.8, 15.6, 0.8) + ring(13.2, 15.6, 0.8),
    f: ring(9.2, 10.6, 1) + ring(14.8, 10.6, 1),
  },
  cow: {
    d: 'M7 8.5h10v6a5 5 0 0 1-10 0Z',
    a: 'M7 8.5C4.5 8.5 3 6.7 3 4.2M17 8.5c2.5 0 4-1.8 4-4.3',
    f: ring(10, 12, 1) + ring(14, 12, 1),
  },
  fish: {
    d: 'M2.8 12c2.8-4.4 8.6-5.6 12.6-2.2L20.8 6v12l-5.4-3.8C11.4 17.6 5.6 16.4 2.8 12Z',
    f: ring(7.4, 11.2, 1.2),
  },
  shrimp: {
    d: 'M6.5 8.5A7 7 0 1 1 11.5 20',
    a: 'M11.5 20 8.2 21.6M11.5 20 7.6 18.4M6.5 8.5 3.5 4.5M8.5 7.3 7.4 3',
    f: ring(9, 10.4, 1.1),
  },
  leaf: { d: 'M4.5 19.5C4.5 10.5 10 4.8 20 4c0 9.5-5.6 15.5-15.5 15.5Z', a: 'M4.5 19.5 14 10' },
  egg: {
    d: 'M12 3c3.9 0 6.6 6.3 6.6 10.8a6.6 6.6 0 0 1-13.2 0C5.4 9.3 8.1 3 12 3Z',
    a: 'M8.8 14a3.2 3.2 0 0 0 3.2 3.2',
  },
  peanut: {
    d: 'M8 3.6c2.6-1 5 .6 5.4 3.2.3 1.9 1 2.9 2.6 3.9 3 1.9 4 5.2 2.4 7.7-1.7 2.7-5.6 2.9-8.2.8-2-1.6-2.4-3.5-2.7-5.6-.2-1.6-.8-2.4-1.7-3.7C4 7.3 5.2 4.7 8 3.6Z',
    a: 'M8.7 7.2c.9.4 1.7.2 2.3-.4M11.3 15.7c1.5-1.7 3.2-2.3 5.2-1.9',
    f: ring(12.6, 18.2, 0.9),
  },
  cashew: {
    d: 'M5.2 8.2C6.6 4.6 10.4 3 14.2 3.7c4.3.8 6.9 4.7 6.2 9.1-.7 4.7-4.5 8-8.7 7.7-2.5-.2-3.9-1.9-3.5-3.9.4-1.9 2-2.4 3.2-3.3 1-.8.9-2.2-.3-2.7-1.2-.5-2.2.4-3.5.4-1.9 0-3-1.2-2.4-2.8Z',
    a: 'M16.4 7.2c1.2 1.2 1.6 3 1.1 4.8',
  },
  chili: {
    d: 'M18.5 8.5C17.3 15.6 11 20.5 3.5 20.5c5-3 7.4-7 8.3-12Z',
    a: 'M11.8 8.5h6.7M15.2 8.5c0-2.2 1-4.2 3.3-5',
  },
};

let iconMasked = false;
function iconMasks() {
  if (iconMasked) return;
  iconMasked = true;
  const masks = Object.entries(ICONS)
    .map(
      ([k, v]) =>
        `<mask id="ic-${k}" maskUnits="userSpaceOnUse" x="-2" y="-2" width="28" height="28"><rect x="-2" y="-2" width="28" height="28" fill="#fff"/><path d="${(v.d || '') + (v.a || '')}" fill="none" stroke="#000" stroke-width="1.1" stroke-linejoin="round"/></mask>`,
    )
    .join('');
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<svg class="icon-masks" width="0" height="0" aria-hidden="true" focusable="false">${masks}</svg>`,
  );
}
function icon(name) {
  const k = Object.hasOwn(ICONS, name) ? name : 'pin',
    v = ICONS[k];
  iconMasks();
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><g mask="url(#ic-${k})">${v.d ? `<path class="ln" pathLength="1" d="${v.d}"/>` : ''}${v.a ? `<path class="la" pathLength="1" d="${v.a}"/>` : ''}</g>${v.n ? `<path class="ln" pathLength="1" d="${v.n}"/>` : ''}${v.m ? `<path class="lm" d="${v.m}"/>` : ''}${v.f ? `<path class="lf" d="${v.f}"/>` : ''}</svg>`;
}
// Small drawings for quiet moments: nothing here yet, nothing found, no signal, a page that failed.
// Two riders on a tandem run through them all. In the page's own colours, so they turn with the
// theme. The four here may be needed before the rest of the code has come (the first is also on the
// page for a wrong address, 404.html, made by scripts/build.mjs); src/scenes.js adds the others.
const scLine = (d, w, c = 'var(--ink)', more = '') =>
    `<path d="${d}" stroke="${c}" stroke-width="${w}" ${more}/>`,
  scFill = (d, c = 'var(--orange)', much = 1) =>
    `<path d="${d}" fill="${c}"${much < 1 ? ` fill-opacity="${much}"` : ''}/>`,
  scDots = 'stroke-linecap="round" stroke-dasharray="0.1 9" stroke-opacity=".6"',
  scRound = 'stroke-linecap="round" stroke-linejoin="round"',
  scRoad = (d) =>
    scLine(d, 17) +
    scLine(d, 5, 'var(--paper)') +
    scLine(d, 2, 'var(--orange)', 'stroke-dasharray="12 10"'),
  // By day the sun going down behind three lines, in dark mode a moon and two stars.
  scSun = (x, y) =>
    `<g class="sk-day">${
      scFill(`M${x - 24} ${y}a24 24 0 0 1 48 0Z`) +
      scLine(
        `M${x - 22} ${y + 5}h44M${x - 17} ${y + 11}h34M${x - 10} ${y + 17}h20`,
        3,
        'var(--orange)',
      )
    }</g><g class="sk-night">${
      scFill(`M${x + 4} ${y - 22}a22 22 0 1 0 22 28a18 18 0 0 1-22-28Z`) +
      scLine(
        `M${x - 46} ${y - 26}v.1M${x + 44} ${y - 34}v.1`,
        5,
        'var(--orange)',
        'stroke-linecap="round"',
      )
    }</g>`,
  scFar =
    scFill('M0 162Q90 84 210 128T480 96V162Z', 'var(--orange)', 0.16) +
    scFill('M0 162Q150 116 280 144T480 130V162Z', 'var(--orange)', 0.2),
  // The tandem, standing at x, its wheels on y. `who`: with its two riders. `flat`: the front tyre
  // has no air.
  scBike = (x, y, { who = 0, flat = 0 } = {}) => {
    const wheel = (cx) =>
      `<g transform="translate(${cx} -17)"><g class="sc-wheel"><circle r="16" stroke="var(--ink)" stroke-width="3.5"/>${scLine('M0-14V14M-12-7L12 7M-12 7L12-7', 1, 'var(--ink)', 'stroke-opacity=".5"')}</g></g>`;
    const rider = (dx, top) =>
      `<g transform="translate(${dx} 0)">${scLine('M23-49L38-35L31-13', 5.5, 'var(--ink)', scRound)}${scLine('M23-51L33-73', 11, top, scRound)}${scLine('M34-71L45-60L57-56', 4.5, top, scRound)}<circle cx="39" cy="-88" r="7.5" fill="var(--ink)"/>${scLine('M30-90Q39-101 48-91', 4, top === 'var(--ink)' ? 'var(--orange)' : top, scRound)}</g>`;
    return `<g transform="translate(${x} ${y})">${wheel(0)}${flat ? `<g transform="translate(92 -14)"><circle r="13" stroke="var(--ink)" stroke-width="3"/>${scLine('M-13 5Q-19 12-13 12.5H13Q19 12 13 5', 3.5, 'var(--ink)', scRound)}${scLine('M0-12V12M-10-6L10 6M-10 6L10-6', 1, 'var(--ink)', 'stroke-opacity=".5"')}</g>` : wheel(92)}${scLine('M0-17L24-42H54L82-46L58-15H30ZM24-42L30-15M54-42L30-15M54-42L58-15', 3.5, 'var(--orange)', 'stroke-linejoin="round"')}${scLine('M24-42L22-49M16-50H29M54-42L52-49M46-50H59M92-17L80-54L89-58M54-42L56-55L63-57', 3.5, 'var(--ink)', scRound)}${scLine('M30-15H58', 2)}${who ? rider(0, 'var(--ink)') + rider(30, 'var(--orange)') : ''}</g>`;
  };
const SCENES = {
  // The road stops at a signpost whose arms say nothing; it goes on in dots.
  lost: () =>
    scFar +
    scSun(372, 84) +
    scLine('M250 160V34', 7) +
    scFill('M250 40H314L328 54L314 68H250Z') +
    scFill('M250 74H190L176 88L190 102H250Z', 'var(--ink)') +
    scLine('M262 54H304M198 88H240', 2, 'var(--paper)', 'stroke-dasharray="7 6"') +
    scBike(62, 154) +
    scRoad('M-6 162H276') +
    scLine(
      'M296 162H480',
      6,
      'var(--ink)',
      'stroke-linecap="round" stroke-dasharray="0.1 20" stroke-opacity=".55"',
    ),
  // A night out of reach: a lit tent, stars, and a mast far off that sends only dots.
  quiet: () =>
    scFar +
    scFill('M402 26a22 22 0 1 0 22 28a18 18 0 0 1-22-28Z') +
    `<g class="sc-stars">${scLine('M60 40v.1M118 22v.1M176 54v.1M236 20v.1M290 44v.1M352 16v.1M452 88v.1M28 78v.1', 5, 'var(--orange)', 'stroke-linecap="round"')}</g>` +
    scLine('M318 140L330 74L342 140M321 122H339M325 100H335', 3.5) +
    '<circle cx="330" cy="69" r="4.5" fill="var(--orange)"/>' +
    scLine('M314 82A20 20 0 0 1 314 56M346 82A20 20 0 0 0 346 56', 3, 'var(--ink)', scDots) +
    scFill('M150 154L206 78L262 154Z', 'var(--ink)') +
    scFill('M188 154Q198 122 206 78Q214 122 224 154Z') +
    scLine('M206 80L199 68M206 80L213 68M150 154L138 158M262 154L274 158', 3.5) +
    scBike(28, 154) +
    scRoad('M-6 162H486'),
  // A flat tyre and a pump: it only needs a bit of air.
  flat: () =>
    scFar +
    scSun(404, 78) +
    scBike(120, 154, { flat: 1 }) +
    scLine('M226 146Q252 118 270 146', 3) +
    scLine('M270 150V104', 9, 'var(--orange)') +
    scLine('M270 104V84M256 82H284M258 152H282', 5, 'var(--ink)', 'stroke-linecap="round"') +
    scRoad('M-6 162H486'),
  // On its way: the two of them ride past hills.
  ride: () =>
    scFar +
    scSun(392, 72) +
    `<g class="sc-ride">${scBike(170, 154, { who: 1 })}</g>` +
    scLine('M96 112H134M78 130H122M104 94H128', 3, 'var(--ink)', scDots) +
    scRoad('M-6 162H486'),
};
const scene = (kind, cls = '') =>
  `<svg class="scene${cls && ' ' + cls}" viewBox="0 0 480 180" fill="none" aria-hidden="true">${(SCENES[kind] || SCENES.lost)()}</svg>`;
// A whole page, or a box in one, with nothing on it: the drawing, a line or two, one next step.
const stillBox = (kind, title, text = '', next = '', h = 'h1') =>
  `<section class="empty drawn">${scene(kind)}<${h}>${title}</${h}>${text && `<p>${text}</p>`}${next}</section>`;
const stillPage = (...what) => `<div class="wrap">${stillBox(...what)}</div>`;
// The same inside a list that found nothing: smaller, no box.
const stillNote = (kind, title, next = '', cls = '') =>
  `<div class="still-note${cls && ' ' + cls}">${scene(kind)}<p>${title}</p>${next}</div>`;
// Icons written into the page itself (the tab bar) are drawn the same way once the script runs.
function iconFill(root = document) {
  root.querySelectorAll('svg[data-icon]').forEach((s) => (s.outerHTML = icon(s.dataset.icon)));
}
