import type { CarClass } from './lib/classes';

export type LapStatus = 'time' | 'DNF' | 'DNS';

export interface Lap {
  session: number;
  lapNumber: number;
  status: LapStatus;
  /** Raw lap time in ms; null for DNF/DNS. */
  timeMs: number | null;
  penaltySec: number;
  excluded: boolean;
  /** Epoch ms when the lap was entered. */
  enteredAt: number;
}

export interface Entry {
  id: string;
  carNumber: string;
  driverName: string;
  car: string;
  class: CarClass;
  isHidden: boolean;
  /** A car once owned by Atty. Jed Neri: shown in gold. */
  attyCar: boolean;
  laps: Record<string, Lap>;
}

/** A pre-registered driver (and car, if known), reused across events. */
export interface RosterItem {
  id: string;
  driverName: string;
  car: string;
  attyCar: boolean;
}

export interface OnTrack {
  entryId: string;
  session: number;
}

export type EventStatus = 'open' | 'final';

export interface RaceEvent {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  venue: string;
  status: EventStatus;
  sessionCount: number;
  onTrack: OnTrack | null;
  createdAtMs: number | null;
  /** Imported past results: one official best lap per entry, no lap-by-lap detail. */
  bestLapsOnly: boolean;
}

export interface PublicConfig {
  currentEventId: string | null;
  passwordVersion: number;
}

export type Role = 'admin' | 'operator' | null;
