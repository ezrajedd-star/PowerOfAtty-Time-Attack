import { useEffect, useState } from 'react';
import { listenConfig, listenEntries, listenEvent } from '../data';
import type { Entry, PublicConfig, RaceEvent } from '../types';

export function useConfig() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => listenConfig(setConfig, e => setError(e.message)), []);
  return { config, error };
}

/** Two listeners per event: the event doc and its entries. */
export function useLiveEvent(eventId: string | null) {
  const [event, setEvent] = useState<RaceEvent | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEvent(null);
    setEntries([]);
    setError(null);
    if (!eventId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    let gotEvent = false;
    let gotEntries = false;
    const done = () => gotEvent && gotEntries && setLoading(false);
    const onError = (e: Error) => {
      setError(e.message);
      setLoading(false);
    };
    const a = listenEvent(eventId, e => { setEvent(e); gotEvent = true; done(); }, onError);
    const b = listenEntries(eventId, e => { setEntries(e); gotEntries = true; done(); }, onError);
    return () => { a(); b(); };
  }, [eventId]);

  return { event, entries, loading, error };
}
