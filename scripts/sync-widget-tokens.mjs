#!/usr/bin/env node
/**
 * Single-Source-of-Truth Widget Token & Icon Generator
 *
 * Reads semantic colors, radii, stroke widths, and shadow offsets directly from
 * `src/app/theme.ts` and generates Android native resources:
 *   - android/app/src/main/res/values/colors.xml         (Light default / DayNight day)
 *   - android/app/src/main/res/values-night/colors.xml   (Dark / DayNight night)
 *   - android/app/src/main/res/values/widget_tokens.xml  (Explicit light/dark tokens + dimens)
 *   - android/app/src/main/res/drawable/widget_*.xml     (InkCard vector shapes)
 *   - android/app/src/main/res/drawable-xxhdpi/ic_widget_*.png (Exact app icons from assets/icons/png/)
 *
 * Run via: npm run sync:widget-tokens
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  CHARACTER_IDS,
  CUSTOM_ACCENT_PRESETS,
  DARK_THEME,
  LIGHT_THEME,
  WIDGET_METRICS,
  auditWidgetThemeContrast,
  getTheme,
  getWidgetThemeTokens,
} from '../src/app/theme.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const RES_DIR = path.join(ROOT, 'android/app/src/main/res');

const AUTO_GEN_HEADER =
  '<!-- AUTO-GENERATED from src/app/theme.ts by scripts/sync-widget-tokens.mjs — DO NOT EDIT MANUALLY -->';

function assertContrastPass(label, theme, rawAccent = null) {
  const results = auditWidgetThemeContrast(theme, rawAccent);
  const failed = results.filter((r) => !r.pass);
  if (failed.length > 0) {
    const details = failed
      .map((f) => `  - ${f.pair}: ${f.fg} on ${f.bg} = ${f.ratio}:1 (< ${f.required}:1)`)
      .join('\n');
    throw new Error(`WCAG contrast check failed for ${label}:\n${details}`);
  }
}

const lightTokens = getWidgetThemeTokens(LIGHT_THEME);
const darkTokens = getWidgetThemeTokens(DARK_THEME);

assertContrastPass('LIGHT_THEME', LIGHT_THEME);
assertContrastPass('DARK_THEME', DARK_THEME);

const darkAccentPresets = [];
for (const preset of CUSTOM_ACCENT_PRESETS) {
  if (!preset.color) continue;
  const themedLight = getTheme('light', preset.color);
  const themedDark = getTheme('dark', preset.color);
  assertContrastPass(`LIGHT+${preset.id}`, themedLight, preset.color);
  assertContrastPass(`DARK+${preset.id}`, themedDark, preset.color);
  darkAccentPresets.push({
    id: preset.id,
    tokens: getWidgetThemeTokens(themedDark, preset.color),
  });
}

const characterWidgetThemes = [];
for (const charId of CHARACTER_IDS) {
  if (charId === 'inky') continue;
  const charLight = getTheme('light', null, charId);
  const charDark = getTheme('dark', null, charId);
  assertContrastPass(`CHAR_LIGHT_${charId}`, charLight);
  assertContrastPass(`CHAR_DARK_${charId}`, charDark);
  characterWidgetThemes.push({
    id: charId,
    light: getWidgetThemeTokens(charLight),
    dark: getWidgetThemeTokens(charDark),
  });
}

function buildDayNightColorsXml(theme, w, comment) {
  return `<?xml version="1.0" encoding="utf-8"?>
${AUTO_GEN_HEADER}
<!-- ${comment} -->
<resources>
  <color name="splashscreen_background">${DARK_THEME.background}</color>
  <color name="colorPrimary">${w.primary}</color>
  <color name="colorPrimaryDark">${DARK_THEME.background}</color>
  <color name="app_window_bg">${theme.background}</color>
  <color name="app_hint_text">${theme.placeholder}</color>

  <!-- Centralized WCAG 2.1 AA Widget & Native Alarm Semantic Tokens -->
  <color name="widget_bg">${w.windowBg}</color>
  <color name="widget_surface">${w.cardBg}</color>
  <color name="widget_surface_variant">${w.cellBg}</color>
  <color name="widget_border">${w.cardBorder}</color>
  <color name="widget_cell_border">${w.cellBorder}</color>
  <color name="widget_shadow">${w.cardShadow}</color>
  <color name="widget_primary">${w.primary}</color>
  <color name="widget_accent">${w.accent}</color>
  <color name="widget_primary_container">${w.primaryContainer}</color>
  <color name="widget_on_primary_container">${w.onPrimaryContainer}</color>
  <color name="widget_success">${w.success}</color>
  <color name="widget_warning">${w.warning}</color>
  <color name="widget_error">${w.error}</color>
  <color name="widget_on_surface">${w.onSurface}</color>
  <color name="widget_on_surface_variant">${w.onSurfaceVariant}</color>
  <color name="widget_on_surface_muted">${w.onSurfaceMuted}</color>
  <color name="widget_progress_track">${w.progressTrack}</color>
  <color name="widget_progress_fill">${w.progressFill}</color>
  <color name="widget_tier_bronze">${w.tierBronze}</color>
  <color name="widget_tier_silver">${w.tierSilver}</color>
  <color name="widget_tier_gold">${w.tierGold}</color>
  <color name="widget_tier_legend">${w.tierLegend}</color>
  <color name="alarm_on_primary">${w.onPrimary}</color>
</resources>
`;
}

function buildExplicitWidgetTokensXml() {
  const darkPresetBorderLines = darkAccentPresets
    .map(
      (p) =>
        `  <color name="widget_dark_border_${p.id}">${p.tokens.cardBorder}</color>`
    )
    .join('\n');

  const charCellColorLines = characterWidgetThemes
    .map(
      (c) =>
        `  <color name="widget_char_${c.id}_light_cell">${c.light.cellBg}</color>\n` +
        `  <color name="widget_char_${c.id}_light_cell_border">${c.light.cellBorder}</color>\n` +
        `  <color name="widget_char_${c.id}_dark_cell">${c.dark.cellBg}</color>\n` +
        `  <color name="widget_char_${c.id}_dark_cell_border">${c.dark.cellBorder}</color>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="utf-8"?>
${AUTO_GEN_HEADER}
<!-- Explicit Light/Dark widget palettes & InkCard geometry tokens for in-app theme override -->
<resources>
  <!-- InkCard Geometry Tokens (matched to src/app/theme.ts radius / stroke / hardShadow) -->
  <dimen name="widget_card_radius">${WIDGET_METRICS.cardRadiusDp}dp</dimen>
  <dimen name="widget_cell_radius">${WIDGET_METRICS.cellRadiusDp}dp</dimen>
  <dimen name="widget_pill_radius">${WIDGET_METRICS.pillRadiusDp}dp</dimen>
  <dimen name="widget_progress_radius">${WIDGET_METRICS.progressRadiusDp}dp</dimen>
  <dimen name="widget_stroke_width">${WIDGET_METRICS.strokeDp}dp</dimen>
  <dimen name="widget_shadow_offset">${WIDGET_METRICS.shadowOffsetDp}dp</dimen>

  <!-- Explicit Light Theme Widget Palette -->
  <color name="widget_light_bg">${lightTokens.windowBg}</color>
  <color name="widget_light_surface">${lightTokens.cardBg}</color>
  <color name="widget_light_surface_variant">${lightTokens.cellBg}</color>
  <color name="widget_light_border">${lightTokens.cardBorder}</color>
  <color name="widget_light_cell_border">${lightTokens.cellBorder}</color>
  <color name="widget_light_shadow">${lightTokens.cardShadow}</color>
  <color name="widget_light_primary">${lightTokens.primary}</color>
  <color name="widget_light_on_primary">${lightTokens.onPrimary}</color>
  <color name="widget_light_accent">${lightTokens.accent}</color>
  <color name="widget_light_primary_container">${lightTokens.primaryContainer}</color>
  <color name="widget_light_on_primary_container">${lightTokens.onPrimaryContainer}</color>
  <color name="widget_light_success">${lightTokens.success}</color>
  <color name="widget_light_warning">${lightTokens.warning}</color>
  <color name="widget_light_error">${lightTokens.error}</color>
  <color name="widget_light_on_surface">${lightTokens.onSurface}</color>
  <color name="widget_light_on_surface_variant">${lightTokens.onSurfaceVariant}</color>
  <color name="widget_light_on_surface_muted">${lightTokens.onSurfaceMuted}</color>
  <color name="widget_light_progress_track">${lightTokens.progressTrack}</color>
  <color name="widget_light_progress_fill">${lightTokens.progressFill}</color>
  <color name="widget_light_tier_bronze">${lightTokens.tierBronze}</color>
  <color name="widget_light_tier_silver">${lightTokens.tierSilver}</color>
  <color name="widget_light_tier_gold">${lightTokens.tierGold}</color>
  <color name="widget_light_tier_legend">${lightTokens.tierLegend}</color>

  <!-- Explicit Dark Theme Widget Palette -->
  <color name="widget_dark_bg">${darkTokens.windowBg}</color>
  <color name="widget_dark_surface">${darkTokens.cardBg}</color>
  <color name="widget_dark_surface_variant">${darkTokens.cellBg}</color>
  <color name="widget_dark_border">${darkTokens.cardBorder}</color>
  <color name="widget_dark_cell_border">${darkTokens.cellBorder}</color>
  <color name="widget_dark_shadow">${darkTokens.cardShadow}</color>
  <color name="widget_dark_primary">${darkTokens.primary}</color>
  <color name="widget_dark_on_primary">${darkTokens.onPrimary}</color>
  <color name="widget_dark_accent">${darkTokens.accent}</color>
  <color name="widget_dark_primary_container">${darkTokens.primaryContainer}</color>
  <color name="widget_dark_on_primary_container">${darkTokens.onPrimaryContainer}</color>
  <color name="widget_dark_success">${darkTokens.success}</color>
  <color name="widget_dark_warning">${darkTokens.warning}</color>
  <color name="widget_dark_error">${darkTokens.error}</color>
  <color name="widget_dark_on_surface">${darkTokens.onSurface}</color>
  <color name="widget_dark_on_surface_variant">${darkTokens.onSurfaceVariant}</color>
  <color name="widget_dark_on_surface_muted">${darkTokens.onSurfaceMuted}</color>
  <color name="widget_dark_progress_track">${darkTokens.progressTrack}</color>
  <color name="widget_dark_progress_fill">${darkTokens.progressFill}</color>
  <color name="widget_dark_tier_bronze">${darkTokens.tierBronze}</color>
  <color name="widget_dark_tier_silver">${darkTokens.tierSilver}</color>
  <color name="widget_dark_tier_gold">${darkTokens.tierGold}</color>
  <color name="widget_dark_tier_legend">${darkTokens.tierLegend}</color>

  <!-- Dark Mode Custom Accent Card Border Tokens -->
${darkPresetBorderLines}

  <!-- Character Theme Cell Surface Tokens -->
${charCellColorLines}
</resources>
`;
}

function buildInkCardDrawable(surfaceColorRef, borderColorRef, shadowColorRef) {
  return `<?xml version="1.0" encoding="utf-8"?>
${AUTO_GEN_HEADER}
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <!-- Crisp InkCard hard offset shadow -->
    <item
        android:left="@dimen/widget_shadow_offset"
        android:top="@dimen/widget_shadow_offset">
        <shape android:shape="rectangle">
            <solid android:color="${shadowColorRef}" />
            <corners android:radius="@dimen/widget_card_radius" />
        </shape>
    </item>
    <!-- Main InkCard surface + outline -->
    <item
        android:right="@dimen/widget_shadow_offset"
        android:bottom="@dimen/widget_shadow_offset">
        <shape android:shape="rectangle">
            <solid android:color="${surfaceColorRef}" />
            <stroke
                android:width="@dimen/widget_stroke_width"
                android:color="${borderColorRef}" />
            <corners android:radius="@dimen/widget_card_radius" />
        </shape>
    </item>
</layer-list>
`;
}

function buildCellDrawable(bgColorRef, borderColorRef) {
  return `<?xml version="1.0" encoding="utf-8"?>
${AUTO_GEN_HEADER}
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="${bgColorRef}" />
    <stroke
        android:width="1dp"
        android:color="${borderColorRef}" />
    <corners android:radius="@dimen/widget_cell_radius" />
</shape>
`;
}

function buildProgressDrawable() {
  return `<?xml version="1.0" encoding="utf-8"?>
${AUTO_GEN_HEADER}
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:id="@android:id/background">
        <shape android:shape="rectangle">
            <solid android:color="@color/widget_progress_track" />
            <stroke android:width="1dp" android:color="@color/widget_cell_border" />
            <corners android:radius="@dimen/widget_progress_radius" />
        </shape>
    </item>
    <item android:id="@android:id/progress">
        <clip>
            <shape android:shape="rectangle">
                <solid android:color="@color/widget_progress_fill" />
                <corners android:radius="@dimen/widget_progress_radius" />
            </shape>
        </clip>
    </item>
</layer-list>
`;
}

function writeUtf8(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

// 1. Write Day/Night colors.xml & explicit widget_tokens.xml
writeUtf8(
  path.join(RES_DIR, 'values/colors.xml'),
  buildDayNightColorsXml(LIGHT_THEME, lightTokens, 'Awakened Light Theme (default day resources)')
);
writeUtf8(
  path.join(RES_DIR, 'values-night/colors.xml'),
  buildDayNightColorsXml(DARK_THEME, darkTokens, 'Awakened Dark Theme (night resources)')
);
writeUtf8(
  path.join(RES_DIR, 'values/widget_tokens.xml'),
  buildExplicitWidgetTokensXml()
);

// 2. Write InkCard & Cell vector drawables
const drawableDir = path.join(RES_DIR, 'drawable');
writeUtf8(
  path.join(drawableDir, 'widget_bg.xml'),
  buildInkCardDrawable('@color/widget_surface', '@color/widget_border', '@color/widget_shadow')
);
writeUtf8(
  path.join(drawableDir, 'widget_card_bg_light.xml'),
  buildInkCardDrawable(
    '@color/widget_light_surface',
    '@color/widget_light_border',
    '@color/widget_light_shadow'
  )
);
writeUtf8(
  path.join(drawableDir, 'widget_card_bg_dark.xml'),
  buildInkCardDrawable(
    '@color/widget_dark_surface',
    '@color/widget_dark_border',
    '@color/widget_dark_shadow'
  )
);

for (const preset of darkAccentPresets) {
  writeUtf8(
    path.join(drawableDir, `widget_card_bg_dark_${preset.id}.xml`),
    buildInkCardDrawable(
      '@color/widget_dark_surface',
      `@color/widget_dark_border_${preset.id}`,
      '@color/widget_dark_shadow'
    )
  );
}

writeUtf8(
  path.join(drawableDir, 'widget_cell_bg.xml'),
  buildCellDrawable('@color/widget_surface_variant', '@color/widget_cell_border')
);
writeUtf8(
  path.join(drawableDir, 'widget_cell_bg_light.xml'),
  buildCellDrawable('@color/widget_light_surface_variant', '@color/widget_light_cell_border')
);
writeUtf8(
  path.join(drawableDir, 'widget_cell_bg_dark.xml'),
  buildCellDrawable('@color/widget_dark_surface_variant', '@color/widget_dark_cell_border')
);
for (const c of characterWidgetThemes) {
  writeUtf8(
    path.join(drawableDir, `widget_cell_bg_${c.id}_light.xml`),
    buildCellDrawable(`@color/widget_char_${c.id}_light_cell`, `@color/widget_char_${c.id}_light_cell_border`)
  );
  writeUtf8(
    path.join(drawableDir, `widget_cell_bg_${c.id}_dark.xml`),
    buildCellDrawable(`@color/widget_char_${c.id}_dark_cell`, `@color/widget_char_${c.id}_dark_cell_border`)
  );
}
writeUtf8(path.join(drawableDir, 'widget_progress.xml'), buildProgressDrawable());

// 3. Copy exact app icons (96x96 transparent tintable PNGs) for Android widgets
const iconNames = [
  'quest',
  'clock',
  'fire',
  'trophy',
  'water',
  'check',
  'lock',
  'bolt',
  'crown',
  'star',
  'meal',
];
const iconSrcDir = path.join(ROOT, 'assets/icons/png');
const iconDstDir = path.join(RES_DIR, 'drawable-xxhdpi');
fs.mkdirSync(iconDstDir, { recursive: true });

for (const name of iconNames) {
  const src = path.join(iconSrcDir, `${name}.png`);
  const dst = path.join(iconDstDir, `ic_widget_${name}.png`);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing app icon source: ${src}`);
  }
  fs.copyFileSync(src, dst);
}

console.log(
  `Synced widget tokens (Light + Dark + ${darkAccentPresets.length} accent presets) and ${iconNames.length} app icons to Android res/.`
);
