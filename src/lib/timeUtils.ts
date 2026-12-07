// Time parsing and formatting. Times are integer milliseconds everywhere; they are
// shown as M:SS.sss (always three decimals).

export type ParseResult = { ok: true; ms: number } | { ok: false; error: string };

const MAX_MS = 60 * 60 * 1000; // a lap of an hour or more is a typo

function secondsToMs(text: string): number | null {
  // "45", "45.1", "45.123" (comma accepted for keypads that only offer one)
  const m = /^(\d+)(?:[.,](\d{0,3}))?$/.exec(text);
  if (!m) return null;
  const whole = Number(m[1]);
  const frac = (m[2] ?? '').padEnd(3, '0'); // 45.1 -> 45.100
  return whole * 1000 + Number(frac);
}

/**
 * Parse what the operator typed.
 * - `secondsText` alone (`45.123`) uses the minutes box (`minutesText`, usually "0").
 * - A full time in the seconds box (`1:02.345`) ignores the minutes box.
 */
export function parseLapTime(minutesText: string, secondsText: string): ParseResult {
  const sec = secondsText.trim();
  if (!sec) return { ok: false, error: 'Enter a time' };
  if (/[.,]\d{4,}/.test(sec)) return { ok: false, error: 'Use at most 3 decimals' };

  let ms: number | null;
  if (sec.includes(':')) {
    const m = /^(\d+):(\d{1,2}(?:[.,]\d{0,3})?)$/.exec(sec);
    if (!m) return { ok: false, error: 'Use M:SS.sss, for example 1:02.345' };
    const part = secondsToMs(m[2]);
    if (part === null) return { ok: false, error: 'Invalid time' };
    if (part >= 60_000) return { ok: false, error: 'Seconds must be under 60' };
    ms = Number(m[1]) * 60_000 + part;
  } else {
    const part = secondsToMs(sec);
    if (part === null) return { ok: false, error: 'Invalid seconds, for example 45.123' };
    const minText = minutesText.trim() || '0';
    if (!/^\d+$/.test(minText)) return { ok: false, error: 'Minutes must be a whole number' };
    const minutes = Number(minText);
    if (minutes > 0 && part >= 60_000) return { ok: false, error: 'Seconds must be under 60 when minutes are set' };
    ms = minutes * 60_000 + part;
  }

  if (ms <= 0) return { ok: false, error: 'Time must be more than zero' };
  if (ms >= MAX_MS) return { ok: false, error: 'Time is too long' };
  return { ok: true, ms };
}

/** 45123 -> "0:45.123", 62345 -> "1:02.345". */
export function formatTime(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const minutes = Math.floor(total / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Gap / interval: "+0.512", "+1:02.003". */
export function formatGap(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  if (total < 60_000) return `+${Math.floor(total / 1000)}.${String(total % 1000).padStart(3, '0')}`;
  return `+${formatTime(total)}`;
}

export function formatPenalty(sec: number): string {
  return sec > 0 ? `+${sec}s` : '';
}

export function correctedTime(timeMs: number, penaltySec: number): number {
  return timeMs + penaltySec * 1000;
}
