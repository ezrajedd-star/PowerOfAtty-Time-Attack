import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Eye, EyeOff, Lock, Pencil, Play, Radio, Search, Star, Trash2, UserPlus, X } from 'lucide-react';
import { CLASSES, type CarClass } from '../lib/classes';
import { findEntry, norm, suggestEntries } from '../lib/entries';
import { suggestRoster, unenteredRoster } from '../lib/roster';
import { useRoster } from '../hooks/useRoster';
import {
  excludeLapChanges, lapsInSession, lapViews, LAPS_PER_SESSION, nextLapNumber, sessionsNeedingExclusion, bestLap, type LapView,
} from '../lib/standings';
import { formatTime, parseLapTime } from '../lib/timeUtils';
import {
  createEntry, createEntryWithLap, deleteLap, newId, saveLap, setEntryHidden, setLapsExcluded, setOnTrack, startNextSession,
  updateEntryDetails, type EntryDetails,
} from '../data';
import type { Entry, Lap, LapStatus, RaceEvent, Role, RosterItem } from '../types';
import Ledger, { type FailedInput } from './Ledger';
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
  const [attyCar, setAttyCar] = useState(false);
  const [pickedRosterId, setPickedRosterId] = useState<string | null>(null);
  const carNumberRef = useRef<HTMLInputElement>(null);
  const { roster } = useRoster(role === 'admin' || role === 'operator');
  const [suggestFor, setSuggestFor] = useState<'carNumber' | 'driverName' | null>(null);

  const matched = cls ? findEntry(entries, { carNumber, driverName, class: cls }) : undefined;
  const entry = matched ?? null;
  const shownAtty = entry ? entry.attyCar : attyCar;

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
  const [editTarget, setEditTarget] = useState<{ entryId: string; lapId: string } | null>(null);
  const [sending, setSending] = useState<ReadonlySet<string>>(() => new Set());
  const [failed, setFailed] = useState<FailedInput[]>([]);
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
    setAttyCar(e.attyCar);
    setSuggestFor(null);
    focusSeconds();
  };

  /** A pre-registered driver: fills driver, car and gold; car # and class are still to pick. */
  const pickRoster = (r: RosterItem) => {
    setDriverName(r.driverName);
    setCar(r.car);
    setAttyCar(r.attyCar);
    setPickedRosterId(r.id);
    setSuggestFor(null);
    if (!carNumber.trim()) setTimeout(() => carNumberRef.current?.focus(), 30);
    else focusSeconds();
  };

  const clearEntry = () => {
    setCarNumber('');
    setDriverName('');
    setCar('');
    setCls(null);
    setAttyCar(false);
    setSeconds('');
    setPenalty(0);
    setShowTimeError(false);
  };

  const fail = (e: unknown) => setToast({ kind: 'error', text: errorMessage(e) });

  const detailsReady = carNumber.trim() !== '' && driverName.trim() !== '' && cls !== null;
  const details = (): EntryDetails => ({ carNumber, driverName, car, class: cls!, attyCar });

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
    const done = () => setSending(prev => { const next = new Set(prev); next.delete(lapId); return next; });
    setSending(prev => new Set(prev).add(lapId));
    write.then(done, e => {
      done();
      setFailed(f => [{ key: `${lapId}-${Date.now()}`, at: Date.now(), label, reason: errorMessage(e) }, ...f].slice(0, 20));
      fail(e);
    });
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
  const rosterSuggestions = suggestFor === 'driverName' ? suggestRoster(roster, entries, driverName, Math.max(2, 7 - suggestions.length)) : [];
  const views = useMemo(() => (entry ? lapViews(entry.laps) : []), [entry]);
  const needs = entry ? sessionsNeedingExclusion(entry.laps) : [];

  const listed = useMemo(() => {
    const q = norm(listFilter);
    return [...entries]
      .filter(e => !q || norm(`${e.carNumber} ${e.driverName} ${e.car} ${e.class}`).includes(q))
      .sort(
        (a, b) =>
          CLASSES.indexOf(a.class) - CLASSES.indexOf(b.class) ||
          a.carNumber.localeCompare(b.carNumber, undefined, { numeric: true }) ||
          a.driverName.localeCompare(b.driverName),
      );
  }, [entries, listFilter]);
  const preListed = useMemo(() => {
    const q = norm(listFilter);
    return unenteredRoster(roster, entries).filter(r => !q || norm(`${r.driverName} ${r.car}`).includes(q));
  }, [roster, entries, listFilter]);
  const selectedRosterId = !entry && pickedRosterId && norm(driverName) === norm(roster.find(r => r.id === pickedRosterId)?.driverName ?? '') ? pickedRosterId : null;

  const label = 'mb-0.5 block text-[10px] font-bold uppercase leading-tight tracking-wider text-muted';
  const card = 'rounded-xl border border-line bg-panel p-2';
  const disabledSave = !canEdit || !detailsReady || session < 1;

  const openFromLedger = (e: Entry, lap: LapView) => {
    pickEntry(e);
    setSessionPick(lap.session === event.sessionCount ? null : lap.session);
    if (canEdit) setEditTarget({ entryId: e.id, lapId: lap.id });
  };

  const editEntry = editTarget ? entries.find(e => e.id === editTarget.entryId) : undefined;
  const editLapView = editEntry ? lapViews(editEntry.laps).find(l => l.id === editTarget!.lapId) : undefined;

  // The selected entry's laps and the entry list: a third column on wide screens,
  // under the form on narrower ones.
  const lapGrid = entry && (
    <section className={`${card} shrink-0 xl:max-h-[50%] xl:overflow-y-auto`}>
      <div className="mb-1.5 flex items-center justify-between">
        <span className={label}>
          Laps · #{entry.carNumber} {entry.driverName}
        </span>
        {views.length > 0 && canEdit && <span className="text-[10px] uppercase text-muted">Tap a lap to edit</span>}
      </div>
      <LapsBySession
        laps={views}
        bestId={bestLap(views)?.id ?? null}
        sessionCount={event.sessionCount}
        needsExclusion={needs}
        onLapClick={canEdit ? l => setEditTarget({ entryId: entry.id, lapId: l.id }) : undefined}
        selectedSession={session}
      />
    </section>
  );

  const entryList = (
    <EntryList
      listed={listed}
      total={entries.length}
      pre={preListed}
      onPickRoster={pickRoster}
      selectedRosterId={selectedRosterId}
      filter={listFilter}
      onFilter={setListFilter}
      selectedId={entry?.id ?? null}
      onPick={pickEntry}
      onShow={canEdit ? e => setEntryHidden(event.id, e.id, false).catch(fail) : undefined}
    />
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 pb-24 md:h-full md:grid-cols-[minmax(270px,330px)_minmax(0,1fr)] md:pb-0 xl:grid-cols-[minmax(230px,280px)_minmax(420px,1fr)_minmax(480px,1fr)]">
      {/* Ledger: left column on tablets and laptops, under the form on phones */}
      <div className="order-2 flex max-h-[70vh] min-h-0 flex-col md:order-none md:max-h-none">
        <Ledger
          entries={entries}
          sending={sending}
          failed={failed}
          onDismissFailed={key => setFailed(f => f.filter(x => x.key !== key))}
          onPick={openFromLedger}
          selectedLapId={editTarget?.lapId ?? null}
        />
      </div>

      {/* Input form */}
      <div className="order-1 min-h-0 space-y-1.5 md:order-none md:overflow-y-auto xl:flex xl:flex-col xl:gap-1.5 xl:space-y-0">
        {!canEdit && (
          <div className="flex items-center gap-2 rounded-xl border border-chrome/40 bg-panel p-2.5 font-bold uppercase tracking-wider text-white">
            <Lock size={18} /> Event finalized: read only
          </div>
        )}

        {/* Session + On Track */}
        <section className={card}>
          <div className="flex flex-wrap items-center gap-1.5 [&>button.ml-auto]:h-8">
            <span className={`${label} mb-0 mr-1`}>Session</span>
            {event.sessionCount === 0 ? (
              <span className="text-sm text-muted">No session started yet.</span>
            ) : (
              Array.from({ length: event.sessionCount }, (_, i) => i + 1).map(s => (
                <button
                  key={s}
                  onClick={() => setSessionPick(s === event.sessionCount ? null : s)}
                  className={`tnum h-8 min-w-10 rounded-lg px-2.5 text-sm font-bold xl:[@media(min-height:680px)]:h-9 xl:[@media(min-height:680px)]:min-w-11 ${s === session ? 'bg-white text-black' : 'bg-panel-2 text-chrome'}`}
                >
                  S{s}
                </button>
              ))
            )}
            {event.onTrack && onTrackEntry && (
              // On Track sits on the session line so it never pushes Save off a laptop screen.
              <span className="ml-1 flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-red bg-red/15 pl-2 pr-0.5" role="status">
                <Radio size={14} className="pulse-dot shrink-0 text-red-bright" />
                <span className="min-w-0 flex-1 truncate text-xs font-bold uppercase text-white">
                  On track · #{onTrackEntry.carNumber} {onTrackEntry.driverName} · S{event.onTrack.session}
                </span>
                {canEdit && (
                  <button className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-chrome hover:text-white" onClick={() => setOnTrack(event.id, null).catch(fail)} aria-label="Clear On Track">
                    <X size={14} />
                  </button>
                )}
              </span>
            )}
            {canEdit && (
              <button className={`${btn(event.sessionCount === 0 ? 'primary' : 'ghost', 'sm')} ml-auto`} onClick={() => setConfirmSession(true)}>
                <Play size={14} /> Start S{event.sessionCount + 1}
              </button>
            )}
          </div>
          {session !== event.sessionCount && session > 0 && (
            <p className="mt-1 text-[11px] font-bold uppercase text-amber-300">Correcting an earlier session (S{session})</p>
          )}
        </section>

        {/* Entry */}
        <section className={`${card} space-y-1.5`}>
          <div className="relative grid grid-cols-[3.75rem_1fr_1fr] gap-2 md:grid-cols-[4.5rem_1fr_1fr]">
            <label>
              <span className={label}>Car #</span>
              <input
                ref={carNumberRef}
                value={carNumber}
                onChange={e => { setCarNumber(e.target.value.slice(0, 10)); setSuggestFor('carNumber'); }}
                onFocus={() => setSuggestFor('carNumber')}
                onBlur={() => setTimeout(() => setSuggestFor(s => (s === 'carNumber' ? null : s)), 150)}
                inputMode="numeric"
                autoComplete="off"
                className={`${inputClass} tnum h-10 text-center text-xl font-bold xl:[@media(min-height:680px)]:h-11 xl:[@media(min-height:820px)]:h-12`}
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
                placeholder="Type to find an entry"
                className={`${inputClass} h-10 xl:[@media(min-height:680px)]:h-11 xl:[@media(min-height:820px)]:h-12`}
                disabled={!canEdit}
              />
            </label>
            <label>
              <span className={`${label} flex items-center justify-between gap-1`}>
                Car
                <button
                  type="button"
                  onClick={() => setAttyCar(v => !v)}
                  disabled={!canEdit || !!entry}
                  title={entry ? 'Use Edit to change an existing entry' : "Mark as a car once owned by Atty. Jed Neri (shown in gold)"}
                  aria-pressed={shownAtty}
                  className={`-my-1 flex items-center gap-0.5 rounded px-1 normal-case tracking-normal ${shownAtty ? 'text-gold' : 'text-subtle enabled:hover:text-chrome'}`}
                >
                  <Star size={11} fill={shownAtty ? 'currentColor' : 'none'} /> Atty car
                </button>
              </span>
              <input value={car} onChange={e => setCar(e.target.value.slice(0, 60))} placeholder="e.g. Civic EK" className={`${inputClass} ${shownAtty ? 'text-gold!' : ''} h-10 xl:[@media(min-height:680px)]:h-11 xl:[@media(min-height:820px)]:h-12`} disabled={!canEdit} />
            </label>
            {(suggestions.length > 0 || rosterSuggestions.length > 0) && (
              <ul className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-line bg-panel-2 shadow-2xl">
                {suggestions.map(sg => (
                  <li key={sg.id}>
                    <button
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => pickEntry(sg)}
                      className="flex min-h-11 w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-line"
                    >
                      <span className="tnum w-12 font-bold text-white">#{sg.carNumber}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-white">{sg.driverName}</span>
                        {sg.car && <span className="block text-xs text-muted">{sg.car}</span>}
                      </span>
                      <ClassBadge cls={sg.class} />
                    </button>
                  </li>
                ))}
                {rosterSuggestions.length > 0 && (
                  <li className="border-t border-line px-3 pb-0.5 pt-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">Pre-registered</li>
                )}
                {rosterSuggestions.map(r => (
                  <li key={r.id}>
                    <button
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => pickRoster(r)}
                      className="flex min-h-11 w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-line"
                    >
                      <UserPlus size={16} className="w-12 shrink-0 text-muted" />
                      <span className="min-w-0 flex-1">
                        <span className={`block font-semibold ${r.attyCar ? 'text-gold' : 'text-white'}`}>{r.driverName}</span>
                        <span className={`block text-xs ${r.attyCar ? 'text-gold' : 'text-muted'}`}>{r.car || 'Car not set yet'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5 md:grid-cols-6">
            {CLASSES.map(c => (
              <button
                key={c}
                onClick={() => setCls(c)}
                disabled={!canEdit}
                className={`h-8 rounded-lg border px-1 text-xs font-bold uppercase leading-tight xl:[@media(min-height:680px)]:h-9 xl:[@media(min-height:820px)]:h-10 ${cls === c ? 'border-white bg-white text-black' : 'border-line bg-bg text-chrome'}`}
              >
                {c}
              </button>
            ))}
          </div>
          {detailsReady && (
          <div className="flex min-h-8 flex-wrap items-center gap-2 rounded-lg bg-bg px-2.5 py-0.5 text-sm [&_button]:h-7">
            {entry ? (
              <>
                <Check size={15} className="text-good" />
                <span className="font-semibold text-white">Existing entry</span>
                {entry.isHidden && <span className="font-bold uppercase text-amber-300">Hidden</span>}
                {entry.car !== car.trim() && car.trim() && <span className="text-xs text-amber-300">Car differs: use Edit</span>}
                <span className="ml-auto flex gap-1">
                  {canEdit && (
                    <>
                      <button className={btn('ghost', 'sm')} onClick={() => setEditDetails(true)}>
                        <Pencil size={13} /> Edit
                      </button>
                      <button className={btn('ghost', 'sm')} onClick={() => setEntryHidden(event.id, entry.id, !entry.isHidden).catch(fail)}>
                        {entry.isHidden ? <Eye size={13} /> : <EyeOff size={13} />} {entry.isHidden ? 'Show' : 'Hide'}
                      </button>
                    </>
                  )}
                  <button className={btn('ghost', 'sm')} onClick={clearEntry} aria-label="Clear entry">
                    <X size={13} />
                  </button>
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold text-amber-300">New entry</span>
                <span className="text-xs text-muted">created when you save a lap</span>
                <span className="ml-auto flex gap-1">
                  {canEdit && (
                    <button className={btn('ghost', 'sm')} onClick={saveEntryOnly}>
                      Add without lap
                    </button>
                  )}
                  <button className={btn('ghost', 'sm')} onClick={clearEntry} aria-label="Clear entry">
                    <X size={13} />
                  </button>
                </span>
              </>
            )}
          </div>
          )}
        </section>

        {/* Lap entry: on laptops it fills the rest of the column, the time
            block centred in any spare height and the Save row at the bottom. */}
        <section className={`${card} space-y-1.5 xl:flex xl:flex-1 xl:flex-col xl:space-y-0 xl:gap-2`}>
          <div className="flex flex-wrap items-center gap-1.5 [&>button.ml-auto]:h-8">
            <span className={`${label} mb-0 mr-1`}>Lap · S{session || '–'}</span>
            {Array.from({ length: nextLap }, (_, i) => i + 1).map(n => (
              <button
                key={n}
                onClick={() => setLapPick(n === nextLap ? null : n)}
                className={`tnum h-8 min-w-10 rounded-lg px-2 text-sm font-bold xl:[@media(min-height:680px)]:h-9 xl:[@media(min-height:680px)]:min-w-11 ${n === lapNumber ? 'bg-white text-black' : 'bg-panel-2 text-chrome'}`}
              >
                L{n}
              </button>
            ))}
            {replacing && <span className="text-[11px] font-bold uppercase text-amber-300">Replaces saved L{lapNumber}</span>}
            {canEdit && entry && session >= 1 && (
              onTrackHere ? (
                <button className={`${btn('ghost', 'sm')} ml-auto`} onClick={() => setOnTrack(event.id, null).catch(fail)}>
                  <X size={14} /> Clear On Track
                </button>
              ) : (
                <button className={`${btn('ghost', 'sm')} ml-auto border-red/60 text-red-bright`} onClick={() => setOnTrack(event.id, { entryId: entry.id, session }).catch(fail)}>
                  <Radio size={14} /> Set On Track
                </button>
              )
            )}
          </div>

          {fourthLapWarning && (
            <p className="flex items-start gap-2 rounded-lg border border-amber-400/70 bg-amber-400/10 px-2.5 py-1.5 text-xs font-semibold text-amber-200">
              <AlertTriangle size={16} className="shrink-0" />
              Already {countInSession} laps in Session {session}. You can still save it, then choose a lap to exclude.
            </p>
          )}

          {/* Time block + Save row: a size container, so everything inside scales with its height. */}
          <div className="space-y-1.5 xl:flex xl:min-h-[11.5rem] xl:flex-1 xl:flex-col xl:justify-evenly xl:gap-2 xl:space-y-0 xl:[container-type:size]">
          <TimeFields
            ref={secondsRef}
            compact
            minutes={minutes}
            seconds={seconds}
            penalty={penalty}
            onMinutes={setMinutes}
            onSeconds={v => { setSeconds(v); setShowTimeError(false); }}
            onEnter={() => save('time')}
            disabled={!canEdit}
            showError={showTimeError}
          />
          <PenaltyStepper compact value={penalty} onChange={setPenalty} disabled={!canEdit} />
          <div className="grid grid-cols-[2fr_1fr_1fr] gap-2">
            <button className={`${btn('primary', 'lg')} h-11 text-base xl:h-[clamp(2.75rem,19cqh,5rem)] xl:text-[clamp(1rem,5.5cqh,1.5rem)]`} onClick={() => save('time')} disabled={disabledSave}>
              <Check size={20} /> Save lap {lapNumber}
            </button>
            <button className={`${btn('subtle', 'lg')} h-11 xl:h-[clamp(2.75rem,19cqh,5rem)] xl:text-[clamp(1rem,5cqh,1.375rem)]`} onClick={() => save('DNF')} disabled={disabledSave}>
              DNF
            </button>
            <button className={`${btn('subtle', 'lg')} h-11 xl:h-[clamp(2.75rem,19cqh,5rem)] xl:text-[clamp(1rem,5cqh,1.375rem)]`} onClick={() => save('DNS')} disabled={disabledSave}>
              DNS
            </button>
          </div>
          </div>
        </section>

        {/* Below the form on narrower screens */}
        <div className="space-y-2 xl:hidden">
          {lapGrid}
          {entryList}
        </div>
      </div>

      {/* Third column on wide screens */}
      <div className="hidden min-h-0 flex-col gap-2 xl:flex">
        {lapGrid ?? (
          <section className={`${card} shrink-0 text-sm text-muted`}>Pick an entry to see its laps.</section>
        )}
        {entryList}
      </div>

      {toast && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-3" role="status">
          <div className={`mx-auto flex max-w-xl items-center gap-2 rounded-xl px-4 py-3 font-bold shadow-2xl ${toast.kind === 'ok' ? 'bg-good text-black' : 'bg-red text-white'}`}>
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

      {editEntry && editLapView && (
        <EditLapDialog event={event} entry={editEntry} lap={editLapView} onClose={() => { setEditTarget(null); focusSeconds(); }} />
      )}

      {editDetails && entry && (
        <EditDetailsDialog
          event={event}
          entry={entry}
          entries={entries}
          onSaved={d => { setCarNumber(d.carNumber); setDriverName(d.driverName); setCar(d.car); setCls(d.class); setAttyCar(!!d.attyCar); }}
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
  const [d, setD] = useState<EntryDetails>({ carNumber: entry.carNumber, driverName: entry.driverName, car: entry.car, class: entry.class, attyCar: entry.attyCar });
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
        <label className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 ${d.attyCar ? 'border-gold/70 bg-gold/10' : 'border-line bg-bg'}`}>
          <input type="checkbox" className="h-5 w-5 accent-[#E8C252]" checked={!!d.attyCar} onChange={e => setD({ ...d, attyCar: e.target.checked })} />
          <span className={`text-sm font-semibold ${d.attyCar ? 'text-gold' : 'text-chrome'}`}>Former Atty. Jed Neri car <span className="font-normal text-muted">(name and car shown in gold)</span></span>
        </label>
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

/**
 * All entries, grouped by class. Uses as few columns as it needs to show every
 * entry in the space it has: one centred column for a few entries, up to as
 * many 9rem columns as fit for a full field. Class headings are centred.
 */
function EntryList({
  listed, total, pre, onPickRoster, selectedRosterId, filter, onFilter, selectedId, onPick, onShow,
}: {
  listed: Entry[];
  total: number;
  pre: RosterItem[];
  onPickRoster: (r: RosterItem) => void;
  selectedRosterId: string | null;
  filter: string;
  onFilter: (v: string) => void;
  selectedId: string | null;
  onPick: (e: Entry) => void;
  onShow?: (e: Entry) => void;
}) {
  // The outer box has the height; the list inside grows to fit its columns,
  // so an overflow shows up as the list being taller than the box.
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const groupCount = new Set(listed.map(e => e.class)).size + (pre.length > 0 ? 1 : 0);
  const maxCols = Math.max(1, Math.floor((box.w + 16) / (144 + 16)));
  const rowsFit = Math.max(1, Math.floor(box.h / 23));
  // A class heading is a little shorter than a row; count it as one.
  const estimate = box.h === 0 ? 1 : Math.max(1, Math.ceil((listed.length + pre.length + groupCount) / rowsFit));
  // Column breaks never split a row, so the estimate can fall a little short:
  // add a column while the list still overflows and another one fits.
  const [extra, setExtra] = useState(0);
  const listCols = Math.min(maxCols, estimate + extra);
  useEffect(() => setExtra(0), [estimate, maxCols]);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && box.h > 0 && list.offsetHeight > box.h + 1 && listCols < maxCols) setExtra(x => x + 1);
  });
  const label = 'mb-0.5 block text-[10px] font-bold uppercase leading-tight tracking-wider text-muted';
  const card = 'rounded-xl border border-line bg-panel p-2';

  return (
    <section className={`${card} flex min-h-0 flex-col xl:flex-1`}>
      <div className="mb-1.5 flex items-center gap-2">
        <span className={`${label} mb-0`}>All entries ({total}){pre.length > 0 && <span className="normal-case tracking-normal"> · {pre.length} pre-registered</span>}</span>
        <div className="relative ml-auto w-36">
          <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-muted" />
          <input value={filter} onChange={e => onFilter(e.target.value)} placeholder="Filter" className="h-8 w-full rounded-lg border border-line bg-bg pl-7 pr-2 text-sm text-white focus:border-chrome focus:outline-none" />
        </div>
      </div>
      {/* Grouped by class under a small heading. Compact rows flow into as many
          columns as fit, so ~30 entries show without scrolling. */}
      <div ref={boxRef} className="min-h-0 flex-1 overflow-y-auto">
      <ul ref={listRef} className={`gap-x-5 ${listCols === 1 ? 'mx-auto max-w-sm' : ''}`} style={{ columnCount: listCols }}>
        {listed.map((e, i) => {
          const pending = sessionsNeedingExclusion(e.laps);
          const first = i === 0 || listed[i - 1].class !== e.class;
          const count = first ? listed.filter(x => x.class === e.class).length : 0;
          return (
            <li key={e.id} className={`break-inside-avoid ${e.isHidden ? 'opacity-50' : ''}`}>
              {first && (
                <p className={`flex items-center gap-2 px-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-chrome ${i === 0 ? '' : 'pt-1'}`}>
                  <span className="h-px flex-1 bg-line" />
                  <span className="whitespace-nowrap">{e.class} <span className="text-muted">· {count}</span></span>
                  <span className="h-px flex-1 bg-line" />
                </p>
              )}
              <div className={`flex items-center gap-1 ${first ? '' : 'border-t border-line/50'}`}>
                <button
                  onClick={() => onPick(e)}
                  title={`#${e.carNumber} ${e.driverName} · ${e.class}`}
                  className={`flex h-[22px] min-w-0 flex-1 items-center gap-1.5 rounded px-1 text-left hover:bg-panel-2 ${selectedId === e.id ? 'bg-panel-2 ring-1 ring-chrome/40' : ''}`}
                >
                  <span className="tnum w-8 shrink-0 text-sm font-bold text-white">#{e.carNumber}</span>
                  <span className={`min-w-0 flex-1 truncate text-sm ${e.attyCar ? 'text-gold' : ''}`}>{e.driverName}</span>
                  {pending.length > 0 && <AlertTriangle size={13} className="shrink-0 text-amber-300" aria-label="Choose a lap to exclude" />}
                </button>
                {e.isHidden && onShow && (
                  <button className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded border border-line text-chrome hover:text-white" onClick={() => onShow(e)} aria-label={`Show ${e.driverName}`}>
                    <Eye size={13} />
                  </button>
                )}
              </div>
            </li>
          );
        })}
        {/* Pre-registered drivers not entered yet: tap to fill driver and car, then add car # and class. */}
        {pre.map((r, i) => (
          <li key={r.id} className="break-inside-avoid">
            {i === 0 && (
              <p className={`flex items-center gap-2 px-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-muted ${listed.length === 0 ? '' : 'pt-1'}`}>
                <span className="h-px flex-1 bg-line" />
                <span className="whitespace-nowrap">Pre-registered · {pre.length}</span>
                <span className="h-px flex-1 bg-line" />
              </p>
            )}
            <div className={i === 0 ? '' : 'border-t border-line/50'}>
              <button
                onClick={() => onPickRoster(r)}
                title={`${r.driverName}${r.car ? ` · ${r.car}` : ' · car not set yet'} (not entered yet)`}
                className={`flex h-[22px] w-full min-w-0 items-center gap-1.5 rounded px-1 text-left hover:bg-panel-2 ${selectedRosterId === r.id ? 'bg-panel-2 ring-1 ring-chrome/40' : ''}`}
              >
                <UserPlus size={13} className="w-8 shrink-0 text-subtle" />
                <span className={`min-w-0 shrink truncate text-sm ${r.attyCar ? 'text-gold' : 'text-chrome'}`}>{r.driverName}</span>
                {r.car && <span className={`min-w-0 flex-1 truncate text-xs ${r.attyCar ? 'text-gold/70' : 'text-subtle'}`}>{r.car}</span>}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {listed.length === 0 && pre.length === 0 && <p className="py-6 text-center text-sm text-muted">{filter ? 'No matches' : 'No entries yet'}</p>}
      </div>
    </section>
  );
}
