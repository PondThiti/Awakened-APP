/**
 * Pure TypeScript time-wheel math, 12h <-> 24h conversion, circular looping,
 * step snapping, and timezone/DST-safe countdown helpers for WheelTimePicker.
 *
 * Kept strictly free of React Native imports so all edge cases are directly
 * unit-tested in Vitest.
 */

export type TimePeriod = 'AM' | 'PM';
export type TimeSummaryMode = 'alarm' | 'reminder' | 'sleep';

export interface ParsedTime {
  hour: number; // 0..23
  minute: number; // 0..59
  normalized: string; // 'HH:MM'
}

export interface NextOccurrenceInfo {
  targetDate: Date;
  diffMs: number;
  days: number;
  hours: number;
  minutes: number;
  isLessThanMinute: boolean;
}

const VALID_MINUTE_STEPS = [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30] as const;

/** Safe circular modulo that always returns an index in [0, length - 1]. */
export function wrapIndex(index: number, length: number): number {
  if (!Number.isFinite(length) || length <= 0) return 0;
  const intIdx = Math.trunc(index);
  return ((intIdx % length) + length) % length;
}

/** Formats canonical 24-hour `HH:MM` with safe circular wrapping. */
export function formatHHMM(hour: number, minute: number): string {
  const h = wrapIndex(Math.floor(hour), 24);
  const m = wrapIndex(Math.floor(minute), 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Converts 24-hour (0..23) -> 12-hour (1..12) + AM/PM. */
export function to12Hour(hour24: number): { hour12: number; period: TimePeriod } {
  const h = wrapIndex(Math.floor(hour24), 24);
  const period: TimePeriod = h < 12 ? 'AM' : 'PM';
  const rem = h % 12;
  const hour12 = rem === 0 ? 12 : rem;
  return { hour12, period };
}

/** Converts 12-hour (1..12) + AM/PM -> 24-hour (0..23). */
export function to24Hour(hour12: number, period: TimePeriod): number {
  const normalized12 = wrapIndex(Math.floor(hour12) - 1, 12) + 1;
  if (period === 'AM') {
    return normalized12 === 12 ? 0 : normalized12;
  }
  return normalized12 === 12 ? 12 : normalized12 + 12;
}

/** Normalizes minuteStep to a valid divisor of 60 (defaults to 1). */
export function normalizeMinuteStep(minuteStep?: number): number {
  if (typeof minuteStep !== 'number' || !Number.isFinite(minuteStep) || minuteStep <= 1) {
    return 1;
  }
  const rounded = Math.round(minuteStep);
  if ((VALID_MINUTE_STEPS as readonly number[]).includes(rounded)) {
    return rounded;
  }
  // Pick closest valid divisor of 60
  let best: number = 1;
  let bestDist = Infinity;
  for (const step of VALID_MINUTE_STEPS) {
    const dist = Math.abs(step - rounded);
    if (dist < bestDist) {
      bestDist = dist;
      best = step;
    }
  }
  return best;
}

/** Returns ordered hour wheel items: 0..23 in 24h mode, 1..12 in 12h mode. */
export function buildHourOptions(use24h: boolean): number[] {
  if (use24h) {
    return Array.from({ length: 24 }, (_, i) => i);
  }
  return Array.from({ length: 12 }, (_, i) => i + 1);
}

/** Returns ordered minute wheel items for the given step (e.g. step 5 -> [0,5,...,55]). */
export function buildMinuteOptions(minuteStep?: number): number[] {
  const step = normalizeMinuteStep(minuteStep);
  const count = Math.floor(60 / step);
  return Array.from({ length: count }, (_, i) => i * step);
}

/** Snaps a minute (0..59) circularly to the nearest step value in [0..59]. */
export function snapMinuteToStep(minute: number, minuteStep?: number): number {
  const step = normalizeMinuteStep(minuteStep);
  const m = wrapIndex(Math.floor(minute), 60);
  if (step === 1) return m;
  const snapped = Math.round(m / step) * step;
  return wrapIndex(snapped, 60);
}

/**
 * Snaps an (hour, minute) pair to the nearest minuteStep, properly carrying
 * overflow across the hour/midnight boundary (e.g., 23:58 with step 5 -> 00:00).
 */
export function snapTimeToStep(
  hour: number,
  minute: number,
  minuteStep?: number
): ParsedTime {
  const step = normalizeMinuteStep(minuteStep);
  const baseTotal = wrapIndex(Math.floor(hour), 24) * 60 + wrapIndex(Math.floor(minute), 60);
  if (step === 1) {
    const h = Math.floor(baseTotal / 60);
    const m = baseTotal % 60;
    return { hour: h, minute: m, normalized: formatHHMM(h, m) };
  }
  const snappedTotal = wrapIndex(Math.round(baseTotal / step) * step, 24 * 60);
  const h = Math.floor(snappedTotal / 60);
  const m = snappedTotal % 60;
  return { hour: h, minute: m, normalized: formatHHMM(h, m) };
}

/** Strictly parses `HH:MM` (preserving midnight `00:00` without falsy-zero bugs). */
export function parseStrictHHMM(raw: string | null | undefined): ParsedTime | null {
  if (typeof raw !== 'string') return null;
  const match = raw.trim().match(/^(\d{1,2}):(\d{1,2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  return { hour, minute, normalized: formatHHMM(hour, minute) };
}

/**
 * Resolves the initial wheel value:
 * - When editing an existing valid `HH:MM`, preserves that time (snapped to `minuteStep`).
 * - When creating new (`value` is empty/undefined/invalid), uses `now` in local device time.
 */
export function resolveWheelInitialTime(
  value: string | null | undefined,
  options?: { now?: Date; minuteStep?: number }
): ParsedTime {
  const step = normalizeMinuteStep(options?.minuteStep);
  const parsed = parseStrictHHMM(value);
  if (parsed) {
    return snapTimeToStep(parsed.hour, parsed.minute, step);
  }
  const now = options?.now ?? new Date();
  return snapTimeToStep(now.getHours(), now.getMinutes(), step);
}

/** Formats time for display in 24h (`07:30`, `00:00`) or 12h (`7:30 AM`, `12:00 AM`, `12:00 PM`). */
export function formatTimeDisplay(
  hour: number,
  minute: number,
  use24h: boolean
): string {
  const h = wrapIndex(Math.floor(hour), 24);
  const m = wrapIndex(Math.floor(minute), 60);
  const mm = String(m).padStart(2, '0');
  if (use24h) {
    return `${String(h).padStart(2, '0')}:${mm}`;
  }
  const { hour12, period } = to12Hour(h);
  return `${hour12}:${mm} ${period}`;
}

/**
 * Detects whether the JS runtime locale defaults to 24-hour clock when native
 * Android `DateFormat.is24HourFormat` is unavailable (e.g. Web/iOS/Tests).
 */
export function detectFallback24HourFormat(locale?: string): boolean {
  try {
    const resolved = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions();
    if (resolved.hourCycle === 'h11' || resolved.hourCycle === 'h12') return false;
    if (resolved.hourCycle === 'h23' || resolved.hourCycle === 'h24') return true;
    if (typeof resolved.hour12 === 'boolean') return !resolved.hour12;
  } catch {
    // fallback below
  }
  return true;
}

/** Converts JS `Date.getDay()` (0=Sun..6=Sat) to ISO weekday (1=Mon..7=Sun). */
export function toIsoWeekday(jsDay: number): number {
  return jsDay === 0 ? 7 : jsDay;
}

/**
 * Computes the exact next occurrence of (hour, minute) in local device wall-clock time.
 * Safe across Daylight Saving Time (23h / 25h days) and timezone changes because it uses
 * calendar construction (`new Date(y, m, d + offset, hour, minute, 0, 0)`) rather than
 * adding a hardcoded 86,400,000 ms day offset.
 */
export function computeNextOccurrence(
  hour: number,
  minute: number,
  options?: { now?: Date; repeatDays?: number[] }
): NextOccurrenceInfo {
  const now = options?.now ?? new Date();
  const h = wrapIndex(Math.floor(hour), 24);
  const m = wrapIndex(Math.floor(minute), 60);

  const validDays = Array.isArray(options?.repeatDays)
    ? Array.from(
        new Set(options.repeatDays.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))
      )
    : [];
  const filterByDay = validDays.length > 0 && validDays.length < 7;
  const daySet = new Set(validDays);

  let targetDate: Date | null = null;
  for (let offset = 0; offset <= 8; offset++) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      h,
      m,
      0,
      0
    );
    if (candidate.getTime() <= now.getTime()) continue;
    if (filterByDay && !daySet.has(toIsoWeekday(candidate.getDay()))) continue;
    targetDate = candidate;
    break;
  }

  if (!targetDate) {
    targetDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      h,
      m,
      0,
      0
    );
  }

  const diffMs = Math.max(0, targetDate.getTime() - now.getTime());
  const isLessThanMinute = diffMs > 0 && diffMs < 60_000;
  const totalMinutes = isLessThanMinute ? 0 : Math.ceil(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const remAfterDays = totalMinutes % (24 * 60);
  const hours = Math.floor(remAfterDays / 60);
  const minutes = remAfterDays % 60;

  return {
    targetDate,
    diffMs,
    days,
    hours,
    minutes,
    isLessThanMinute,
  };
}

/**
 * Formats the live summary text displayed below the wheel picker, e.g.:
 * - "ปลุกในอีก 7 ชั่วโมง 30 นาที"
 * - "Alarm in 7 hours 30 minutes"
 */
export function formatTimeSummary(
  hour: number,
  minute: number,
  options?: {
    now?: Date;
    repeatDays?: number[];
    lang?: 'th' | 'en';
    mode?: TimeSummaryMode;
  }
): string {
  const lang = options?.lang ?? 'th';
  const mode = options?.mode ?? 'alarm';
  const info = computeNextOccurrence(hour, minute, {
    now: options?.now,
    repeatDays: options?.repeatDays,
  });

  if (lang === 'th') {
    const prefix =
      mode === 'alarm'
        ? 'ปลุกในอีก'
        : mode === 'reminder'
        ? 'แจ้งเตือนในอีก'
        : 'อีก';
    const suffix = mode === 'sleep' ? ' จะถึงเวลานี้' : '';

    if (info.isLessThanMinute) {
      return mode === 'sleep' ? 'อีกไม่ถึง 1 นาที จะถึงเวลานี้' : `${prefix}ไม่ถึง 1 นาที`;
    }

    const parts: string[] = [];
    if (info.days > 0) parts.push(`${info.days} วัน`);
    if (info.hours > 0) parts.push(`${info.hours} ชั่วโมง`);
    if (info.minutes > 0 || parts.length === 0) parts.push(`${info.minutes} นาที`);
    return `${prefix} ${parts.join(' ')}${suffix}`;
  }

  const prefixEn =
    mode === 'alarm'
      ? 'Alarm in'
      : mode === 'reminder'
      ? 'Reminder in'
      : 'Next in';

  if (info.isLessThanMinute) {
    return `${prefixEn} less than 1 minute`;
  }

  const partsEn: string[] = [];
  if (info.days > 0) partsEn.push(`${info.days} ${info.days === 1 ? 'day' : 'days'}`);
  if (info.hours > 0) partsEn.push(`${info.hours} ${info.hours === 1 ? 'hour' : 'hours'}`);
  if (info.minutes > 0 || partsEn.length === 0) {
    partsEn.push(`${info.minutes} ${info.minutes === 1 ? 'minute' : 'minutes'}`);
  }
  return `${prefixEn} ${partsEn.join(' ')}`;
}

/** Returns a compact local timezone offset label such as "UTC+7" or "UTC-5:30". */
export function getLocalTimezoneOffsetLabel(now: Date = new Date()): string {
  const offsetMin = -now.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const h = Math.floor(absMin / 60);
  const m = absMin % 60;
  return m === 0 ? `UTC${sign}${h}` : `UTC${sign}${h}:${String(m).padStart(2, '0')}`;
}
