import React, { useEffect, useId, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { SystemHudTokens, withAlpha } from '../../app/theme';

export interface SystemWindowFrameProps {
  hud: SystemHudTokens;
  toneColor?: string;
  openKey: string;
  closing?: boolean;
  reduceMotion?: boolean;
  animationEnabled?: boolean;
  onOpenAnimationComplete?: () => void;
  onCloseAnimationComplete?: () => void;
  maxWidth?: number;
  maxHeight?: ViewStyle['maxHeight'];
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Multi-layered electric cyan/blue neon energy bar for the holographic System
 * top/bottom frame beams (wide outer bloom + geometric tech step rail + bright white-cyan core).
 */
const GlowBarSvg: React.FC<{
  glowColor: string;
  coreColor: string;
  peakColor: string;
  gradId: string;
  position: 'top' | 'bottom';
}> = ({ glowColor, coreColor, peakColor, gradId, position }) => {
  const stepY = position === 'top' ? 12 : 4;
  return (
    <Svg width="100%" height={20} viewBox="0 0 360 20" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={`${gradId}_bloom`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0%" stopColor={glowColor} stopOpacity="0" />
          <Stop offset="8%" stopColor={glowColor} stopOpacity="0.65" />
          <Stop offset="50%" stopColor={glowColor} stopOpacity="0.95" />
          <Stop offset="92%" stopColor={glowColor} stopOpacity="0.65" />
          <Stop offset="100%" stopColor={glowColor} stopOpacity="0" />
        </LinearGradient>
        <LinearGradient id={`${gradId}_mid`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0%" stopColor={glowColor} stopOpacity="0" />
          <Stop offset="10%" stopColor={glowColor} stopOpacity="0.82" />
          <Stop offset="50%" stopColor={glowColor} stopOpacity="1" />
          <Stop offset="90%" stopColor={glowColor} stopOpacity="0.82" />
          <Stop offset="100%" stopColor={glowColor} stopOpacity="0" />
        </LinearGradient>
        <LinearGradient id={`${gradId}_core`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0%" stopColor={coreColor} stopOpacity="0" />
          <Stop offset="12%" stopColor={coreColor} stopOpacity="0.92" />
          <Stop offset="50%" stopColor={peakColor} stopOpacity="1" />
          <Stop offset="88%" stopColor={coreColor} stopOpacity="0.92" />
          <Stop offset="100%" stopColor={coreColor} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      {/* Wide electric outer bloom */}
      <Rect x={0} y={1} width={360} height={18} rx={9} fill={`url(#${gradId}_bloom)`} opacity={0.36} />
      {/* Secondary technical rail accent */}
      <Rect x={14} y={stepY} width={96} height={3.5} rx={1.5} fill={`url(#${gradId}_mid)`} opacity={0.62} />
      <Rect x={250} y={stepY} width={96} height={3.5} rx={1.5} fill={`url(#${gradId}_mid)`} opacity={0.62} />
      {/* Intense cyan mid beam */}
      <Rect x={4} y={6.5} width={352} height={7} rx={3.5} fill={`url(#${gradId}_mid)`} opacity={0.86} />
      {/* Razor-sharp white-cyan energy core */}
      <Rect x={10} y={8.8} width={340} height={2.4} rx={1.2} fill={`url(#${gradId}_core)`} />
      {/* Subtle bright center flare */}
      <Rect x={118} y={8.2} width={124} height={3.6} rx={1.8} fill={`url(#${gradId}_core)`} opacity={0.55} />
    </Svg>
  );
};

/**
 * Static subtle crystalline holographic sheen inside the dark navy panel (zero animation loops).
 */
const HologramSheenSvg: React.FC<{
  accent: string;
  midBg: string;
  lineColor: string;
  gradId: string;
}> = ({ accent, midBg, lineColor, gradId }) => (
  <Svg
    pointerEvents="none"
    style={StyleSheet.absoluteFill}
    width="100%"
    height="100%"
    viewBox="0 0 320 400"
    preserveAspectRatio="none"
  >
    <Defs>
      <LinearGradient id={`${gradId}_sheen`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0%" stopColor={accent} stopOpacity="0.12" />
        <Stop offset="45%" stopColor={midBg} stopOpacity="0.06" />
        <Stop offset="100%" stopColor={accent} stopOpacity="0.10" />
      </LinearGradient>
    </Defs>
    <Rect x={0} y={0} width={320} height={400} fill={`url(#${gradId}_sheen)`} />
    {/* Subtle geometric diagonal facet lines matching the holographic glass surface */}
    <Path
      d="M0 72 L135 0 M185 0 L320 96 M0 265 L190 400 M120 400 L320 245"
      stroke={accent}
      strokeWidth={0.9}
      strokeOpacity={0.1}
      fill="none"
    />
    <Line x1={0} y1={188} x2={320} y2={156} stroke={lineColor} strokeWidth={0.7} strokeOpacity={0.07} />
    <Line x1={0} y1={318} x2={320} y2={292} stroke={lineColor} strokeWidth={0.7} strokeOpacity={0.06} />
  </Svg>
);

/**
 * Translucent dark-navy holographic System Window frame with electric cyan glow bars.
 * Plays a crisp 3-stage open animation once per open (glow lines draw in ->
 * panel expands vertically -> content fades in) and plays the reverse sequence on close.
 * Respects `reduceMotion` / `!animationEnabled` with zero idle loops.
 */
export const SystemWindowFrame: React.FC<SystemWindowFrameProps> = ({
  hud,
  toneColor,
  openKey,
  closing = false,
  reduceMotion = false,
  animationEnabled = true,
  onOpenAnimationComplete,
  onCloseAnimationComplete,
  maxWidth = 420,
  maxHeight,
  style,
  children,
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const accent = toneColor ?? hud.glowBorder;
  const shouldAnimate = !reduceMotion && animationEnabled;

  const lineScaleX = useRef(new Animated.Value(shouldAnimate ? 0.02 : 1)).current;
  const panelScaleY = useRef(new Animated.Value(shouldAnimate ? 0.04 : 1)).current;
  const panelOpacity = useRef(new Animated.Value(shouldAnimate ? 0 : 1)).current;
  const contentOpacity = useRef(new Animated.Value(shouldAnimate ? 0 : 1)).current;

  const onOpenRef = useRef(onOpenAnimationComplete);
  const onCloseRef = useRef(onCloseAnimationComplete);
  onOpenRef.current = onOpenAnimationComplete;
  onCloseRef.current = onCloseAnimationComplete;

  // Play open animation once per openKey
  useEffect(() => {
    if (closing) return;

    if (!shouldAnimate) {
      lineScaleX.setValue(1);
      panelScaleY.setValue(1);
      panelOpacity.setValue(1);
      contentOpacity.setValue(1);
      onOpenRef.current?.();
      return;
    }

    lineScaleX.setValue(0.02);
    panelScaleY.setValue(0.04);
    panelOpacity.setValue(0);
    contentOpacity.setValue(0);

    const seq = Animated.sequence([
      // Stage 1: electric cyan glow lines draw horizontally from center
      Animated.timing(lineScaleX, {
        toValue: 1,
        duration: 165,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      // Stage 2: dark navy panel expands vertically
      Animated.parallel([
        Animated.timing(panelScaleY, {
          toValue: 1,
          duration: 195,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(panelOpacity, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
        }),
      ]),
      // Stage 3: boxed contents fade in cleanly (typewriter starts here)
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      }),
    ]);

    seq.start(({ finished }) => {
      if (finished) {
        onOpenRef.current?.();
      }
    });

    return () => seq.stop();
  }, [openKey, shouldAnimate, closing, lineScaleX, panelScaleY, panelOpacity, contentOpacity]);

  // Reverse animation on close
  useEffect(() => {
    if (!closing) return;

    if (!shouldAnimate) {
      onCloseRef.current?.();
      return;
    }

    const rev = Animated.sequence([
      Animated.timing(contentOpacity, {
        toValue: 0,
        duration: 85,
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(panelScaleY, {
          toValue: 0.04,
          duration: 155,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(panelOpacity, {
          toValue: 0,
          duration: 135,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(lineScaleX, {
        toValue: 0.02,
        duration: 125,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    rev.start(() => {
      onCloseRef.current?.();
    });

    return () => rev.stop();
  }, [closing, shouldAnimate, lineScaleX, panelScaleY, panelOpacity, contentOpacity]);

  return (
    <View style={[styles.outerWrap, { maxWidth }, maxHeight ? { maxHeight } : null, style]}>
      {/* Top Electric Cyan/Blue Glow Bar */}
      <Animated.View
        pointerEvents="none"
        style={[styles.glowBarWrap, { transform: [{ scaleX: lineScaleX }] }]}
      >
        <GlowBarSvg
          glowColor={accent}
          coreColor={hud.glowCore}
          peakColor={hud.text}
          gradId={`top_${reactId}`}
          position="top"
        />
      </Animated.View>

      {/* Outer Holographic Frame with Side Energy Rails + Inner Thin White-Blue Bordered Panel */}
      <Animated.View
        style={[
          styles.panelOuter,
          {
            backgroundColor: hud.panelBg,
            borderColor: withAlpha(accent, 0.36),
            shadowColor: accent,
            opacity: panelOpacity,
            transform: [{ scaleY: panelScaleY }],
          },
          maxHeight ? { flexShrink: 1 } : null,
        ]}
      >
        {/* Subtle holographic glass sheen & facet lines */}
        <HologramSheenSvg
          accent={accent}
          midBg={hud.panelFlat}
          lineColor={hud.borderThin}
          gradId={`sheen_${reactId}`}
        />

        {/* Left & Right translucent electric-blue structural rails */}
        <View
          pointerEvents="none"
          style={[
            styles.sideRailLeft,
            {
              backgroundColor: withAlpha(accent, 0.14),
              borderColor: withAlpha(accent, 0.52),
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.sideRailRight,
            {
              backgroundColor: withAlpha(accent, 0.14),
              borderColor: withAlpha(accent, 0.52),
            },
          ]}
        />

        {/* Crisp thin white-blue inner window border */}
        <View
          style={[
            styles.panelInnerBorder,
            { borderColor: withAlpha(hud.borderThin, 0.82) },
            maxHeight ? { flexShrink: 1 } : null,
          ]}
        >
          {/* Delicate luminous corner glint accents */}
          <View pointerEvents="none" style={[styles.cornerTL, { borderColor: hud.glowCore }]} />
          <View pointerEvents="none" style={[styles.cornerTR, { borderColor: hud.glowCore }]} />
          <View pointerEvents="none" style={[styles.cornerBL, { borderColor: hud.glowCore }]} />
          <View pointerEvents="none" style={[styles.cornerBR, { borderColor: hud.glowCore }]} />

          <Animated.View style={[{ opacity: contentOpacity }, maxHeight ? { flexShrink: 1 } : null]}>
            {children}
          </Animated.View>
        </View>
      </Animated.View>

      {/* Bottom Electric Cyan/Blue Glow Bar */}
      <Animated.View
        pointerEvents="none"
        style={[styles.glowBarWrap, { transform: [{ scaleX: lineScaleX }] }]}
      >
        <GlowBarSvg
          glowColor={accent}
          coreColor={hud.glowCore}
          peakColor={hud.text}
          gradId={`bot_${reactId}`}
          position="bottom"
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrap: {
    width: '100%',
    alignSelf: 'center',
  },
  glowBarWrap: {
    width: '100%',
    height: 20,
    zIndex: 4,
    marginVertical: -9,
  },
  panelOuter: {
    borderWidth: 1,
    borderRadius: 2,
    paddingHorizontal: 10,
    paddingVertical: 10,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.65,
    shadowRadius: 20,
    elevation: 18,
  },
  sideRailLeft: {
    position: 'absolute',
    top: 10,
    bottom: 10,
    left: 2,
    width: 4,
    borderWidth: 0.8,
    borderRadius: 1,
  },
  sideRailRight: {
    position: 'absolute',
    top: 10,
    bottom: 10,
    right: 2,
    width: 4,
    borderWidth: 0.8,
    borderRadius: 1,
  },
  panelInnerBorder: {
    borderWidth: 1,
    borderRadius: 2,
    paddingHorizontal: 14,
    paddingVertical: 14,
    position: 'relative',
  },
  cornerTL: {
    position: 'absolute',
    top: -1,
    left: -1,
    width: 7,
    height: 7,
    borderTopWidth: 1.8,
    borderLeftWidth: 1.8,
  },
  cornerTR: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 7,
    height: 7,
    borderTopWidth: 1.8,
    borderRightWidth: 1.8,
  },
  cornerBL: {
    position: 'absolute',
    bottom: -1,
    left: -1,
    width: 7,
    height: 7,
    borderBottomWidth: 1.8,
    borderLeftWidth: 1.8,
  },
  cornerBR: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 7,
    height: 7,
    borderBottomWidth: 1.8,
    borderRightWidth: 1.8,
  },
});
