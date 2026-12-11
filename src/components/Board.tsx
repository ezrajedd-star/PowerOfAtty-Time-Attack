import { useEffect, useMemo, useRef, useState } from 'react';
import { EyeOff, Eye } from 'lucide-react';
import { buildBoard, type Board as BoardData } from '../lib/standings';
import { setEntryHidden } from '../data';
import type { Entry, RaceEvent } from '../types';
import ResultsTable, { type Highlights } from './ResultsTable';
import { btn, ClassBadge, errorMessage } from './ui';

export function useBoard(entries: Entry[]): BoardData {
  return useMemo(() => buildBoard(entries), [entries]);
}

/** Entry ids whose best lap improved since the last update (cleared after 3 s). */
export function useImproved(eventId: string | undefined, entries: Entry[], board: BoardData): Set<string> {
  const prev = useRef<{ eventId?: string; best: Map<string, number | null> } | null>(null);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  useEffect(() => {
    const now = new Map(board.overall.map(r => [r.entry.id, r.bestMs]));
    const before = prev.current;
    prev.current = { eventId, best: now };
    if (!before || before.eventId !== eventId || entries.length === 0) return;
    const improved = new Set<string>();
    for (const [id, ms] of now) {
      const old = before.best.get(id);
      if (ms !== null && old !== undefined && (old === null || ms < old)) improved.add(id);
    }
    if (improved.size === 0) return;
    setFlash(improved);
    const t = setTimeout(() => setFlash(new Set()), 3000);
    return () => clearTimeout(t);
  }, [board, eventId, entries.length]);
  return flash;
}

export function fastestIds(results: { entry: { id: string }; position: number | null }[]): Set<string> {
  return new Set(results.filter(r => r.position === 1).map(r => r.entry.id));
}

export default function Board({ event, entries, isStaff, canEdit }: { event: RaceEvent; entries: Entry[]; isStaff: boolean; canEdit: boolean }) {
  const [tab, setTab] = useState<'overall' | 'class'>('overall');
  const board = useBoard(entries);
  const flash = useImproved(event.id, entries, board);
  const hidden = entries.filter(e => e.isHidden);
  const anyAtty = entries.some(e => e.attyCar && !e.isHidden);

  const overallHighlights: Highlights = useMemo(
    () => ({
      fastest: fastestIds(board.overall),
      classFastest: new Set(board.byClass.flatMap(c => [...fastestIds(c.results)])),
      flash,
    }),
    [board, flash],
  );

  const tabBtn = (id: 'overall' | 'class', label: string) => (
    <button
      onClick={() => setTab(id)}
      className={`h-11 flex-1 rounded-lg text-sm font-bold uppercase tracking-wider transition-colors sm:flex-none sm:px-6 ${
        tab === id ? 'bg-red text-white' : 'text-muted hover:text-white'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex w-full gap-1 rounded-xl border border-line bg-panel p-1 sm:w-auto">
          {tabBtn('overall', 'Overall')}
          {tabBtn('class', 'By Class')}
        </div>
        <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-fastest" /> Fastest</span>
          {tab === 'overall' && <span className="flex items-center gap-1.5"><span className="font-bold text-fastest">0:00.000</span> Class best</span>}
          {anyAtty && <span className="font-bold text-gold" title="A car once owned by Atty. Jed Neri">Gold · Atty's car</span>}
          <span>{event.bestLapsOnly ? 'Official best laps' : 'Tap a row for laps'}</span>
        </p>
      </div>

      {board.overall.length === 0 && (
        <div className="rounded-xl border border-line bg-panel p-8 text-center text-muted">No entries yet. Times appear here live.</div>
      )}

      {tab === 'overall' && board.overall.length > 0 && (
        <ResultsTable results={board.overall} showClass sessionCount={event.sessionCount} highlights={overallHighlights} bestLapsOnly={event.bestLapsOnly} />
      )}

      {tab === 'class' &&
        board.byClass.map(c => (
          <section key={c.cls} className="space-y-1.5">
            <h2 className="flex items-center gap-2 px-1 text-sm font-bold uppercase tracking-wider text-white">
              <ClassBadge cls={c.cls} size="lg" />
              <span className="text-muted">{c.results.length} {c.results.length === 1 ? 'entry' : 'entries'}</span>
            </h2>
            <ResultsTable
              results={c.results}
              showClass={false}
              sessionCount={event.sessionCount}
              highlights={{ fastest: fastestIds(c.results), flash }}
              bestLapsOnly={event.bestLapsOnly}
            />
          </section>
        ))}

      {isStaff && hidden.length > 0 && <HiddenEntries event={event} hidden={hidden} canEdit={canEdit} />}
    </div>
  );
}

export function HiddenEntries({ event, hidden, canEdit }: { event: RaceEvent; hidden: Entry[]; canEdit: boolean }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="rounded-xl border border-dashed border-line bg-panel/50 p-3">
      <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
        <EyeOff size={14} /> Hidden (disqualified): staff only, not ranked
      </h3>
      {error && <p className="mb-2 text-sm text-red-bright">{error}</p>}
      <ul className="space-y-1.5">
        {hidden.map(e => (
          <li key={e.id} className="flex items-center gap-2 opacity-60">
            <span className="tnum w-12 font-bold">#{e.carNumber}</span>
            <span className="min-w-0 flex-1 break-words">{e.driverName}</span>
            <ClassBadge cls={e.class} />
            <button
              className={btn('ghost', 'sm')}
              onClick={() => setEntryHidden(event.id, e.id, false).catch(err => setError(errorMessage(err)))}
              disabled={!canEdit}
            >
              <Eye size={14} /> Show
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
