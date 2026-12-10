import { AlertTriangle } from 'lucide-react';
import { formatPenalty, formatTime } from '../lib/timeUtils';
import type { LapView } from '../lib/standings';

/** All laps of an entry grouped by session. Used by the board (expanded row) and the terminal (lap grid). */
export default function LapsBySession({
  laps,
  bestId,
  sessionCount,
  needsExclusion = [],
  onLapClick,
  selectedSession,
}: {
  laps: LapView[];
  bestId: string | null;
  sessionCount: number;
  needsExclusion?: number[];
  onLapClick?: (lap: LapView) => void;
  selectedSession?: number;
}) {
  const sessions = new Set<number>(laps.map(l => l.session));
  if (onLapClick) for (let s = 1; s <= sessionCount; s++) sessions.add(s);
  const list = [...sessions].sort((a, b) => a - b);
  if (list.length === 0) return <p className="text-sm text-muted">No laps yet.</p>;

  return (
    <div className="space-y-1">
      {list.map(s => {
        const sl = laps.filter(l => l.session === s);
        const warn = needsExclusion.includes(s);
        return (
          <div key={s} className={`rounded-lg border ${warn ? 'border-amber-400/70 bg-amber-400/5' : s === selectedSession ? 'border-line bg-panel-2/60' : 'border-transparent'} px-1.5 py-1`}>
            <div className="flex items-start gap-2">
              <span className="w-8 shrink-0 pt-1.5 text-xs font-bold uppercase text-muted">S{s}</span>
              <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                {sl.length === 0 && <span className="pt-1.5 text-xs text-subtle">—</span>}
                {sl.map(l => (
                  <LapChip key={l.id} lap={l} best={l.id === bestId} onClick={onLapClick ? () => onLapClick(l) : undefined} />
                ))}
              </div>
            </div>
            {warn && (
              <p className="mt-1.5 flex items-center gap-1.5 pl-10 text-xs font-bold uppercase text-amber-300">
                <AlertTriangle size={14} />
                {onLapClick ? 'More than 3 laps: choose a lap to exclude (tap it)' : 'Lap to exclude not chosen yet; first 3 laps count'}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function LapChip({ lap, best, onClick }: { lap: LapView; best: boolean; onClick?: () => void }) {
  const dim = lap.excluded || lap.overLimit;
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`tnum flex min-w-[5.5rem] flex-col items-start rounded-md border px-2 py-1 text-left leading-tight ${
        best ? 'border-fastest bg-fastest/15' : 'border-line bg-bg'
      } ${dim ? 'opacity-60' : ''} ${onClick ? 'min-h-11 hover:border-chrome active:bg-panel-2' : ''}`}
    >
      <span className="flex w-full items-center justify-between gap-2 text-[10px] font-bold uppercase text-muted">
        <span>L{lap.lapNumber}</span>
        {lap.excluded && <span className="text-amber-300">Excluded</span>}
        {lap.overLimit && <span className="text-amber-300">Not counted</span>}
        {best && !dim && <span className="text-fastest">Best</span>}
      </span>
      {lap.status === 'time' ? (
        <>
          <span className={`text-sm font-bold ${lap.excluded ? 'line-through' : ''} ${best ? 'text-white' : 'text-chrome'}`}>
            {formatTime(lap.correctedMs!)}
          </span>
          {lap.penaltySec > 0 && (
            <span className={`text-[10px] text-muted ${lap.excluded ? 'line-through' : ''}`}>
              {formatTime(lap.timeMs!)} <span className="font-bold text-red-bright">{formatPenalty(lap.penaltySec)}</span>
            </span>
          )}
        </>
      ) : (
        <span className={`text-sm font-bold text-red-bright ${lap.excluded ? 'line-through' : ''}`}>{lap.status}</span>
      )}
    </Tag>
  );
}
