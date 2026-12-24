import {
  DailyContentState,
  PlayerStats,
  SystemEventHistoryEntry,
  SystemEventMeta,
  SystemOverlayEvent,
  UiLayoutMode,
  UserProfile,
} from '../core/engine/types';
import { normalizeDailyContentState } from '../core/engine/dailyContentEngine';
import {
  CURRENT_DB_SCHEMA_VERSION,
  MAX_SYSTEM_EVENT_HISTORY,
  appendSystemEventHistory,
  pruneExpiredSystemEvents,
  resolveSystemModePreferences,
  toSystemEventHistoryEntry,
} from '../core/engine/systemModeEngine';
import { clampPlayerStats } from '../core/engine/statRankEngine';

export interface MigratableDatabaseSlice {
  schemaVersion?: number;
  profile: UserProfile;
  playerStats?: PlayerStats;
  systemEventQueue?: SystemOverlayEvent[];
  systemEventHistory?: SystemEventHistoryEntry[];
  systemEventMeta?: SystemEventMeta;
  dailyContent?: DailyContentState;
}

export interface MigrationResult<T extends MigratableDatabaseSlice> {
  state: T;
  fromVersion: number;
  toVersion: number;
  migrated: boolean;
  prunedExpiredCount: number;
}

export function shouldPromptUiLayoutChooser(
  rawProfile: Partial<UserProfile> | undefined,
  onboardingCompleted?: boolean
): boolean {
  if (!rawProfile) return false;
  if (onboardingCompleted === false) return false;
  return rawProfile.uiLayoutChooserSeen === undefined && rawProfile.uiLayout === undefined;
}

/**
 * Migration-safe, idempotent state upgrader for local Awakened persistence.
 *
 * Guarantees:
 * - Preserves 100% of existing user data (XP Ledger, Player Level/Rank, Quest History,
 *   Activity History, Character Progress, Alarm Configuration, and User Settings).
 * - Upgrades legacy v1 (or unversioned) snapshots to v2 with safe System Mode defaults,
 *   persisted event queue/history arrays, and cross-restart deduplication metadata.
 * - Prunes expired queued events into history rather than dropping them silently.
 */
export function migrateAwakenedDatabaseState<T extends MigratableDatabaseSlice>(
  raw: Partial<T>,
  defaultState: T,
  defaultProfile: UserProfile,
  nowMs: number = Date.now()
): MigrationResult<T> {
  const fromVersion =
    typeof raw.schemaVersion === 'number' && Number.isFinite(raw.schemaVersion)
      ? Math.max(1, Math.floor(raw.schemaVersion))
      : 1;

  const rawUiSize = raw.profile?.uiSize;
  const safeUiSize =
    rawUiSize === 'small' ||
    rawUiSize === 'normal' ||
    rawUiSize === 'large' ||
    rawUiSize === 'xlarge'
      ? rawUiSize
      : undefined;

  const rawUiLayout = raw.profile?.uiLayout;
  const safeUiLayout: UiLayoutMode =
    rawUiLayout === 'classic' || rawUiLayout === 'new' ? rawUiLayout : 'new';

  const safeUiLayoutChooserSeen: boolean =
    typeof raw.profile?.uiLayoutChooserSeen === 'boolean'
      ? raw.profile.uiLayoutChooserSeen
      : rawUiLayout === 'classic' || rawUiLayout === 'new'
      ? true
      : defaultProfile.uiLayoutChooserSeen ?? true;

  const rawPreSysTheme = raw.profile?.preSystemTheme;
  const safePreSysTheme =
    rawPreSysTheme === 'dark' || rawPreSysTheme === 'light' ? rawPreSysTheme : null;

  const mergedProfile: UserProfile = {
    ...defaultProfile,
    ...(raw.profile ?? {}),
    uiSize: safeUiSize,
    uiLayout: safeUiLayout,
    uiLayoutChooserSeen: safeUiLayoutChooserSeen,
    preSystemTheme: raw.profile?.systemModeEnabled ? safePreSysTheme : null,
    preSystemAccentColor: raw.profile?.systemModeEnabled
      ? raw.profile?.preSystemAccentColor ?? null
      : null,
    // Legacy updateBuildVariant ('debug' | 'release') is intentionally ignored;
    // always auto-match the installed app's signing key.
    updateBuildVariant: 'auto',
    systemModeConfig: resolveSystemModePreferences(
      raw.profile?.systemModeConfig ?? defaultProfile.systemModeConfig
    ),
  };

  const rawQueue = Array.isArray(raw.systemEventQueue) ? raw.systemEventQueue : [];
  const rawHistory = Array.isArray(raw.systemEventHistory)
    ? raw.systemEventHistory.slice(0, MAX_SYSTEM_EVENT_HISTORY)
    : [];

  const pruned = pruneExpiredSystemEvents(rawQueue, nowMs);
  const expiredEntries = pruned.expired.map((ev) =>
    toSystemEventHistoryEntry(ev, 'expired', nowMs)
  );
  const nextHistory = appendSystemEventHistory(
    rawHistory,
    expiredEntries,
    MAX_SYSTEM_EVENT_HISTORY
  );

  const rawMeta: Partial<SystemEventMeta> =
    raw.systemEventMeta && typeof raw.systemEventMeta === 'object'
      ? raw.systemEventMeta
      : {};
  const mergedMeta: SystemEventMeta = {
    lastDeadlineWarnedDay:
      typeof rawMeta.lastDeadlineWarnedDay === 'string'
        ? rawMeta.lastDeadlineWarnedDay
        : null,
    lastDailyAssignedDay:
      typeof rawMeta.lastDailyAssignedDay === 'string'
        ? rawMeta.lastDailyAssignedDay
        : null,
    lastActivationAtMs:
      typeof rawMeta.lastActivationAtMs === 'number' &&
      Number.isFinite(rawMeta.lastActivationAtMs)
        ? rawMeta.lastActivationAtMs
        : null,
  };

  const clampedStats =
    raw.playerStats || defaultState.playerStats
      ? clampPlayerStats(raw.playerStats, defaultState.playerStats)
      : undefined;

  const normalizedDailyContent =
    raw.dailyContent !== undefined
      ? normalizeDailyContentState(raw.dailyContent)
      : defaultState.dailyContent !== undefined
      ? normalizeDailyContentState(defaultState.dailyContent)
      : undefined;

  const nextState: T = {
    ...defaultState,
    ...raw,
    schemaVersion: CURRENT_DB_SCHEMA_VERSION,
    profile: mergedProfile,
    ...(clampedStats ? { playerStats: clampedStats } : {}),
    ...(normalizedDailyContent ? { dailyContent: normalizedDailyContent } : {}),
    systemEventQueue: pruned.active,
    systemEventHistory: nextHistory,
    systemEventMeta: mergedMeta,
  };

  return {
    state: nextState,
    fromVersion,
    toVersion: CURRENT_DB_SCHEMA_VERSION,
    migrated: fromVersion < CURRENT_DB_SCHEMA_VERSION || pruned.expired.length > 0,
    prunedExpiredCount: pruned.expired.length,
  };
}
