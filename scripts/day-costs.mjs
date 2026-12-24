// Day costs (each city's dailyBudget: food, local transport and sights for one person a day, in
// local money) from one model, so cities compare fairly. See data/day-costs.json for the model.
//
//   node scripts/day-costs.mjs            # list cities outside the tolerance, cheapest first
//   node scripts/day-costs.mjs --write    # set every city's dailyBudget (and cashPerDay) from the model
//   node scripts/day-costs.mjs --write la-paz sucre   # only these
//
// check-data.mjs imports expectedDay() to flag a city whose day cost looks implausible.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async (p) => JSON.parse(await readFile(path.join(root, p), 'utf8'));

export async function costModel() {
  const [model, levels, costs, fresh] = await Promise.all([
    readJson('data/day-costs.json'),
    readJson('data/price-levels.json'),
    readJson('data/costs.json'),
    readJson('data/fx.json'),
  ]);
  const factor = {};
  for (const [f, ids] of Object.entries(model.factors))
    for (const id of ids) factor[id] = Number(f);
  const level = (country) => levels.manual?.[country]?.level ?? levels.levels?.[country]?.level;
  // Expected [thrifty, comfortable] in US dollars, or null when the country has no price level.
  const expectedDay = (c) => {
    const lv = level(c.country);
    if (!(lv > 0)) return null;
    const k = lv ** model.exponent * (factor[c.id] ?? 1),
      fee = model.fees[c.id]?.usd || 0;
    return model.base.map((b) => b * k + fee);
  };
  // The same rates the app shows (withFx in build.mjs), so a slide in a currency is noticed here.
  return { model, levels, fx: { ...costs.fx, ...fresh.rates }, factor, level, expectedDay };
}

// Two significant figures: 8,640 -> 8,600; 1,234,567 -> 1,200,000; 57.4 -> 57.
const nice = (n) => {
  const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p) * p;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const write = process.argv.includes('--write'),
    only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const { model, fx, expectedDay } = await costModel();
  const dir = path.join(root, 'data/cities');
  const rows = [];
  for (const f of (await readdir(dir)).filter((x) => x.endsWith('.json'))) {
    const file = path.join(dir, f),
      text = await readFile(file, 'utf8'),
      c = JSON.parse(text),
      rate = fx[c.currency],
      exp = expectedDay(c);
    if (!exp || !rate) {
      console.log(`${c.id}: no price level or rate (${c.country}, ${c.currency})`);
      continue;
    }
    const now = c.dailyBudget.map((n) => n * rate),
      ratio = (now[0] + now[1]) / (exp[0] + exp[1]);
    rows.push({ c, now, exp, ratio });
    if (!write || (only.length && !only.includes(c.id))) continue;
    const next = exp.map((u) => nice(u / rate));
    if (c.cashPerDay) {
      const scale = (next[0] + next[1]) / (c.dailyBudget[0] + c.dailyBudget[1]);
      c.cashPerDay = c.cashPerDay.map((n, i) => Math.min(next[i], nice(n * scale)));
    }
    c.dailyBudget = next;
    // Keep the file's own layout: swap just the two arrays.
    let out = text.replace(/("dailyBudget":\s*)\[[^\]]*\]/, `$1[${next.join(', ')}]`);
    if (c.cashPerDay)
      out = out.replace(/("cashPerDay":\s*)\[[^\]]*\]/, `$1[${c.cashPerDay.join(', ')}]`);
    await writeFile(file, out);
  }
  const [lo, hi] = model.tolerance,
    off = rows.filter((r) => r.ratio < lo || r.ratio > hi).sort((a, b) => a.ratio - b.ratio);
  for (const r of off)
    console.log(
      `${r.c.id.padEnd(22)} now US$${r.now.map(Math.round).join('–')}  expected US$${r.exp.map(Math.round).join('–')}  x${r.ratio.toFixed(2)}`,
    );
  console.log(
    `${rows.length} cities, ${off.length} outside x${lo}–x${hi}${write ? ' (before rewrite)' : ''}`,
  );
}
