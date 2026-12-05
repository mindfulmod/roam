// The weekly exchange-rate refresh (scripts/refresh-fx.mjs), fed made-up answers from each source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBoc, parseEcb, parseCommunity, combine } from '../scripts/refresh-fx.mjs';

const boc = parseBoc({
  observations: [
    { d: '2026-12-03', FXUSDCAD: { v: '1.39' }, FXJPYCAD: { v: '0.0092' } },
    {
      d: '2026-12-04',
      FXUSDCAD: { v: '1.40' },
      FXJPYCAD: { v: '0.0093' },
      FXEURCAD: { v: '1.61' },
      FXHKDCAD: { v: '0.18' },
    },
  ],
});
const ecb = parseEcb(
  `<Cube time='2026-12-04'><Cube currency='USD' rate='1.15'/><Cube currency='JPY' rate='173.0'/><Cube currency='THB' rate='38.0'/></Cube>`,
);
const community = parseCommunity({
  date: '2026-12-05',
  usd: { jpy: 150.5, vnd: 25000, kes: 129, eur: 0.87 },
});
const need = ['USD', 'CAD', 'JPY', 'EUR', 'THB', 'AED', 'MOP', 'VND', 'KES', 'XXX'];

test('parses each source into US dollars per unit', () => {
  assert.equal(boc.date, '2026-12-04');
  assert.ok(Math.abs(boc.usd.CAD - 1 / 1.4) < 1e-9);
  assert.ok(Math.abs(boc.usd.JPY - 0.0093 / 1.4) < 1e-9);
  assert.ok(Math.abs(ecb.usd.THB - 1.15 / 38) < 1e-9);
  assert.equal(ecb.usd.EUR, 1.15);
  assert.ok(Math.abs(community.usd.VND - 1 / 25000) < 1e-12);
  assert.equal(parseBoc({}), null);
  assert.equal(parseEcb('<html>down</html>'), null);
});

test('official first, then pegs, then the open feed; unknown kept out', () => {
  const r = combine({ need, boc, ecb, community });
  assert.equal(r.date, '2026-12-04');
  assert.equal(r.from.JPY, 'boc');
  assert.equal(r.from.THB, 'ecb');
  assert.equal(r.from.AED, 'peg');
  assert.equal(r.rates.AED, Number((1 / 3.6725).toPrecision(4)));
  assert.equal(r.from.MOP, 'peg');
  assert.equal(r.from.VND, 'community');
  assert.equal(r.rates.XXX, undefined);
});

test('a big jump is held back for a person to check', () => {
  const r = combine({ need, boc, ecb, community, prev: { KES: 0.02 } });
  assert.equal(r.rates.KES, undefined, 'left to the fixed rate, dated as such');
  assert.equal(r.from.KES, undefined);
  assert.match(r.held.join(), /KES/);
});

test('the open feed is dropped when it disagrees with the Bank of Canada', () => {
  const bad = parseCommunity({ date: '2026-12-05', usd: { jpy: 100, vnd: 25000 } });
  const r = combine({ need, boc, ecb, community: bad });
  assert.equal(r.rates.VND, undefined);
  assert.match(r.notes.join(), /dropped/);
});

test('official sources that disagree, or none at all, stop the refresh', () => {
  const off = parseEcb(
    `<Cube time='2026-12-04'><Cube currency='USD' rate='1.15'/><Cube currency='JPY' rate='120'/></Cube>`,
  );
  assert.throws(() => combine({ need, boc, ecb: off, community }), /disagree on JPY/);
  assert.throws(() => combine({ need, boc: null, ecb: null, community }), /Neither/);
});
