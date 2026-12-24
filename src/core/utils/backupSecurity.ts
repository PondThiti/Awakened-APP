import { CharacterId, PlayerStats, UserProfile } from '../engine/types';
import { resolveSystemModePreferences } from '../engine/systemModeEngine';
import { clampPlayerStats } from '../engine/statRankEngine';
import { normalizeDailyContentState } from '../engine/dailyContentEngine';

const VALID_CHARACTER_IDS: ReadonlySet<string> = new Set<CharacterId>([
  'inky',
  'mochi',
  'sprout',
  'nyx',
  'volt',
  'ember',
]);

const ARRAY_KEYS = [
  'activities',
  'xpEvents',
  'milestoneQuests',
  'personalQuestTemplates',
  'trainingPlan',
  'journals',
  'moods',
  'achievementsUnlocked',
  'visitedTabs',
  'customFoods',
  'systemEventQueue',
  'systemEventHistory',
] as const;

const RECORD_KEYS = [
  'dailyQuestsByDay',
  'manualDailyQuestDoneByDay',
  'weeklyQuestsByWeek',
  'personalQuestDoneByDay',
  'metricCounters',
  'streakLogs',
] as const;

const NON_NEGATIVE_PROFILE_NUMBERS = [
  'totalXp',
  'waterGoalMl',
  'weeklyGoalDays',
  'longestStreak',
  'freezeTokens',
  'availableMinutesPerDay',
  'dailyCalorieTarget',
] as const;

const PROFILE_STRING_ARRAY_KEYS = [
  'dashboardCardsOrder',
  'hiddenDashboardCards',
  'featuredBadgeIds',
] as const;

const PROFILE_OBJECT_KEYS = [
  'notifications',
  'alarm',
  'inactivitySettings',
  'activeComebackQuest',
  'systemModeConfig',
] as const;

const ROOT_OBJECT_KEYS = ['onboarding', 'playerStats', 'systemEventMeta', 'dailyContent'] as const;

const STAT_KEYS = ['STR', 'VIT', 'INT', 'WIL'] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Strips sensitive App Lock credentials & lockout counters before exporting a backup.
 */
export function sanitizeBackupProfile(profile: UserProfile): UserProfile {
  return {
    ...profile,
    appLockPin: null,
    appLockPinHash: null,
    appLockSalt: null,
    appLockRecoveryCode: null,
    appLockFailedAttempts: 0,
    appLockLockedUntilMs: null,
  };
}

export function sanitizeBackupState<T extends { profile: UserProfile }>(state: T): T {
  return {
    ...state,
    profile: sanitizeBackupProfile(state.profile),
  };
}

export function validateAndNormalizeBackupJson<T extends { profile: UserProfile }>(
  jsonStr: string,
  defaultState: T,
  defaultProfile: UserProfile
): { ok: true; state: T } | { ok: false; message: string } {
  try {
    if (typeof jsonStr !== 'string' || !jsonStr.trim()) {
      return { ok: false, message: 'Invalid backup format: empty input' };
    }

    const parsed: unknown = JSON.parse(jsonStr);
    if (!isPlainObject(parsed)) {
      return { ok: false, message: 'Invalid backup format: root must be an object' };
    }

    const rawData: unknown = parsed.data !== undefined ? parsed.data : parsed;
    if (!isPlainObject(rawData)) {
      return { ok: false, message: 'Invalid backup format: data must be an object' };
    }

    const rawProfile = rawData.profile;
    if (!isPlainObject(rawProfile)) {
      return { ok: false, message: 'Invalid backup format: missing profile' };
    }

    if (
      typeof rawProfile.totalXp !== 'number' ||
      !Number.isFinite(rawProfile.totalXp) ||
      rawProfile.totalXp < 0
    ) {
      return {
        ok: false,
        message: 'Invalid backup format: totalXp must be a non-negative finite number',
      };
    }

    for (const key of NON_NEGATIVE_PROFILE_NUMBERS) {
      const val = rawProfile[key];
      if (val !== undefined && (typeof val !== 'number' || !Number.isFinite(val) || val < 0)) {
        return {
          ok: false,
          message: `Invalid backup format: profile.${key} must be a non-negative finite number`,
        };
      }
    }

    for (const key of ARRAY_KEYS) {
      const val = rawData[key];
      if (val !== undefined && !Array.isArray(val)) {
        return {
          ok: false,
          message: `Invalid backup format: ${key} must be an array`,
        };
      }
    }

    for (const key of RECORD_KEYS) {
      const val = rawData[key];
      if (val !== undefined && !isPlainObject(val)) {
        return {
          ok: false,
          message: `Invalid backup format: ${key} must be an object`,
        };
      }
    }

    for (const key of ROOT_OBJECT_KEYS) {
      const val = rawData[key];
      if (val !== undefined && !isPlainObject(val)) {
        return {
          ok: false,
          message: `Invalid backup format: ${key} must be an object`,
        };
      }
    }

    if (isPlainObject(rawData.playerStats)) {
      for (const statKey of STAT_KEYS) {
        const statVal = rawData.playerStats[statKey];
        if (
          statVal !== undefined &&
          (typeof statVal !== 'number' || !Number.isFinite(statVal) || statVal < 0)
        ) {
          return {
            ok: false,
            message: `Invalid backup format: playerStats.${statKey} must be a non-negative finite number`,
          };
        }
      }
    }

    if (rawProfile.displayName !== undefined && typeof rawProfile.displayName !== 'string') {
      return {
        ok: false,
        message: 'Invalid backup format: profile.displayName must be a string',
      };
    }

    if (rawProfile.weekStartDay !== undefined) {
      const w = rawProfile.weekStartDay;
      if (typeof w !== 'number' || !Number.isInteger(w) || w < 1 || w > 7) {
        return {
          ok: false,
          message: 'Invalid backup format: profile.weekStartDay must be an integer between 1 and 7',
        };
      }
    }

    for (const key of PROFILE_STRING_ARRAY_KEYS) {
      const val = rawProfile[key];
      if (
        val !== undefined &&
        (!Array.isArray(val) || val.some((item) => typeof item !== 'string'))
      ) {
        return {
          ok: false,
          message: `Invalid backup format: profile.${key} must be an array of strings`,
        };
      }
    }

    for (const key of PROFILE_OBJECT_KEYS) {
      const val = rawProfile[key];
      if (val !== undefined && val !== null && !isPlainObject(val)) {
        return {
          ok: false,
          message: `Invalid backup format: profile.${key} must be an object`,
        };
      }
    }

    if (rawProfile.notifications === null) {
      return {
        ok: false,
        message: 'Invalid backup format: profile.notifications must be an object',
      };
    }

    const mergedProfile: UserProfile = {
      ...defaultProfile,
      ...(rawProfile as Partial<UserProfile>),
      notifications:
        defaultProfile.notifications || isPlainObject(rawProfile.notifications)
          ? {
              ...(defaultProfile.notifications ?? {}),
              ...(isPlainObject(rawProfile.notifications) ? rawProfile.notifications : {}),
            } as UserProfile['notifications']
          : undefined,
      alarm:
        defaultProfile.alarm || isPlainObject(rawProfile.alarm)
          ? {
              ...(defaultProfile.alarm ?? {}),
              ...(isPlainObject(rawProfile.alarm) ? rawProfile.alarm : {}),
            } as UserProfile['alarm']
          : undefined,
      language:
        rawProfile.language === 'th' || rawProfile.language === 'en'
          ? rawProfile.language
          : defaultProfile.language,
      theme:
        rawProfile.theme === 'light' || rawProfile.theme === 'dark'
          ? rawProfile.theme
          : defaultProfile.theme,
      uiLayout:
        rawProfile.uiLayout === 'classic' || rawProfile.uiLayout === 'new'
          ? rawProfile.uiLayout
          : defaultProfile.uiLayout ?? 'new',
      uiLayoutChooserSeen: true,
      characterId:
        typeof rawProfile.characterId === 'string' &&
        VALID_CHARACTER_IDS.has(rawProfile.characterId)
          ? (rawProfile.characterId as CharacterId)
          : defaultProfile.characterId ?? 'inky',
      systemModeEnabled:
        typeof rawProfile.systemModeEnabled === 'boolean'
          ? rawProfile.systemModeEnabled
          : Boolean(defaultProfile.systemModeEnabled ?? false),
      systemModeConfig: resolveSystemModePreferences(
        isPlainObject(rawProfile.systemModeConfig)
          ? (rawProfile.systemModeConfig as UserProfile['systemModeConfig'])
          : defaultProfile.systemModeConfig
      ),
      autoCheckUpdates:
        typeof rawProfile.autoCheckUpdates === 'boolean'
          ? rawProfile.autoCheckUpdates
          : defaultProfile.autoCheckUpdates !== false,
      // Legacy updateBuildVariant ('debug' | 'release') from <= 0.11.1 is ignored safely;
      // the updater always auto-matches the installed app's signing key.
      updateBuildVariant: 'auto',
      lastUpdateCheckAtMs:
        typeof rawProfile.lastUpdateCheckAtMs === 'number' &&
        Number.isFinite(rawProfile.lastUpdateCheckAtMs) &&
        rawProfile.lastUpdateCheckAtMs > 0
          ? rawProfile.lastUpdateCheckAtMs
          : null,
      dismissedUpdateVersion:
        typeof rawProfile.dismissedUpdateVersion === 'string'
          ? rawProfile.dismissedUpdateVersion
          : null,
      // Never allow an untrusted backup to inject or overwrite local PIN/recovery secrets
      appLockPin: null,
      appLockPinHash: null,
      appLockSalt: null,
      appLockRecoveryCode: null,
      appLockFailedAttempts: 0,
      appLockLockedUntilMs: null,
    };

    const defaultRecord = defaultState as Record<string, unknown>;
    const nextState: T = {
      ...defaultState,
      ...(rawData as Partial<T>),
      ...(isPlainObject(defaultRecord.onboarding) && isPlainObject(rawData.onboarding)
        ? { onboarding: { ...defaultRecord.onboarding, ...rawData.onboarding } }
        : {}),
      ...(isPlainObject(defaultRecord.playerStats) && isPlainObject(rawData.playerStats)
        ? {
            playerStats: clampPlayerStats(
              rawData.playerStats as Partial<PlayerStats>,
              defaultRecord.playerStats as unknown as PlayerStats
            ),
          }
        : {}),
      ...(isPlainObject(defaultRecord.systemEventMeta) && isPlainObject(rawData.systemEventMeta)
        ? { systemEventMeta: { ...defaultRecord.systemEventMeta, ...rawData.systemEventMeta } }
        : {}),
      ...(isPlainObject(rawData.dailyContent)
        ? { dailyContent: normalizeDailyContentState(rawData.dailyContent) }
        : {}),
      profile: mergedProfile,
    };

    return { ok: true, state: nextState };
  } catch (e) {
    return { ok: false, message: (e as Error).message || 'JSON parse error' };
  }
}
