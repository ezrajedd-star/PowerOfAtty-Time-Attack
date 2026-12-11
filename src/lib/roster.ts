// Pre-registered drivers and cars: parsing a pasted list, and suggesting names in the terminal.
import type { Entry, RosterItem } from '../types';
import { norm } from './entries';

export interface ParsedRosterLine {
  driverName: string;
  car: string;
  attyCar: boolean;
}

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

/**
 * One driver per line: "Name, Car", "Name - Car", "Name | Car" or tab-separated
 * (pasted from a spreadsheet). The car is optional. Leading numbering ("1.", "2)")
 * and bullets are dropped. A trailing "*" marks a former Atty Jed Neri car.
 * Only the first separator splits, so a car like "Mazda MX-5" stays whole.
 */
export function parseRosterText(text: string): ParsedRosterLine[] {
  const out: ParsedRosterLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/^\s*(?:\d+\s*[.)]\s+|[-•*·]\s+)/, '').trim();
    if (!line) continue;
    let attyCar = false;
    if (/\*\s*$/.test(line)) {
      attyCar = true;
      line = line.replace(/\s*\*+\s*$/, '');
    }
    let parts: string[];
    if (line.includes('\t')) parts = line.split('\t').map(clean).filter(Boolean);
    else {
      const sep = [' | ', ' - ', ' – ', ' — ', ','].find(s => line.includes(s));
      parts = sep ? [line.slice(0, line.indexOf(sep)), line.slice(line.indexOf(sep) + sep.length)] : [line];
    }
    const driverName = clean(parts[0] ?? '').slice(0, 60);
    const car = clean(parts.slice(1).join(' ')).slice(0, 60);
    if (!driverName) continue;
    out.push({ driverName, car, attyCar });
  }
  return out;
}

const key = (driverName: string, car: string) => `${norm(driverName)}|${norm(car)}`;

/** Drops lines already on the roster (same driver and car) and repeats within the paste. */
export function newRosterLines(lines: ParsedRosterLine[], roster: RosterItem[]): ParsedRosterLine[] {
  const seen = new Set(roster.map(r => key(r.driverName, r.car)));
  return lines.filter(l => {
    const k = key(l.driverName, l.car);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Pre-registered drivers not yet entered in this event: anyone already entered
 * with the same car (or, with no car on the list, entered at all) is left out.
 */
export function unenteredRoster(roster: RosterItem[], entries: Entry[]): RosterItem[] {
  const entered = new Set(entries.map(e => key(e.driverName, e.car)));
  const enteredDrivers = new Set(entries.map(e => norm(e.driverName)));
  return roster.filter(r => !entered.has(key(r.driverName, r.car)) && !(r.car === '' && enteredDrivers.has(norm(r.driverName))));
}

/** Pre-registered drivers not yet entered whose name matches the typed text. */
export function suggestRoster(roster: RosterItem[], entries: Entry[], text: string, limit = 6): RosterItem[] {
  const q = norm(text);
  if (!q) return [];
  const score = (r: RosterItem) => {
    const n = norm(r.driverName);
    if (n.startsWith(q)) return 0;
    if (n.split(' ').some(w => w.startsWith(q))) return 1;
    return n.includes(q) ? 2 : -1;
  };
  return unenteredRoster(roster, entries)
    .map(r => ({ r, s: score(r) }))
    .filter(x => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.r.driverName.localeCompare(b.r.driverName))
    .slice(0, limit)
    .map(x => x.r);
}
