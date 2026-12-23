import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppTheme, radius, stroke } from '../../app/theme';
import { useTheme } from '../../app/ThemeContext';
import { fmt, t } from '../../l10n/translations';
import { CelebrationEvent, LanguageCode, LevelState, RankDef } from '../../core/engine/types';
import { TIER_METADATA } from '../../core/engine/achievementEngine';
import { AppIcon, AppIconName } from './AppIcons';
import { AwakenMascot, DripEdge } from './InkComponents';
import {
  AnimatedNumberText,
  AnimatedPressable,
  AnimatedProgressBar,
  AnimatedPulseView,
} from './AnimatedComponents';

export const RankBadge: React.FC<{
  rank: RankDef;
  lang: LanguageCode;
  size?: 'sm' | 'md' | 'lg';
  reduceMotion?: boolean;
}> = ({ rank, lang, size = 'md', reduceMotion = false }) => {
  const theme = useTheme();
  const isLg = size === 'lg';
  const isSm = size === 'sm';
  const title = lang === 'th' ? rank.title_th : rank.title_en;
  const isHighRank =
    rank.id === 'S' || rank.id === 'SS' || rank.id === 'M' || rank.id === 'Monarch';
  const badgeBg = isHighRank ? theme.primary : theme.primaryContainer;
  const badgeFg = isHighRank ? theme.onPrimary : theme.onPrimaryContainer;

  return (
    <AnimatedPulseView
      active={isHighRank || isLg}
      reduceMotion={reduceMotion}
      minScale={1}
      maxScale={1.035}
      duration={1800}
    >
      <View
        style={[
          styles.rankBadge,
          {
            borderColor: theme.outline,
            backgroundColor: badgeBg,
            paddingHorizontal: isLg ? 14 : isSm ? 9 : 12,
            paddingVertical: isLg ? 7 : isSm ? 3 : 5,
          },
        ]}
      >
        <AppIcon
          name={isHighRank ? 'crown' : 'shield'}
          size={isLg ? 16 : isSm ? 11 : 13}
          color={badgeFg}
        />
        <Text
          style={[
            styles.rankText,
            {
              color: badgeFg,
              fontSize: isLg ? 14.5 : isSm ? 11 : 12.5,
            },
          ]}
        >
          RANK {rank.id} · {rank.name.toUpperCase()}
        </Text>
        {!isSm && (
          <Text style={[styles.rankSubTitle, { color: badgeFg }]}>
            ({title})
          </Text>
        )}
      </View>
    </AnimatedPulseView>
  );
};

export const XpBar: React.FC<{
  levelState: LevelState;
  theme: AppTheme;
  dailyRepeatableXp: number;
  lang: LanguageCode;
  reduceMotion?: boolean;
  compact?: boolean;
}> = ({ levelState, theme, dailyRepeatableXp, lang, reduceMotion = false, compact = false }) => {
  const pct = Math.min(100, Math.max(4, Math.round(levelState.progress * 100)));
  const softCapHit = dailyRepeatableXp >= 300;
  const cel = t(lang).celebration;

  // Section 4.2: ตอนได้ XP หยดหมึกหยดหนึ่งไหลจากด้านบนลงมาเติมแถบ XP (~600 ms)
  const prevXpRef = useRef(levelState.totalXp);
  const dropY = useRef(new Animated.Value(-18)).current;
  const dropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (levelState.totalXp > prevXpRef.current && !reduceMotion) {
      dropY.setValue(-18);
      dropOpacity.setValue(1);
      Animated.parallel([
        Animated.timing(dropY, {
          toValue: 8,
          duration: 580,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(380),
          Animated.timing(dropOpacity, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    }
    prevXpRef.current = levelState.totalXp;
  }, [levelState.totalXp, reduceMotion]);

  return (
    <View style={styles.xpContainer}>
      {/* Animated Ink Droplet falling into XP Bar */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          right: 26,
          top: 0,
          opacity: dropOpacity,
          transform: [{ translateY: dropY }],
          zIndex: 10,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 3,
        }}
      >
        <View
          style={{
            width: 11,
            height: 11,
            backgroundColor: theme.primary,
            borderWidth: 2,
            borderColor: theme.outline,
            borderTopLeftRadius: 2,
            borderTopRightRadius: 7,
            borderBottomLeftRadius: 7,
            borderBottomRightRadius: 7,
            transform: [{ rotate: '45deg' }],
          }}
        />
      </Animated.View>

      {compact ? (
        <>
          <View style={[styles.xpHeaderRow, { marginBottom: 4 }]}>
            <Text
              style={[
                styles.xpCapLabel,
                {
                  color: theme.textMuted,
                  fontSize: theme.ui.font.xs,
                  lineHeight: theme.ui.lineHeight.xs,
                },
              ]}
            >
              {levelState.xpInLevel.toLocaleString()} / {levelState.xpToNext.toLocaleString()} XP
            </Text>
            <Text
              style={[
                styles.xpFraction,
                {
                  color: theme.textSecondary,
                  fontSize: theme.ui.font.xs,
                  lineHeight: theme.ui.lineHeight.xs,
                },
              ]}
            >
              {pct}%
            </Text>
          </View>
          <AnimatedProgressBar
            percent={pct}
            fillColor={theme.accent}
            trackColor={theme.surfaceVariant}
            borderColor={theme.outline}
            height={10}
            reduceMotion={reduceMotion}
          />
          {softCapHit && (
            <View style={[styles.inlineIconRow, { marginTop: 4 }]}>
              <AppIcon name="leaf" size={12} color={theme.textSecondary} />
              <Text style={[styles.softCapWarning, { color: theme.textSecondary }]}>
                {cel.softCapActive}
              </Text>
            </View>
          )}
        </>
      ) : (
        <>
          <View style={styles.xpHeaderRow}>
            <View style={styles.levelPill}>
              <AnimatedNumberText
                value={levelState.level}
                reduceMotion={reduceMotion}
                style={[styles.levelNumber, { color: theme.text }]}
              >
                Lv.{levelState.level}
              </AnimatedNumberText>
              <Text style={[styles.totalXpText, { color: theme.textMuted }]}>
                {cel.xpTotal}: {levelState.totalXp.toLocaleString()} XP
              </Text>
            </View>
            <View
              style={{
                backgroundColor: theme.primaryContainer,
                borderColor: theme.outline,
                borderWidth: 1.5,
                borderRadius: 999,
                paddingHorizontal: 8,
                paddingVertical: 2,
              }}
            >
              <Text style={[styles.xpFraction, { color: theme.onPrimaryContainer }]}>
                {levelState.xpInLevel.toLocaleString()} / {levelState.xpToNext.toLocaleString()} XP ({pct}%)
              </Text>
            </View>
          </View>

          <AnimatedProgressBar
            percent={pct}
            fillColor={theme.accent}
            trackColor={theme.surfaceVariant}
            borderColor={theme.outline}
            height={14}
            reduceMotion={reduceMotion}
          />

          <View style={styles.xpFooterRow}>
            <Text style={[styles.xpCapLabel, { color: theme.textMuted }]}>
              {fmt(cel.dailyActivityXp, { xp: dailyRepeatableXp })}
            </Text>
            {softCapHit && (
              <View style={styles.inlineIconRow}>
                <AppIcon name="leaf" size={12} color={theme.textSecondary} />
                <Text style={[styles.softCapWarning, { color: theme.textSecondary }]}>
                  {cel.softCapActive}
                </Text>
              </View>
            )}
          </View>
        </>
      )}
    </View>
  );
};

export const CelebrationOverlay: React.FC<{
  event: CelebrationEvent | null;
  onDismiss: () => void;
  theme: AppTheme;
  lang: LanguageCode;
  reduceMotion?: boolean;
}> = ({ event, onDismiss, theme, lang, reduceMotion = false }) => {
  const [showExtraBadges, setShowExtraBadges] = useState(false);
  const cardScale = useRef(new Animated.Value(0.8)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const dripSlide = useRef(new Animated.Value(-40)).current;

  useEffect(() => {
    setShowExtraBadges(false);
    if (!event) return;
    if (reduceMotion) {
      cardScale.setValue(1);
      cardOpacity.setValue(1);
      dripSlide.setValue(0);
      return;
    }
    cardScale.setValue(0.78);
    cardOpacity.setValue(0);
    dripSlide.setValue(-45);

    Animated.parallel([
      Animated.spring(cardScale, {
        toValue: 1,
        speed: 16,
        bounciness: 10,
        useNativeDriver: true,
      }),
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(dripSlide, {
        toValue: 0,
        duration: 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [event, reduceMotion]);

  if (!event) return null;

  const isMajor = event.tier >= 2;
  const badgeTierMeta = event.badge?.tier ? TIER_METADATA[event.badge.tier] : null;
  const extraBadges = event.additionalBadges ?? [];
  const cardBg = theme.surface;
  const cel = t(lang).celebration;
  const tierLabel = badgeTierMeta
    ? lang === 'th'
      ? badgeTierMeta.label_th
      : badgeTierMeta.label_en.toUpperCase()
    : '';
  const tierLabelNormal = badgeTierMeta
    ? lang === 'th'
      ? badgeTierMeta.label_th
      : badgeTierMeta.label_en
    : '';
  const tierPerk = badgeTierMeta
    ? lang === 'th'
      ? badgeTierMeta.perk_th
      : badgeTierMeta.perk_en
    : '';

  return (
    <Modal transparent animationType="fade" visible={Boolean(event)} onRequestClose={onDismiss}>
      <Pressable style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]} onPress={onDismiss}>
        <Animated.View
          style={[
            styles.celebrationCard,
            {
              backgroundColor: cardBg,
              borderColor: theme.outline,
              opacity: cardOpacity,
              transform: [{ scale: cardScale }],
            },
          ]}
        >
          {/* Ink Drip Header Flood Reveal on Level Up / Rank Up (Section 4.2) */}
          <Animated.View
            style={{
              width: '100%',
              transform: [{ translateY: dripSlide }],
            }}
          >
            <View style={[styles.celebrationInkHeader, { backgroundColor: theme.headerSurface }]}>
              <Text style={[styles.systemTag, { color: theme.headerAccent }]}>
                {event.tier === 3
                  ? cel.rankUpTag
                  : event.tier === 2
                  ? cel.levelUpTag
                  : event.tier === 4
                  ? badgeTierMeta
                    ? `${badgeTierMeta.badgeEmoji} ${fmt(cel.trophyTierTag, { tier: tierLabel })}`
                    : cel.trophyFallbackTag
                  : cel.questDoneTag}
              </Text>
              <AwakenMascot
                rankId={event.newRank?.id ?? 'C'}
                level={event.newLevel ?? 10}
                mood="proud"
                size={68}
                reduceMotion={reduceMotion}
              />
            </View>
            <DripEdge seed={9} color={theme.headerSurface} bgColor={cardBg} height={22} />
          </Animated.View>

          <View style={styles.celebrationBody}>
            <Text style={[styles.celebrationTitle, { color: theme.text }]}>
              {event.title}
            </Text>
            <Text style={[styles.celebrationSubtitle, { color: theme.textSecondary }]}>
              {event.subtitle}
            </Text>

            {extraBadges.length > 0 && (
              <Pressable
                style={[
                  styles.celebrationBadgeBox,
                  {
                    backgroundColor: theme.primaryContainer,
                    borderColor: theme.outline,
                  },
                ]}
                onPress={() => setShowExtraBadges((s) => !s)}
              >
                <Text
                  style={{
                    color: theme.onPrimaryContainer,
                    fontWeight: '900',
                    fontSize: 12.5,
                    textAlign: 'center',
                  }}
                >
                  {fmt(cel.extraUnlocked, {
                    count: extraBadges.length,
                    action: showExtraBadges ? cel.tapToHide : cel.tapToView,
                  })}
                </Text>
                {showExtraBadges && (
                  <View style={{ marginTop: 8, gap: 4 }}>
                    {extraBadges.map((b) => {
                      const bm = TIER_METADATA[b.tier] ?? TIER_METADATA.bronze;
                      return (
                        <Text
                          key={b.id}
                          style={{ color: theme.onPrimaryContainer, fontSize: 12, fontWeight: '800' }}
                        >
                          {bm.badgeEmoji} {lang === 'th' ? b.title_th : b.title_en} (+{b.xp} XP)
                        </Text>
                      );
                    })}
                  </View>
                )}
              </Pressable>
            )}

            {isMajor && (
              <View
                style={[
                  styles.celebrationBadgeBox,
                  { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                ]}
              >
                <Text
                  style={{
                    color: theme.onPrimaryContainer,
                    fontWeight: '800',
                    fontSize: 12.5,
                    textAlign: 'center',
                  }}
                >
                  {badgeTierMeta
                    ? fmt(cel.tierReward, { tier: tierLabelNormal, perk: tierPerk })
                    : cel.majorEncourage}
                </Text>
              </View>
            )}

            <AnimatedPressable
              style={[
                styles.celebrationButton,
                { backgroundColor: theme.primary, borderColor: theme.outline },
              ]}
              onPress={onDismiss}
              reduceMotion={reduceMotion}
            >
              <Text style={[styles.celebrationButtonText, { color: theme.onPrimary }]}>
                {cel.keepGoing}
              </Text>
            </AnimatedPressable>
          </View>
        </Animated.View>
      </Pressable>
    </Modal>
  );
};

export const QuickAddFabModal: React.FC<{
  visible: boolean;
  onClose: () => void;
  theme: AppTheme;
  lang: LanguageCode;
  onQuickWater: (ml: number) => void;
  onNavigateTab: (tab: 'track' | 'train' | 'journey', subTab?: string) => void;
  onQuickRestCheckin: () => void;
  reduceMotion?: boolean;
}> = ({
  visible,
  onClose,
  theme,
  lang,
  onQuickWater,
  onNavigateTab,
  onQuickRestCheckin,
  reduceMotion = false,
}) => {
  const qa = t(lang).quickAdd;
  const isDark = theme.mode === 'dark';

  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <Pressable style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]} onPress={onClose}>
        <Pressable
          style={[
            styles.quickSheet,
            {
              backgroundColor: theme.surface,
              borderColor: theme.outline,
            },
          ]}
        >
          <View style={styles.sheetHeader}>
            <View style={styles.inlineIconRow}>
              <AppIcon name="bolt" size={20} color={theme.secondary} />
              <Text style={[styles.sheetTitle, { color: theme.text }]}>
                {qa.title}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={[
                styles.closeCircleBtn,
                { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
              ]}
            >
              <Text style={{ color: theme.onPrimaryContainer, fontSize: 13, fontWeight: '900' }}>✕</Text>
            </Pressable>
          </View>

          <View style={[styles.inlineIconRow, { marginBottom: 8 }]}>
            <AppIcon name="water" size={16} color={theme.text} />
            <Text style={[styles.sheetSectionLabel, { color: theme.textSecondary }]}>
              {qa.drinkWater}
            </Text>
          </View>
          <View style={styles.quickRow}>
            {[150, 250, 500].map((ml) => (
              <AnimatedPressable
                key={ml}
                reduceMotion={reduceMotion}
                style={[
                  styles.quickWaterBtn,
                  {
                    backgroundColor: theme.primary,
                    borderColor: theme.outline,
                  },
                ]}
                onPress={() => {
                  onQuickWater(ml);
                  onClose();
                }}
              >
                <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 15 }}>
                  +{ml} ml
                </Text>
              </AnimatedPressable>
            ))}
          </View>

          <View style={[styles.inlineIconRow, { marginTop: 14, marginBottom: 8 }]}>
            <AppIcon name="quest" size={16} color={theme.text} />
            <Text style={[styles.sheetSectionLabel, { color: theme.textSecondary }]}>
              {qa.jumpActivity}
            </Text>
          </View>

          <View style={styles.quickGrid}>
            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.quickActionTile,
                {
                  backgroundColor: isDark ? theme.surfaceVariant : theme.background,
                  borderColor: theme.outline,
                },
              ]}
              onPress={() => {
                onClose();
                onNavigateTab('track', 'food');
              }}
            >
              <View
                style={[
                  styles.tileIconBadge,
                  { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                ]}
              >
                <AppIcon name="meal" size={19} color={theme.onPrimaryContainer} />
              </View>
              <Text style={[styles.tileTitle, { color: theme.text }]}>
                {qa.logMealScan}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
                +8 XP
              </Text>
            </AnimatedPressable>

            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.quickActionTile,
                {
                  backgroundColor: isDark ? theme.surfaceVariant : theme.background,
                  borderColor: theme.outline,
                },
              ]}
              onPress={() => {
                onClose();
                onNavigateTab('train');
              }}
            >
              <View
                style={[
                  styles.tileIconBadge,
                  { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                ]}
              >
                <AppIcon name="dumbbell" size={19} color={theme.onPrimaryContainer} />
              </View>
              <Text style={[styles.tileTitle, { color: theme.text }]}>
                {qa.workoutFocus}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
                +15~55 XP
              </Text>
            </AnimatedPressable>

            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.quickActionTile,
                {
                  backgroundColor: isDark ? theme.surfaceVariant : theme.background,
                  borderColor: theme.outline,
                },
              ]}
              onPress={() => {
                onClose();
                onNavigateTab('journey');
              }}
            >
              <View
                style={[
                  styles.tileIconBadge,
                  { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                ]}
              >
                <AppIcon name="journal" size={19} color={theme.onPrimaryContainer} />
              </View>
              <Text style={[styles.tileTitle, { color: theme.text }]}>
                {qa.journalMood}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
                +5~15 XP
              </Text>
            </AnimatedPressable>

            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.quickActionTile,
                {
                  backgroundColor: theme.primaryContainer,
                  borderColor: theme.outline,
                },
              ]}
              onPress={() => {
                onQuickRestCheckin();
                onClose();
              }}
            >
              <View
                style={[
                  styles.tileIconBadge,
                  { backgroundColor: theme.primary, borderColor: theme.outline },
                ]}
              >
                <AppIcon name="leaf" size={19} color={theme.onPrimary} />
              </View>
              <Text style={[styles.tileTitle, { color: theme.onPrimaryContainer }]}>
                {qa.restCheckin}
              </Text>
              <Text style={{ color: theme.onPrimaryContainer, fontSize: 11.5, fontWeight: '900' }}>
                +25 XP
              </Text>
            </AnimatedPressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

// ============================================================================
// 5. ScreenHeader (Mathematically Centered Sub-Window Header with Ink Border)
// ============================================================================
export const ScreenHeader: React.FC<{
  title: string;
  icon?: AppIconName;
  iconColor?: string;
  onBack?: () => void;
  backLabel?: string;
  rightSlot?: React.ReactNode;
  theme: AppTheme;
  reduceMotion?: boolean;
}> = ({
  title,
  icon,
  iconColor,
  onBack,
  backLabel = t('th').common.back,
  rightSlot,
  theme,
  reduceMotion,
}) => {
  return (
    <View
      style={[
        styles.screenHeaderBar,
        {
          backgroundColor: theme.card,
          borderBottomColor: theme.outline,
        },
      ]}
    >
      <View style={styles.screenHeaderSide}>
        {onBack ? (
          <AnimatedPressable
            reduceMotion={reduceMotion}
            onPress={onBack}
            style={[
              styles.screenHeaderBackBtn,
              { backgroundColor: theme.primary, borderColor: theme.outline },
            ]}
            accessibilityRole="button"
            accessibilityLabel={backLabel}
          >
            <Text
              style={{
                color: theme.onPrimary,
                fontSize: 16,
                fontWeight: '900',
              }}
            >
              ‹ {backLabel}
            </Text>
          </AnimatedPressable>
        ) : null}
      </View>

      <View style={styles.screenHeaderCenter}>
        {icon ? (
          <AppIcon name={icon} size={16} color={iconColor ?? theme.text} />
        ) : null}
        <Text
          numberOfLines={1}
          style={[styles.screenHeaderTitle, { color: theme.text }]}
        >
          {title}
        </Text>
      </View>

      <View style={[styles.screenHeaderSide, { alignItems: 'flex-end' }]}>
        {rightSlot ?? null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  rankBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.chip,
    borderWidth: stroke,
    alignSelf: 'flex-start',
    gap: 6,
  },
  rankText: {
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  rankSubTitle: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  xpContainer: {
    marginTop: 10,
    position: 'relative',
  },
  xpHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  levelPill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  levelNumber: {
    fontSize: 24,
    fontWeight: '900',
  },
  totalXpText: {
    fontSize: 12,
    fontWeight: '700',
  },
  xpFraction: {
    fontSize: 11.5,
    fontWeight: '900',
  },
  xpFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  inlineIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  xpCapLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  softCapWarning: {
    fontSize: 11,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  celebrationCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radius.card,
    borderWidth: stroke,
    borderBottomWidth: stroke + 3,
    borderRightWidth: stroke + 3,
    overflow: 'hidden',
  },
  celebrationInkHeader: {
    paddingTop: 18,
    paddingBottom: 6,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  celebrationBody: {
    paddingHorizontal: 22,
    paddingBottom: 22,
    paddingTop: 6,
    alignItems: 'center',
  },
  systemTag: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: 6,
  },
  celebrationTitle: {
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 6,
    marginTop: 4,
  },
  celebrationSubtitle: {
    fontSize: 13.5,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 14,
    lineHeight: 19,
  },
  celebrationBadgeBox: {
    padding: 12,
    borderRadius: 14,
    borderWidth: stroke,
    marginBottom: 14,
    width: '100%',
  },
  celebrationButton: {
    width: 240,
    paddingVertical: 12,
    borderRadius: radius.chip,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    alignItems: 'center',
  },
  celebrationButtonText: {
    fontWeight: '900',
    fontSize: 15,
  },
  quickSheet: {
    width: '100%',
    maxWidth: 480,
    borderRadius: radius.card,
    borderWidth: stroke,
    borderBottomWidth: stroke + 3,
    borderRightWidth: stroke + 3,
    padding: 20,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  closeCircleBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '900',
  },
  sheetSectionLabel: {
    fontSize: 13,
    fontWeight: '800',
  },
  quickRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickWaterBtn: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 12,
    borderRadius: radius.chip,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickActionTile: {
    width: 148,
    minHeight: 108,
    flexGrow: 1,
    padding: 13,
    borderRadius: 16,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    gap: 6,
  },
  tileIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTitle: {
    fontSize: 13,
    fontWeight: '900',
  },
  screenHeaderBar: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderBottomWidth: stroke,
  },
  screenHeaderSide: {
    minWidth: 96,
    justifyContent: 'center',
  },
  screenHeaderBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.chip,
    borderWidth: 2,
    alignSelf: 'flex-start',
  },
  screenHeaderCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  screenHeaderTitle: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '900',
  },
});
