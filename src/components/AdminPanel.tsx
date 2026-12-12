import { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, Check, Eye, EyeOff, Flag, History, KeyRound, Pencil, RefreshCw, RotateCcw, Star, Trash2 } from 'lucide-react';
import { adminFetch } from '../hooks/useAuth';
import { useLiveEvent } from '../hooks/useLiveEvent';
import {
  createEvent, fetchEvents, kartzoneRecordsLoaded, loadKartzoneRecords, loadRota2025, resetEventEntries, rota2025Loaded,
  setCurrentEvent, setEventStatus, updateEventInfo,
} from '../data';
import { KARTZONE_TOP_30 } from '../seed/kartzoneRecords';
import { ROTA_2025_EVENT, ROTA_2025_RESULTS } from '../seed/rotaTimeAttack2025';
import type { PublicConfig, RaceEvent } from '../types';
import { formatEventDate } from './EventHeader';
import ResetEventDialog from './ResetEventDialog';
import RosterAdmin from './RosterAdmin';
import { btn, ConfirmDialog, ErrorText, errorMessage, inputClass, Modal } from './ui';

const label = 'mb-1 block text-[10px] font-bold uppercase tracking-wider text-muted';
const card = 'space-y-3 rounded-xl border border-line bg-panel p-4';

export default function AdminPanel({ config }: { config: PublicConfig | null }) {
  const [events, setEvents] = useState<RaceEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => fetchEvents().then(setEvents).catch(e => setError(errorMessage(e))), []);
  useEffect(() => { reload(); }, [reload, config?.currentEventId]);

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-16">
      <OperatorPassword passwordVersion={config?.passwordVersion ?? 0} />
      <CreateEvent onCreated={reload} />
      <section className={card}>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">Events</h2>
          <button className={btn('ghost', 'sm')} onClick={reload}><RefreshCw size={14} /> Refresh</button>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        {events.length === 0 && <p className="text-sm text-muted">No events yet. Create one above.</p>}
        <ul className="space-y-2">
          {events.map(ev => (
            <EventRow key={ev.id} event={ev} isCurrent={config?.currentEventId === ev.id} onChanged={reload} />
          ))}
        </ul>
      </section>
      <RosterAdmin currentEventId={config?.currentEventId ?? null} />
      <HistoricalData onChanged={reload} />
      <p className="text-center text-[11px] text-subtle">App version {__APP_VERSION__}</p>
    </div>
  );
}

/** One-time imports of past results: the Kartzone records board and the 2025 Power of Atty. */
function HistoricalData({ onChanged }: { onChanged: () => void }) {
  const [state, setState] = useState<{ records: boolean; rota: boolean } | null>(null);
  const [dialog, setDialog] = useState<'records' | 'rota' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const check = useCallback(
    () =>
      Promise.all([kartzoneRecordsLoaded(), rota2025Loaded()])
        .then(([records, rota]) => { setState({ records, rota }); setError(null); })
        .catch(e =>
          setError(
            /permission|insufficient/i.test(String(e?.message ?? e))
              ? "Firebase's security rules are out of date. Publish the latest firestore.rules (Firebase console → Firestore Database → Rules), then reload this page."
              : errorMessage(e),
          ),
        ),
    [],
  );
  useEffect(() => { check(); }, [check]);

  const item = (done: boolean | undefined, title: string, detail: string, onLoad: () => void) => (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg p-3">
      <div className="min-w-0">
        <p className="font-bold text-white">{title}</p>
        <p className="text-xs text-muted">{detail}</p>
      </div>
      {done ? (
        <span className="flex items-center gap-1 text-xs font-bold uppercase text-good"><Check size={14} /> Loaded</span>
      ) : (
        <button className={btn('ghost', 'sm')} onClick={onLoad} disabled={state === null}>Load</button>
      )}
    </li>
  );

  return (
    <section className={card}>
      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-white"><History size={16} /> Historical data</h2>
      {error && <ErrorText>{error}</ErrorText>}
      <ul className="space-y-2">
        {item(state?.records, 'Kartzone top 30 track records', `${KARTZONE_TOP_30.length} lap records for the Records tab. Edit or hide them there.`, () => setDialog('records'))}
        {item(state?.rota, `${ROTA_2025_EVENT.name} (2025)`, `${ROTA_2025_RESULTS.length} class entries, official best laps. Added as a finalized past event.`, () => setDialog('rota'))}
      </ul>
      {dialog === 'records' && (
        <ConfirmDialog
          title="Load track records?"
          message={<>Adds the {KARTZONE_TOP_30.length} Kartzone top lap times to the Records tab, visible to everyone.</>}
          confirmLabel="Load records"
          onConfirm={async () => { await loadKartzoneRecords(); await check(); }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'rota' && <ImportRotaDialog onClose={() => setDialog(null)} onDone={() => { check(); onChanged(); }} />}
    </section>
  );
}

function ImportRotaDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState('');
  const [venue, setVenue] = useState('Kartzone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await loadRota2025({ date, venue });
      onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };
  return (
    <Modal title="Add 2025 results" onClose={busy ? () => {} : onClose}>
      <form className="space-y-3" onSubmit={run}>
        <p className="text-sm text-chrome">
          Creates <b>{ROTA_2025_EVENT.name}</b> as a finalized event with each entry's official best lap. It shows under Events; the current event doesn't change.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <label><span className={label}>Date (optional)</span><input type="date" className={inputClass} value={date} onChange={e => setDate(e.target.value)} /></label>
          <label><span className={label}>Venue</span><input className={inputClass} value={venue} onChange={e => setVenue(e.target.value)} maxLength={100} /></label>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={btn('ghost')} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className={btn('primary')} disabled={busy}>{busy ? 'Adding…' : 'Add event'}</button>
        </div>
      </form>
    </Modal>
  );
}

function EditEventDialog({ event, onClose, onSaved }: { event: RaceEvent; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(event.name);
  const [date, setDate] = useState(event.date);
  const [venue, setVenue] = useState(event.venue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await updateEventInfo(event.id, { name, date, venue });
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };
  return (
    <Modal title="Edit event" onClose={busy ? () => {} : onClose}>
      <form className="space-y-3" onSubmit={save}>
        <label className="block"><span className={label}>Name</span><input className={inputClass} value={name} onChange={e => setName(e.target.value)} maxLength={100} required /></label>
        <div className="grid grid-cols-2 gap-2">
          <label><span className={label}>Date</span><input type="date" className={inputClass} value={date} onChange={e => setDate(e.target.value)} /></label>
          <label><span className={label}>Venue</span><input className={inputClass} value={venue} onChange={e => setVenue(e.target.value)} maxLength={100} /></label>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={btn('ghost')} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className={btn('primary')} disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

function OperatorPassword({ passwordVersion }: { passwordVersion: number }) {
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const isSet = passwordVersion > 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await adminFetch('/api/admin/set-operator-password', { newPassword: pw });
      setPw('');
      setMsg({ ok: true, text: isSet ? 'Password changed. Every operator has been signed out.' : 'Operator password set.' });
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    }
    setBusy(false);
  };

  return (
    <form className={card} onSubmit={save}>
      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-white">
        <KeyRound size={16} /> Operator password
      </h2>
      <p className="text-sm text-muted">
        {isSet
          ? 'Operators sign in with one shared password. Changing it signs out every operator on every device; they sign in again with the new one.'
          : 'No operator password yet. Set one so operators can sign in.'}
      </p>
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          value={pw}
          onChange={e => setPw(e.target.value)}
          placeholder={isSet ? 'New password' : 'Password'}
          autoComplete="new-password"
          minLength={6}
          className={`${inputClass} pr-12`}
        />
        <button type="button" onClick={() => setShow(s => !s)} className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center text-muted" aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
      {msg && <p className={`text-sm font-semibold ${msg.ok ? 'text-good' : 'text-red-bright'}`}>{msg.text}</p>}
      <button type="submit" className={`${btn('primary')} w-full`} disabled={busy || pw.length < 6}>
        {busy ? 'Saving…' : isSet ? 'Change password' : 'Set password'}
      </button>
    </form>
  );
}

function CreateEvent({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState('');
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [venue, setVenue] = useState('');
  const [makeCurrent, setMakeCurrent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createEvent({ name, date, venue }, makeCurrent);
      setName('');
      setVenue('');
      onCreated();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <form className={card} onSubmit={submit}>
      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-white">
        <CalendarPlus size={16} /> Create event
      </h2>
      <label className="block"><span className={label}>Name</span><input className={inputClass} value={name} onChange={e => setName(e.target.value)} placeholder="Power of Atty Round 1" maxLength={100} required /></label>
      <div className="grid grid-cols-2 gap-2">
        <label><span className={label}>Date</span><input type="date" className={inputClass} value={date} onChange={e => setDate(e.target.value)} required /></label>
        <label><span className={label}>Venue</span><input className={inputClass} value={venue} onChange={e => setVenue(e.target.value)} maxLength={100} /></label>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={makeCurrent} onChange={e => setMakeCurrent(e.target.checked)} className="h-5 w-5 accent-red-600" />
        Make it the current event (the one the board and terminal show)
      </label>
      {error && <ErrorText>{error}</ErrorText>}
      <button type="submit" className={`${btn('primary')} w-full`} disabled={busy || !name.trim()}>Create event</button>
    </form>
  );
}

function EventRow({ event, isCurrent, onChanged }: { event: RaceEvent; isCurrent: boolean; onChanged: () => void }) {
  const [dialog, setDialog] = useState<'edit' | 'final' | 'reopen' | 'current' | 'reset' | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <li className={`rounded-lg border p-3 ${isCurrent ? 'border-red/60 bg-red/5' : 'border-line bg-bg'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-white">
            {event.name}{' '}
            {isCurrent && <span className="ml-1 rounded bg-red px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Current</span>}{' '}
            <span className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${event.status === 'final' ? 'bg-white text-black' : 'bg-panel-2 text-chrome'}`}>
              {event.status === 'final' ? 'Final' : 'Open'}
            </span>
          </p>
          <p className="text-xs text-muted">
            {[formatEventDate(event.date), event.venue, `${event.sessionCount} session${event.sessionCount === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button className={btn('ghost', 'sm')} onClick={() => setDialog('edit')}><Pencil size={14} /> Edit</button>
        {!isCurrent && <button className={btn('ghost', 'sm')} onClick={() => setDialog('current')}><Star size={14} /> Set current</button>}
        {event.status === 'open' ? (
          <button className={btn('ghost', 'sm')} onClick={() => setDialog('final')}><Flag size={14} /> Finalize</button>
        ) : (
          <button className={btn('ghost', 'sm')} onClick={() => setDialog('reopen')}><RotateCcw size={14} /> Reopen</button>
        )}
        <button className={`${btn('ghost', 'sm')} text-red-bright`} onClick={() => setDialog('reset')}><Trash2 size={14} /> Reset data</button>
      </div>
      {error && <p className="mt-2 text-sm text-red-bright">{error}</p>}

      {dialog === 'edit' && <EditEventDialog event={event} onClose={() => setDialog(null)} onSaved={onChanged} />}
      {dialog === 'current' && (
        <ConfirmDialog
          title="Set current event?"
          message={<>The board, big screen and Input Terminal will switch to <b>{event.name}</b> for everyone.</>}
          confirmLabel="Set current"
          onConfirm={async () => { await setCurrentEvent(event.id); onChanged(); }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'final' && (
        <ConfirmDialog
          title="Finalize event?"
          message={<>The board shows <b>FINAL RESULTS</b>, operators can no longer change <b>{event.name}</b>, and On Track is cleared. You can reopen it later.</>}
          confirmLabel="Finalize"
          onConfirm={async () => { await setEventStatus(event.id, 'final'); onChanged(); }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'reopen' && (
        <ConfirmDialog
          title="Reopen event?"
          message={<>The board goes back to LIVE and operators can edit <b>{event.name}</b> again.</>}
          confirmLabel="Reopen"
          onConfirm={async () => { await setEventStatus(event.id, 'open'); onChanged(); }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'reset' && <ResetLoader event={event} onClose={() => { setDialog(null); onChanged(); }} onError={setError} />}
    </li>
  );
}

/** Loads the event's entries (for the backup and counts), then shows the reset dialog. */
function ResetLoader({ event, onClose, onError }: { event: RaceEvent; onClose: () => void; onError: (e: string) => void }) {
  const live = useLiveEvent(event.id);
  useEffect(() => {
    if (live.error) {
      onError(live.error);
      onClose();
    }
  }, [live.error, onError, onClose]);
  if (live.loading || live.error) return null;
  return <ResetEventDialog event={live.event ?? event} entries={live.entries} onConfirm={() => resetEventEntries(event.id)} onClose={onClose} />;
}
