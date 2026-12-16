import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_IDS,
  auditSystemHudContrast,
  getTheme,
} from '../src/app/theme';
import {
  clearAllSystemEvents,
  createEmergencyQuest,
  dismissFirstSystemEvent,
  enqueueSystemEvents,
  formatCountdownMMSS,
  getEmergencyRemainingSec,
  isEmergencyExpired,
  shouldTriggerDeadlineWarning,
} from '../src/core/engine/systemModeEngine';
import { validateAndNormalizeBackupJson } from '../src/core/utils/backupSecurity';
import type { SystemOverlayEvent, UserProfile } from '../src/core/engine/types';

const rootDir = path.resolve(__dirname, '..');

describe('Phase 7: System Mode (RPG HUD Queue, Status Window & Timed Emergency Quests)', () => {
  it('1. Passes WCAG 2.1 AA contrast audits for System Mode HUD across all 6 characters & custom accents', () => {
    const accents: Array<string | null> = [null, '#0EA5E9', '#FFFF00', '#000000', '#FFFFFF'];
    for (const charId of CHARACTER_IDS) {
      for (const mode of ['light', 'dark'] as const) {
        for (const hex of accents) {
          const theme = getTheme(mode, hex, charId);
          const entries = auditSystemHudContrast(theme);
          expect(entries.length).toBeGreaterThanOrEqual(10);
          for (const e of entries) {
            expect(
              e.pass,
              `HUD ${charId} ${mode} (${hex ?? 'default'}) "${e.pair}" ${e.ratio}:1 < ${e.required}:1`
            ).toBe(true);
          }
        }
      }
    }
  });

  it('2. Defaults System Mode to OFF in repository and legacy backups, while preserving explicit ON', () => {
    const repoSrc = fs.readFileSync(path.join(rootDir, 'src/data/repository.tsx'), 'utf8');
    expect(repoSrc).toContain('systemModeEnabled: false');

    const baseProfile: UserProfile = {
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
      characterId: 'inky',
      systemModeEnabled: false,
      soundEnabled: true,
      reduceEffects: false,
      appLockPin: null,
      createdAt: 1,
    };

    const legacy = validateAndNormalizeBackupJson(
      JSON.stringify({ profile: { totalXp: 120, displayName: 'Legacy' } }),
      { profile: baseProfile },
      baseProfile
    );
    expect(legacy.ok).toBe(true);
    if (legacy.ok) {
      expect(legacy.state.profile.systemModeEnabled).toBe(false);
    }

    const enabled = validateAndNormalizeBackupJson(
      JSON.stringify({ profile: { ...baseProfile, systemModeEnabled: true } }),
      { profile: baseProfile },
      baseProfile
    );
    expect(enabled.ok).toBe(true);
    if (enabled.ok) {
      expect(enabled.state.profile.systemModeEnabled).toBe(true);
    }
  });

  it('3. Queues multiple simultaneous System events in FIFO order, deduplicates IDs, and supports skip / skip-all', () => {
    const ev1: SystemOverlayEvent = {
      id: 'q1',
      kind: 'quest_complete',
      codeTag: 'QUEST // CLEARED',
      title: 'Quest 1',
      message: 'Done',
      accentTone: 'success',
      soundType: 'quest',
    };
    const ev2: SystemOverlayEvent = {
      id: 'lv2',
      kind: 'level_up',
      codeTag: 'LEVEL // ASCENSION',
      title: 'Lv.2',
      message: 'Up',
      accentTone: 'primary',
      soundType: 'levelUp',
    };
    const ev3: SystemOverlayEvent = {
      id: 'rk1',
      kind: 'rank_up',
      codeTag: 'RANK // PROMOTION',
      title: 'Rank D',
      message: 'Promoted',
      accentTone: 'warning',
      soundType: 'rankUp',
    };

    let q = enqueueSystemEvents([], [ev1, ev2, ev1, ev3]);
    expect(q.map((e) => e.id)).toEqual(['q1', 'lv2', 'rk1']);

    q = dismissFirstSystemEvent(q);
    expect(q.map((e) => e.id)).toEqual(['lv2', 'rk1']);

    q = clearAllSystemEvents();
    expect(q).toEqual([]);
  });

  it('4. Respects Rest Days and fires deadline warning only when System Mode is enabled and quests remain after 20:00', () => {
    expect(
      shouldTriggerDeadlineWarning({
        systemModeEnabled: false,
        isRestDay: false,
        unfinishedDailyCount: 2,
        hourOfDay: 21,
        alreadyWarnedToday: false,
      })
    ).toBe(false);

    expect(
      shouldTriggerDeadlineWarning({
        systemModeEnabled: true,
        isRestDay: true,
        unfinishedDailyCount: 2,
        hourOfDay: 21,
        alreadyWarnedToday: false,
      })
    ).toBe(false);

    expect(
      shouldTriggerDeadlineWarning({
        systemModeEnabled: true,
        isRestDay: false,
        unfinishedDailyCount: 0,
        hourOfDay: 21,
        alreadyWarnedToday: false,
      })
    ).toBe(false);

    expect(
      shouldTriggerDeadlineWarning({
        systemModeEnabled: true,
        isRestDay: false,
        unfinishedDailyCount: 2,
        hourOfDay: 19,
        alreadyWarnedToday: false,
      })
    ).toBe(false);

    expect(
      shouldTriggerDeadlineWarning({
        systemModeEnabled: true,
        isRestDay: false,
        unfinishedDailyCount: 2,
        hourOfDay: 20,
        alreadyWarnedToday: false,
      })
    ).toBe(true);

    expect(
      shouldTriggerDeadlineWarning({
        systemModeEnabled: true,
        isRestDay: false,
        unfinishedDailyCount: 2,
        hourOfDay: 22,
        alreadyWarnedToday: true,
      })
    ).toBe(false);
  });

  it('5. Generates rest-friendly timed Emergency Quests with accurate countdown and zero penalty on expiry', () => {
    const startMs = 1_700_000_000_000;
    const restQuest = createEmergencyQuest(true, startMs, 0);
    expect(restQuest.isRestFriendly).toBe(true);
    expect(getEmergencyRemainingSec(restQuest, startMs)).toBe(restQuest.durationSec);
    expect(getEmergencyRemainingSec(restQuest, startMs + 60_000)).toBe(restQuest.durationSec - 60);
    expect(isEmergencyExpired(restQuest, startMs + restQuest.durationSec * 1000 - 1)).toBe(false);
    expect(isEmergencyExpired(restQuest, startMs + restQuest.durationSec * 1000)).toBe(true);
    expect(formatCountdownMMSS(305)).toBe('05:05');
    expect(formatCountdownMMSS(0)).toBe('00:00');
  });

  it('6. Keeps System Mode strictly original and reserves Android full-screen intent exclusively for Alarm', () => {
    const files = [
      'src/features/systemMode/SystemEventModal.tsx',
      'src/features/systemMode/SystemStatusModal.tsx',
      'src/core/engine/systemModeEngine.ts',
      'src/l10n/translations.ts',
    ];
    const forbiddenFranchiseRe = /solo\s*leveling|sung\s*jin-?woo|arise\b|shadow\s*monarch/i;
    for (const rel of files) {
      const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      expect(forbiddenFranchiseRe.test(content), `Originality violation in ${rel}`).toBe(false);
    }

    // Full-screen intent in AndroidManifest remains solely on AwakenedAlarmActivity
    const manifest = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/AndroidManifest.xml'),
      'utf8'
    );
    expect((manifest.match(/showOnLockScreen="true"/g) ?? []).length).toBe(1);
  });
});
