import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_IDS,
  auditSystemHudContrast,
  auditThemeContrast,
  getSystemModeAppTheme,
  getTheme,
} from '../src/app/theme';
import {
  ACTIVATION_DEDUPE_KEY,
  ACTIVATION_DEDUPE_WINDOW_MS,
  CURRENT_DB_SCHEMA_VERSION,
  DEFAULT_SYSTEM_MODE_PREFERENCES,
  MAX_SYSTEM_EVENT_HISTORY,
  applySystemModeThemeTransition,
  clearAllSystemEvents,
  computeDerivedSystemVitals,
  createEmergencyQuest,
  createSystemActivationEvent,
  dismissFirstSystemEvent,
  enqueueSystemEvents,
  formatCountdownMMSS,
  getEmergencyRemainingSec,
  ingestSystemEvents,
  isEmergencyExpired,
  isWithinQuietHours,
  markSystemHistoryRead,
  pruneExpiredSystemEvents,
  resolveEffectiveSystemDisplay,
  resolveHeadSystemEvent,
  resolveSystemEventSound,
  resolveSystemModePreferences,
  shouldDeferSystemOverlayForAlarm,
  shouldEmitActivationEvent,
  shouldTriggerDeadlineWarning,
  skipAllSystemEventsWithHistory,
} from '../src/core/engine/systemModeEngine';
import { migrateAwakenedDatabaseState } from '../src/data/migrations';
import { getRankForLevel } from '../src/core/engine/rankEngine';
import { AwakenedCentralScheduler } from '../src/services/scheduler';
import { validateAndNormalizeBackupJson } from '../src/core/utils/backupSecurity';
import { t } from '../src/l10n/translations';
import type { SystemEventHistoryEntry, SystemOverlayEvent, UserProfile } from '../src/core/engine/types';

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

  it('7. System Activation Popup (4.1): creates SYSTEM INITIALIZED event with Rank & Level and blocks duplicate activations', () => {
    const now = 1_700_000_100_000;
    const rank = getRankForLevel(14).currentRank;
    const smEn = t('en').systemMode;
    const smTh = t('th').systemMode;

    expect(smEn.activatedTag).toBe('SYSTEM INITIALIZED');
    expect(smEn.activatedTitle).toBe('SYSTEM INITIALIZED');
    expect(smTh.activatedTag).toBe('SYSTEM INITIALIZED');
    expect(smTh.activatedTitle).toBe('SYSTEM INITIALIZED');

    const initEv = createSystemActivationEvent({
      level: 14,
      rank,
      lang: 'en',
      codeTag: smEn.activatedTag,
      title: smEn.activatedTitle,
      message: smEn.activatedMsg,
      nowMs: now,
    });
    expect(initEv.kind).toBe('system_init');
    expect(initEv.priority).toBe('critical');
    expect(initEv.dedupeKey).toBe(ACTIVATION_DEDUPE_KEY);
    expect(initEv.soundType).toBe('systemInit');
    expect(initEv.meta).toMatchObject({
      playerLevel: 14,
      rankId: rank.id,
      rankName: rank.name,
      rankTitle: rank.title_en,
    });

    // Only triggers on false -> true transition
    expect(
      shouldEmitActivationEvent({
        prevEnabled: false,
        nextEnabled: true,
        prefs: DEFAULT_SYSTEM_MODE_PREFERENCES,
        queue: [],
        lastActivationAtMs: null,
        nowMs: now,
      })
    ).toBe(true);

    // Already enabled -> never duplicates
    expect(
      shouldEmitActivationEvent({
        prevEnabled: true,
        nextEnabled: true,
        prefs: DEFAULT_SYSTEM_MODE_PREFERENCES,
        queue: [],
        lastActivationAtMs: null,
        nowMs: now,
      })
    ).toBe(false);

    // Already queued -> never duplicates
    expect(
      shouldEmitActivationEvent({
        prevEnabled: false,
        nextEnabled: true,
        prefs: DEFAULT_SYSTEM_MODE_PREFERENCES,
        queue: [initEv],
        lastActivationAtMs: null,
        nowMs: now + 5000,
      })
    ).toBe(false);

    // Rapid burst toggle within cooldown window -> blocked
    expect(
      shouldEmitActivationEvent({
        prevEnabled: false,
        nextEnabled: true,
        prefs: DEFAULT_SYSTEM_MODE_PREFERENCES,
        queue: [],
        lastActivationAtMs: now,
        nowMs: now + ACTIVATION_DEDUPE_WINDOW_MS - 100,
      })
    ).toBe(false);

    // Respects persisted user preference disabling activation popup
    expect(
      shouldEmitActivationEvent({
        prevEnabled: false,
        nextEnabled: true,
        prefs: resolveSystemModePreferences({ showActivationPopup: false }),
        queue: [],
        lastActivationAtMs: null,
        nowMs: now,
      })
    ).toBe(false);
  });

  it('8. Event Queue (4.2): enforces priority order, preserveHead, dedupeKey/cooldown, expiration pruning, and bounded history', () => {
    const now = 1_700_000_200_000;
    const lowEv: SystemOverlayEvent = {
      id: 'low1',
      kind: 'quest_new',
      priority: 'low',
      dedupeKey: 'daily:new:2026-12-20',
      createdAtMs: now,
      expiresAtMs: now + 60_000,
      codeTag: 'QUEST',
      title: 'Low',
      message: 'Low priority',
      accentTone: 'primary',
      soundType: 'quest',
    };
    const highEv: SystemOverlayEvent = {
      id: 'high1',
      kind: 'level_up',
      priority: 'high',
      createdAtMs: now + 1,
      expiresAtMs: now + 60_000,
      codeTag: 'LEVEL',
      title: 'High',
      message: 'High priority',
      accentTone: 'primary',
      soundType: 'levelUp',
    };
    const critEv: SystemOverlayEvent = {
      id: 'crit1',
      kind: 'penalty',
      priority: 'critical',
      createdAtMs: now + 2,
      expiresAtMs: now + 60_000,
      codeTag: 'PENALTY',
      title: 'Critical',
      message: 'Critical priority',
      accentTone: 'danger',
      soundType: 'penalty',
    };
    const expiredEv: SystemOverlayEvent = {
      id: 'exp1',
      kind: 'quest_deadline',
      priority: 'high',
      createdAtMs: now - 10_000,
      expiresAtMs: now - 1,
      codeTag: 'DEADLINE',
      title: 'Expired',
      message: 'Too late',
      accentTone: 'warning',
      soundType: 'warning',
    };

    // Priority ordering: critical > high > low, expired dropped & logged
    const ingested = ingestSystemEvents({
      queue: [],
      history: [],
      incoming: [lowEv, highEv, critEv, expiredEv],
      nowMs: now,
    });
    expect(ingested.queue.map((e) => e.id)).toEqual(['crit1', 'high1', 'low1']);
    expect(ingested.expired.map((e) => e.id)).toEqual(['exp1']);
    expect(ingested.history[0]).toMatchObject({ id: 'exp1', status: 'expired' });

    // preserveHead keeps currently viewed head stable while priority-sorting tail
    const headKept = enqueueSystemEvents(
      [lowEv],
      [highEv, critEv],
      { nowMs: now, preserveHead: true }
    );
    expect(headKept.map((e) => e.id)).toEqual(['low1', 'crit1', 'high1']);

    // Confirming head records 'confirmed' in history and blocks re-enqueueing identical dedupeKey
    const afterConfirm = resolveHeadSystemEvent(ingested.queue, ingested.history, 'confirmed', now + 500);
    expect(afterConfirm.resolved?.id).toBe('crit1');
    expect(afterConfirm.history[0]).toMatchObject({ id: 'crit1', status: 'confirmed', read: true });

    // Skip remaining records all skipped items cleanly
    const afterSkipAll = skipAllSystemEventsWithHistory(
      afterConfirm.queue,
      afterConfirm.history,
      now + 1000
    );
    expect(afterSkipAll.queue).toEqual([]);
    expect(afterSkipAll.history.some((h) => h.id === 'low1' && h.status === 'skipped')).toBe(true);

    // Date-scoped dedupeKey already in history is NOT re-queued on app restart
    const dupRetry = ingestSystemEvents({
      queue: [],
      history: afterSkipAll.history,
      incoming: [{ ...lowEv, id: 'low1_restart_retry' }],
      nowMs: now + 5000,
    });
    expect(dupRetry.queue).toEqual([]);

    // Expiration pruning on existing queue
    const pruned = pruneExpiredSystemEvents(ingested.queue, now + 60_001);
    expect(pruned.active).toEqual([]);
    expect(pruned.expired).toHaveLength(3);

    // Bounded history cap & mark-read
    const manyHistory: SystemEventHistoryEntry[] = Array.from({ length: MAX_SYSTEM_EVENT_HISTORY + 15 }, (_, i) => ({
      id: `h_${i}`,
      kind: 'quest_complete',
      priority: 'normal',
      codeTag: 'QUEST',
      title: `T${i}`,
      message: `M${i}`,
      accentTone: 'success',
      soundType: 'quest',
      createdAtMs: now + i,
      resolvedAtMs: now + i,
      status: 'suppressed_preference',
      read: false,
    }));
    const capped = ingestSystemEvents({
      queue: [],
      history: manyHistory,
      incoming: [expiredEv],
      nowMs: now,
    });
    expect(capped.history.length).toBeLessThanOrEqual(MAX_SYSTEM_EVENT_HISTORY);
    const readAll = markSystemHistoryRead(capped.history);
    expect(readAll.every((h) => h.read)).toBe(true);
  });

  it('9. Display preferences, Quiet Hours, Sound Mapping & Reduced Motion work independently and accurately', () => {
    // Overnight quiet hours: 22:00 -> 07:00
    const overnight = { enabled: true, startTime: '22:00', endTime: '07:00', allowCritical: true };
    expect(isWithinQuietHours(overnight, new Date(2026, 11, 20, 23, 30, 0))).toBe(true);
    expect(isWithinQuietHours(overnight, new Date(2026, 11, 20, 6, 59, 0))).toBe(true);
    expect(isWithinQuietHours(overnight, new Date(2026, 11, 20, 7, 0, 0))).toBe(false);
    expect(isWithinQuietHours(overnight, new Date(2026, 11, 20, 14, 0, 0))).toBe(false);

    // Daytime quiet hours: 13:00 -> 15:00
    const daytime = { enabled: true, startTime: '13:00', endTime: '15:00', allowCritical: false };
    expect(isWithinQuietHours(daytime, new Date(2026, 11, 20, 13, 45, 0))).toBe(true);
    expect(isWithinQuietHours(daytime, new Date(2026, 11, 20, 15, 0, 0))).toBe(false);

    const quietNow = new Date(2026, 11, 20, 23, 15, 0).getTime();
    const customPrefs = resolveSystemModePreferences({
      enabledKinds: {
        ...DEFAULT_SYSTEM_MODE_PREFERENCES.enabledKinds,
        quest_new: false,
      },
      soundMapping: {
        level_up: 'none',
        quest_complete: 'rankUp',
      },
      quietHours: overnight,
    });

    const res = ingestSystemEvents({
      queue: [],
      history: [],
      prefs: customPrefs,
      nowMs: quietNow,
      incoming: [
        {
          id: 'pref_off',
          kind: 'quest_new',
          codeTag: 'Q',
          title: 'Disabled',
          message: 'Pref off',
          accentTone: 'primary',
          soundType: 'quest',
        },
        {
          id: 'quiet_suppressed',
          kind: 'quest_complete',
          priority: 'normal',
          codeTag: 'QC',
          title: 'Quiet',
          message: 'Suppressed by quiet hours',
          accentTone: 'success',
          soundType: 'quest',
        },
        {
          id: 'crit_bypass',
          kind: 'system_init',
          priority: 'critical',
          codeTag: 'SYSTEM INITIALIZED',
          title: 'SYSTEM INITIALIZED',
          message: 'Allowed critical',
          accentTone: 'primary',
          soundType: 'systemInit',
        },
      ],
    });
    expect(res.queue.map((e) => e.id)).toEqual(['crit_bypass']);
    expect(res.suppressed.find((s) => s.id === 'pref_off')?.status).toBe('suppressed_preference');
    expect(res.suppressed.find((s) => s.id === 'quiet_suppressed')?.status).toBe(
      'suppressed_quiet_hours'
    );

    // Sound mapping override
    expect(resolveSystemEventSound({ kind: 'level_up', soundType: 'levelUp' }, customPrefs)).toBe(
      'none'
    );
    expect(resolveSystemEventSound({ kind: 'quest_complete', soundType: 'quest' }, customPrefs)).toBe(
      'rankUp'
    );

    // Independent sound vs haptics and reduced-motion enforcement
    expect(
      resolveEffectiveSystemDisplay({
        globalSoundEnabled: false,
        globalReduceEffects: false,
        prefs: { soundEnabled: true, hapticsEnabled: true, typewriterEnabled: true, animationEnabled: true },
      })
    ).toEqual({
      soundEnabled: false,
      hapticsEnabled: true,
      animationEnabled: true,
      typewriterEnabled: true,
      allowSkip: true,
    });

    expect(
      resolveEffectiveSystemDisplay({
        globalSoundEnabled: true,
        globalReduceEffects: true,
        prefs: { soundEnabled: true, hapticsEnabled: false, typewriterEnabled: true, animationEnabled: true },
      })
    ).toEqual({
      soundEnabled: true,
      hapticsEnabled: false,
      animationEnabled: false,
      typewriterEnabled: false,
      allowSkip: true,
    });
  });

  it('10. Alarm-conflict prevention defers System HUD overlays while alarm screen is active/ringing and wires native events', async () => {
    expect(shouldDeferSystemOverlayForAlarm({ alarmScreenVisible: true })).toBe(true);
    expect(shouldDeferSystemOverlayForAlarm({ alarmScreenVisible: false, alarmRinging: true })).toBe(true);
    expect(shouldDeferSystemOverlayForAlarm({ alarmScreenVisible: false, appLocked: true })).toBe(true);
    expect(shouldDeferSystemOverlayForAlarm({ alarmScreenVisible: false, alarmRinging: false, appLocked: false })).toBe(false);

    // Scheduler alarm state subscription broadcasts transitions cleanly
    const seen: boolean[] = [];
    const mockAdapter = {
      scheduleItem: async () => 'exact' as const,
      cancelItem: async () => true,
      cancelAll: async () => true,
      getScheduledIds: async () => [],
      dismissActiveAlarm: async () => true,
      snoozeActiveAlarm: async () => true,
      isAlarmScreenVisible: async () => false,
      getPermissionDiagnostics: async () => ({
        notificationsGranted: true,
        exactAlarmGranted: true,
        fullScreenIntentGranted: true,
        ignoringBatteryOptimizations: true,
        androidApiLevel: 34,
      }),
      requestNotificationPermission: async () => true,
      openNotificationSettings: () => {},
      openExactAlarmSettings: () => {},
      openFullScreenIntentSettings: () => {},
      openBatteryOptimizationSettings: () => {},
      testAlarmSound: () => {},
    };
    const sched = new AwakenedCentralScheduler(mockAdapter);
    const unsub = sched.subscribeAlarmState((evt) => {
      seen.push(Boolean(evt.active || evt.screenVisible));
    });
    sched.setAlarmScreenVisible(true);
    expect(await sched.isAlarmScreenVisible()).toBe(true);
    await sched.dismissAlarm();
    expect(await sched.isAlarmScreenVisible()).toBe(false);
    unsub();
    expect(seen).toEqual([true, false]);

    // Native Kotlin & AppShell integration check
    const nativeMod = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedNativeModule.kt'),
      'utf8'
    );
    const alarmAct = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedAlarmActivity.kt'),
      'utf8'
    );
    const appShell = fs.readFileSync(path.join(rootDir, 'src/app/AppShell.tsx'), 'utf8');
    expect(nativeMod).toContain('AwakenedAlarmStateChanged');
    expect(alarmAct).toContain('notifyAlarmStateChanged');
    expect(appShell).toContain('subscribeAlarmState');
    expect(appShell).toContain('shouldDeferSystemOverlayForAlarm');
  });

  it('11. Schema v1 -> v2 migration preserves all user data, adds System Mode defaults, and prunes expired events safely', () => {
    const now = 1_700_000_500_000;
    const defaultProfile: UserProfile = {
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
      systemModeConfig: DEFAULT_SYSTEM_MODE_PREFERENCES,
      soundEnabled: true,
      reduceEffects: false,
      appLockPin: null,
      createdAt: 1,
    };

    const legacyV1 = {
      profile: {
        ...defaultProfile,
        displayName: 'Veteran',
        totalXp: 4250,
        characterId: 'nyx' as const,
        alarm: { enabled: true, time: '06:30', days: [1, 2, 3, 4, 5] },
        systemModeEnabled: true,
        systemModeConfig: undefined,
      },
      activities: [{ id: 101, type: 'workout', value: 30 }],
      xpEvents: [{ id: 201, amount: 4250, sourceType: 'activity' }],
      systemEventQueue: [
        {
          id: 'stale_ev',
          kind: 'quest_deadline' as const,
          codeTag: 'ALERT',
          title: 'Stale',
          message: 'Expired',
          accentTone: 'warning' as const,
          soundType: 'warning' as const,
          expiresAtMs: now - 5000,
        },
        {
          id: 'fresh_ev',
          kind: 'level_up' as const,
          codeTag: 'LEVEL',
          title: 'Fresh',
          message: 'Still valid',
          accentTone: 'primary' as const,
          soundType: 'levelUp' as const,
          expiresAtMs: now + 60_000,
        },
      ],
    };

    const defaultState = {
      schemaVersion: CURRENT_DB_SCHEMA_VERSION,
      profile: defaultProfile,
      activities: [] as Array<{ id: number; type: string; value: number }>,
      xpEvents: [] as Array<{ id: number; amount: number; sourceType: string }>,
      systemEventQueue: [] as SystemOverlayEvent[],
      systemEventHistory: [] as SystemEventHistoryEntry[],
      systemEventMeta: { lastDeadlineWarnedDay: null, lastDailyAssignedDay: null, lastActivationAtMs: null },
    };

    const migrated = migrateAwakenedDatabaseState(legacyV1, defaultState, defaultProfile, now);
    expect(migrated.fromVersion).toBe(1);
    expect(migrated.toVersion).toBe(CURRENT_DB_SCHEMA_VERSION);
    expect(migrated.migrated).toBe(true);
    expect(migrated.prunedExpiredCount).toBe(1);

    // Core data 100% preserved
    expect(migrated.state.profile.totalXp).toBe(4250);
    expect(migrated.state.profile.displayName).toBe('Veteran');
    expect(migrated.state.profile.characterId).toBe('nyx');
    expect(migrated.state.profile.alarm).toEqual({ enabled: true, time: '06:30', days: [1, 2, 3, 4, 5] });
    expect(migrated.state.activities).toHaveLength(1);
    expect(migrated.state.xpEvents).toHaveLength(1);
    expect(migrated.state.profile.systemModeConfig?.showActivationPopup).toBe(true);
    expect(migrated.state.systemEventQueue?.map((e) => e.id)).toEqual(['fresh_ev']);
    expect(migrated.state.systemEventHistory?.[0]).toMatchObject({ id: 'stale_ev', status: 'expired' });

    // Idempotent second run
    const secondRun = migrateAwakenedDatabaseState(migrated.state, defaultState, defaultProfile, now);
    expect(secondRun.migrated).toBe(false);
    expect(secondRun.state.profile.totalXp).toBe(4250);
  });

  it('12. Full-app System Mode holographic theme passes 100% WCAG 2.1 AA contrast across all characters', () => {
    for (const charId of CHARACTER_IDS) {
      const sysTheme = getTheme('light', '#FF3366', charId, { systemMode: true });
      expect(sysTheme.isSystemTheme).toBe(true);
      expect(sysTheme.mode).toBe('dark');

      const appAudit = auditThemeContrast(sysTheme);
      for (const e of appAudit) {
        expect(
          e.pass,
          `SystemMode AppTheme (${charId}) "${e.pair}" ${e.ratio}:1 < ${e.required}:1`
        ).toBe(true);
      }

      const hudAudit = auditSystemHudContrast(sysTheme);
      for (const e of hudAudit) {
        expect(
          e.pass,
          `SystemMode HUD (${charId}) "${e.pair}" ${e.ratio}:1 < ${e.required}:1`
        ).toBe(true);
      }
    }
    expect(getSystemModeAppTheme('inky').isSystemTheme).toBe(true);
  });

  it('13. Snapshots previous theme & custom accent when System Mode turns ON and restores them exactly when turned OFF', () => {
    const profile: UserProfile = {
      id: 1,
      displayName: 'Player',
      totalXp: 500,
      waterGoalMl: 2000,
      weeklyGoalDays: 5,
      weekStartDay: 1,
      longestStreak: 3,
      freezeTokens: 2,
      lastFreezeGrantWeek: '2026-W50',
      availableMinutesPerDay: 30,
      restModeToday: null,
      dailyQuestSwapUsedDay: null,
      dashboardCardsOrder: ['quests'],
      hiddenDashboardCards: [],
      language: 'th',
      theme: 'light',
      customAccentColor: '#E11D48',
      systemModeEnabled: false,
      soundEnabled: true,
      reduceEffects: false,
      appLockPin: null,
      createdAt: 1,
    };

    const turnedOn = {
      ...profile,
      ...applySystemModeThemeTransition(profile, true),
    };
    expect(turnedOn.systemModeEnabled).toBe(true);
    expect(turnedOn.theme).toBe('dark');
    expect(turnedOn.preSystemTheme).toBe('light');
    expect(turnedOn.preSystemAccentColor).toBe('#E11D48');

    // Idempotent second ON does not clobber the snapshot
    const turnedOnAgain = {
      ...turnedOn,
      ...applySystemModeThemeTransition(turnedOn, true),
    };
    expect(turnedOnAgain.preSystemTheme).toBe('light');
    expect(turnedOnAgain.preSystemAccentColor).toBe('#E11D48');

    // Turning OFF restores exact previous theme and accent
    const turnedOff = {
      ...turnedOnAgain,
      ...applySystemModeThemeTransition(turnedOnAgain, false),
    };
    expect(turnedOff.systemModeEnabled).toBe(false);
    expect(turnedOff.theme).toBe('light');
    expect(turnedOff.customAccentColor).toBe('#E11D48');
    expect(turnedOff.preSystemTheme).toBeNull();
    expect(turnedOff.preSystemAccentColor).toBeNull();
  });

  it('14. Computes deterministic Beta HP/MP/Fatigue vitals strictly from real player metrics', () => {
    const rested = computeDerivedSystemVitals({
      level: 10,
      playerStats: { STR: 50, VIT: 60, INT: 40, WIL: 30 },
      waterMl: 2000,
      waterGoalMl: 2000,
      completedQuestsCount: 3,
      totalQuestsCount: 3,
      workoutMinToday: 0,
      focusMinToday: 50,
      dailyRepeatableXp: 120,
      isRestDay: true,
      penaltyShields: 2,
      hasMoodOrJournalToday: true,
    });
    expect(rested.isBetaDerived).toBe(true);
    expect(rested.maxHp).toBe(100 + 10 * 15 + 60 * 4);
    expect(rested.hp).toBe(rested.maxHp);
    expect(rested.maxMp).toBe(50 + 10 * 10 + 40 * 4 + 30 * 2);
    expect(rested.mp).toBe(rested.maxMp);
    expect(rested.fatigue).toBe(0);

    const intense = computeDerivedSystemVitals({
      level: 10,
      playerStats: { STR: 50, VIT: 60, INT: 40, WIL: 30 },
      waterMl: 0,
      waterGoalMl: 2000,
      completedQuestsCount: 0,
      totalQuestsCount: 3,
      workoutMinToday: 90,
      focusMinToday: 120,
      dailyRepeatableXp: 350,
      isRestDay: false,
      penaltyShields: 0,
      hasMoodOrJournalToday: false,
    });
    expect(intense.hpPct).toBe(15);
    expect(intense.fatigue).toBe(100);
  });
});
