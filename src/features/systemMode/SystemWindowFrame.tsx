import React, { useEffect, useId, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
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

const GlowBarSvg: React.FC<{
  glowColor: string;
  coreColor: string;
  gradId: string;
}> = ({ glowColor, coreColor, gradId }) => (
  <Svg width="100%" height={14} viewBox="0 0 360 14" preserveAspectRatio="none">
    <Defs>
      <LinearGradient id={`${gradId}_outer`} x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0%" stopColor={glowColor} stopOpacity="0" />
        <Stop offset="15%" stopColor={glowColor} stopOpacity="0.65" />
        <Stop offset="50%" stopColor={glowColor} stopOpacity="0.95" />
        <Stop offset="85%" stopColor={glowColor} stopOpacity="0.65" />
        <Stop offset="100%" stopColor={glowColor} stopOpacity="0" />
      </LinearGradient>
      <LinearGradient id={`${gradId}_core`} x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0%" stopColor={coreColor} stopOpacity="0" />
        <Stop offset="20%" stopColor={coreColor} stopOpacity="0.95" />
        <Stop offset="50%" stopColor={coreColor} stopOpacity="1" />
        <Stop offset="80%" stopColor={coreColor} stopOpacity="0.95" />
        <Stop offset="100%" stopColor={coreColor} stopOpacity="0" />
      </LinearGradient>
    </Defs>
    {/* Soft outer bloom */}
    <Rect x={0} y={1} width={360} height={12} rx={6} fill={`url(#${gradId}_outer)`} opacity={0.34} />
    {/* Mid electric glow */}
    <Rect x={8} y={4} width={344} height={6} rx={3} fill={`url(#${gradId}_outer)`} opacity={0.78} />
    {/* Crisp bright white-cyan core line */}
    <Rect x={16} y={6} width={328} height={2.2} rx={1.1} fill={`url(#${gradId}_core)`} />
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
        <GlowBarSvg glowColor={accent} coreColor={hud.glowCore} gradId={`top_${reactId}`} />
      </Animated.View>

      {/* Dark Navy Panel with Thin White-Blue Outer & Inner Borders */}
      <Animated.View
        style={[
          styles.panelOuter,
          {
            backgroundColor: hud.panelBg,
            borderColor: withAlpha(hud.borderThin, 0.78),
            shadowColor: accent,
            opacity: panelOpacity,
            transform: [{ scaleY: panelScaleY }],
          },
          maxHeight ? { flexShrink: 1 } : null,
        ]}
      >
        <View
          style={[
            styles.panelInnerBorder,
            { borderColor: withAlpha(accent, 0.42) },
            maxHeight ? { flexShrink: 1 } : null,
          ]}
        >
          {/* Crisp Corner Reticles */}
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
        <GlowBarSvg glowColor={accent} coreColor={hud.glowCore} gradId={`bot_${reactId}`} />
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
    height: 14,
    zIndex: 4,
    marginVertical: -5,
  },
  panelOuter: {
    borderWidth: 1.4,
    borderRadius: 4,
    padding: 4,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 18,
    elevation: 16,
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
    width: 11,
    height: 11,
    borderTopWidth: 2,
    borderLeftWidth: 2,
  },
  cornerTR: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 11,
    height: 11,
    borderTopWidth: 2,
    borderRightWidth: 2,
  },
  cornerBL: {
    position: 'absolute',
    bottom: -1,
    left: -1,
    width: 11,
    height: 11,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
  },
  cornerBR: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 11,
    height: 11,
    borderBottomWidth: 2,
    borderRightWidth: 2,
  },
});
