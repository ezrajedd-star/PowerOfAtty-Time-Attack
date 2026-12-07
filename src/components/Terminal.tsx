import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Eye, EyeOff, Lock, Pencil, Play, Radio, Search, Trash2, X } from 'lucide-react';
import { CLASSES, type CarClass } from '../lib/classes';
import { findEntry, norm, suggestEntries } from '../lib/entries';
import {
  excludeLapChanges, lapsInSession, lapViews, LAPS_PER_SESSION, nextLapNumber, sessionsNeedingExclusion, bestLap, type LapView,
} from '../lib/standings';
import { formatTime, parseLapTime } from '../lib/timeUtils';
import {
  createEntry, createEntryWithLap, deleteLap, newId, saveLap, setEntryHidden, setLapsExcluded, setOnTrack, startNextSession,
  updateEntryDetails, type EntryDetails,
} from '../data';
import type { Entry, Lap, LapStatus, RaceEvent, Role } from '../types';
import LapsBySession from './LapsBySession';
import { PenaltyStepper, TimeFields } from './TimeInput';
import { btn, ClassBadge, ConfirmDialog, ErrorText, errorMessage, inputClass, Modal } from './ui';

type Toast = { kind: 'ok' | 'error'; text: string } | null;

export default function Terminal({ event, entries, role }: { event: RaceEvent; entries: Entry[]; role: Role }) {
  const canEdit = role === 'admin' || (role === 'operator' && event.status === 'open');

  // ---- entry fields ----
  const [carNumber, setCarNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [car, setCar] = useState('');
  const [cls, setCls] = useState<CarClass | null>(null);
  const [suggestFor, setSuggestFor] = useState<'carNumber' | 'driverName' | null>(null);

  const matched = cls ? findEntry(entries, { carNumber, driverName, class: cls }) : undefined;
  const entry = matched ?? null;

  // ---- session / lap ----
  const [sessionPick, setSessionPick] = useState<number | null>(null);
  const session = sessionPick !== null && sessionPick <= event.sessionCount ? sessionPick : event.sessionCount;
  const [lapPick, setLapPick] = useState<number | null>(null);
  const nextLap = entry ? nextLapNumber(entry.laps, session) : 1;
  const lapNumber = lapPick !== null && lapPick <= nextLap ? lapPick : nextLap;
  const replacing = entry ? Object.entries(entry.laps).find(([, l]) => l.session === session && l.lapNumber === lapNumber) : undefined;
  const countInSession = entry ? lapsInSession(entry.laps, session) : 0;
  const fourthLapWarning = !replacing && countInSession >= LAPS_PER_SESSION;

  // ---- time ----
  const [minutes, setMinutes] = useState('0');
  const [seconds, setSeconds] = useState('');
  const [penalty, setPenalty] = useState(0);
  const [showTimeError, setShowTimeError] = useState(false);
  const secondsRef = useRef<HTMLInputElement>(null);

  // ---- ui ----
  const [toast, setToast] = useState<Toast>(null);
  const [confirmSession, setConfirmSession] = useState(false);
  const [editLap, setEditLap] = useState<LapView | null>(null);
  const [editDetails, setEditDetails] = useState(false);
  const [listFilter, setListFilter] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.kind === 'ok' ? 2500 : 8000);
    return () => clearTimeout(t);
  }, [toast]);

  // Changing entry or session resets the lap pick.
  useEffect(() => setLapPick(null), [entry?.id, session]);

  const focusSeconds = () => setTimeout(() => secondsRef.current?.focus(), 30);

  const pickEntry = (e: Entry) => {
    setCarNumber(e.carNumber);
    setDriverName(e.driverName);
    setCar(e.car);
    setCls(e.class);
    setSuggestFor(null);
    focusSeconds();
  };

  const clearEntry = () => {
    setCarNumber('');
    setDriverName('');
    setCar('');
    setCls(null);
    setSeconds('');
    setPenalty(0);
    setShowTimeError(false);
  };

  const fail = (e: unknown) => setToast({ kind: 'error', text: errorMessage(e) });

  const detailsReady = carNumber.trim() !== '' && driverName.trim() !== '' && cls !== null;
  const details = (): EntryDetails => ({ carNumber, driverName, car, class: cls! });

  const save = (status: LapStatus) => {
    if (!canEdit) return;
    if (!detailsReady) return setToast({ kind: 'error', text: 'Fill in car number, driver and class first' });
    if (session < 1) return setToast({ kind: 'error', text: 'Start Session 1 first' });
    let timeMs: number | null = null;
    if (status === 'time') {
      const parsed = parseLapTime(minutes, seconds);
      if (!parsed.ok) {
        setShowTimeError(true);
        focusSeconds();
        return setToast({ kind: 'error', text: parsed.error });
      }
      timeMs = parsed.ms;
    }
    const lapId = replacing?.[0] ?? newId();
    const lap: Lap = {
      session,
      lapNumber,
      status,
      timeMs,
      penaltySec: status === 'time' ? penalty : 0,
      excluded: replacing?.[1].excluded ?? false,
      enteredAt: replacing?.[1].enteredAt ?? Date.now(),
    };
    const label = `#${carNumber.trim()} S${session} L${lapNumber}: ${status === 'time' ? formatTime(timeMs! + lap.penaltySec * 1000) : status}`;
    // Writes go to the local cache at once and sync in the background (patchy track Wi-Fi).
    const write = entry ? saveLap(event, entry.id, lapId, lap) : createEntryWithLap(event.id, newId(), details(), lapId, lap);
    write.catch(fail);
    setToast({ kind: 'ok', text: `Saved ${label}` });
    setSeconds('');
    setPenalty(0);
    setShowTimeError(false);
    setLapPick(null);
    focusSeconds();
  };

  const saveEntryOnly = async () => {
    if (!detailsReady || !canEdit) return;
    try {
      await createEntry(event.id, details());
      setToast({ kind: 'ok', text: 'Entry added' });
      focusSeconds();
    } catch (e) {
      fail(e);
    }
  };

  const onTrackHere = entry && event.onTrack?.entryId === entry.id;
  const onTrackEntry = event.onTrack ? entries.find(e => e.id === event.onTrack!.entryId) : undefined;

  const suggestions = suggestFor ? suggestEntries(entries, suggestFor, suggestFor === 'carNumber' ? carNumber : driverName) : [];
  const views = useMemo(() => (entry ? lapViews(entry.laps) : []), [entry]);
  const needs = entry ? sessionsNeedingExclusion(entry.laps) : [];

  const listed = useMemo(() => {
    const q = norm(listFilter);
    return [...entries]
      .filter(e => !q || norm(`${e.carNumber} ${e.driverName} ${e.car} ${e.class}`).includes(q))
      .sort((a, b) => a.carNumber.localeCompare(b.carNumber, undefined, { numeric: true }) || a.driverName.localeCompare(b.driverName));
  }, [entries, listFilter]);

  const label = 'mb-1 block text-[10px] font-bold uppercase tracking-wider text-muted';

  return (
    <div className="mx-auto max-w-3xl space-y-3 pb-24">
      {!canEdit && (
        <div className="flex items-center gap-2 rounded-xl border border-chrome/40 bg-panel p-3 font-bold uppercase tracking-wider text-white">
          <Lock size={18} /> Event finalized: read only
        </div>
      )}

      {/* On Track status */}
      {event.onTrack && onTrackEntry && (
        <div className="flex items-center gap-2 rounded-xl border border-red bg-red/15 p-2 pl-3">
          <Radio size={18} className="pulse-dot shrink-0 text-red-bright" />
          <span className="min-w-0 flex-1 text-sm font-bold text-white">
            On track: #{onTrackEntry.carNumber} {onTrackEntry.driverName} <ClassBadge cls={onTrackEntry.class} /> S{event.onTrack.session}
          </span>
          {canEdit && (
            <button className={btn('ghost', 'sm')} onClick={() => setOnTrack(event.id, null).catch(fail)}>
              <X size={14} /> Clear
            </button>
          )}
        </div>
      )}

      {/* Session */}
      <section className="rounded-xl border border-line bg-panel p-3">
        <div className="flex items-center justify-between gap-2">
          <span className={label}>Session</span>
          {canEdit && (
            <button className={btn(event.sessionCount === 0 ? 'primary' : 'ghost', 'sm')} onClick={() => setConfirmSession(true)}>
              <Play size={14} /> Start Session {event.sessionCount + 1}
            </button>
          )}
        </div>
        {event.sessionCount === 0 ? (
          <p className="mt-2 text-sm text-muted">No session started yet.</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {Array.from({ length: event.sessionCount }, (_, i) => i + 1).map(s => (
              <button
                key={s}
                onClick={() => setSessionPick(s === event.sessionCount ? null : s)}
                className={`tnum h-11 min-w-12 rounded-lg px-3 font-bold ${s === session ? 'bg-white text-black' : 'bg-panel-2 text-chrome'}`}
              >
                S{s}
              </button>
            ))}
            {session !== event.sessionCount && (
              <span className="flex items-center text-xs font-bold uppercase text-amber-300">Correcting an earlier session</span>
            )}
          </div>
        )}
      </section>

      {/* Entry */}
      <section className="space-y-3 rounded-xl border border-line bg-panel p-3">
        <div className="flex items-center justify-between">
          <span className={label}>Entry</span>
          {(carNumber || driverName || car || cls) && (
            <button className="text-xs font-bold uppercase text-muted hover:text-white" onClick={clearEntry}>
              Clear
            </button>
          )}
        </div>
        <div className="relative grid grid-cols-[6rem_1fr] gap-2">
          <label>
            <span className={label}>Car #</span>
            <input
              value={carNumber}
              onChange={e => { setCarNumber(e.target.value.slice(0, 10)); setSuggestFor('carNumber'); }}
              onFocus={() => setSuggestFor('carNumber')}
              onBlur={() => setTimeout(() => setSuggestFor(s => (s === 'carNumber' ? null : s)), 150)}
              inputMode="numeric"
              autoComplete="off"
              className={`${inputClass} tnum text-center text-xl font-bold`}
              disabled={!canEdit}
            />
          </label>
          <label>
            <span className={label}>Driver</span>
            <input
              value={driverName}
              onChange={e => { setDriverName(e.target.value.slice(0, 60)); setSuggestFor('driverName'); }}
              onFocus={() => setSuggestFor('driverName')}
              onBlur={() => setTimeout(() => setSuggestFor(s => (s === 'driverName' ? null : s)), 150)}
              autoComplete="off"
              autoCapitalize="words"
              className={inputClass}
              disabled={!canEdit}
            />
          </label>
          {suggestions.length > 0 && (
            <ul className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-line bg-panel-2 shadow-2xl">
              {suggestions.map(s => (
                <li key={s.id}>
                  <button
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => pickEntry(s)}
                    className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left hover:bg-line"
                  >
                    <span className="tnum w-12 font-bold text-white">#{s.carNumber}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-white">{s.driverName}</span>
                      {s.car && <span className="block text-xs text-muted">{s.car}</span>}
                    </span>
                    <ClassBadge cls={s.class} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <label className="block">
          <span className={label}>Car</span>
          <input value={car} onChange={e => setCar(e.target.value.slice(0, 60))} placeholder="e.g. Civic EK" className={inputClass} disabled={!canEdit} />
        </label>
        <div>
          <span className={label}>Class</span>
          <div className="grid grid-cols-3 gap-1.5">
            {CLASSES.map(c => (
              <button
                key={c}
                onClick={() => setCls(c)}
                disabled={!canEdit}
                className={`h-11 rounded-lg border text-sm font-bold uppercase ${cls === c ? 'border-white bg-white text-black' : 'border-line bg-bg text-chrome'}`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        {detailsReady && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-bg px-3 py-2 text-sm">
            {entry ? (
              <>
                <Check size={16} className="text-good" />
                <span className="font-semibold text-white">Existing entry</span>
                {entry.isHidden && <span className="font-bold uppercase text-amber-300">Hidden</span>}
                {entry.car !== car.trim() && car.trim() && <span className="text-xs text-amber-300">Car differs: use Edit to change it</span>}
                <span className="ml-auto flex gap-1.5">
                  {canEdit && (
                    <>
                      <button className={btn('ghost', 'sm')} onClick={() => setEditDetails(true)}>
                        <Pencil size={14} /> Edit
                      </button>
                      <button className={btn('ghost', 'sm')} onClick={() => setEntryHidden(event.id, entry.id, !entry.isHidden).catch(fail)}>
                        {entry.isHidden ? <Eye size={14} /> : <EyeOff size={14} />} {entry.isHidden ? 'Show' : 'Hide'}
                      </button>
                    </>
                  )}
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold text-amber-300">New entry</span>
                <span className="text-muted">created when you save a lap</span>
                {canEdit && (
                  <button className={`${btn('ghost', 'sm')} ml-auto`} onClick={saveEntryOnly}>
                    Add without lap
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* Lap entry */}
      <section className="space-y-3 rounded-xl border border-line bg-panel p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={label}>Lap · Session {session || '–'}</span>
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: nextLap }, (_, i) => i + 1).map(n => (
              <button
                key={n}
                onClick={() => setLapPick(n === nextLap ? null : n)}
                className={`tnum h-10 min-w-11 rounded-lg px-2 text-sm font-bold ${n === lapNumber ? 'bg-white text-black' : 'bg-panel-2 text-chrome'}`}
              >
                L{n}
              </button>
            ))}
          </div>
          {replacing && <span className="text-xs font-bold uppercase text-amber-300">Replaces the saved L{lapNumber}</span>}
        </div>

        {fourthLapWarning && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-400/70 bg-amber-400/10 px-3 py-2 text-sm font-semibold text-amber-200">
            <AlertTriangle size={18} className="shrink-0" />
            This entry already has {countInSession} laps in Session {session}. You can still save it, then choose a lap to exclude.
          </p>
        )}

        <TimeFields
          ref={secondsRef}
          minutes={minutes}
          seconds={seconds}
          penalty={penalty}
          onMinutes={setMinutes}
          onSeconds={v => { setSeconds(v); setShowTimeError(false); }}
          onEnter={() => save('time')}
          disabled={!canEdit}
          showError={showTimeError}
        />
        <PenaltyStepper value={penalty} onChange={setPenalty} disabled={!canEdit} />

        <button className={`${btn('primary', 'lg')} w-full text-lg`} onClick={() => save('time')} disabled={!canEdit || !detailsReady || session < 1}>
          <Check size={22} /> Save lap {lapNumber}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button className={btn('subtle', 'lg')} onClick={() => save('DNF')} disabled={!canEdit || !detailsReady || session < 1}>
            DNF
          </button>
          <button className={btn('subtle', 'lg')} onClick={() => save('DNS')} disabled={!canEdit || !detailsReady || session < 1}>
            DNS
          </button>
        </div>

        {canEdit && entry && session >= 1 && (
          onTrackHere ? (
            <button className={`${btn('ghost')} w-full`} onClick={() => setOnTrack(event.id, null).catch(fail)}>
              <X size={16} /> Clear On Track
            </button>
          ) : (
            <button className={`${btn('ghost')} w-full border-red/60 text-red-bright`} onClick={() => setOnTrack(event.id, { entryId: entry.id, session }).catch(fail)}>
              <Radio size={16} /> Set On Track (#{entry.carNumber}, S{session})
            </button>
          )
        )}
      </section>

      {/* Lap grid */}
      {entry && (
        <section className="rounded-xl border border-line bg-panel p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className={label}>
              Laps · #{entry.carNumber} {entry.driverName}
            </span>
            {views.length > 0 && <span className="text-[10px] uppercase text-muted">Tap a lap to edit</span>}
          </div>
          <LapsBySession
            laps={views}
            bestId={bestLap(views)?.id ?? null}
            sessionCount={event.sessionCount}
            needsExclusion={needs}
            onLapClick={canEdit ? setEditLap : undefined}
            selectedSession={session}
          />
        </section>
      )}

      {/* All entries */}
      <section className="rounded-xl border border-line bg-panel p-3">
        <div className="mb-2 flex items-center gap-2">
          <span className={`${label} mb-0`}>All entries ({entries.length})</span>
          <div className="relative ml-auto w-40">
            <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-muted" />
            <input value={listFilter} onChange={e => setListFilter(e.target.value)} placeholder="Filter" className="h-9 w-full rounded-lg border border-line bg-bg pl-7 pr-2 text-sm text-white focus:border-red focus:outline-none" />
          </div>
        </div>
        <ul className="divide-y divide-line/60">
          {listed.map(e => {
            const pending = sessionsNeedingExclusion(e.laps);
            return (
              <li key={e.id} className={`flex items-center gap-2 py-1.5 ${e.isHidden ? 'opacity-50' : ''}`}>
                <button onClick={() => pickEntry(e)} className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded px-1 text-left hover:bg-panel-2 ${entry?.id === e.id ? 'bg-panel-2' : ''}`}>
                  <span className="tnum w-11 font-bold text-white">#{e.carNumber}</span>
                  <span className="min-w-0 flex-1 break-words text-sm">{e.driverName}</span>
                  {pending.length > 0 && <AlertTriangle size={14} className="text-amber-300" aria-label="Choose a lap to exclude" />}
                  <ClassBadge cls={e.class} />
                </button>
                {e.isHidden && canEdit && (
                  <button className={btn('ghost', 'sm')} onClick={() => setEntryHidden(event.id, e.id, false).catch(fail)}>
                    <Eye size={14} /> Show
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {toast && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-3" role="status">
          <div className={`mx-auto flex max-w-3xl items-center gap-2 rounded-xl px-4 py-3 font-bold shadow-2xl ${toast.kind === 'ok' ? 'bg-good text-black' : 'bg-red text-white'}`}>
            {toast.kind === 'ok' ? <Check size={18} /> : <AlertTriangle size={18} />}
            <span className="tnum min-w-0 flex-1">{toast.text}</span>
            <button onClick={() => setToast(null)} aria-label="Dismiss"><X size={18} /></button>
          </div>
        </div>
      )}

      {confirmSession && (
        <ConfirmDialog
          title={`Start Session ${event.sessionCount + 1}?`}
          message={<>New laps will go into <b>Session {event.sessionCount + 1}</b>. Viewers will see LIVE · Session {event.sessionCount + 1}.</>}
          confirmLabel={`Start Session ${event.sessionCount + 1}`}
          onConfirm={async () => {
            await startNextSession(event);
            setSessionPick(null);
          }}
          onClose={() => setConfirmSession(false)}
        />
      )}

      {editLap && entry && (
        <EditLapDialog event={event} entry={entry} lap={editLap} onClose={() => { setEditLap(null); focusSeconds(); }} />
      )}

      {editDetails && entry && (
        <EditDetailsDialog
          event={event}
          entry={entry}
          entries={entries}
          onSaved={d => { setCarNumber(d.carNumber); setDriverName(d.driverName); setCar(d.car); setCls(d.class); }}
          onClose={() => setEditDetails(false)}
        />
      )}
    </div>
  );
}

function EditLapDialog({ event, entry, lap, onClose }: { event: RaceEvent; entry: Entry; lap: LapView; onClose: () => void }) {
  const raw = entry.laps[lap.id];
  const [status, setStatus] = useState<LapStatus>(lap.status);
  const [minutes, setMinutes] = useState(lap.timeMs !== null ? String(Math.floor(lap.timeMs / 60000)) : '0');
  const [seconds, setSeconds] = useState(lap.timeMs !== null ? formatTime(lap.timeMs).split(':')[1] : '');
  const [penalty, setPenalty] = useState(lap.penaltySec);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const sessionLaps = lapsInSession(entry.laps, lap.session);
  const canExclude = sessionLaps > LAPS_PER_SESSION;

  if (!raw) return null; // deleted meanwhile

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const saveChanges = () => {
    let timeMs: number | null = null;
    if (status === 'time') {
      const parsed = parseLapTime(minutes, seconds);
      if (!parsed.ok) return setError(parsed.error);
      timeMs = parsed.ms;
    }
    run(() => saveLap(event, entry.id, lap.id, { ...raw, status, timeMs, penaltySec: status === 'time' ? penalty : 0 }));
  };

  return (
    <>
      <Modal title={`#${entry.carNumber} · Session ${lap.session} · Lap ${lap.lapNumber}`} onClose={onClose}>
        <div className="space-y-4">
          {(canExclude || lap.excluded) && (
            <div className="rounded-lg border border-amber-400/60 bg-amber-400/10 p-3">
              <p className="mb-2 text-sm font-semibold text-amber-200">
                {canExclude ? `Session ${lap.session} has ${sessionLaps} laps; only 3 can count. ` : ''}
                {lap.excluded ? 'This lap is excluded.' : 'Exclude this lap?'}
              </p>
              {lap.excluded ? (
                <button className={`${btn('ghost')} w-full`} disabled={busy} onClick={() => run(() => setLapsExcluded(event.id, entry.id, { [lap.id]: false }))}>
                  Include this lap again
                </button>
              ) : (
                <button className={`${btn('primary')} w-full bg-amber-500 text-black hover:bg-amber-400`} disabled={busy} onClick={() => run(() => setLapsExcluded(event.id, entry.id, excludeLapChanges(entry.laps, lap.id)))}>
                  Exclude this lap
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-1.5">
            {(['time', 'DNF', 'DNS'] as const).map(s => (
              <button key={s} onClick={() => setStatus(s)} className={`h-11 rounded-lg font-bold uppercase ${status === s ? 'bg-white text-black' : 'bg-panel-2 text-chrome'}`}>
                {s === 'time' ? 'Time' : s}
              </button>
            ))}
          </div>
          {status === 'time' && (
            <>
              <TimeFields minutes={minutes} seconds={seconds} penalty={penalty} onMinutes={setMinutes} onSeconds={setSeconds} onEnter={saveChanges} showError />
              <PenaltyStepper value={penalty} onChange={setPenalty} />
            </>
          )}
          {error && <ErrorText>{error}</ErrorText>}
          <button className={`${btn('primary', 'lg')} w-full`} disabled={busy} onClick={saveChanges}>
            <Check size={18} /> Save changes
          </button>
          <button className={`${btn('ghost')} w-full text-red-bright`} disabled={busy} onClick={() => setConfirmDelete(true)}>
            <Trash2 size={16} /> Delete lap
          </button>
        </div>
      </Modal>
      {confirmDelete && (
        <ConfirmDialog
          title="Delete this lap?"
          danger
          message={<>Delete <b>Session {lap.session} Lap {lap.lapNumber}</b> ({lap.correctedMs !== null ? formatTime(lap.correctedMs) : lap.status}) for #{entry.carNumber} {entry.driverName}? This can't be undone.</>}
          confirmLabel="Delete lap"
          onConfirm={async () => {
            await deleteLap(event.id, entry.id, lap.id);
            onClose();
          }}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </>
  );
}

function EditDetailsDialog({
  event, entry, entries, onSaved, onClose,
}: {
  event: RaceEvent;
  entry: Entry;
  entries: Entry[];
  onSaved: (d: EntryDetails) => void;
  onClose: () => void;
}) {
  const [d, setD] = useState<EntryDetails>({ carNumber: entry.carNumber, driverName: entry.driverName, car: entry.car, class: entry.class });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const duplicate = entries.find(e => e.id !== entry.id && findEntry([e], d));
  const valid = d.carNumber.trim() && d.driverName.trim();

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await updateEntryDetails(event.id, entry.id, d);
      onSaved(d);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };
  const label = 'mb-1 block text-[10px] font-bold uppercase tracking-wider text-muted';

  return (
    <Modal title="Edit entry" onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-[6rem_1fr] gap-2">
          <label><span className={label}>Car #</span><input className={`${inputClass} tnum`} value={d.carNumber} onChange={e => setD({ ...d, carNumber: e.target.value.slice(0, 10) })} /></label>
          <label><span className={label}>Driver</span><input className={inputClass} value={d.driverName} onChange={e => setD({ ...d, driverName: e.target.value.slice(0, 60) })} /></label>
        </div>
        <label className="block"><span className={label}>Car</span><input className={inputClass} value={d.car} onChange={e => setD({ ...d, car: e.target.value.slice(0, 60) })} /></label>
        <div className="grid grid-cols-3 gap-1.5">
          {CLASSES.map(c => (
            <button key={c} onClick={() => setD({ ...d, class: c })} className={`h-11 rounded-lg border text-sm font-bold uppercase ${d.class === c ? 'border-white bg-white text-black' : 'border-line bg-bg text-chrome'}`}>{c}</button>
          ))}
        </div>
        {duplicate && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-400/70 bg-amber-400/10 px-3 py-2 text-sm font-semibold text-amber-200">
            <AlertTriangle size={18} className="shrink-0" /> Possible duplicate: #{duplicate.carNumber} {duplicate.driverName} is already entered in {duplicate.class}.
          </p>
        )}
        {error && <ErrorText>{error}</ErrorText>}
        <button className={`${btn('primary', 'lg')} w-full`} disabled={busy || !valid} onClick={save}>
          <Check size={18} /> {duplicate ? 'Save anyway' : 'Save'}
        </button>
      </div>
    </Modal>
  );
}
