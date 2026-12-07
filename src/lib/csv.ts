import { buildBoard, lapLabel, lapViews, type EntryResult } from './standings';
import { formatGap, formatTime } from './timeUtils';
import type { Entry, RaceEvent } from '../types';

function cell(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function row(values: (string | number | null | undefined)[]): string {
  return values.map(cell).join(',');
}

function resultCells(r: EntryResult) {
  return {
    pos: r.position ?? '',
    best: r.bestMs !== null ? formatTime(r.bestMs) : r.noTimeLabel ?? '',
    from: r.best ? lapLabel(r.best) : '',
    penalty: r.best ? r.best.penaltySec : '',
    gap: r.gapMs !== null ? (r.position === 1 ? '' : formatGap(r.gapMs)) : '',
    interval: r.intervalMs !== null ? formatGap(r.intervalMs) : '',
  };
}

/** Final standings (overall, with class position) followed by every lap row. */
export function buildEventCsv(event: Pick<RaceEvent, 'name' | 'date' | 'venue' | 'status'>, entries: Entry[]): string {
  const board = buildBoard(entries);
  const classPos = new Map<string, number | null>();
  for (const c of board.byClass) for (const r of c.results) classPos.set(r.entry.id, r.position);

  const lines: string[] = [];
  lines.push(row(['Event', event.name]), row(['Date', event.date]), row(['Venue', event.venue]));
  lines.push(row(['Status', event.status === 'final' ? 'FINAL RESULTS' : 'PROVISIONAL']), '');

  lines.push('STANDINGS');
  lines.push(row(['Pos', 'Class Pos', 'Car #', 'Driver', 'Car', 'Class', 'Best Lap', 'From', 'Penalty (s)', 'Gap', 'Interval', 'Laps Run']));
  for (const r of board.overall) {
    const c = resultCells(r);
    lines.push(
      row([c.pos, classPos.get(r.entry.id) ?? '', r.entry.carNumber, r.entry.driverName, r.entry.car, r.entry.class, c.best, c.from, c.penalty, c.gap, c.interval, r.lapsRun]),
    );
  }

  lines.push('', 'LAPS');
  lines.push(row(['Car #', 'Driver', 'Car', 'Class', 'Hidden', 'Session', 'Lap', 'Status', 'Time', 'Penalty (s)', 'Corrected', 'Excluded', 'Counts']));
  const sorted = [...entries].sort(
    (a, b) => a.carNumber.localeCompare(b.carNumber, undefined, { numeric: true }) || a.driverName.localeCompare(b.driverName) || a.class.localeCompare(b.class),
  );
  for (const e of sorted) {
    for (const v of lapViews(e.laps)) {
      lines.push(
        row([
          e.carNumber, e.driverName, e.car, e.class, e.isHidden ? 'yes' : '', v.session, v.lapNumber, v.status,
          v.timeMs !== null ? formatTime(v.timeMs) : '', v.status === 'time' ? v.penaltySec : '',
          v.correctedMs !== null ? formatTime(v.correctedMs) : '', v.excluded ? 'yes' : '', v.counts && !e.isHidden ? 'yes' : '',
        ]),
      );
    }
  }
  return lines.join('\r\n') + '\r\n';
}

export function csvFileName(event: Pick<RaceEvent, 'name' | 'date'>): string {
  const slug = `${event.date}_${event.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return `power_of_atty_${slug || 'event'}.csv`;
}
