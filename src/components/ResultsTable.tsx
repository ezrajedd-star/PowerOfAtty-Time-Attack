import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { lapLabel, type EntryResult } from '../lib/standings';
import { formatGap, formatPenalty, formatTime } from '../lib/timeUtils';
import LapsBySession from './LapsBySession';
import { ClassBadge } from './ui';

// One grid template for every table, so columns line up across class tables.
const COLS_WITH_CLASS = 'md:grid-cols-[3rem_3.5rem_minmax(11rem,1.5fr)_minmax(7rem,1fr)_6.5rem_6.5rem_4rem_3.5rem_5.5rem_5.5rem_3rem]';
const COLS_NO_CLASS = 'md:grid-cols-[3rem_3.5rem_minmax(11rem,1.5fr)_minmax(7rem,1fr)_6.5rem_4rem_3.5rem_5.5rem_5.5rem_3rem]';

export interface Highlights {
  /** Entry ids whose best lap is the fastest of the table's scope (purple). */
  fastest: Set<string>;
  /** Entry ids whose best lap is fastest in their class (shown in the overall table). */
  classFastest?: Set<string>;
  /** Entry ids whose best just improved (brief green flash). */
  flash: Set<string>;
}

export default function ResultsTable({
  results,
  showClass,
  sessionCount,
  highlights,
  bestLapsOnly = false,
}: {
  results: EntryResult[];
  showClass: boolean;
  sessionCount: number;
  highlights: Highlights;
  /** Imported past results: no lap detail, so no From/Laps and no expanding. */
  bestLapsOnly?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const cols = showClass ? COLS_WITH_CLASS : COLS_NO_CLASS;
  const head = 'text-[10px] font-bold uppercase tracking-wider text-muted';

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel/80">
      <div className={`hidden gap-2 border-b border-line bg-panel-2 px-3 py-2 md:grid ${cols} ${head}`}>
        <span>Pos</span>
        <span>#</span>
        <span>Driver</span>
        <span>Car</span>
        {showClass && <span>Class</span>}
        <span className="text-right">Best lap</span>
        <span>{bestLapsOnly ? '' : 'From'}</span>
        <span className="text-right">Pen</span>
        <span className="text-right">Gap</span>
        <span className="text-right">Int</span>
        <span className="text-right">{bestLapsOnly ? '' : 'Laps'}</span>
      </div>
      {results.map(r => {
        const id = r.entry.id;
        const isOpen = open === id;
        const fastest = highlights.fastest.has(id);
        const classFastest = !fastest && highlights.classFastest?.has(id);
        const bestCls = fastest
          ? 'bg-fastest text-white'
          : classFastest
            ? 'text-fastest'
            : r.bestMs !== null
              ? 'text-white'
              : 'text-red-bright';
        const best = r.bestMs !== null ? formatTime(r.bestMs) : r.noTimeLabel;
        const gap = r.gapMs !== null && r.position !== 1 ? formatGap(r.gapMs) : r.position === 1 ? 'Leader' : '';
        const gapTie = r.gapMs === 0 && r.position === 1 && results.filter(x => x.position === 1).length > 1;
        const interval = r.intervalMs !== null ? formatGap(r.intervalMs) : '';
        return (
          <div key={id} className={`border-b border-line/70 last:border-b-0 ${highlights.flash.has(id) ? 'flash-improve' : ''}`}>
            <button
              onClick={() => !bestLapsOnly && setOpen(isOpen ? null : id)}
              aria-expanded={bestLapsOnly ? undefined : isOpen}
              className={`tnum grid w-full grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 px-3 py-2.5 text-left hover:bg-white/[0.03] md:gap-2 md:py-2 ${cols}`}
            >
              {/* Pos */}
              <span className={`row-span-2 text-xl font-bold md:row-span-1 ${r.position === 1 ? 'text-red-bright' : 'text-white'}`}>
                {r.position ?? '–'}
              </span>

              {/* Mobile: # + driver, then car/class/lap on a second line */}
              <span className="min-w-0 md:hidden">
                <span className={`block break-words text-base font-bold leading-tight ${r.entry.attyCar ? 'text-gold' : 'text-white'}`}>
                  <span className="mr-1.5 text-muted">#{r.entry.carNumber}</span>
                  {r.entry.driverName}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                  {showClass && <ClassBadge cls={r.entry.class} />}
                  {r.entry.car && <span className={r.entry.attyCar ? 'text-gold' : ''}>{r.entry.car}</span>}
                  {r.best && !bestLapsOnly && <span className="font-semibold">{lapLabel(r.best)}</span>}
                  {!bestLapsOnly && <span>{r.lapsRun} {r.lapsRun === 1 ? 'lap' : 'laps'}</span>}
                </span>
              </span>
              <span className="flex flex-col items-end md:hidden">
                <span className={`rounded px-1.5 text-lg font-bold ${bestCls}`}>{best}</span>
                {r.best && r.best.penaltySec > 0 && <span className="text-[11px] font-bold text-red-bright">incl. {formatPenalty(r.best.penaltySec)}</span>}
                <span className="text-[11px] text-muted">
                  {gapTie ? '+0.000' : gap}
                  {interval && r.position !== 1 ? ` · ${interval}` : ''}
                </span>
              </span>

              {/* Desktop columns */}
              <span className="hidden font-bold text-muted md:block">{r.entry.carNumber}</span>
              <span className={`hidden min-w-0 break-words font-bold md:block ${r.entry.attyCar ? 'text-gold' : 'text-white'}`}>{r.entry.driverName}</span>
              <span className={`hidden min-w-0 truncate md:block ${r.entry.attyCar ? 'text-gold' : 'text-chrome'}`}>{r.entry.car}</span>
              {showClass && (
                <span className="hidden md:block">
                  <ClassBadge cls={r.entry.class} />
                </span>
              )}
              <span className="hidden text-right md:block">
                <span className={`rounded px-1.5 py-0.5 text-base font-bold ${bestCls}`}>{best}</span>
              </span>
              <span className="hidden text-sm text-muted md:block">{r.best && !bestLapsOnly ? lapLabel(r.best) : ''}</span>
              <span className="hidden text-right text-sm font-bold text-red-bright md:block">{r.best ? formatPenalty(r.best.penaltySec) : ''}</span>
              <span className="hidden text-right text-sm text-chrome md:block">{gapTie ? '+0.000' : r.position === 1 ? '' : gap}</span>
              <span className="hidden text-right text-sm text-chrome md:block">{interval}</span>
              <span className="hidden items-center justify-end gap-1 text-sm text-muted md:flex">
                {!bestLapsOnly && (
                  <>
                    {r.lapsRun}
                    <ChevronDown size={14} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </>
                )}
              </span>
            </button>
            {isOpen && !bestLapsOnly && (
              <div className="border-t border-line/60 bg-bg/60 px-3 py-3">
                {r.best && r.best.penaltySec > 0 && (
                  <p className="tnum mb-2 text-xs text-muted">
                    Best lap: {formatTime(r.best.timeMs!)} <span className="font-bold text-red-bright">{formatPenalty(r.best.penaltySec)}</span> ={' '}
                    <span className="font-bold text-white">{formatTime(r.bestMs!)}</span>
                  </p>
                )}
                <LapsBySession laps={r.laps} bestId={r.best?.id ?? null} sessionCount={sessionCount} needsExclusion={r.sessionsNeedingExclusion} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
