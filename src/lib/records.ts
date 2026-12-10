// Track records: ranked by time among the records that are shown.
export interface TrackRecord {
  id: string;
  driver: string;
  car: string;
  timeMs: number;
  year: number | null;
  /** Free text: track records use their own class names (Open, Proto, Modified, ...). */
  class: string;
  isHidden: boolean;
}

export interface RankedRecord {
  record: TrackRecord;
  /** Shared when times tie; null for hidden records. */
  place: number | null;
}

/** Shown records ranked fastest first (ties share a place), then hidden ones. */
export function rankRecords(records: TrackRecord[]): RankedRecord[] {
  const byTime = (a: TrackRecord, b: TrackRecord) => a.timeMs - b.timeMs || a.driver.localeCompare(b.driver);
  const shown = records.filter(r => !r.isHidden).sort(byTime);
  const ranked: RankedRecord[] = [];
  shown.forEach((r, i) => {
    const prev = ranked[i - 1];
    ranked.push({ record: r, place: prev && prev.record.timeMs === r.timeMs ? prev.place : i + 1 });
  });
  return [...ranked, ...records.filter(r => r.isHidden).sort(byTime).map(record => ({ record, place: null }))];
}

/** "29.313" -> 29313. */
export function secondsTextToMs(text: string): number {
  const [s, f = ''] = text.split('.');
  return Number(s) * 1000 + Number(f.padEnd(3, '0').slice(0, 3));
}
