import { forwardRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import { correctedTime, formatTime, parseLapTime } from '../lib/timeUtils';

export const MAX_PENALTY = 60;

/** Minutes box (pre-filled 0) + seconds box (SS.sss, or a full M:SS.sss) + live preview. */
export const TimeFields = forwardRef<
  HTMLInputElement,
  {
    minutes: string;
    seconds: string;
    penalty: number;
    onMinutes: (v: string) => void;
    onSeconds: (v: string) => void;
    onEnter?: () => void;
    disabled?: boolean;
    showError: boolean;
    /** Smaller boxes and a one-line hint, for the Input Terminal. */
    compact?: boolean;
  }
>(function TimeFields({ minutes, seconds, penalty, onMinutes, onSeconds, onEnter, disabled, showError, compact }, ref) {
  const parsed = parseLapTime(minutes, seconds);
  // Compact (terminal): on laptops the boxes grow with the height the
  // terminal gives them (cqh = % of the time block's height).
  const box = `tnum ${compact ? 'h-11 text-[1.6rem] xl:h-[clamp(2.75rem,34cqh,10rem)] xl:text-[clamp(1.6rem,17cqh,5rem)]' : 'h-16 text-3xl'} rounded-lg border bg-bg text-center font-bold text-white placeholder:text-subtle focus:outline-none disabled:opacity-40`;
  const err = showError && seconds.trim() !== '' && !parsed.ok;
  const preview =
    seconds.trim() === '' ? null : parsed.ok ? (
      <span className="text-white">
        {formatTime(parsed.ms)}
        {penalty > 0 && (
          <>
            <span className="text-red-bright"> + {penalty}s</span> = <span className="text-good">{formatTime(correctedTime(parsed.ms, penalty))}</span>
          </>
        )}
      </span>
    ) : (
      <span className="text-red-bright">{parsed.error}</span>
    );
  return (
    <div className={compact ? 'space-y-1' : 'space-y-2'}>
      <div className="flex items-end gap-2">
        <label className={`${compact ? 'w-16 xl:w-[clamp(4rem,26cqh,7rem)]' : 'w-20'} shrink-0`}>
          <span className={`mb-1 block text-[10px] font-bold uppercase tracking-wider text-muted ${compact ? 'max-md:hidden' : ''}`}>Min</span>
          <input
            value={minutes}
            onChange={e => onMinutes(e.target.value.replace(/[^\d]/g, '').slice(0, 2))}
            inputMode="numeric"
            className={`${box} w-full border-line focus:border-chrome`}
            disabled={disabled}
            aria-label="Minutes"
            onFocus={e => e.target.select()}
          />
        </label>
        <span
          className={`${compact ? 'flex h-11 items-center text-2xl xl:h-[clamp(2.75rem,34cqh,10rem)] xl:text-[clamp(1.5rem,12cqh,3.5rem)]' : 'pb-4 text-3xl'} font-bold text-muted`}
        >
          :
        </span>
        <label className="min-w-0 flex-1">
          {compact ? (
            // Terminal: the preview sits on the label line, so it costs no extra height.
            <span className="mb-1 flex min-h-4 items-baseline justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-muted">
              <span className="max-md:hidden">Seconds (SS.sss)</span>
              <span className="tnum ml-auto truncate text-sm normal-case tracking-normal">{preview}</span>
            </span>
          ) : (
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-muted">Seconds (SS.sss)</span>
          )}
          <input
            ref={ref}
            value={seconds}
            onChange={e => onSeconds(e.target.value.replace(/[^\d.,:]/g, '').slice(0, 10))}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onEnter?.();
              }
            }}
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            autoFocus
            placeholder="45.123"
            className={`${box} w-full ${err ? 'border-red' : 'border-line focus:border-chrome'}`}
            disabled={disabled}
            aria-label="Seconds"
            aria-invalid={err}
          />
        </label>
      </div>
      {!compact && (
        <div className="tnum min-h-6 text-center text-lg font-bold">
          {preview ?? <span className="text-sm font-semibold text-subtle">Type the seconds, e.g. 45.123 (or 1:02.345)</span>}
        </div>
      )}
    </div>
  );
});

export function PenaltyStepper({
  value, onChange, disabled, compact,
}: { value: number; onChange: (v: number) => void; disabled?: boolean; compact?: boolean }) {
  const step = `flex ${compact ? 'h-10 w-14 xl:h-[clamp(2.5rem,19cqh,5rem)] xl:w-[clamp(3.5rem,24cqh,6.5rem)]' : 'h-14 w-16'} items-center justify-center rounded-lg bg-panel-2 text-white active:bg-line disabled:opacity-30`;
  return (
    <div className="flex items-center gap-2">
      <span className={`${compact ? 'w-16' : 'w-20'} text-[10px] font-bold uppercase leading-tight tracking-wider text-muted`}>Penalty (seconds)</span>
      <button type="button" className={step} onClick={() => onChange(Math.max(0, value - 1))} disabled={disabled || value <= 0} aria-label="Less penalty">
        <Minus size={26} />
      </button>
      <span className={`tnum flex-1 text-center ${compact ? 'text-2xl xl:text-[clamp(1.5rem,11cqh,3.25rem)]' : 'text-3xl'} font-bold ${value > 0 ? 'text-red-bright' : 'text-white'}`} aria-live="polite">
        {value > 0 ? `+${value}s` : '0'}
      </span>
      <button type="button" className={step} onClick={() => onChange(Math.min(MAX_PENALTY, value + 1))} disabled={disabled || value >= MAX_PENALTY} aria-label="More penalty">
        <Plus size={26} />
      </button>
    </div>
  );
}
