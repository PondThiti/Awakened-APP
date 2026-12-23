import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { AppTheme, radius, stroke } from '../../app/theme';
import { useTheme } from '../../app/ThemeContext';
import { AppIcon, AppIconName } from './AppIcons';
import { triggerSelectionHaptic } from '../../services/soundService';
import { t } from '../../l10n/translations';
import { CharacterId, LanguageCode } from '../../core/engine/types';
import { CharacterSvg } from '../characters/CharacterSvg';

// ============================================================================
// 1. DripEdge — Organic Asymmetric Ink Drip Border (Pure RN Views, Crash-Safe)
// ============================================================================
export interface DripEdgeProps {
  seed?: number;
  color?: string;
  bgColor?: string;
  height?: number;
  flip?: boolean;
  style?: StyleProp<ViewStyle>;
}

const DRIP_PATTERNS: ReadonlyArray<ReadonlyArray<number>> = [
  [0.55, 0.22, 0.85, 0.3, 0.65, 0.18, 0.92, 0.28, 0.5, 0.2, 0.72],
  [0.35, 0.78, 0.24, 0.9, 0.32, 0.68, 0.2, 0.82, 0.26, 0.6, 0.3],
  [0.7, 0.25, 0.58, 0.2, 0.95, 0.34, 0.62, 0.22, 0.84, 0.28, 0.45],
  [0.42, 0.88, 0.28, 0.64, 0.2, 0.76, 0.3, 0.92, 0.22, 0.54, 0.36],
  [0.8, 0.26, 0.68, 0.22, 0.48, 0.86, 0.24, 0.6, 0.3, 0.9, 0.25],
  [0.5, 0.2, 0.9, 0.28, 0.58, 0.24, 0.78, 0.32, 0.94, 0.22, 0.62],
];

export const DripEdge: React.FC<DripEdgeProps> = React.memo(({
  seed = 1,
  color,
  bgColor,
  height = 28,
  flip = false,
  style,
}) => {
  const theme = useTheme();
  const dripColor = color ?? theme.headerSurface;
  const dripBgColor = bgColor ?? theme.background;
  const motif = theme.characterMotif;

  if (motif !== 'ink_drops') {
    let wavePath = '';
    if (motif === 'sakura_petals') {
      // Soft scalloped sakura petal arches
      wavePath =
        'M 0 0 H 360 V 10 Q 340 24 320 12 Q 300 26 280 12 Q 260 22 240 12 Q 220 26 200 12 Q 180 24 160 12 Q 140 26 120 12 Q 100 22 80 12 Q 60 26 40 12 Q 20 24 0 10 Z';
    } else if (motif === 'forest_leaves') {
      // Gentle botanical leaf-tip waves
      wavePath =
        'M 0 0 H 360 V 10 C 335 24, 315 6, 290 16 C 265 26, 240 8, 215 18 C 190 26, 165 6, 140 16 C 115 26, 90 8, 65 18 C 40 26, 20 8, 0 14 Z';
    } else if (motif === 'moon_stars') {
      // Crisp moonlit ridge peaks
      wavePath =
        'M 0 0 H 360 V 10 L 332 22 L 304 10 L 274 25 L 244 11 L 212 22 L 180 8 L 148 24 L 116 11 L 84 23 L 54 10 L 26 22 L 0 10 Z';
    } else if (motif === 'circuit_sparks') {
      // Stepped tech circuit trace edge
      wavePath =
        'M 0 0 H 360 V 11 H 322 L 312 21 H 264 L 254 11 H 214 L 204 22 H 154 L 144 11 H 104 L 94 21 H 46 L 36 11 H 0 Z';
    } else {
      // flame_embers — lively flickering flame wave
      wavePath =
        'M 0 0 H 360 V 10 Q 345 25 326 11 Q 308 27 288 10 Q 268 24 250 12 Q 230 27 210 10 Q 190 25 170 11 Q 150 27 130 10 Q 110 24 90 12 Q 70 27 50 10 Q 30 25 14 11 L 0 16 Z';
    }

    return (
      <View
        pointerEvents="none"
        style={[
          {
            width: '100%',
            height,
            backgroundColor: dripBgColor,
            overflow: 'hidden',
            transform: flip ? [{ scaleY: -1 }] : undefined,
          },
          style,
        ]}
      >
        <Svg width="100%" height={height} viewBox="0 0 360 28" preserveAspectRatio="none">
          <Path d={wavePath} fill={dripColor} />
          {motif === 'circuit_sparks' && (
            <>
              <Circle cx="179" cy="24" r="2.2" fill={theme.headerAccent} />
              <Circle cx="288" cy="24" r="2.2" fill={theme.headerAccent} />
              <Circle cx="70" cy="24" r="2.2" fill={theme.headerAccent} />
            </>
          )}
        </Svg>
      </View>
    );
  }

  const pattern = DRIP_PATTERNS[Math.abs(seed) % DRIP_PATTERNS.length];

  return (
    <View
      pointerEvents="none"
      style={[
        {
          width: '100%',
          height,
          backgroundColor: dripBgColor,
          overflow: 'hidden',
          transform: flip ? [{ scaleY: -1 }] : undefined,
        },
        style,
      ]}
    >
      {/* Top solid ink bar connecting all drips */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: Math.max(8, Math.round(height * 0.36)),
          backgroundColor: dripColor,
        }}
      />

      {/* Organic alternating ink fingers & cream hollows */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          width: '100%',
          height,
        }}
      >
        {pattern.map((ratio, idx) => {
          const isDrip = idx % 2 === 0;
          const segHeight = Math.max(8, Math.round(height * ratio));
          if (isDrip) {
            const hasFloatingDrop = ratio >= 0.85;
            return (
              <View
                key={idx}
                style={{
                  flex: 1.15,
                  alignItems: 'center',
                }}
              >
                <View
                  style={{
                    width: '100%',
                    height: segHeight,
                    backgroundColor: dripColor,
                    borderBottomLeftRadius: 999,
                    borderBottomRightRadius: 999,
                  }}
                />
                {hasFloatingDrop && (
                  <View
                    style={{
                      width: 6,
                      height: 7,
                      borderRadius: 4,
                      backgroundColor: dripColor,
                      marginTop: 2,
                    }}
                  />
                )}
              </View>
            );
          }

          const cutoutHeight = Math.max(
            6,
            Math.round(height * (1 - ratio) * 0.68)
          );
          return (
            <View
              key={idx}
              style={{
                flex: 0.9,
                height,
                justifyContent: 'flex-end',
              }}
            >
              <View
                style={{
                  width: '100%',
                  height: cutoutHeight,
                  backgroundColor: dripBgColor,
                  borderTopLeftRadius: 999,
                  borderTopRightRadius: 999,
                }}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
});

// ============================================================================
// 2. InkCard — Thick 2.5px Ink Border + Crisp Hard Offset Shadow
// ============================================================================
export interface InkCardProps {
  children: React.ReactNode;
  theme?: AppTheme;
  variant?: 'default' | 'peach' | 'ink' | 'soft';
  noShadow?: boolean;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}

export const InkCard: React.FC<InkCardProps> = ({
  children,
  theme,
  variant = 'default',
  noShadow = false,
  style,
  onPress,
}) => {
  const fallbackTheme = useTheme();
  const activeTheme = theme ?? fallbackTheme;
  const isDark = activeTheme.mode === 'dark';
  const bg =
    variant === 'peach'
      ? activeTheme.primary
      : variant === 'soft'
      ? activeTheme.primaryContainer
      : variant === 'ink'
      ? activeTheme.inverseSurface
      : activeTheme.surface;

  const borderCol = activeTheme.outline;
  const isSys = Boolean(activeTheme.isSystemTheme);
  const cardStyle: ViewStyle = isSys
    ? {
        backgroundColor: bg,
        borderColor: borderCol,
        borderWidth: 1.25,
        borderTopWidth: 2,
        borderTopColor: activeTheme.primary,
        borderRadius: 6,
        padding: activeTheme.ui.spacing.md,
      }
    : {
        backgroundColor: bg,
        borderColor: borderCol,
        borderWidth: stroke,
        borderBottomWidth: noShadow ? stroke : stroke + 2.5,
        borderRightWidth: noShadow ? stroke : stroke + 2.5,
        borderRadius: radius.card,
        padding: activeTheme.ui.spacing.md,
      };

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          cardStyle,
          pressed && { transform: [{ translateY: 1.5 }] },
          style,
        ]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={[cardStyle, style]}>{children}</View>;
};

// ============================================================================
// 3. PillButton — Full Capsule Button with Thick Ink Outline
// ============================================================================
export interface PillButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'dark' | 'outline' | 'soft';
  icon?: AppIconName;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  soundEnabled?: boolean;
}

export const PillButton: React.FC<PillButtonProps> = ({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  size = 'md',
  style,
  soundEnabled = true,
}) => {
  const activeTheme = useTheme();
  const bg = disabled
    ? activeTheme.disabled
    : variant === 'primary'
    ? activeTheme.primary
    : variant === 'dark'
    ? activeTheme.inverseSurface
    : variant === 'soft'
    ? activeTheme.primaryContainer
    : activeTheme.surface;

  const textColor = disabled
    ? activeTheme.onDisabled
    : variant === 'primary'
    ? activeTheme.onPrimary
    : variant === 'dark'
    ? activeTheme.onInverseSurface
    : variant === 'soft'
    ? activeTheme.onPrimaryContainer
    : activeTheme.onSurface;
  const borderColor = disabled ? activeTheme.outlineVariant : activeTheme.outline;
  const minHeight =
    size === 'lg' ? activeTheme.ui.controlHeight.lg : activeTheme.ui.controlHeight.sm;
  const padV = size === 'sm' ? activeTheme.ui.spacing.xs : size === 'lg' ? activeTheme.ui.spacing.sm : activeTheme.ui.spacing.xs + 2;
  const padH = size === 'sm' ? activeTheme.ui.spacing.sm : size === 'lg' ? activeTheme.ui.spacing.lg : activeTheme.ui.spacing.md;
  const fontSize =
    size === 'sm'
      ? activeTheme.ui.font.sm
      : size === 'lg'
      ? activeTheme.ui.font.md
      : activeTheme.ui.font.body;
  const lineHeight =
    size === 'sm'
      ? activeTheme.ui.lineHeight.sm
      : size === 'lg'
      ? activeTheme.ui.lineHeight.md
      : activeTheme.ui.lineHeight.body;

  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      onPress={() => {
        triggerSelectionHaptic(soundEnabled);
        onPress();
      }}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: activeTheme.ui.spacing.xs,
          minHeight,
          backgroundColor: bg,
          borderColor,
          borderWidth: activeTheme.isSystemTheme ? 1.5 : stroke,
          borderBottomWidth: activeTheme.isSystemTheme
            ? 1.5
            : pressed && !disabled
            ? stroke
            : stroke + 2,
          borderRightWidth: activeTheme.isSystemTheme
            ? 1.5
            : pressed && !disabled
            ? stroke
            : stroke + 2,
          borderRadius: activeTheme.isSystemTheme ? 4 : radius.chip,
          paddingVertical: padV,
          paddingHorizontal: padH,
          transform: [{ translateY: pressed && !disabled ? 1.5 : 0 }],
        },
        style,
      ]}
    >
      {icon && (
        <AppIcon
          name={icon}
          size={size === 'sm' ? activeTheme.ui.icon.xs : activeTheme.ui.icon.sm}
          color={textColor}
        />
      )}
      <Text
        style={{
          color: textColor,
          fontSize,
          lineHeight,
          fontWeight: '900',
          letterSpacing: 0.2,
          textAlign: 'center',
          flexShrink: 1,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
};

// ============================================================================
// 4. AvatarChip — Circular Stat/Filter Chip with Outer Peach Selection Ring
// ============================================================================
export interface AvatarChipProps {
  label: string;
  value?: string | number;
  icon?: AppIconName;
  selected?: boolean;
  onPress?: () => void;
  theme?: AppTheme;
  size?: number;
}

export const AvatarChip: React.FC<AvatarChipProps> = ({
  label,
  value,
  icon,
  selected = false,
  onPress,
  theme,
  size = 56,
}) => {
  const fallbackTheme = useTheme();
  const activeTheme = theme ?? fallbackTheme;
  return (
    <Pressable
      onPress={onPress}
      style={{
        alignItems: 'center',
        gap: 4,
      }}
    >
      {/* Outer Peach Ring when Selected */}
      <View
        style={{
          width: size + 8,
          height: size + 8,
          borderRadius: (size + 8) / 2,
          borderWidth: selected ? 3 : 0,
          borderColor: activeTheme.outlineFocus,
          backgroundColor: selected ? activeTheme.primaryGlow : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: selected
              ? activeTheme.primary
              : activeTheme.surfaceVariant,
            borderWidth: stroke,
            borderColor: activeTheme.outline,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {icon ? (
            <AppIcon
              name={icon}
              size={Math.round(size * 0.36)}
              color={selected ? activeTheme.onPrimary : activeTheme.onSurface}
            />
          ) : null}
          {value !== undefined && (
            <Text
              style={{
                color: selected ? activeTheme.onPrimary : activeTheme.onSurface,
                fontSize: icon ? 11 : 14,
                fontWeight: '900',
                marginTop: icon ? 1 : 0,
              }}
            >
              {value}
            </Text>
          )}
        </View>
      </View>
      <View
        style={{
          paddingHorizontal: 8,
          paddingVertical: 2,
          borderRadius: 999,
          backgroundColor: selected ? activeTheme.inverseSurface : 'transparent',
        }}
      >
        <Text
          style={{
            color: selected ? activeTheme.onInverseSurface : activeTheme.onSurface,
            fontSize: 11,
            fontWeight: '900',
          }}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
};

// ============================================================================
// 5. SegmentedTabs — Thick Bordered Segmented Control (Selected = Ink Fill)
// ============================================================================
export interface SegmentedTabItem<T extends string> {
  id: T;
  label: string;
  icon?: AppIconName;
}

export function SegmentedTabs<T extends string>({
  tabs,
  activeId,
  onSelect,
  theme,
  style,
}: {
  tabs: ReadonlyArray<SegmentedTabItem<T>>;
  activeId: T;
  onSelect: (id: T) => void;
  theme?: AppTheme;
  style?: StyleProp<ViewStyle>;
}) {
  const fallbackTheme = useTheme();
  const activeTheme = theme ?? fallbackTheme;
  const isDark = activeTheme.mode === 'dark';
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          backgroundColor: activeTheme.surface,
          borderRadius: radius.chip,
          borderWidth: stroke,
          borderColor: activeTheme.outline,
          padding: 3,
          gap: 4,
        },
        style,
      ]}
    >
      {tabs.map((tab) => {
        const selected = tab.id === activeId;
        const activeBg = isDark ? activeTheme.primary : activeTheme.inverseSurface;
        const activeText = isDark ? activeTheme.onPrimary : activeTheme.onInverseSurface;
        const inactiveText = activeTheme.onSurface;

        return (
          <Pressable
            key={tab.id}
            onPress={() => {
              triggerSelectionHaptic(true);
              onSelect(tab.id);
            }}
            style={{
              flex: 1,
              minHeight: activeTheme.ui.controlHeight.sm,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              paddingVertical: activeTheme.ui.spacing.xs,
              paddingHorizontal: 6,
              borderRadius: radius.chip,
              backgroundColor: selected ? activeBg : 'transparent',
            }}
          >
            {tab.icon && (
              <AppIcon
                name={tab.icon}
                size={activeTheme.ui.icon.xs}
                color={selected ? activeText : inactiveText}
              />
            )}
            <Text
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              style={{
                color: selected ? activeText : inactiveText,
                fontSize: activeTheme.ui.font.sm,
                lineHeight: activeTheme.ui.lineHeight.sm,
                fontWeight: '900',
                textAlign: 'center',
                flexShrink: 1,
              }}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ============================================================================
// 6. DateDot — Peach Circle for Active Day, Bordered Cream Circle for Rest Day
// ============================================================================
export interface DateDotProps {
  label: string;
  subLabel?: string;
  status?: 'active' | 'rest' | 'frozen' | 'none';
  isToday?: boolean;
  isSelected?: boolean;
  onPress?: () => void;
  theme?: AppTheme;
  lang?: LanguageCode;
}

export const DateDot: React.FC<DateDotProps> = ({
  label,
  subLabel,
  status = 'none',
  isToday = false,
  isSelected = false,
  onPress,
  theme,
  lang = 'th',
}) => {
  const fallbackTheme = useTheme();
  const activeTheme = theme ?? fallbackTheme;
  const circleBg =
    status === 'active'
      ? activeTheme.primary
      : status === 'rest' || status === 'frozen'
      ? activeTheme.primaryContainer
      : isSelected
      ? activeTheme.primaryGlow
      : activeTheme.surfaceVariant;

  const textCol =
    status === 'active'
      ? activeTheme.onPrimary
      : status === 'rest' || status === 'frozen'
      ? activeTheme.onPrimaryContainer
      : activeTheme.onSurface;

  const Wrapper: any = onPress ? Pressable : View;

  return (
    <Wrapper
      onPress={onPress}
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        flex: 1,
        gap: 3,
      }}
    >
      {subLabel ? (
        <Text
          style={{
            color: isToday
              ? activeTheme.secondary
              : activeTheme.onSurfaceVariant,
            fontSize: 10.5,
            fontWeight: isToday ? '900' : '800',
          }}
        >
          {subLabel}
        </Text>
      ) : null}
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: circleBg,
          borderWidth: status !== 'none' || isToday || isSelected ? stroke : 1.5,
          borderColor:
            isToday || isSelected
              ? activeTheme.outline
              : activeTheme.outlineVariant,
          borderStyle: status === 'rest' ? 'dashed' : 'solid',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text
          style={{
            color: textCol,
            fontSize: 12,
            fontWeight: '900',
          }}
        >
          {label}
        </Text>
        {status === 'rest' && (
          <Text
            style={{
              color: activeTheme.onPrimaryContainer,
              fontSize: 7.5,
              fontWeight: '900',
              marginTop: -2,
            }}
          >
            {t(lang).ink.restMark}
          </Text>
        )}
      </View>
    </Wrapper>
  );
};

// ============================================================================
// 7. InkDifficultyDrops — 1 to 3 Ink Drops Showing Quest Difficulty
// ============================================================================
export const InkDifficultyDrops: React.FC<{
  level: 1 | 2 | 3;
  isTh?: boolean;
  lang?: LanguageCode;
}> = ({ level, isTh = true, lang }) => {
  const activeTheme = useTheme();
  const resolvedLang: LanguageCode = lang ?? (isTh ? 'th' : 'en');
  const diff = t(resolvedLang).ink.difficulty;
  const label = level === 1 ? diff.light : level === 2 ? diff.steady : diff.intense;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: activeTheme.primaryContainer,
        borderColor: activeTheme.outline,
        borderWidth: 1.5,
        borderRadius: 999,
        paddingHorizontal: 7,
        paddingVertical: 2,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
        {[1, 2, 3].map((idx) => {
          const filled = idx <= level;
          return (
            <View
              key={idx}
              style={{
                width: 7,
                height: 7,
                backgroundColor: filled ? activeTheme.onPrimaryContainer : 'transparent',
                borderWidth: 1.2,
                borderColor: activeTheme.onPrimaryContainer,
                borderTopLeftRadius: 1,
                borderTopRightRadius: 5,
                borderBottomLeftRadius: 5,
                borderBottomRightRadius: 5,
                transform: [{ rotate: '45deg' }],
              }}
            />
          );
        })}
      </View>
      <Text
        style={{
          color: activeTheme.onPrimaryContainer,
          fontSize: 9.5,
          fontWeight: '900',
          marginLeft: 2,
        }}
      >
        {label}
      </Text>
    </View>
  );
};

// ============================================================================
// 8. StatMiniCard — Thick Bordered Stat Card with Mini Sparkline Trend
// ============================================================================
export interface StatMiniCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: AppIconName;
  trendValues?: number[];
  onPress?: () => void;
  theme: AppTheme;
}

export const StatMiniCard: React.FC<StatMiniCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  trendValues = [30, 55, 45, 70, 60, 85, 90],
  onPress,
  theme,
}) => {
  const isDark = theme.mode === 'dark';
  const maxVal = Math.max(1, ...trendValues);

  return (
    <InkCard
      theme={theme}
      onPress={onPress}
      style={{
        width: '48.2%',
        padding: 13,
        justifyContent: 'space-between',
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            color: theme.textSecondary,
            fontSize: 11.5,
            fontWeight: '900',
            flex: 1,
          }}
        >
          {title}
        </Text>
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            backgroundColor: theme.primaryContainer,
            borderWidth: 1.5,
            borderColor: theme.outline,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon name={icon} size={13} color={theme.onPrimaryContainer} />
        </View>
      </View>

      <Text
        numberOfLines={1}
        style={{
          color: theme.text,
          fontSize: 20,
          fontWeight: '900',
          marginTop: 6,
        }}
      >
        {value}
      </Text>

      {/* Mini 7-Day Sparkline Bars & Nodes */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          height: 26,
          marginTop: 8,
          paddingTop: 4,
          gap: 4,
        }}
      >
        {trendValues.slice(-7).map((v, i, arr) => {
          const hPct = Math.max(20, Math.round((v / maxVal) * 100));
          const isLast = i === arr.length - 1;
          return (
            <View
              key={i}
              style={{
                flex: 1,
                height: '100%',
                justifyContent: 'flex-end',
                alignItems: 'center',
              }}
            >
              <View
                style={{
                  width: '100%',
                  height: `${hPct}%`,
                  backgroundColor: isLast
                    ? theme.primary
                    : theme.primaryContainer,
                  borderRadius: 999,
                  borderWidth: 1.2,
                  borderColor: theme.outline,
                }}
              />
            </View>
          );
        })}
      </View>

      {subtitle ? (
        <Text
          numberOfLines={1}
          style={{
            color: theme.textMuted,
            fontSize: 10.5,
            fontWeight: '700',
            marginTop: 5,
          }}
        >
          {subtitle}
        </Text>
      ) : null}
    </InkCard>
  );
};

// ============================================================================
// 9. AwakenMascot — 6 Original SVG Companion Characters (8 Ranks + 6 Moods)
// ============================================================================
export type MascotMood = 'idle' | 'happy' | 'sleep' | 'dizzy' | 'calm' | 'proud';

export interface AwakenMascotProps {
  characterId?: CharacterId;
  rankId?: string;
  level?: number;
  mood?: MascotMood;
  size?: number;
  caption?: string;
  reduceMotion?: boolean;
}

export const AwakenMascot: React.FC<AwakenMascotProps> = ({
  characterId,
  rankId = 'E',
  level = 1,
  mood = 'idle',
  size = 84,
  caption,
  reduceMotion = false,
}) => {
  const activeTheme = useTheme();
  const resolvedCharId: CharacterId = characterId ?? activeTheme.characterId;
  const floatAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      floatAnim.setValue(0);
      return;
    }
    floatAnim.setValue(-4);
    Animated.timing(floatAnim, {
      toValue: 0,
      duration: 280,
      useNativeDriver: true,
    }).start();
  }, [mood, reduceMotion, floatAnim]);

  const svgSize = Math.round(size * 1.18);

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={{
          width: svgSize + 8,
          height: svgSize + 4,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ translateY: floatAnim }],
        }}
      >
        <CharacterSvg
          characterId={resolvedCharId}
          mood={mood}
          rankId={rankId}
          level={level}
          size={svgSize}
        />

        {/* Happy / Proud Level Sticker */}
        {(mood === 'happy' || mood === 'proud') && size >= 64 && (
          <View
            style={{
              position: 'absolute',
              top: 2,
              right: 0,
              backgroundColor: activeTheme.primary,
              borderColor: activeTheme.outline,
              borderWidth: 2,
              borderRadius: 999,
              paddingHorizontal: 6,
              paddingVertical: 1,
              transform: [{ rotate: '10deg' }],
              zIndex: 6,
            }}
          >
            <Text style={{ color: activeTheme.onPrimary, fontSize: 9.5, fontWeight: '900' }}>
              ✦ Lv.{level}
            </Text>
          </View>
        )}
      </Animated.View>

      {caption ? (
        <View
          style={{
            marginTop: 4,
            backgroundColor: activeTheme.mascotBadgeBg,
            borderColor: activeTheme.outline,
            borderWidth: 2,
            borderRadius: 999,
            paddingHorizontal: 12,
            paddingVertical: 4,
            transform: [{ rotate: '-1deg' }],
            maxWidth: '94%',
          }}
        >
          <Text
            style={{
              color: activeTheme.mascotBadgeText,
              fontSize: 11.5,
              fontWeight: '900',
              textAlign: 'center',
            }}
          >
            {caption}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

// ============================================================================
// 10. WeeklyInkCardShowcase — Collectible Weekly Summary Cards (Section 4.4)
// ============================================================================
export interface WeeklyCollectibleCardData {
  id: string;
  weekLabel: string;
  titleTh: string;
  titleEn: string;
  captionTh: string;
  captionEn: string;
  badgeText: string;
  mood: MascotMood;
  seed: number;
  unlocked: boolean;
}

export const WeeklyInkCardShowcase: React.FC<{
  cards: ReadonlyArray<WeeklyCollectibleCardData>;
  rankId: string;
  level: number;
  isTh?: boolean;
  lang?: LanguageCode;
  theme: AppTheme;
}> = ({ cards, rankId, level, isTh = true, lang, theme }) => {
  const resolvedLang: LanguageCode = lang ?? (isTh ? 'th' : 'en');
  const inkStr = t(resolvedLang).ink;
  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AppIcon name="star" size={16} color={theme.secondary} />
          <Text style={{ color: theme.text, fontSize: 15, fontWeight: '900' }}>
            {inkStr.weeklyCardsTitle}
          </Text>
        </View>
        <View
          style={{
            backgroundColor: theme.primaryContainer,
            borderColor: theme.outline,
            borderWidth: 1.8,
            borderRadius: 999,
            paddingHorizontal: 9,
            paddingVertical: 2,
          }}
        >
          <Text style={{ color: theme.onPrimaryContainer, fontSize: 11, fontWeight: '900' }}>
            {cards.filter((c) => c.unlocked).length}/{cards.length} {inkStr.cardsUnit}
          </Text>
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        {cards.map((c, idx) => (
          <View
            key={c.id}
            style={{
              width: '48%',
              backgroundColor: c.unlocked ? theme.surface : theme.disabled,
              borderColor: c.unlocked ? theme.outline : theme.outlineVariant,
              borderWidth: stroke,
              borderBottomWidth: stroke + 2.5,
              borderRightWidth: stroke + 2.5,
              borderRadius: 18,
              overflow: 'hidden',
              transform: [{ rotate: idx % 2 === 0 ? '-0.6deg' : '0.6deg' }],
            }}
          >
            {/* Mini Ink Header with DripEdge */}
            <View
              style={{
                backgroundColor: theme.headerSurface,
                paddingTop: 8,
                paddingHorizontal: 10,
                paddingBottom: 2,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text style={{ color: theme.onHeaderSurface, fontSize: 10, fontWeight: '900' }}>
                {c.weekLabel}
              </Text>
              <View
                style={{
                  backgroundColor: theme.primary,
                  borderRadius: 999,
                  paddingHorizontal: 6,
                  paddingVertical: 1,
                }}
              >
                <Text style={{ color: theme.onPrimary, fontSize: 9, fontWeight: '900' }}>
                  {c.badgeText}
                </Text>
              </View>
            </View>
            <DripEdge
              seed={c.seed}
              color={theme.headerSurface}
              bgColor={c.unlocked ? theme.surface : theme.disabled}
              height={16}
            />

            <View style={{ padding: 10, alignItems: 'center' }}>
              <AwakenMascot
                rankId={rankId}
                level={level}
                mood={c.mood}
                size={54}
                reduceMotion
              />
              <Text
                numberOfLines={1}
                style={{
                  color: c.unlocked ? theme.onSurface : theme.onDisabled,
                  fontSize: 12.5,
                  fontWeight: '900',
                  marginTop: 4,
                  textAlign: 'center',
                }}
              >
                {resolvedLang === 'th' ? c.titleTh : c.titleEn}
              </Text>
              <Text
                numberOfLines={2}
                style={{
                  color: c.unlocked ? theme.onSurfaceVariant : theme.onDisabled,
                  fontSize: 10.5,
                  fontWeight: '700',
                  marginTop: 2,
                  textAlign: 'center',
                  lineHeight: 14,
                }}
              >
                {resolvedLang === 'th' ? c.captionTh : c.captionEn}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({});
