// The one ranking calculation. The board, the big-screen mode and the CSV export all
// call computeStandings / buildBoard so they can never disagree.
import { CLASSES, type CarClass } from './classes';
import { correctedTime } from './timeUtils';
import type { Entry, Lap, LapStatus } from '../types';

export const LAPS_PER_SESSION = 3;

export interface LapView {
  id: string;
  session: number;
  lapNumber: number;
  status: LapStatus;
  timeMs: number | null;
  penaltySec: number;
  /** timeMs + penalty; null for DNF/DNS. */
  correctedMs: number | null;
  excluded: boolean;
  enteredAt: number;
  /**
   * True when the lap is one of the (at most 3) laps that count in its session.
   * A DNF/DNS can occupy a slot, but never sets a time.
   */
  inSlot: boolean;
  /** Not excluded, but beyond the 3 slots because the operator hasn't chosen yet. */
  overLimit: boolean;
  /** A timed lap that can be the entry's result. */
  counts: boolean;
}

export interface EntryResult {
  entry: Entry;
  laps: LapView[];
  best: LapView | null;
  bestMs: number | null;
  /** Competition rank (1, 2, 2, 4); null when the entry has no counting lap. */
  position: number | null;
  gapMs: number | null;
  intervalMs: number | null;
  lapsRun: number;
  /** Shown instead of a time when there is no counting lap. */
  noTimeLabel: 'NO TIME' | 'DNF' | 'DNS' | null;
  /** Sessions where the operator still has to choose a lap to exclude. */
  sessionsNeedingExclusion: number[];
}

function lapOrder(a: { lapNumber: number; enteredAt: number; id: string }, b: { lapNumber: number; enteredAt: number; id: string }) {
  return a.lapNumber - b.lapNumber || a.enteredAt - b.enteredAt || a.id.localeCompare(b.id);
}

/** Every lap of an entry, ordered by session then lap, with its counting state. */
export function lapViews(laps: Record<string, Lap>): LapView[] {
  const bySession = new Map<number, LapView[]>();
  for (const [id, lap] of Object.entries(laps ?? {})) {
    const view: LapView = {
      id,
      session: lap.session,
      lapNumber: lap.lapNumber,
      status: lap.status,
      timeMs: lap.status === 'time' ? lap.timeMs : null,
      penaltySec: lap.penaltySec ?? 0,
      correctedMs: lap.status === 'time' && lap.timeMs != null ? correctedTime(lap.timeMs, lap.penaltySec ?? 0) : null,
      excluded: !!lap.excluded,
      enteredAt: lap.enteredAt ?? 0,
      inSlot: false,
      overLimit: false,
      counts: false,
    };
    const list = bySession.get(lap.session) ?? [];
    list.push(view);
    bySession.set(lap.session, list);
  }
  const out: LapView[] = [];
  for (const session of [...bySession.keys()].sort((a, b) => a - b)) {
    const list = bySession.get(session)!.sort(lapOrder);
    // Never more than 3 slots: the first 3 laps entered that the operator hasn't excluded.
    let used = 0;
    for (const v of list) {
      if (v.excluded) continue;
      if (used < LAPS_PER_SESSION) {
        v.inSlot = true;
        used++;
      } else {
        v.overLimit = true;
      }
      v.counts = v.inSlot && v.status === 'time' && v.correctedMs !== null;
    }
    out.push(...list);
  }
  return out;
}

export function sessionsNeedingExclusion(laps: Record<string, Lap>): number[] {
  const counts = new Map<number, number>();
  for (const lap of Object.values(laps ?? {})) {
    if (!lap.excluded) counts.set(lap.session, (counts.get(lap.session) ?? 0) + 1);
  }
  return [...counts.entries()].filter(([, n]) => n > LAPS_PER_SESSION).map(([s]) => s).sort((a, b) => a - b);
}

/** Best counting lap: lowest corrected time; on a tie, the one set first. */
export function bestLap(views: LapView[]): LapView | null {
  let best: LapView | null = null;
  for (const v of views) {
    if (!v.counts) continue;
    if (!best || v.correctedMs! < best.correctedMs! || (v.correctedMs === best.correctedMs && v.enteredAt < best.enteredAt)) best = v;
  }
  return best;
}

function noTimeLabel(views: LapView[]): EntryResult['noTimeLabel'] {
  const real = views.filter(v => !v.excluded);
  if (real.length === 0) return 'NO TIME';
  if (real.every(v => v.status === 'DNS')) return 'DNS';
  if (real.every(v => v.status === 'DNF' || v.status === 'DNS')) return 'DNF';
  return 'NO TIME';
}

function compareCarNumbers(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Rank a set of entries (hidden entries are dropped). Ties share a position
 * (standard competition ranking: 1, 2, 2, 4). Entries with no counting lap come
 * last, unranked.
 */
export function computeStandings(entries: Entry[]): EntryResult[] {
  const results: EntryResult[] = entries
    .filter(e => !e.isHidden)
    .map(entry => {
      const laps = lapViews(entry.laps);
      const best = bestLap(laps);
      return {
        entry,
        laps,
        best,
        bestMs: best?.correctedMs ?? null,
        position: null,
        gapMs: null,
        intervalMs: null,
        lapsRun: laps.filter(v => !v.excluded && v.status !== 'DNS').length,
        noTimeLabel: best ? null : noTimeLabel(laps),
        sessionsNeedingExclusion: sessionsNeedingExclusion(entry.laps),
      };
    });

  const timed = results.filter(r => r.bestMs !== null);
  const untimed = results.filter(r => r.bestMs === null);
  timed.sort(
    (a, b) =>
      a.bestMs! - b.bestMs! ||
      a.best!.enteredAt - b.best!.enteredAt ||
      compareCarNumbers(a.entry.carNumber, b.entry.carNumber) ||
      a.entry.driverName.localeCompare(b.entry.driverName),
  );
  untimed.sort(
    (a, b) => compareCarNumbers(a.entry.carNumber, b.entry.carNumber) || a.entry.driverName.localeCompare(b.entry.driverName),
  );

  const leader = timed[0]?.bestMs ?? 0;
  timed.forEach((r, i) => {
    const prev = timed[i - 1];
    r.position = prev && prev.bestMs === r.bestMs ? prev.position : i + 1;
    r.gapMs = r.bestMs! - leader;
    r.intervalMs = prev ? r.bestMs! - prev.bestMs! : null;
  });

  return [...timed, ...untimed];
}

export interface ClassBoard {
  cls: CarClass;
  results: EntryResult[];
}

export interface Board {
  overall: EntryResult[];
  byClass: ClassBoard[];
}

/** Overall ranking plus one ranking per class (classes with no visible entries left out). */
export function buildBoard(entries: Entry[]): Board {
  const visible = entries.filter(e => !e.isHidden);
  return {
    overall: computeStandings(visible),
    byClass: CLASSES.map(cls => ({ cls, results: computeStandings(visible.filter(e => e.class === cls)) })).filter(
      c => c.results.length > 0,
    ),
  };
}

/** "S3 L2" */
export function lapLabel(v: { session: number; lapNumber: number }): string {
  return `S${v.session} L${v.lapNumber}`;
}

/** The lap number the terminal suggests next for an entry in a session. */
export function nextLapNumber(laps: Record<string, Lap>, session: number): number {
  let max = 0;
  for (const lap of Object.values(laps ?? {})) if (lap.session === session) max = Math.max(max, lap.lapNumber);
  return max + 1;
}

export function lapsInSession(laps: Record<string, Lap>, session: number): number {
  return Object.values(laps ?? {}).filter(l => l.session === session).length;
}

/**
 * The lap changes for "exclude this lap". If excluding it would leave fewer than 3
 * laps in the session, the previously excluded lap(s) come back (a swap).
 * Returns lapId -> new excluded flag, only for laps that change.
 */
export function excludeLapChanges(laps: Record<string, Lap>, lapId: string): Record<string, boolean> {
  const target = laps[lapId];
  if (!target || target.excluded) return {};
  const session = Object.entries(laps).filter(([, l]) => l.session === target.session);
  if (session.length <= LAPS_PER_SESSION) return {};
  const changes: Record<string, boolean> = { [lapId]: true };
  const included = session.filter(([, l]) => !l.excluded).length - 1;
  if (included < LAPS_PER_SESSION) {
    // Bring back the excluded laps, most recently entered first, until 3 count again.
    const excluded = session.filter(([id, l]) => l.excluded && id !== lapId).sort(([, a], [, b]) => b.enteredAt - a.enteredAt);
    let need = LAPS_PER_SESSION - included;
    for (const [id] of excluded) {
      if (need-- <= 0) break;
      changes[id] = false;
    }
  }
  return changes;
}
