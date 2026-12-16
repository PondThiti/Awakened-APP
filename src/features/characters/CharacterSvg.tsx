import React, { useMemo } from 'react';
import Svg, { Circle, Ellipse, Path, Polygon, Rect } from 'react-native-svg';
import { CharacterId } from '../../core/engine/types';
import { CHARACTER_PALETTES, isValidCharacterId } from '../../app/theme';
import {
  CharacterMood,
  CharacterShape,
  buildCharacterShapes,
} from './characterShapes';

export interface CharacterSvgProps {
  characterId?: CharacterId | null;
  mood?: CharacterMood;
  rankId?: string;
  level?: number;
  size?: number;
  includeParticles?: boolean;
  includeShadow?: boolean;
}

const renderShape = (s: CharacterShape, idx: number) => {
  const strokeProps = s.stroke
    ? {
        stroke: s.stroke,
        strokeWidth: s.strokeWidth ?? 3,
        strokeLinecap: 'round' as const,
        strokeLinejoin: 'round' as const,
        ...(s.strokeDasharray ? { strokeDasharray: s.strokeDasharray } : {}),
      }
    : {};
  const fillProps = {
    fill: s.fill ?? 'none',
    ...(s.fillOpacity !== undefined ? { fillOpacity: s.fillOpacity } : {}),
  };

  if (s.type === 'path') {
    return <Path key={idx} d={s.d} {...fillProps} {...strokeProps} />;
  }
  if (s.type === 'circle') {
    return <Circle key={idx} cx={s.cx} cy={s.cy} r={s.r} {...fillProps} {...strokeProps} />;
  }
  if (s.type === 'ellipse') {
    return (
      <Ellipse
        key={idx}
        cx={s.cx}
        cy={s.cy}
        rx={s.rx}
        ry={s.ry}
        {...fillProps}
        {...strokeProps}
      />
    );
  }
  if (s.type === 'rect') {
    return (
      <Rect
        key={idx}
        x={s.x}
        y={s.y}
        width={s.width}
        height={s.height}
        rx={s.rx ?? 0}
        ry={s.rx ?? 0}
        {...fillProps}
        {...strokeProps}
      />
    );
  }
  return <Polygon key={idx} points={s.points} {...fillProps} {...strokeProps} />;
};

export const CharacterSvg: React.FC<CharacterSvgProps> = React.memo(
  ({
    characterId = 'inky',
    mood = 'idle',
    rankId = 'E',
    level = 1,
    size = 84,
    includeParticles = true,
    includeShadow = true,
  }) => {
    const safeId: CharacterId = isValidCharacterId(characterId) ? characterId : 'inky';
    const shapes = useMemo(
      () =>
        buildCharacterShapes(safeId, CHARACTER_PALETTES[safeId], mood, rankId, level, {
          includeParticles,
          includeShadow,
        }),
      [safeId, mood, rankId, level, includeParticles, includeShadow]
    );

    return (
      <Svg width={size} height={size} viewBox="0 0 120 120">
        {shapes.map(renderShape)}
      </Svg>
    );
  }
);
