#!/usr/bin/env node
/**
 * Single-Source-of-Truth Character SVG & Android VectorDrawable Generator
 *
 * Reads the canonical vector definitions directly from:
 *   - src/app/theme.ts (CHARACTER_IDS, CHARACTER_PALETTES)
 *   - src/features/characters/characterShapes.ts (CHARACTER_MOODS, buildCharacterShapes, renderCharacterSvg)
 *
 * Generates:
 *   1. assets/characters/svg/<char>_<mood>.svg          (36 canonical SVGs)
 *   2. assets/characters/svg/<char>_rank_m.svg          (6 evolved Rank M SVGs)
 *   3. android/app/src/main/res/drawable/ic_char_<char>_<mood>.xml  (36 Android VectorDrawables)
 *   4. android/app/src/main/res/drawable/ic_char_<char>_rank_m.xml  (6 Android VectorDrawables)
 *
 * Run via: npm run sync:characters
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  CHARACTER_IDS,
  CHARACTER_PALETTES,
  CHARACTER_THEME_SEEDS,
} from '../src/app/theme.ts';
import {
  CHARACTER_MOODS,
  buildCharacterShapes,
  renderCharacterSvg,
} from '../src/features/characters/characterShapes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SVG_OUT_DIR = path.join(ROOT, 'assets/characters/svg');
const ANDROID_RES_DIR = path.join(ROOT, 'android/app/src/main/res');
const ANDROID_DRAWABLE_DIR = path.join(ANDROID_RES_DIR, 'drawable');
const MIPMAP_ANYDPI_DIR = path.join(ANDROID_RES_DIR, 'mipmap-anydpi');
const MIPMAP_ANYDPI_V26_DIR = path.join(ANDROID_RES_DIR, 'mipmap-anydpi-v26');

const AUTO_GEN_HEADER =
  '<!-- AUTO-GENERATED from src/features/characters/characterShapes.ts by scripts/generate-character-assets.mjs — DO NOT EDIT MANUALLY -->';

function num(v) {
  return Number(v.toFixed(2));
}

function shapeToPathData(s) {
  if (s.type === 'path') {
    return s.d.trim();
  }
  if (s.type === 'circle') {
    const cx = s.cx;
    const cy = s.cy;
    const r = s.r;
    return `M ${num(cx - r)},${num(cy)} A ${num(r)},${num(r)} 0 1,0 ${num(cx + r)},${num(cy)} A ${num(r)},${num(r)} 0 1,0 ${num(cx - r)},${num(cy)} Z`;
  }
  if (s.type === 'ellipse') {
    const cx = s.cx;
    const cy = s.cy;
    const rx = s.rx;
    const ry = s.ry;
    return `M ${num(cx - rx)},${num(cy)} A ${num(rx)},${num(ry)} 0 1,0 ${num(cx + rx)},${num(cy)} A ${num(rx)},${num(ry)} 0 1,0 ${num(cx - rx)},${num(cy)} Z`;
  }
  if (s.type === 'rect') {
    const x = s.x;
    const y = s.y;
    const w = s.width;
    const h = s.height;
    const r = Math.min(s.rx ?? 0, w / 2, h / 2);
    if (r > 0) {
      return [
        `M ${num(x + r)},${num(y)}`,
        `H ${num(x + w - r)}`,
        `A ${num(r)},${num(r)} 0 0,1 ${num(x + w)},${num(y + r)}`,
        `V ${num(y + h - r)}`,
        `A ${num(r)},${num(r)} 0 0,1 ${num(x + w - r)},${num(y + h)}`,
        `H ${num(x + r)}`,
        `A ${num(r)},${num(r)} 0 0,1 ${num(x)},${num(y + h - r)}`,
        `V ${num(y + r)}`,
        `A ${num(r)},${num(r)} 0 0,1 ${num(x + r)},${num(y)}`,
        'Z',
      ].join(' ');
    }
    return `M ${num(x)},${num(y)} H ${num(x + w)} V ${num(y + h)} H ${num(x)} Z`;
  }
  if (s.type === 'polygon') {
    const coords = s.points
      .trim()
      .split(/\s+/)
      .map((pair) => pair.split(',').map((n) => num(Number(n))));
    if (coords.length === 0) return '';
    return (
      coords.map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'} ${px},${py}`).join(' ') + ' Z'
    );
  }
  return '';
}

function buildPathNodes(shapes, indent = '    ') {
  return shapes
    .map((s) => {
      const pathData = shapeToPathData(s);
      if (!pathData) return '';
      const attrs = [`android:pathData="${pathData}"`];
      if (s.fill && s.fill !== 'none') {
        attrs.push(`android:fillColor="${s.fill}"`);
      }
      if (s.fillOpacity !== undefined) {
        attrs.push(`android:fillAlpha="${num(s.fillOpacity)}"`);
      }
      if (s.stroke && s.stroke !== 'none') {
        attrs.push(`android:strokeColor="${s.stroke}"`);
        attrs.push(`android:strokeWidth="${num(s.strokeWidth ?? 3)}"`);
        attrs.push('android:strokeLineCap="round"');
        attrs.push('android:strokeLineJoin="round"');
      }
      return `${indent}<path\n${indent}    ${attrs.join(`\n${indent}    `)} />`;
    })
    .filter(Boolean)
    .join('\n');
}

function buildAndroidVectorXml(shapes, sizeDp = 120) {
  const pathNodes = buildPathNodes(shapes, '    ');
  return `<?xml version="1.0" encoding="utf-8"?>
${AUTO_GEN_HEADER}
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${sizeDp}dp"
    android:height="${sizeDp}dp"
    android:viewportWidth="120"
    android:viewportHeight="120">
${pathNodes}
</vector>
`;
}

/**
 * Generates an Android Adaptive Icon background VectorDrawable (108x108dp)
 * styled with the character's signature light theme tone + subtle center glow.
 */
function buildAdaptiveBgXml(charId) {
  const seed = CHARACTER_THEME_SEEDS[charId].light;
  const pal = CHARACTER_PALETTES[charId];
  return `<?xml version="1.0" encoding="utf-8"?>
${AUTO_GEN_HEADER}
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:pathData="M 0,0 H 108 V 108 H 0 Z"
        android:fillColor="${seed.iconBg}" />
    <path
        android:pathData="M 12,54 A 42,42 0 1,0 96,54 A 42,42 0 1,0 12,54 Z"
        android:fillColor="${pal.aura}"
        android:fillAlpha="0.45" />
</vector>
`;
}

/**
 * Generates an Android Adaptive Icon foreground VectorDrawable (108x108dp),
 * fitting the 120x120 character neatly inside the 66dp safe zone (scale 0.58, centered at 54,54).
 */
function buildAdaptiveFgXml(charId) {
  const palette = CHARACTER_PALETTES[charId];
  const shapes = buildCharacterShapes(charId, palette, 'idle', 'E', 1, {
    includeParticles: false,
    includeShadow: false,
  });
  const pathNodes = buildPathNodes(shapes, '        ');
  return `<?xml version="1.0" encoding="utf-8"?>
${AUTO_GEN_HEADER}
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <group
        android:translateX="19.2"
        android:translateY="19.2"
        android:scaleX="0.58"
        android:scaleY="0.58">
${pathNodes}
    </group>
</vector>
`;
}

/**
 * Generates an Android 13+ Material You Monochrome Adaptive Icon layer (108x108dp).
 * Uses clean high-contrast single-color (#FFFFFF) outlines & facial features inside the 66dp safe zone
 * so the character remains instantly recognizable under any wallpaper tint.
 */
function buildAdaptiveMonoXml(charId) {
  const palette = CHARACTER_PALETTES[charId];
  const shapes = buildCharacterShapes(charId, palette, 'idle', 'E', 1, {
    includeParticles: false,
    includeShadow: false,
  });

  const monoNodes = shapes
    .map((s) => {
      const pathData = shapeToPathData(s);
      if (!pathData) return '';
      // Keep bold outlines as crisp white line-art; keep small facial/feature accents (eyes/nose/mouth) filled white
      const hasStroke = Boolean(s.stroke && s.stroke !== 'none');
      const isHighlightOnly = s.fill === palette.highlight || s.fill === palette.shade || s.fill === palette.belly || s.fill === palette.ruff;
      if (isHighlightOnly && !hasStroke) return '';
      if (s.fill === palette.blush || s.fill === palette.eyeGleam || s.fill === palette.pupil) return '';

      const attrs = [`android:pathData="${pathData}"`];
      if (hasStroke) {
        const w = Math.max(4.4, Number(s.strokeWidth ?? 3.5));
        attrs.push('android:strokeColor="#FFFFFF"');
        attrs.push(`android:strokeWidth="${num(w)}"`);
        attrs.push('android:strokeLineCap="round"');
        attrs.push('android:strokeLineJoin="round"');
      } else if (s.fill && s.fill !== 'none') {
        attrs.push('android:fillColor="#FFFFFF"');
      } else {
        return '';
      }
      return `        <path\n            ${attrs.join('\n            ')} />`;
    })
    .filter(Boolean)
    .join('\n');

  return `<?xml version="1.0" encoding="utf-8"?>
${AUTO_GEN_HEADER}
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <group
        android:translateX="21.6"
        android:translateY="21.6"
        android:scaleX="0.54"
        android:scaleY="0.54">
${monoNodes}
    </group>
</vector>
`;
}

/**
 * Generates API 24-25 fallback vector mipmap combining background + centered character.
 */
function buildLegacyMipmapVectorXml(charId) {
  const seed = CHARACTER_THEME_SEEDS[charId].light;
  const palette = CHARACTER_PALETTES[charId];
  const shapes = buildCharacterShapes(charId, palette, 'idle', 'E', 1, {
    includeParticles: false,
    includeShadow: false,
  });
  const pathNodes = buildPathNodes(shapes, '        ');
  return `<?xml version="1.0" encoding="utf-8"?>
${AUTO_GEN_HEADER}
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:pathData="M 18,0 H 90 A 18,18 0 0,1 108,18 V 90 A 18,18 0 0,1 90,108 H 18 A 18,18 0 0,1 0,90 V 18 A 18,18 0 0,1 18,0 Z"
        android:fillColor="${seed.iconBg}" />
    <group
        android:translateX="12"
        android:translateY="12"
        android:scaleX="0.7"
        android:scaleY="0.7">
${pathNodes}
    </group>
</vector>
`;
}

function buildAdaptiveIconXml(charId) {
  return `<?xml version="1.0" encoding="utf-8"?>
${AUTO_GEN_HEADER}
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_${charId}_bg" />
    <foreground android:drawable="@drawable/ic_launcher_${charId}_fg" />
    <monochrome android:drawable="@drawable/ic_launcher_${charId}_mono" />
</adaptive-icon>
`;
}

function writeUtf8(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

let svgCount = 0;
let xmlCount = 0;

for (const charId of CHARACTER_IDS) {
  const palette = CHARACTER_PALETTES[charId];
  for (const mood of CHARACTER_MOODS) {
    const svg = renderCharacterSvg(charId, palette, mood, 'E', 1);
    writeUtf8(path.join(SVG_OUT_DIR, `${charId}_${mood}.svg`), svg);
    svgCount += 1;

    const shapes = buildCharacterShapes(charId, palette, mood, 'E', 1);
    const xml = buildAndroidVectorXml(shapes);
    writeUtf8(path.join(ANDROID_DRAWABLE_DIR, `ic_char_${charId}_${mood}.xml`), xml);
    xmlCount += 1;
  }

  // Evolved Rank M master SVG + Android VectorDrawable
  const rankMSvg = renderCharacterSvg(charId, palette, 'proud', 'M', 80);
  writeUtf8(path.join(SVG_OUT_DIR, `${charId}_rank_m.svg`), rankMSvg);
  svgCount += 1;

  const rankMShapes = buildCharacterShapes(charId, palette, 'proud', 'M', 80);
  writeUtf8(
    path.join(ANDROID_DRAWABLE_DIR, `ic_char_${charId}_rank_m.xml`),
    buildAndroidVectorXml(rankMShapes)
  );
  xmlCount += 1;

  // Phase 6: Adaptive Icon (background + foreground + Android 13+ monochrome) + API 24-25 fallback
  writeUtf8(path.join(ANDROID_DRAWABLE_DIR, `ic_launcher_${charId}_bg.xml`), buildAdaptiveBgXml(charId));
  writeUtf8(path.join(ANDROID_DRAWABLE_DIR, `ic_launcher_${charId}_fg.xml`), buildAdaptiveFgXml(charId));
  writeUtf8(path.join(ANDROID_DRAWABLE_DIR, `ic_launcher_${charId}_mono.xml`), buildAdaptiveMonoXml(charId));
  writeUtf8(path.join(MIPMAP_ANYDPI_DIR, `ic_launcher_${charId}.xml`), buildLegacyMipmapVectorXml(charId));
  writeUtf8(path.join(MIPMAP_ANYDPI_V26_DIR, `ic_launcher_${charId}.xml`), buildAdaptiveIconXml(charId));
}

console.log(
  `Generated ${svgCount} canonical character SVGs, ${xmlCount} Android VectorDrawables, and ${CHARACTER_IDS.length} Adaptive+Monochrome App Icons.`
);
