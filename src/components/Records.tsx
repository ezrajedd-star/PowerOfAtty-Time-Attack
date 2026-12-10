import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  createRecord, deleteRecord, listenRecords, loadKartzoneRecords, setRecordHidden, updateRecord, type RecordDetails,
} from '../data';
import { rankRecords, type TrackRecord } from '../lib/records';
import { formatTime, parseLapTime } from '../lib/timeUtils';
import { btn, ConfirmDialog, ErrorText, errorMessage, inputClass, Modal } from './ui';

const head = 'text-[10px] font-bold uppercase tracking-wider text-muted';
const COLS = 'md:grid-cols-[3.5rem_minmax(9rem,1fr)_minmax(10rem,1.4fr)_6.5rem_4rem_8rem]';
const COLS_ADMIN = 'md:grid-cols-[3.5rem_minmax(9rem,1fr)_minmax(10rem,1.4fr)_6.5rem_4rem_8rem_11rem]';

function useRecords() {
  const [records, setRecords] = useState<TrackRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => listenRecords(setRecords, e => setError(e.message)), []);
  return { records, error };
}

/** Badge for a record's class: free text, plain outline like the event classes. */
function RecordClass({ cls }: { cls: string }) {
  if (!cls) return null;
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-sm border border-chrome/35 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide text-chrome">
      {cls}
    </span>
  );
}

export default function Records({ isAdmin }: { isAdmin: boolean }) {
  const { records, error } = useRecords();
  const [classFilter, setClassFilter] = useState<string | null>(null);
  const [editing, setEditing] = useState<TrackRecord | 'new' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loadingSeed, setLoadingSeed] = useState(false);

  const classes = useMemo(
    () => [...new Set((records ?? []).filter(r => !r.isHidden && r.class).map(r => r.class))].sort(),
    [records],
  );
  const ranked = useMemo(() => rankRecords(records ?? []), [records]);
  const rows = ranked.filter(r => (isAdmin || r.place !== null) && (!classFilter || r.record.class === classFilter));
  const cols = isAdmin ? COLS_ADMIN : COLS;
  const shown = rows.filter(r => r.place !== null);
  const hidden = rows.filter(r => r.place === null);

  const toggleHidden = (r: TrackRecord) => setRecordHidden(r.id, !r.isHidden).catch(e => setActionError(errorMessage(e)));

  const loadSeed = async () => {
    setLoadingSeed(true);
    setActionError(null);
    try {
      await loadKartzoneRecords();
    } catch (e) {
      setActionError(errorMessage(e));
    }
    setLoadingSeed(false);
  };

  const row = (r: TrackRecord, place: number | null) => (
    <div
      key={r.id}
      className={`tnum grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 border-b border-line/70 px-3 py-2.5 last:border-b-0 md:gap-2 md:py-2 ${cols} ${
        place === null ? 'opacity-50' : ''
      }`}
    >
      <span className={`row-span-2 text-xl font-bold md:row-span-1 ${place === 1 ? 'text-red-bright' : 'text-white'}`}>{place ?? '–'}</span>

      {/* Phone: driver, then car / year / class */}
      <span className="min-w-0 md:hidden">
        <span className="block break-words text-base font-bold leading-tight text-white">{r.driver}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
          <RecordClass cls={r.class} />
          {r.car && <span>{r.car}</span>}
          {r.year && <span>{r.year}</span>}
          {place === null && <span className="font-bold uppercase text-red-bright">Hidden</span>}
        </span>
      </span>
      <span className="flex items-center justify-end gap-1 md:hidden">
        <span className={`rounded px-1.5 text-lg font-bold ${place === 1 ? 'bg-fastest text-white' : 'text-white'}`}>{formatTime(r.timeMs)}</span>
      </span>

      {/* Desktop */}
      <span className="hidden min-w-0 break-words font-bold text-white md:block">
        {r.driver} {place === null && <span className="ml-1 text-[10px] font-bold uppercase text-red-bright">Hidden</span>}
      </span>
      <span className="hidden min-w-0 truncate text-chrome md:block">{r.car}</span>
      <span className="hidden text-right md:block">
        <span className={`rounded px-1.5 py-0.5 text-base font-bold ${place === 1 ? 'bg-fastest text-white' : 'text-white'}`}>{formatTime(r.timeMs)}</span>
      </span>
      <span className="hidden text-sm text-muted md:block">{r.year ?? ''}</span>
      <span className="hidden md:block"><RecordClass cls={r.class} /></span>

      {isAdmin && (
        <span className="col-span-3 flex justify-end gap-1.5 pt-1 md:col-span-1 md:pt-0">
          <button className={btn('ghost', 'sm')} onClick={() => setEditing(r)}><Pencil size={14} /> Edit</button>
          <button className={btn('ghost', 'sm')} onClick={() => toggleHidden(r)}>
            {r.isHidden ? <><Eye size={14} /> Show</> : <><EyeOff size={14} /> Hide</>}
          </button>
        </span>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold uppercase tracking-wide text-white sm:text-2xl">Kartzone track records</h2>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Fastest laps ever recorded · all events</p>
        </div>
        {isAdmin && (
          <button className={btn('primary', 'sm')} onClick={() => setEditing('new')}><Plus size={16} /> Add record</button>
        )}
      </div>

      {classes.length > 1 && (
        <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-panel p-1">
          {[null, ...classes].map(c => (
            <button
              key={c ?? 'all'}
              onClick={() => setClassFilter(c)}
              className={`h-9 rounded-lg px-3 text-xs font-bold uppercase tracking-wider ${classFilter === c ? 'bg-red text-white' : 'text-muted hover:text-white'}`}
            >
              {c ?? 'All'}
            </button>
          ))}
        </div>
      )}

      {(error || actionError) && <ErrorText>{error ? `Can't load the records: ${error}` : actionError}</ErrorText>}
      {!records && !error && <p className="p-10 text-center text-muted">Loading…</p>}

      {records && records.length === 0 && (
        <div className="rounded-xl border border-line bg-panel p-8 text-center">
          <p className="text-lg font-bold text-white">No records yet</p>
          {isAdmin ? (
            <>
              <p className="mt-1 text-sm text-muted">Load the Kartzone top 30 overall lap times, or add records one by one.</p>
              <button className={`${btn('primary')} mt-4`} onClick={loadSeed} disabled={loadingSeed}>
                <Download size={16} /> {loadingSeed ? 'Loading…' : 'Load Kartzone top 30'}
              </button>
            </>
          ) : (
            <p className="mt-1 text-sm text-muted">Track records will appear here.</p>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-line bg-panel/80">
          <div className={`hidden gap-2 border-b border-line bg-panel-2 px-3 py-2 md:grid ${cols} ${head}`}>
            <span>Place</span>
            <span>Driver</span>
            <span>Car</span>
            <span className="text-right">Time</span>
            <span>Year</span>
            <span>Class</span>
            {isAdmin && <span />}
          </div>
          {shown.map(r => row(r.record, r.place))}
          {hidden.length > 0 && (
            <>
              <p className="border-b border-line/70 bg-panel-2 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                Hidden: only you see these, not ranked
              </p>
              {hidden.map(r => row(r.record, null))}
            </>
          )}
        </div>
      )}

      {editing && (
        <RecordDialog
          record={editing === 'new' ? null : editing}
          classes={classes}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function RecordDialog({ record, classes, onClose }: { record: TrackRecord | null; classes: string[]; onClose: () => void }) {
  const [driver, setDriver] = useState(record?.driver ?? '');
  const [car, setCar] = useState(record?.car ?? '');
  const [time, setTime] = useState(record ? formatTime(record.timeMs).replace(/^0:/, '') : '');
  const [year, setYear] = useState(record?.year ? String(record.year) : String(new Date().getFullYear()));
  const [cls, setCls] = useState(record?.class ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const label = 'mb-1 block text-[10px] font-bold uppercase tracking-wider text-muted';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseLapTime('0', time);
    if (!parsed.ok) return setError(parsed.error);
    const y = year.trim() ? Number(year) : null;
    if (y !== null && (!Number.isInteger(y) || y < 1950 || y > 2100)) return setError('Year must be like 2024');
    if (!driver.trim()) return setError('Enter the driver');
    const details: RecordDetails = { driver, car, timeMs: parsed.ms, year: y, class: cls };
    setBusy(true);
    setError(null);
    try {
      if (record) await updateRecord(record.id, details);
      else await createRecord(details);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  if (confirmDelete && record) {
    return (
      <ConfirmDialog
        title="Delete record?"
        message={<>This removes <b>{record.driver}</b>'s {formatTime(record.timeMs)} for good. To keep it but take it off the list, use Hide instead.</>}
        confirmLabel="Delete"
        danger
        onConfirm={() => deleteRecord(record.id)}
        onClose={onClose}
      />
    );
  }

  return (
    <Modal title={record ? 'Edit record' : 'Add record'} onClose={busy ? () => {} : onClose}>
      <form className="space-y-3" onSubmit={save}>
        <label className="block"><span className={label}>Driver</span>
          <input className={inputClass} value={driver} onChange={e => setDriver(e.target.value)} maxLength={60} autoFocus={!record} />
        </label>
        <label className="block"><span className={label}>Car</span>
          <input className={inputClass} value={car} onChange={e => setCar(e.target.value)} maxLength={60} />
        </label>
        <div className="grid grid-cols-3 gap-2">
          <label><span className={label}>Time</span>
            <input className={`${inputClass} tnum`} value={time} onChange={e => setTime(e.target.value)} placeholder="29.313" inputMode="decimal" />
          </label>
          <label><span className={label}>Year</span>
            <input className={`${inputClass} tnum`} value={year} onChange={e => setYear(e.target.value)} inputMode="numeric" maxLength={4} />
          </label>
          <label><span className={label}>Class</span>
            <input className={inputClass} value={cls} onChange={e => setCls(e.target.value)} list="record-classes" maxLength={30} />
            <datalist id="record-classes">{classes.map(c => <option key={c} value={c} />)}</datalist>
          </label>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        <div className="flex gap-2">
          {record && (
            <button type="button" className={`${btn('ghost')} text-red-bright`} onClick={() => setConfirmDelete(true)} disabled={busy}>
              <Trash2 size={16} /> Delete
            </button>
          )}
          <button type="button" className={`${btn('ghost')} ml-auto`} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className={btn('primary')} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}
