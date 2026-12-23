import { describe, expect, it } from 'vitest';
import {
  UI_SIZE_MULTIPLIERS,
  UI_SIZE_PRESETS,
  buildUiTokens,
  getTheme,
  resolveAdaptiveUiScale,
} from '../src/app/theme';
import {
  MigratableDatabaseSlice,
  migrateAwakenedDatabaseState,
} from '../src/data/migrations';
import type { UserProfile } from '../src/core/engine/types';

const BASE_PROFILE: UserProfile = {
  id: 1,
  displayName: 'Hunter',
  totalXp: 0,
  waterGoalMl: 2000,
  weeklyGoalDays: 5,
  weekStartDay: 1,
  longestStreak: 0,
  freezeTokens: 2,
  lastFreezeGrantWeek: '2026-W01',
  availableMinutesPerDay: 30,
  restModeToday: null,
  dailyQuestSwapUsedDay: null,
  dashboardCardsOrder: ['quests', 'water', 'streak', 'stats', 'adaptive'],
  hiddenDashboardCards: [],
  language: 'th',
  theme: 'dark',
  soundEnabled: true,
  reduceEffects: false,
  appLockPin: null,
  createdAt: 1700000000000,
};

describe('Phase 2: Shared UI Size Tokens & Adaptive Scaling', () => {
  it('maps Small / Normal / Large / Extra Large to exact 0.9 / 1.0 / 1.15 / 1.3 multipliers', () => {
    expect(UI_SIZE_MULTIPLIERS).toEqual({
      small: 0.9,
      normal: 1.0,
      large: 1.15,
      xlarge: 1.3,
    });

    for (const preset of UI_SIZE_PRESETS) {
      const tokens = buildUiTokens({ uiSize: preset, screenWidth: 360, fontScale: 1 });
      expect(tokens.preset).toBe(preset);
      expect(tokens.scale).toBe(UI_SIZE_MULTIPLIERS[preset]);
    }
  });

  it('adapts default scale to screen width when uiSize is unset', () => {
    expect(resolveAdaptiveUiScale(undefined, 320).scale).toBe(0.9);
    expect(resolveAdaptiveUiScale(undefined, 360).scale).toBe(1.0);
    expect(resolveAdaptiveUiScale(undefined, 480).scale).toBe(1.05);
    expect(resolveAdaptiveUiScale(undefined, 768).scale).toBe(1.15);
  });

  it('never drops touch targets below 48dp across all presets and narrow screens', () => {
    for (const width of [320, 360, 412, 768]) {
      for (const preset of UI_SIZE_PRESETS) {
        const theme = getTheme('dark', null, 'inky', {
          uiSize: preset,
          screenWidth: width,
          fontScale: 1,
        });
        expect(theme.ui.controlHeight.sm).toBeGreaterThanOrEqual(48);
        expect(theme.ui.controlHeight.md).toBeGreaterThanOrEqual(48);
        expect(theme.ui.controlHeight.lg).toBeGreaterThanOrEqual(48);
        expect(theme.ui.touchHeight(36)).toBeGreaterThanOrEqual(48);
      }
    }
  });

  it('stays usable under Android fontScale 1.3 without clipping Thai line heights', () => {
    const xlargeAt13 = buildUiTokens({ uiSize: 'xlarge', screenWidth: 360, fontScale: 1.3 });
    // Combined visual magnification stays safely <= 1.55x
    expect(xlargeAt13.fontScaleFactor * 1.3).toBeLessThanOrEqual(1.56);
    // Thai vowel/tone-mark safe lineHeight ratio (>= 1.4x)
    expect(xlargeAt13.lineHeight.body).toBeGreaterThanOrEqual(Math.ceil(xlargeAt13.font.body * 1.4));
    expect(xlargeAt13.lineHeight.title).toBeGreaterThanOrEqual(Math.ceil(xlargeAt13.font.title * 1.4));
  });

  it('persists valid uiSize across migrations and ignores invalid legacy values safely', () => {
    const baseState: MigratableDatabaseSlice = { schemaVersion: 2, profile: BASE_PROFILE };
    const migratedLarge = migrateAwakenedDatabaseState(
      { schemaVersion: 2, profile: { ...BASE_PROFILE, uiSize: 'large' } },
      baseState,
      BASE_PROFILE
    );
    expect(migratedLarge.state.profile.uiSize).toBe('large');

    const migratedLegacy = migrateAwakenedDatabaseState(
      { schemaVersion: 2, profile: { ...BASE_PROFILE } },
      baseState,
      BASE_PROFILE
    );
    expect(migratedLegacy.state.profile.uiSize).toBeUndefined();
  });
});
