import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_IDS,
  HUE_SPECTRUM_STOPS,
  auditThemeContrast,
  auditWidgetThemeContrast,
  getCharacterDefaultAccent,
  getTheme,
  getToneGradientStops,
  getWidgetThemeTokens,
  hexToHsv,
  hsvToHex,
  normalizeHexColor,
  rgbToHsv,
  svToToneSlider,
  toneSliderToSv,
} from '../src/app/theme';

const rootDir = path.resolve(__dirname, '..');

describe('Phase 4: Custom Accent Color Picker & Cross-Surface Propagation', () => {
  it('1. Normalizes valid 3-digit and 6-digit HEX strings and rejects malformed values', () => {
    expect(normalizeHexColor('#0ea5e9')).toBe('#0EA5E9');
    expect(normalizeHexColor('ff88ad')).toBe('#FF88AD');
    expect(normalizeHexColor('#f50')).toBe('#FF5500');
    expect(normalizeHexColor('abc')).toBe('#AABBCC');
    expect(normalizeHexColor('#12')).toBeNull();
    expect(normalizeHexColor('#ZZZZZZ')).toBeNull();
    expect(normalizeHexColor('')).toBeNull();
  });

  it('2. Round-trips HSV <-> HEX conversions accurately and builds valid gradient stops', () => {
    expect(HUE_SPECTRUM_STOPS.length).toBeGreaterThanOrEqual(6);
    for (const stop of HUE_SPECTRUM_STOPS) {
      expect(normalizeHexColor(stop)).not.toBeNull();
    }

    const sampleHexes = ['#FF0000', '#00FF00', '#0000FF', '#0EA5E9', '#FF85AB', '#F59E0B'];
    for (const hex of sampleHexes) {
      const hsv = hexToHsv(hex);
      const rebuilt = hsvToHex(hsv.h, hsv.s, hsv.v);
      expect(normalizeHexColor(rebuilt)).toBeTruthy();
      const rebuiltHsv = hexToHsv(rebuilt);
      expect(Math.abs(rebuiltHsv.h - hsv.h)).toBeLessThanOrEqual(2);
      expect(Math.abs(rebuiltHsv.s - hsv.s)).toBeLessThanOrEqual(2);
      expect(Math.abs(rebuiltHsv.v - hsv.v)).toBeLessThanOrEqual(2);
    }

    expect(rgbToHsv(255, 0, 0)).toEqual({ h: 0, s: 100, v: 100 });
    const mid = toneSliderToSv(0.5);
    expect(svToToneSlider(mid.s, mid.v)).toBeCloseTo(0.5, 1);

    const toneStops = getToneGradientStops(210);
    expect(toneStops).toHaveLength(3);
    for (const s of toneStops) {
      expect(normalizeHexColor(s)).not.toBeNull();
    }
  });

  it('3. Defaults to each character accent, overrides cleanly with any custom HEX, and resets back', () => {
    for (const charId of CHARACTER_IDS) {
      const defLight = getTheme('light', null, charId);
      expect(defLight.customAccent).toBeNull();
      expect(defLight.characterId).toBe(charId);
      expect(normalizeHexColor(getCharacterDefaultAccent(charId, 'light'))).not.toBeNull();

      const customHex = '#2DD4BF';
      const overridden = getTheme('dark', customHex, charId);
      expect(overridden.characterId).toBe(charId);
      expect(overridden.characterMotif).toBe(defLight.characterMotif);
      expect(overridden.customAccent).toBeTruthy();

      const widgetTokens = getWidgetThemeTokens(overridden, customHex);
      expect(widgetTokens.characterId).toBe(charId);
      expect(widgetTokens.accentPresetId).toBe('custom');
      expect(widgetTokens.primary).toBe(overridden.primary);
    }
  });

  it('4. Passes full WCAG 2.1 AA audits for arbitrary custom HEX colors across App & Widgets', () => {
    const customHexes = ['#2DD4BF', '#E11D48', '#7C3AED', '#FACC15', '#000000', '#FFFFFF'];
    for (const mode of ['light', 'dark'] as const) {
      for (const hex of customHexes) {
        const theme = getTheme(mode, hex, 'mochi');
        for (const e of auditThemeContrast(theme)) {
          expect(e.pass, `APP ${mode} ${hex} ${e.pair}`).toBe(true);
        }
        for (const e of auditWidgetThemeContrast(theme, hex)) {
          expect(e.pass, `WIDGET ${mode} ${hex} ${e.pair}`).toBe(true);
        }
      }
    }
  });

  it('5. Propagates custom colors to Android Widgets, Alarm Activity, and Notifications', () => {
    const widgetThemeKt = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedWidgetTheme.kt'),
      'utf8'
    );
    expect(widgetThemeKt).toContain('createInkCardBitmap');
    expect(widgetThemeKt).toContain('applyDynamicCardBackground');

    const alarmKt = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedAlarmActivity.kt'),
      'utf8'
    );
    expect(alarmKt).toContain('applyThemeColors');
    expect(alarmKt).toContain('AwakenedWidgetTheme.resolve');

    const schedulerKt = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedScheduler.kt'),
      'utf8'
    );
    expect(schedulerKt).toContain('.setColor(theme.primary)');
  });
});
