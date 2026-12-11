import { describe, expect, it } from 'vitest';
import { newRosterLines, parseRosterText, suggestRoster } from '../src/lib/roster';
import type { RosterItem } from '../src/types';
import { entry } from './helpers';

describe('parseRosterText', () => {
  it('reads comma, dash, pipe and tab separated lines, car optional', () => {
    expect(parseRosterText('Juan Dela Cruz, Civic EK\nMaria Santos - Lancer Evo IX\nAna Lim | Mazda MX-5\nBen Go\tBRZ\nPedro Reyes\n\n')).toEqual([
      { driverName: 'Juan Dela Cruz', car: 'Civic EK', attyCar: false },
      { driverName: 'Maria Santos', car: 'Lancer Evo IX', attyCar: false },
      { driverName: 'Ana Lim', car: 'Mazda MX-5', attyCar: false },
      { driverName: 'Ben Go', car: 'BRZ', attyCar: false },
      { driverName: 'Pedro Reyes', car: '', attyCar: false },
    ]);
  });

  it('keeps dashes inside car names and drops numbering and bullets', () => {
    expect(parseRosterText('1. Ana Lim, Mazda MX-5\n2) Ben  Go - Evo - IX\n• Cy Tan')).toEqual([
      { driverName: 'Ana Lim', car: 'Mazda MX-5', attyCar: false },
      { driverName: 'Ben Go', car: 'Evo - IX', attyCar: false },
      { driverName: 'Cy Tan', car: '', attyCar: false },
    ]);
  });

  it('marks a trailing * as an Atty car', () => {
    expect(parseRosterText('Jo Neri, Civic EG *\nKim Uy*')).toEqual([
      { driverName: 'Jo Neri', car: 'Civic EG', attyCar: true },
      { driverName: 'Kim Uy', car: '', attyCar: true },
    ]);
  });
});

const roster: RosterItem[] = [
  { id: 'r1', driverName: 'Juan Dela Cruz', car: 'Civic EK', attyCar: false },
  { id: 'r2', driverName: 'Maria Santos', car: '', attyCar: false },
  { id: 'r3', driverName: 'Jo Neri', car: 'Civic EG', attyCar: true },
];

describe('newRosterLines', () => {
  it('skips drivers already listed with the same car, and repeats in the paste', () => {
    const lines = parseRosterText('juan dela cruz, civic ek\nJuan Dela Cruz, Integra\nAna Lim\nAna Lim');
    expect(newRosterLines(lines, roster).map(l => `${l.driverName}/${l.car}`)).toEqual(['Juan Dela Cruz/Integra', 'Ana Lim/']);
  });
});

describe('suggestRoster', () => {
  it('matches name prefixes and words', () => {
    expect(suggestRoster(roster, [], 'jo').map(r => r.id)).toEqual(['r3']);
    expect(suggestRoster(roster, [], 'cruz').map(r => r.id)).toEqual(['r1']);
    expect(suggestRoster(roster, [], '')).toEqual([]);
  });

  it('leaves out drivers already entered with that car', () => {
    const entered = [{ ...entry('e1', '7', 'Juan Dela Cruz', 'Street', []), car: 'Civic EK' }, entry('e2', '8', 'Maria Santos', 'Mod', [])];
    expect(suggestRoster(roster, entered, 'a').map(r => r.id)).toEqual([]);
    expect(suggestRoster(roster, entered, 'jo').map(r => r.id)).toEqual(['r3']);
  });
});
