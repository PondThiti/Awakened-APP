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
import { CHARACTER_IDS, CHARACTER_PALETTES } from '../src/app/theme.ts';
import {
  CHARACTER_MOODS,
  buildCharacterShapes,
  renderCharacterSvg,
} from '../src/features/characters/characterShapes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SVG_OUT_DIR = path.join(ROOT, 'assets/characters/svg');
const ANDROID_DRAWABLE_DIR = path.join(ROOT, 'android/app/src/main/res/drawable');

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

function buildAndroidVectorXml(shapes, sizeDp = 120) {
  const pathNodes = shapes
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
      return `    <path\n        ${attrs.join('\n        ')} />`;
    })
    .filter(Boolean)
    .join('\n');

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
}

console.log(
  `Generated ${svgCount} canonical character SVGs in assets/characters/svg/ and ${xmlCount} Android VectorDrawables in android/app/src/main/res/drawable/.`
);
