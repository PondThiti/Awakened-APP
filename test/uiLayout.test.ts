import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  UI_LAYOUT_MODES,
  getTheme,
  isValidUiLayoutMode,
  resolveUiLayoutMode,
} from '../src/app/theme';
import {
  MigratableDatabaseSlice,
  migrateAwakenedDatabaseState,
  shouldPromptUiLayoutChooser,
} from '../src/data/migrations';
import {
  sanitizeBackupState,
  validateAndNormalizeBackupJson,
} from '../src/core/utils/backupSecurity';
import type { UserProfile } from '../src/core/engine/types';

const rootDir = path.resolve(__dirname, '..');

const BASE_PROFILE: UserProfile = {
  id: 1,
  displayName: 'Hunter',
  totalXp: 420,
  waterGoalMl: 2000,
  weeklyGoalDays: 5,
  weekStartDay: 1,
  longestStreak: 4,
  freezeTokens: 1,
  lastFreezeGrantWeek: '2026-W51',
  availableMinutesPerDay: 30,
  restModeToday: null,
  dailyQuestSwapUsedDay: null,
  dashboardCardsOrder: ['quests', 'water', 'streak', 'stats', 'adaptive'],
  hiddenDashboardCards: [],
  language: 'th',
  theme: 'dark',
  uiLayout: 'new',
  uiLayoutChooserSeen: true,
  soundEnabled: true,
  reduceEffects: false,
  appLockPin: null,
  createdAt: 1700000000000,
};

describe('Phase 1: Classic vs New UI Layout Mode', () => {
  it('resolves valid layout modes and defaults unknown values to new', () => {
    expect(UI_LAYOUT_MODES).toEqual(['new', 'classic']);
    expect(isValidUiLayoutMode('new')).toBe(true);
    expect(isValidUiLayoutMode('classic')).toBe(true);
    expect(isValidUiLayoutMode('legacy')).toBe(false);
    expect(resolveUiLayoutMode('classic')).toBe('classic');
    expect(resolveUiLayoutMode('new')).toBe('new');
    expect(resolveUiLayoutMode(undefined)).toBe('new');
    expect(resolveUiLayoutMode('invalid')).toBe('new');
  });

  it('propagates uiLayout through getTheme across Light, Dark, Custom Accent, and System Mode', () => {
    const lightClassic = getTheme('light', null, 'inky', { uiLayout: 'classic', uiSize: 'large' });
    const darkClassic = getTheme('dark', '#22C55E', 'nyx', { uiLayout: 'classic', uiSize: 'small' });
    const sysClassic = getTheme('dark', null, 'volt', {
      uiLayout: 'classic',
      systemMode: true,
      uiSize: 'xlarge',
    });
    const defaultNew = getTheme('light', null, 'inky');

    expect(lightClassic.uiLayout).toBe('classic');
    expect(lightClassic.ui.preset).toBe('large');
    expect(darkClassic.uiLayout).toBe('classic');
    expect(darkClassic.ui.preset).toBe('small');
    expect(sysClassic.uiLayout).toBe('classic');
    expect(sysClassic.isSystemTheme).toBe(true);
    expect(sysClassic.ui.controlHeight.md).toBeGreaterThanOrEqual(48);
    expect(defaultNew.uiLayout).toBe('new');
  });

  it('prompts the one-time chooser only for existing pre-0.11.4 users, not new installs', () => {
    // Existing 0.11.3 user (no uiLayout, no uiLayoutChooserSeen, onboarding done)
    const legacy0113Profile: Partial<UserProfile> = {
      id: 1,
      displayName: 'ExistingHunter',
      totalXp: 1200,
    };
    expect(shouldPromptUiLayoutChooser(legacy0113Profile, true)).toBe(true);

    // Brand-new install or user who hasn't completed onboarding yet
    expect(shouldPromptUiLayoutChooser(undefined, false)).toBe(false);
    expect(shouldPromptUiLayoutChooser(legacy0113Profile, false)).toBe(false);

    // User who already dismissed or picked a layout
    expect(
      shouldPromptUiLayoutChooser({ ...legacy0113Profile, uiLayoutChooserSeen: true }, true)
    ).toBe(false);
    expect(
      shouldPromptUiLayoutChooser({ ...legacy0113Profile, uiLayout: 'classic' }, true)
    ).toBe(false);
  });

  it('persists uiLayout across migrations and JSON backup export/import, including legacy backups', () => {
    const baseState: MigratableDatabaseSlice = {
      schemaVersion: 2,
      profile: BASE_PROFILE,
    };

    const migratedClassic = migrateAwakenedDatabaseState(
      { schemaVersion: 2, profile: { ...BASE_PROFILE, uiLayout: 'classic' } },
      baseState,
      BASE_PROFILE
    );
    expect(migratedClassic.state.profile.uiLayout).toBe('classic');
    expect(migratedClassic.state.profile.uiLayoutChooserSeen).toBe(true);

    // Export -> Import round-trip keeps uiLayout='classic'
    const exported = JSON.stringify({
      app: 'Awakened — Life RPG',
      schemaVersion: 2,
      data: sanitizeBackupState({ profile: { ...BASE_PROFILE, uiLayout: 'classic' as const } }),
    });
    const imported = validateAndNormalizeBackupJson(exported, baseState, BASE_PROFILE);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.state.profile.uiLayout).toBe('classic');
      expect(imported.state.profile.uiLayoutChooserSeen).toBe(true);
    }

    // Legacy 0.11.3 backup (without uiLayout) still imports cleanly and defaults to 'new'
    const { uiLayout: _omitLayout, uiLayoutChooserSeen: _omitSeen, ...legacyProfile } = BASE_PROFILE;
    const legacyBackup = JSON.stringify({
      app: 'Awakened — Life RPG',
      schemaVersion: 2,
      data: { profile: legacyProfile },
    });
    const importedLegacy = validateAndNormalizeBackupJson(legacyBackup, baseState, BASE_PROFILE);
    expect(importedLegacy.ok).toBe(true);
    if (importedLegacy.ok) {
      expect(importedLegacy.state.profile.uiLayout).toBe('new');
      expect(importedLegacy.state.profile.uiLayoutChooserSeen).toBe(true);
    }

    // Malformed uiLayout in backup falls back safely to 'new'
    const badLayoutBackup = JSON.stringify({
      data: { profile: { ...legacyProfile, uiLayout: 'broken' } },
    });
    const importedBad = validateAndNormalizeBackupJson(badLayoutBackup, baseState, BASE_PROFILE);
    expect(importedBad.ok).toBe(true);
    if (importedBad.ok) {
      expect(importedBad.state.profile.uiLayout).toBe('new');
    }
  });

  it('wires every screen changed by 7c103dd to theme.uiLayout without reintroducing idle loops', () => {
    const filesToCheck = [
      'src/app/AppShell.tsx',
      'src/features/home/HomeScreen.tsx',
      'src/features/track/TrackScreen.tsx',
      'src/features/train/TrainScreen.tsx',
      'src/features/journey/JourneyScreen.tsx',
      'src/features/profile/ProfileScreen.tsx',
      'src/features/settings/SettingsScreen.tsx',
    ];

    for (const rel of filesToCheck) {
      const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      expect(src, `${rel} must follow theme.uiLayout`).toContain("theme.uiLayout === 'classic'");
    }

    const appShell = fs.readFileSync(path.join(rootDir, 'src/app/AppShell.tsx'), 'utf8');
    expect(appShell).toContain('<UiLayoutChooserModal');
    expect(appShell).toContain('uiLayoutChooserSeen === false');

    const settingsSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/settings/SettingsScreen.tsx'),
      'utf8'
    );
    expect(settingsSrc).toContain('st.rowLayout');
    expect(settingsSrc).toContain('<UiLayoutModal');

    // Classic must NOT bring back the idle Animated.loop bug fixed in 0.11.3
    const inkSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/components/InkComponents.tsx'),
      'utf8'
    );
    expect(inkSrc).not.toContain('Animated.loop');
  });
});
