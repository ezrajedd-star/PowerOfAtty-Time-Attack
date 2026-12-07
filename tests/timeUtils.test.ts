import { describe, expect, it } from 'vitest';
import { correctedTime, formatGap, formatPenalty, formatTime, parseLapTime } from '../src/lib/timeUtils';

const ms = (m: string, s: string) => {
  const r = parseLapTime(m, s);
  if (!r.ok) throw new Error(r.error);
  return r.ms;
};
const err = (m: string, s: string) => {
  const r = parseLapTime(m, s);
  return r.ok ? null : r.error;
};

describe('parseLapTime', () => {
  it('reads SS.sss with the minutes box at 0', () => {
    expect(ms('0', '45.123')).toBe(45_123);
    expect(formatTime(ms('0', '45.123'))).toBe('0:45.123');
  });
  it('pads fewer than 3 decimals', () => {
    expect(ms('0', '45.1')).toBe(45_100);
    expect(ms('0', '45.12')).toBe(45_120);
    expect(ms('0', '45.')).toBe(45_000);
  });
  it('reads whole seconds', () => {
    expect(ms('0', '45')).toBe(45_000);
  });
  it('treats an empty minutes box as 0', () => {
    expect(ms('', '45.123')).toBe(45_123);
  });
  it('reads a full M:SS.sss typed into the seconds box, ignoring the minutes box', () => {
    expect(ms('0', '1:02.345')).toBe(62_345);
    expect(ms('5', '1:02.345')).toBe(62_345);
    expect(ms('0', '1:02.3')).toBe(62_300);
    expect(ms('0', '1:02')).toBe(62_000);
  });
  it('combines the minutes box with the seconds box', () => {
    expect(ms('1', '02.345')).toBe(62_345);
    expect(ms('1', '2.345')).toBe(62_345);
    expect(ms('2', '00.000')).toBe(120_000);
  });
  it('accepts a comma as decimal separator', () => {
    expect(ms('0', '45,123')).toBe(45_123);
  });
  it('rejects seconds of 60 or more when minutes are used', () => {
    expect(err('1', '60.000')).toMatch(/under 60/);
    expect(err('1', '75')).toMatch(/under 60/);
    expect(err('0', '1:60.000')).toMatch(/under 60/);
  });
  it('rejects empty and invalid input', () => {
    expect(err('0', '')).toBe('Enter a time');
    expect(err('0', '   ')).toBe('Enter a time');
    expect(err('0', 'abc')).not.toBeNull();
    expect(err('0', '45.1.2')).not.toBeNull();
    expect(err('0', '45.1234')).toMatch(/3 decimals/);
    expect(err('x', '45.1')).toMatch(/Minutes/);
    expect(err('0', '0')).toMatch(/more than zero/);
    expect(err('0', '1:2:3')).not.toBeNull();
    expect(err('0', '-45')).not.toBeNull();
  });
});

describe('formatTime', () => {
  it('always shows M:SS.sss with 3 decimals', () => {
    expect(formatTime(45_123)).toBe('0:45.123');
    expect(formatTime(45_000)).toBe('0:45.000');
    expect(formatTime(45_100)).toBe('0:45.100');
    expect(formatTime(5_007)).toBe('0:05.007');
    expect(formatTime(62_345)).toBe('1:02.345');
    expect(formatTime(600_000)).toBe('10:00.000');
    expect(formatTime(0)).toBe('0:00.000');
  });
  it('formats gaps and penalties', () => {
    expect(formatGap(0)).toBe('+0.000');
    expect(formatGap(512)).toBe('+0.512');
    expect(formatGap(12_050)).toBe('+12.050');
    expect(formatGap(62_003)).toBe('+1:02.003');
    expect(formatPenalty(2)).toBe('+2s');
    expect(formatPenalty(0)).toBe('');
  });
});

describe('correctedTime', () => {
  it('adds the penalty in whole seconds', () => {
    expect(correctedTime(45_123, 0)).toBe(45_123);
    expect(correctedTime(45_123, 2)).toBe(47_123);
    expect(formatTime(correctedTime(58_500, 3))).toBe('1:01.500');
  });
});
