import { useEffect, useState } from 'react';
import { listenRoster } from '../data';
import type { RosterItem } from '../types';

/** Live pre-registered drivers & cars. Staff only (the rules deny everyone else). */
export function useRoster(enabled: boolean): { roster: RosterItem[]; error: string | null } {
  const [roster, setRoster] = useState<RosterItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    return listenRoster(
      r => { setRoster(r); setError(null); },
      e => setError(e.message),
    );
  }, [enabled]);
  return { roster: enabled ? roster : [], error };
}
