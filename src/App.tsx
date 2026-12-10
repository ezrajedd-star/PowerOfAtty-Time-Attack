import { useEffect, useState } from 'react';
import { CalendarDays, Download, KeyRound, LogOut, Medal, Monitor, QrCode, Settings, ShieldCheck, Timer, Trophy } from 'lucide-react';
import { fetchEvents } from './data';
import { useAuth } from './hooks/useAuth';
import { useConfig, useLiveEvent } from './hooks/useLiveEvent';
import { buildEventCsv, csvFileName } from './lib/csv';
import type { RaceEvent } from './types';
import AdminPanel from './components/AdminPanel';
import Board from './components/Board';
import { EventInfo, formatEventDate, LogoBar, OnTrackBanner, StatusBadge } from './components/EventHeader';
import LoginDialog from './components/LoginDialog';
import ShareModal from './components/ShareModal';
import Records from './components/Records';
import Terminal from './components/Terminal';
import { btn, downloadFile, errorMessage, Modal } from './components/ui';

type View = 'board' | 'records' | 'terminal' | 'admin';

function eventParam(): string | null {
  return new URLSearchParams(window.location.search).get('event');
}

export default function App() {
  const { config, error: configError } = useConfig();
  const auth = useAuth(config ? config.passwordVersion : null);
  const [pickedEventId, setPickedEventId] = useState<string | null>(eventParam);
  const eventId = pickedEventId ?? config?.currentEventId ?? null;
  const { event, entries, loading, error } = useLiveEvent(eventId);

  const [view, setView] = useState<View>('board');
  const [showLogin, setShowLogin] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showEvents, setShowEvents] = useState(false);

  const isStaff = auth.role !== null;
  const canEdit = auth.role === 'admin' || (auth.role === 'operator' && event?.status === 'open');
  const viewingPast = !!pickedEventId && pickedEventId !== config?.currentEventId;
  // The Input Terminal fills the screen: one-line header, wide layout, no footer.
  const compact = view === 'terminal' && isStaff && !!event;

  useEffect(() => {
    if (!isStaff && view === 'terminal') setView('board');
    if (auth.role !== 'admin' && view === 'admin') setView('board');
  }, [isStaff, auth.role, view]);

  const pickEvent = (id: string | null) => {
    const url = new URL(window.location.href);
    if (id && id !== config?.currentEventId) url.searchParams.set('event', id);
    else url.searchParams.delete('event');
    window.history.replaceState(null, '', url);
    setPickedEventId(id && id !== config?.currentEventId ? id : null);
    setShowEvents(false);
  };

  const exportCsv = () => event && downloadFile(csvFileName(event), buildEventCsv(event, entries), 'text/csv;charset=utf-8');

  const navBtn = (v: View, label: string, Icon: typeof Trophy) => (
    <button
      onClick={() => setView(v)}
      className={`flex ${compact ? 'h-9' : 'h-11'} flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-xs font-bold uppercase tracking-wider sm:flex-none sm:px-4 ${
        view === v ? 'bg-white text-black' : 'text-muted hover:text-white'
      }`}
    >
      <Icon size={16} /> {label}
    </button>
  );

  return (
    <div
      className={`mx-auto min-h-dvh px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 ${
        compact ? 'max-w-[1800px] pb-3 md:flex md:h-dvh md:flex-col md:pb-2.5' : 'max-w-6xl pb-10'
      }`}
    >
      {/* Header */}
      <header className={compact ? 'space-y-2' : 'space-y-3'}>
        <div className="flex items-center gap-3">
          <a href="/" onClick={e => { e.preventDefault(); pickEvent(null); setView('board'); }} className={`shrink-0 ${compact ? 'w-32 lg:w-40' : 'w-40 sm:w-60'}`}>
            <LogoBar className="w-full" />
          </a>
          {compact && (
            <>
              <nav className="hidden gap-1 rounded-xl border border-line bg-panel p-1 md:flex">
                {navBtn('board', 'Results', Trophy)}
                {navBtn('records', 'Records', Medal)}
                {navBtn('terminal', 'Input Terminal', Timer)}
                {auth.role === 'admin' && navBtn('admin', 'Admin', Settings)}
              </nav>
              <div className="hidden min-w-0 items-center gap-2 lg:flex">
                <span className="truncate text-sm font-bold uppercase tracking-wide text-white">{event.name}</span>
                <StatusBadge event={event} />
              </div>
            </>
          )}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
            <button className={btn('ghost', 'sm')} onClick={() => setShowShare(true)} aria-label="Share">
              <QrCode size={16} /> <span className="hidden sm:inline">Share</span>
            </button>
            <a className={`${btn('ghost', 'sm')} max-sm:hidden!`} href={`/display${pickedEventId ? `?event=${pickedEventId}` : ''}`}>
              <Monitor size={16} /> Big screen
            </a>
            {isStaff ? (
              <div className="flex items-center gap-1.5">
                <span className="flex h-9 items-center gap-1 rounded-lg bg-panel-2 px-2.5 text-[11px] font-bold uppercase tracking-wider text-white">
                  {auth.role === 'admin' ? <ShieldCheck size={14} className="text-red-bright" /> : <KeyRound size={14} className="text-good" />}
                  {auth.role === 'admin' ? 'Admin' : 'Operator'}
                </span>
                <button className={btn('ghost', 'sm')} onClick={() => auth.signOut()} aria-label="Sign out">
                  <LogOut size={16} /> <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            ) : (
              auth.ready && (
                <button className={btn('primary', 'sm')} onClick={() => setShowLogin(true)}>
                  <KeyRound size={16} /> Operator login
                </button>
              )
            )}
          </div>
        </div>

        {auth.notice && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-400/60 bg-amber-400/10 px-3 py-2 text-sm font-semibold text-amber-200">
            <span className="flex-1">{auth.notice}</span>
            <button className="text-xs uppercase" onClick={() => auth.setNotice(null)}>Dismiss</button>
          </div>
        )}

        {event && !compact && view !== 'records' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel/80 p-3">
            <EventInfo event={event} />
            <div className="flex items-center gap-2">
              <StatusBadge event={event} />
              <button className={btn('ghost', 'sm')} onClick={() => setShowEvents(true)} aria-label="Past events">
                <CalendarDays size={16} /> <span className="hidden sm:inline">Events</span>
              </button>
            </div>
          </div>
        )}
        {viewingPast && view !== 'records' && (
          <p className="flex items-center justify-between rounded-lg bg-panel-2 px-3 py-2 text-xs font-bold uppercase text-chrome">
            Viewing a past event
            <button className="text-red-bright underline" onClick={() => pickEvent(null)}>Back to current</button>
          </p>
        )}
        {event && view !== 'terminal' && <OnTrackBanner event={event} entries={entries} />}

        <nav className={`flex gap-1 rounded-xl border border-line bg-panel p-1 ${compact ? 'md:hidden' : ''}`}>
          {navBtn('board', 'Results', Trophy)}
          {navBtn('records', 'Records', Medal)}
          {isStaff && navBtn('terminal', 'Terminal', Timer)}
          {auth.role === 'admin' && navBtn('admin', 'Admin', Settings)}
        </nav>
      </header>

      <main className={compact ? 'mt-1.5 md:mt-2 md:min-h-0 md:flex-1' : 'mt-4'}>
        {(configError || error) && (
          <p className="mb-3 rounded-lg border border-red/40 bg-red/10 p-3 text-sm text-red-bright">
            Can't reach the live data: {errorMessage(configError || error)}
          </p>
        )}

        {view === 'admin' && auth.role === 'admin' ? (
          <AdminPanel config={config} />
        ) : view === 'records' ? (
          <Records isAdmin={auth.role === 'admin'} />
        ) : !config || (loading && eventId) ? (
          <p className="p-10 text-center text-muted">Loading…</p>
        ) : !event ? (
          <div className="rounded-xl border border-line bg-panel p-8 text-center">
            <p className="text-lg font-bold text-white">No event yet</p>
            <p className="mt-1 text-sm text-muted">
              {auth.role === 'admin' ? 'Create an event in the Admin tab.' : 'Results will appear here once the event starts.'}
            </p>
          </div>
        ) : view === 'terminal' && isStaff ? (
          <Terminal key={event.id} event={event} entries={entries} role={auth.role} />
        ) : (
          <>
            <Board event={event} entries={entries} isStaff={isStaff} canEdit={canEdit} />
            {isStaff && (
              <div className="mt-4 flex justify-end">
                <button className={btn('ghost', 'sm')} onClick={exportCsv}>
                  <Download size={16} /> Export CSV
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <footer className={`mt-10 flex-col ${compact ? 'hidden' : 'flex'} items-center gap-3 text-center text-[11px] uppercase tracking-wider text-subtle`}>
        <img src="/logo-ubec-mags.webp" alt="Ubec Mags" className="h-6 w-auto opacity-80" />
        <span>Power of Atty Time Attack · Live timing</span>
        {!isStaff && auth.ready && (
          <button onClick={() => auth.adminLogin().catch(e => auth.setNotice(errorMessage(e)))} className="text-subtle underline hover:text-muted">
            Admin sign-in (Google)
          </button>
        )}
      </footer>

      {showLogin && <LoginDialog onLogin={auth.operatorLogin} onClose={() => setShowLogin(false)} />}
      {showShare && <ShareModal onClose={() => setShowShare(false)} />}
      {showEvents && <EventPicker currentId={config?.currentEventId ?? null} selectedId={eventId} onPick={pickEvent} onClose={() => setShowEvents(false)} />}
    </div>
  );
}

function EventPicker({
  currentId, selectedId, onPick, onClose,
}: {
  currentId: string | null;
  selectedId: string | null;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const [events, setEvents] = useState<RaceEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { fetchEvents().then(setEvents).catch(e => setError(errorMessage(e))); }, []);
  return (
    <Modal title="Events" onClose={onClose}>
      {error && <p className="text-sm text-red-bright">{error}</p>}
      {!events && !error && <p className="text-sm text-muted">Loading…</p>}
      <ul className="space-y-1.5">
        {events?.map(ev => (
          <li key={ev.id}>
            <button
              onClick={() => onPick(ev.id)}
              className={`flex min-h-14 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left ${ev.id === selectedId ? 'border-red bg-red/10' : 'border-line bg-bg hover:border-chrome'}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-white">{ev.name}</span>
                <span className="block text-xs text-muted">{[formatEventDate(ev.date), ev.venue].filter(Boolean).join(' · ')}</span>
              </span>
              {ev.id === currentId ? (
                <span className="rounded bg-red px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Current</span>
              ) : (
                <span className="rounded bg-panel-2 px-1.5 py-0.5 text-[10px] font-bold uppercase text-chrome">{ev.status === 'final' ? 'Final' : 'Open'}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
