import { bestLap, lapViews, type LapView } from './standings';
import type { Entry } from '../types';

export type Verdict = { included: boolean; text: string; tone: 'best' | 'ok' | 'warn' | 'off' };

export interface LedgerRow {
  entry: Entry;
  lap: LapView;
  best: boolean;
}

/** Whether a lap counts toward the entry's result, in the words the ledger shows. Same rules as the board. */
export function lapVerdict(entry: Entry, lap: LapView, best: boolean): Verdict {
  if (entry.isHidden) return { included: false, text: 'Hidden entry', tone: 'off' };
  if (lap.excluded) return { included: false, text: 'Excluded', tone: 'off' };
  if (lap.overLimit) return { included: false, text: '4th lap: pick one to exclude', tone: 'warn' };
  if (lap.status !== 'time') return { included: false, text: lap.status, tone: 'off' };
  if (best) return { included: true, text: 'Best lap', tone: 'best' };
  return { included: true, text: 'Included', tone: 'ok' };
}

/** Every lap of every entry, newest input first. */
export function ledgerRows(entries: Entry[]): LedgerRow[] {
  const out: LedgerRow[] = [];
  for (const entry of entries) {
    const views = lapViews(entry.laps);
    const bestId = bestLap(views)?.id;
    for (const lap of views) out.push({ entry, lap, best: lap.id === bestId });
  }
  return out.sort((a, b) => b.lap.enteredAt - a.lap.enteredAt || b.lap.id.localeCompare(a.lap.id));
}
