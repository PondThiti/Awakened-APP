import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../src/app/theme';
import { buildDesiredSchedules } from '../src/services/scheduler';
import type { UserProfile } from '../src/core/engine/types';

const rootDir = path.resolve(__dirname, '..');

function makeProfile(characterId: UserProfile['characterId'], lang: 'th' | 'en'): UserProfile {
  return {
    id: 1,
    displayName: 'Pond',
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
    language: lang,
    theme: 'dark',
    characterId,
    soundEnabled: true,
    reduceEffects: false,
    appLockPin: null,
    alarm: { enabled: true, time: '07:00', days: [] },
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
    createdAt: 1,
  };
}

describe('Phase 5: Character Alarm, Character Notifications & 2x2 / 4x2 Home Widgets', () => {
  it('1. Voices scheduled alarms and reminders uniquely per companion character in TH and EN', () => {
    for (const lang of ['th', 'en'] as const) {
      const alarmBodies = new Set<string>();
      const morningBodies = new Set<string>();

      for (const charId of CHARACTER_IDS) {
        const { desired } = buildDesiredSchedules(makeProfile(charId, lang));
        const alarm = desired.find((d) => d.kind === 'alarm');
        const morning = desired.find((d) => d.id === 'reminder:morning');
        expect(alarm).toBeDefined();
        expect(morning).toBeDefined();
        alarmBodies.add(alarm!.body);
        morningBodies.add(morning!.body);
      }

      expect(alarmBodies.size).toBe(6);
      expect(morningBodies.size).toBe(6);
    }
  });

  it('2. Renders animated companion character with wake quote & large buttons in AwakenedAlarmActivity', () => {
    const alarmKt = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedAlarmActivity.kt'),
      'utf8'
    );
    const alarmXml = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/res/layout/activity_awakened_alarm.xml'),
      'utf8'
    );

    expect(alarmKt).toContain('AwakenedCharacters.drawableRes');
    expect(alarmKt).toContain('AwakenedCharacters.localizedAlarmSpeech');
    expect(alarmKt).toContain('startCharacterAnimation');
    expect(alarmKt).toContain('stopCharacterAnimation');
    expect(alarmXml).toContain('@+id/alarm_character_art');
    expect(alarmXml).toContain('android:layout_height="62dp"');
    expect(alarmXml).toContain('android:layout_height="56dp"');
  });

  it('3. Attaches companion LargeIcon to reminder & alarm notifications without breaking silent alarm channel', () => {
    const schedulerKt = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedScheduler.kt'),
      'utf8'
    );

    expect(schedulerKt).toContain('AwakenedCharacters.renderBitmap');
    expect(schedulerKt).toContain('builder.setLargeIcon(largeIcon)');
    // Regression guard: alarm channel must remain silent (single AwakenedAlarmPlayer audio)
    expect(schedulerKt).toContain('const val CHANNEL_ALARM = "awakened_alarm_v4"');
    expect(schedulerKt).toContain('.setSilent(true)');
    expect(schedulerKt).toContain('.setSound(null)');
    expect(schedulerKt).toContain('shouldSuppressReminder');
  });

  it('4. Registers 2x2 and 4x2 companion widgets cleanly with zero polling and Thai font padding', () => {
    const manifest = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/AndroidManifest.xml'),
      'utf8'
    );
    expect(manifest).toContain('.AwakenedCompanionSmallWidgetProvider');
    expect(manifest).toContain('.AwakenedCompanionWideWidgetProvider');

    const smallInfo = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/res/xml/awakened_widget_companion_small_info.xml'),
      'utf8'
    );
    const wideInfo = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/res/xml/awakened_widget_companion_wide_info.xml'),
      'utf8'
    );
    expect(smallInfo).toContain('android:targetCellWidth="2"');
    expect(smallInfo).toContain('android:targetCellHeight="2"');
    expect(smallInfo).toContain('android:updatePeriodMillis="0"');
    expect(wideInfo).toContain('android:targetCellWidth="4"');
    expect(wideInfo).toContain('android:targetCellHeight="2"');
    expect(wideInfo).toContain('android:updatePeriodMillis="0"');

    const smallLayout = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/res/layout/awakened_widget_companion_small.xml'),
      'utf8'
    );
    const wideLayout = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/res/layout/awakened_widget_companion_wide.xml'),
      'utf8'
    );
    expect(smallLayout).toContain('android:includeFontPadding="true"');
    expect(wideLayout).toContain('android:includeFontPadding="true"');

    const widgetProvider = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedWidgetProvider.kt'),
      'utf8'
    );
    expect(widgetProvider).toContain('AwakenedCompanionSmallWidgetProvider');
    expect(widgetProvider).toContain('AwakenedCompanionWideWidgetProvider');

    const nativeModule = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedNativeModule.kt'),
      'utf8'
    );
    expect(nativeModule).toContain('"companion_2x2"');
    expect(nativeModule).toContain('"companion_4x2"');
  });
});
