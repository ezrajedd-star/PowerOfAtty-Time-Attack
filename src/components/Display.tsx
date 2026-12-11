import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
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

/** The big screen alternates two views, Overall and By Class, each up this long. */
export const SCREEN_DURATION_MS = 15_000;
/** Largest row height, as a share of the screen height. Rows shrink to fit everyone. */
const MAX_ROW_VH = 6.2;
/** Below this row height the Overall table splits into two halves side by side. */
const MIN_ROW_VH = 3.2;

type View = 'overall' | 'class';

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
  const classes = board.byClass.filter(c => c.results.length > 0);

  const [view, setView] = useState<View>('overall');
  useEffect(() => {
    const t = setTimeout(() => setView(v => (v === 'overall' ? 'class' : 'overall')), SCREEN_DURATION_MS);
    return () => clearTimeout(t);
  }, [view]);

  // The table area's size, so rows can be sized to fit everyone.
  const areaRef = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const measure = () => setArea({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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

  // Esc leaves the big screen (back to the results page).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.location.href = '/';
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const vh = typeof window === 'undefined' ? 10 : window.innerHeight / 100;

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

      {/* View title + progress */}
      <div className="flex items-center gap-[1.5vw]">
        <span className="text-[3.4vh] font-bold uppercase tracking-widest text-white">{view === 'overall' ? 'Overall' : 'By class'}</span>
        <div className="h-[0.5vh] flex-1 overflow-hidden rounded bg-white/10">
          <div key={view} className="h-full origin-left bg-red" style={{ animation: `grow ${SCREEN_DURATION_MS}ms linear forwards` }} />
        </div>
        {entries.some(e => e.attyCar && !e.isHidden) && (
          <span className="text-[2vh] font-bold uppercase tracking-wider text-gold">Gold · a car once owned by Atty. Jed Neri</span>
        )}
        <span className="tnum text-[2vh] font-bold uppercase text-subtle">{view === 'overall' ? '1' : '2'}/2</span>
      </div>

      <div ref={areaRef} className="min-h-0 flex-1">
        {board.overall.length === 0 ? (
          <p className="p-[4vh] text-center text-[3vh] text-muted">No entries yet</p>
        ) : view === 'overall' ? (
          <OverallView results={board.overall} flash={flash} area={area} vh={vh} />
        ) : (
          <ClassView classes={classes} flash={flash} area={area} vh={vh} />
        )}
      </div>
      <style>{`@keyframes grow { from { transform: scaleX(0) } to { transform: scaleX(1) } }`}</style>
    </div>
  );
}

const gapText = (r: EntryResult) =>
  r.gapMs !== null && r.position !== 1 ? formatGap(r.gapMs) : r.gapMs === 0 && r.intervalMs === 0 ? '+0.000' : '';

function BestLap({ r, fastest, size }: { r: EntryResult; fastest: boolean; size: number }) {
  return (
    <span className="flex flex-col items-end leading-none">
      <span
        className={`tnum rounded px-[0.4vw] py-[0.15em] font-bold ${fastest ? 'bg-fastest text-white' : r.bestMs !== null ? 'text-white' : 'text-red-bright'}`}
        style={{ fontSize: size }}
      >
        {r.bestMs !== null ? formatTime(r.bestMs) : r.noTimeLabel}
      </span>
      {r.best && r.best.penaltySec > 0 && (
        <span className="font-bold text-red-bright" style={{ fontSize: size * 0.45 }}>incl. {formatPenalty(r.best.penaltySec)}</span>
      )}
    </span>
  );
}

/** View 1: everyone on one screen. Rows shrink to fit; a big field splits into two halves. */
function OverallView({ results, flash, area, vh }: { results: EntryResult[]; flash: Set<string>; area: { w: number; h: number }; vh: number }) {
  const fastest = fastestIds(results);
  const fit = (n: number) => Math.min(MAX_ROW_VH * vh, area.h / (n + 1));
  const split = results.length > 1 && fit(results.length) < MIN_ROW_VH * vh;
  const perCol = split ? Math.ceil(results.length / 2) : results.length;
  const row = fit(perCol);
  const halves = split ? [results.slice(0, perCol), results.slice(perCol)] : [results];
  const cols = split
    ? 'grid-cols-[3.5vw_4vw_minmax(0,2fr)_minmax(0,1fr)_7vw_minmax(0,1.1fr)_6vw]'
    : 'grid-cols-[5vw_6vw_minmax(0,3fr)_minmax(0,1.3fr)_11vw_14vw_6vw_9vw_9vw]';
  const f = (k: number) => ({ fontSize: row * k }) as CSSProperties;

  return (
    <div className={`grid h-full gap-[2vw] ${split ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {halves.map((rows, h) => (
        <div key={h} className="min-w-0">
          <div className={`grid ${cols} items-center gap-[0.8vw] border-b border-line px-[0.8vw] font-bold uppercase tracking-wider text-muted`} style={{ height: row, fontSize: Math.min(row * 0.38, 1.9 * vh) }}>
            <span>Pos</span><span>#</span><span>Driver</span><span>Car</span><span>Class</span>
            <span className="text-right">Best lap</span>
            {!split && <span>From</span>}
            <span className="text-right">Gap</span>
            {!split && <span className="text-right">Int</span>}
          </div>
          {rows.map((r, i) => (
            <div
              key={r.entry.id}
              className={`tnum grid ${cols} items-center gap-[0.8vw] px-[0.8vw] ${i % 2 ? 'bg-white/[0.03]' : ''} ${flash.has(r.entry.id) ? 'flash-improve' : ''}`}
              style={{ height: row }}
            >
              <span className={`font-bold ${r.position === 1 ? 'text-red-bright' : 'text-white'}`} style={f(0.6)}>{r.position ?? '–'}</span>
              <span className="font-bold text-muted" style={f(0.5)}>{r.entry.carNumber}</span>
              <span className={`truncate font-bold ${r.entry.attyCar ? 'text-gold' : 'text-white'}`} style={f(0.52)}>{r.entry.driverName}</span>
              <span className={`truncate ${r.entry.attyCar ? 'text-gold' : 'text-chrome'}`} style={f(0.42)}>{r.entry.car}</span>
              <span style={f(0.4)}><ClassBadge cls={r.entry.class} size="lg" /></span>
              <BestLap r={r} fastest={fastest.has(r.entry.id)} size={row * 0.56} />
              {!split && <span className="text-muted" style={f(0.38)}>{r.best ? lapLabel(r.best) : ''}</span>}
              <span className="text-right text-chrome" style={f(0.42)}>{gapText(r)}</span>
              {!split && <span className="text-right text-chrome" style={f(0.42)}>{r.intervalMs !== null ? formatGap(r.intervalMs) : ''}</span>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Rows can be a bit taller in By Class, where a class rarely has many entries. */
const CLASS_MAX_ROW_VH = 8;

/**
 * Pick how many class panels go across: all in one row, or wrapped onto two or
 * three rows. Whichever gives the biggest readable text wins (row height and
 * column width both limit it).
 */
export function classGrid(counts: number[], w: number, h: number, vh: number, gap: number) {
  const n = Math.max(1, counts.length);
  let best = { cols: n, rows: 1, row: 0, size: 0, rowWeights: [1] };
  for (let rows = 1; rows <= Math.min(3, n); rows++) {
    const cols = Math.ceil(n / rows);
    if (rows > 1 && Math.ceil(n / (rows - 1)) === cols) continue; // same layout as fewer rows
    const cellW = (w - gap * (cols - 1)) / cols;
    // Each row of panels gets height in proportion to its busiest class (plus
    // the heading), so one big class doesn't leave the other rows half empty.
    const rowWeights = Array.from({ length: rows }, (_, r) => Math.max(1, ...counts.slice(r * cols, (r + 1) * cols)) + 1.4);
    const row = Math.min(CLASS_MAX_ROW_VH * vh, (h - gap * (rows - 1)) / rowWeights.reduce((a, b) => a + b, 0));
    const size = Math.min(row, cellW / 9.5);
    if (size > best.size) best = { cols, rows, row, size, rowWeights };
  }
  return best;
}

/** View 2: every class at once in a grid of panels, sized so the text is as big as fits. */
function ClassView({
  classes, flash, area, vh,
}: {
  classes: { cls: CarClass; results: EntryResult[] }[];
  flash: Set<string>;
  area: { w: number; h: number };
  vh: number;
}) {
  const gap = vh * 1.2;
  const { cols, row, size, rowWeights } = classGrid(classes.map(c => c.results.length), area.w, area.h, vh, gap);
  const showCar = row >= 4.2 * vh && size >= 3.6 * vh;
  return (
    <div
      className="grid h-full"
      style={{ gap, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: rowWeights.map(wt => `minmax(0, ${wt}fr)`).join(' ') }}
    >
      {classes.map(c => {
        const fastest = fastestIds(c.results);
        return (
          <section key={c.cls} className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-white/[0.02]">
            <h2
              className="flex shrink-0 items-center justify-center gap-[0.5em] border-b border-line bg-white/[0.04] font-bold uppercase tracking-widest text-white"
              style={{ height: row * 1.2, fontSize: Math.min(size * 0.55, 3.2 * vh) }}
            >
              {c.cls} <span className="text-muted" style={{ fontSize: '0.7em' }}>{c.results.length}</span>
            </h2>
            {c.results.map((r, i) => (
              <div
                key={r.entry.id}
                className={`tnum grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-[0.8vw] px-[0.8vw] ${i % 2 ? 'bg-white/[0.03]' : ''} ${flash.has(r.entry.id) ? 'flash-improve' : ''}`}
                style={{ height: row }}
              >
                <span className={`text-center font-bold ${r.position === 1 ? 'text-red-bright' : 'text-white'}`} style={{ fontSize: size * 0.6, minWidth: '1.3em' }}>
                  {r.position ?? '–'}
                </span>
                <span className="min-w-0 leading-tight">
                  <span className={`block truncate font-bold ${r.entry.attyCar ? 'text-gold' : 'text-white'}`} style={{ fontSize: size * 0.5 }}>
                    <span className="mr-[0.4em] text-muted">#{r.entry.carNumber}</span>
                    {r.entry.driverName}
                  </span>
                  {showCar && r.entry.car && <span className={`block truncate ${r.entry.attyCar ? 'text-gold' : 'text-muted'}`} style={{ fontSize: size * 0.32 }}>{r.entry.car}</span>}
                </span>
                <BestLap r={r} fastest={fastest.has(r.entry.id)} size={size * 0.52} />
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
