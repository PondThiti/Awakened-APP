import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import xpConfigJson from '../assets/config/xp_config.json';
import {
  STAT_MAX,
  STAT_RANK_TABLE,
  clampPlayerStats,
  clampStatValue,
  getStatRankProgress,
  incrementStatValue,
} from '../src/core/engine/statRankEngine';
import { visibleRanks } from '../src/core/engine/rankEngine';
import { migrateAwakenedDatabaseState } from '../src/data/migrations';
import { validateAndNormalizeBackupJson } from '../src/core/utils/backupSecurity';
import type { UserProfile } from '../src/core/engine/types';

const rootDir = path.resolve(__dirname, '..');

const BASE_PROFILE: UserProfile = {
  id: 1,
  displayName: 'Hunter',
  totalXp: 0,
  waterGoalMl: 2000,
  weeklyGoalDays: 5,
  weekStartDay: 1,
  longestStreak: 0,
  freezeTokens: 2,
  lastFreezeGrantWeek: '2026-W50',
  availableMinutesPerDay: 30,
  restModeToday: null,
  dailyQuestSwapUsedDay: null,
  dashboardCardsOrder: ['quests'],
  hiddenDashboardCards: [],
  language: 'th',
  theme: 'dark',
  soundEnabled: true,
  reduceEffects: false,
  appLockPin: null,
  createdAt: 1,
};

describe('Phase 4: Independent Stat Ranges & Stat Ranks (E..S+, hard cap 999)', () => {
  it('loads the exact stat rank table and 999 hard cap from assets/config/xp_config.json', () => {
    expect(xpConfigJson.stat_cap).toBe(999);
    expect(STAT_MAX).toBe(999);
    expect(STAT_RANK_TABLE.map((r) => [r.id, r.min, r.max])).toEqual([
      ['E', 0, 150],
      ['D', 151, 300],
      ['C', 301, 450],
      ['B', 451, 600],
      ['A', 601, 750],
      ['S', 751, 899],
      ['S+', 900, 999],
    ]);
  });

  it('classifies exact rank boundaries: 0, 150/151, 300/301, 450/451, 600/601, 750/751, 899/900, 999/1000', () => {
    expect(getStatRankProgress(0)).toMatchObject({ rank: 'E', value: 0, nextRank: 'D', nextThreshold: 151, isCapped: false });
    expect(getStatRankProgress(150)).toMatchObject({ rank: 'E', value: 150, nextRank: 'D', nextThreshold: 151, isCapped: false });
    expect(getStatRankProgress(151)).toMatchObject({ rank: 'D', value: 151, nextRank: 'C', nextThreshold: 301, isCapped: false });
    expect(getStatRankProgress(300)).toMatchObject({ rank: 'D', value: 300, nextRank: 'C', nextThreshold: 301 });
    expect(getStatRankProgress(301)).toMatchObject({ rank: 'C', value: 301, nextRank: 'B', nextThreshold: 451 });
    expect(getStatRankProgress(450)).toMatchObject({ rank: 'C', value: 450, nextRank: 'B', nextThreshold: 451 });
    expect(getStatRankProgress(451)).toMatchObject({ rank: 'B', value: 451, nextRank: 'A', nextThreshold: 601 });
    expect(getStatRankProgress(600)).toMatchObject({ rank: 'B', value: 600, nextRank: 'A', nextThreshold: 601 });
    expect(getStatRankProgress(601)).toMatchObject({ rank: 'A', value: 601, nextRank: 'S', nextThreshold: 751 });
    expect(getStatRankProgress(750)).toMatchObject({ rank: 'A', value: 750, nextRank: 'S', nextThreshold: 751 });
    expect(getStatRankProgress(751)).toMatchObject({ rank: 'S', value: 751, nextRank: 'S+', nextThreshold: 900 });
    expect(getStatRankProgress(899)).toMatchObject({ rank: 'S', value: 899, nextRank: 'S+', nextThreshold: 900, isCapped: false });
    expect(getStatRankProgress(900)).toMatchObject({ rank: 'S+', value: 900, nextRank: null, nextThreshold: 999, isCapped: false });
    expect(getStatRankProgress(999)).toMatchObject({ rank: 'S+', value: 999, nextRank: null, nextThreshold: 999, isCapped: true, progress: 1 });
    expect(getStatRankProgress(1000)).toMatchObject({ rank: 'S+', value: 999, nextRank: null, nextThreshold: 999, isCapped: true, progress: 1 });
    expect(getStatRankProgress(-12)).toMatchObject({ rank: 'E', value: 0, nextRank: 'D', nextThreshold: 151 });
  });

  it('clamps stats at 999 and never lowers existing values below the cap', () => {
    expect(clampStatValue(150)).toBe(150);
    expect(clampStatValue(899)).toBe(899);
    expect(clampStatValue(999)).toBe(999);
    expect(clampStatValue(1000)).toBe(999);
    expect(clampStatValue(2500)).toBe(999);

    expect(incrementStatValue(150, 1)).toBe(151);
    expect(incrementStatValue(899, 1)).toBe(900);
    expect(incrementStatValue(999, 1)).toBe(999);
    expect(incrementStatValue(998, 5)).toBe(999);
    expect(incrementStatValue(120, 1)).toBe(121);

    const clamped = clampPlayerStats({ STR: 120, VIT: 899, INT: 999, WIL: 1250 });
    expect(clamped).toEqual({ STR: 120, VIT: 899, INT: 999, WIL: 999 });

    // Migration clamps >999 to 999 without lowering any valid stat <=999
    const defaultState = {
      schemaVersion: 2,
      profile: BASE_PROFILE,
      playerStats: { STR: 10, VIT: 10, INT: 10, WIL: 10 },
    };
    const migrated = migrateAwakenedDatabaseState(
      {
        schemaVersion: 2,
        profile: BASE_PROFILE,
        playerStats: { STR: 140, VIT: 520, INT: 999, WIL: 1400 },
      },
      defaultState,
      BASE_PROFILE
    );
    expect(migrated.state.playerStats).toEqual({ STR: 140, VIT: 520, INT: 999, WIL: 999 });

    // Backup import also clamps safely at 999
    const backupRes = validateAndNormalizeBackupJson(
      JSON.stringify({
        profile: BASE_PROFILE,
        playerStats: { STR: 200, VIT: 751, INT: 900, WIL: 1500 },
      }),
      defaultState,
      BASE_PROFILE
    );
    expect(backupRes.ok).toBe(true);
    if (backupRes.ok) {
      expect(backupRes.state.playerStats).toEqual({ STR: 200, VIT: 751, INT: 900, WIL: 999 });
    }
  });

  it('removes legacy 100-cap in repository.tsx and keeps player ranks (E..SS, hidden M) untouched', () => {
    const repoSrc = fs.readFileSync(path.join(rootDir, 'src/data/repository.tsx'), 'utf8');
    expect(repoSrc).not.toContain('Math.min(100, (nextStats[sk]');
    expect(repoSrc).toContain('incrementStatValue');
    expect(repoSrc).toContain('clampPlayerStats');

    // Player rank system still shows E..SS only when Monarch is not unlocked
    expect(visibleRanks(1, false).map((r) => r.id)).toEqual(['E', 'D', 'C', 'B', 'A', 'S', 'SS']);
    expect(visibleRanks(225, true).map((r) => r.id)).toEqual(['E', 'D', 'C', 'B', 'A', 'S', 'SS', 'M']);
  });
});
