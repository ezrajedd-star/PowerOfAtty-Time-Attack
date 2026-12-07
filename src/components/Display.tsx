import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { SITE_URL } from '../firebase';
import type { CarClass } from '../lib/classes';
import { lapLabel, type EntryResult } from '../lib/standings';
import { formatGap, formatPenalty, formatTime } from '../lib/timeUtils';
import type { Entry, RaceEvent } from '../types';
import { fastestIds, useBoard, useImproved } from './Board';
import { LogoBar, OnTrackBanner, StatusBadge } from './EventHeader';
import QrCode from './QrCode';
import { ClassBadge } from './ui';

/** How long each screen (Overall, then each class) stays up. Long tables page within it. */
export const SCREEN_DURATION_MS = 15_000;
/** Row height as a share of the screen height. */
const ROW_VH = 6.2;

type Screen = { kind: 'overall'; results: EntryResult[] } | { kind: 'class'; cls: CarClass; results: EntryResult[] };

function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
          lock = await navigator.wakeLock.request('screen');
          if (cancelled) lock.release().catch(() => {});
        }
      } catch {
        /* not supported or denied: the screen may sleep */
      }
    };
    request();
    const onVis = () => document.visibilityState === 'visible' && request();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => {});
    };
  }, []);
}

export default function Display({ event, entries }: { event: RaceEvent; entries: Entry[] }) {
  useWakeLock();
  const board = useBoard(entries);
  const flash = useImproved(event.id, entries, board);

  const screens: Screen[] = useMemo(
    () => [{ kind: 'overall', results: board.overall }, ...board.byClass.map(c => ({ kind: 'class' as const, cls: c.cls, results: c.results }))],
    [board],
  );

  // Rows that fit in the table area.
  const tableRef = useRef<HTMLDivElement>(null);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  useLayoutEffect(() => {
    const el = tableRef.current;
    if (!el) return;
    const measure = () => {
      const rowPx = (window.innerHeight * ROW_VH) / 100;
      setRowsPerPage(Math.max(1, Math.floor(el.clientHeight / rowPx) - 1)); // minus the header row
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [pos, setPos] = useState({ screen: 0, page: 0 });
  const screenIdx = pos.screen < screens.length ? pos.screen : 0;
  const screen = screens[screenIdx];
  const pages = Math.max(1, Math.ceil(screen.results.length / rowsPerPage));
  const page = Math.min(pos.page, pages - 1);
  const pageMs = SCREEN_DURATION_MS / pages;

  useEffect(() => {
    const t = setTimeout(() => {
      setPos(p => (p.page + 1 < pages ? { screen: screenIdx, page: p.page + 1 } : { screen: (screenIdx + 1) % screens.length, page: 0 }));
    }, pageMs);
    return () => clearTimeout(t);
  }, [pos, pages, pageMs, screenIdx, screens.length]);

  // Small exit button that hides when the mouse is still.
  const [showExit, setShowExit] = useState(true);
  useEffect(() => {
    let t = setTimeout(() => setShowExit(false), 3000);
    const wake = () => {
      setShowExit(true);
      clearTimeout(t);
      t = setTimeout(() => setShowExit(false), 3000);
    };
    window.addEventListener('mousemove', wake);
    window.addEventListener('touchstart', wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener('mousemove', wake);
      window.removeEventListener('touchstart', wake);
    };
  }, []);

  const rows = screen.results.slice(page * rowsPerPage, (page + 1) * rowsPerPage);
  const fastest = fastestIds(screen.results);
  const showClass = screen.kind === 'overall';
  const cols = showClass
    ? 'grid-cols-[5vw_6vw_minmax(0,3fr)_minmax(0,1.3fr)_11vw_14vw_6vw_9vw_9vw]'
    : 'grid-cols-[5vw_6vw_minmax(0,3fr)_minmax(0,1.3fr)_14vw_6vw_9vw_9vw]';

  return (
    <div className="fixed inset-0 flex flex-col gap-[1.2vh] overflow-hidden bg-black p-[1.5vh_2vw] text-chrome" style={{ cursor: showExit ? 'auto' : 'none' }}>
      <a
        href="/"
        className={`fixed left-3 top-3 z-50 flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-sm font-bold uppercase text-white transition-opacity ${showExit ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        <X size={16} /> Exit
      </a>

      {/* Header */}
      <header className="flex items-center gap-[2vw]" style={{ height: '13vh' }}>
        <LogoBar className="h-full w-auto shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[4.4vh] font-bold uppercase leading-tight text-white">{event.name}</h1>
          <div className="mt-[0.8vh]">
            <StatusBadge event={event} large />
          </div>
        </div>
        <div className="flex h-full shrink-0 flex-col items-center justify-center">
          <QrCode url={SITE_URL} className="h-[10.5vh] rounded p-[0.3vh]" />
          <span className="mt-[0.4vh] text-[1.6vh] font-bold uppercase tracking-widest text-white">Live times</span>
        </div>
      </header>

      <OnTrackBanner event={event} entries={entries} large />

      {/* Screen title + progress */}
      <div className="flex items-center gap-[1.5vw]">
        {screen.kind === 'overall' ? (
          <span className="text-[3.6vh] font-bold uppercase tracking-widest text-white">Overall</span>
        ) : (
          <span className="text-[3.2vh]"><ClassBadge cls={screen.cls} size="lg" /></span>
        )}
        {pages > 1 && <span className="tnum text-[2.4vh] font-bold text-muted">Page {page + 1}/{pages}</span>}
        <div className="h-[0.5vh] flex-1 overflow-hidden rounded bg-white/10">
          <div key={`${screenIdx}-${page}`} className="h-full origin-left bg-red" style={{ animation: `grow ${pageMs}ms linear forwards` }} />
        </div>
        <span className="tnum text-[2vh] font-bold uppercase text-subtle">{screenIdx + 1}/{screens.length}</span>
      </div>

      {/* Table */}
      <div ref={tableRef} className="min-h-0 flex-1">
        <div className={`grid ${cols} items-center gap-[1vw] border-b border-line px-[1vw] text-[1.8vh] font-bold uppercase tracking-wider text-muted`} style={{ height: `${ROW_VH}vh` }}>
          <span>Pos</span><span>#</span><span>Driver</span><span>Car</span>{showClass && <span>Class</span>}
          <span className="text-right">Best lap</span><span>From</span><span className="text-right">Gap</span><span className="text-right">Int</span>
        </div>
        {rows.length === 0 && <p className="p-[4vh] text-center text-[3vh] text-muted">No entries yet</p>}
        {rows.map((r, i) => (
          <div
            key={r.entry.id}
            className={`tnum grid ${cols} items-center gap-[1vw] px-[1vw] ${i % 2 ? 'bg-white/[0.03]' : ''} ${flash.has(r.entry.id) ? 'flash-improve' : ''}`}
            style={{ height: `${ROW_VH}vh` }}
          >
            <span className={`text-[3.8vh] font-bold ${r.position === 1 ? 'text-red-bright' : 'text-white'}`}>{r.position ?? '–'}</span>
            <span className="text-[3.2vh] font-bold text-muted">{r.entry.carNumber}</span>
            <span className="truncate text-[3.3vh] font-bold text-white">{r.entry.driverName}</span>
            <span className="truncate text-[2.6vh] text-chrome">{r.entry.car}</span>
            {showClass && <span className="text-[2.6vh]"><ClassBadge cls={r.entry.class} size="lg" /></span>}
            <span className="flex flex-col items-end leading-none">
              <span className={`rounded px-[0.5vw] py-[0.3vh] text-[3.6vh] font-bold ${fastest.has(r.entry.id) ? 'bg-fastest text-white' : r.bestMs !== null ? 'text-white' : 'text-red-bright'}`}>
                {r.bestMs !== null ? formatTime(r.bestMs) : r.noTimeLabel}
              </span>
              {r.best && r.best.penaltySec > 0 && <span className="text-[1.7vh] font-bold text-red-bright">incl. {formatPenalty(r.best.penaltySec)}</span>}
            </span>
            <span className="text-[2.4vh] text-muted">{r.best ? lapLabel(r.best) : ''}</span>
            <span className="text-right text-[2.6vh] text-chrome">{r.gapMs !== null && r.position !== 1 ? formatGap(r.gapMs) : r.gapMs === 0 && r.intervalMs === 0 ? '+0.000' : ''}</span>
            <span className="text-right text-[2.6vh] text-chrome">{r.intervalMs !== null ? formatGap(r.intervalMs) : ''}</span>
          </div>
        ))}
      </div>
      <style>{`@keyframes grow { from { transform: scaleX(0) } to { transform: scaleX(1) } }`}</style>
    </div>
  );
}
