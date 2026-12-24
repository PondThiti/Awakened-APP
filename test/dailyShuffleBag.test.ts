import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSeededRandom,
  drawNextDailyArticle,
  drawNextDailyPlan,
  drawNextFromBag,
  ensureDailyContentForDay,
  getAllArticles,
  getAllDailyPlans,
  getArticleCatalogIds,
  getDailyPlanCatalogIds,
  reconcileShuffleBag,
} from '../src/core/engine/dailyContentEngine';
import { getLocalDayKey } from '../src/core/utils/dateUtils';
import {
  sanitizeBackupState,
  validateAndNormalizeBackupJson,
} from '../src/core/utils/backupSecurity';
import { migrateAwakenedDatabaseState } from '../src/data/migrations';
import type { DailyContentState, UserProfile } from '../src/core/engine/types';

const rootDir = path.resolve(__dirname, '..');

const BASE_PROFILE: UserProfile = {
  id: 1,
  displayName: 'Hunter',
  totalXp: 350,
  waterGoalMl: 2000,
  weeklyGoalDays: 5,
  weekStartDay: 1,
  longestStreak: 3,
  freezeTokens: 1,
  lastFreezeGrantWeek: '2026-W51',
  availableMinutesPerDay: 30,
  restModeToday: null,
  dailyQuestSwapUsedDay: null,
  dashboardCardsOrder: ['quests', 'water', 'streak', 'stats', 'adaptive'],
  hiddenDashboardCards: [],
  language: 'th',
  theme: 'light',
  uiLayout: 'new',
  uiLayoutChooserSeen: true,
  soundEnabled: true,
  reduceEffects: false,
  appLockPin: null,
  createdAt: 1700000000000,
};

afterEach(() => {
  vi.useRealTimers();
});

describe('Phase 3: Daily Articles & Plans No-Repeat Shuffle Bags', () => {
  it('1. draws all 200 articles and 200 plans without repeats in separate bags, then rolls over without immediate repeat', () => {
    const rng = createSeededRandom(20261224);
    const articleIds = getArticleCatalogIds();
    const planIds = getDailyPlanCatalogIds();
    expect(articleIds.length).toBe(200);
    expect(planIds.length).toBe(200);

    let state: DailyContentState | undefined;
    const round1Articles: string[] = [];
    const round1Plans: string[] = [];

    // Draw all 200 articles while verifying the plan bag stays untouched after initial assignment
    const dayKey = '2026-12-24';
    const initial = ensureDailyContentForDay(undefined, dayKey, rng);
    state = initial.state;
    round1Articles.push(state.articles.currentId!);
    const initialPlanId = state.plans.currentId!;
    const initialPlanRemainingCount = state.plans.remainingIds.length;
    expect(initialPlanRemainingCount).toBe(199);

    for (let i = 1; i < 200; i++) {
      const next = drawNextDailyArticle(state, dayKey, rng);
      expect(next.rolledOver).toBe(false);
      round1Articles.push(next.articleId);
      state = next.state;
    }

    // All 200 articles shown once, bag now empty, and plan bag stayed strictly separate
    expect(new Set(round1Articles).size).toBe(200);
    expect(state.articles.remainingIds.length).toBe(0);
    expect(state.plans.currentId).toBe(initialPlanId);
    expect(state.plans.remainingIds.length).toBe(199);

    // Draw #201 rolls over into Round 2 and MUST differ from the last article of Round 1
    const lastRound1Article = round1Articles[199];
    const rolloverArticle = drawNextDailyArticle(state, dayKey, rng);
    expect(rolloverArticle.rolledOver).toBe(true);
    expect(rolloverArticle.articleId).not.toBe(lastRound1Article);
    expect(rolloverArticle.state.articles.remainingIds.length).toBe(199);

    // Draw all 200 plans across Round 1 and verify Round 2 rollover differs from #200
    state = rolloverArticle.state;
    round1Plans.push(state.plans.currentId!);
    for (let i = 1; i < 200; i++) {
      const next = drawNextDailyPlan(state, dayKey, rng);
      expect(next.rolledOver).toBe(false);
      round1Plans.push(next.planId);
      state = next.state;
    }
    expect(new Set(round1Plans).size).toBe(200);
    expect(state.plans.remainingIds.length).toBe(0);

    const lastRound1Plan = round1Plans[199];
    const rolloverPlan = drawNextDailyPlan(state, dayKey, rng);
    expect(rolloverPlan.rolledOver).toBe(true);
    expect(rolloverPlan.planId).not.toBe(lastRound1Plan);
    expect(rolloverPlan.state.plans.remainingIds.length).toBe(199);

    // Stress-test rollover boundary across 50 seeds even on a tiny 2-item catalog
    for (let seed = 1; seed <= 50; seed++) {
      const tinyRng = createSeededRandom(seed);
      const tinyCatalog = ['a', 'b'];
      const d1 = drawNextFromBag(undefined, tinyCatalog, dayKey, tinyRng);
      const d2 = drawNextFromBag(d1.bag, tinyCatalog, dayKey, tinyRng);
      const d3 = drawNextFromBag(d2.bag, tinyCatalog, dayKey, tinyRng);
      expect(d1.drawnId).not.toBe(d2.drawnId);
      expect(d3.rolledOver).toBe(true);
      expect(d3.drawnId).not.toBe(d2.drawnId);
    }
  });

  it('2. keeps the exact same article and plan across reopens on the same local day, and advances cleanly on date change (fake clock)', () => {
    vi.useFakeTimers();
    const rng = createSeededRandom(424242);

    // Morning of Dec 24 local time
    vi.setSystemTime(new Date(2026, 11, 24, 8, 15, 0));
    const day1 = getLocalDayKey();
    expect(day1).toBe('2026-12-24');

    const boot1 = ensureDailyContentForDay(undefined, day1, rng);
    const savedJson = JSON.stringify(boot1.state);

    // Simulate closing and reopening the app later the same local day (23:55)
    vi.setSystemTime(new Date(2026, 11, 24, 23, 55, 0));
    const stillDay1 = getLocalDayKey();
    expect(stillDay1).toBe('2026-12-24');

    const persisted = JSON.parse(savedJson) as DailyContentState;
    const reopenSameDay = ensureDailyContentForDay(persisted, stillDay1, rng);
    expect(reopenSameDay.changed).toBe(false);
    expect(reopenSameDay.state.articles.currentId).toBe(boot1.state.articles.currentId);
    expect(reopenSameDay.state.plans.currentId).toBe(boot1.state.plans.currentId);
    expect(reopenSameDay.state.articles.remainingIds).toEqual(boot1.state.articles.remainingIds);
    expect(reopenSameDay.state.plans.remainingIds).toEqual(boot1.state.plans.remainingIds);

    // Advance fake clock past local midnight to Dec 25 (00:05)
    vi.setSystemTime(new Date(2026, 11, 25, 0, 5, 0));
    const day2 = getLocalDayKey();
    expect(day2).toBe('2026-12-25');

    const nextDayBoot = ensureDailyContentForDay(reopenSameDay.state, day2, rng);
    expect(nextDayBoot.changed).toBe(true);
    expect(nextDayBoot.state.articles.currentDayKey).toBe('2026-12-25');
    expect(nextDayBoot.state.plans.currentDayKey).toBe('2026-12-25');
    expect(nextDayBoot.state.articles.currentId).not.toBe(boot1.state.articles.currentId);
    expect(nextDayBoot.state.plans.currentId).not.toBe(boot1.state.plans.currentId);
    expect(nextDayBoot.state.articles.remainingIds.length).toBe(198);
    expect(nextDayBoot.state.plans.remainingIds.length).toBe(198);
  });

  it('3. handles unknown persisted IDs and newly added catalog IDs without breaking or resetting the bag', () => {
    const rng = createSeededRandom(999);
    const catalogV1 = ['id_1', 'id_2', 'id_3', 'id_4', 'id_5'];

    // Suppose id_1 and id_2 were already shown; currentId is id_2; remaining are id_3, unknown_ghost, id_4, id_5
    const midRoundWithUnknown = {
      remainingIds: ['id_3', 'unknown_ghost', 'id_4', 'id_5', 'id_4'],
      currentId: 'id_2',
      currentDayKey: '2026-12-24',
      knownCatalogIds: [...catalogV1],
    };

    // Catalog grows in v2 with id_6 and removes nothing else
    const catalogV2 = [...catalogV1, 'id_6'];
    const reconciled = reconcileShuffleBag(midRoundWithUnknown, catalogV2, rng);

    expect(reconciled.changed).toBe(true);
    expect(reconciled.bag.currentId).toBe('id_2');
    // Unknown ghost removed, duplicate id_4 collapsed, new id_6 spliced in, already-shown id_1 NOT re-added!
    expect(reconciled.bag.remainingIds).not.toContain('unknown_ghost');
    expect(reconciled.bag.remainingIds).not.toContain('id_1');
    expect(reconciled.bag.remainingIds).not.toContain('id_2');
    expect(reconciled.bag.remainingIds).toContain('id_6');
    expect(new Set(reconciled.bag.remainingIds)).toEqual(new Set(['id_3', 'id_4', 'id_5', 'id_6']));

    // If currentId itself becomes unknown, a valid item is drawn without wiping remainingIds
    const brokenCurrent = {
      remainingIds: ['id_3', 'id_4'],
      currentId: 'removed_id_99',
      currentDayKey: '2026-12-24',
      knownCatalogIds: [...catalogV1],
    };
    const repaired = ensureDailyContentForDay(
      { articles: brokenCurrent, plans: brokenCurrent },
      '2026-12-24',
      rng,
      catalogV1,
      catalogV1
    );
    expect(repaired.state.articles.currentId).toBe('id_3');
    expect(repaired.state.articles.remainingIds).toEqual(['id_4']);
  });

  it('4. persists and restores remaining IDs and today IDs through JSON backup and migrations', () => {
    const rng = createSeededRandom(777);
    const dayKey = '2026-12-24';

    let content = ensureDailyContentForDay(undefined, dayKey, rng).state;
    // Advance articles 5 times and plans 3 times
    for (let i = 0; i < 5; i++) content = drawNextDailyArticle(content, dayKey, rng).state;
    for (let i = 0; i < 3; i++) content = drawNextDailyPlan(content, dayKey, rng).state;

    expect(content.articles.remainingIds.length).toBe(194);
    expect(content.plans.remainingIds.length).toBe(196);

    const exported = JSON.stringify({
      app: 'Awakened — Life RPG',
      schemaVersion: 2,
      data: sanitizeBackupState({
        profile: BASE_PROFILE,
        dailyContent: content,
      }),
    });

    const defaultState = {
      schemaVersion: 2,
      profile: BASE_PROFILE,
      dailyContent: ensureDailyContentForDay(undefined, dayKey, createSeededRandom(1)).state,
    };

    const imported = validateAndNormalizeBackupJson(exported, defaultState, BASE_PROFILE);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      const migrated = migrateAwakenedDatabaseState(
        imported.state,
        defaultState,
        BASE_PROFILE
      ).state;
      const ensured = ensureDailyContentForDay(migrated.dailyContent, dayKey, rng).state;

      expect(ensured.articles.currentId).toBe(content.articles.currentId);
      expect(ensured.articles.remainingIds).toEqual(content.articles.remainingIds);
      expect(ensured.plans.currentId).toBe(content.plans.currentId);
      expect(ensured.plans.remainingIds).toEqual(content.plans.remainingIds);
    }

    // Old 0.11.3 backup without dailyContent still imports cleanly
    const legacyBackup = JSON.stringify({
      app: 'Awakened — Life RPG',
      schemaVersion: 2,
      data: { profile: BASE_PROFILE },
    });
    const importedLegacy = validateAndNormalizeBackupJson(legacyBackup, defaultState, BASE_PROFILE);
    expect(importedLegacy.ok).toBe(true);
    if (importedLegacy.ok) {
      const ensuredLegacy = ensureDailyContentForDay(
        importedLegacy.state.dailyContent,
        dayKey,
        rng
      ).state;
      expect(getAllArticles().some((a) => a.id === ensuredLegacy.articles.currentId)).toBe(true);
      expect(getAllDailyPlans().some((p) => p.id === ensuredLegacy.plans.currentId)).toBe(true);
    }
  });

  it('5. wires HomeScreen to both next-article and next-plan buttons, keeps adaptive recommendation, and awards zero XP for plans', () => {
    const homeSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/home/HomeScreen.tsx'),
      'utf8'
    );
    const repoSrc = fs.readFileSync(path.join(rootDir, 'src/data/repository.tsx'), 'utf8');

    expect(homeSrc).toContain('todayArticle');
    expect(homeSrc).toContain('todayDailyPlan');
    expect(homeSrc).toContain('drawNextArticle');
    expect(homeSrc).toContain('drawNextDailyPlan');
    expect(homeSrc).toContain('hs.nextTipBtn');
    expect(homeSrc).toContain('hs.nextPlanBtn');
    expect(homeSrc).toContain('adaptiveRecommendations.slice(0, 1)');
    expect(homeSrc).not.toContain('HUMAN_TIP_IDS');

    // Verify drawNextDailyPlan does NOT grant XP
    const drawPlanFnMatch = repoSrc.match(
      /const drawNextDailyPlan\s*=\s*\(\)\s*=>\s*\{[\s\S]*?\n  \};/
    );
    expect(drawPlanFnMatch).not.toBeNull();
    expect(drawPlanFnMatch![0]).not.toMatch(/xp|totalXp|xpEvents/i);
  });
});
