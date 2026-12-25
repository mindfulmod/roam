// What opens from the low face on Today (src/athome.js). Only that tap needs it, so it comes with
// the last script.

// Food that tastes like home, as a Maps search, by home country. Our own picks.
const HM_TASTE = {
  Canada: ['Brunch', 'Diner'],
  'United States': ['Diner', 'Burger'],
  Mexico: ['Mexican food', 'Tacos'],
  Colombia: ['Latin American food', 'Arepas'],
  Peru: ['Peruvian food', 'Ceviche'],
  Brazil: ['Brazilian food', 'Churrasco'],
  'United Kingdom': ['Full breakfast', 'Pub'],
  Ireland: ['Full breakfast', 'Irish pub'],
  France: ['French bakery', 'Bistro'],
  Netherlands: ['Bakery', 'Pancakes'],
  Germany: ['German bakery', 'Beer garden'],
  Spain: ['Tapas', 'Spanish food'],
  'United Arab Emirates': ['Lebanese food', 'Shawarma'],
  India: ['Indian food', 'Vegetarian thali'],
  Singapore: ['Hawker food', 'Chinese food'],
  'Hong Kong SAR': ['Cantonese food', 'Dim sum'],
  'South Korea': ['Korean food', 'Korean BBQ'],
  Japan: ['Japanese food', 'Ramen'],
  Australia: ['Brunch', 'Flat white'],
  'New Zealand': ['Brunch', 'Flat white'],
  'South Africa': ['Brunch', 'Grill'],
  Kenya: ['African food', 'Indian food'],
  Nigeria: ['African food', 'Nigerian food'],
};

// "Go easy today": the low face's sheet. Call when you both are up, a taste of home, a calm spot.
function hmComfortHtml(cid) {
  const c = C[cid],
    t = hmDiff(c),
    home = budgetOrigin(),
    taste = [...(HM_TASTE[home?.country] || []), 'Bakery', 'Supermarket']
      .filter((x, j, a) => a.indexOf(x) === j)
      .slice(0, 4),
    maps = (q) =>
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q + ' near me')}`;
  const call =
    t && t.diff !== 0
      ? `${hmLanesHtml(c, t.diff, t.home)}${hmCallLine(c, t.diff, t.home)}`
      : `<p class="hm-call">${icon('phone')}<span><b>Same clock as home</b></span></p>`;
  return `<div class="hm-sheet"><h2>Go easy today</h2><p class="hm-lead">Missing home is normal. It often passes in a day or two.</p><section class="hm-part"><h3>${icon('phone')}Call someone</h3>${call}</section><section class="hm-part"><h3>${icon('food')}A taste of home</h3><div class="hm-tastes">${taste.map((q) => external(maps(q), `${esc(q)} ↗`, 'hm-chip')).join('')}</div></section><section class="hm-part"><h3>${icon('cup')}Somewhere calm</h3><button type="button" class="btn light small" data-action="hm-calm" data-id="${cid}">${icon('bench')} Near me</button></section><p class="hm-tip">${icon('walk')}<span>Keep small habits: the same coffee, a walk, an early night.</span></p></div>`;
}
