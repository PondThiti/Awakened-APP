import type { UserProfile } from '../core/engine/types';
import type {
  NativeAlarmStateEvent,
  NativePermissionDiagnostics,
  NativeScheduleResult,
} from './nativeBridge';
import { t } from '../l10n/translations';
import {
  getCharacterInfo,
  getCharacterSpeech,
} from '../features/characters/characterDialogue';

/**
 * Single Central Scheduler for Awakened Alarms & Notifications.
 *
 * Design Guarantees (Single-Behavior Architecture):
 * 1. One event = one user-facing experience:
 *    - `alarm` -> high-importance alarm channel (`awakened_alarm_v4`, silent channel)
 *      + single `USAGE_ALARM` audio & dedicated full-screen `AwakenedAlarmActivity`.
 *      NEVER posts a duplicate regular reminder notification.
 *    - `reminder` -> default-importance reminder channel (`awakened_reminders`)
 *      with gentle notification sound only. NEVER uses alarm audio or full-screen intent.
 * 2. Deterministic string identifiers (`alarm:<alarmId>`, `alarm:<alarmId>:snooze`,
 *    `reminder:<type>`, `reminder:<type>:<YYYY-MM-DD>`).
 * 3. Strictly idempotent: every `schedule()` cancels the previous entry for that exact ID first.
 * 4. Single entry point: no UI screen or repository may call native notification/alarm APIs directly.
 * 5. `syncAll()` reconciles the OS schedule against real persisted profile state
 *    (cancelling removed/disabled/orphan IDs, updating changed items, and skipping no-op re-renders).
 * 6. Foreground guard: suppresses redundant alerts while the alarm screen is visible or actively ringing.
 */

export type ScheduleKind = 'alarm' | 'reminder';

export const NOTIFICATION_CHANNELS = {
  alarm: 'awakened_alarm_v4',
  reminder: 'awakened_reminders',
} as const;

export type NotificationChannelId =
  (typeof NOTIFICATION_CHANNELS)[keyof typeof NOTIFICATION_CHANNELS];

export const SCHEDULE_IDS = {
  dailyAlarm: 'alarm:daily',
  dailyAlarmSnooze: 'alarm:daily:snooze',
  morningReminder: 'reminder:morning',
  noonReminder: 'reminder:noon',
  eveningReminder: 'reminder:evening',
} as const;

export interface ScheduledItem {
  id: string;
  kind: ScheduleKind;
  channelId: NotificationChannelId;
  hour: number;
  minute: number;
  /** ISO weekdays 1 (Mon) .. 7 (Sun). Empty array = every day. */
  days: number[];
  /** Optional YYYY-MM-DD for one-shot dated reminders. */
  dateKey?: string | null;
  title: string;
  body: string;
  snoozeLabel?: string;
  dismissLabel?: string;
  skipToday?: boolean;
}

export type PermissionDiagnostics = NativePermissionDiagnostics;

export interface SyncResult {
  scheduled: ScheduledItem[];
  cancelled: string[];
  /** Reminder IDs intentionally suppressed because they collide with an everyday alarm at the exact same HH:MM. */
  suppressedConflicts: string[];
  skippedNoChange: boolean;
  /** True if an alarm was scheduled inexact because Android 12+ SCHEDULE_EXACT_ALARM is not granted. */
  usedInexactFallback: boolean;
}

export interface ForegroundNotificationDecision {
  allow: boolean;
  reason: 'allowed' | 'alarm_screen_visible' | 'alarm_ringing' | 'same_minute_alarm_conflict';
}

export interface SchedulerAdapter {
  scheduleItem(item: ScheduledItem): Promise<NativeScheduleResult>;
  cancelItem(id: string): Promise<boolean>;
  cancelAll(): Promise<boolean>;
  getScheduledIds(): Promise<string[]>;
  dismissActiveAlarm(): Promise<boolean>;
  snoozeActiveAlarm(minutes: number): Promise<boolean>;
  isAlarmScreenVisible(): Promise<boolean>;
  subscribeAlarmState?: (listener: (event: NativeAlarmStateEvent) => void) => () => void;
  getPermissionDiagnostics(): Promise<PermissionDiagnostics>;
  requestNotificationPermission(): Promise<boolean>;
  openNotificationSettings(): void;
  openExactAlarmSettings(): void;
  openFullScreenIntentSettings(): void;
  openBatteryOptimizationSettings(): void;
  testAlarmSound(play: boolean): void;
}

export type AlarmStateEvent = NativeAlarmStateEvent;

export type ProfileStorageReader = () => Promise<UserProfile | null>;

const STORAGE_KEY = 'AWAKENED_LIFE_RPG_STATE_V1';

// ------------------------------------------------------------------
// Deterministic ID Builders & Safe Time Parsing
// ------------------------------------------------------------------

export function makeAlarmId(alarmId: string = 'daily'): string {
  const clean = alarmId.trim().replace(/^alarm:/, '') || 'daily';
  return `alarm:${clean}`;
}

export function makeSnoozeAlarmId(alarmId: string = 'daily'): string {
  return `${makeAlarmId(alarmId)}:snooze`;
}

export function makeReminderId(type: string, dateKey?: string | null): string {
  const cleanType = type.trim().replace(/^reminder:/, '') || 'custom';
  const cleanDate = dateKey?.trim();
  return cleanDate ? `reminder:${cleanType}:${cleanDate}` : `reminder:${cleanType}`;
}

/**
 * Parses `HH:MM` strictly without falsy-zero bugs (e.g. "00:15" -> { hour: 0, minute: 15 }).
 */
export function parseTimeHHMM(
  raw: string | undefined | null,
  fallbackHour: number,
  fallbackMinute: number = 0
): { hour: number; minute: number; normalized: string } {
  const match = typeof raw === 'string' ? raw.trim().match(/^(\d{1,2}):(\d{1,2})$/) : null;
  let hour = fallbackHour;
  let minute = fallbackMinute;
  if (match) {
    const parsedH = Number(match[1]);
    const parsedM = Number(match[2]);
    if (Number.isInteger(parsedH) && parsedH >= 0 && parsedH <= 23) {
      hour = parsedH;
    }
    if (Number.isInteger(parsedM) && parsedM >= 0 && parsedM <= 59) {
      minute = parsedM;
    }
  }
  hour = Math.max(0, Math.min(23, Math.floor(hour)));
  minute = Math.max(0, Math.min(59, Math.floor(minute)));
  const normalized = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { hour, minute, normalized };
}

export function normalizeDays(days?: number[] | null): number[] {
  if (!Array.isArray(days) || days.length === 0) return [];
  const valid = Array.from(
    new Set(days.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))
  ).sort((a, b) => a - b);
  // All 7 days selected is equivalent to every day ([])
  return valid.length === 7 ? [] : valid;
}

export function isEverydayDays(days?: number[] | null): boolean {
  return normalizeDays(days).length === 0;
}

/**
 * Detects which enabled reminders share the exact same HH:MM as an enabled alarm.
 */
export function findAlarmReminderConflicts(profile: UserProfile): {
  slot: 'morning' | 'noon' | 'evening';
  id: string;
  time: string;
  everydayOverlap: boolean;
}[] {
  if (!profile.alarm?.enabled || !profile.notifications?.enabled) return [];
  const alarmTime = parseTimeHHMM(profile.alarm.time, 7, 0).normalized;
  const everyday = isEverydayDays(profile.alarm.days);
  const conflicts: {
    slot: 'morning' | 'noon' | 'evening';
    id: string;
    time: string;
    everydayOverlap: boolean;
  }[] = [];

  const notifs = profile.notifications;
  if (notifs.morningReminderEnabled) {
    const t = parseTimeHHMM(notifs.morningReminderTime, 8, 0).normalized;
    if (t === alarmTime) {
      conflicts.push({
        slot: 'morning',
        id: SCHEDULE_IDS.morningReminder,
        time: t,
        everydayOverlap: everyday,
      });
    }
  }
  if (notifs.noonReminderEnabled !== false) {
    const t = parseTimeHHMM(notifs.noonReminderTime, 12, 0).normalized;
    if (t === alarmTime) {
      conflicts.push({
        slot: 'noon',
        id: SCHEDULE_IDS.noonReminder,
        time: t,
        everydayOverlap: everyday,
      });
    }
  }
  if (notifs.eveningReminderEnabled) {
    const t = parseTimeHHMM(notifs.eveningReminderTime, 20, 0).normalized;
    if (t === alarmTime) {
      conflicts.push({
        slot: 'evening',
        id: SCHEDULE_IDS.eveningReminder,
        time: t,
        everydayOverlap: everyday,
      });
    }
  }
  return conflicts;
}

/**
 * Pure planner: derives the exact canonical list of ScheduledItems from UserProfile.
 * Guarantees Rule 1 (alarm + reminder never double-fire on identical everyday time)
 * and Rule 2 (strict channel separation by ScheduleKind).
 */
export function buildDesiredSchedules(profile: UserProfile): {
  desired: ScheduledItem[];
  suppressedConflicts: string[];
} {
  const desired: ScheduledItem[] = [];
  const suppressedConflicts: string[] = [];
  const s = t(profile.language);
  const name = profile.displayName?.trim() || s.common.defaultName;
  const charInfo = getCharacterInfo(profile.language, profile.characterId);

  const alarm = profile.alarm;
  const alarmEnabled = Boolean(alarm?.enabled);
  const alarmTime = alarmEnabled ? parseTimeHHMM(alarm?.time, 7, 0) : null;
  const alarmEveryday = alarmEnabled ? isEverydayDays(alarm?.days) : false;

  if (alarmEnabled && alarmTime) {
    desired.push({
      id: SCHEDULE_IDS.dailyAlarm,
      kind: 'alarm',
      channelId: NOTIFICATION_CHANNELS.alarm,
      hour: alarmTime.hour,
      minute: alarmTime.minute,
      days: normalizeDays(alarm?.days),
      dateKey: null,
      title: `${charInfo.shortName} · ${s.scheduler.alarmTitle}`,
      body: getCharacterSpeech(profile.language, profile.characterId, 'alarmWake', { name }),
      snoozeLabel: s.scheduler.snoozeLabel,
      dismissLabel: s.scheduler.dismissLabel,
      skipToday: false,
    });
  }

  const notifs = profile.notifications;
  if (notifs?.enabled) {
    const candidateReminders: Array<{
      enabled: boolean;
      id: string;
      time: { hour: number; minute: number; normalized: string };
      title: string;
      body: string;
    }> = [
      {
        enabled: Boolean(notifs.morningReminderEnabled),
        id: SCHEDULE_IDS.morningReminder,
        time: parseTimeHHMM(notifs.morningReminderTime, 8, 0),
        title: `${charInfo.shortName} · ${s.scheduler.morningTitle}`,
        body: getCharacterSpeech(profile.language, profile.characterId, 'reminderMorning', { name }),
      },
      {
        enabled: notifs.noonReminderEnabled !== false,
        id: SCHEDULE_IDS.noonReminder,
        time: parseTimeHHMM(notifs.noonReminderTime, 12, 0),
        title: `${charInfo.shortName} · ${s.scheduler.noonTitle}`,
        body: getCharacterSpeech(profile.language, profile.characterId, 'reminderNoon', { name }),
      },
      {
        enabled: Boolean(notifs.eveningReminderEnabled),
        id: SCHEDULE_IDS.eveningReminder,
        time: parseTimeHHMM(notifs.eveningReminderTime, 20, 0),
        title: `${charInfo.shortName} · ${s.scheduler.eveningTitle}`,
        body: getCharacterSpeech(profile.language, profile.characterId, 'reminderEvening', { name }),
      },
    ];

    for (const r of candidateReminders) {
      if (!r.enabled) continue;
      // Rule 1: If an everyday alarm is already set for this exact HH:MM, suppress the colliding reminder
      if (alarmEnabled && alarmEveryday && alarmTime && r.time.normalized === alarmTime.normalized) {
        suppressedConflicts.push(r.id);
        continue;
      }
      desired.push({
        id: r.id,
        kind: 'reminder',
        channelId: NOTIFICATION_CHANNELS.reminder,
        hour: r.time.hour,
        minute: r.time.minute,
        days: [],
        dateKey: null,
        title: r.title,
        body: r.body,
        skipToday: false,
      });
    }
  }

  return { desired, suppressedConflicts };
}

function fingerprintItem(item: ScheduledItem): string {
  return JSON.stringify({
    id: item.id,
    kind: item.kind,
    channelId: item.channelId,
    hour: item.hour,
    minute: item.minute,
    days: item.days,
    dateKey: item.dateKey ?? null,
    title: item.title,
    body: item.body,
    snoozeLabel: item.snoozeLabel ?? '',
    dismissLabel: item.dismissLabel ?? '',
  });
}

function fingerprintSchedules(items: ScheduledItem[]): string {
  return JSON.stringify(
    [...items].sort((a, b) => a.id.localeCompare(b.id)).map((item) => fingerprintItem(item))
  );
}

// ------------------------------------------------------------------
// Lazy Default Android Native Adapter & AsyncStorage Reader
// (Lazily required so pure Vitest/Node tests run without loading React Native)
// ------------------------------------------------------------------

function createDefaultNativeAdapter(): SchedulerAdapter {
  const loadBridge = () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      return require('./nativeBridge') as typeof import('./nativeBridge');
    } catch {
      return null;
    }
  };

  return {
    async scheduleItem(item: ScheduledItem): Promise<NativeScheduleResult> {
      const bridge = loadBridge();
      if (!bridge) return 'skipped';
      return bridge.nativeScheduleItem(
        item.id,
        item.kind,
        item.hour,
        item.minute,
        item.days,
        item.dateKey ?? null,
        item.title,
        item.body,
        item.snoozeLabel ?? 'Snooze 10 min',
        item.dismissLabel ?? 'Dismiss',
        Boolean(item.skipToday)
      );
    },
    async cancelItem(id: string): Promise<boolean> {
      const bridge = loadBridge();
      if (!bridge) return false;
      return bridge.nativeCancelItem(id);
    },
    async cancelAll(): Promise<boolean> {
      const bridge = loadBridge();
      if (!bridge) return false;
      return bridge.nativeCancelAllScheduled();
    },
    async getScheduledIds(): Promise<string[]> {
      const bridge = loadBridge();
      if (!bridge) return [];
      return bridge.nativeGetScheduledIds();
    },
    async dismissActiveAlarm(): Promise<boolean> {
      const bridge = loadBridge();
      if (!bridge) return false;
      return bridge.nativeDismissActiveAlarm();
    },
    async snoozeActiveAlarm(minutes: number): Promise<boolean> {
      const bridge = loadBridge();
      if (!bridge) return false;
      return bridge.nativeSnoozeActiveAlarm(minutes);
    },
    async isAlarmScreenVisible(): Promise<boolean> {
      const bridge = loadBridge();
      if (!bridge) return false;
      return bridge.nativeIsAlarmScreenVisible();
    },
    subscribeAlarmState(listener: (event: NativeAlarmStateEvent) => void): () => void {
      const bridge = loadBridge();
      if (!bridge) return () => {};
      return bridge.nativeSubscribeAlarmState(listener);
    },
    async getPermissionDiagnostics(): Promise<PermissionDiagnostics> {
      const bridge = loadBridge();
      if (!bridge) {
        return {
          notificationsGranted: false,
          exactAlarmGranted: true,
          fullScreenIntentGranted: true,
          ignoringBatteryOptimizations: true,
          androidApiLevel: 0,
        };
      }
      return bridge.nativeGetPermissionDiagnostics();
    },
    async requestNotificationPermission(): Promise<boolean> {
      const bridge = loadBridge();
      if (!bridge) return false;
      return bridge.nativeRequestNotificationPermission();
    },
    openNotificationSettings(): void {
      loadBridge()?.nativeOpenNotificationSettings();
    },
    openExactAlarmSettings(): void {
      loadBridge()?.nativeOpenExactAlarmSettings();
    },
    openFullScreenIntentSettings(): void {
      loadBridge()?.nativeOpenFullScreenIntentSettings();
    },
    openBatteryOptimizationSettings(): void {
      loadBridge()?.nativeOpenBatteryOptimizationSettings();
    },
    testAlarmSound(play: boolean): void {
      loadBridge()?.nativeTestAlarmSound(play);
    },
  };
}

const defaultProfileStorageReader: ProfileStorageReader = async () => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const AsyncStorage = require('@react-native-async-storage/async-storage').default as {
      getItem: (key: string) => Promise<string | null>;
    };
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { profile?: UserProfile };
    return parsed?.profile ?? null;
  } catch {
    return null;
  }
};

// ------------------------------------------------------------------
// Central Scheduler Implementation
// ------------------------------------------------------------------

export class AwakenedCentralScheduler {
  private readonly adapter: SchedulerAdapter;
  private readonly readStoredProfile: ProfileStorageReader;
  private lastFingerprint: string | null = null;
  private lastItemFingerprints: Map<string, string> = new Map();
  private syncQueue: Promise<SyncResult> = Promise.resolve({
    scheduled: [],
    cancelled: [],
    suppressedConflicts: [],
    skippedNoChange: true,
    usedInexactFallback: false,
  });
  private alarmScreenVisible = false;
  private alarmRinging = false;
  private lastAlarmTriggeredAtMs = 0;
  private alarmListeners: Set<(event: AlarmStateEvent) => void> = new Set();

  private emitAlarmState(active: boolean, screenVisible: boolean, alarmId: string | null = null): void {
    const evt: AlarmStateEvent = { active, screenVisible, alarmId };
    for (const listener of this.alarmListeners) {
      try {
        listener(evt);
      } catch {
        // ignore listener failure
      }
    }
  }

  constructor(
    adapter: SchedulerAdapter = createDefaultNativeAdapter(),
    readStoredProfile: ProfileStorageReader = defaultProfileStorageReader
  ) {
    this.adapter = adapter;
    this.readStoredProfile = readStoredProfile;
  }

  /**
   * Idempotently schedules a single item.
   * Always cancels any existing schedule with the same deterministic ID first,
   * and enforces channel <-> kind alignment.
   */
  async schedule(item: ScheduledItem): Promise<NativeScheduleResult> {
    const expectedChannel = NOTIFICATION_CHANNELS[item.kind];
    const normalized: ScheduledItem = {
      ...item,
      channelId: expectedChannel,
      hour: Math.max(0, Math.min(23, Math.floor(item.hour))),
      minute: Math.max(0, Math.min(59, Math.floor(item.minute))),
      days: normalizeDays(item.days),
    };

    // Always cancel existing entry for the exact ID first (idempotent)
    await this.adapter.cancelItem(normalized.id);
    if (normalized.kind === 'alarm') {
      // Editing or re-arming an alarm also cancels any stale snooze from a previous time
      await this.adapter.cancelItem(makeSnoozeAlarmId(normalized.id));
    }

    const result = await this.adapter.scheduleItem(normalized);
    this.lastFingerprint = null; // invalidate sync cache because manual schedule changed state
    this.lastItemFingerprints.set(normalized.id, fingerprintItem(normalized));
    return result;
  }

  /**
   * Cancels a scheduled item and dismisses its notification (plus snooze if alarm).
   */
  async cancel(id: string): Promise<boolean> {
    if (id.startsWith('alarm:') && !id.endsWith(':snooze')) {
      await this.adapter.cancelItem(makeSnoozeAlarmId(id));
      await this.adapter.dismissActiveAlarm();
      this.alarmRinging = false;
      this.alarmScreenVisible = false;
    }
    const ok = await this.adapter.cancelItem(id);
    this.lastFingerprint = null;
    this.lastItemFingerprints.delete(id);
    return ok;
  }

  /** Cancels every scheduled alarm and reminder managed by the app. */
  async cancelAll(): Promise<boolean> {
    this.alarmRinging = false;
    this.alarmScreenVisible = false;
    this.lastFingerprint = null;
    this.lastItemFingerprints.clear();
    return this.adapter.cancelAll();
  }

  /** Immediately stops alarm audio/vibration, clears its notification, and closes alarm screen. */
  async dismissAlarm(): Promise<boolean> {
    this.alarmRinging = false;
    this.alarmScreenVisible = false;
    this.emitAlarmState(false, false, null);
    return this.adapter.dismissActiveAlarm();
  }

  /** Immediately clears active alarm notification/audio and schedules a single snooze. */
  async snoozeAlarm(minutes: number = 10): Promise<boolean> {
    this.alarmRinging = false;
    this.alarmScreenVisible = false;
    this.emitAlarmState(false, false, null);
    const safeMin = Math.max(1, Math.min(60, Math.floor(minutes)));
    return this.adapter.snoozeActiveAlarm(safeMin);
  }

  /** Tracks whether the full-screen alarm UI is currently displayed (Rule 6). */
  setAlarmScreenVisible(visible: boolean): void {
    this.alarmScreenVisible = visible;
    if (visible) {
      this.alarmRinging = true;
      this.lastAlarmTriggeredAtMs = Date.now();
    }
    this.emitAlarmState(this.alarmRinging || visible, visible, visible ? SCHEDULE_IDS.dailyAlarm : null);
  }

  /** Records when an alarm starts ringing (for foreground suppression tests & runtime). */
  markAlarmTriggered(nowMs: number = Date.now()): void {
    this.alarmRinging = true;
    this.lastAlarmTriggeredAtMs = nowMs;
    this.emitAlarmState(true, this.alarmScreenVisible, SCHEDULE_IDS.dailyAlarm);
  }

  /**
   * Foreground handler (Rule 6): decides whether an incoming notification should be shown.
   * Suppresses duplicate alarm notifications or overlapping reminders while the alarm screen
   * is visible or an alarm is ringing / just fired.
   */
  evaluateForegroundNotification(
    event: { kind: ScheduleKind; id: string },
    nowMs: number = Date.now()
  ): ForegroundNotificationDecision {
    if (this.alarmScreenVisible) {
      return { allow: false, reason: 'alarm_screen_visible' };
    }
    if (this.alarmRinging) {
      return { allow: false, reason: 'alarm_ringing' };
    }
    if (
      event.kind === 'reminder' &&
      this.lastAlarmTriggeredAtMs > 0 &&
      nowMs - this.lastAlarmTriggeredAtMs >= 0 &&
      nowMs - this.lastAlarmTriggeredAtMs <= 120_000
    ) {
      return { allow: false, reason: 'same_minute_alarm_conflict' };
    }
    return { allow: true, reason: 'allowed' };
  }

  /**
   * Reconciles OS-level alarms and reminders against the real UserProfile (or persisted storage).
   * - Serialized so React StrictMode double-effects or rapid updates NEVER race or duplicate.
   * - Removes stale/disabled/orphan IDs that no longer exist in profile.
   * - Skips redundant native IPC calls when exact desired schedule hasn't changed (unless `force: true`).
   */
  syncAll(
    profileOverride?: UserProfile | null,
    options?: { force?: boolean }
  ): Promise<SyncResult> {
    const run = this.syncQueue.then(() => this.performSyncAll(profileOverride, options));
    this.syncQueue = run.catch(() => ({
      scheduled: [],
      cancelled: [],
      suppressedConflicts: [],
      skippedNoChange: false,
      usedInexactFallback: false,
    }));
    return run;
  }

  private async performSyncAll(
    profileOverride?: UserProfile | null,
    options?: { force?: boolean }
  ): Promise<SyncResult> {
    const profile = profileOverride !== undefined ? profileOverride : await this.readStoredProfile();
    if (!profile) {
      return {
        scheduled: [],
        cancelled: [],
        suppressedConflicts: [],
        skippedNoChange: true,
        usedInexactFallback: false,
      };
    }

    const { desired, suppressedConflicts } = buildDesiredSchedules(profile);
    const nextFp = fingerprintSchedules(desired);
    const existingIds = await this.adapter.getScheduledIds();
    const existingSet = new Set(existingIds);
    const desiredIds = new Set(desired.map((d) => d.id));
    // Note: an active snooze (`alarm:daily:snooze`) belongs to an enabled `alarm:daily`
    const orphanIds = existingIds.filter((id) => {
      if (desiredIds.has(id)) return false;
      if (id === SCHEDULE_IDS.dailyAlarmSnooze && desiredIds.has(SCHEDULE_IDS.dailyAlarm)) {
        return false;
      }
      return true;
    });
    const missingIds = desired.filter((d) => !existingSet.has(d.id));

    // Fast path: exact match with last sync AND OS state matches desired (no orphans, no missing)
    if (
      !options?.force &&
      this.lastFingerprint === nextFp &&
      orphanIds.length === 0 &&
      missingIds.length === 0
    ) {
      return {
        scheduled: desired,
        cancelled: [],
        suppressedConflicts,
        skippedNoChange: true,
        usedInexactFallback: false,
      };
    }

    // Cancel all orphan / disabled IDs
    const toCancel = Array.from(new Set(orphanIds));

    // If alarm was disabled, ensure alarm + snooze + active notification are cleanly torn down
    if (
      !desiredIds.has(SCHEDULE_IDS.dailyAlarm) &&
      !toCancel.includes(SCHEDULE_IDS.dailyAlarm) &&
      (existingSet.has(SCHEDULE_IDS.dailyAlarm) ||
        existingSet.has(SCHEDULE_IDS.dailyAlarmSnooze) ||
        this.lastItemFingerprints.has(SCHEDULE_IDS.dailyAlarm))
    ) {
      toCancel.push(SCHEDULE_IDS.dailyAlarm);
    }

    const cancelled: string[] = [];
    for (const id of toCancel) {
      if (id.startsWith('alarm:') && !id.endsWith(':snooze')) {
        await this.adapter.cancelItem(makeSnoozeAlarmId(id));
        await this.adapter.dismissActiveAlarm();
        this.alarmRinging = false;
        this.alarmScreenVisible = false;
      }
      await this.adapter.cancelItem(id);
      this.lastItemFingerprints.delete(id);
      cancelled.push(id);
    }

    // Schedule only new, changed, missing-from-OS, or forced items (cancel-before-schedule idempotent)
    let usedInexactFallback = false;
    for (const item of desired) {
      const itemFp = fingerprintItem(item);
      const unchangedInOs =
        !options?.force &&
        existingSet.has(item.id) &&
        this.lastItemFingerprints.get(item.id) === itemFp;

      if (unchangedInOs) {
        continue;
      }

      await this.adapter.cancelItem(item.id);
      if (item.kind === 'alarm') {
        await this.adapter.cancelItem(makeSnoozeAlarmId(item.id));
        await this.adapter.dismissActiveAlarm();
      }
      const res = await this.adapter.scheduleItem(item);
      this.lastItemFingerprints.set(item.id, itemFp);
      if (item.kind === 'alarm' && res === 'inexact') {
        usedInexactFallback = true;
      }
    }

    this.lastFingerprint = nextFp;
    return {
      scheduled: desired,
      cancelled,
      suppressedConflicts,
      skippedNoChange: false,
      usedInexactFallback,
    };
  }

  async getScheduledIds(): Promise<string[]> {
    return this.adapter.getScheduledIds();
  }

  async getPermissions(): Promise<PermissionDiagnostics> {
    return this.adapter.getPermissionDiagnostics();
  }

  async requestNotificationPermission(): Promise<boolean> {
    return this.adapter.requestNotificationPermission();
  }

  openNotificationSettings(): void {
    this.adapter.openNotificationSettings();
  }

  openExactAlarmSettings(): void {
    this.adapter.openExactAlarmSettings();
  }

  openFullScreenIntentSettings(): void {
    this.adapter.openFullScreenIntentSettings();
  }

  openBatteryOptimizationSettings(): void {
    this.adapter.openBatteryOptimizationSettings();
  }

  testAlarmSound(play: boolean): void {
    this.adapter.testAlarmSound(play);
  }

  async isAlarmScreenVisible(): Promise<boolean> {
    if (this.alarmScreenVisible || this.alarmRinging) return true;
    return this.adapter.isAlarmScreenVisible();
  }

  /**
   * Subscribes to native & in-process alarm active/visible transitions so UI overlays
   * (e.g. System Activation Popup / System Event HUD) defer cleanly without conflicting with alarms.
   */
  subscribeAlarmState(listener: (event: AlarmStateEvent) => void): () => void {
    this.alarmListeners.add(listener);
    const unsubNative = this.adapter.subscribeAlarmState
      ? this.adapter.subscribeAlarmState((evt) => {
          this.alarmScreenVisible = evt.screenVisible;
          this.alarmRinging = evt.active;
          if (evt.active || evt.screenVisible) {
            this.lastAlarmTriggeredAtMs = Date.now();
          }
          listener(evt);
        })
      : () => {};
    return () => {
      this.alarmListeners.delete(listener);
      unsubNative();
    };
  }

  resetCache(): void {
    this.lastFingerprint = null;
    this.lastItemFingerprints.clear();
    this.alarmScreenVisible = false;
    this.alarmRinging = false;
    this.lastAlarmTriggeredAtMs = 0;
  }
}

/** Singleton central scheduler used across the entire Awakened app. */
export const scheduler = new AwakenedCentralScheduler();
