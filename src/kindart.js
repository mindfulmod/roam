// The drawings of Every kind of trip (src/kinds.js), one per kind, in the page's own colours. Made to
// be read at the width of a thumb: one thing in the middle, few lines, none of them thin. They
// share the strokes of the quiet-moment drawings (scLine, scFill... in src/app/00-icons.js). Each is
// drawn in 240 by 150, and what stands on the ground stands at y = 130. Part of the last script.
const kaHills =
    scFill('M0 140V104Q52 74 104 100T240 82V140Z', 'var(--orange)', 0.16) +
    scFill('M0 140V120Q80 92 150 114T240 104V140Z', 'var(--orange)', 0.2),
  kaRoad = (d = 'M-6 138H246') =>
    scLine(d, 15) +
    scLine(d, 4.5, 'var(--paper)') +
    scLine(d, 2, 'var(--orange)', 'stroke-dasharray="12 9"'),
  kaSun = (x, y, r = 20) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--orange)"/>`,
  kaMoon = (x, y) => scFill(`M${x} ${y - 20}a21 21 0 1 0 20 27a17 17 0 0 1-20-27Z`),
  kaStars = (d) =>
    `<g class="sc-stars">${scLine(d, 5.5, 'var(--orange)', 'stroke-linecap="round"')}</g>`,
  kaSea =
    scFill('M0 118H240V150H0Z', 'var(--orange)', 0.2) +
    scLine('M-6 128q12-9 24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0', 4.5) +
    scLine('M6 141q12-9 24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0', 3, 'var(--orange)'),
  // Someone standing: feet at x, 130; `s` is their size, `c` the colour of their coat.
  kaMan = (x, s = 1, c = 'var(--orange)', more = '') =>
    `<g transform="translate(${x} 130) scale(${s})">${scLine('M-6 0V-26M6 0V-26', 7, 'var(--ink)', 'stroke-linecap="round"')}${scFill('M-13-22V-48a13 13 0 0 1 26 0V-22Z', c)}<circle cy="-72" r="9.5" fill="var(--ink)"/>${more}</g>`,
  kaPine = (x, y, s = 1) =>
    `<g transform="translate(${x} ${y}) scale(${s})">${scFill('M0-54L15-28H8L20-6H-20L-8-28H-15ZM-3.500-8H3.500V0H-3.500Z', 'var(--ink)')}</g>`,
  kaHeart = (x, y, s = 1) =>
    `<path transform="translate(${x} ${y}) scale(${s})" d="M0 18C-24 2-20-18-7-17Q-1-16 0-10Q1-16 7-17C20-18 24 2 0 18Z" fill="var(--orange)"/>`;
const KIND_ART = {
  // ---------- What for? ----------
  // Two rings, a dove's worth of ribbon.
  wedding: () =>
    kaHills +
    '<circle cx="98" cy="84" r="33" stroke="var(--ink)" stroke-width="10"/><circle cx="142" cy="84" r="33" stroke="var(--orange)" stroke-width="10"/>' +
    scLine('M121 60A33 33 0 0 1 131 84', 10) +
    scFill('M142 50L128 34L135 23H149L156 34Z', 'var(--ink)') +
    scLine('M128 34H156', 2.5, 'var(--paper)') +
    kaRoad(),
  // A table for two by the sea.
  honeymoon: () =>
    kaSun(120, 104, 40) +
    kaSea +
    scFill('M60 118L68 100H172L180 118Z', 'var(--ink)') +
    scLine('M94 100V72M146 100V72', 4) +
    scFill(
      'M80 44H108Q108 72 94 74Q80 72 80 44ZM132 44H160Q160 72 146 74Q132 72 132 44Z',
      'var(--ink)',
    ) +
    scFill('M85 56H103Q101 68 94 69Q87 68 85 56ZM137 56H155Q153 68 146 69Q139 68 137 56Z') +
    kaHeart(120, 30, 0.85),
  // A box with a bow, its lid up a little and something bright inside.
  surprise: () =>
    kaHills +
    scFill('M74 74L58 34L104 58L120 18L136 58L182 34L166 74Z', 'var(--orange)', 0.4) +
    scFill('M74 78H166V130H74Z', 'var(--ink)') +
    scFill('M112 78H128V130H112Z') +
    `<g transform="rotate(-9 66 76)">${scFill('M64 60H176V78H64Z', 'var(--ink)')}${scFill('M112 60H128V78H112Z')}${scLine('M120 58Q92 28 88 46Q88 58 120 58Q148 28 152 46Q152 58 120 58', 5.5, 'var(--orange)', scRound)}</g>` +
    kaRoad(),
  // A briefcase, and the evening behind it.
  work: () =>
    kaHills +
    kaMoon(196, 44) +
    scLine('M96 62V46H144V62', 8, 'var(--ink)', 'stroke-linejoin="round"') +
    scFill('M62 60H178a6 6 0 0 1 6 6V130H56V66a6 6 0 0 1 6-6Z', 'var(--ink)') +
    scLine('M56 92H110M130 92H184', 4, 'var(--orange)') +
    scFill('M110 84H130V102H110Z') +
    kaRoad(),
  // Home, and a road that is soon there and back.
  weekend: () =>
    kaHills +
    kaSun(186, 46) +
    scFill('M34 130V88L64 62L94 88V130Z', 'var(--orange)', 0.55) +
    scFill('M24 90L64 54L104 90L97 97L64 68L31 97Z', 'var(--ink)') +
    scFill('M57 104H73V130H57Z', 'var(--ink)') +
    scFill('M130 108L138 88H172L186 108H196V126H122V108Z', 'var(--ink)') +
    scFill('M143 94H154V107H138ZM160 94H169L178 107H160Z', 'var(--paper)') +
    '<circle cx="140" cy="126" r="8" fill="var(--orange)" stroke="var(--ink)" stroke-width="4"/><circle cx="178" cy="126" r="8" fill="var(--orange)" stroke="var(--ink)" stroke-width="4"/>' +
    kaRoad(),
  // Tomorrow's leaf on the calendar, a plane already leaving over it.
  soon: () =>
    kaHills +
    scFill('M42 48H126V130H42Z', 'var(--ink)') +
    scFill('M49 72H119V123H49Z', 'var(--paper)') +
    scLine('M64 40V56M104 40V56', 7, 'var(--orange)', 'stroke-linecap="round"') +
    scLine('M68 98L81 110L102 84', 9, 'var(--orange)', scRound) +
    `<g transform="translate(182 56) rotate(-24)">${scFill('M-40 0Q-40-8-28-8H22Q40-6 42 2Q40 8 24 8H-28Q-38 8-40 0Z', 'var(--ink)')}${scFill('M-6 4L-26 34H-14L18 4ZM-32-6L-44-24H-34L-16-6Z')}</g>` +
    kaRoad(),
  // ---------- Who's coming? ----------
  // Two small ones, one with a balloon.
  kids: () =>
    kaHills +
    kaMan(84, 0.95, 'var(--orange)', scLine('M12-42L26-56', 6, 'var(--ink)', scRound)) +
    kaMan(140, 0.72, 'var(--ink)', scLine('M-12-42L-26-54M12-42L26-34', 7, 'var(--ink)', scRound)) +
    scLine('M108 76Q118 62 116 50', 3) +
    scFill('M116 8a19 21 0 0 1 0 42a19 21 0 0 1 0-42ZM111 54L116 47L121 54Z') +
    scFill(
      'M172 130V104H206V130ZM172 104L177 88L183 104L189 88L195 104L201 88L206 104Z',
      'var(--orange)',
      0.55,
    ) +
    kaRoad(),
  // Two on their way: one with headphones and a board, one with a camera up.
  teens: () =>
    kaHills +
    kaSun(196, 40, 18) +
    kaMan(
      86,
      1.02,
      'var(--orange)',
      scLine('M-11-72A11 12 0 0 1 11-72', 4.5, 'var(--orange)', scRound) +
        scFill('M-14-75H-8V-64H-14ZM8-75H14V-64H8Z', 'var(--orange)') +
        scLine('M12-42L24-26', 6, 'var(--ink)', scRound) +
        scLine('M27-54V-4', 8, 'var(--ink)', scRound) +
        '<circle cx="33" cy="-46" r="3.500" fill="var(--orange)"/><circle cx="33" cy="-12" r="3.500" fill="var(--orange)"/>',
    ) +
    kaMan(
      156,
      0.86,
      'var(--ink)',
      scLine('M12-42L30-62', 7, 'var(--ink)', scRound) +
        scFill('M24-78H40V-60H24Z', 'var(--orange)') +
        '<circle cx="32" cy="-69" r="4" fill="var(--paper)"/>',
    ) +
    kaRoad(),
  // A pram under the moon.
  baby: () =>
    kaHills +
    kaMoon(48, 42) +
    scFill('M78 76H166Q164 112 122 112Q80 112 78 76Z', 'var(--ink)') +
    scFill('M122 72V32A44 44 0 0 1 166 72Z') +
    scLine('M78 76L60 58H46', 7, 'var(--ink)', scRound) +
    scLine('M98 108L90 118M146 108L154 118', 5) +
    '<circle cx="90" cy="120" r="10" fill="var(--paper)" stroke="var(--ink)" stroke-width="5.500"/><circle cx="154" cy="120" r="10" fill="var(--paper)" stroke="var(--ink)" stroke-width="5.500"/>' +
    kaRoad(),
  // A bench in the shade, two sitting.
  parents: () =>
    kaHills +
    scLine('M186 130V70', 8) +
    scFill(
      'M186 12C214 12 228 34 220 54C230 72 212 88 186 86C160 88 142 72 152 54C144 34 158 12 186 12Z',
      'var(--orange)',
      0.6,
    ) +
    scFill('M66 98V72a12 12 0 0 1 24 0V98ZM104 98V72a12 12 0 0 1 24 0V98Z', 'var(--ink)') +
    scFill('M104 98V72a12 12 0 0 1 24 0V98Z') +
    '<circle cx="78" cy="48" r="9.500" fill="var(--ink)"/><circle cx="116" cy="48" r="9.500" fill="var(--ink)"/>' +
    scLine('M48 84H146M48 100H146', 6.5) +
    scLine('M58 80V130M136 80V130', 6) +
    kaRoad(),
  // One, a pack on the back, the way ahead.
  solo: () =>
    kaHills +
    kaSun(176, 58, 24) +
    scFill('M74 60a10 10 0 0 1 10-10H96V100H74Z', 'var(--ink)') +
    kaMan(108, 1.15, 'var(--orange)', scLine('M12-42L26-30V0', 5, 'var(--ink)', scRound)) +
    kaRoad(),
  // Five of all sizes.
  group: () =>
    kaHills +
    kaMan(44, 0.85, 'var(--ink)') +
    kaMan(82, 1.05) +
    kaMan(120, 0.62, 'var(--ink)') +
    kaMan(158, 1.12, 'var(--ink)') +
    kaMan(198, 0.9) +
    kaRoad(),
  // A wheelchair on the ramp up to an open door.
  chair: () =>
    kaHills +
    scFill('M172 130V34H226V130Z', 'var(--orange)', 0.55) +
    scFill('M184 108V62a15 15 0 0 1 30 0V108Z', 'var(--ink)') +
    scFill('M20 130L172 108H240V130Z', 'var(--ink)') +
    `<g transform="rotate(-8 90 116)"><circle cx="86" cy="92" r="22" stroke="var(--ink)" stroke-width="6"/><circle cx="86" cy="92" r="4" fill="var(--ink)"/>${scLine('M78 48V82H106L114 104H124', 9, 'var(--orange)', scRound)}${scLine('M80 60L98 68', 6, 'var(--orange)', scRound)}<circle cx="78" cy="32" r="9.500" fill="var(--ink)"/></g>` +
    kaRoad(),
  // ---------- On the move ----------
  cruise: () =>
    kaSun(52, 48) +
    scFill('M74 66H172V84H74Z', 'var(--paper)') +
    scLine('M76 84V64H170V84M90 64V46H150V64', 5) +
    scLine('M88 75H160', 5, 'var(--orange)', 'stroke-dasharray="8 7"') +
    scFill('M104 46V20H122V46ZM128 46V26H144V46Z') +
    scFill('M34 84H212Q202 122 178 126H62Q42 112 34 84Z', 'var(--ink)') +
    scLine('M58 100H190', 4, 'var(--paper)', 'stroke-dasharray="1 13" stroke-linecap="round"') +
    kaSea,
  // A sleeping car by night, one lamp still on.
  sleeper: () =>
    kaHills +
    kaMoon(44, 36) +
    kaStars('M92 24v.1M136 38v.1M184 20v.1M218 42v.1') +
    scFill('M-6 62H206Q230 66 234 104V120H-6Z', 'var(--ink)') +
    scFill('M14 76H50V96H14ZM112 76H148V96H112Z', 'var(--paper)', 0.35) +
    scFill('M63 76H99V96H63Z') +
    scFill('M164 76H200Q212 80 216 96H164Z') +
    scLine('M-6 108H230', 4, 'var(--orange)') +
    scLine(
      'M24 124h.1M52 124h.1M124 124h.1M152 124h.1M196 124h.1',
      15,
      'var(--ink)',
      'stroke-linecap="round"',
    ) +
    kaRoad(),
  road: () =>
    scFill('M0 84L42 40L74 74L116 26L164 80L198 52L240 88V150H0Z', 'var(--orange)', 0.35) +
    kaSun(196, 30, 15) +
    scFill('M0 84H240V150H0Z', 'var(--orange)', 0.18) +
    scFill('M112 84H128L214 150H26Z', 'var(--ink)') +
    scLine('M120 88V96M120 103V114M120 122V136M120 143V152', 5, 'var(--orange)') +
    scFill('M40 86H76V112H40Z') +
    scLine('M58 112V140', 5) +
    scLine('M48 99H66M60 92L67 99L60 106', 4, 'var(--paper)', scRound),
  // A van parked for the night under the stars, its window lit, a chair out by the door.
  van: () =>
    kaMoon(38, 40) +
    kaStars('M92 26h.1M126 14h.1M196 20h.1M222 46h.1') +
    kaHills +
    scFill('M66 122V62Q66 46 82 46H162Q176 46 184 60L196 82Q208 85 208 98V122Z', 'var(--ink)') +
    scFill('M86 46V38Q86 32 92 32H136Q144 32 148 46Z') +
    scFill('M80 60H108V80H80ZM116 60H142V80H116ZM156 60H168Q172 60 175 65L183 80H156Z') +
    scLine('M66 95H206', 6) +
    [96, 178]
      .map(
        (x) =>
          `<circle cx="${x}" cy="121" r="13" fill="var(--ink)" stroke="var(--paper)" stroke-width="4"/><circle cx="${x}" cy="121" r="4" fill="var(--orange)"/>`,
      )
      .join('') +
    scLine('M22 98L30 118H50M32 118L26 134M46 118L52 134', 5, 'var(--ink)', scRound) +
    scLine('M-6 136H246', 5),
  // A white village on its island, a small boat between two of them.
  islands: () =>
    kaSun(40, 40) +
    scFill('M124 122Q130 92 164 84Q206 76 236 122Z', 'var(--orange)', 0.55) +
    scFill('M150 92V68H172V84H194V96H214V112H150Z', 'var(--ink)') +
    scFill('M172 84a12 12 0 0 1 24 0Z') +
    scFill('M157 76H163V84H157ZM180 94H186V102H180Z', 'var(--paper)') +
    scFill('M66 98V38L104 98Z') +
    scFill('M60 98V52L34 98Z', 'var(--ink)') +
    scFill('M24 104H112L98 122H40Z', 'var(--ink)') +
    kaSea,
  // Many milestones on a long way that bends out of sight.
  months: () =>
    scFill('M0 60Q60 30 120 54T240 46V150H0Z', 'var(--orange)', 0.18) +
    kaRoad(
      'M-10 134H150Q218 134 206 104Q198 84 128 86Q58 88 66 62Q72 44 130 44H170Q200 42 206 22',
    ) +
    [
      [44, 118, 1],
      [150, 74, 0.8],
      [110, 34, 0.6],
    ]
      .map(
        ([x, y, s]) =>
          `<g transform="translate(${x} ${y}) scale(${s})">${scFill('M0 0C-18-20-20-28-20-36a20 20 0 0 1 40 0C20-28 18-20 0 0Z')}<circle cy="-36" r="8" fill="var(--paper)"/></g>`,
      )
      .join(''),
  // ---------- Out there ----------
  // Coming down between the pines.
  ski: () =>
    scFill('M0 100L64 26L104 70L150 14L240 104V150H0Z', 'var(--orange)', 0.3) +
    scFill(
      'M150 14L176 40L160 46L150 38L138 48L128 40ZM64 26L82 46L68 50L56 44L46 47Z',
      'var(--paper)',
    ) +
    kaPine(32, 124, 0.95) +
    kaPine(212, 132, 1.1) +
    scFill('M0 112Q120 118 240 150H0Z', 'var(--paper)') +
    scLine('M-4 114Q120 120 244 150', 5) +
    scLine('M78 114L168 140', 6, 'var(--orange)', 'stroke-linecap="round"') +
    scLine('M116 122L132 104L118 88', 9, 'var(--ink)', scRound) +
    scLine('M118 90L132 66', 15, 'var(--orange)', 'stroke-linecap="round"') +
    '<circle cx="142" cy="48" r="9.500" fill="var(--ink)"/>' +
    scLine('M132 70L154 78L148 122M130 72L104 72L80 100', 4, 'var(--ink)', scRound),
  // An acacia, a giraffe, the low sun.
  safari: () =>
    kaSun(66, 92, 38) +
    scFill('M0 112Q120 100 240 110V150H0Z', 'var(--orange)', 0.3) +
    scLine('M184 130Q186 96 172 66M183 98L206 62', 6.5, 'var(--ink)', scRound) +
    scFill('M128 62Q136 36 178 34Q226 34 236 58Q214 66 182 62Q152 68 128 62Z', 'var(--ink)') +
    scFill(
      'M66 78L88 72L104 30L100 24L103 14L108 22L126 28L125 34L114 36L106 82L104 94H70Z',
      'var(--ink)',
    ) +
    scLine('M72 90V130M80 90V130M94 90V130M101 88V130', 5) +
    scLine('M66 80L58 98', 3.5, 'var(--ink)', 'stroke-linecap="round"') +
    scLine('M78 84h.1M90 82h.1M97 66h.1M102 48h.1', 6, 'var(--orange)', 'stroke-linecap="round"') +
    kaRoad(),
  // Green is not one of ours, so the lights are bands of our orange over a warm window.
  lights: () =>
    `<g class="sc-stars">${scFill('M-4 62Q40 8 92 40T186 30T244 6V44Q214 70 178 62T92 76T-4 104Z', 'var(--orange)', 0.35)}${scFill('M-4 40Q46-6 100 24T190 12T244-8V14Q214 40 184 34T96 50T-4 74Z', 'var(--orange)', 0.6)}</g>` +
    scFill('M0 122Q120 100 240 120V150H0Z', 'var(--orange)', 0.18) +
    scFill('M86 130V98L116 76L146 98V130Z', 'var(--ink)') +
    scFill('M76 102L116 68L156 102L148 108L116 82L84 108Z', 'var(--ink)') +
    scFill('M106 102H126V118H106Z') +
    kaPine(54, 130, 1.05) +
    kaPine(180, 130, 1.25) +
    kaPine(210, 130, 0.85) +
    kaRoad(),
  // A hut on the shoulder, the path climbing to it.
  huts: () =>
    scFill('M0 130L70 34L100 66L148 8L240 118V150H0Z', 'var(--orange)', 0.35) +
    scFill('M148 8L170 34L156 42L146 32L134 42L126 34Z', 'var(--paper)') +
    scFill('M0 134Q100 128 156 96Q196 78 240 82V150H0Z', 'var(--ink)') +
    scFill('M172 84V58H218V80Z', 'var(--orange)') +
    scFill('M162 62L195 34L228 62L222 68L195 46L168 68Z', 'var(--ink)') +
    scFill('M190 62H202V82H190Z', 'var(--ink)') +
    scLine('M18 142Q104 136 158 108T204 88', 3.5, 'var(--paper)', 'stroke-dasharray="7 7"') +
    `<g transform="translate(-6 5) rotate(-6 84 126)">${kaMan(84, 0.72, 'var(--orange)', scLine('M12-42L28-30L32 0', 6, 'var(--ink)', scRound))}</g>`,
  // A big wheel at dusk.
  parks: () => {
    const spokes = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => [
      108 + 48 * Math.cos((a * Math.PI) / 180),
      64 + 48 * Math.sin((a * Math.PI) / 180),
    ]);
    return (
      kaHills +
      scLine('M108 64L80 130M108 64L136 130', 7) +
      scLine(spokes.map(([x, y]) => `M108 64L${x.toFixed(0)} ${y.toFixed(0)}`).join(''), 2.5) +
      '<circle cx="108" cy="64" r="48" stroke="var(--ink)" stroke-width="6"/>' +
      spokes
        .map(
          ([x, y], i) =>
            `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="9" fill="var(--${i % 2 ? 'ink' : 'orange'})" stroke="var(--paper)" stroke-width="2.500"/>`,
        )
        .join('') +
      '<circle cx="108" cy="64" r="8" fill="var(--orange)"/>' +
      scFill('M176 130V104H222V130Z', 'var(--ink)') +
      scFill('M168 106L199 78L230 106Z') +
      scLine('M199 78V64', 4) +
      scFill('M199 62L216 68L199 74Z') +
      kaRoad()
    );
  },
  // A walker with a staff, and a waymark: no one faith's sign.
  faith: () =>
    kaHills +
    kaSun(196, 50) +
    scLine('M52 130V66', 7) +
    scFill('M28 58H70L82 70L70 82H28Z') +
    scLine('M38 70H62', 4, 'var(--paper)', 'stroke-dasharray="7 5"') +
    scFill('M108 130L116 64a14 14 0 0 1 28 0L154 130Z', 'var(--ink)') +
    '<circle cx="130" cy="38" r="10" fill="var(--ink)"/>' +
    scLine('M111 31Q130 20 149 31', 6, 'var(--orange)', 'stroke-linecap="round"') +
    scLine('M140 68L168 82', 7, 'var(--ink)', 'stroke-linecap="round"') +
    scLine('M170 48V130', 5, 'var(--orange)', 'stroke-linecap="round"') +
    kaRoad(),
};
const kindArt = (id) =>
  `<svg class="kn-art" viewBox="0 0 240 150" fill="none" aria-hidden="true">${KIND_ART[id]()}</svg>`;
