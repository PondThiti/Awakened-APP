import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { UserProfile } from '../src/core/engine/types';
import {
  AwakenedCentralScheduler,
  NOTIFICATION_CHANNELS,
  PermissionDiagnostics,
  SCHEDULE_IDS,
  ScheduledItem,
  SchedulerAdapter,
  buildDesiredSchedules,
  findAlarmReminderConflicts,
  makeAlarmId,
  makeReminderId,
  makeSnoozeAlarmId,
  parseTimeHHMM,
} from '../src/services/scheduler';

interface InMemoryOsState {
  schedules: Map<string, ScheduledItem>;
  activeNotifications: Set<string>;
  alarmAudioPlaying: boolean;
  alarmScreenVisible: boolean;
  callLog: string[];
  permissions: PermissionDiagnostics;
}

function createInMemorySchedulerAdapter(
  initialOverrides: Partial<PermissionDiagnostics> = {}
): { adapter: SchedulerAdapter; os: InMemoryOsState } {
  const os: InMemoryOsState = {
    schedules: new Map(),
    activeNotifications: new Set(),
    alarmAudioPlaying: false,
    alarmScreenVisible: false,
    callLog: [],
    permissions: {
      notificationsGranted: true,
      exactAlarmGranted: true,
      fullScreenIntentGranted: true,
      ignoringBatteryOptimizations: true,
      androidApiLevel: 34,
      ...initialOverrides,
    },
  };

  const adapter: SchedulerAdapter = {
    async scheduleItem(item: ScheduledItem) {
      os.callLog.push(`schedule:${item.id}:${item.hour}:${item.minute}`);
      os.schedules.set(item.id, { ...item });
      if (item.kind === 'alarm' && !os.permissions.exactAlarmGranted) {
        return 'inexact';
      }
      return 'exact';
    },
    async cancelItem(id: string) {
      os.callLog.push(`cancel:${id}`);
      os.schedules.delete(id);
      os.activeNotifications.delete(id);
      return true;
    },
    async cancelAll() {
      os.callLog.push('cancelAll');
      os.schedules.clear();
      os.activeNotifications.clear();
      os.alarmAudioPlaying = false;
      os.alarmScreenVisible = false;
      return true;
    },
    async getScheduledIds() {
      return Array.from(os.schedules.keys());
    },
    async dismissActiveAlarm() {
      os.callLog.push('dismissActiveAlarm');
      os.alarmAudioPlaying = false;
      os.alarmScreenVisible = false;
      os.activeNotifications.delete(SCHEDULE_IDS.dailyAlarm);
      os.activeNotifications.delete(SCHEDULE_IDS.dailyAlarmSnooze);
      return true;
    },
    async snoozeActiveAlarm(minutes: number) {
      os.callLog.push(`snoozeActiveAlarm:${minutes}`);
      os.alarmAudioPlaying = false;
      os.alarmScreenVisible = false;
      os.activeNotifications.delete(SCHEDULE_IDS.dailyAlarm);
      const base = os.schedules.get(SCHEDULE_IDS.dailyAlarm);
      os.schedules.set(SCHEDULE_IDS.dailyAlarmSnooze, {
        id: SCHEDULE_IDS.dailyAlarmSnooze,
        kind: 'alarm',
        channelId: NOTIFICATION_CHANNELS.alarm,
        hour: base?.hour ?? 7,
        minute: ((base?.minute ?? 0) + minutes) % 60,
        days: [],
        title: base?.title ?? 'Alarm',
        body: base?.body ?? '',
      });
      return true;
    },
    async isAlarmScreenVisible() {
      return os.alarmScreenVisible;
    },
    async getPermissionDiagnostics() {
      return { ...os.permissions };
    },
    async requestNotificationPermission() {
      return os.permissions.notificationsGranted;
    },
    openNotificationSettings() {
      os.callLog.push('openNotificationSettings');
    },
    openExactAlarmSettings() {
      os.callLog.push('openExactAlarmSettings');
    },
    openFullScreenIntentSettings() {
      os.callLog.push('openFullScreenIntentSettings');
    },
    openBatteryOptimizationSettings() {
      os.callLog.push('openBatteryOptimizationSettings');
    },
    testAlarmSound(play: boolean) {
      os.callLog.push(`testAlarmSound:${play}`);
      os.alarmAudioPlaying = play;
    },
  };

  return { adapter, os };
}

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 1,
    displayName: 'Hunter',
    totalXp: 0,
    waterGoalMl: 2000,
    weeklyGoalDays: 4,
    weekStartDay: 1,
    longestStreak: 0,
    freezeTokens: 1,
    lastFreezeGrantWeek: '2026-12-14',
    availableMinutesPerDay: 30,
    restModeToday: null,
    dailyQuestSwapUsedDay: null,
    dashboardCardsOrder: ['quests'],
    hiddenDashboardCards: [],
    language: 'th',
    theme: 'dark',
    reduceEffects: false,
    soundEnabled: true,
    appLockPin: null,
    createdAt: 1700000000000,
    notifications: {
      enabled: true,
      permissionAsked: true,
      morningReminderEnabled: true,
      morningReminderTime: '08:00',
      noonReminderEnabled: true,
      noonReminderTime: '12:00',
      eveningReminderEnabled: true,
      eveningReminderTime: '20:00',
    },
    alarm: {
      enabled: true,
      time: '07:00',
      days: [],
    },
    ...overrides,
  };
}

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Central Notification & Alarm Scheduler (Non-Overlapping Single Behavior)', () => {
  it('1. Idempotency: scheduling the same ID twice leaves exactly 1 entry (cancels old first)', async () => {
    const { adapter, os } = createInMemorySchedulerAdapter();
    const sched = new AwakenedCentralScheduler(adapter);

    const item: ScheduledItem = {
      id: makeReminderId('water', '2026-12-15'),
      kind: 'reminder',
      channelId: NOTIFICATION_CHANNELS.reminder,
      hour: 10,
      minute: 30,
      days: [],
      dateKey: '2026-12-15',
      title: 'Drink Water',
      body: '250 ml',
    };

    await sched.schedule(item);
    await sched.schedule({ ...item, minute: 45 });

    expect(os.schedules.size).toBe(1);
    expect(os.schedules.get('reminder:water:2026-12-15')?.minute).toBe(45);
    expect(os.schedules.get('reminder:water:2026-12-15')?.channelId).toBe(
      NOTIFICATION_CHANNELS.reminder
    );
    // Cancel MUST happen before every schedule
    expect(os.callLog).toEqual([
      'cancel:reminder:water:2026-12-15',
      'schedule:reminder:water:2026-12-15:10:30',
      'cancel:reminder:water:2026-12-15',
      'schedule:reminder:water:2026-12-15:10:45',
    ]);
  });

  it('2. Editing alarm time removes old alarm & stale snooze and leaves only 1 new alarm (including midnight 00:15)', async () => {
    const { adapter, os } = createInMemorySchedulerAdapter();
    const sched = new AwakenedCentralScheduler(adapter);

    const profile1 = makeProfile({
      notifications: {
        enabled: false,
        permissionAsked: true,
        morningReminderEnabled: false,
        morningReminderTime: '08:00',
        noonReminderEnabled: false,
        noonReminderTime: '12:00',
        eveningReminderEnabled: false,
        eveningReminderTime: '20:00',
      },
      alarm: { enabled: true, time: '07:00', days: [1, 2, 3, 4, 5] },
    });

    await sched.syncAll(profile1);
    // Simulate user snoozed the 07:00 alarm earlier
    await sched.snoozeAlarm(10);
    expect(os.schedules.has(SCHEDULE_IDS.dailyAlarmSnooze)).toBe(true);

    // Now user edits alarm time to 00:15 (regression test for old `0 || 7` midnight bug!)
    const profile2 = makeProfile({
      notifications: profile1.notifications,
      alarm: { enabled: true, time: '00:15', days: [1, 2, 3, 4, 5] },
    });
    await sched.syncAll(profile2);

    const alarmEntries = Array.from(os.schedules.values()).filter((s) => s.kind === 'alarm');
    expect(alarmEntries).toHaveLength(1);
    expect(alarmEntries[0].id).toBe(SCHEDULE_IDS.dailyAlarm);
    expect(alarmEntries[0].hour).toBe(0);
    expect(alarmEntries[0].minute).toBe(15);
    expect(os.schedules.has(SCHEDULE_IDS.dailyAlarmSnooze)).toBe(false);
  });

  it('3. Disabling alarm leaves zero alarms, zero snoozes, and zero active notifications', async () => {
    const { adapter, os } = createInMemorySchedulerAdapter();
    const sched = new AwakenedCentralScheduler(adapter);

    const enabledProfile = makeProfile({
      notifications: {
        enabled: false,
        permissionAsked: true,
        morningReminderEnabled: false,
        morningReminderTime: '08:00',
        noonReminderEnabled: false,
        noonReminderTime: '12:00',
        eveningReminderEnabled: false,
        eveningReminderTime: '20:00',
      },
      alarm: { enabled: true, time: '06:30', days: [] },
    });

    await sched.syncAll(enabledProfile);
    // Simulate alarm currently ringing + notification active + snooze armed
    os.activeNotifications.add(SCHEDULE_IDS.dailyAlarm);
    os.alarmAudioPlaying = true;
    os.alarmScreenVisible = true;
    await sched.snoozeAlarm(10);
    os.activeNotifications.add(SCHEDULE_IDS.dailyAlarm);

    // User turns alarm OFF
    const disabledProfile = makeProfile({
      notifications: enabledProfile.notifications,
      alarm: { enabled: false, time: '06:30', days: [] },
    });
    const res = await sched.syncAll(disabledProfile);

    expect(res.scheduled).toHaveLength(0);
    expect(os.schedules.size).toBe(0);
    expect(os.activeNotifications.size).toBe(0);
    expect(os.alarmAudioPlaying).toBe(false);
    expect(os.alarmScreenVisible).toBe(false);
  });

  it('4. Calling syncAll() repeatedly (sequentially & concurrently as in StrictMode) produces the exact same single set', async () => {
    const { adapter, os } = createInMemorySchedulerAdapter();
    const sched = new AwakenedCentralScheduler(adapter);
    const profile = makeProfile();

    // Concurrent calls (simulating React StrictMode double useEffect + AppState resume race)
    const [r1, r2, r3] = await Promise.all([
      sched.syncAll(profile),
      sched.syncAll(profile),
      sched.syncAll(profile),
    ]);

    expect(r1.skippedNoChange).toBe(false);
    expect(r2.skippedNoChange).toBe(true);
    expect(r3.skippedNoChange).toBe(true);

    // Subsequent sequential call is also a clean no-op
    const r4 = await sched.syncAll(profile);
    expect(r4.skippedNoChange).toBe(true);

    // Exact 4 unique deterministic schedules: 1 alarm + 3 reminders
    expect(Array.from(os.schedules.keys()).sort()).toEqual([
      'alarm:daily',
      'reminder:evening',
      'reminder:morning',
      'reminder:noon',
    ]);
    // Only scheduled once per item (4 schedule calls total across 4 syncAll invocations)
    const scheduleCalls = os.callLog.filter((c) => c.startsWith('schedule:'));
    expect(scheduleCalls).toHaveLength(4);
  });

  it('5. Alarm firing never spawns a duplicate normal reminder notification (same-time & foreground suppression)', async () => {
    const { adapter, os } = createInMemorySchedulerAdapter();
    const sched = new AwakenedCentralScheduler(adapter);

    // Everyday alarm at 08:00 collides with Morning Reminder at 08:00
    const collidingProfile = makeProfile({
      alarm: { enabled: true, time: '08:00', days: [] },
    });

    const conflicts = findAlarmReminderConflicts(collidingProfile);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({
      slot: 'morning',
      id: SCHEDULE_IDS.morningReminder,
      time: '08:00',
      everydayOverlap: true,
    });

    const syncRes = await sched.syncAll(collidingProfile);
    expect(syncRes.suppressedConflicts).toEqual([SCHEDULE_IDS.morningReminder]);
    expect(os.schedules.has(SCHEDULE_IDS.dailyAlarm)).toBe(true);
    expect(os.schedules.has(SCHEDULE_IDS.morningReminder)).toBe(false);
    expect(os.schedules.get(SCHEDULE_IDS.dailyAlarm)?.channelId).toBe(NOTIFICATION_CHANNELS.alarm);
    expect(os.schedules.get(SCHEDULE_IDS.noonReminder)?.channelId).toBe(
      NOTIFICATION_CHANNELS.reminder
    );

    // Foreground handler: while alarm screen is visible, both alarm & reminder notifications are suppressed
    const now = 1_700_000_000_000;
    sched.setAlarmScreenVisible(true);
    expect(
      sched.evaluateForegroundNotification({ kind: 'alarm', id: SCHEDULE_IDS.dailyAlarm }, now)
    ).toEqual({ allow: false, reason: 'alarm_screen_visible' });
    expect(
      sched.evaluateForegroundNotification(
        { kind: 'reminder', id: SCHEDULE_IDS.morningReminder },
        now
      )
    ).toEqual({ allow: false, reason: 'alarm_screen_visible' });

    // After dismissing alarm, notification is cleared and reminders after cooldown are allowed again
    await sched.dismissAlarm();
    sched.markAlarmTriggered(now);
    await sched.dismissAlarm();
    expect(
      sched.evaluateForegroundNotification(
        { kind: 'reminder', id: SCHEDULE_IDS.noonReminder },
        now + 180_000
      )
    ).toEqual({ allow: true, reason: 'allowed' });
  });

  it('6. syncAll() reads persisted storage directly and prunes orphan/stale OS schedules without disturbing unchanged alarm', async () => {
    const storedProfile = makeProfile({
      alarm: { enabled: true, time: '07:00', days: [] },
      notifications: {
        enabled: true,
        permissionAsked: true,
        morningReminderEnabled: true,
        morningReminderTime: '08:00',
        noonReminderEnabled: false,
        noonReminderTime: '12:00',
        eveningReminderEnabled: true,
        eveningReminderTime: '20:00',
      },
    });
    const { adapter, os } = createInMemorySchedulerAdapter();
    // Pre-populate OS with an orphan schedule from an old feature/session
    os.schedules.set('reminder:stale:2026-01-01', {
      id: 'reminder:stale:2026-01-01',
      kind: 'reminder',
      channelId: NOTIFICATION_CHANNELS.reminder,
      hour: 9,
      minute: 0,
      days: [],
      title: 'Stale',
      body: '',
    });

    const sched = new AwakenedCentralScheduler(adapter, async () => storedProfile);
    const res1 = await sched.syncAll();

    expect(res1.cancelled).toContain('reminder:stale:2026-01-01');
    expect(os.schedules.has('reminder:stale:2026-01-01')).toBe(false);
    expect(os.schedules.has(SCHEDULE_IDS.noonReminder)).toBe(false);
    expect(Array.from(os.schedules.keys()).sort()).toEqual([
      'alarm:daily',
      'reminder:evening',
      'reminder:morning',
    ]);

    // User snoozed alarm, then disabled Evening Reminder -> unchanged alarm + snooze must NOT be disturbed
    await sched.snoozeAlarm(10);
    os.callLog.length = 0;
    const updatedProfile = makeProfile({
      ...storedProfile,
      notifications: {
        ...storedProfile.notifications!,
        eveningReminderEnabled: false,
      },
    });
    const res2 = await sched.syncAll(updatedProfile);
    expect(res2.cancelled).toEqual([SCHEDULE_IDS.eveningReminder]);
    expect(os.schedules.has(SCHEDULE_IDS.dailyAlarm)).toBe(true);
    expect(os.schedules.has(SCHEDULE_IDS.dailyAlarmSnooze)).toBe(true);
    expect(os.callLog.some((c) => c.startsWith('schedule:alarm:daily'))).toBe(false);
  });

  it('7. Deterministic ID helpers, safe HH:MM parsing, and Android 12+ exact alarm fallback reporting', async () => {
    expect(makeAlarmId()).toBe('alarm:daily');
    expect(makeAlarmId('alarm:morning')).toBe('alarm:morning');
    expect(makeSnoozeAlarmId('daily')).toBe('alarm:daily:snooze');
    expect(makeReminderId('morning')).toBe('reminder:morning');
    expect(makeReminderId('focus', '2026-12-15')).toBe('reminder:focus:2026-12-15');

    expect(parseTimeHHMM('00:00', 7, 0)).toEqual({ hour: 0, minute: 0, normalized: '00:00' });
    expect(parseTimeHHMM('00:05', 7, 0)).toEqual({ hour: 0, minute: 5, normalized: '00:05' });
    expect(parseTimeHHMM('invalid', 7, 30)).toEqual({ hour: 7, minute: 30, normalized: '07:30' });

    const { desired } = buildDesiredSchedules(makeProfile());
    for (const item of desired) {
      expect(item.channelId).toBe(NOTIFICATION_CHANNELS[item.kind]);
    }

    // Android 12+ when exact alarm permission is denied -> reports usedInexactFallback = true
    const { adapter } = createInMemorySchedulerAdapter({ exactAlarmGranted: false });
    const sched = new AwakenedCentralScheduler(adapter);
    const res = await sched.syncAll(makeProfile());
    expect(res.usedInexactFallback).toBe(true);
  });

  it('8. Static Architecture Guard: no screen/repository calls native notification/alarm APIs directly & Android Manifest/Channel invariants hold', () => {
    const rootDir = path.resolve(__dirname, '..');
    const sourceFiles = [
      path.join(rootDir, 'App.tsx'),
      ...collectSourceFiles(path.join(rootDir, 'src')),
    ].filter(
      (f) =>
        !f.endsWith(path.join('src', 'services', 'scheduler.ts')) &&
        !f.endsWith(path.join('src', 'services', 'nativeBridge.ts'))
    );

    const forbiddenDirectNativeRe =
      /\b(nativeScheduleItem|nativeCancelItem|nativeCancelAllScheduled|nativeGetScheduledIds|nativeDismissActiveAlarm|nativeSnoozeActiveAlarm|nativeGetPermissionDiagnostics|nativeRequestNotificationPermission|nativeOpenNotificationSettings|nativeOpenExactAlarmSettings|nativeOpenFullScreenIntentSettings|nativeOpenBatteryOptimizationSettings|nativeTestAlarmSound|scheduleReminder|cancelReminder|scheduleAlarm|cancelAlarm)\b/;

    const violations: string[] = [];
    for (const filePath of sourceFiles) {
      const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
      const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
        if (forbiddenDirectNativeRe.test(line)) {
          violations.push(`${rel}:${idx + 1} direct native scheduling call -> ${trimmed}`);
        }
      });
    }
    expect(violations, `Bypass of src/services/scheduler.ts:\n${violations.join('\n')}`).toEqual([]);

    // Verify AndroidManifest.xml invariants
    const manifest = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/AndroidManifest.xml'),
      'utf8'
    );
    expect(manifest).toContain('android.permission.POST_NOTIFICATIONS');
    expect(manifest).toContain('android.permission.SCHEDULE_EXACT_ALARM');
    expect(manifest).toContain('android.permission.USE_FULL_SCREEN_INTENT');
    expect(manifest).toContain('android.permission.WAKE_LOCK');
    expect(manifest).toContain('android.permission.RECEIVE_BOOT_COMPLETED');
    expect(manifest).not.toContain('android.permission.FOREGROUND_SERVICE');
    expect(manifest).toContain('android:name=".AwakenedAlarmActivity"');
    expect(manifest).toContain('android:launchMode="singleInstance"');
    expect(manifest).toContain('com.awakened.liferpg.action.DISMISS');
    expect(manifest).toContain('android.intent.action.TIMEZONE_CHANGED');
    expect(manifest).toContain('android.intent.action.TIME_SET');
    expect(manifest).toContain('android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED');

    // Verify AwakenedScheduler.kt prevents double-layer alarm audio (silent channel v4 + legacy channel purge)
    const schedulerKt = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedScheduler.kt'),
      'utf8'
    );
    expect(schedulerKt).toContain('const val CHANNEL_ALARM = "awakened_alarm_v4"');
    expect(schedulerKt).toContain('setSound(null, null)');
    expect(schedulerKt).toContain('deleteNotificationChannel');
    expect(schedulerKt).not.toContain('Notification.FLAG_INSISTENT');
  });
});
