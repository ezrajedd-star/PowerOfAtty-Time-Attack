import { describe, expect, it } from 'vitest';
import {
  bestLap, buildBoard, computeStandings, excludeLapChanges, lapLabel, lapViews, nextLapNumber, sessionsNeedingExclusion,
} from '../src/lib/standings';
import { buildEventCsv } from '../src/lib/csv';
import { findEntry, suggestEntries } from '../src/lib/entries';
import type { Lap } from '../src/types';
import { entry, lap } from './helpers';

const lapsMap = (laps: Lap[]) => Object.fromEntries(laps.map((l, i) => [`l${i}`, l]));

describe('best lap', () => {
  it('uses the lowest corrected time across sessions', () => {
    const e = entry('a', '1', 'A', 'Street', [lap(1, 1, 50_000), lap(1, 2, 48_000, 3), lap(2, 1, 49_000), lap(3, 2, 47_500, 2)]);
    const [r] = computeStandings([e]);
    expect(r.bestMs).toBe(49_000); // 48.000+3 = 51.000, 47.500+2 = 49.500
    expect(lapLabel(r.best!)).toBe('S2 L1');
  });
  it('ignores DNF, DNS and excluded laps', () => {
    const e = entry('a', '1', 'A', 'Street', [
      lap(1, 1, 'DNF'),
      lap(1, 2, 'DNS'),
      lap(1, 3, 40_000, 0, { excluded: true }),
      lap(1, 4, 52_000),
    ]);
    const [r] = computeStandings([e]);
    expect(r.bestMs).toBe(52_000);
  });
  it('labels entries without a counting lap', () => {
    const rs = computeStandings([
      entry('a', '1', 'All DNF', 'Street', [lap(1, 1, 'DNF'), lap(1, 2, 'DNF')]),
      entry('b', '2', 'All DNS', 'Street', [lap(1, 1, 'DNS')]),
      entry('c', '3', 'Mixed', 'Street', [lap(1, 1, 'DNS'), lap(1, 2, 'DNF')]),
      entry('d', '4', 'Nothing', 'Street'),
      entry('e', '5', 'Timed', 'Street', [lap(1, 1, 50_000)]),
    ]);
    expect(rs.map(r => [r.entry.driverName, r.position, r.noTimeLabel])).toEqual([
      ['Timed', 1, null],
      ['All DNF', null, 'DNF'],
      ['All DNS', null, 'DNS'],
      ['Mixed', null, 'DNF'],
      ['Nothing', null, 'NO TIME'],
    ]);
  });
  it('leaves hidden (disqualified) entries out of the ranking', () => {
    const rs = computeStandings([
      entry('a', '1', 'Fast but hidden', 'Street', [lap(1, 1, 40_000)], { isHidden: true }),
      entry('b', '2', 'B', 'Street', [lap(1, 1, 50_000)]),
    ]);
    expect(rs).toHaveLength(1);
    expect(rs[0].entry.id).toBe('b');
    expect(rs[0].position).toBe(1);
    expect(rs[0].gapMs).toBe(0);
  });
  it('counts laps run without DNS or excluded laps', () => {
    const e = entry('a', '1', 'A', 'Street', [lap(1, 1, 50_000), lap(1, 2, 'DNF'), lap(1, 3, 'DNS'), lap(2, 1, 49_000)]);
    expect(computeStandings([e])[0].lapsRun).toBe(3);
  });
});

describe('3 counting laps per session', () => {
  it('counts only the first 3 laps when a 4th was entered and no lap is excluded yet', () => {
    const laps = lapsMap([lap(1, 1, 50_000), lap(1, 2, 51_000), lap(1, 3, 52_000), lap(1, 4, 45_000)]);
    const views = lapViews(laps);
    expect(views.map(v => v.counts)).toEqual([true, true, true, false]);
    expect(views[3].overLimit).toBe(true);
    expect(bestLap(views)!.correctedMs).toBe(50_000);
    expect(sessionsNeedingExclusion(laps)).toEqual([1]);
  });
  it('uses the operator choice once a lap is excluded', () => {
    const laps = lapsMap([lap(1, 1, 50_000), lap(1, 2, 51_000, 0, { excluded: true }), lap(1, 3, 52_000), lap(1, 4, 45_000)]);
    const views = lapViews(laps);
    expect(views.map(v => v.counts)).toEqual([true, false, true, true]);
    expect(bestLap(views)!.correctedMs).toBe(45_000);
    expect(sessionsNeedingExclusion(laps)).toEqual([]);
  });
  it('a DNF uses one of the 3 slots', () => {
    const laps = lapsMap([lap(1, 1, 'DNF'), lap(1, 2, 51_000), lap(1, 3, 52_000), lap(1, 4, 45_000)]);
    expect(bestLap(lapViews(laps))!.correctedMs).toBe(51_000);
  });
  it('the limit is per session', () => {
    const laps = lapsMap([lap(1, 1, 50_000), lap(1, 2, 51_000), lap(1, 3, 52_000), lap(2, 1, 53_000), lap(2, 2, 54_000), lap(2, 3, 55_000)]);
    expect(lapViews(laps).every(v => v.counts)).toBe(true);
    expect(sessionsNeedingExclusion(laps)).toEqual([]);
  });
  it('ranks with the first 3 laps until the operator chooses', () => {
    const a = entry('a', '1', 'A', 'Street', [lap(1, 1, 50_000), lap(1, 2, 51_000), lap(1, 3, 52_000), lap(1, 4, 40_000)]);
    const b = entry('b', '2', 'B', 'Street', [lap(1, 1, 45_000)]);
    expect(computeStandings([a, b]).map(r => r.entry.id)).toEqual(['b', 'a']);
    expect(computeStandings([a, b])[1].sessionsNeedingExclusion).toEqual([1]);
  });

  describe('excludeLapChanges', () => {
    it('excludes one lap when the session has 4', () => {
      const laps = { a: lap(1, 1, 1), b: lap(1, 2, 2), c: lap(1, 3, 3), d: lap(1, 4, 4) };
      expect(excludeLapChanges(laps, 'b')).toEqual({ b: true });
    });
    it('swaps: excluding another lap brings the earlier choice back', () => {
      const laps = { a: lap(1, 1, 1), b: lap(1, 2, 2, 0, { excluded: true }), c: lap(1, 3, 3), d: lap(1, 4, 4) };
      expect(excludeLapChanges(laps, 'd')).toEqual({ d: true, b: false });
    });
    it('does nothing with 3 laps or fewer', () => {
      const laps = { a: lap(1, 1, 1), b: lap(1, 2, 2), c: lap(1, 3, 3) };
      expect(excludeLapChanges(laps, 'a')).toEqual({});
    });
    it('never changes more than 2 laps (the Firestore rules limit)', () => {
      const laps = { a: lap(1, 1, 1), b: lap(1, 2, 2), c: lap(1, 3, 3), d: lap(1, 4, 4, 0, { excluded: true }), e: lap(1, 5, 5, 0, { excluded: true }) };
      const changes = excludeLapChanges(laps, 'a');
      expect(Object.keys(changes).length).toBeLessThanOrEqual(2);
      const after = Object.fromEntries(Object.entries(laps).map(([k, l]) => [k, { ...l, excluded: changes[k] ?? l.excluded }]));
      expect(Object.values(after).filter(l => !l.excluded)).toHaveLength(3);
    });
  });

  it('suggests the next lap number per session', () => {
    const laps = lapsMap([lap(1, 1, 1), lap(1, 2, 2), lap(2, 1, 3)]);
    expect(nextLapNumber(laps, 1)).toBe(3);
    expect(nextLapNumber(laps, 2)).toBe(2);
    expect(nextLapNumber(laps, 3)).toBe(1);
  });
});

describe('ranking', () => {
  it('shares positions on ties (1, 2, 2, 4) with gaps and intervals', () => {
    const rs = computeStandings([
      entry('a', '1', 'A', 'Street', [lap(1, 1, 50_000)]),
      entry('b', '2', 'B', 'Street', [lap(1, 1, 50_500)]),
      entry('c', '3', 'C', 'Street', [lap(1, 1, 49_500, 1)]), // 50.500 corrected: ties with B
      entry('d', '4', 'D', 'Street', [lap(1, 1, 51_000)]),
    ]);
    expect(rs.map(r => r.position)).toEqual([1, 2, 2, 4]);
    expect(rs.map(r => r.gapMs)).toEqual([0, 500, 500, 1000]);
    expect(rs.map(r => r.intervalMs)).toEqual([null, 500, 0, 500]);
  });
  it('ties for the lead share P1 and show +0.000', () => {
    const rs = computeStandings([
      entry('a', '1', 'A', 'Street', [lap(1, 1, 50_000)]),
      entry('b', '2', 'B', 'Street', [lap(1, 1, 50_000)]),
      entry('c', '3', 'C', 'Street', [lap(1, 1, 51_000)]),
    ]);
    expect(rs.map(r => r.position)).toEqual([1, 1, 3]);
    expect(rs.map(r => r.gapMs)).toEqual([0, 0, 1000]);
    expect(rs[1].intervalMs).toBe(0);
  });
  it('ranks overall and by class separately', () => {
    const entries = [
      entry('juan-street', '12', 'Juan', 'Street', [lap(1, 1, 52_000)]),
      entry('juan-mod', '12', 'Juan', 'Mod', [lap(1, 1, 48_000)]), // same driver, two classes
      entry('ana-street', '12', 'Ana', 'Street', [lap(1, 1, 51_000)]), // shares car #12
      entry('ben-ev', '7', 'Ben', 'EV', [lap(1, 1, 49_000)]),
      entry('cy-mod', '3', 'Cy', 'Mod', [lap(1, 1, 47_000)]),
      entry('hidden', '9', 'Dq', 'Street', [lap(1, 1, 30_000)], { isHidden: true }),
    ];
    const board = buildBoard(entries);
    expect(board.overall.map(r => [r.entry.id, r.position])).toEqual([
      ['cy-mod', 1], ['juan-mod', 2], ['ben-ev', 3], ['ana-street', 4], ['juan-street', 5],
    ]);
    expect(board.byClass.map(c => c.cls)).toEqual(['Street', 'Mod', 'EV']); // fixed order, empty classes hidden
    expect(board.byClass[0].results.map(r => [r.entry.id, r.position, r.gapMs])).toEqual([
      ['ana-street', 1, 0], ['juan-street', 2, 1000],
    ]);
    expect(board.byClass[1].results.map(r => [r.entry.id, r.position])).toEqual([['cy-mod', 1], ['juan-mod', 2]]);
    expect(board.byClass[2].results[0].position).toBe(1);
  });
  it('puts entries without a counting lap last, unranked', () => {
    const rs = computeStandings([entry('a', '1', 'A', 'Street'), entry('b', '2', 'B', 'Street', [lap(1, 1, 50_000)])]);
    expect(rs.map(r => [r.entry.id, r.position, r.gapMs])).toEqual([['b', 1, 0], ['a', null, null]]);
  });
});

describe('entries', () => {
  const entries = [
    entry('1', '12', 'Juan Dela Cruz', 'Street'),
    entry('2', '12', 'Ana Reyes', 'Street'),
    entry('3', '12', 'Juan Dela Cruz', 'Mod'),
    entry('4', '120', 'Ben Lim', 'EV'),
  ];
  it('identifies an entry by car number + driver + class', () => {
    expect(findEntry(entries, { carNumber: '12', driverName: ' juan  dela cruz ', class: 'Mod' })?.id).toBe('3');
    expect(findEntry(entries, { carNumber: '12', driverName: 'Juan Dela Cruz', class: 'EV' })).toBeUndefined();
  });
  it('suggests by car number prefix and driver name', () => {
    expect(suggestEntries(entries, 'carNumber', '12').map(e => e.id)).toEqual(['2', '1', '3', '4']);
    expect(suggestEntries(entries, 'driverName', 'dela').map(e => e.id)).toEqual(['1', '3']);
    expect(suggestEntries(entries, 'driverName', '')).toEqual([]);
  });
});

describe('CSV export', () => {
  it('contains standings and every lap, using the same standings', () => {
    const csv = buildEventCsv({ name: 'Round 1, "Test"', date: '2026-12-07', venue: 'Track', status: 'final' }, [
      entry('a', '12', 'Juan', 'Street', [lap(1, 1, 50_000, 2), lap(1, 2, 'DNF')]),
      entry('b', '7', 'Ben', 'EV', [lap(1, 1, 51_000)]),
    ]);
    expect(csv).toContain('"Round 1, ""Test"""');
    expect(csv).toContain('FINAL RESULTS');
    expect(csv).toContain('1,1,7,Ben,Car,EV,0:51.000,S1 L1,0,,,1');
    expect(csv).toContain('2,1,12,Juan,Car,Street,0:52.000,S1 L1,2,+1.000,+1.000,2');
    expect(csv).toContain('12,Juan,Car,Street,,1,1,time,0:50.000,2,0:52.000,,yes');
    expect(csv).toContain('12,Juan,Car,Street,,1,2,DNF,,,,,');
  });
});
