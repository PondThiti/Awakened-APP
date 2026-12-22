import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { onColorFor, resolveDynamicSurface } from '../../app/theme';
import { useTheme } from '../../app/ThemeContext';

/**
 * 1. Tactile Spring Scale Pressable
 */
export const AnimatedPressable: React.FC<
  PressableProps & {
    style?: StyleProp<ViewStyle>;
    scaleTo?: number;
    reduceMotion?: boolean;
    children: React.ReactNode;
  }
> = ({ style, scaleTo = 0.95, reduceMotion = false, onPressIn, onPressOut, children, ...rest }) => {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = (e: any) => {
    if (!reduceMotion) {
      Animated.spring(scale, {
        toValue: scaleTo,
        useNativeDriver: true,
        speed: 35,
        bounciness: 6,
      }).start();
    }
    onPressIn?.(e);
  };

  const handlePressOut = (e: any) => {
    if (!reduceMotion) {
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 24,
        bounciness: 10,
      }).start();
    }
    onPressOut?.(e);
  };

  const flat = (StyleSheet.flatten(style) || {}) as ViewStyle;
  const {
    flex,
    flexGrow,
    flexShrink,
    flexBasis,
    width,
    minWidth,
    maxWidth,
    height,
    minHeight,
    maxHeight,
    margin,
    marginHorizontal,
    marginVertical,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    alignSelf,
    position,
    top,
    bottom,
    left,
    right,
    zIndex,
    ...innerStyle
  } = flat;

  const outerLayoutStyle: ViewStyle = {};
  if (flex !== undefined) outerLayoutStyle.flex = flex;
  if (flexGrow !== undefined) outerLayoutStyle.flexGrow = flexGrow;
  if (flexShrink !== undefined) outerLayoutStyle.flexShrink = flexShrink;
  if (flexBasis !== undefined) outerLayoutStyle.flexBasis = flexBasis;
  if (width !== undefined) outerLayoutStyle.width = width;
  if (minWidth !== undefined) outerLayoutStyle.minWidth = minWidth;
  if (maxWidth !== undefined) outerLayoutStyle.maxWidth = maxWidth;
  if (height !== undefined) outerLayoutStyle.height = height;
  if (minHeight !== undefined) outerLayoutStyle.minHeight = minHeight;
  if (maxHeight !== undefined) outerLayoutStyle.maxHeight = maxHeight;
  if (margin !== undefined) outerLayoutStyle.margin = margin;
  if (marginHorizontal !== undefined) outerLayoutStyle.marginHorizontal = marginHorizontal;
  if (marginVertical !== undefined) outerLayoutStyle.marginVertical = marginVertical;
  if (marginTop !== undefined) outerLayoutStyle.marginTop = marginTop;
  if (marginBottom !== undefined) outerLayoutStyle.marginBottom = marginBottom;
  if (marginLeft !== undefined) outerLayoutStyle.marginLeft = marginLeft;
  if (marginRight !== undefined) outerLayoutStyle.marginRight = marginRight;
  if (alignSelf !== undefined) outerLayoutStyle.alignSelf = alignSelf;
  if (position !== undefined) outerLayoutStyle.position = position;
  if (top !== undefined) outerLayoutStyle.top = top;
  if (bottom !== undefined) outerLayoutStyle.bottom = bottom;
  if (left !== undefined) outerLayoutStyle.left = left;
  if (right !== undefined) outerLayoutStyle.right = right;
  if (zIndex !== undefined) outerLayoutStyle.zIndex = zIndex;

  const fullInner: ViewStyle = {
    width: width !== undefined ? '100%' : undefined,
    height: height !== undefined ? '100%' : undefined,
  };

  return (
    <Pressable style={outerLayoutStyle} onPressIn={handlePressIn} onPressOut={handlePressOut} {...rest}>
      <Animated.View style={[fullInner, innerStyle, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

/**
 * 2. Smooth Screen / Tab Entrance Transition
 */
export const AnimatedScreenWrapper: React.FC<{
  triggerKey: string;
  reduceMotion?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}> = ({ triggerKey, reduceMotion = false, style, children }) => {
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(reduceMotion ? 0 : 14)).current;
  const scale = useRef(new Animated.Value(reduceMotion ? 1 : 0.985)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      scale.setValue(1);
      return;
    }
    opacity.setValue(0);
    translateY.setValue(14);
    scale.setValue(0.985);

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        speed: 20,
        bounciness: 6,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        speed: 22,
        bounciness: 5,
        useNativeDriver: true,
      }),
    ]).start();
  }, [triggerKey, reduceMotion]);

  return (
    <Animated.View
      style={[
        { flex: 1 },
        style,
        {
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

/**
 * 3. Staggered Card Entrance Animation
 */
export const AnimatedCard: React.FC<{
  index?: number;
  reduceMotion?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}> = ({ index = 0, reduceMotion = false, style, children }) => {
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(reduceMotion ? 0 : 18)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    const delay = Math.min(index * 65, 320);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 300,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        delay,
        speed: 18,
        bounciness: 6,
        useNativeDriver: true,
      }),
    ]).start();
  }, [reduceMotion]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

/**
 * 4. Smooth GPU-Accelerated Progress Bar (100% native driver, zero JS layout ticks or idle loops)
 */
export const AnimatedProgressBar: React.FC<{
  percent: number;
  fillColor: string;
  trackColor: string;
  borderColor: string;
  height?: number;
  reduceMotion?: boolean;
  style?: StyleProp<ViewStyle>;
}> = React.memo(({
  percent,
  fillColor,
  trackColor,
  borderColor,
  height = 12,
  reduceMotion = false,
  style,
}) => {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
  const [trackWidth, setTrackWidth] = useState(0);
  const animRatio = useRef(new Animated.Value(clamped / 100)).current;

  useEffect(() => {
    const nextRatio = clamped / 100;
    if (reduceMotion) {
      animRatio.setValue(nextRatio);
      return;
    }
    Animated.timing(animRatio, {
      toValue: nextRatio,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [clamped, reduceMotion, animRatio]);

  const translateX =
    trackWidth > 0
      ? animRatio.interpolate({
          inputRange: [0, 1],
          outputRange: [-trackWidth, 0],
          extrapolate: 'clamp',
        })
      : 0;

  return (
    <View
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 0 && w !== trackWidth) {
          setTrackWidth(w);
        }
      }}
      style={[
        {
          height,
          borderRadius: 999,
          borderWidth: 1,
          backgroundColor: trackColor,
          borderColor,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Animated.View
        style={{
          height: '100%',
          width: trackWidth > 0 ? trackWidth : `${clamped}%`,
          backgroundColor: fillColor,
          borderRadius: 999,
          transform: trackWidth > 0 ? [{ translateX }] : undefined,
        }}
      >
        {clamped > 8 && (
          <View
            style={{
              position: 'absolute',
              right: 0,
              top: 0,
              bottom: 0,
              width: 18,
              backgroundColor: onColorFor(fillColor),
              opacity: 0.22,
              borderRadius: 999,
            }}
          />
        )}
      </Animated.View>
    </View>
  );
});

const BAR_COLUMN_HEIGHT = 85;

/**
 * 5. Animated Vertical Chart Bar Column (GPU translateY, zero JS layout animation)
 */
export const AnimatedBarColumn: React.FC<{
  percent: number;
  color: string;
  trackColor: string;
  delay?: number;
  reduceMotion?: boolean;
}> = React.memo(({ percent, color, trackColor, delay = 0, reduceMotion = false }) => {
  const clamped = Math.min(100, Math.max(6, Number.isFinite(percent) ? percent : 6));
  const targetTranslateY = BAR_COLUMN_HEIGHT * (1 - clamped / 100);
  const animTranslateY = useRef(
    new Animated.Value(reduceMotion ? targetTranslateY : BAR_COLUMN_HEIGHT * 0.94)
  ).current;

  useEffect(() => {
    if (reduceMotion) {
      animTranslateY.setValue(targetTranslateY);
      return;
    }
    Animated.timing(animTranslateY, {
      toValue: targetTranslateY,
      duration: 380,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [targetTranslateY, delay, reduceMotion, animTranslateY]);

  return (
    <View
      style={{
        width: 20,
        height: BAR_COLUMN_HEIGHT,
        borderRadius: 6,
        overflow: 'hidden',
        backgroundColor: trackColor,
      }}
    >
      <Animated.View
        style={{
          width: '100%',
          height: BAR_COLUMN_HEIGHT,
          backgroundColor: color,
          borderRadius: 6,
          transform: [{ translateY: animTranslateY }],
        }}
      />
    </View>
  );
});

/**
 * 6. Continuous Gentle Breathing / Pulse Wrapper
 */
export const AnimatedPulseView: React.FC<{
  active?: boolean;
  reduceMotion?: boolean;
  minScale?: number;
  maxScale?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}> = ({
  active = true,
  reduceMotion = false,
  minScale = 1,
  maxScale = 1.07,
  duration = 1500,
  style,
  children,
}) => {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!active || reduceMotion) {
      scale.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, {
          toValue: maxScale,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: minScale,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, reduceMotion, minScale, maxScale, duration]);

  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      {children}
    </Animated.View>
  );
};

/**
 * 7. Spring Number Pop Text (pops whenever value changes)
 */
export const AnimatedNumberText: React.FC<{
  value: number | string;
  style?: StyleProp<TextStyle>;
  reduceMotion?: boolean;
  children?: React.ReactNode;
}> = ({ value, style, reduceMotion = false, children }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const isFirst = useRef(true);

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    if (reduceMotion) return;
    scale.setValue(1.24);
    Animated.spring(scale, {
      toValue: 1,
      speed: 20,
      bounciness: 12,
      useNativeDriver: true,
    }).start();
  }, [value, reduceMotion]);

  return (
    <Animated.Text style={[style, { transform: [{ scale }] }]}>
      {children ?? value}
    </Animated.Text>
  );
};

/**
 * 8. Floating "+XP" Toast Notification when Total XP increases
 */
export const FloatingXpToast: React.FC<{
  totalXp: number;
  primaryColor: string;
  reduceMotion?: boolean;
}> = ({ totalXp, primaryColor, reduceMotion = false }) => {
  const theme = useTheme();
  const prevXp = useRef(totalXp);
  const [delta, setDelta] = useState<number | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;
  const scale = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    const diff = totalXp - prevXp.current;
    prevXp.current = totalXp;
    if (diff > 0) {
      setDelta(diff);
      if (reduceMotion) {
        opacity.setValue(1);
        translateY.setValue(0);
        scale.setValue(1);
        const timer = setTimeout(() => setDelta(null), 1300);
        return () => clearTimeout(timer);
      }

      opacity.setValue(1);
      translateY.setValue(12);
      scale.setValue(0.75);

      Animated.parallel([
        Animated.spring(scale, {
          toValue: 1,
          speed: 22,
          bounciness: 12,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: -18,
          duration: 1100,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(650),
          Animated.timing(opacity, {
            toValue: 0,
            duration: 450,
            useNativeDriver: true,
          }),
        ]),
      ]).start(() => setDelta(null));
    }
  }, [totalXp, reduceMotion]);

  if (!delta) return null;

  const toastSurface = resolveDynamicSurface(primaryColor, theme);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.xpToast,
        {
          backgroundColor: toastSurface.bg,
          borderColor: theme.outline,
          borderWidth: 2,
          shadowColor: theme.shadow,
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      <Text style={[styles.xpToastText, { color: toastSurface.fg }]}>+{delta} XP</Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  xpToast: {
    position: 'absolute',
    top: 14,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
    zIndex: 999,
    elevation: 10,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
  },
  xpToastText: {
    fontWeight: '900',
    fontSize: 14,
    letterSpacing: 0.8,
  },
});
