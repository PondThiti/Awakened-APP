import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { AppTheme } from '../../app/theme';

/**
 * Subtle, non-intrusive theme background motif layer tailored to the active companion:
 *   - ink_drops      (Inky):   floating ink droplets & organic spots
 *   - sakura_petals  (Mochi):  drifting sakura petals & tiny blossoms
 *   - forest_leaves  (Sprout): botanical leaves & dewdrops
 *   - moon_stars     (Nyx):    crescent moons, constellations & 4-point stars
 *   - circuit_sparks (Volt):   geometric circuit board traces & energy nodes
 *   - flame_embers   (Ember):  rising flame diamonds & ember sparks
 */
export const CharacterBackdrop: React.FC<{ theme: AppTheme }> = React.memo(({ theme }) => {
  const c1 = theme.patternColor;
  const c2 = theme.patternAccent;
  const motif = theme.characterMotif;

  return (
    <View
      pointerEvents="none"
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
      style={StyleSheet.absoluteFill}
    >
      <Svg width="100%" height="100%" viewBox="0 0 360 720" preserveAspectRatio="xMidYMid slice">
        {motif === 'ink_drops' && (
          <>
            <Path d="M 42 54 C 54 70, 54 88, 42 88 C 30 88, 30 70, 42 54 Z" fill={c1} />
            <Circle cx="308" cy="112" r="22" fill={c2} />
            <Circle cx="326" cy="144" r="8" fill={c1} />
            <Path d="M 314 342 C 328 360, 328 380, 314 380 C 300 380, 300 360, 314 342 Z" fill={c1} />
            <Circle cx="52" cy="436" r="18" fill={c2} />
            <Path d="M 68 588 C 80 604, 80 620, 68 620 C 56 620, 56 604, 68 588 Z" fill={c1} />
            <Circle cx="294" cy="632" r="24" fill={c2} />
          </>
        )}

        {motif === 'sakura_petals' && (
          <>
            <Path d="M 48 64 C 60 54, 72 68, 62 84 C 54 78, 46 74, 48 64 Z" fill={c2} />
            <Path d="M 304 96 C 318 88, 328 104, 316 118 C 308 112, 300 106, 304 96 Z" fill={c2} />
            <Circle cx="288" cy="136" r="5" fill={c1} />
            <Path d="M 42 292 C 56 284, 68 298, 56 314 C 48 308, 38 302, 42 292 Z" fill={c1} />
            <Path d="M 310 388 C 324 378, 336 394, 324 410 C 314 404, 306 398, 310 388 Z" fill={c2} />
            <Circle cx="76" cy="524" r="6" fill={c2} />
            <Path d="M 52 586 C 68 576, 80 592, 66 608 C 58 602, 48 596, 52 586 Z" fill={c2} />
            <Path d="M 284 624 C 298 614, 310 630, 298 644 C 290 638, 280 632, 284 624 Z" fill={c1} />
          </>
        )}

        {motif === 'forest_leaves' && (
          <>
            <Path d="M 30 88 Q 48 56 80 62 Q 66 96 30 88 Z" fill={c2} />
            <Path d="M 34 86 Q 54 74 74 66" fill="none" stroke={c1} strokeWidth="2.5" />
            <Path d="M 282 132 Q 302 102 332 108 Q 318 140 282 132 Z" fill={c1} />
            <Circle cx="272" cy="116" r="5" fill={c2} />
            <Path d="M 294 368 Q 314 338 342 346 Q 328 378 294 368 Z" fill={c2} />
            <Path d="M 26 462 Q 48 432 76 440 Q 62 472 26 462 Z" fill={c1} />
            <Circle cx="88" cy="444" r="5.5" fill={c2} />
            <Path d="M 270 626 Q 294 594 324 602 Q 310 636 270 626 Z" fill={c2} />
          </>
        )}

        {motif === 'moon_stars' && (
          <>
            <Path d="M 56 64 A 18 18 0 1 0 56 98 A 13 13 0 1 1 56 64 Z" fill={c2} />
            <Path d="M 306 84 L 310 96 L 322 100 L 310 104 L 306 116 L 302 104 L 290 100 L 302 96 Z" fill={c2} />
            <Circle cx="282" cy="136" r="4" fill={c1} />
            <Circle cx="328" cy="148" r="3" fill={c1} />
            <Path d="M 46 322 L 49 331 L 58 334 L 49 337 L 46 346 L 43 337 L 34 334 L 43 331 Z" fill={c1} />
            <Path d="M 314 402 A 16 16 0 1 0 314 432 A 11.5 11.5 0 1 1 314 402 Z" fill={c2} />
            <Path d="M 68 584 L 72 596 L 84 600 L 72 604 L 68 616 L 64 604 L 52 600 L 64 596 Z" fill={c2} />
            <Circle cx="294" cy="634" r="5" fill={c1} />
          </>
        )}

        {motif === 'circuit_sparks' && (
          <>
            <Path
              d="M 16 74 H 64 L 82 92 H 112"
              fill="none"
              stroke={c1}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <Circle cx="114" cy="92" r="5" fill={c2} />
            <Path
              d="M 344 128 H 294 L 276 146 H 248"
              fill="none"
              stroke={c1}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <Rect x="238" y="140" width="11" height="11" rx="2.5" fill={c2} />
            <Path
              d="M 344 378 H 302 L 288 392 V 426"
              fill="none"
              stroke={c1}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <Circle cx="288" cy="430" r="5.5" fill={c2} />
            <Path
              d="M 16 544 H 58 L 74 560 H 104"
              fill="none"
              stroke={c1}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <Rect x="104" y="554" width="11" height="11" rx="2.5" fill={c2} />
            <Path d="M 308 616 L 298 632 H 307 L 303 646 L 316 628 H 307 Z" fill={c2} />
          </>
        )}

        {motif === 'flame_embers' && (
          <>
            <Path d="M 48 56 Q 62 74 48 92 Q 34 74 48 56 Z" fill={c2} />
            <Path d="M 310 92 Q 324 112 310 130 Q 296 112 310 92 Z" fill={c2} />
            <Path d="M 284 134 L 290 144 L 284 154 L 278 144 Z" fill={c1} />
            <Path d="M 42 332 L 50 346 L 42 360 L 34 346 Z" fill={c1} />
            <Path d="M 318 396 Q 332 414 318 432 Q 304 414 318 396 Z" fill={c2} />
            <Path d="M 66 578 Q 80 598 66 618 Q 52 598 66 578 Z" fill={c2} />
            <Path d="M 294 618 L 302 632 L 294 646 L 286 632 Z" fill={c1} />
          </>
        )}
      </Svg>
    </View>
  );
});
