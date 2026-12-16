import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_IDS,
  CHARACTER_PALETTES,
  CHARACTER_THEME_SEEDS,
  auditThemeContrast,
  auditWidgetThemeContrast,
  getTheme,
} from '../src/app/theme';
import {
  CHARACTER_MOODS,
  buildCharacterShapes,
  getRankStage,
  renderCharacterSvg,
} from '../src/features/characters/characterShapes';
import {
  getCharacterInfo,
  getCharacterSpeech,
  resolveCharacterId,
} from '../src/features/characters/characterDialogue';
import { validateAndNormalizeBackupJson } from '../src/core/utils/backupSecurity';
import type { UserProfile } from '../src/core/engine/types';

const rootDir = path.resolve(__dirname, '..');

describe('Phase 3: 6 Companion Characters, SVG Source & Character Themes', () => {
  it('1. Defines all 6 original characters with unique themes and passes WCAG 2.1 AA in Light & Dark', () => {
    expect(CHARACTER_IDS).toEqual(['inky', 'mochi', 'sprout', 'nyx', 'volt', 'ember']);

    const motifs = new Set<string>();
    const lightPrimaries = new Set<string>();

    for (const charId of CHARACTER_IDS) {
      motifs.add(CHARACTER_THEME_SEEDS[charId].motif);
      lightPrimaries.add(CHARACTER_THEME_SEEDS[charId].light.primary);

      for (const mode of ['light', 'dark'] as const) {
        const theme = getTheme(mode, null, charId);
        expect(theme.characterId).toBe(charId);

        const appAudit = auditThemeContrast(theme);
        expect(appAudit.length).toBeGreaterThanOrEqual(60);
        for (const entry of appAudit) {
          expect(
            entry.pass,
            `CHAR ${charId} ${mode} "${entry.pair}" (${entry.fg} on ${entry.bg}) = ${entry.ratio}:1 < ${entry.required}:1`
          ).toBe(true);
        }

        const widgetAudit = auditWidgetThemeContrast(theme, null);
        expect(widgetAudit.length).toBeGreaterThanOrEqual(20);
        for (const entry of widgetAudit) {
          expect(
            entry.pass,
            `WIDGET ${charId} ${mode} "${entry.pair}" (${entry.fg} on ${entry.bg}) = ${entry.ratio}:1 < ${entry.required}:1`
          ).toBe(true);
        }
      }
    }

    expect(motifs.size).toBe(6);
    expect(lightPrimaries.size).toBe(6);
  });

  it('2. Passes WCAG 2.1 AA when layering custom accent colors on top of every character theme', () => {
    const sampleHexes = ['#0EA5E9', '#10B981', '#FFFF00', '#000000', '#FFFFFF', '#FF4D8D'];
    for (const charId of CHARACTER_IDS) {
      for (const mode of ['light', 'dark'] as const) {
        for (const hex of sampleHexes) {
          const theme = getTheme(mode, hex, charId);
          for (const entry of auditThemeContrast(theme)) {
            expect(
              entry.pass,
              `CHAR ${charId} ${mode} + ${hex} "${entry.pair}" (${entry.fg} on ${entry.bg}) = ${entry.ratio}:1 < ${entry.required}:1`
            ).toBe(true);
          }
        }
      }
    }
  });

  it('3. Builds distinct SVG shapes across all 6 moods and evolves progressively from Rank E to Rank M', () => {
    for (const charId of CHARACTER_IDS) {
      const palette = CHARACTER_PALETTES[charId];
      const moodSvgs = new Set<string>();
      for (const mood of CHARACTER_MOODS) {
        const svg = renderCharacterSvg(charId, palette, mood, 'E', 1);
        expect(svg).toContain('<svg ');
        expect(svg).toContain('viewBox="0 0 120 120"');
        moodSvgs.add(svg);
      }
      expect(moodSvgs.size, `${charId} should have 6 distinct mood visuals`).toBe(6);

      const rankEShapes = buildCharacterShapes(charId, palette, 'idle', 'E', 1);
      const rankBShapes = buildCharacterShapes(charId, palette, 'idle', 'B', 30);
      const rankMShapes = buildCharacterShapes(charId, palette, 'idle', 'M', 80);

      expect(getRankStage('E', 1).hasAura).toBe(false);
      expect(getRankStage('B', 30).hasAura).toBe(true);
      expect(getRankStage('M', 80).hasCrown).toBe(true);
      expect(rankBShapes.length).toBeGreaterThan(rankEShapes.length);
      expect(rankMShapes.length).toBeGreaterThan(rankBShapes.length);
    }
  });

  it('4. Provides distinct TH and EN dialogue and metadata for every character', () => {
    for (const lang of ['th', 'en'] as const) {
      const idleLines = new Set<string>();
      const alarmLines = new Set<string>();

      for (const charId of CHARACTER_IDS) {
        const info = getCharacterInfo(lang, charId);
        expect(info.name.trim().length).toBeGreaterThan(0);
        expect(info.personality.trim().length).toBeGreaterThan(0);
        expect(info.motif.trim().length).toBeGreaterThan(0);

        for (const mood of CHARACTER_MOODS) {
          const line = getCharacterSpeech(lang, charId, mood);
          expect(line.trim().length).toBeGreaterThan(0);
        }

        idleLines.add(getCharacterSpeech(lang, charId, 'idle'));
        alarmLines.add(getCharacterSpeech(lang, charId, 'alarmWake'));

        const morning = getCharacterSpeech(lang, charId, 'reminderMorning', { name: 'Pond' });
        expect(morning).toContain('Pond');
      }

      expect(idleLines.size).toBe(6);
      expect(alarmLines.size).toBe(6);
    }
    expect(resolveCharacterId('invalid_char')).toBe('inky');
    expect(resolveCharacterId(undefined)).toBe('inky');
  });

  it('5. Verifies all 42 canonical SVG files and 42 Android VectorDrawable XMLs exist and are valid', () => {
    for (const charId of CHARACTER_IDS) {
      for (const mood of CHARACTER_MOODS) {
        const svgPath = path.join(rootDir, `assets/characters/svg/${charId}_${mood}.svg`);
        const xmlPath = path.join(
          rootDir,
          `android/app/src/main/res/drawable/ic_char_${charId}_${mood}.xml`
        );
        expect(fs.existsSync(svgPath), `Missing SVG: ${svgPath}`).toBe(true);
        expect(fs.existsSync(xmlPath), `Missing Android VectorDrawable: ${xmlPath}`).toBe(true);

        const xml = fs.readFileSync(xmlPath, 'utf8');
        expect(xml).toContain('<vector ');
        expect(xml).toContain('android:viewportWidth="120"');
        expect(xml).not.toContain('android:fillColor="none"');
        expect(xml).not.toContain('android:strokeColor="none"');
      }

      const rankMSvg = path.join(rootDir, `assets/characters/svg/${charId}_rank_m.svg`);
      const rankMXml = path.join(
        rootDir,
        `android/app/src/main/res/drawable/ic_char_${charId}_rank_m.xml`
      );
      expect(fs.existsSync(rankMSvg), `Missing Rank M SVG: ${rankMSvg}`).toBe(true);
      expect(fs.existsSync(rankMXml), `Missing Rank M XML: ${rankMXml}`).toBe(true);
    }
  });

  it('6. Preserves characterId in backups and defaults legacy backups safely to inky', () => {
    const baseProfile: UserProfile = {
      id: 1,
      displayName: 'Hunter',
      totalXp: 100,
      waterGoalMl: 2000,
      weeklyGoalDays: 4,
      weekStartDay: 1,
      longestStreak: 2,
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
      soundEnabled: true,
      reduceEffects: false,
      appLockPin: null,
      createdAt: 1,
    };

    const withEmber = validateAndNormalizeBackupJson(
      JSON.stringify({ profile: { ...baseProfile, characterId: 'ember' } }),
      { profile: baseProfile },
      baseProfile
    );
    expect(withEmber.ok).toBe(true);
    if (withEmber.ok) {
      expect(withEmber.state.profile.characterId).toBe('ember');
    }

    const legacyBackup = validateAndNormalizeBackupJson(
      JSON.stringify({ profile: { totalXp: 250, displayName: 'OldUser' } }),
      { profile: baseProfile },
      baseProfile
    );
    expect(legacyBackup.ok).toBe(true);
    if (legacyBackup.ok) {
      expect(legacyBackup.state.profile.characterId).toBe('inky');
    }
  });
});
