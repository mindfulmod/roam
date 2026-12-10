// Rain days a month (scripts/fetch-rain-days.mjs, scripts/fetch-climate.mjs): a rain gauge's
// days with 1 mm or more, flagged readings dropped, thin months refused, and the grid's
// fallback line picked to match the gauges.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stationMonths, calibrate, rainStations, km } from '../scripts/fetch-rain-days.mjs';
import { summarise, WET_STEPS, band } from '../scripts/fetch-climate.mjs';

// Ten years of a station: in every month, day 1 has 12.0 mm, day 2 has 0.8 mm (not a rain
// day), day 3 has 30 mm with a quality flag (dropped), the rest are dry.
function csv() {
  const rows = [
    '"STATION","DATE","LATITUDE","LONGITUDE","ELEVATION","NAME","PRCP","PRCP_ATTRIBUTES"',
  ];
  for (let y = 2015; y <= 2024; y++)
    for (let m = 1; m <= 12; m++) {
      const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
      for (let d = 1; d <= n; d++) {
        const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const [v, a] =
          d === 1
            ? ['120', ',,S']
            : d === 2
              ? ['8', ',,S']
              : d === 3
                ? ['300', ',X,S']
                : ['0', ',,S'];
        rows.push(`"JA000047662","${date}","35.7","139.8","36","TOKYO, JA","${v}","${a}"`);
      }
    }
  return rows.join('\n');
}

test('a station counts days with 1 mm or more and drops flagged readings', () => {
  const r = stationMonths(csv());
  assert.deepEqual(r.wet, Array(12).fill(1));
  assert.equal(r.mm[0], 13);
  assert.equal(r.years, 10);
});

test('a station with too few whole months is refused', () => {
  const thin = csv()
    .split('\n')
    .filter((l, i) => i === 0 || !/"20(1[5-9])-/.test(l))
    .join('\n');
  assert.equal(stationMonths(thin), null);
});

test('only stations that measured rain through the period are kept', () => {
  const st =
    'JA000047662  35.6830  139.7670   36.0    TOKYO                          GSN     47662\nXX000000001  35.0000  139.0000   10.0    OLD ONE\n';
  const inv =
    'JA000047662  35.6830  139.7670 PRCP 1961 2025\nXX000000001  35.0000  139.0000 PRCP 1950 1990\n';
  const s = rainStations(st, inv);
  assert.deepEqual(
    s.map((x) => x.id),
    ['JA000047662'],
  );
  assert.equal(s[0].name, 'TOKYO');
  assert.ok(Math.abs(km({ lat: 35.68, lon: 139.77 }, { lat: 35.0, lon: 139.0 }) - 102) < 3);
});

test('the grid line that best matches the gauges wins per band', () => {
  const pairs = Array.from({ length: 12 }, () => ({
    band: 'warm',
    station: Array(12).fill(10),
    grid: WET_STEPS.map((t) => Array(12).fill(t === 3 ? 10 : 20 - t)),
  }));
  assert.equal(calibrate(pairs).gridMm.warm, 3);
  assert.equal(band(35.7), 'warm');
  assert.equal(band(-5), 'tropics');
  assert.equal(band(51.5), 'cool');
});

test('the grid counts rain days at the line it is given', () => {
  const T = {},
    L = {},
    P = {};
  for (let y = 2015; y <= 2022; y++)
    for (let m = 1; m <= 12; m++)
      for (let d = 1; d <= 28; d++) {
        const k = `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
        T[k] = 20;
        L[k] = 10;
        P[k] = d <= 14 ? 1.5 : d <= 21 ? 4 : 0;
      }
  const j = {
    properties: { parameter: { T2M_MAX: T, T2M_MIN: L, PRECTOTCORR: P } },
    geometry: { coordinates: [0, 0, 0] },
  };
  assert.equal(summarise(j, 0).wet[0], 23);
  assert.equal(summarise(j, 0, 3).wet[0], 8);
  assert.equal(summarise(j, 0).steps[WET_STEPS.indexOf(3)][0], 8);
});

test('a report station that leaves dry days blank is read with fill', () => {
  const lines = csv().split('\n');
  const head = lines[0] + ',"TMAX","TMAX_ATTRIBUTES"';
  const body = lines
    .slice(1)
    .map((l) => (/,"0",",,S"$/.test(l) ? l.replace(/,"0",",,S"$/, ',"",""') : l) + ',"250",",,S"');
  const gappy = [head, ...body].join('\n');
  assert.equal(stationMonths(gappy), null);
  assert.deepEqual(stationMonths(gappy, true).wet, Array(12).fill(1));
});
