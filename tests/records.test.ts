import { describe, expect, it } from 'vitest';
import { rankRecords, secondsTextToMs, type TrackRecord } from '../src/lib/records';
import { KARTZONE_TOP_30 } from '../src/seed/kartzoneRecords';
import { ROTA_2025_RESULTS } from '../src/seed/rotaTimeAttack2025';
import { isCarClass } from '../src/lib/classes';

const rec = (id: string, timeMs: number, isHidden = false): TrackRecord => ({ id, driver: id, car: '', timeMs, year: 2024, class: 'Open', isHidden });

describe('rankRecords', () => {
  it('ranks shown records by time, ties share a place, hidden last without a place', () => {
    const out = rankRecords([rec('c', 30_000), rec('a', 29_000), rec('h', 1_000, true), rec('b', 30_000), rec('d', 31_000)]);
    expect(out.map(r => [r.record.id, r.place])).toEqual([['a', 1], ['b', 2], ['c', 2], ['d', 4], ['h', null]]);
  });
});

describe('seed data', () => {
  it('parses printed seconds', () => {
    expect(secondsTextToMs('29.313')).toBe(29_313);
    expect(secondsTextToMs('33.5')).toBe(33_500);
  });
  it('Kartzone list is 30 records in the printed order', () => {
    const ms = KARTZONE_TOP_30.map(r => secondsTextToMs(r.time));
    expect(ms).toHaveLength(30);
    expect([...ms].sort((a, b) => a - b)).toEqual(ms);
  });
  it('2025 results use valid classes and plausible times', () => {
    expect(ROTA_2025_RESULTS).toHaveLength(31);
    for (const r of ROTA_2025_RESULTS) {
      expect(isCarClass(r.cls)).toBe(true);
      expect(secondsTextToMs(r.best)).toBeGreaterThan(29_000);
      expect(secondsTextToMs(r.best)).toBeLessThan(39_000);
    }
  });
});
