import Display from './components/Display';
import { LogoBar } from './components/EventHeader';
import { useConfig, useLiveEvent } from './hooks/useLiveEvent';

/** /display, or /display?event=<id> for a past event. */
export default function DisplayRoute() {
  const param = new URLSearchParams(window.location.search).get('event');
  const { config } = useConfig();
  const eventId = param ?? config?.currentEventId ?? null;
  const { event, entries, loading } = useLiveEvent(eventId);

  if (!event) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-[4vh] bg-black">
        <LogoBar className="w-[60vw]" />
        <p className="text-[3vh] font-bold uppercase tracking-widest text-muted">
          {!config || loading ? 'Loading…' : 'No event yet'}
        </p>
      </div>
    );
  }
  return <Display event={event} entries={entries} />;
}
