import { useMemo } from 'react';
import { AlertTriangle, Check, CloudUpload, X } from 'lucide-react';
import { ledgerRows, lapVerdict, type Verdict } from '../lib/ledger';
import type { LapView } from '../lib/standings';
import { formatPenalty, formatTime } from '../lib/timeUtils';
import type { Entry } from '../types';
import { ClassBadge } from './ui';

/** A save the server refused. The lap never reached the data, so the ledger keeps it locally. */
export interface FailedInput {
  key: string;
  at: number;
  label: string;
  reason: string;
}

const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

/**
 * Every lap input of the event, newest first, from every operator. Each row says
 * whether the lap is included in the results, so the operator can check the last
 * input at a glance.
 */
export default function Ledger({
  entries,
  sending,
  failed,
  onDismissFailed,
  onPick,
  selectedLapId,
}: {
  entries: Entry[];
  /** Lap ids whose save hasn't reached the server yet. */
  sending: ReadonlySet<string>;
  failed: FailedInput[];
  onDismissFailed: (key: string) => void;
  onPick?: (entry: Entry, lap: LapView) => void;
  selectedLapId?: string | null;
}) {
  const rows = useMemo(() => ledgerRows(entries), [entries]);

  return (
    <section className="flex min-h-0 flex-col rounded-xl border border-line bg-panel">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted">Ledger · newest first</span>
        <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider">
          <span className="flex items-center gap-0.5 text-good"><Check size={11} /> in results</span>
          <span className="flex items-center gap-0.5 text-muted"><X size={11} /> not</span>
          <span className="tnum text-subtle">· {rows.length}</span>
        </span>
      </div>
      <ol className="min-h-0 flex-1 overflow-y-auto">
        {failed.map(f => (
          <li key={f.key} className="flex items-start gap-2 border-b border-line/60 bg-red/15 px-3 py-2">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-bright" />
            <div className="min-w-0 flex-1">
              <p className="tnum text-sm font-bold text-white">{f.label}</p>
              <p className="text-xs font-bold uppercase text-red-bright">Not saved: {f.reason}</p>
            </div>
            <button onClick={() => onDismissFailed(f.key)} aria-label="Dismiss" className="text-muted hover:text-white">
              <X size={16} />
            </button>
          </li>
        ))}
        {rows.length === 0 && failed.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No laps entered yet.</li>}
        {rows.map(({ entry, lap, best }, i) => {
          const v = lapVerdict(entry, lap, best);
          const isSending = sending.has(lap.id);
          const result =
            lap.status !== 'time' ? lap.status : lap.penaltySec > 0 ? (
              <>
                {formatTime(lap.timeMs!)} <span className="text-red-bright">{formatPenalty(lap.penaltySec)}</span> = {formatTime(lap.correctedMs!)}
              </>
            ) : (
              formatTime(lap.timeMs!)
            );
          return (
            <li key={lap.id}>
              <button
                onClick={onPick ? () => onPick(entry, lap) : undefined}
                disabled={!onPick}
                className={`block w-full border-b border-line/60 px-3 py-1.5 text-left enabled:hover:bg-panel-2 ${
                  lap.id === selectedLapId ? 'bg-panel-2' : i === 0 ? 'bg-white/[0.04]' : ''
                }`}
              >
                <div className="flex items-baseline gap-2">
                  <span className="tnum w-14 shrink-0 text-[11px] text-subtle">{clock(lap.enteredAt)}</span>
                  <span className="tnum font-bold text-white">#{entry.carNumber}</span>
                  <span className={`min-w-0 flex-1 truncate text-sm ${entry.attyCar ? 'text-gold' : 'text-chrome'}`}>{entry.driverName}</span>
                  <span className="tnum shrink-0 text-[11px] font-bold text-muted">S{lap.session} L{lap.lapNumber}</span>
                </div>
                <div className="mt-0.5 flex items-center gap-2 pl-16 lg:pl-0">
                  <ClassBadge cls={entry.class} />
                  <span className={`tnum min-w-0 flex-1 truncate text-sm font-bold ${lap.excluded ? 'text-subtle line-through' : 'text-white'}`}>{result}</span>
                  {isSending ? (
                    <span className="flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase text-amber-300">
                      <CloudUpload size={13} /> Sending…
                    </span>
                  ) : (
                    <VerdictTag v={v} />
                  )}
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function VerdictTag({ v }: { v: Verdict }) {
  const tone = {
    best: 'border-good/60 bg-good/15 text-good',
    ok: 'border-good/40 text-good',
    warn: 'border-amber-400/70 bg-amber-400/10 text-amber-300',
    off: 'border-line text-muted',
  }[v.tone];
  return (
    <span className={`flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none ${tone}`}>
      {v.included ? <Check size={12} /> : <X size={12} />}
      {v.text}
    </span>
  );
}
