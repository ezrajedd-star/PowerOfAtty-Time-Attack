// Firestore reads and writes. Shape:
//   config/public                      { currentEventId, passwordVersion }
//   events/{eventId}                   { name, date, venue, status, sessionCount, onTrack, bestLapsOnly?, createdAt, updatedAt }
//   events/{eventId}/entries/{entryId} { carNumber, driverName, car, class, attyCar?, isHidden, laps: {lapId: Lap}, touchedLaps, updatedAt }
//   roster/{id}                        { driverName, car, attyCar, updatedAt }   (admin writes, staff read)
//   records/{recordId}                 { driver, car, timeMs, year, class, isHidden, updatedAt }   (admin only)
// touchedLaps lists the lap ids a write changed; firestore.rules validates exactly those laps.
import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch,
  type DocumentData, type Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { isCarClass, type CarClass } from './lib/classes';
import type { TrackRecord } from './lib/records';
import { secondsTextToMs } from './lib/records';
import { KARTZONE_TOP_30 } from './seed/kartzoneRecords';
import { ROTA_2025_EVENT, ROTA_2025_RESULTS } from './seed/rotaTimeAttack2025';
import type { Entry, Lap, PublicConfig, RaceEvent, RosterItem } from './types';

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
    bestLapsOnly: d.bestLapsOnly === true,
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
    attyCar: d.attyCar === true,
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
  /** Former Atty Jed Neri car (gold). Left out = unchanged / not one. */
  attyCar?: boolean;
}

export function cleanDetails(d: EntryDetails): EntryDetails {
  return {
    carNumber: d.carNumber.trim().slice(0, 10),
    driverName: d.driverName.trim().replace(/\s+/g, ' ').slice(0, 60),
    car: d.car.trim().replace(/\s+/g, ' ').slice(0, 60),
    class: d.class,
    ...(d.attyCar !== undefined ? { attyCar: d.attyCar } : {}),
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
  // Back to the state of a new event: no session started yet, nothing on track.
  await updateDoc(eventRef(eventId), { sessionCount: 0, onTrack: null, updatedAt: serverTimestamp() });
}

// ---------- pre-registered drivers & cars (admin writes, staff read) ----------

export interface RosterDetails {
  driverName: string;
  car: string;
  attyCar: boolean;
}

function cleanRoster(d: RosterDetails) {
  return {
    driverName: d.driverName.trim().replace(/\s+/g, ' ').slice(0, 60),
    car: d.car.trim().replace(/\s+/g, ' ').slice(0, 60),
    attyCar: d.attyCar,
  };
}

export function listenRoster(cb: (r: RosterItem[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    collection(db, 'roster'),
    snap =>
      cb(
        snap.docs
          .map(d => {
            const x = d.data();
            return { id: d.id, driverName: String(x.driverName ?? ''), car: String(x.car ?? ''), attyCar: x.attyCar === true };
          })
          .sort((a, b) => a.driverName.localeCompare(b.driverName) || a.car.localeCompare(b.car)),
      ),
    onError,
  );
}

export async function addRosterItems(items: RosterDetails[]) {
  for (let i = 0; i < items.length; i += 400) {
    const batch = writeBatch(db);
    for (const it of items.slice(i, i + 400)) batch.set(doc(db, 'roster', newId()), { ...cleanRoster(it), updatedAt: serverTimestamp() });
    await batch.commit();
  }
}

export async function updateRosterItem(id: string, details: RosterDetails) {
  await updateDoc(doc(db, 'roster', id), { ...cleanRoster(details), updatedAt: serverTimestamp() });
}

export async function deleteRosterItems(ids: string[]) {
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db);
    for (const id of ids.slice(i, i + 400)) batch.delete(doc(db, 'roster', id));
    await batch.commit();
  }
}

// ---------- track records (admin edits, everyone reads) ----------

export interface RecordDetails {
  driver: string;
  car: string;
  timeMs: number;
  year: number | null;
  class: string;
}

function cleanRecord(d: RecordDetails) {
  return {
    driver: d.driver.trim().replace(/\s+/g, ' ').slice(0, 60),
    car: d.car.trim().replace(/\s+/g, ' ').slice(0, 60),
    timeMs: Math.round(d.timeMs),
    year: d.year,
    class: d.class.trim().replace(/\s+/g, ' ').slice(0, 30),
  };
}

export function listenRecords(cb: (r: TrackRecord[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    collection(db, 'records'),
    snap =>
      cb(
        snap.docs.map(d => {
          const x = d.data();
          return {
            id: d.id,
            driver: String(x.driver ?? ''),
            car: String(x.car ?? ''),
            timeMs: Number(x.timeMs ?? 0),
            year: typeof x.year === 'number' ? x.year : null,
            class: String(x.class ?? ''),
            isHidden: !!x.isHidden,
          };
        }),
      ),
    onError,
  );
}

export async function createRecord(details: RecordDetails) {
  await setDoc(doc(db, 'records', newId()), { ...cleanRecord(details), isHidden: false, updatedAt: serverTimestamp() });
}

export async function updateRecord(id: string, details: RecordDetails) {
  await updateDoc(doc(db, 'records', id), { ...cleanRecord(details), updatedAt: serverTimestamp() });
}

export async function setRecordHidden(id: string, isHidden: boolean) {
  await updateDoc(doc(db, 'records', id), { isHidden, updatedAt: serverTimestamp() });
}

export async function deleteRecord(id: string) {
  await deleteDoc(doc(db, 'records', id));
}

// ---------- historical data (one-time imports, admin) ----------

/** Fixed ids, so loading twice overwrites instead of duplicating. */
const kartzoneId = (i: number) => `kartzone-top30-${String(i + 1).padStart(2, '0')}`;

export async function kartzoneRecordsLoaded(): Promise<boolean> {
  return (await getDoc(doc(db, 'records', kartzoneId(0)))).exists();
}

export async function loadKartzoneRecords() {
  const batch = writeBatch(db);
  KARTZONE_TOP_30.forEach((r, i) => {
    batch.set(doc(db, 'records', kartzoneId(i)), {
      ...cleanRecord({ driver: r.driver, car: r.car, timeMs: secondsTextToMs(r.time), year: r.year, class: r.class }),
      isHidden: false,
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();
}

export async function rota2025Loaded(): Promise<boolean> {
  return (await getDoc(eventRef(ROTA_2025_EVENT.id))).exists();
}

/**
 * Creates the finalized 2025 event with one lap (the official best) per class
 * entry. The event is written first: the rules check entry laps against the
 * event's session count.
 */
export async function loadRota2025(input: { date: string; venue: string }) {
  const id = ROTA_2025_EVENT.id;
  await setDoc(eventRef(id), {
    name: ROTA_2025_EVENT.name,
    date: input.date.slice(0, 10),
    venue: input.venue.trim().slice(0, 100),
    status: 'final',
    sessionCount: 1,
    onTrack: null,
    bestLapsOnly: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const batch = writeBatch(db);
  const enteredAt = Date.now();
  ROTA_2025_RESULTS.forEach((r, i) => {
    const lapId = 'best';
    const lap: Lap = { session: 1, lapNumber: 1, status: 'time', timeMs: secondsTextToMs(r.best), penaltySec: 0, excluded: false, enteredAt };
    batch.set(entryRef(id, `rota2025-${String(i + 1).padStart(2, '0')}`), {
      ...cleanDetails({ carNumber: r.carNumber, driverName: r.driver, car: r.car, class: r.cls }),
      isHidden: false,
      laps: { [lapId]: lap },
      touchedLaps: [lapId],
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();
}
