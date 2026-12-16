import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  buildHourOptions,
  buildMinuteOptions,
  computeNextOccurrence,
  formatHHMM,
  formatTimeDisplay,
  formatTimeSummary,
  normalizeMinuteStep,
  parseStrictHHMM,
  resolveWheelInitialTime,
  snapMinuteToStep,
  snapTimeToStep,
  to12Hour,
  to24Hour,
  wrapIndex,
} from '../src/components/wheelTimePickerUtils';
import {
  AwakenedCentralScheduler,
  SCHEDULE_IDS,
  ScheduledItem,
  SchedulerAdapter,
} from '../src/services/scheduler';
import type { UserProfile } from '../src/core/engine/types';

function createMockSchedulerAdapter(): {
  adapter: SchedulerAdapter;
  schedules: Map<string, ScheduledItem>;
  log: string[];
} {
  const schedules = new Map<string, ScheduledItem>();
  const log: string[] = [];
  const adapter: SchedulerAdapter = {
    async scheduleItem(item) {
      log.push(`schedule:${item.id}:${formatHHMM(item.hour, item.minute)}`);
      schedules.set(item.id, { ...item });
      return 'exact';
    },
    async cancelItem(id) {
      log.push(`cancel:${id}`);
      schedules.delete(id);
      return true;
    },
    async cancelAll() {
      log.push('cancelAll');
      schedules.clear();
      return true;
    },
    async getScheduledIds() {
      return Array.from(schedules.keys());
    },
    async dismissActiveAlarm() {
      log.push('dismissActiveAlarm');
      return true;
    },
    async snoozeActiveAlarm() {
      return true;
    },
    async isAlarmScreenVisible() {
      return false;
    },
    async getPermissionDiagnostics() {
      return {
        notificationsGranted: true,
        exactAlarmGranted: true,
        fullScreenIntentGranted: true,
        ignoringBatteryOptimizations: true,
        androidApiLevel: 34,
      };
    },
    async requestNotificationPermission() {
      return true;
    },
    openNotificationSettings() {},
    openExactAlarmSettings() {},
    openFullScreenIntentSettings() {},
    openBatteryOptimizationSettings() {},
    testAlarmSound() {},
  };
  return { adapter, schedules, log };
}

function makeBaseProfile(overrides: Partial<UserProfile> = {}): UserProfile {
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

describe('WheelTimePicker Logic, Conversions, Looping & Scheduler Integration', () => {
  it('1. Converts 12h <-> 24h accurately for all 24 hours including 00:00 (midnight) and 12:00 (noon)', () => {
    // Explicit critical edge cases: 00:00 and 12:00
    expect(to12Hour(0)).toEqual({ hour12: 12, period: 'AM' });
    expect(to24Hour(12, 'AM')).toBe(0);
    expect(formatTimeDisplay(0, 0, true)).toBe('00:00');
    expect(formatTimeDisplay(0, 0, false)).toBe('12:00 AM');

    expect(to12Hour(12)).toEqual({ hour12: 12, period: 'PM' });
    expect(to24Hour(12, 'PM')).toBe(12);
    expect(formatTimeDisplay(12, 0, true)).toBe('12:00');
    expect(formatTimeDisplay(12, 0, false)).toBe('12:00 PM');

    expect(to12Hour(13)).toEqual({ hour12: 1, period: 'PM' });
    expect(to24Hour(1, 'PM')).toBe(13);
    expect(to12Hour(23)).toEqual({ hour12: 11, period: 'PM' });
    expect(to24Hour(11, 'PM')).toBe(23);
    expect(formatTimeDisplay(23, 59, false)).toBe('11:59 PM');

    // Full round-trip over every hour 0..23
    for (let h = 0; h < 24; h++) {
      const { hour12, period } = to12Hour(h);
      expect(hour12).toBeGreaterThanOrEqual(1);
      expect(hour12).toBeLessThanOrEqual(12);
      expect(to24Hour(hour12, period)).toBe(h);
    }
  });

  it('2. Loops circularly without hitting edges (23 -> 00, 00 -> 23, 59 -> 00, 12 -> 1, step-5 55 -> 00)', () => {
    const hours24 = buildHourOptions(true);
    const hours12 = buildHourOptions(false);
    const mins1 = buildMinuteOptions(1);
    const mins5 = buildMinuteOptions(5);

    // 24h hour wrap: 23 -> 00 and 00 -> 23
    expect(hours24[wrapIndex(23 + 1, hours24.length)]).toBe(0);
    expect(hours24[wrapIndex(0 - 1, hours24.length)]).toBe(23);
    expect(hours24[wrapIndex(24 * 20 + 23 + 1, hours24.length)]).toBe(0);

    // 12h hour wrap: 12 -> 1 and 1 -> 12
    expect(hours12[wrapIndex(11 + 1, hours12.length)]).toBe(1);
    expect(hours12[wrapIndex(0 - 1, hours12.length)]).toBe(12);

    // 1-minute wrap: 59 -> 00 and 00 -> 59
    expect(mins1[wrapIndex(59 + 1, mins1.length)]).toBe(0);
    expect(mins1[wrapIndex(0 - 1, mins1.length)]).toBe(59);

    // 5-minute wrap: 55 -> 00 and 00 -> 55
    expect(mins5[wrapIndex(11 + 1, mins5.length)]).toBe(0);
    expect(mins5[wrapIndex(0 - 1, mins5.length)]).toBe(55);
  });

  it('3. Supports minuteStep = 5 cleanly (options, snapping, and midnight carry)', () => {
    expect(normalizeMinuteStep(undefined)).toBe(1);
    expect(normalizeMinuteStep(1)).toBe(1);
    expect(normalizeMinuteStep(5)).toBe(5);
    expect(normalizeMinuteStep(0)).toBe(1);
    expect(normalizeMinuteStep(-3)).toBe(1);

    const mins5 = buildMinuteOptions(5);
    expect(mins5).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);

    expect(snapMinuteToStep(0, 5)).toBe(0);
    expect(snapMinuteToStep(2, 5)).toBe(0);
    expect(snapMinuteToStep(3, 5)).toBe(5);
    expect(snapMinuteToStep(57, 5)).toBe(55);
    expect(snapMinuteToStep(58, 5)).toBe(0);

    expect(snapTimeToStep(7, 32, 5)).toEqual({ hour: 7, minute: 30, normalized: '07:30' });
    expect(snapTimeToStep(7, 58, 5)).toEqual({ hour: 8, minute: 0, normalized: '08:00' });
    expect(snapTimeToStep(23, 58, 5)).toEqual({ hour: 0, minute: 0, normalized: '00:00' });
  });

  it('4. Uses saved value as initial default when editing, and current local time when creating new', () => {
    const fixedNow = new Date(2026, 11, 15, 14, 23, 0, 0); // 14:23 local

    // Editing existing values (including 00:00 and 12:00) preserves them exactly
    expect(resolveWheelInitialTime('00:00', { now: fixedNow, minuteStep: 1 })).toEqual({
      hour: 0,
      minute: 0,
      normalized: '00:00',
    });
    expect(resolveWheelInitialTime('12:00', { now: fixedNow, minuteStep: 1 })).toEqual({
      hour: 12,
      minute: 0,
      normalized: '12:00',
    });
    expect(resolveWheelInitialTime('06:45', { now: fixedNow, minuteStep: 5 })).toEqual({
      hour: 6,
      minute: 45,
      normalized: '06:45',
    });

    // Creating new (undefined/null/empty) defaults to current local time
    expect(resolveWheelInitialTime(undefined, { now: fixedNow, minuteStep: 1 })).toEqual({
      hour: 14,
      minute: 23,
      normalized: '14:23',
    });
    expect(resolveWheelInitialTime(null, { now: fixedNow, minuteStep: 5 })).toEqual({
      hour: 14,
      minute: 25,
      normalized: '14:25',
    });

    // Midnight rollover when creating new at 23:59 with minuteStep = 5
    const lateNight = new Date(2026, 11, 15, 23, 59, 0, 0);
    expect(resolveWheelInitialTime('', { now: lateNight, minuteStep: 5 })).toEqual({
      hour: 0,
      minute: 0,
      normalized: '00:00',
    });
    expect(parseStrictHHMM('25:99')).toBeNull();
  });

  it('5. Computes accurate wall-clock countdown summaries across midnight, repeat days, and < 1 minute', () => {
    // Tue 2026-12-15 23:30:00 -> Alarm 07:00 next day = 7 hours 30 minutes
    const nowEvening = new Date(2026, 11, 15, 23, 30, 0, 0);
    const next = computeNextOccurrence(7, 0, { now: nowEvening });
    expect(next.days).toBe(0);
    expect(next.hours).toBe(7);
    expect(next.minutes).toBe(30);
    expect(next.targetDate.getHours()).toBe(7);
    expect(next.targetDate.getMinutes()).toBe(0);

    expect(
      formatTimeSummary(7, 0, { now: nowEvening, lang: 'th', mode: 'alarm' })
    ).toBe('ปลุกในอีก 7 ชั่วโมง 30 นาที');
    expect(
      formatTimeSummary(7, 0, { now: nowEvening, lang: 'en', mode: 'alarm' })
    ).toBe('Alarm in 7 hours 30 minutes');

    // Reminder summary phrasing
    expect(
      formatTimeSummary(7, 0, { now: nowEvening, lang: 'th', mode: 'reminder' })
    ).toBe('แจ้งเตือนในอีก 7 ชั่วโมง 30 นาที');

    // Less than 1 minute remaining
    const almostTime = new Date(2026, 11, 15, 6, 59, 25, 0);
    expect(
      formatTimeSummary(7, 0, { now: almostTime, lang: 'th', mode: 'alarm' })
    ).toBe('ปลุกในอีกไม่ถึง 1 นาที');

    // Repeat days: Fri 2026-12-18 08:00 with Mon-Fri [1..5] -> next 07:00 is Mon 2026-12-21 (2d 23h)
    const fridayMorning = new Date(2026, 11, 18, 8, 0, 0, 0);
    const mondayNext = computeNextOccurrence(7, 0, {
      now: fridayMorning,
      repeatDays: [1, 2, 3, 4, 5],
    });
    expect(mondayNext.targetDate.getDay()).toBe(1); // Monday
    expect(mondayNext.days).toBe(2);
    expect(mondayNext.hours).toBe(23);
    expect(mondayNext.minutes).toBe(0);
  });

  it('6. Integrates cleanly with central scheduler: editing alarm & reminder times cancels old first with zero duplicates', async () => {
    const { adapter, schedules, log } = createMockSchedulerAdapter();
    const sched = new AwakenedCentralScheduler(adapter);

    const p1 = makeBaseProfile({ alarm: { enabled: true, time: '07:00', days: [] } });
    await sched.syncAll(p1);
    expect(schedules.get(SCHEDULE_IDS.dailyAlarm)?.hour).toBe(7);
    expect(schedules.get(SCHEDULE_IDS.morningReminder)?.hour).toBe(8);

    log.length = 0;

    // User spins WheelTimePicker to set Alarm -> 00:00 (midnight) and Morning Reminder -> 09:15
    const pickedAlarm = resolveWheelInitialTime('00:00', { minuteStep: 1 }).normalized;
    const pickedMorning = resolveWheelInitialTime('09:15', { minuteStep: 5 }).normalized;
    const p2 = makeBaseProfile({
      alarm: { enabled: true, time: pickedAlarm, days: [] },
      notifications: {
        ...p1.notifications!,
        morningReminderTime: pickedMorning,
      },
    });
    await sched.syncAll(p2);

    // Cancel MUST precede schedule for both changed items
    const cancelAlarmIdx = log.indexOf('cancel:alarm:daily');
    const schedAlarmIdx = log.indexOf('schedule:alarm:daily:00:00');
    expect(cancelAlarmIdx).toBeGreaterThanOrEqual(0);
    expect(schedAlarmIdx).toBeGreaterThan(cancelAlarmIdx);

    const cancelMornIdx = log.indexOf('cancel:reminder:morning');
    const schedMornIdx = log.indexOf('schedule:reminder:morning:09:15');
    expect(cancelMornIdx).toBeGreaterThanOrEqual(0);
    expect(schedMornIdx).toBeGreaterThan(cancelMornIdx);

    expect(schedules.size).toBe(4);
    expect(schedules.get(SCHEDULE_IDS.dailyAlarm)).toMatchObject({ hour: 0, minute: 0 });
    expect(schedules.get(SCHEDULE_IDS.morningReminder)).toMatchObject({ hour: 9, minute: 15 });
  });

  it('7. Enforces single shared WheelTimePicker component across SettingsScreen & OnboardingQuestionnaireScreen', () => {
    const rootDir = path.resolve(__dirname, '..');
    const settingsSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/settings/SettingsScreen.tsx'),
      'utf8'
    );
    const profileSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/profile/ProfileScreen.tsx'),
      'utf8'
    );
    const onboardingSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/onboarding/OnboardingQuestionnaireScreen.tsx'),
      'utf8'
    );

    expect(settingsSrc).toContain('WheelTimePickerModal');
    expect(settingsSrc).not.toContain('adjustAlarmTime');
    expect(settingsSrc).not.toContain('alarmTimeTab');
    expect(profileSrc).not.toContain('adjustAlarmTime');
    expect(profileSrc).not.toContain('alarmTimeTab');
    expect(onboardingSrc).toContain('WheelTimePickerModal');

    // Regression guard (commit c0f82d6): WheelTimePicker must never top-level import expo-haptics
    const wheelSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/WheelTimePicker.tsx'),
      'utf8'
    );
    expect(wheelSrc).not.toMatch(/import\s+.*from\s+['"]expo-haptics['"]/);
  });
});
