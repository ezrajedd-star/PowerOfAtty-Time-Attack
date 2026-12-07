import { CLASSES } from './classes';
import type { Entry } from '../types';

export function norm(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** An entry is identified by car number + driver + class (car numbers are shared). */
export function sameEntryKey(a: Pick<Entry, 'carNumber' | 'driverName' | 'class'>, b: Pick<Entry, 'carNumber' | 'driverName' | 'class'>): boolean {
  return norm(a.carNumber) === norm(b.carNumber) && norm(a.driverName) === norm(b.driverName) && a.class === b.class;
}

export function findEntry(entries: Entry[], key: Pick<Entry, 'carNumber' | 'driverName' | 'class'>): Entry | undefined {
  return entries.find(e => sameEntryKey(e, key));
}

/** Suggestions while typing a car number (prefix) or driver name (any word prefix / substring). */
export function suggestEntries(entries: Entry[], field: 'carNumber' | 'driverName', text: string, limit = 6): Entry[] {
  const q = norm(text);
  if (!q) return [];
  const score = (e: Entry): number => {
    if (field === 'carNumber') {
      const c = norm(e.carNumber);
      return c === q ? 0 : c.startsWith(q) ? 1 : -1;
    }
    const n = norm(e.driverName);
    if (n.startsWith(q)) return 0;
    if (n.split(' ').some(w => w.startsWith(q))) return 1;
    return n.includes(q) ? 2 : -1;
  };
  return entries
    .map(e => ({ e, s: score(e) }))
    .filter(x => x.s >= 0)
    .sort(
      (a, b) =>
        a.s - b.s ||
        a.e.carNumber.localeCompare(b.e.carNumber, undefined, { numeric: true }) ||
        a.e.driverName.localeCompare(b.e.driverName) ||
        CLASSES.indexOf(a.e.class) - CLASSES.indexOf(b.e.class),
    )
    .slice(0, limit)
    .map(x => x.e);
}
