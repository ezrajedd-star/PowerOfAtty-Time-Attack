import { useMemo, useState } from 'react';
import { ClipboardPaste, Pencil, Search, Star, Trash2, Users } from 'lucide-react';
import { addRosterItems, deleteRosterItems, updateEntryDetails, updateRosterItem } from '../data';
import { useLiveEvent } from '../hooks/useLiveEvent';
import { useRoster } from '../hooks/useRoster';
import { norm } from '../lib/entries';
import { newRosterLines, parseRosterText } from '../lib/roster';
import type { RosterItem } from '../types';
import { btn, ConfirmDialog, ErrorText, errorMessage, inputClass, Modal } from './ui';

const label = 'mb-1 block text-[10px] font-bold uppercase tracking-wider text-muted';
const sameCar = (a: { driverName: string; car: string }, b: { driverName: string; car: string }) =>
  norm(a.driverName) === norm(b.driverName) && norm(a.car) === norm(b.car);

/**
 * Drivers (and cars, if known) entered before the event. In the Input Terminal,
 * typing a driver's name offers them, so only the car # and class are left to
 * fill in. The star marks a car once owned by Atty. Jed Neri: shown in gold.
 */
export default function RosterAdmin({ currentEventId }: { currentEventId: string | null }) {
  const { roster, error: loadError } = useRoster(true);
  const live = useLiveEvent(currentEventId);
  const [text, setText] = useState('');
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState<RosterItem | 'new' | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const parsed = useMemo(() => parseRosterText(text), [text]);
  const fresh = useMemo(() => newRosterLines(parsed, roster), [parsed, roster]);
  const listed = useMemo(() => {
    const q = norm(filter);
    return q ? roster.filter(r => norm(`${r.driverName} ${r.car}`).includes(q)) : roster;
  }, [roster, filter]);
  const goldCount = roster.filter(r => r.attyCar).length;

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(/permission|insufficient/i.test(String((e as Error)?.message ?? e))
        ? "Firebase's security rules are out of date. Publish the latest firestore.rules (Firebase console → Firestore Database → Rules), then reload this page."
        : errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const add = () =>
    run(async () => {
      await addRosterItems(fresh);
      await syncEntries(fresh.filter(l => l.attyCar), true);
      const skipped = parsed.length - fresh.length;
      setNote(`Added ${fresh.length} ${fresh.length === 1 ? 'driver' : 'drivers'}${skipped ? ` · ${skipped} already on the list` : ''}.`);
      setText('');
    });

  /** Saves a roster row, and carries a gold change to matching entries in the current event. */
  const save = (item: RosterItem | null, d: { driverName: string; car: string; attyCar: boolean }) =>
    run(async () => {
      if (item) await updateRosterItem(item.id, d);
      else await addRosterItems([d]);
      if (item ? item.attyCar !== d.attyCar : d.attyCar) await syncEntries([item ?? d], d.attyCar);
    });

  /** Carries a gold change to the matching entries (same driver and car) in the current event. */
  const syncEntries = async (cars: { driverName: string; car: string }[], attyCar: boolean) => {
    const ev = live.event;
    if (!ev || cars.length === 0) return;
    const matches = live.entries.filter(e => e.attyCar !== attyCar && cars.some(c => sameCar(e, c)));
    for (const e of matches) await updateEntryDetails(ev.id, e.id, { carNumber: e.carNumber, driverName: e.driverName, car: e.car, class: e.class, attyCar });
    if (matches.length) setNote(`Also updated ${matches.length} ${matches.length === 1 ? 'entry' : 'entries'} in ${ev.name}.`);
  };

  return (
    <section className="space-y-3 rounded-xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-white">
          <Users size={16} /> Drivers &amp; cars
          <span className="font-semibold normal-case tracking-normal text-muted">
            {roster.length} pre-registered{goldCount > 0 && <> · <span className="text-gold">{goldCount} Atty {goldCount === 1 ? 'car' : 'cars'}</span></>}
          </span>
        </h2>
        <button className={btn('ghost', 'sm')} onClick={() => setEditing('new')}>Add one</button>
      </div>
      <p className="text-xs text-muted">
        Enter drivers before the event. In the Input Terminal, typing a name offers them under <b className="text-chrome">Pre-registered</b>, so only car # and
        class are left to fill in. Tap the <Star size={11} className="inline text-gold" fill="currentColor" /> to mark a car once owned by Atty. Jed Neri: its driver and car show in gold.
      </p>

      {loadError && <ErrorText>{/permission|insufficient/i.test(loadError) ? "Firebase's security rules are out of date. Publish the latest firestore.rules, then reload this page." : loadError}</ErrorText>}
      {error && <ErrorText>{error}</ErrorText>}
      {note && <p className="text-sm font-semibold text-good">{note}</p>}

      <div className="space-y-2 rounded-lg border border-line bg-bg p-3">
        <label className="block">
          <span className={label}>Paste a list: one driver per line, car optional</span>
          <textarea
            value={text}
            onChange={e => { setText(e.target.value); setNote(null); }}
            rows={5}
            placeholder={'Juan Dela Cruz, Civic EK\nMaria Santos - Lancer Evo IX *\nPedro Reyes'}
            className="w-full rounded-lg border border-line bg-panel px-3 py-2 text-sm text-white placeholder:text-subtle focus:border-red focus:outline-none"
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted">
            Separate name and car with a comma, dash or tab (a spreadsheet paste works). End a line with <b className="text-gold">*</b> for an Atty car.
          </p>
          <button className={btn('primary', 'sm')} disabled={busy || fresh.length === 0} onClick={add}>
            <ClipboardPaste size={14} /> Add {fresh.length || ''}
          </button>
        </div>
        {parsed.length > 0 && (
          <ul className="max-h-40 overflow-y-auto text-xs">
            {parsed.map((l, i) => {
              const isNew = fresh.includes(l);
              return (
                <li key={i} className={`flex gap-2 border-t border-line/50 py-0.5 ${isNew ? '' : 'opacity-40'}`}>
                  <span className={`min-w-0 flex-1 truncate font-semibold ${l.attyCar ? 'text-gold' : 'text-white'}`}>{l.driverName}</span>
                  <span className={`min-w-0 flex-1 truncate ${l.attyCar ? 'text-gold' : 'text-chrome'}`}>{l.car || <span className="text-subtle">no car yet</span>}</span>
                  {!isNew && <span className="text-subtle">already listed</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {roster.length > 8 && (
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filter drivers or cars" className={`${inputClass} h-9 pl-8 text-sm`} />
        </div>
      )}

      {roster.length > 0 && (
        <ul className="grid gap-x-4 sm:grid-cols-2">
          {listed.map(r => (
            <li key={r.id} className="flex items-center gap-1 border-b border-line/50 py-0.5">
              <button
                onClick={() => save(r, { ...r, attyCar: !r.attyCar })}
                disabled={busy}
                aria-pressed={r.attyCar}
                aria-label={`${r.attyCar ? 'Unmark' : 'Mark'} ${r.driverName}'s car as an Atty car`}
                title={r.attyCar ? 'Former Atty. Jed Neri car (gold). Tap to unmark.' : 'Mark as a former Atty. Jed Neri car'}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded ${r.attyCar ? 'text-gold' : 'text-subtle hover:text-chrome'}`}
              >
                <Star size={16} fill={r.attyCar ? 'currentColor' : 'none'} />
              </button>
              <span className="min-w-0 flex-1 leading-tight">
                <span className={`block truncate text-sm font-semibold ${r.attyCar ? 'text-gold' : 'text-white'}`}>{r.driverName}</span>
                <span className={`block truncate text-xs ${r.attyCar ? 'text-gold/80' : r.car ? 'text-muted' : 'text-subtle italic'}`}>{r.car || 'car not set yet'}</span>
              </span>
              <button className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted hover:text-white" onClick={() => setEditing(r)} aria-label={`Edit ${r.driverName}`}>
                <Pencil size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {roster.length > 0 && (
        <div className="flex justify-end">
          <button className={btn('ghost', 'sm')} onClick={() => setConfirmClear(true)} disabled={busy}><Trash2 size={14} /> Clear list</button>
        </div>
      )}

      {editing && (
        <RosterDialog
          item={editing === 'new' ? null : editing}
          onSave={d => save(editing === 'new' ? null : editing, d)}
          onDelete={editing === 'new' ? undefined : () => run(() => deleteRosterItems([editing.id]))}
          onClose={() => setEditing(null)}
        />
      )}
      {confirmClear && (
        <ConfirmDialog
          title="Clear the driver list?"
          message={<>Removes all {roster.length} pre-registered drivers. Entries already in events keep their details and gold.</>}
          confirmLabel="Clear list"
          danger
          onConfirm={() => run(() => deleteRosterItems(roster.map(r => r.id)))}
          onClose={() => setConfirmClear(false)}
        />
      )}
    </section>
  );
}

function RosterDialog({
  item, onSave, onDelete, onClose,
}: {
  item: RosterItem | null;
  onSave: (d: { driverName: string; car: string; attyCar: boolean }) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
}) {
  const [driverName, setDriverName] = useState(item?.driverName ?? '');
  const [car, setCar] = useState(item?.car ?? '');
  const [attyCar, setAttyCar] = useState(item?.attyCar ?? false);
  const [busy, setBusy] = useState(false);
  const act = async (f: () => Promise<void>) => {
    setBusy(true);
    await f();
    onClose();
  };
  return (
    <Modal title={item ? 'Edit driver' : 'Add driver'} onClose={onClose}>
      <div className="space-y-3">
        <label className="block"><span className={label}>Driver</span><input autoFocus className={inputClass} value={driverName} onChange={e => setDriverName(e.target.value.slice(0, 60))} /></label>
        <label className="block"><span className={label}>Car (leave blank if not known yet)</span><input className={inputClass} value={car} onChange={e => setCar(e.target.value.slice(0, 60))} /></label>
        <label className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 ${attyCar ? 'border-gold/70 bg-gold/10' : 'border-line bg-bg'}`}>
          <input type="checkbox" className="h-5 w-5 accent-[#E8C252]" checked={attyCar} onChange={e => setAttyCar(e.target.checked)} />
          <span className={`text-sm font-semibold ${attyCar ? 'text-gold' : 'text-chrome'}`}>Former Atty. Jed Neri car <span className="font-normal text-muted">(shown in gold)</span></span>
        </label>
        <div className="flex gap-2">
          {onDelete && <button className={btn('ghost')} disabled={busy} onClick={() => act(onDelete)}><Trash2 size={16} /> Remove</button>}
          <button className={`${btn('primary')} flex-1`} disabled={busy || !driverName.trim()} onClick={() => act(() => onSave({ driverName, car, attyCar }))}>Save</button>
        </div>
      </div>
    </Modal>
  );
}
