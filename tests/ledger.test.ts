import { describe, expect, it } from 'vitest';
import { lapVerdict, ledgerRows } from '../src/lib/ledger';
import { entry, lap } from './helpers';

const verdicts = (rows: ReturnType<typeof ledgerRows>) =>
  rows.map(r => `S${r.lap.session}L${r.lap.lapNumber} ${lapVerdict(r.entry, r.lap, r.best).text}`);

describe('ledger', () => {
  it('lists every input newest first, across entries', () => {
    const a = entry('a', '7', 'Ann', 'Street', [lap(1, 1, 50_000, 0, { enteredAt: 100 }), lap(1, 2, 49_000, 0, { enteredAt: 300 })]);
    const b = entry('b', '9', 'Ben', 'Mod', [lap(1, 1, 48_000, 0, { enteredAt: 200 })]);
    expect(ledgerRows([a, b]).map(r => `${r.entry.carNumber}@${r.lap.enteredAt}`)).toEqual(['7@300', '9@200', '7@100']);
  });

  it('says which laps are in the results, and why not', () => {
    const e = entry('a', '7', 'Ann', 'Street', [
      lap(1, 1, 50_000),
      lap(1, 2, 49_000, 2), // 51.000 corrected
      lap(1, 3, 'DNF'),
      lap(2, 1, 48_500),
      lap(2, 2, 47_000, 0, { excluded: true }),
    ]);
    const v = verdicts(ledgerRows([e])).sort();
    expect(v).toEqual(['S1L1 Included', 'S1L2 Included', 'S1L3 DNF', 'S2L1 Best lap', 'S2L2 Excluded'].sort());
  });

  it('flags a 4th lap until one is excluded', () => {
    const e = entry('a', '7', 'Ann', 'Street', [lap(1, 1, 50_000), lap(1, 2, 49_000), lap(1, 3, 49_500), lap(1, 4, 48_000)]);
    const fourth = ledgerRows([e]).find(r => r.lap.lapNumber === 4)!;
    expect(lapVerdict(fourth.entry, fourth.lap, fourth.best)).toMatchObject({ included: false, tone: 'warn' });
  });

  it('marks every lap of a hidden entry as not included', () => {
    const e = entry('a', '7', 'Ann', 'Street', [lap(1, 1, 50_000)], { isHidden: true });
    const [r] = ledgerRows([e]);
    expect(lapVerdict(r.entry, r.lap, r.best)).toMatchObject({ included: false, text: 'Hidden entry' });
  });
});
