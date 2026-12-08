// Firestore reads and writes. Shape:
//   config/public                      { currentEventId, passwordVersion }
//   events/{eventId}                   { name, date, venue, status, sessionCount, onTrack, createdAt, updatedAt }
//   events/{eventId}/entries/{entryId} { carNumber, driverName, car, class, isHidden, laps: {lapId: Lap}, touchedLaps, updatedAt }
// touchedLaps lists the lap ids a write changed; firestore.rules validates exactly those laps.
import {
  collection, deleteField, doc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch,
  type DocumentData, type Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { isCarClass, type CarClass } from './lib/classes';
import type { Entry, Lap, PublicConfig, RaceEvent } from './types';

export function toEvent(id: string, d: DocumentData): RaceEvent {
  return {
    id,
    name: d.name ?? '',
    date: d.date ?? '',
    venue: d.venue ?? '',
    status: d.status === 'final' ? 'final' : 'open',
    sessionCount: typeof d.sessionCount === 'number' ? d.sessionCount : 0,
    onTrack: d.onTrack && typeof d.onTrack.entryId === 'string' ? { entryId: d.onTrack.entryId, session: d.onTrack.session } : null,
    createdAtMs: (d.createdAt as Timestamp | undefined)?.toMillis?.() ?? null,
  };
}

export function toEntry(id: string, d: DocumentData): Entry {
  return {
    id,
    carNumber: String(d.carNumber ?? ''),
    driverName: String(d.driverName ?? ''),
    car: String(d.car ?? ''),
    class: isCarClass(d.class) ? d.class : 'Street',
    isHidden: !!d.isHidden,
    laps: (d.laps ?? {}) as Record<string, Lap>,
  };
}

export function listenConfig(cb: (c: PublicConfig) => void, onError: (e: Error) => void) {
  return onSnapshot(
    doc(db, 'config', 'public'),
    snap => {
      const d = snap.data() ?? {};
      cb({ currentEventId: d.currentEventId ?? null, passwordVersion: Number(d.passwordVersion ?? 0) });
    },
    onError,
  );
}

export function listenEvent(eventId: string, cb: (e: RaceEvent | null) => void, onError: (e: Error) => void) {
  return onSnapshot(doc(db, 'events', eventId), snap => cb(snap.exists() ? toEvent(snap.id, snap.data()) : null), onError);
}

export function listenEntries(eventId: string, cb: (e: Entry[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    collection(db, 'events', eventId, 'entries'),
    snap => cb(snap.docs.map(d => toEntry(d.id, d.data()))),
    onError,
  );
}

export async function fetchEvents(): Promise<RaceEvent[]> {
  const snap = await getDocs(query(collection(db, 'events'), orderBy('date', 'desc')));
  return snap.docs.map(d => toEvent(d.id, d.data()));
}

export function newId(): string {
  return doc(collection(db, '_ids')).id;
}

// ---------- entries ----------

export interface EntryDetails {
  carNumber: string;
  driverName: string;
  car: string;
  class: CarClass;
}

export function cleanDetails(d: EntryDetails): EntryDetails {
  return {
    carNumber: d.carNumber.trim().slice(0, 10),
    driverName: d.driverName.trim().replace(/\s+/g, ' ').slice(0, 60),
    car: d.car.trim().replace(/\s+/g, ' ').slice(0, 60),
    class: d.class,
  };
}

const entryRef = (eventId: string, entryId: string) => doc(db, 'events', eventId, 'entries', entryId);
const eventRef = (eventId: string) => doc(db, 'events', eventId);

export async function createEntry(eventId: string, details: EntryDetails): Promise<string> {
  const id = newId();
  await setDoc(entryRef(eventId, id), { ...cleanDetails(details), isHidden: false, laps: {}, touchedLaps: [], updatedAt: serverTimestamp() });
  return id;
}

/** A new entry and its first lap in one write. */
export async function createEntryWithLap(eventId: string, entryId: string, details: EntryDetails, lapId: string, lap: Lap) {
  await setDoc(entryRef(eventId, entryId), {
    ...cleanDetails(details),
    isHidden: false,
    laps: { [lapId]: lap },
    touchedLaps: [lapId],
    updatedAt: serverTimestamp(),
  });
}

export async function updateEntryDetails(eventId: string, entryId: string, details: EntryDetails) {
  await updateDoc(entryRef(eventId, entryId), { ...cleanDetails(details), updatedAt: serverTimestamp() });
}

export async function setEntryHidden(eventId: string, entryId: string, isHidden: boolean) {
  await updateDoc(entryRef(eventId, entryId), { isHidden, updatedAt: serverTimestamp() });
}

/**
 * Save (or replace) one lap. When the entry is the car On Track, On Track is
 * cleared in the same batched write.
 */
export async function saveLap(event: RaceEvent, entryId: string, lapId: string, lap: Lap) {
  const batch = writeBatch(db);
  batch.update(entryRef(event.id, entryId), { [`laps.${lapId}`]: lap, touchedLaps: [lapId], updatedAt: serverTimestamp() });
  if (event.onTrack?.entryId === entryId) batch.update(eventRef(event.id), { onTrack: null, updatedAt: serverTimestamp() });
  await batch.commit();
}

export async function deleteLap(eventId: string, entryId: string, lapId: string) {
  await updateDoc(entryRef(eventId, entryId), { [`laps.${lapId}`]: deleteField(), touchedLaps: [lapId], updatedAt: serverTimestamp() });
}

export async function setLapsExcluded(eventId: string, entryId: string, changes: Record<string, boolean>) {
  const update: Record<string, unknown> = { touchedLaps: Object.keys(changes), updatedAt: serverTimestamp() };
  for (const [lapId, excluded] of Object.entries(changes)) update[`laps.${lapId}.excluded`] = excluded;
  await updateDoc(entryRef(eventId, entryId), update);
}

// ---------- event (operators) ----------

export async function startNextSession(event: RaceEvent) {
  await updateDoc(eventRef(event.id), { sessionCount: event.sessionCount + 1, updatedAt: serverTimestamp() });
}

export async function setOnTrack(eventId: string, onTrack: { entryId: string; session: number } | null) {
  await updateDoc(eventRef(eventId), { onTrack, updatedAt: serverTimestamp() });
}

// ---------- admin ----------

export async function createEvent(input: { name: string; date: string; venue: string }, makeCurrent: boolean): Promise<string> {
  const id = newId();
  const batch = writeBatch(db);
  batch.set(eventRef(id), {
    name: input.name.trim().slice(0, 100),
    date: input.date.slice(0, 10),
    venue: input.venue.trim().slice(0, 100),
    status: 'open',
    sessionCount: 0,
    onTrack: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (makeCurrent) batch.set(doc(db, 'config', 'public'), { currentEventId: id }, { merge: true });
  await batch.commit();
  return id;
}

export async function setCurrentEvent(eventId: string) {
  await setDoc(doc(db, 'config', 'public'), { currentEventId: eventId }, { merge: true });
}

export async function updateEventInfo(eventId: string, input: { name: string; date: string; venue: string }) {
  await updateDoc(eventRef(eventId), {
    name: input.name.trim().slice(0, 100),
    date: input.date.slice(0, 10),
    venue: input.venue.trim().slice(0, 100),
    updatedAt: serverTimestamp(),
  });
}

export async function setEventStatus(eventId: string, status: 'open' | 'final') {
  await updateDoc(eventRef(eventId), status === 'final' ? { status, onTrack: null, updatedAt: serverTimestamp() } : { status, updatedAt: serverTimestamp() });
}

/** Deletes every entry of one event. The event doc and other events are kept. */
export async function resetEventEntries(eventId: string) {
  const snap = await getDocs(collection(db, 'events', eventId, 'entries'));
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = writeBatch(db);
    for (const d of snap.docs.slice(i, i + 400)) batch.delete(d.ref);
    await batch.commit();
  }
  await updateDoc(eventRef(eventId), { onTrack: null, updatedAt: serverTimestamp() });
}
