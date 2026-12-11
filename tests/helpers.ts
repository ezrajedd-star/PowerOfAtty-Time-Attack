import type { CarClass } from '../src/lib/classes';
import type { Entry, Lap } from '../src/types';

let seq = 0;

export function lap(session: number, lapNumber: number, timeMs: number | 'DNF' | 'DNS', penaltySec = 0, extra: Partial<Lap> = {}): Lap {
  const status = typeof timeMs === 'number' ? 'time' : timeMs;
  return {
    session,
    lapNumber,
    status,
    timeMs: typeof timeMs === 'number' ? timeMs : null,
    penaltySec,
    excluded: false,
    enteredAt: session * 1000 + lapNumber,
    ...extra,
  };
}

export function entry(id: string, carNumber: string, driverName: string, cls: CarClass, laps: Lap[] = [], extra: Partial<Entry> = {}): Entry {
  const map: Record<string, Lap> = {};
  for (const l of laps) map[`${id}-s${l.session}l${l.lapNumber}-${seq++}`] = l;
  return { id, carNumber, driverName, car: 'Car', class: cls, isHidden: false, attyCar: false, laps: map, ...extra };
}
