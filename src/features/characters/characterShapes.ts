import type { CharacterId } from '../../core/engine/types';
import type { CharacterSvgPalette } from '../../app/theme';

/**
 * Canonical Vector Source of Truth for Awakened's 6 Companion Characters.
 * Pure vector primitives on a 120x120 viewBox — shared across:
 *   1. React Native runtime (`react-native-svg` via CharacterSvg.tsx)
 *   2. Canonical SVG master files (`assets/characters/svg/*.svg`)
 *   3. Android VectorDrawable XML (`android/app/src/main/res/drawable/ic_char_*.xml`)
 *   4. Android Adaptive & Monochrome Launcher Icons (Phase 6)
 *
 * ZERO hardcoded colors: all colors are passed via `CharacterSvgPalette` from `src/app/theme.ts`.
 */

export type CharacterMood = 'idle' | 'happy' | 'sleep' | 'dizzy' | 'calm' | 'proud';

export const CHARACTER_MOODS: readonly CharacterMood[] = [
  'idle',
  'happy',
  'sleep',
  'dizzy',
  'calm',
  'proud',
] as const;

export interface BaseShapeStyle {
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  strokeWidth?: number;
  strokeDasharray?: string;
}

export type CharacterShape =
  | ({ type: 'path'; d: string } & BaseShapeStyle)
  | ({ type: 'circle'; cx: number; cy: number; r: number } & BaseShapeStyle)
  | ({ type: 'ellipse'; cx: number; cy: number; rx: number; ry: number } & BaseShapeStyle)
  | ({ type: 'rect'; x: number; y: number; width: number; height: number; rx?: number } & BaseShapeStyle)
  | ({ type: 'polygon'; points: string } & BaseShapeStyle);

export interface RankEvolutionStage {
  idx: number;
  hasAura: boolean;
  solidAura: boolean;
  hasCrestBoost: boolean;
  hasCrown: boolean;
  particleCount: number;
}

const RANK_ORDER = ['E', 'D', 'C', 'B', 'A', 'S', 'SS', 'M'] as const;

export function getRankStage(rankId: string = 'E', level: number = 1): RankEvolutionStage {
  const rankIdx = Math.max(0, RANK_ORDER.indexOf(rankId as (typeof RANK_ORDER)[number]));
  const levelBoost = level >= 25 ? 3 : level >= 5 ? 1 : 0;
  const idx = Math.max(rankIdx, levelBoost);
  return {
    idx,
    hasAura: idx >= 3,
    solidAura: idx >= 5,
    hasCrestBoost: idx >= 4,
    hasCrown: idx >= 6 || rankId === 'SS' || rankId === 'M',
    particleCount: idx === 0 ? 1 : idx <= 2 ? 2 : idx <= 4 ? 3 : 4,
  };
}

function buildSakuraFlower(
  cx: number,
  cy: number,
  r: number,
  fill: string,
  centerFill: string,
  outline: string
): CharacterShape[] {
  const shapes: CharacterShape[] = [];
  for (let i = 0; i < 5; i++) {
    const angle = (-90 + i * 72) * (Math.PI / 180);
    const px = Number((cx + Math.cos(angle) * r * 0.72).toFixed(1));
    const py = Number((cy + Math.sin(angle) * r * 0.72).toFixed(1));
    shapes.push({
      type: 'circle',
      cx: px,
      cy: py,
      r: Number((r * 0.52).toFixed(1)),
      fill,
      stroke: outline,
      strokeWidth: 2,
    });
  }
  shapes.push({
    type: 'circle',
    cx,
    cy,
    r: Number((r * 0.32).toFixed(1)),
    fill: centerFill,
  });
  return shapes;
}

function sparklePath(cx: number, cy: number, r: number): string {
  const ir = Number((r * 0.32).toFixed(2));
  return `M ${cx} ${cy - r} Q ${cx} ${cy - ir} ${cx + r} ${cy} Q ${cx} ${cy + ir} ${cx} ${cy + r} Q ${cx} ${cy + ir} ${cx - r} ${cy} Q ${cx} ${cy - ir} ${cx} ${cy - r} Z`;
}

function buildMotifParticles(
  charId: CharacterId,
  stage: RankEvolutionStage,
  p: CharacterSvgPalette
): CharacterShape[] {
  const shapes: CharacterShape[] = [];
  const slots = [
    { x: 16, y: 34 },
    { x: 104, y: 38 },
    { x: 15, y: 86 },
    { x: 105, y: 86 },
  ].slice(0, stage.particleCount);

  if (stage.hasAura) {
    shapes.push({
      type: 'circle',
      cx: 60,
      cy: 68,
      r: 46,
      fill: p.aura,
      fillOpacity: 0.28,
      stroke: p.accent,
      strokeWidth: stage.solidAura ? 2.8 : 2.2,
      strokeDasharray: stage.solidAura ? undefined : '6 5',
    });
  }

  for (let i = 0; i < slots.length; i++) {
    const { x, y } = slots[i];
    if (charId === 'inky') {
      const col = i % 2 === 0 ? p.body : p.accent;
      shapes.push({
        type: 'path',
        d: `M ${x} ${y - 6} C ${x + 5} ${y}, ${x + 5} ${y + 6}, ${x} ${y + 6} C ${x - 5} ${y + 6}, ${x - 5} ${y}, ${x} ${y - 6} Z`,
        fill: col,
        stroke: p.outline,
        strokeWidth: 2.2,
      });
    } else if (charId === 'mochi') {
      const col = i % 2 === 0 ? p.accent : p.accentSoft;
      shapes.push({
        type: 'path',
        d: `M ${x} ${y - 5} C ${x + 5} ${y - 3}, ${x + 6} ${y + 4}, ${x} ${y + 5} C ${x - 6} ${y + 4}, ${x - 5} ${y - 3}, ${x} ${y - 5} Z`,
        fill: col,
        stroke: p.outline,
        strokeWidth: 2,
      });
    } else if (charId === 'sprout') {
      const col = i % 2 === 0 ? p.accent : p.accentDeep;
      shapes.push({
        type: 'path',
        d: `M ${x - 5} ${y + 3} Q ${x - 3} ${y - 5} ${x + 6} ${y - 4} Q ${x + 4} ${y + 5} ${x - 5} ${y + 3} Z`,
        fill: col,
        stroke: p.outline,
        strokeWidth: 2,
      });
    } else if (charId === 'nyx') {
      if (i % 2 === 0) {
        shapes.push({
          type: 'path',
          d: sparklePath(x, y, 5.5),
          fill: p.moon,
          stroke: p.outline,
          strokeWidth: 1.8,
        });
      } else {
        shapes.push({
          type: 'path',
          d: `M ${x + 2} ${y - 5} A 5.5 5.5 0 1 0 ${x + 2} ${y + 5} A 4 4 0 1 1 ${x + 2} ${y - 5} Z`,
          fill: p.accent,
          stroke: p.outline,
          strokeWidth: 1.8,
        });
      }
    } else if (charId === 'volt') {
      if (i % 2 === 0) {
        shapes.push({
          type: 'path',
          d: `M ${x + 1} ${y - 6} L ${x - 4} ${y + 1} L ${x} ${y + 1} L ${x - 1} ${y + 6} L ${x + 4} ${y - 1} L ${x} ${y - 1} Z`,
          fill: p.accent,
          stroke: p.outline,
          strokeWidth: 1.7,
        });
      } else {
        shapes.push({
          type: 'rect',
          x: x - 3.5,
          y: y - 3.5,
          width: 7,
          height: 7,
          rx: 2,
          fill: p.spark,
          stroke: p.outline,
          strokeWidth: 1.8,
        });
      }
    } else if (charId === 'ember') {
      const col = i % 2 === 0 ? p.accent : p.flameCore;
      shapes.push({
        type: 'path',
        d: `M ${x} ${y - 6} Q ${x + 5} ${y} ${x} ${y + 6} Q ${x - 5} ${y} ${x} ${y - 6} Z`,
        fill: col,
        stroke: p.outline,
        strokeWidth: 1.9,
      });
    }
  }

  return shapes;
}

function buildRankCrown(
  yTop: number,
  fill: string,
  outline: string,
  gemFill: string
): CharacterShape[] {
  return [
    {
      type: 'path',
      d: `M 47 ${yTop + 13} L 45 ${yTop + 2} L 54 ${yTop + 8} L 60 ${yTop} L 66 ${yTop + 8} L 75 ${yTop + 2} L 73 ${yTop + 13} Z`,
      fill,
      stroke: outline,
      strokeWidth: 3,
    },
    {
      type: 'circle',
      cx: 60,
      cy: yTop + 9,
      r: 2.3,
      fill: gemFill,
    },
  ];
}

function buildMoodOverlay(
  mood: CharacterMood,
  p: CharacterSvgPalette,
  outline: string
): CharacterShape[] {
  if (mood === 'sleep') {
    return [
      {
        type: 'path',
        d: 'M 86 24 L 93 24 L 86 31 L 93 31',
        fill: 'none',
        stroke: outline,
        strokeWidth: 4.8,
      },
      {
        type: 'path',
        d: 'M 86 24 L 93 24 L 86 31 L 93 31',
        fill: 'none',
        stroke: p.accent,
        strokeWidth: 2.4,
      },
      {
        type: 'path',
        d: 'M 96 13 L 106 13 L 96 22 L 106 22',
        fill: 'none',
        stroke: outline,
        strokeWidth: 5.2,
      },
      {
        type: 'path',
        d: 'M 96 13 L 106 13 L 96 22 L 106 22',
        fill: 'none',
        stroke: p.accent,
        strokeWidth: 2.8,
      },
    ];
  }
  if (mood === 'dizzy') {
    return [
      {
        type: 'path',
        d: 'M 84 22 C 84 14, 102 14, 102 22 C 102 28, 88 28, 88 22 C 88 18, 97 18, 97 22',
        fill: 'none',
        stroke: outline,
        strokeWidth: 5,
      },
      {
        type: 'path',
        d: 'M 84 22 C 84 14, 102 14, 102 22 C 102 28, 88 28, 88 22 C 88 18, 97 18, 97 22',
        fill: 'none',
        stroke: p.accent,
        strokeWidth: 2.6,
      },
    ];
  }
  if (mood === 'happy' || mood === 'proud') {
    return [
      {
        type: 'path',
        d: sparklePath(94, 42, 6),
        fill: p.accent,
        stroke: outline,
        strokeWidth: 1.6,
      },
      {
        type: 'path',
        d: sparklePath(25, 45, 4.5),
        fill: p.crown,
        stroke: outline,
        strokeWidth: 1.5,
      },
    ];
  }
  return [];
}

function buildFace(
  charId: CharacterId,
  mood: CharacterMood,
  p: CharacterSvgPalette
): CharacterShape[] {
  const shapes: CharacterShape[] = [];

  if (charId === 'volt') {
    const led = p.accent;
    const ledSoft = p.spark;
    if (mood === 'happy') {
      shapes.push(
        { type: 'path', d: 'M 42 69 Q 48 61 54 69', fill: 'none', stroke: led, strokeWidth: 3.8 },
        { type: 'path', d: 'M 66 69 Q 72 61 78 69', fill: 'none', stroke: led, strokeWidth: 3.8 },
        { type: 'path', d: 'M 54 75 Q 60 80 66 75', fill: 'none', stroke: ledSoft, strokeWidth: 2.8 }
      );
    } else if (mood === 'sleep') {
      shapes.push(
        { type: 'path', d: 'M 43 68 L 53 68', fill: 'none', stroke: led, strokeWidth: 3.4 },
        { type: 'path', d: 'M 67 68 L 77 68', fill: 'none', stroke: led, strokeWidth: 3.4 },
        { type: 'circle', cx: 60, cy: 76, r: 2.2, fill: ledSoft }
      );
    } else if (mood === 'dizzy') {
      shapes.push(
        { type: 'path', d: 'M 44 64 L 52 72 M 52 64 L 44 72', fill: 'none', stroke: led, strokeWidth: 3.2 },
        { type: 'path', d: 'M 68 64 L 76 72 M 76 64 L 68 72', fill: 'none', stroke: led, strokeWidth: 3.2 },
        { type: 'path', d: 'M 53 77 Q 56.5 74 60 77 Q 63.5 80 67 77', fill: 'none', stroke: ledSoft, strokeWidth: 2.4 }
      );
    } else if (mood === 'calm') {
      shapes.push(
        { type: 'rect', x: 43, y: 65, width: 10, height: 6, rx: 3, fill: led },
        { type: 'rect', x: 67, y: 65, width: 10, height: 6, rx: 3, fill: led },
        { type: 'path', d: 'M 55 76 L 65 76', fill: 'none', stroke: ledSoft, strokeWidth: 2.6 }
      );
    } else if (mood === 'proud') {
      shapes.push(
        { type: 'path', d: sparklePath(48, 67, 6.2), fill: ledSoft },
        { type: 'path', d: sparklePath(72, 67, 6.2), fill: ledSoft },
        { type: 'path', d: 'M 53 75 Q 60 80 67 75', fill: 'none', stroke: led, strokeWidth: 3 }
      );
    } else {
      shapes.push(
        { type: 'rect', x: 44, y: 62, width: 8, height: 11, rx: 4, fill: led },
        { type: 'rect', x: 68, y: 62, width: 8, height: 11, rx: 4, fill: led },
        { type: 'circle', cx: 46.5, cy: 65, r: 1.6, fill: ledSoft },
        { type: 'circle', cx: 70.5, cy: 65, r: 1.6, fill: ledSoft },
        { type: 'path', d: 'M 55 76 Q 60 79 65 76', fill: 'none', stroke: ledSoft, strokeWidth: 2.5 }
      );
    }
    return shapes;
  }

  const isDarkBody = charId === 'inky' || charId === 'nyx' || charId === 'ember';
  const strokeEye = isDarkBody ? p.eyeFill : p.outline;
  const mouthCol = charId === 'inky' ? p.accent : isDarkBody ? p.eyeFill : p.outline;

  const blushOpacity = charId === 'nyx' ? 0.35 : 0.72;
  shapes.push(
    { type: 'ellipse', cx: 38, cy: 76, rx: 5.5, ry: 3.2, fill: p.blush, fillOpacity: blushOpacity },
    { type: 'ellipse', cx: 82, cy: 76, rx: 5.5, ry: 3.2, fill: p.blush, fillOpacity: blushOpacity }
  );

  if (mood === 'happy') {
    shapes.push(
      { type: 'path', d: 'M 41 70 Q 47 62 53 70', fill: 'none', stroke: strokeEye, strokeWidth: 3.6 },
      { type: 'path', d: 'M 67 70 Q 73 62 79 70', fill: 'none', stroke: strokeEye, strokeWidth: 3.6 }
    );
  } else if (mood === 'sleep') {
    shapes.push(
      { type: 'path', d: 'M 41 69 Q 47 75 53 69', fill: 'none', stroke: strokeEye, strokeWidth: 3.4 },
      { type: 'path', d: 'M 67 69 Q 73 75 79 69', fill: 'none', stroke: strokeEye, strokeWidth: 3.4 }
    );
  } else if (mood === 'dizzy') {
    shapes.push(
      { type: 'path', d: 'M 43 65 L 51 73 M 51 65 L 43 73', fill: 'none', stroke: strokeEye, strokeWidth: 3.2 },
      { type: 'path', d: 'M 69 65 L 77 73 M 77 65 L 69 73', fill: 'none', stroke: strokeEye, strokeWidth: 3.2 }
    );
  } else if (mood === 'calm') {
    shapes.push(
      { type: 'path', d: 'M 41 69 Q 47 73 53 69', fill: 'none', stroke: strokeEye, strokeWidth: 3.2 },
      { type: 'path', d: 'M 67 69 Q 73 73 79 69', fill: 'none', stroke: strokeEye, strokeWidth: 3.2 }
    );
  } else if (mood === 'proud') {
    if (charId === 'nyx') {
      shapes.push(
        { type: 'path', d: 'M 41 66.5 L 54 68 C 53 74.5, 42 74.5, 41 66.5 Z', fill: p.eyeFill, stroke: p.outline, strokeWidth: 1.6 },
        { type: 'path', d: 'M 79 66.5 L 66 68 C 67 74.5, 78 74.5, 79 66.5 Z', fill: p.eyeFill, stroke: p.outline, strokeWidth: 1.6 },
        { type: 'ellipse', cx: 48, cy: 70, rx: 1.8, ry: 3, fill: p.pupil },
        { type: 'ellipse', cx: 72, cy: 70, rx: 1.8, ry: 3, fill: p.pupil },
        { type: 'path', d: sparklePath(46, 68.5, 2.2), fill: p.eyeGleam },
        { type: 'path', d: sparklePath(70, 68.5, 2.2), fill: p.eyeGleam },
        { type: 'path', d: 'M 41 62 Q 47 59 53 61.5', fill: 'none', stroke: p.ruff, strokeWidth: 2.3 },
        { type: 'path', d: 'M 67 61.5 Q 73 59 79 62', fill: 'none', stroke: p.ruff, strokeWidth: 2.3 }
      );
    } else if (charId === 'inky' || charId === 'ember') {
      shapes.push(
        { type: 'ellipse', cx: 47, cy: 69, rx: 5.8, ry: 6.4, fill: p.eyeFill },
        { type: 'ellipse', cx: 73, cy: 69, rx: 5.8, ry: 6.4, fill: p.eyeFill },
        { type: 'circle', cx: 47.5, cy: 69, r: 3.1, fill: p.pupil },
        { type: 'circle', cx: 73.5, cy: 69, r: 3.1, fill: p.pupil },
        { type: 'path', d: sparklePath(45.8, 67, 2.6), fill: p.eyeGleam },
        { type: 'path', d: sparklePath(71.8, 67, 2.6), fill: p.eyeGleam },
        { type: 'path', d: 'M 41 60.5 Q 47 56.5 52.5 59.5', fill: 'none', stroke: strokeEye, strokeWidth: 2.5 },
        { type: 'path', d: 'M 67.5 59.5 Q 73 56.5 79 60.5', fill: 'none', stroke: strokeEye, strokeWidth: 2.5 }
      );
    } else {
      shapes.push(
        { type: 'ellipse', cx: 47, cy: 69, rx: 5.2, ry: 6, fill: p.eyeFill },
        { type: 'ellipse', cx: 73, cy: 69, rx: 5.2, ry: 6, fill: p.eyeFill },
        { type: 'path', d: sparklePath(46, 67.2, 3.1), fill: p.eyeGleam },
        { type: 'path', d: sparklePath(72, 67.2, 3.1), fill: p.eyeGleam },
        { type: 'circle', cx: 49, cy: 71.5, r: 1, fill: p.eyeGleam },
        { type: 'circle', cx: 75, cy: 71.5, r: 1, fill: p.eyeGleam },
        { type: 'path', d: 'M 41 60 Q 47 56.5 52.5 59.5', fill: 'none', stroke: strokeEye, strokeWidth: 2.4 },
        { type: 'path', d: 'M 67.5 59.5 Q 73 56.5 79 60', fill: 'none', stroke: strokeEye, strokeWidth: 2.4 }
      );
    }
  } else {
    if (charId === 'inky') {
      shapes.push(
        { type: 'ellipse', cx: 47, cy: 69, rx: 6, ry: 7.2, fill: p.eyeFill },
        { type: 'ellipse', cx: 73, cy: 69, rx: 6, ry: 7.2, fill: p.eyeFill },
        { type: 'ellipse', cx: 48.5, cy: 69.5, rx: 3, ry: 3.8, fill: p.pupil },
        { type: 'ellipse', cx: 74.5, cy: 69.5, rx: 3, ry: 3.8, fill: p.pupil },
        { type: 'circle', cx: 46, cy: 66.5, r: 1.7, fill: p.eyeGleam },
        { type: 'circle', cx: 72, cy: 66.5, r: 1.7, fill: p.eyeGleam }
      );
    } else if (charId === 'nyx') {
      shapes.push(
        { type: 'path', d: 'M 41 67 L 54 68.5 C 53 75, 42 75, 41 67 Z', fill: p.eyeFill, stroke: p.outline, strokeWidth: 1.6 },
        { type: 'path', d: 'M 79 67 L 66 68.5 C 67 75, 78 75, 79 67 Z', fill: p.eyeFill, stroke: p.outline, strokeWidth: 1.6 },
        { type: 'ellipse', cx: 48, cy: 70.5, rx: 1.8, ry: 3.1, fill: p.pupil },
        { type: 'ellipse', cx: 72, cy: 70.5, rx: 1.8, ry: 3.1, fill: p.pupil },
        { type: 'circle', cx: 46.5, cy: 69.2, r: 1.1, fill: p.eyeGleam },
        { type: 'circle', cx: 70.5, cy: 69.2, r: 1.1, fill: p.eyeGleam }
      );
    } else if (charId === 'ember') {
      shapes.push(
        { type: 'ellipse', cx: 47, cy: 69, rx: 5.8, ry: 6.5, fill: p.eyeFill, stroke: p.outline, strokeWidth: 1.8 },
        { type: 'ellipse', cx: 73, cy: 69, rx: 5.8, ry: 6.5, fill: p.eyeFill, stroke: p.outline, strokeWidth: 1.8 },
        { type: 'ellipse', cx: 48, cy: 69.5, rx: 2.7, ry: 3.9, fill: p.pupil },
        { type: 'ellipse', cx: 74, cy: 69.5, rx: 2.7, ry: 3.9, fill: p.pupil },
        { type: 'circle', cx: 45.8, cy: 67, r: 1.7, fill: p.eyeGleam },
        { type: 'circle', cx: 71.8, cy: 67, r: 1.7, fill: p.eyeGleam },
        { type: 'path', d: 'M 41 60 Q 47 57.5 52.5 60.5', fill: 'none', stroke: p.outline, strokeWidth: 2.6 },
        { type: 'path', d: 'M 67.5 60.5 Q 73 57.5 79 60', fill: 'none', stroke: p.outline, strokeWidth: 2.6 }
      );
    } else {
      shapes.push(
        { type: 'ellipse', cx: 47, cy: 69, rx: 4.8, ry: 5.6, fill: p.eyeFill },
        { type: 'ellipse', cx: 73, cy: 69, rx: 4.8, ry: 5.6, fill: p.eyeFill },
        { type: 'circle', cx: 45.4, cy: 66.8, r: 1.8, fill: p.eyeGleam },
        { type: 'circle', cx: 71.4, cy: 66.8, r: 1.8, fill: p.eyeGleam },
        { type: 'circle', cx: 48.5, cy: 71.2, r: 0.9, fill: p.eyeGleam },
        { type: 'circle', cx: 74.5, cy: 71.2, r: 0.9, fill: p.eyeGleam }
      );
    }
  }

  if (charId === 'mochi') {
    shapes.push({ type: 'ellipse', cx: 60, cy: 74.5, rx: 2.1, ry: 1.4, fill: p.accent });
  } else if (charId === 'nyx') {
    shapes.push({ type: 'polygon', points: '57.5,73.5 62.5,73.5 60,76.5', fill: p.outline });
  } else if (charId === 'ember') {
    shapes.push(
      { type: 'circle', cx: 57.2, cy: 74, r: 1.1, fill: p.outline },
      { type: 'circle', cx: 62.8, cy: 74, r: 1.1, fill: p.outline }
    );
  }

  if (mood === 'sleep') {
    shapes.push({
      type: 'circle',
      cx: 60,
      cy: 79,
      r: 2.4,
      fill: 'none',
      stroke: mouthCol,
      strokeWidth: 2.4,
    });
  } else if (mood === 'dizzy') {
    shapes.push({
      type: 'path',
      d: 'M 53 79 Q 56.5 75 60 79 Q 63.5 83 67 79',
      fill: 'none',
      stroke: mouthCol,
      strokeWidth: 2.6,
    });
  } else if (mood === 'happy') {
    shapes.push({
      type: 'path',
      d: 'M 53 76 Q 60 85 67 76 Z',
      fill: charId === 'inky' ? p.accent : p.blush,
      stroke: mouthCol,
      strokeWidth: 2.4,
    });
  } else if (mood === 'calm') {
    shapes.push({
      type: 'path',
      d: 'M 55 78 Q 60 81.5 65 78',
      fill: 'none',
      stroke: mouthCol,
      strokeWidth: 2.6,
    });
  } else if (mood === 'proud') {
    if (charId === 'nyx') {
      shapes.push({
        type: 'path',
        d: 'M 54 79.5 Q 60.5 82.5 67 77.5',
        fill: 'none',
        stroke: p.ruff,
        strokeWidth: 2.6,
      });
    } else if (charId === 'ember') {
      shapes.push(
        { type: 'path', d: 'M 52 77 Q 60 85 68 77 Z', fill: p.blush, stroke: p.outline, strokeWidth: 2.4 },
        { type: 'polygon', points: '62.5,77.6 66,77.4 64.8,81.4', fill: p.eyeGleam }
      );
    } else {
      shapes.push({
        type: 'path',
        d: 'M 53 77 Q 60 84 67 77',
        fill: 'none',
        stroke: mouthCol,
        strokeWidth: 2.8,
      });
    }
  } else {
    if (charId === 'inky' || charId === 'mochi') {
      shapes.push({
        type: 'path',
        d: 'M 53.5 78 Q 56.8 82.2 60 78.5 Q 63.2 82.2 66.5 78',
        fill: 'none',
        stroke: mouthCol,
        strokeWidth: 2.6,
      });
    } else if (charId === 'nyx') {
      shapes.push({
        type: 'path',
        d: 'M 55 80 Q 60 81.5 65.5 78.5',
        fill: 'none',
        stroke: p.ruff,
        strokeWidth: 2.4,
      });
    } else if (charId === 'ember') {
      shapes.push(
        { type: 'path', d: 'M 52.5 77.5 Q 60 84.5 67.5 77.5', fill: 'none', stroke: p.outline, strokeWidth: 2.8 },
        { type: 'polygon', points: '63,79 66.2,78.2 65.2,82.6', fill: p.eyeGleam }
      );
    } else {
      shapes.push({
        type: 'path',
        d: 'M 55 78 Q 60 82 65 78',
        fill: 'none',
        stroke: mouthCol,
        strokeWidth: 2.6,
      });
    }
  }

  return shapes;
}

export function buildCharacterShapes(
  charId: CharacterId,
  palette: CharacterSvgPalette,
  mood: CharacterMood = 'idle',
  rankId: string = 'E',
  level: number = 1,
  options?: { includeParticles?: boolean; includeShadow?: boolean }
): CharacterShape[] {
  const p = palette;
  const stage = getRankStage(rankId, level);
  const shapes: CharacterShape[] = [];
  const includeParticles = options?.includeParticles !== false;
  const includeShadow = options?.includeShadow !== false;

  if (includeParticles) {
    shapes.push(...buildMotifParticles(charId, stage, p));
  }

  if (includeShadow) {
    shapes.push({
      type: 'ellipse',
      cx: 60,
      cy: 105.5,
      rx: 25,
      ry: 4.2,
      fill: p.outline,
      fillOpacity: 0.16,
    });
  }

  if (charId === 'inky') {
    const earPeakY = stage.idx >= 1 ? 26 : 33;
    shapes.push(
      {
        type: 'path',
        d: `M 34 52 C 30 39, 34 ${earPeakY}, 45 36 C 48 39, 49 44, 49 47 Z`,
        fill: p.body,
        stroke: p.outline,
        strokeWidth: 3.8,
      },
      {
        type: 'path',
        d: `M 86 52 C 90 39, 86 ${earPeakY}, 75 36 C 72 39, 71 44, 71 47 Z`,
        fill: p.body,
        stroke: p.outline,
        strokeWidth: 3.8,
      }
    );
    if (stage.idx >= 2) {
      shapes.push(
        { type: 'path', d: 'M 37 46 C 36 40, 38 35, 43 39 Z', fill: p.accent },
        { type: 'path', d: 'M 83 46 C 84 40, 82 35, 77 39 Z', fill: p.accent }
      );
    }
    shapes.push(
      { type: 'ellipse', cx: 45, cy: 99, rx: 8, ry: 5, fill: p.shade, stroke: p.outline, strokeWidth: 3.4 },
      { type: 'ellipse', cx: 75, cy: 99, rx: 8, ry: 5, fill: p.shade, stroke: p.outline, strokeWidth: 3.4 }
    );
    shapes.push({
      type: 'path',
      d: 'M 63 23 C 62 31, 70 37, 78 43 C 89 51, 94 64, 92 78 C 90 93, 77 101, 60 101 C 43 101, 30 93, 28 78 C 26 64, 31 51, 42 43 C 51 37, 55 30, 63 23 Z',
      fill: p.body,
      stroke: p.outline,
      strokeWidth: 4,
    });
    shapes.push({
      type: 'path',
      d: 'M 87 72 C 87 88, 74 97, 56 97 C 71 94, 82 85, 87 72 Z',
      fill: p.shade,
      fillOpacity: 0.7,
    });
    shapes.push({
      type: 'path',
      d: 'M 38 59 C 40 50, 46 45, 53 44',
      fill: 'none',
      stroke: p.highlight,
      strokeWidth: 4.2,
    });
    if (stage.hasCrestBoost) {
      shapes.push({ type: 'path', d: sparklePath(60, 50, 5), fill: p.accent });
    }
    if (stage.hasCrown) {
      shapes.push(...buildRankCrown(10, p.crown, p.outline, p.crownGem));
    }
  } else if (charId === 'mochi') {
    shapes.push(
      {
        type: 'path',
        d: 'M 42 52 C 35 34, 37 16, 47 16 C 55 16, 56 34, 54 50 Z',
        fill: p.body,
        stroke: p.outline,
        strokeWidth: 3.8,
      },
      {
        type: 'path',
        d: 'M 45 45 C 42 33, 43 22, 47.5 22 C 51 22, 51 33, 50 45 Z',
        fill: p.accent,
      },
      {
        type: 'path',
        d: 'M 66 50 C 66 32, 74 17, 83 20 C 91 23, 86 41, 76 54 Z',
        fill: p.body,
        stroke: p.outline,
        strokeWidth: 3.8,
      },
      {
        type: 'path',
        d: 'M 71 46 C 72 34, 77 25, 81 27 C 84 28, 81 38, 75 47 Z',
        fill: p.accent,
      }
    );
    shapes.push(
      { type: 'ellipse', cx: 44, cy: 99, rx: 8.5, ry: 5, fill: p.shade, stroke: p.outline, strokeWidth: 3.4 },
      { type: 'ellipse', cx: 76, cy: 99, rx: 8.5, ry: 5, fill: p.shade, stroke: p.outline, strokeWidth: 3.4 }
    );
    shapes.push({
      type: 'path',
      d: 'M 60 44 C 81 44, 94 58, 93 77 C 92 94, 79 101, 60 101 C 41 101, 28 94, 27 77 C 26 58, 39 44, 60 44 Z',
      fill: p.body,
      stroke: p.outline,
      strokeWidth: 4,
    });
    shapes.push({
      type: 'path',
      d: 'M 33 84 C 41 96, 79 96, 87 84 C 81 98, 39 98, 33 84 Z',
      fill: p.shade,
    });
    shapes.push(
      { type: 'path', d: 'M 42 87 Q 46 92 50 87', fill: 'none', stroke: p.outline, strokeWidth: 3 },
      { type: 'path', d: 'M 70 87 Q 74 92 78 87', fill: 'none', stroke: p.outline, strokeWidth: 3 }
    );
    shapes.push(...buildSakuraFlower(77, 45, stage.hasCrestBoost ? 8.5 : 7, p.accent, p.flowerCenter, p.outline));
    if (stage.hasCrown) {
      shapes.push(...buildRankCrown(23, p.crown, p.outline, p.crownGem));
    }
  } else if (charId === 'sprout') {
    shapes.push(
      { type: 'path', d: 'M 60 45 C 60 36, 59 31, 60 27', fill: 'none', stroke: p.outline, strokeWidth: 4 },
      {
        type: 'path',
        d: 'M 60 31 C 46 31, 35 23, 37 14 C 49 12, 60 20, 60 31 Z',
        fill: p.accent,
        stroke: p.outline,
        strokeWidth: 3.4,
      },
      { type: 'path', d: 'M 43 18 Q 51 23 58 29', fill: 'none', stroke: p.outline, strokeWidth: 2 },
      {
        type: 'path',
        d: 'M 60 32 C 72 31, 82 24, 81 16 C 70 15, 61 22, 60 32 Z',
        fill: p.accentDeep,
        stroke: p.outline,
        strokeWidth: 3.4,
      },
      { type: 'circle', cx: 41, cy: 21, r: 2.3, fill: p.dew }
    );
    if (stage.hasCrestBoost && !stage.hasCrown) {
      shapes.push(...buildSakuraFlower(60, 22, 5.5, p.blossomPetal, p.blossomCenter, p.outline));
    }
    shapes.push(
      { type: 'ellipse', cx: 45, cy: 99, rx: 8, ry: 5, fill: p.shade, stroke: p.outline, strokeWidth: 3.4 },
      { type: 'ellipse', cx: 75, cy: 99, rx: 8, ry: 5, fill: p.shade, stroke: p.outline, strokeWidth: 3.4 }
    );
    shapes.push({
      type: 'path',
      d: 'M 60 43 C 80 43, 93 57, 92 76 C 91 93, 78 101, 60 101 C 42 101, 29 93, 28 76 C 27 57, 40 43, 60 43 Z',
      fill: p.body,
      stroke: p.outline,
      strokeWidth: 4,
    });
    shapes.push({
      type: 'path',
      d: 'M 40 86 C 46 77, 74 77, 80 86 C 76 96, 68 98.5, 60 98.5 C 52 98.5, 44 96, 40 86 Z',
      fill: p.belly,
    });
    shapes.push({
      type: 'path',
      d: 'M 37 59 C 39 51, 45 47, 52 46',
      fill: 'none',
      stroke: p.highlight,
      strokeWidth: 3.8,
    });
    if (stage.hasCrown) {
      shapes.push(...buildRankCrown(32, p.crown, p.outline, p.crownGem));
    }
  } else if (charId === 'nyx') {
    shapes.push(
      {
        type: 'path',
        d: 'M 83 84 C 98 86, 108 74, 103 60 C 98 66, 92 67, 87 72 Z',
        fill: p.body,
        stroke: p.outline,
        strokeWidth: 3.6,
      },
      {
        type: 'path',
        d: 'M 103 60 C 105 66, 102 72, 97 73 C 97 68, 99 64, 103 60 Z',
        fill: p.ruff,
      }
    );
    shapes.push(
      { type: 'path', d: 'M 33 55 L 31 19 L 53 43 Z', fill: p.body, stroke: p.outline, strokeWidth: 3.8 },
      { type: 'polygon', points: '35,48 35,28 47,42', fill: p.accent },
      { type: 'path', d: 'M 87 55 L 89 19 L 67 43 Z', fill: p.body, stroke: p.outline, strokeWidth: 3.8 },
      { type: 'polygon', points: '85,48 85,28 73,42', fill: p.accent }
    );
    shapes.push(
      { type: 'ellipse', cx: 45, cy: 99, rx: 8, ry: 5, fill: p.shade, stroke: p.outline, strokeWidth: 3.4 },
      { type: 'ellipse', cx: 75, cy: 99, rx: 8, ry: 5, fill: p.shade, stroke: p.outline, strokeWidth: 3.4 }
    );
    shapes.push({
      type: 'path',
      d: 'M 60 41 C 76 41, 88 51, 90 66 L 94 72 L 89 76 C 88 92, 76 101, 60 101 C 44 101, 32 92, 31 76 L 26 72 L 30 66 C 32 51, 44 41, 60 41 Z',
      fill: p.body,
      stroke: p.outline,
      strokeWidth: 4,
    });
    shapes.push(
      {
        type: 'path',
        d: 'M 40 87 C 46 82, 54 83, 60 88 C 66 83, 74 82, 80 87 C 76 96, 68 98.5, 60 98.5 C 52 98.5, 44 96, 40 87 Z',
        fill: p.ruff,
      },
      { type: 'path', d: 'M 52 91 Q 60 96 68 91', fill: 'none', stroke: p.ruffShade, strokeWidth: 2.2 }
    );
    shapes.push({
      type: 'path',
      d: 'M 62 49 A 5 5 0 1 0 62 58 A 3.6 3.6 0 1 1 62 49 Z',
      fill: p.moon,
    });
    if (stage.hasCrown) {
      shapes.push(...buildRankCrown(17, p.crown, p.outline, p.crownGem));
    }
  } else if (charId === 'volt') {
    shapes.push({ type: 'path', d: 'M 60 41 L 60 25', fill: 'none', stroke: p.outline, strokeWidth: 4.2 });
    if (stage.hasCrown) {
      shapes.push(...buildRankCrown(12, p.crown, p.outline, p.crownGem));
    } else {
      shapes.push(
        { type: 'circle', cx: 60, cy: 20, r: 6.2, fill: p.accent, stroke: p.outline, strokeWidth: 3.4 },
        { type: 'circle', cx: 58.2, cy: 18.2, r: 2, fill: p.spark }
      );
    }
    shapes.push(
      { type: 'rect', x: 19, y: 59, width: 10, height: 22, rx: 5, fill: p.accentDeep, stroke: p.outline, strokeWidth: 3.4 },
      { type: 'rect', x: 91, y: 59, width: 10, height: 22, rx: 5, fill: p.accentDeep, stroke: p.outline, strokeWidth: 3.4 }
    );
    shapes.push(
      { type: 'rect', x: 39, y: 94, width: 13, height: 8, rx: 4, fill: p.shade, stroke: p.outline, strokeWidth: 3.2 },
      { type: 'rect', x: 68, y: 94, width: 13, height: 8, rx: 4, fill: p.shade, stroke: p.outline, strokeWidth: 3.2 }
    );
    shapes.push({
      type: 'rect',
      x: 27,
      y: 41,
      width: 66,
      height: 57,
      rx: 22,
      fill: p.body,
      stroke: p.outline,
      strokeWidth: 4,
    });
    shapes.push({ type: 'path', d: 'M 38 46 L 56 46', fill: 'none', stroke: p.highlight, strokeWidth: 3.6 });
    shapes.push({
      type: 'rect',
      x: 34,
      y: 51,
      width: 52,
      height: 33,
      rx: 13,
      fill: p.visor,
      stroke: stage.hasCrestBoost ? p.accent : p.outline,
      strokeWidth: 3,
    });
    shapes.push({ type: 'path', d: 'M 39 56 L 44 53', fill: 'none', stroke: p.highlight, strokeWidth: 2.2 });
    shapes.push(
      { type: 'rect', x: 47, y: 89, width: 26, height: 4.5, rx: 2.2, fill: p.accent },
      { type: 'circle', cx: 41, cy: 91.2, r: 2, fill: p.spark },
      { type: 'circle', cx: 79, cy: 91.2, r: 2, fill: p.spark }
    );
  } else if (charId === 'ember') {
    shapes.push(
      { type: 'path', d: 'M 83 86 C 95 88, 102 82, 103 73', fill: 'none', stroke: p.outline, strokeWidth: 6.4 },
      { type: 'path', d: 'M 83 86 C 95 88, 102 82, 103 73', fill: 'none', stroke: p.body, strokeWidth: 2.8 },
      {
        type: 'path',
        d: 'M 103 50 C 112 58, 112 72, 103 75 C 94 72, 95 59, 103 50 Z',
        fill: p.accent,
        stroke: p.outline,
        strokeWidth: 2.8,
      },
      {
        type: 'path',
        d: 'M 103 59 C 107 64, 107 70, 103 72 C 99 70, 99 64, 103 59 Z',
        fill: p.flameCore,
      }
    );
    shapes.push(
      {
        type: 'path',
        d: 'M 33 62 C 20 50, 10 56, 13 68 Q 18 67 20 73 Q 25 73 29 79 Z',
        fill: p.wingOuter,
        stroke: p.outline,
        strokeWidth: 3.4,
      },
      { type: 'path', d: 'M 30 65 C 22 59, 17 61, 18 67 Q 23 68 28 73 Z', fill: p.wingInner },
      {
        type: 'path',
        d: 'M 87 62 C 100 50, 110 56, 107 68 Q 102 67 100 73 Q 95 73 91 79 Z',
        fill: p.wingOuter,
        stroke: p.outline,
        strokeWidth: 3.4,
      },
      { type: 'path', d: 'M 90 65 C 98 59, 103 61, 102 67 Q 97 68 92 73 Z', fill: p.wingInner }
    );
    shapes.push(
      {
        type: 'path',
        d: 'M 40 46 C 32 39, 26 29, 32 23 C 40 25, 45 33, 50 42 Z',
        fill: p.horn,
        stroke: p.outline,
        strokeWidth: 3.5,
      },
      { type: 'path', d: 'M 35 34 Q 40 31 44 35', fill: 'none', stroke: p.accent, strokeWidth: 2 },
      {
        type: 'path',
        d: 'M 80 46 C 88 39, 94 29, 88 23 C 80 25, 75 33, 70 42 Z',
        fill: p.horn,
        stroke: p.outline,
        strokeWidth: 3.5,
      },
      { type: 'path', d: 'M 85 34 Q 80 31 76 35', fill: 'none', stroke: p.accent, strokeWidth: 2 },
      { type: 'path', d: 'M 55 42 L 60 32 L 65 42 Z', fill: p.accent, stroke: p.outline, strokeWidth: 3 }
    );
    shapes.push(
      { type: 'ellipse', cx: 45, cy: 99, rx: 8.5, ry: 5, fill: p.shade, stroke: p.outline, strokeWidth: 3.4 },
      { type: 'ellipse', cx: 75, cy: 99, rx: 8.5, ry: 5, fill: p.shade, stroke: p.outline, strokeWidth: 3.4 }
    );
    shapes.push({
      type: 'path',
      d: 'M 60 41 C 80 41, 92 55, 91 75 C 90 93, 78 101, 60 101 C 42 101, 30 93, 29 75 C 28 55, 40 41, 60 41 Z',
      fill: p.body,
      stroke: p.outline,
      strokeWidth: 4,
    });
    shapes.push(
      {
        type: 'path',
        d: 'M 41 85 C 47 78, 73 78, 79 85 C 76 96, 68 98.5, 60 98.5 C 52 98.5, 44 96, 41 85 Z',
        fill: p.belly,
      },
      { type: 'path', d: 'M 46 87 Q 60 90 74 87', fill: 'none', stroke: p.bellyLine, strokeWidth: 2 },
      { type: 'path', d: 'M 49 93 Q 60 95.5 71 93', fill: 'none', stroke: p.bellyLine, strokeWidth: 1.8 }
    );
    shapes.push({ type: 'path', d: 'M 38 56 C 40 49, 45 46, 51 45', fill: 'none', stroke: p.highlight, strokeWidth: 3.6 });
    if (stage.hasCrestBoost) {
      shapes.push({ type: 'path', d: 'M 60 44 C 64 49, 64 55, 60 56 C 56 55, 56 49, 60 44 Z', fill: p.flameCore });
    }
    if (stage.hasCrown) {
      shapes.push(...buildRankCrown(16, p.crown, p.outline, p.crownGem));
    }
  }

  shapes.push(...buildFace(charId, mood, p));
  shapes.push(...buildMoodOverlay(mood, p, p.outline));

  return shapes;
}

export function renderCharacterSvg(
  charId: CharacterId,
  palette: CharacterSvgPalette,
  mood: CharacterMood = 'idle',
  rankId: string = 'E',
  level: number = 1
): string {
  const shapes = buildCharacterShapes(charId, palette, mood, rankId, level);
  const body = shapes
    .map((s) => {
      const attrs: string[] = [];
      if (s.fill !== undefined) attrs.push(`fill="${s.fill}"`);
      if (s.fillOpacity !== undefined) attrs.push(`fill-opacity="${s.fillOpacity}"`);
      if (s.stroke !== undefined) {
        attrs.push(`stroke="${s.stroke}"`);
        attrs.push(`stroke-width="${s.strokeWidth ?? 3}"`);
        attrs.push('stroke-linecap="round"');
        attrs.push('stroke-linejoin="round"');
      }
      if (s.strokeDasharray) attrs.push(`stroke-dasharray="${s.strokeDasharray}"`);
      if (s.type === 'path') return `  <path d="${s.d}" ${attrs.join(' ')} />`;
      if (s.type === 'circle') {
        return `  <circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" ${attrs.join(' ')} />`;
      }
      if (s.type === 'ellipse') {
        return `  <ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}" ${attrs.join(' ')} />`;
      }
      if (s.type === 'rect') {
        return `  <rect x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}" rx="${s.rx ?? 0}" ${attrs.join(' ')} />`;
      }
      return `  <polygon points="${s.points}" ${attrs.join(' ')} />`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">\n${body}\n</svg>\n`;
}
