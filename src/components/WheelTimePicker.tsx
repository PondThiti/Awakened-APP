import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityActionEvent,
  Animated,
  AppState,
  FlatList,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppTheme, radius, stroke } from '../app/theme';
import { useTheme } from '../app/ThemeContext';
import { AppIcon } from '../features/components/AppIcons';
import {
  getDeviceIs24HourFormat,
  performWheelTickHaptic,
} from '../services/nativeBridge';
import { triggerSelectionHaptic } from '../services/soundService';
import {
  TimePeriod,
  TimeSummaryMode,
  buildHourOptions,
  buildMinuteOptions,
  detectFallback24HourFormat,
  formatHHMM,
  formatTimeDisplay,
  formatTimeSummary,
  getLocalTimezoneOffsetLabel,
  normalizeMinuteStep,
  resolveWheelInitialTime,
  to12Hour,
  to24Hour,
  wrapIndex,
} from './wheelTimePickerUtils';

export {
  formatTimeDisplay,
  formatTimeSummary,
  resolveWheelInitialTime,
  to12Hour,
  to24Hour,
} from './wheelTimePickerUtils';

const ITEM_HEIGHT = 48;
const LOOP_CYCLES = 40;
const CENTER_CYCLE = Math.floor(LOOP_CYCLES / 2);
const PERIOD_OPTIONS: readonly TimePeriod[] = ['AM', 'PM'];

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList<WheelVirtualItem>);

interface WheelVirtualItem {
  key: string;
  optionIndex: number;
  label: string;
}

function triggerWheelTickHaptic(enabled: boolean): void {
  if (!enabled || Platform.OS === 'web') return;
  // Prefer native Android CLOCK_TICK / EFFECT_TICK (never crashes if ExpoHaptics isn't linked)
  if (performWheelTickHaptic()) return;
  try {
    // Fallback for Expo Go / iOS environments where expo-haptics is available, else light Vibration
    triggerSelectionHaptic(true);
  } catch {
    // Ignore on platforms/devices without haptics
  }
}

/**
 * Reactively resolves whether the user's device uses 24-hour clock format.
 * Reads Android's native `DateFormat.is24HourFormat` and refreshes whenever the app
 * returns to foreground (e.g., after toggling 24-hour time in system Settings).
 */
export function useDevice24HourFormat(override?: boolean): boolean {
  const [device24h, setDevice24h] = useState<boolean>(() => detectFallback24HourFormat());

  useEffect(() => {
    if (typeof override === 'boolean') return;
    let active = true;
    const refresh = async () => {
      const nativeVal = await getDeviceIs24HourFormat();
      if (!active) return;
      if (typeof nativeVal === 'boolean') {
        setDevice24h(nativeVal);
      } else {
        setDevice24h(detectFallback24HourFormat());
      }
    };
    void refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh();
      }
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [override]);

  return typeof override === 'boolean' ? override : device24h;
}

// ---------------------------------------------------------------------------
// Memoized Wheel Row — Native-driver scale & opacity interpolation (0 re-renders on scroll)
// ---------------------------------------------------------------------------

interface WheelRowProps {
  index: number;
  label: string;
  scrollY: Animated.Value;
  itemHeight: number;
  textColor: string;
  isPeriod?: boolean;
  onPress: (virtualIndex: number) => void;
}

const WheelRow = React.memo<WheelRowProps>(
  ({ index, label, scrollY, itemHeight, textColor, isPeriod, onPress }) => {
    const centerOffset = index * itemHeight;
    const inputRange = [
      centerOffset - itemHeight * 2,
      centerOffset - itemHeight,
      centerOffset,
      centerOffset + itemHeight,
      centerOffset + itemHeight * 2,
    ];

    const opacity = scrollY.interpolate({
      inputRange,
      outputRange: [0.22, 0.54, 1, 0.54, 0.22],
      extrapolate: 'clamp',
    });

    const scale = scrollY.interpolate({
      inputRange,
      outputRange: [0.8, 0.91, 1.12, 0.91, 0.8],
      extrapolate: 'clamp',
    });

    return (
      <Pressable
        onPress={() => onPress(index)}
        accessible={false}
        style={[styles.wheelRow, { height: itemHeight }]}
      >
        <Animated.Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={[
            isPeriod ? styles.periodText : styles.digitText,
            {
              color: textColor,
              opacity,
              transform: [{ scale }],
            },
          ]}
        >
          {label}
        </Animated.Text>
      </Pressable>
    );
  }
);

WheelRow.displayName = 'WheelRow';

// ---------------------------------------------------------------------------
// Individual Snapping Wheel Column (Looping for Hour/Minute, Bounded for AM/PM)
// ---------------------------------------------------------------------------

interface WheelColumnProps {
  options: readonly string[];
  selectedIndex: number;
  onSelectIndex: (nextIndex: number) => void;
  loop: boolean;
  visibleRows: number;
  itemHeight: number;
  width: number;
  textColor: string;
  isPeriod?: boolean;
  hapticsEnabled: boolean;
  accessibilityLabel: string;
  testID?: string;
}

const WheelColumn = React.memo<WheelColumnProps>(
  ({
    options,
    selectedIndex,
    onSelectIndex,
    loop,
    visibleRows,
    itemHeight,
    width,
    textColor,
    isPeriod = false,
    hapticsEnabled,
    accessibilityLabel,
    testID,
  }) => {
    const optionCount = options.length;
    const clampedSelected = wrapIndex(selectedIndex, optionCount);
    const padRows = Math.floor(visibleRows / 2);
    const wheelHeight = visibleRows * itemHeight;

    const virtualItems = useMemo<WheelVirtualItem[]>(() => {
      const cycles = loop ? LOOP_CYCLES : 1;
      const items: WheelVirtualItem[] = [];
      for (let c = 0; c < cycles; c++) {
        for (let i = 0; i < optionCount; i++) {
          items.push({
            key: `${c}-${i}-${options[i]}`,
            optionIndex: i,
            label: options[i],
          });
        }
      }
      return items;
    }, [loop, optionCount, options]);

    const toCenteredVirtualIndex = useCallback(
      (optIdx: number) => {
        const safe = wrapIndex(optIdx, optionCount);
        return loop ? CENTER_CYCLE * optionCount + safe : safe;
      },
      [loop, optionCount]
    );

    const initialVirtualIndex = toCenteredVirtualIndex(clampedSelected);
    const scrollY = useRef(new Animated.Value(initialVirtualIndex * itemHeight)).current;
    const listRef = useRef<FlatList<WheelVirtualItem> | null>(null);
    const lastTickVirtualRef = useRef<number>(initialVirtualIndex);
    const currentOptionRef = useRef<number>(clampedSelected);
    const isDraggingRef = useRef<boolean>(false);
    const isMomentumRef = useRef<boolean>(false);
    const dragSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Sync scroll position when controlled selectedIndex or option set changes externally
    useEffect(() => {
      if (isDraggingRef.current || isMomentumRef.current) return;
      const targetVirtual = toCenteredVirtualIndex(clampedSelected);
      const needsReset =
        currentOptionRef.current !== clampedSelected ||
        lastTickVirtualRef.current >= virtualItems.length;
      if (needsReset) {
        currentOptionRef.current = clampedSelected;
        lastTickVirtualRef.current = targetVirtual;
        const offset = targetVirtual * itemHeight;
        scrollY.setValue(offset);
        listRef.current?.scrollToOffset({ offset, animated: false });
      }
    }, [clampedSelected, itemHeight, scrollY, toCenteredVirtualIndex, virtualItems.length]);

    // Ensure initial centered position after mount or visibleRows/optionCount change
    useEffect(() => {
      const targetVirtual = toCenteredVirtualIndex(clampedSelected);
      const offset = targetVirtual * itemHeight;
      lastTickVirtualRef.current = targetVirtual;
      currentOptionRef.current = clampedSelected;
      scrollY.setValue(offset);
      const id = setTimeout(() => {
        listRef.current?.scrollToOffset({ offset, animated: false });
      }, 0);
      return () => clearTimeout(id);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [optionCount, loop, itemHeight]);

    // Fire light haptic tick every time scroll crosses an item center (no React setState!)
    useEffect(() => {
      const listenerId = scrollY.addListener(({ value }) => {
        const tickIdx = Math.round(value / itemHeight);
        if (
          tickIdx !== lastTickVirtualRef.current &&
          tickIdx >= 0 &&
          tickIdx < virtualItems.length
        ) {
          lastTickVirtualRef.current = tickIdx;
          if (isDraggingRef.current || isMomentumRef.current) {
            triggerWheelTickHaptic(hapticsEnabled);
          }
        }
      });
      return () => {
        scrollY.removeListener(listenerId);
      };
    }, [hapticsEnabled, itemHeight, scrollY, virtualItems.length]);

    useEffect(() => {
      return () => {
        if (dragSettleTimerRef.current) {
          clearTimeout(dragSettleTimerRef.current);
          dragSettleTimerRef.current = null;
        }
      };
    }, []);

    const finalizeSnap = useCallback(
      (rawOffsetY: number, snapAnim: boolean) => {
        const maxIdx = Math.max(0, virtualItems.length - 1);
        const snappedVirtual = Math.max(0, Math.min(maxIdx, Math.round(rawOffsetY / itemHeight)));
        const nextOptIdx = loop ? wrapIndex(snappedVirtual, optionCount) : snappedVirtual;

        const targetOffset = snappedVirtual * itemHeight;
        if (snapAnim && Math.abs(rawOffsetY - targetOffset) > 0.5) {
          listRef.current?.scrollToOffset({ offset: targetOffset, animated: true });
        }

        // Silently re-center looping wheel so user can spin infinitely without hitting edges
        if (loop) {
          const centeredVirtual = CENTER_CYCLE * optionCount + nextOptIdx;
          if (Math.abs(snappedVirtual - centeredVirtual) >= optionCount * 4) {
            const recenterOffset = centeredVirtual * itemHeight;
            lastTickVirtualRef.current = centeredVirtual;
            scrollY.setValue(recenterOffset);
            listRef.current?.scrollToOffset({ offset: recenterOffset, animated: false });
          } else {
            lastTickVirtualRef.current = snappedVirtual;
          }
        } else {
          lastTickVirtualRef.current = snappedVirtual;
        }

        if (nextOptIdx !== currentOptionRef.current) {
          currentOptionRef.current = nextOptIdx;
          onSelectIndex(nextOptIdx);
        }
      },
      [itemHeight, loop, onSelectIndex, optionCount, scrollY, virtualItems.length]
    );

    const handleScroll = useMemo(
      () =>
        Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
        }),
      [scrollY]
    );

    const handleScrollBeginDrag = useCallback(() => {
      if (dragSettleTimerRef.current) {
        clearTimeout(dragSettleTimerRef.current);
        dragSettleTimerRef.current = null;
      }
      isDraggingRef.current = true;
      isMomentumRef.current = false;
    }, []);

    const handleMomentumScrollBegin = useCallback(() => {
      if (dragSettleTimerRef.current) {
        clearTimeout(dragSettleTimerRef.current);
        dragSettleTimerRef.current = null;
      }
      isMomentumRef.current = true;
    }, []);

    const handleMomentumScrollEnd = useCallback(
      (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        isDraggingRef.current = false;
        isMomentumRef.current = false;
        finalizeSnap(e.nativeEvent.contentOffset.y, false);
      },
      [finalizeSnap]
    );

    const handleScrollEndDrag = useCallback(
      (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const y = e.nativeEvent.contentOffset.y;
        isDraggingRef.current = false;
        if (dragSettleTimerRef.current) {
          clearTimeout(dragSettleTimerRef.current);
        }
        // Fallback settle when finger lifts with ~0 velocity and momentum doesn't fire
        dragSettleTimerRef.current = setTimeout(() => {
          dragSettleTimerRef.current = null;
          if (!isMomentumRef.current && !isDraggingRef.current) {
            finalizeSnap(y, true);
          }
        }, 90);
      },
      [finalizeSnap]
    );

    const handleRowPress = useCallback(
      (virtualIndex: number) => {
        const offset = virtualIndex * itemHeight;
        isMomentumRef.current = false;
        isDraggingRef.current = false;
        listRef.current?.scrollToOffset({ offset, animated: true });
        triggerWheelTickHaptic(hapticsEnabled);
        finalizeSnap(offset, false);
      },
      [finalizeSnap, hapticsEnabled, itemHeight]
    );

    const handleAccessibilityAction = useCallback(
      (event: AccessibilityActionEvent) => {
        const actionName = event.nativeEvent.actionName;
        if (actionName !== 'increment' && actionName !== 'decrement') return;
        const delta = actionName === 'increment' ? 1 : -1;
        const nextOpt = loop
          ? wrapIndex(currentOptionRef.current + delta, optionCount)
          : Math.max(0, Math.min(optionCount - 1, currentOptionRef.current + delta));
        if (nextOpt === currentOptionRef.current) return;
        const targetVirtual = toCenteredVirtualIndex(nextOpt);
        const offset = targetVirtual * itemHeight;
        currentOptionRef.current = nextOpt;
        lastTickVirtualRef.current = targetVirtual;
        scrollY.setValue(offset);
        listRef.current?.scrollToOffset({ offset, animated: true });
        triggerWheelTickHaptic(hapticsEnabled);
        onSelectIndex(nextOpt);
      },
      [hapticsEnabled, itemHeight, loop, onSelectIndex, optionCount, scrollY, toCenteredVirtualIndex]
    );

    const getItemLayout = useCallback(
      (_: ArrayLike<WheelVirtualItem> | null | undefined, index: number) => ({
        length: itemHeight,
        offset: itemHeight * index,
        index,
      }),
      [itemHeight]
    );

    const renderItem = useCallback(
      ({ item, index }: { item: WheelVirtualItem; index: number }) => (
        <WheelRow
          index={index}
          label={item.label}
          scrollY={scrollY}
          itemHeight={itemHeight}
          textColor={textColor}
          isPeriod={isPeriod}
          onPress={handleRowPress}
        />
      ),
      [handleRowPress, isPeriod, itemHeight, scrollY, textColor]
    );

    const keyExtractor = useCallback((item: WheelVirtualItem) => item.key, []);

    const currentLabel = options[clampedSelected] ?? '';

    return (
      <View
        testID={testID}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: currentLabel }}
        accessibilityActions={[
          { name: 'increment' },
          { name: 'decrement' },
        ]}
        onAccessibilityAction={handleAccessibilityAction}
        style={{ width, height: wheelHeight, overflow: 'hidden' }}
      >
        <AnimatedFlatList
          ref={listRef as React.RefObject<FlatList<WheelVirtualItem>>}
          data={virtualItems}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          getItemLayout={getItemLayout}
          initialScrollIndex={initialVirtualIndex}
          showsVerticalScrollIndicator={false}
          bounces={!loop}
          overScrollMode="never"
          nestedScrollEnabled
          snapToInterval={itemHeight}
          snapToAlignment="start"
          decelerationRate="fast"
          windowSize={5}
          initialNumToRender={visibleRows + 4}
          maxToRenderPerBatch={7}
          removeClippedSubviews={Platform.OS === 'android'}
          contentContainerStyle={{
            paddingVertical: padRows * itemHeight,
          }}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          onScrollBeginDrag={handleScrollBeginDrag}
          onMomentumScrollBegin={handleMomentumScrollBegin}
          onMomentumScrollEnd={handleMomentumScrollEnd}
          onScrollEndDrag={handleScrollEndDrag}
        />
      </View>
    );
  }
);

WheelColumn.displayName = 'WheelColumn';

// ---------------------------------------------------------------------------
// Main Controlled WheelTimePicker Component
// ---------------------------------------------------------------------------

export interface WheelTimePickerProps {
  /** Controlled 24h "HH:MM" time string. Omit when creating new to default to current local time. */
  value?: string | null;
  /** Emits normalized 24h "HH:MM" whenever the selected time changes. */
  onChange: (nextValue: string) => void;
  /** Force 24-hour (true) or 12-hour AM/PM (false). Omit to follow device's system format. */
  use24h?: boolean;
  /** Minute step (default 1; supports 5, 10, 15, etc.). */
  minuteStep?: number;
  /** UI language for labels and countdown summary. */
  lang?: 'th' | 'en';
  /** Optional ISO repeat weekdays (1=Mon..7=Sun) for countdown calculation. */
  repeatDays?: number[];
  /** Contextual wording for the summary banner below the wheel. */
  summaryMode?: TimeSummaryMode;
  /** Show live countdown summary below the wheel (default true). */
  showSummary?: boolean;
  /** Show local timezone offset badge (default true). */
  showTimezone?: boolean;
  /** Enable light tick haptics when scrolling values (default true). */
  hapticsEnabled?: boolean;
  /** Optional explicit theme override (defaults to ThemeContext). */
  theme?: AppTheme;
  testID?: string;
}

export const WheelTimePicker: React.FC<WheelTimePickerProps> = ({
  value,
  onChange,
  use24h,
  minuteStep = 1,
  lang = 'th',
  repeatDays,
  summaryMode = 'alarm',
  showSummary = true,
  showTimezone = true,
  hapticsEnabled = true,
  theme: themeOverride,
  testID,
}) => {
  const ctxTheme = useTheme();
  const theme = themeOverride ?? ctxTheme;
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const resolvedUse24h = useDevice24HourFormat(use24h);
  const step = normalizeMinuteStep(minuteStep);

  // Live clock tick (refreshes countdown every 15s and immediately on AppState 'active' / timezone change)
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => {
      setNowTick(new Date());
    }, 15_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setNowTick(new Date());
      }
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, []);

  // Resolve initial / controlled value (editing preserves saved value; new defaults to local now)
  const initialFallbackRef = useRef<Date>(new Date());
  const resolved = useMemo(
    () =>
      resolveWheelInitialTime(value, {
        now: initialFallbackRef.current,
        minuteStep: step,
      }),
    [value, step]
  );

  // Responsive dimensions for small/large screens & portrait/landscape rotation
  const isCompactHeight = screenHeight < 500;
  const visibleRows = isCompactHeight ? 3 : 5;
  const wheelHeight = visibleRows * ITEM_HEIGHT;
  const bandTop = Math.floor(visibleRows / 2) * ITEM_HEIGHT;
  const compactColWidth = screenWidth < 360 ? 68 : 82;
  const periodColWidth = screenWidth < 360 ? 62 : 72;

  const hourValues = useMemo(() => buildHourOptions(resolvedUse24h), [resolvedUse24h]);
  const hourLabels = useMemo(
    () =>
      hourValues.map((h) => (resolvedUse24h ? String(h).padStart(2, '0') : String(h))),
    [hourValues, resolvedUse24h]
  );

  const minuteValues = useMemo(() => buildMinuteOptions(step), [step]);
  const minuteLabels = useMemo(
    () => minuteValues.map((m) => String(m).padStart(2, '0')),
    [minuteValues]
  );

  const { hour12, period } = useMemo(() => to12Hour(resolved.hour), [resolved.hour]);

  const selectedHourIndex = resolvedUse24h ? resolved.hour : hour12 - 1;
  const selectedMinuteIndex = useMemo(() => {
    const idx = minuteValues.indexOf(resolved.minute);
    return idx >= 0 ? idx : 0;
  }, [minuteValues, resolved.minute]);
  const selectedPeriodIndex = period === 'PM' ? 1 : 0;

  const handleSelectHourIndex = useCallback(
    (idx: number) => {
      const picked = hourValues[wrapIndex(idx, hourValues.length)] ?? 0;
      const nextHour24 = resolvedUse24h ? picked : to24Hour(picked, period);
      onChange(formatHHMM(nextHour24, resolved.minute));
    },
    [hourValues, onChange, period, resolved.minute, resolvedUse24h]
  );

  const handleSelectMinuteIndex = useCallback(
    (idx: number) => {
      const pickedMin = minuteValues[wrapIndex(idx, minuteValues.length)] ?? 0;
      onChange(formatHHMM(resolved.hour, pickedMin));
    },
    [minuteValues, onChange, resolved.hour]
  );

  const handleSelectPeriodIndex = useCallback(
    (idx: number) => {
      const nextPeriod: TimePeriod = idx === 1 ? 'PM' : 'AM';
      const nextHour24 = to24Hour(hour12, nextPeriod);
      onChange(formatHHMM(nextHour24, resolved.minute));
    },
    [hour12, onChange, resolved.minute]
  );

  const summaryText = useMemo(
    () =>
      formatTimeSummary(resolved.hour, resolved.minute, {
        now: nowTick,
        repeatDays,
        lang,
        mode: summaryMode,
      }),
    [lang, nowTick, repeatDays, resolved.hour, resolved.minute, summaryMode]
  );

  const tzLabel = useMemo(() => getLocalTimezoneOffsetLabel(nowTick), [nowTick]);
  const formattedDisplay = useMemo(
    () => formatTimeDisplay(resolved.hour, resolved.minute, resolvedUse24h),
    [resolved.hour, resolved.minute, resolvedUse24h]
  );

  const isTh = lang === 'th';

  return (
    <View testID={testID} style={styles.root}>
      {/* Column labels */}
      <View style={styles.columnHeaderRow}>
        <Text
          style={[styles.columnLabel, { width: compactColWidth, color: theme.textMuted }]}
          numberOfLines={1}
        >
          {isTh ? 'ชั่วโมง' : 'HOUR'}
        </Text>
        <View style={styles.colonSpacer} />
        <Text
          style={[styles.columnLabel, { width: compactColWidth, color: theme.textMuted }]}
          numberOfLines={1}
        >
          {isTh ? 'นาที' : 'MIN'}
        </Text>
        {!resolvedUse24h && (
          <>
            <View style={styles.periodSpacer} />
            <Text
              style={[styles.columnLabel, { width: periodColWidth, color: theme.textMuted }]}
              numberOfLines={1}
            >
              {isTh ? 'ช่วงเวลา' : 'AM/PM'}
            </Text>
          </>
        )}
      </View>

      {/* Wheel Stage Container */}
      <View
        style={[
          styles.wheelStage,
          {
            height: wheelHeight,
            backgroundColor: theme.surfaceVariant,
            borderColor: theme.outline,
          },
        ]}
        accessibilityLabel={
          isTh ? `ตัวเลือกเวลา ปัจจุบันเลือก ${formattedDisplay}` : `Time picker, selected ${formattedDisplay}`
        }
      >
        {/* Center Highlight Selection Band */}
        <View
          pointerEvents="none"
          style={[
            styles.selectionBand,
            {
              top: bandTop,
              height: ITEM_HEIGHT,
              backgroundColor: theme.primaryContainer,
              borderTopColor: theme.outline,
              borderBottomColor: theme.outline,
            },
          ]}
        />

        {/* Wheels Row */}
        <View style={styles.wheelsRow}>
          <WheelColumn
            testID={testID ? `${testID}-hour` : undefined}
            options={hourLabels}
            selectedIndex={selectedHourIndex}
            onSelectIndex={handleSelectHourIndex}
            loop
            visibleRows={visibleRows}
            itemHeight={ITEM_HEIGHT}
            width={compactColWidth}
            textColor={theme.onSurface}
            hapticsEnabled={hapticsEnabled}
            accessibilityLabel={isTh ? 'เลือกชั่วโมง ปัดขึ้นลงเพื่อปรับค่า' : 'Hour wheel'}
          />

          <View
            pointerEvents="none"
            style={[styles.colonWrap, { height: wheelHeight }]}
          >
            <Text
              maxFontSizeMultiplier={1.25}
              style={[styles.colonText, { color: theme.onPrimaryContainer }]}
            >
              :
            </Text>
          </View>

          <WheelColumn
            testID={testID ? `${testID}-minute` : undefined}
            options={minuteLabels}
            selectedIndex={selectedMinuteIndex}
            onSelectIndex={handleSelectMinuteIndex}
            loop
            visibleRows={visibleRows}
            itemHeight={ITEM_HEIGHT}
            width={compactColWidth}
            textColor={theme.onSurface}
            hapticsEnabled={hapticsEnabled}
            accessibilityLabel={isTh ? 'เลือกนาที ปัดขึ้นลงเพื่อปรับค่า' : 'Minute wheel'}
          />

          {!resolvedUse24h && (
            <>
              <View style={styles.periodSpacer} />
              <WheelColumn
                testID={testID ? `${testID}-period` : undefined}
                options={PERIOD_OPTIONS}
                selectedIndex={selectedPeriodIndex}
                onSelectIndex={handleSelectPeriodIndex}
                loop={false}
                visibleRows={visibleRows}
                itemHeight={ITEM_HEIGHT}
                width={periodColWidth}
                textColor={theme.onSurface}
                isPeriod
                hapticsEnabled={hapticsEnabled}
                accessibilityLabel={isTh ? 'เลือกช่วงเวลา AM หรือ PM' : 'AM or PM period wheel'}
              />
            </>
          )}
        </View>
      </View>

      {/* Live Countdown Summary + Timezone Pill */}
      {showSummary && (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.summaryBanner,
            {
              backgroundColor: theme.primaryContainer,
              borderColor: theme.outlineVariant,
            },
          ]}
        >
          <AppIcon name="clock" size={14} color={theme.onPrimaryContainer} />
          <Text
            style={[styles.summaryText, { color: theme.onPrimaryContainer }]}
            numberOfLines={2}
          >
            {summaryText}
          </Text>
          {showTimezone && (
            <View
              style={[
                styles.tzPill,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.outlineVariant,
                },
              ]}
            >
              <Text style={[styles.tzText, { color: theme.textMuted }]}>{tzLabel}</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

// ---------------------------------------------------------------------------
// Shared Reusable Modal Sheet Powered by WheelTimePicker (used across all screens)
// ---------------------------------------------------------------------------

export interface WheelTimePickerModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  /** Existing saved time ("HH:MM"), or omit/null when creating new to default to now. */
  initialValue?: string | null;
  lang?: 'th' | 'en';
  use24h?: boolean;
  defaultMinuteStep?: 1 | 5;
  allowStepToggle?: boolean;
  repeatDays?: number[];
  summaryMode?: TimeSummaryMode;
  hapticsEnabled?: boolean;
  saveLabel?: string;
  cancelLabel?: string;
  /** Optional extra controls rendered below the wheel (e.g., Repeat Days & Sound Test for Alarm). */
  extraContent?: React.ReactNode;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}

export const WheelTimePickerModal: React.FC<WheelTimePickerModalProps> = ({
  visible,
  title,
  subtitle,
  initialValue,
  lang = 'th',
  use24h,
  defaultMinuteStep = 1,
  allowStepToggle = true,
  repeatDays,
  summaryMode = 'alarm',
  hapticsEnabled = true,
  saveLabel,
  cancelLabel,
  extraContent,
  onCancel,
  onConfirm,
}) => {
  const theme = useTheme();
  const isTh = lang === 'th';
  const [step, setStep] = useState<1 | 5>(defaultMinuteStep);
  const [draftTime, setDraftTime] = useState<string>(() =>
    resolveWheelInitialTime(initialValue, { minuteStep: defaultMinuteStep }).normalized
  );

  // Reset draft cleanly every time the modal opens
  useEffect(() => {
    if (!visible) return;
    setStep(defaultMinuteStep);
    setDraftTime(
      resolveWheelInitialTime(initialValue, { minuteStep: defaultMinuteStep }).normalized
    );
  }, [visible, initialValue, defaultMinuteStep]);

  const handleToggleStep = (nextStep: 1 | 5) => {
    if (nextStep === step) return;
    triggerWheelTickHaptic(hapticsEnabled);
    setStep(nextStep);
    setDraftTime((prev) => resolveWheelInitialTime(prev, { minuteStep: nextStep }).normalized);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}>
        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: theme.surface,
              borderColor: theme.outline,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleRow}>
              <AppIcon name="clock" size={18} color={theme.accent} />
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.modalTitle, { color: theme.onSurface }]}
                  numberOfLines={1}
                >
                  {title}
                </Text>
                {subtitle ? (
                  <Text
                    style={[styles.modalSubtitle, { color: theme.textMuted }]}
                    numberOfLines={2}
                  >
                    {subtitle}
                  </Text>
                ) : null}
              </View>
            </View>
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel={isTh ? 'ปิดหน้าต่างเลือกเวลา' : 'Close time picker'}
              hitSlop={10}
              style={styles.closeBtn}
            >
              <Text style={[styles.closeBtnText, { color: theme.textMuted }]}>✕</Text>
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {/* Optional Minute Step Selector (1 min / 5 min) */}
            {allowStepToggle && (
              <View style={styles.stepRow}>
                <Text style={[styles.stepLabel, { color: theme.textSecondary }]}>
                  {isTh ? 'ช่วงละ:' : 'Step:'}
                </Text>
                <View style={styles.stepChips}>
                  {([1, 5] as const).map((opt) => {
                    const active = step === opt;
                    return (
                      <Pressable
                        key={opt}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => handleToggleStep(opt)}
                        style={[
                          styles.stepChip,
                          {
                            backgroundColor: active ? theme.primary : theme.surfaceVariant,
                            borderColor: active ? theme.outline : theme.outlineVariant,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.stepChipText,
                            { color: active ? theme.onPrimary : theme.onSurfaceVariant },
                          ]}
                        >
                          {isTh ? `${opt} นาที` : `${opt}m`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            <WheelTimePicker
              value={draftTime}
              onChange={setDraftTime}
              use24h={use24h}
              minuteStep={step}
              lang={lang}
              repeatDays={repeatDays}
              summaryMode={summaryMode}
              hapticsEnabled={hapticsEnabled}
            />

            {extraContent ? <View style={styles.extraWrap}>{extraContent}</View> : null}

            {/* Action Buttons */}
            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                onPress={onCancel}
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    backgroundColor: pressed ? theme.statePressed : theme.surfaceVariant,
                    borderColor: theme.outlineVariant,
                  },
                ]}
              >
                <Text style={[styles.actionBtnText, { color: theme.onSurfaceVariant }]}>
                  {cancelLabel ?? (isTh ? 'ยกเลิก' : 'Cancel')}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => onConfirm(draftTime)}
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    flex: 1.4,
                    backgroundColor: pressed ? theme.statePressed : theme.primary,
                    borderColor: theme.outline,
                  },
                ]}
              >
                {({ pressed }) => (
                  <Text
                    style={[
                      styles.actionBtnText,
                      { color: pressed ? theme.onSurface : theme.onPrimary },
                    ]}
                  >
                    {saveLabel ?? (isTh ? '✓ บันทึกเวลา' : '✓ Save Time')}
                  </Text>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    width: '100%',
    alignItems: 'center',
  },
  columnHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  columnLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  colonSpacer: {
    width: 24,
  },
  periodSpacer: {
    width: 10,
  },
  wheelStage: {
    width: '100%',
    borderRadius: radius.card,
    borderWidth: stroke,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectionBand: {
    position: 'absolute',
    left: 10,
    right: 10,
    borderRadius: radius.input,
    borderTopWidth: 2,
    borderBottomWidth: 2,
  },
  wheelsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelRow: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  digitText: {
    fontSize: 28,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    includeFontPadding: true,
    textAlign: 'center',
  },
  periodText: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: 0.6,
    includeFontPadding: true,
    textAlign: 'center',
  },
  colonWrap: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colonText: {
    fontSize: 28,
    fontWeight: '900',
    marginTop: -2,
  },
  summaryBanner: {
    marginTop: 10,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radius.input,
    borderWidth: 1.5,
  },
  summaryText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
    lineHeight: 18,
  },
  tzPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.chip,
    borderWidth: 1,
  },
  tzText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '92%',
    borderRadius: radius.card,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2.5,
    borderRightWidth: stroke + 2.5,
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  modalTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  modalSubtitle: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  closeBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  closeBtnText: {
    fontSize: 18,
    fontWeight: '800',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  stepChips: {
    flexDirection: 'row',
    gap: 6,
  },
  stepChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.chip,
    borderWidth: 1.5,
  },
  stepChipText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  extraWrap: {
    marginTop: 12,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  actionBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: radius.input,
    borderWidth: stroke,
  },
  actionBtnText: {
    fontSize: 13.5,
    fontWeight: '900',
  },
});
