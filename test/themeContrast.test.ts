import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  CUSTOM_ACCENT_PRESETS,
  DARK_THEME,
  LIGHT_THEME,
  auditThemeContrast,
  auditWidgetThemeContrast,
  compositeOver,
  ensureContrast,
  getContrastRatio,
  getTheme,
  getWidgetThemeTokens,
  isValidColor,
  meetsWcagAA,
  onColorFor,
  parseColor,
  resolveDynamicSurface,
  withAlpha,
} from '../src/app/theme';
import { getTierSurface } from '../src/core/engine/achievementEngine';
import xpConfig from '../assets/config/xp_config.json';

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('WCAG 2.1 Contrast & Semantic Theme Tokens', () => {
  it('passes all semantic token pairs in LIGHT_THEME via auditThemeContrast', () => {
    const entries = auditThemeContrast(LIGHT_THEME);
    expect(entries.length).toBeGreaterThanOrEqual(60);
    for (const entry of entries) {
      expect(
        entry.pass,
        `LIGHT_THEME "${entry.pair}" (${entry.fg} on ${entry.bg}) = ${entry.ratio}:1 < ${entry.required}:1`
      ).toBe(true);
    }
  });

  it('passes all semantic token pairs in DARK_THEME via auditThemeContrast', () => {
    const entries = auditThemeContrast(DARK_THEME);
    expect(entries.length).toBeGreaterThanOrEqual(60);
    for (const entry of entries) {
      expect(
        entry.pass,
        `DARK_THEME "${entry.pair}" (${entry.fg} on ${entry.bg}) = ${entry.ratio}:1 < ${entry.required}:1`
      ).toBe(true);
    }
  });

  it('passes full auditThemeContrast for every user-selectable custom accent preset and edge-case hex colors in Light & Dark', () => {
    const customColors = [
      ...CUSTOM_ACCENT_PRESETS.map((p) => p.color).filter((c): c is string => Boolean(c)),
      '#FFFFFF',
      '#000000',
      '#FFFF00',
      '#00F5D4',
      '#FF5C77',
      '#1B4332',
    ];
    for (const mode of ['light', 'dark'] as const) {
      for (const accentHex of customColors) {
        const customTheme = getTheme(mode, accentHex);
        const entries = auditThemeContrast(customTheme);
        for (const entry of entries) {
          expect(
            entry.pass,
            `CUSTOM ${mode} (${accentHex}) "${entry.pair}" (${entry.fg} on ${entry.bg}) = ${entry.ratio}:1 < ${entry.required}:1`
          ).toBe(true);
        }
      }
    }
  });

  it('computes accurate WCAG contrast ratios and alpha-composites translucent colors', () => {
    expect(getContrastRatio('#000000', '#FFFFFF')).toBe(21);
    expect(getContrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
    const composited = compositeOver('rgba(22, 20, 43, 0.65)', '#FFFFFF');
    expect(getContrastRatio('#FBF8F3', composited)).toBeGreaterThanOrEqual(4.5);
    expect(meetsWcagAA('#16142B', '#FBF8F3', 'normal')).toBe(true);
    expect(meetsWcagAA('#FFB88A', '#FFFFFF', 'normal')).toBe(false);
    expect(withAlpha('#FFB88A', 0.25)).toBe('rgba(255, 184, 138, 0.25)');
  });

  it('selects optimal onColorFor and hue-preserving ensureContrast for light, dark, and dynamic backgrounds', () => {
    expect(onColorFor('#FFFFFF')).toBe('#16142B');
    expect(onColorFor('#16142B')).toBe('#FBF8F3');
    expect(onColorFor('#FFB88A')).toBe('#16142B');
    expect(onColorFor('#00F5D4')).toBe('#16142B');
    expect(onColorFor('#A76DFF')).toBe('#16142B');

    const adjustedGoldOnWhite = ensureContrast('#F59E0B', '#FFFFFF', 4.5);
    expect(getContrastRatio(adjustedGoldOnWhite, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    const adjustedDarkOnInk = ensureContrast('#1B4332', '#16142B', 4.5);
    expect(getContrastRatio(adjustedDarkOnInk, '#16142B')).toBeGreaterThanOrEqual(4.5);
  });

  it('resolves all 8 rank colors in xp_config.json with WCAG-safe fg, border, tintBg, and accentText on Light and Dark', () => {
    for (const rank of xpConfig.ranks) {
      for (const theme of [LIGHT_THEME, DARK_THEME]) {
        const resolved = resolveDynamicSurface(rank.color, theme);
        expect(
          getContrastRatio(resolved.fg, resolved.bg),
          `${theme.mode} rank ${rank.id} fg/bg`
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          getContrastRatio(resolved.border, theme.surface),
          `${theme.mode} rank ${rank.id} border/surface`
        ).toBeGreaterThanOrEqual(3.0);
        expect(
          getContrastRatio(resolved.onTintBg, resolved.tintBg),
          `${theme.mode} rank ${rank.id} onTintBg/tintBg`
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          getContrastRatio(resolved.accentText, theme.surface),
          `${theme.mode} rank ${rank.id} accentText/surface`
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          getContrastRatio(resolved.accentText, theme.surfaceVariant),
          `${theme.mode} rank ${rank.id} accentText/surfaceVariant`
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          getContrastRatio(resolved.accentText, resolved.tintBg),
          `${theme.mode} rank ${rank.id} accentText/tintBg`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('resolves all achievement tier colors via getTierSurface with WCAG-safe tokens in Light and Dark', () => {
    const tiers = ['bronze', 'silver', 'gold', 'legend'] as const;
    for (const tier of tiers) {
      for (const theme of [LIGHT_THEME, DARK_THEME]) {
        const resolved = getTierSurface(tier, theme);
        expect(
          getContrastRatio(resolved.fg, resolved.bg),
          `${theme.mode} tier ${tier} fg/bg`
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          getContrastRatio(resolved.border, theme.surface),
          `${theme.mode} tier ${tier} border/surface`
        ).toBeGreaterThanOrEqual(3.0);
        expect(
          getContrastRatio(resolved.accentText, resolved.tintBg),
          `${theme.mode} tier ${tier} accentText/tintBg`
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          getContrastRatio(resolved.accentText, theme.surfaceVariant),
          `${theme.mode} tier ${tier} accentText/surfaceVariant`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('validates hex/rgba inputs strictly and falls back safely on malformed customPrimary or dynamic colors', () => {
    expect(() => parseColor('#ZZZZZZ')).toThrow();
    expect(() => parseColor('#12G')).toThrow();
    expect(() => parseColor('#12')).toThrow();
    expect(() => parseColor('not-a-color')).toThrow();
    expect(isValidColor('#ZZZZZZ')).toBe(false);
    expect(isValidColor('#FFB88A')).toBe(true);
    expect(isValidColor('rgba(22, 20, 43, 0.65)')).toBe(true);

    const fallbackLight = getTheme('light', '#ZZZZZZ');
    expect(fallbackLight.primary).toBe(LIGHT_THEME.primary);
    expect(fallbackLight.onPrimary).toBe(LIGHT_THEME.onPrimary);

    const fallbackDark = getTheme('dark', 'invalid');
    expect(fallbackDark.primary).toBe(DARK_THEME.primary);

    const safeDynamic = resolveDynamicSurface('#ZZZZZZ', LIGHT_THEME);
    expect(getContrastRatio(safeDynamic.fg, safeDynamic.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('composites semi-transparent fg over semi-transparent bg without returning NaN', () => {
    const layered = compositeOver('rgba(255, 184, 138, 0.5)', 'rgba(22, 20, 43, 0.5)');
    expect(layered).toMatch(/^#[0-9A-F]{6}$/);
    expect(isValidColor(layered)).toBe(true);
  });

  it('verifies Android native widget tokens (Light, Dark, Custom Accents) stay in sync with theme.ts, pass WCAG 2.1 AA, and have zero XML mojibake', () => {
    const rootDir = path.resolve(__dirname, '..');
    const parseColorXml = (relPath: string): Record<string, string> => {
      const xml = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
      const map: Record<string, string> = {};
      for (const match of xml.matchAll(/<color\s+name="([^"]+)">([^<]+)<\/color>/g)) {
        map[match[1]] = match[2].trim().toUpperCase();
      }
      return map;
    };

    // 1. Audit widget tokens across Light, Dark, and all 6 Custom Accent presets
    for (const mode of ['light', 'dark'] as const) {
      for (const preset of CUSTOM_ACCENT_PRESETS) {
        const activeTheme = getTheme(mode, preset.color);
        const audit = auditWidgetThemeContrast(activeTheme, preset.color);
        expect(audit.length).toBeGreaterThanOrEqual(20);
        for (const entry of audit) {
          expect(
            entry.pass,
            `WIDGET ${mode} (${preset.id}) "${entry.pair}" (${entry.fg} on ${entry.bg}) = ${entry.ratio}:1 < ${entry.required}:1`
          ).toBe(true);
        }
      }
    }

    // 2. Verify generated Android colors.xml (Light), values-night/colors.xml (Dark), and widget_tokens.xml match theme.ts 1:1
    const lightExpected = getWidgetThemeTokens(LIGHT_THEME);
    const darkExpected = getWidgetThemeTokens(DARK_THEME);
    const lightColors = parseColorXml('android/app/src/main/res/values/colors.xml');
    const darkColors = parseColorXml('android/app/src/main/res/values-night/colors.xml');
    const explicitTokens = parseColorXml('android/app/src/main/res/values/widget_tokens.xml');

    const assertColorFile = (label: string, cmap: Record<string, string>, expected: typeof lightExpected) => {
      expect(cmap.widget_bg, `${label} widget_bg`).toBe(expected.windowBg.toUpperCase());
      expect(cmap.widget_surface, `${label} widget_surface`).toBe(expected.cardBg.toUpperCase());
      expect(cmap.widget_surface_variant, `${label} widget_surface_variant`).toBe(expected.cellBg.toUpperCase());
      expect(cmap.widget_border, `${label} widget_border`).toBe(expected.cardBorder.toUpperCase());
      expect(cmap.widget_accent, `${label} widget_accent`).toBe(expected.accent.toUpperCase());
      expect(cmap.widget_on_surface, `${label} widget_on_surface`).toBe(expected.onSurface.toUpperCase());
      expect(cmap.widget_on_surface_muted, `${label} widget_on_surface_muted`).toBe(expected.onSurfaceMuted.toUpperCase());
      expect(cmap.widget_success, `${label} widget_success`).toBe(expected.success.toUpperCase());
      expect(cmap.widget_warning, `${label} widget_warning`).toBe(expected.warning.toUpperCase());
      expect(cmap.widget_error, `${label} widget_error`).toBe(expected.error.toUpperCase());
      expect(cmap.alarm_on_primary, `${label} alarm_on_primary`).toBe(expected.onPrimary.toUpperCase());

      expect(getContrastRatio(cmap.widget_on_surface, cmap.widget_surface)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(cmap.widget_on_surface_muted, cmap.widget_surface)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(cmap.widget_accent, cmap.widget_surface)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(cmap.widget_success, cmap.widget_surface)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(cmap.widget_warning, cmap.widget_surface)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(cmap.widget_border, cmap.widget_surface)).toBeGreaterThanOrEqual(3.0);
      expect(getContrastRatio(cmap.alarm_on_primary, cmap.widget_primary)).toBeGreaterThanOrEqual(4.5);
    };

    assertColorFile('values/colors.xml (Light)', lightColors, lightExpected);
    assertColorFile('values-night/colors.xml (Dark)', darkColors, darkExpected);
    expect(explicitTokens.widget_light_surface).toBe(lightExpected.cardBg.toUpperCase());
    expect(explicitTokens.widget_dark_surface).toBe(darkExpected.cardBg.toUpperCase());

    // 3. Verify zero mojibake, Thai includeFontPadding, and zero periodic battery drain in widget XMLs
    const mojibakeRe = /à¸|â€|ðŸ|Â·|â­/;
    const layoutFiles = [
      'android/app/src/main/res/layout/awakened_widget.xml',
      'android/app/src/main/res/layout/awakened_widget_quests.xml',
      'android/app/src/main/res/layout/awakened_widget_clock.xml',
      'android/app/src/main/res/layout/awakened_widget_calorie.xml',
      'android/app/src/main/res/layout/awakened_widget_trophy.xml',
      'android/app/src/main/res/values/awakened_strings.xml',
    ];
    for (const rel of layoutFiles) {
      const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      expect(mojibakeRe.test(content), `Mojibake found in ${rel}`).toBe(false);
      if (rel.includes('/layout/')) {
        expect(content, `Thai font padding missing in ${rel}`).toContain('android:includeFontPadding="true"');
      }
    }

    const infoFiles = [
      'android/app/src/main/res/xml/awakened_widget_info.xml',
      'android/app/src/main/res/xml/awakened_widget_quests_info.xml',
      'android/app/src/main/res/xml/awakened_widget_clock_info.xml',
      'android/app/src/main/res/xml/awakened_widget_calorie_info.xml',
      'android/app/src/main/res/xml/awakened_widget_trophy_info.xml',
    ];
    for (const rel of infoFiles) {
      const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      expect(content, `Battery polling not disabled in ${rel}`).toContain('android:updatePeriodMillis="0"');
    }

    // 4. Verify synced app icon assets exist for widgets
    for (const icon of ['quest', 'clock', 'fire', 'trophy', 'water', 'check', 'lock', 'bolt']) {
      const iconPath = path.join(
        rootDir,
        `android/app/src/main/res/drawable-xxhdpi/ic_widget_${icon}.png`
      );
      expect(fs.existsSync(iconPath), `Missing widget icon ${iconPath}`).toBe(true);
    }
  });

  it('enforces zero hardcoded colors, zero raw hex-alpha concatenations, and zero uncolored primaryBtnText across App.tsx and src/', () => {
    const rootDir = path.resolve(__dirname, '..');
    const files = [
      path.join(rootDir, 'App.tsx'),
      ...collectSourceFiles(path.join(rootDir, 'src')),
    ].filter((f) => !f.endsWith(path.join('src', 'app', 'theme.ts')));

    const hardcodedColorRe =
      /#[0-9a-fA-F]{3,8}\b|rgba?\s*\(|hsla?\s*\(|['"](white|black|red|blue|green|gray|grey|yellow|orange|purple|pink|cyan)['"]/i;
    const rawHexAlphaConcatRe = /\$\{[^}]+\}[0-9a-fA-F]{2}\b/;
    const uncoloredPrimaryBtnTextRe = /<Text\s+style=\{styles\.primaryBtnText\}\s*>/;
    const rawPaletteUsageRe = /\b(?:theme|activeTheme)\.(ink|cream|white|peach|peachSoft|line)\b/;

    const violations: string[] = [];

    for (const filePath of files) {
      const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
      const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
        if (hardcodedColorRe.test(line)) {
          violations.push(`${rel}:${idx + 1} hardcoded color -> ${trimmed}`);
        }
        if (rawHexAlphaConcatRe.test(line)) {
          violations.push(`${rel}:${idx + 1} raw hex-alpha concat -> ${trimmed}`);
        }
        if (uncoloredPrimaryBtnTextRe.test(line)) {
          violations.push(`${rel}:${idx + 1} uncolored primaryBtnText -> ${trimmed}`);
        }
        if (rawPaletteUsageRe.test(line)) {
          violations.push(`${rel}:${idx + 1} raw palette token (use semantic token) -> ${trimmed}`);
        }
      });
    }

    expect(violations, `Theme token violations:\n${violations.join('\n')}`).toEqual([]);
  });
});
