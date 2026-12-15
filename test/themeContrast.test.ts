import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  CUSTOM_ACCENT_PRESETS,
  DARK_THEME,
  LIGHT_THEME,
  auditThemeContrast,
  compositeOver,
  ensureContrast,
  getContrastRatio,
  getTheme,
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

  it('verifies Android native widget colors.xml tokens meet WCAG 2.1 AA', () => {
    const colorsXmlPath = path.resolve(
      __dirname,
      '../android/app/src/main/res/values/colors.xml'
    );
    const xml = fs.readFileSync(colorsXmlPath, 'utf8');
    const colorMap: Record<string, string> = {};
    for (const match of xml.matchAll(/<color\s+name="([^"]+)">([^<]+)<\/color>/g)) {
      colorMap[match[1]] = match[2].trim();
    }

    expect(getContrastRatio(colorMap.widget_on_surface, colorMap.widget_bg)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(colorMap.widget_on_surface, colorMap.widget_surface)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(colorMap.widget_on_surface_muted, colorMap.widget_surface)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(colorMap.widget_primary, colorMap.widget_surface)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(colorMap.widget_success, colorMap.widget_surface)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(colorMap.widget_warning, colorMap.widget_surface)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(colorMap.widget_border, colorMap.widget_bg)).toBeGreaterThanOrEqual(3.0);
    expect(getContrastRatio(colorMap.alarm_on_primary, colorMap.widget_primary)).toBeGreaterThanOrEqual(4.5);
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
