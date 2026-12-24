import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppTheme, radius, stroke } from '../../app/theme';
import { useAwakened } from '../../data/repository';
import { fmt, t } from '../../l10n/translations';
import { LanguageCode, PlayerStatKey, QuestInstance } from '../../core/engine/types';
import {
  getQuestLogDestination,
  isManualQuest,
} from '../../core/engine/questEngine';
import { getStatRankProgress } from '../../core/engine/statRankEngine';
import { getPathLabel, getStarterClassLabel } from '../../core/engine/onboardingEngine';
import { RankBadge, XpBar } from '../components/SystemSharedComponents';
import { AppIcon, AppIconName } from '../components/AppIcons';
import {
  AvatarChip,
  AwakenMascot,
  DateDot,
  DripEdge,
  InkCard,
  InkDifficultyDrops,
  PillButton,
  StatMiniCard,
} from '../components/InkComponents';
import {
  AnimatedCard,
  AnimatedNumberText,
  AnimatedPressable,
  AnimatedProgressBar,
} from '../components/AnimatedComponents';
import {
  addDaysToDayKey,
  getDaysInWeekRange,
  getLocalDayKey,
  getWeekdayOneBased,
} from '../../core/utils/dateUtils';
import { getCharacterSpeech, resolveCharacterId } from '../characters/characterDialogue';
import { CharacterSvg } from '../characters/CharacterSvg';
import { CharacterPickerModal } from '../characters/CharacterPickerModal';

type NavigateTabFn = (tab: 'home' | 'track' | 'train' | 'journey' | 'profile', subTab?: string) => void;

const QuestRowCard: React.FC<{
  quest: QuestInstance;
  isRecommended: boolean;
  swapAlreadyUsed: boolean;
  theme: AppTheme;
  lang: LanguageCode;
  reduceMotion: boolean;
  onCompleteManual: (questId: number) => void;
  onSwap: (questId: number) => void;
  onNavigateTab: NavigateTabFn;
}> = React.memo(
  ({
    quest: q,
    isRecommended,
    swapAlreadyUsed,
    theme,
    lang,
    reduceMotion,
    onCompleteManual,
    onSwap,
    onNavigateTab,
  }) => {
    const strings = t(lang);
    const hs = strings.home;
    const done = q.status === 'completed';
    const manual = isManualQuest(q.template);
    const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
    const diffLevel: 1 | 2 | 3 = q.template.micro
      ? 1
      : q.template.reward_xp >= 35
      ? 3
      : 2;

    const rowBg = done
      ? theme.surfaceVariant
      : isRecommended
      ? theme.primaryContainer
      : theme.surface;

    const textPrimaryCol = isRecommended && !done ? theme.onPrimaryContainer : theme.onSurface;
    const textSubCol = isRecommended && !done ? theme.onPrimaryContainer : theme.textMuted;

    const handleGoLog = () => {
      const dest = getQuestLogDestination(q.template.condition.metric);
      onNavigateTab(dest.tab, dest.subTab);
    };

    const isClassic = theme.uiLayout === 'classic';

    if (done && !isClassic) {
      return (
        <View
          style={[
            styles.questRowCompactDone,
            {
              backgroundColor: theme.surfaceVariant,
              borderColor: theme.outlineVariant,
            },
          ]}
        >
          <View style={styles.questTitleLine}>
            <View
              style={[
                styles.checkCircle,
                {
                  borderColor: theme.outline,
                  backgroundColor: theme.primary,
                },
              ]}
            >
              <AppIcon name="check" size={12} color={theme.onPrimary} />
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.questTitle,
                {
                  color: theme.textMuted,
                  textDecorationLine: 'line-through',
                  flex: 1,
                },
              ]}
            >
              {lang === 'th' ? q.template.title_th : q.template.title_en}
            </Text>
          </View>
          <Text style={{ color: theme.textMuted, fontWeight: '800', fontSize: 12 }}>
            +{q.template.reward_xp} XP
          </Text>
        </View>
      );
    }

    const usePrimaryFill = isClassic || isRecommended;
    const actionBg = usePrimaryFill ? theme.primary : theme.surface;
    const actionTextCol = usePrimaryFill ? theme.onPrimary : theme.onSurface;

    return (
      <View
        style={[
          styles.questRow,
          {
            backgroundColor: rowBg,
            borderColor: theme.outline,
          },
        ]}
      >
        {/* Top line: Status check + Title + XP reward badge */}
        <View style={styles.questTopRow}>
          <View style={styles.questTitleLine}>
            <View
              style={[
                styles.checkCircle,
                {
                  borderColor: theme.outline,
                  backgroundColor: done ? theme.primary : theme.surface,
                },
              ]}
            >
              {done && <AppIcon name="check" size={12} color={theme.onPrimary} />}
            </View>
            <Text
              style={[
                styles.questTitle,
                {
                  color: textPrimaryCol,
                  textDecorationLine: done ? 'line-through' : 'none',
                  fontSize: theme.ui.font.md,
                  lineHeight: theme.ui.lineHeight.md,
                  flex: 1,
                },
              ]}
            >
              {lang === 'th' ? q.template.title_th : q.template.title_en}
            </Text>
          </View>

          <View
            style={[
              styles.questXpPill,
              {
                backgroundColor: done ? theme.primary : theme.surface,
                borderColor: theme.outline,
              },
            ]}
          >
            <Text
              style={{
                color: done ? theme.onPrimary : theme.onSurface,
                fontWeight: '900',
                fontSize: 12,
              }}
            >
              +{q.template.reward_xp} XP
            </Text>
          </View>
        </View>

        {/* Meta row: Difficulty drops + Suggested badge + Real Progress */}
        <View style={styles.questMetaRow}>
          <InkDifficultyDrops level={diffLevel} lang={lang} />
          {isRecommended && (
            <View
              style={{
                backgroundColor: theme.primary,
                borderColor: theme.outline,
                borderWidth: 1.5,
                borderRadius: 999,
                paddingHorizontal: 8,
                paddingVertical: 2,
              }}
            >
              <Text style={{ color: theme.onPrimary, fontSize: 10, fontWeight: '900' }}>
                {hs.suggestedBadge}
              </Text>
            </View>
          )}
          <Text style={{ color: textSubCol, fontSize: 12, fontWeight: '800' }}>
            {q.progress}/{q.target} ({pct}%)
          </Text>
        </View>

        {/* Slim progress bar for tracked (log-backed) quests */}
        {!manual && !done && (
          <View style={{ marginTop: 8 }}>
            <AnimatedProgressBar
              percent={pct}
              fillColor={theme.primary}
              trackColor={theme.surface}
              borderColor={theme.outline}
              height={8}
              reduceMotion={reduceMotion}
            />
          </View>
        )}

        {/* Tidy full-width action row (>= 48dp touch targets, one primary CTA) */}
        {!done && (
          <View style={styles.questActionRow}>
          {manual ? (
            <AnimatedPressable
              reduceMotion={reduceMotion}
              accessibilityRole="button"
              style={[
                styles.questPrimaryBtn,
                {
                  minHeight: theme.ui.controlHeight.md,
                  backgroundColor: actionBg,
                  borderColor: theme.outline,
                },
              ]}
              onPress={() => onCompleteManual(q.id)}
            >
              <AppIcon name="check" size={theme.ui.icon.sm} color={actionTextCol} />
              <Text
                style={[
                  styles.questActionBtnText,
                  {
                    color: actionTextCol,
                    fontSize: theme.ui.font.body,
                    lineHeight: theme.ui.lineHeight.body,
                  },
                ]}
                numberOfLines={2}
              >
                {strings.common.done}
              </Text>
            </AnimatedPressable>
          ) : (
            <AnimatedPressable
              reduceMotion={reduceMotion}
              accessibilityRole="button"
              style={[
                styles.questPrimaryBtn,
                {
                  minHeight: theme.ui.controlHeight.md,
                  backgroundColor: actionBg,
                  borderColor: theme.outline,
                },
              ]}
              onPress={handleGoLog}
            >
              <AppIcon name="plus" size={theme.ui.icon.sm} color={actionTextCol} />
              <Text
                style={[
                  styles.questActionBtnText,
                  {
                    color: actionTextCol,
                    fontSize: theme.ui.font.body,
                    lineHeight: theme.ui.lineHeight.body,
                  },
                ]}
                numberOfLines={2}
              >
                {hs.logQuestBtn}
              </Text>
            </AnimatedPressable>
          )}

          {!swapAlreadyUsed && (
            <AnimatedPressable
              reduceMotion={reduceMotion}
              accessibilityRole="button"
              style={[
                styles.questSecondaryBtn,
                {
                  minHeight: theme.ui.controlHeight.md,
                  backgroundColor: theme.surface,
                  borderColor: theme.outline,
                },
              ]}
              onPress={() => onSwap(q.id)}
            >
              <AppIcon name="swap" size={theme.ui.icon.xs} color={theme.onSurface} />
              <Text
                style={[
                  styles.questActionBtnText,
                  {
                    color: theme.onSurface,
                    fontSize: theme.ui.font.body,
                    lineHeight: theme.ui.lineHeight.body,
                  },
                ]}
                numberOfLines={2}
              >
                {strings.common.swap}
              </Text>
            </AnimatedPressable>
          )}
        </View>
        )}
      </View>
    );
  }
);

export const HomeScreen: React.FC<{
  theme: AppTheme;
  onNavigateTab: NavigateTabFn;
}> = ({ theme, onNavigateTab }) => {
  const {
    db,
    todayKey,
    levelState,
    currentRank,
    streakState,
    todayMetrics,
    todayQuests,
    dailyNutrition,
    workoutPenalty,
    inactivityStatus,
    adaptiveRecommendations,
    todayArticle,
    todayDailyPlan,
    drawNextArticle,
    drawNextDailyPlan,
    dailyRepeatableXpToday,
    logWater,
    swapDailyQuest,
    completeManualDailyQuest,
    toggleRestModeToday,
    toggleLightModeToday,
    logRestDayCheckin,
    claimComebackQuest,
    dismissComebackQuest,
    setVacationMode,
    updateProfile,
    reopenOnboarding,
  } = useAwakened();

  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [characterPickerOpen, setCharacterPickerOpen] = useState(false);
  const [showVacationPicker, setShowVacationPicker] = useState(false);
  const [selectedStatFilter, setSelectedStatFilter] = useState<'ALL' | PlayerStatKey>('ALL');
  const [waterExpanded, setWaterExpanded] = useState(false);
  const [streakExpanded, setStreakExpanded] = useState(false);
  const [statsExpanded, setStatsExpanded] = useState(false);
  const [tipsExpanded, setTipsExpanded] = useState(false);

  const lang = db.profile.language;
  const strings = t(lang);
  const hs = strings.home;
  const reduceMotion = db.profile.reduceEffects;
  const isDark = theme.mode === 'dark';
  const isClassic = theme.uiLayout === 'classic';

  const completedQuestsCount = todayQuests.filter((q) => q.status === 'completed').length;
  const swapAlreadyUsed = db.profile.dailyQuestSwapUsedDay === todayKey;
  const isRestToday =
    db.profile.restModeToday === todayKey ||
    db.trainingPlan.find((d) => d.weekday === getWeekdayOneBased(todayKey))?.dayType === 'rest';
  const isLightToday = db.profile.lightModeToday === todayKey;

  const weekDays = useMemo(
    () => getDaysInWeekRange(todayKey, db.profile.weekStartDay),
    [todayKey, db.profile.weekStartDay]
  );
  const dayNames = [
    strings.calendar.weekdaysShort.d1,
    strings.calendar.weekdaysShort.d2,
    strings.calendar.weekdaysShort.d3,
    strings.calendar.weekdaysShort.d4,
    strings.calendar.weekdaysShort.d5,
    strings.calendar.weekdaysShort.d6,
    strings.calendar.weekdaysShort.d7,
  ];

  const hiddenCards = useMemo(
    () => new Set(db.profile.hiddenDashboardCards ?? []),
    [db.profile.hiddenDashboardCards]
  );
  const toggleCardVisibility = (cardKey: string) => {
    const next = new Set(hiddenCards);
    if (next.has(cardKey)) next.delete(cardKey);
    else next.add(cardKey);
    updateProfile({ hiddenDashboardCards: Array.from(next) });
  };

  const waterPct = Math.min(
    100,
    Math.round((todayMetrics.water_ml / Math.max(1, db.profile.waterGoalMl)) * 100)
  );

  // Filter today's quests by selected circular stat chip (STR / VIT / INT / WIL)
  const filteredQuests = useMemo(
    () =>
      todayQuests.filter((q) => {
        if (selectedStatFilter === 'ALL') return true;
        const st = q.template.stat;
        if (Array.isArray(st)) return st.includes(selectedStatFilter);
        if (st) return st === selectedStatFilter;
        if (selectedStatFilter === 'STR' && q.template.slot === 'body') return true;
        if (selectedStatFilter === 'VIT' && q.template.slot === 'body') return true;
        if (selectedStatFilter === 'INT' && q.template.slot === 'mind') return true;
        if (selectedStatFilter === 'WIL' && (q.template.slot === 'mind' || q.template.slot === 'bonus')) return true;
        return false;
      }),
    [todayQuests, selectedStatFilter]
  );

  const firstIncompleteQuestId = useMemo(
    () => filteredQuests.find((item) => item.status !== 'completed')?.id ?? null,
    [filteredQuests]
  );

  // Single O(N) memoized pass for all four 7-day sparkline series (replaces 28 nested .filter() scans)
  const { water7Series, focus7Series, workout7Series, meal7Series } = useMemo(() => {
    const keys = Array.from({ length: 7 }, (_, i) => addDaysToDayKey(todayKey, -(6 - i)));
    const keyIdx = new Map<string, number>();
    keys.forEach((k, idx) => keyIdx.set(k, idx));

    const water = [0, 0, 0, 0, 0, 0, 0];
    const focus = [0, 0, 0, 0, 0, 0, 0];
    const workout = [0, 0, 0, 0, 0, 0, 0];
    const meal = [0, 0, 0, 0, 0, 0, 0];

    for (const a of db.activities) {
      if (a.deletedAt) continue;
      const idx = keyIdx.get(getLocalDayKey(a.occurredAt, a.tzOffsetMin));
      if (idx === undefined) continue;
      if (a.type === 'water') water[idx] += a.value || 0;
      else if (a.type === 'focus') focus[idx] += a.value || 0;
      else if (a.type === 'workout') workout[idx] += a.value || 0;
      else if (a.type === 'meal') meal[idx] += 1;
    }

    return {
      water7Series: water,
      focus7Series: focus,
      workout7Series: workout,
      meal7Series: meal,
    };
  }, [db.activities, todayKey]);

  const articleCopy = todayArticle[lang];
  const articleCategoryLabel = hs.dailyContentCategories[todayArticle.category];
  const planCopy = todayDailyPlan[lang];
  const planCategoryLabel = hs.dailyContentCategories[todayDailyPlan.category];

  const mascotMood = isRestToday
    ? 'sleep'
    : completedQuestsCount > 0 && completedQuestsCount === todayQuests.length
    ? 'proud'
    : isLightToday
    ? 'calm'
    : 'idle';

  const statFilterChipsNode = (
    <View>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeaderTitle, { color: theme.text }]}>
          {hs.statsFilterTitle}
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 11.5, fontWeight: '800' }}>
          {hs.statsFilterHint}
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.avatarChipsRow}
      >
        <AvatarChip
          label={strings.common.all}
          value={`${completedQuestsCount}/${todayQuests.length}`}
          icon="quest"
          selected={selectedStatFilter === 'ALL'}
          onPress={() => setSelectedStatFilter('ALL')}
          theme={theme}
        />
        <AvatarChip
          label="STR"
          value={`${getStatRankProgress(db.playerStats?.STR ?? 12).rank}·${getStatRankProgress(db.playerStats?.STR ?? 12).value}`}
          icon="dumbbell"
          selected={selectedStatFilter === 'STR'}
          onPress={() =>
            setSelectedStatFilter(selectedStatFilter === 'STR' ? 'ALL' : 'STR')
          }
          theme={theme}
        />
        <AvatarChip
          label="VIT"
          value={`${getStatRankProgress(db.playerStats?.VIT ?? 12).rank}·${getStatRankProgress(db.playerStats?.VIT ?? 12).value}`}
          icon="water"
          selected={selectedStatFilter === 'VIT'}
          onPress={() =>
            setSelectedStatFilter(selectedStatFilter === 'VIT' ? 'ALL' : 'VIT')
          }
          theme={theme}
        />
        <AvatarChip
          label="INT"
          value={`${getStatRankProgress(db.playerStats?.INT ?? 12).rank}·${getStatRankProgress(db.playerStats?.INT ?? 12).value}`}
          icon="clock"
          selected={selectedStatFilter === 'INT'}
          onPress={() =>
            setSelectedStatFilter(selectedStatFilter === 'INT' ? 'ALL' : 'INT')
          }
          theme={theme}
        />
        <AvatarChip
          label="WIL"
          value={`${getStatRankProgress(db.playerStats?.WIL ?? 12).rank}·${getStatRankProgress(db.playerStats?.WIL ?? 12).value}`}
          icon="journal"
          selected={selectedStatFilter === 'WIL'}
          onPress={() =>
            setSelectedStatFilter(selectedStatFilter === 'WIL' ? 'ALL' : 'WIL')
          }
          theme={theme}
        />
      </ScrollView>
    </View>
  );

  const cardVisibilityChipsNode = (
    <View style={styles.chipRow}>
      {(
        [
          { key: 'quests', icon: 'quest' as AppIconName, label: hs.cardOptionQuests },
          { key: 'water', icon: 'water' as AppIconName, label: hs.cardOptionWater },
          { key: 'streak', icon: 'fire' as AppIconName, label: hs.cardOptionStreak },
          { key: 'stats', icon: 'chart' as AppIconName, label: hs.cardOptionStats },
          { key: 'adaptive', icon: 'brain' as AppIconName, label: hs.cardOptionAdaptive },
        ]
      ).map((item) => {
        const active = !hiddenCards.has(item.key);
        return (
          <AnimatedPressable
            key={item.key}
            reduceMotion={reduceMotion}
            style={[
              styles.filterChip,
              {
                backgroundColor: active ? theme.primary : theme.surface,
                borderColor: theme.outline,
              },
            ]}
            onPress={() => toggleCardVisibility(item.key)}
          >
            <View style={styles.inlineIconRow}>
              <AppIcon
                name={item.icon}
                size={13}
                color={active ? theme.onPrimary : theme.onSurface}
              />
              <Text
                style={{
                  color: active ? theme.onPrimary : theme.onSurface,
                  fontWeight: '900',
                  fontSize: 12,
                }}
              >
                {item.label}
              </Text>
            </View>
          </AnimatedPressable>
        );
      })}
    </View>
  );

  const statsGridNode = (
    <View style={[styles.statsGrid, !isClassic && { marginTop: 12 }]}>
      <StatMiniCard
        title={hs.statWaterTitle}
        value={`${todayMetrics.water_ml.toLocaleString()} ml`}
        subtitle={fmt(hs.statWaterSub, { goal: db.profile.waterGoalMl })}
        icon="water"
        trendValues={water7Series}
        theme={theme}
        onPress={() => onNavigateTab('track')}
      />

      <StatMiniCard
        title={hs.statFocusTitle}
        value={`${todayMetrics.weekly_focus_min} ${strings.common.minutesShort}`}
        subtitle={fmt(hs.statFocusSub, { rounds: todayMetrics.pomodoro_count })}
        icon="clock"
        trendValues={focus7Series}
        theme={theme}
        onPress={() => onNavigateTab('train')}
      />

      <StatMiniCard
        title={hs.statWorkoutTitle}
        value={`${todayMetrics.workout_min} ${strings.common.minutesShort}`}
        subtitle={fmt(hs.statWorkoutSub, { sessions: todayMetrics.workout_count })}
        icon="dumbbell"
        trendValues={workout7Series}
        theme={theme}
        onPress={() => onNavigateTab('train')}
      />

      <StatMiniCard
        title={hs.statMealsTitle}
        value={`${dailyNutrition.kcal.toLocaleString()} kcal`}
        subtitle={`P:${dailyNutrition.proteinG}g · C:${dailyNutrition.carbsG}g · F:${dailyNutrition.fatG}g`}
        icon="meal"
        trendValues={meal7Series}
        theme={theme}
        onPress={() => onNavigateTab('track')}
      />
    </View>
  );

  const tipsCardBodyNode = (
    <View style={!isClassic ? { marginTop: 10 } : undefined}>
      {/* Daily Article (200-item no-repeat shuffle bag) */}
      <View style={styles.cardHeaderRow}>
        <View
          style={{
            backgroundColor: theme.inverseSurface,
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 3,
          }}
        >
          <Text style={{ color: theme.onInverseSurface, fontSize: 10.5, fontWeight: '900' }}>
            {articleCategoryLabel}
          </Text>
        </View>
        <Pressable
          onPress={drawNextArticle}
          accessibilityRole="button"
          accessibilityLabel={hs.nextTipBtn}
          style={[
            styles.nextTipChip,
            {
              minHeight: Math.max(48, theme.ui.controlHeight.sm),
              backgroundColor: theme.surface,
              borderColor: theme.outline,
            },
          ]}
        >
          <Text
            style={{
              color: theme.onSurface,
              fontSize: theme.ui.font.xs,
              lineHeight: theme.ui.lineHeight.xs,
              fontWeight: '900',
            }}
          >
            {hs.nextTipBtn}
          </Text>
        </Pressable>
      </View>

      <Text
        style={{
          color: theme.onPrimaryContainer,
          fontSize: theme.ui.font.md,
          lineHeight: theme.ui.lineHeight.md,
          fontWeight: '900',
          marginTop: 2,
        }}
      >
        {articleCopy.title}
      </Text>
      <Text
        style={{
          color: theme.onPrimaryContainer,
          fontSize: theme.ui.font.sm,
          lineHeight: theme.ui.lineHeight.sm,
          fontWeight: '700',
          marginTop: 5,
        }}
      >
        {articleCopy.body}
      </Text>

      {/* Daily Plan (200-item separate no-repeat shuffle bag, 3 short steps, ~15 min, no XP) */}
      <View
        style={{
          marginTop: 12,
          paddingTop: 10,
          borderTopWidth: 1.5,
          borderTopColor: theme.onPrimaryContainer,
        }}
      >
        <View style={styles.cardHeaderRow}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <Text
              style={{
                color: theme.onPrimaryContainer,
                fontSize: theme.ui.font.xs,
                lineHeight: theme.ui.lineHeight.xs,
                fontWeight: '900',
              }}
            >
              {hs.todayPlanHeading}
            </Text>
            <View
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.outline,
                borderWidth: 1,
                borderRadius: 999,
                paddingHorizontal: 8,
                paddingVertical: 2,
              }}
            >
              <Text style={{ color: theme.onSurface, fontSize: 10, fontWeight: '800' }}>
                {planCategoryLabel}
              </Text>
            </View>
          </View>
          <Pressable
            onPress={drawNextDailyPlan}
            accessibilityRole="button"
            accessibilityLabel={hs.nextPlanBtn}
            style={[
              styles.nextTipChip,
              {
                minHeight: Math.max(48, theme.ui.controlHeight.sm),
                backgroundColor: theme.surface,
                borderColor: theme.outline,
              },
            ]}
          >
            <Text
              style={{
                color: theme.onSurface,
                fontSize: theme.ui.font.xs,
                lineHeight: theme.ui.lineHeight.xs,
                fontWeight: '900',
              }}
            >
              {hs.nextPlanBtn}
            </Text>
          </Pressable>
        </View>

        <Text
          style={{
            color: theme.onPrimaryContainer,
            fontSize: theme.ui.font.body,
            lineHeight: theme.ui.lineHeight.body,
            fontWeight: '900',
            marginTop: 2,
          }}
        >
          {planCopy.title}
        </Text>

        <View style={{ marginTop: 6, gap: 4 }}>
          {planCopy.steps.map((step, idx) => (
            <Text
              key={`${todayDailyPlan.id}_s${idx}`}
              style={{
                color: theme.onPrimaryContainer,
                fontSize: theme.ui.font.sm,
                lineHeight: theme.ui.lineHeight.sm,
                fontWeight: '700',
              }}
            >
              {idx + 1}. {step}
            </Text>
          ))}
        </View>
      </View>

      {adaptiveRecommendations.slice(0, 1).map((rec) => (
        <View
          key={rec.id}
          style={{
            marginTop: 10,
            paddingTop: 10,
            borderTopWidth: 1.5,
            borderTopColor: theme.onPrimaryContainer,
          }}
        >
          <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900', fontSize: 12.5 }}>
            ✦ {rec.title}
          </Text>
          <Text style={{ color: theme.onPrimaryContainer, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
            {rec.description}
          </Text>
        </View>
      ))}
    </View>
  );

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.bg }]}
      contentContainerStyle={[
        styles.content,
        { padding: isClassic ? theme.ui.spacing.md : theme.ui.spacing.sm, gap: isClassic ? theme.ui.spacing.md : theme.ui.spacing.sm },
      ]}
    >
      {isClassic ? (
        <>
          {/* 0. Classic: Circular Avatar Chips Row (STR / VIT / INT / WIL Filter) */}
          {statFilterChipsNode}

          {/* 1. Classic: Character & Mascot Hero Card */}
          <AnimatedCard
            index={0}
            reduceMotion={reduceMotion}
            style={[styles.heroCardOuter, { borderColor: theme.outline }]}
          >
            <View style={[styles.heroInkBanner, { backgroundColor: theme.headerSurface }]}>
              <View style={styles.systemTopRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <RankBadge
                    rank={currentRank}
                    lang={lang}
                    size="sm"
                    reduceMotion={reduceMotion}
                  />
                  <Text
                    style={[
                      styles.playerNameInk,
                      {
                        color: theme.onHeaderSurface,
                        fontSize: theme.ui.font.xl,
                        lineHeight: theme.ui.lineHeight.xl,
                      },
                    ]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {db.profile.displayName}
                  </Text>
                  {db.onboarding && (
                    <Text
                      style={{
                        color: theme.headerAccent,
                        fontSize: theme.ui.font.xs,
                        lineHeight: theme.ui.lineHeight.xs,
                        fontWeight: '800',
                        marginTop: 2,
                      }}
                    >
                      {getStarterClassLabel(db.onboarding.starterClass, lang).name} ·{' '}
                      {getPathLabel(db.onboarding.path, lang)}
                    </Text>
                  )}
                </View>

                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[
                    styles.customizeBtn,
                    { backgroundColor: theme.headerChipBg, borderColor: theme.headerAccent },
                  ]}
                  onPress={() => setShowCustomize(!showCustomize)}
                >
                  <View style={styles.inlineIconRow}>
                    <AppIcon name="settings" size={13} color={theme.onHeaderChip} />
                    <Text style={{ color: theme.onHeaderChip, fontSize: 11.5, fontWeight: '900' }}>
                      {strings.home.customizeCards}
                    </Text>
                  </View>
                </AnimatedPressable>
              </View>

              <Pressable
                style={{ marginVertical: 6 }}
                onPress={() => setCharacterPickerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={strings.characters.changeCompanionBtn}
              >
                <AwakenMascot
                  characterId={resolveCharacterId(db.profile.characterId)}
                  rankId={currentRank.id}
                  level={levelState.level}
                  mood={mascotMood}
                  size={82}
                  caption={getCharacterSpeech(lang, db.profile.characterId, mascotMood)}
                  reduceMotion={reduceMotion}
                />
              </Pressable>
            </View>

            {theme.isSystemTheme ? (
              <View style={{ height: 2, backgroundColor: theme.primary }} />
            ) : (
              <DripEdge
                seed={11}
                color={theme.headerSurface}
                bgColor={theme.card}
                height={20}
              />
            )}

            <View style={[styles.heroCardBody, { backgroundColor: theme.card }]}>
              {/* 3 Thick-Bordered Character Stat Pills (Level · XP · Rank) */}
              <View style={styles.threeHeroStatsRow}>
                <View
                  style={[
                    styles.heroMiniStatBox,
                    {
                      backgroundColor: isDark ? theme.surfaceVariant : theme.background,
                      borderColor: theme.outline,
                    },
                  ]}
                >
                  <Text style={[styles.heroMiniStatLabel, { color: theme.textMuted }]}>
                    LEVEL
                  </Text>
                  <Text style={[styles.heroMiniStatValue, { color: theme.text }]}>
                    Lv.{levelState.level}
                  </Text>
                </View>
                <View
                  style={[
                    styles.heroMiniStatBox,
                    { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                  ]}
                >
                  <Text style={[styles.heroMiniStatLabel, { color: theme.onPrimaryContainer }]}>
                    TOTAL XP
                  </Text>
                  <Text style={[styles.heroMiniStatValue, { color: theme.onPrimaryContainer }]}>
                    {levelState.totalXp.toLocaleString()}
                  </Text>
                </View>
                <View
                  style={[
                    styles.heroMiniStatBox,
                    {
                      backgroundColor: isDark ? theme.surfaceVariant : theme.background,
                      borderColor: theme.outline,
                    },
                  ]}
                >
                  <Text style={[styles.heroMiniStatLabel, { color: theme.textMuted }]}>
                    RANK
                  </Text>
                  <Text style={[styles.heroMiniStatValue, { color: theme.text }]}>
                    {currentRank.id}-{currentRank.name}
                  </Text>
                </View>
              </View>

              <XpBar
                levelState={levelState}
                theme={theme}
                dailyRepeatableXp={dailyRepeatableXpToday}
                lang={lang}
                reduceMotion={reduceMotion}
              />

              {/* Rest Day & Light Day Action Row */}
              <View style={[styles.recoveryBar, { marginTop: 12 }]}>
                <PillButton
                  label={isRestToday ? hs.restToggleActive : hs.restToggleIdle}
                  icon="leaf"
                  variant={isRestToday ? 'primary' : 'soft'}
                  size="sm"
                  style={{ flex: 1 }}
                  onPress={toggleRestModeToday}
                />
                <PillButton
                  label={isLightToday ? hs.lightToggleActive : hs.lightToggleIdle}
                  icon="heart"
                  variant={isLightToday ? 'dark' : 'outline'}
                  size="sm"
                  style={{ flex: 1 }}
                  onPress={toggleLightModeToday}
                />
              </View>

              {isRestToday && (
                <View style={{ marginTop: 8 }}>
                  <PillButton
                    label={hs.restCheckinBtn}
                    icon="check"
                    variant="primary"
                    size="sm"
                    onPress={() => logRestDayCheckin(hs.restCheckinLog)}
                  />
                </View>
              )}

              {/* Penalty Shield & Vacation / Sick Mode Bar */}
              <View
                style={{
                  marginTop: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <View
                  style={[
                    styles.shieldPill,
                    { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                  ]}
                >
                  <AppIcon name="shield" size={13} color={theme.onPrimaryContainer} />
                  <Text style={{ color: theme.onPrimaryContainer, fontSize: 11.5, fontWeight: '900' }}>
                    {fmt(hs.shieldsPill, { count: db.profile.penaltyShields ?? 0 })}
                  </Text>
                </View>

                {db.profile.vacationUntilDayKey && db.profile.vacationUntilDayKey >= todayKey ? (
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    onPress={() => setVacationMode(null)}
                    style={[
                      styles.shieldPill,
                      { backgroundColor: theme.primary, borderColor: theme.outline, minHeight: 48 },
                    ]}
                  >
                    <AppIcon name="leaf" size={13} color={theme.onPrimary} />
                    <Text style={{ color: theme.onPrimary, fontSize: 11.5, fontWeight: '900' }}>
                      {fmt(hs.vacationActivePill, { date: db.profile.vacationUntilDayKey })}
                    </Text>
                  </AnimatedPressable>
                ) : (
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    onPress={() => setShowVacationPicker((v) => !v)}
                    style={[
                      styles.shieldPill,
                      { backgroundColor: theme.surface, borderColor: theme.outline, minHeight: 48 },
                    ]}
                  >
                    <AppIcon name="calendar" size={13} color={theme.onSurface} />
                    <Text style={{ color: theme.onSurface, fontSize: 11.5, fontWeight: '800' }}>
                      {hs.vacationModeBtn}
                    </Text>
                  </AnimatedPressable>
                )}
              </View>

              {showVacationPicker &&
                !(db.profile.vacationUntilDayKey && db.profile.vacationUntilDayKey >= todayKey) && (
                  <View
                    style={[
                      styles.vacationDrawer,
                      { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                    ]}
                  >
                    <Text style={{ color: theme.onPrimaryContainer, fontSize: 11.5, fontWeight: '800' }}>
                      {hs.vacationDrawerHint}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                      {[1, 3, 7].map((days) => (
                        <PillButton
                          key={days}
                          label={fmt(hs.vacationDaysBtn, { days })}
                          variant="primary"
                          size="sm"
                          style={{ flex: 1 }}
                          onPress={() => {
                            setVacationMode(days);
                            setShowVacationPicker(false);
                          }}
                        />
                      ))}
                    </View>
                  </View>
                )}

              {db.onboarding && !db.onboarding.pledgedAt && (
                <View style={{ marginTop: 10 }}>
                  <PillButton
                    label={hs.completePledgeBtn}
                    variant="soft"
                    size="sm"
                    onPress={reopenOnboarding}
                  />
                </View>
              )}
            </View>
          </AnimatedCard>
        </>
      ) : (
        /* 1. New: Compact Header Card (Mascot, Name, Lv, Rank, One XP Bar + More Button) */
        <InkCard theme={theme} style={styles.compactHeaderCard}>
          <View style={styles.compactHeaderRow}>
            <Pressable
              onPress={() => setCharacterPickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={strings.characters.changeCompanionBtn}
              style={[
                styles.compactMascotRing,
                { backgroundColor: theme.headerSurface, borderColor: theme.outline },
              ]}
            >
              <CharacterSvg
                characterId={resolveCharacterId(db.profile.characterId)}
                rankId={currentRank.id}
                level={levelState.level}
                mood={mascotMood}
                size={44}
                includeParticles={false}
                includeShadow={false}
              />
            </Pressable>

            <View style={styles.compactIdentityCol}>
              <Text
                style={[
                  styles.compactPlayerName,
                  {
                    color: theme.text,
                    fontSize: theme.ui.font.title,
                    lineHeight: theme.ui.lineHeight.title,
                  },
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {db.profile.displayName}
              </Text>
              <Text
                style={[
                  styles.compactPlayerMeta,
                  {
                    color: theme.textSecondary,
                    fontSize: theme.ui.font.sm,
                    lineHeight: theme.ui.lineHeight.sm,
                  },
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                Lv.{levelState.level} · Rank {currentRank.id}-{currentRank.name}
              </Text>
              {(isRestToday ||
                isLightToday ||
                (db.profile.vacationUntilDayKey && db.profile.vacationUntilDayKey >= todayKey)) && (
                <View style={styles.activeModeTagRow}>
                  {isRestToday && (
                    <View
                      style={[
                        styles.miniStatusPill,
                        { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                      ]}
                    >
                      <Text style={{ color: theme.onPrimaryContainer, fontSize: 10.5, fontWeight: '800' }}>
                        {hs.restToggleIdle}
                      </Text>
                    </View>
                  )}
                  {isLightToday && (
                    <View
                      style={[
                        styles.miniStatusPill,
                        { backgroundColor: theme.surfaceVariant, borderColor: theme.outline },
                      ]}
                    >
                      <Text style={{ color: theme.onSurfaceVariant, fontSize: 10.5, fontWeight: '800' }}>
                        {hs.lightToggleIdle}
                      </Text>
                    </View>
                  )}
                  {db.profile.vacationUntilDayKey && db.profile.vacationUntilDayKey >= todayKey && (
                    <View
                      style={[
                        styles.miniStatusPill,
                        { backgroundColor: theme.primary, borderColor: theme.outline },
                      ]}
                    >
                      <Text style={{ color: theme.onPrimary, fontSize: 10.5, fontWeight: '800' }}>
                        {hs.vacationModeBtn}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            <AnimatedPressable
              reduceMotion={reduceMotion}
              accessibilityRole="button"
              accessibilityLabel={strings.common.more}
              style={[
                styles.moreBtn,
                { backgroundColor: theme.surface, borderColor: theme.outline },
              ]}
              onPress={() => setMoreSheetOpen(true)}
            >
              <AppIcon name="settings" size={16} color={theme.onSurface} />
              <Text style={{ color: theme.onSurface, fontSize: 12, fontWeight: '900' }}>
                {strings.common.more}
              </Text>
            </AnimatedPressable>
          </View>

          <View style={{ marginTop: 8 }}>
            <XpBar
              levelState={levelState}
              theme={theme}
              dailyRepeatableXp={dailyRepeatableXpToday}
              lang={lang}
              reduceMotion={reduceMotion}
              compact
            />
          </View>

          {isRestToday && (
            <View style={{ marginTop: 8 }}>
              <PillButton
                label={hs.restCheckinBtn}
                icon="check"
                variant="primary"
                size="sm"
                onPress={() => logRestDayCheckin(hs.restCheckinLog)}
              />
            </View>
          )}

          {db.onboarding && !db.onboarding.pledgedAt && (
            <View style={{ marginTop: 8 }}>
              <PillButton
                label={hs.completePledgeBtn}
                variant="soft"
                size="sm"
                onPress={reopenOnboarding}
              />
            </View>
          )}
        </InkCard>
      )}

      {/* Day-2 Inactivity Warning Banner */}
      {inactivityStatus.warningActive && (
        <InkCard theme={theme} variant="soft">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <AppIcon name="fire" size={18} color={theme.onPrimaryContainer} />
            <Text style={{ color: theme.onPrimaryContainer, fontSize: 14, fontWeight: '900', flex: 1 }}>
              {fmt(hs.inactivityWarningTitle, { days: inactivityStatus.consecutiveMissedDays })}
            </Text>
          </View>
          <Text
            style={{
              color: theme.onPrimaryContainer,
              fontSize: 12.5,
              fontWeight: '700',
              marginTop: 6,
              lineHeight: 18,
            }}
          >
            {fmt(hs.inactivityWarningBody, {
              pct: db.profile.inactivitySettings?.penaltyPercent ?? 30,
              xp: inactivityStatus.estimatedPenaltyXp,
            })}
          </Text>
        </InkCard>
      )}

      {/* Comeback Quest Card */}
      {db.profile.activeComebackQuest &&
        !db.profile.activeComebackQuest.claimedAt &&
        !db.profile.activeComebackQuest.dismissedAt && (
          <InkCard theme={theme} variant="soft">
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <AppIcon name="bolt" size={18} color={theme.onPrimaryContainer} />
                <Text style={{ color: theme.onPrimaryContainer, fontSize: 14, fontWeight: '900' }}>
                  {fmt(hs.comebackQuestTitle, {
                    xp: db.profile.activeComebackQuest.refundableXp,
                  })}
                </Text>
              </View>
              <Pressable onPress={dismissComebackQuest} style={{ padding: 4 }}>
                <Text style={{ color: theme.onPrimaryContainer, fontSize: 15, fontWeight: '900' }}>✕</Text>
              </Pressable>
            </View>

            <Text
              style={{
                color: theme.onPrimaryContainer,
                fontSize: 12.5,
                fontWeight: '700',
                marginTop: 6,
                lineHeight: 18,
              }}
            >
              {fmt(hs.comebackQuestBody, {
                xp: db.profile.activeComebackQuest.refundableXp,
              })}
            </Text>

            <View style={{ marginTop: 10 }}>
              <PillButton
                label={
                  completedQuestsCount >= 1
                    ? fmt(hs.comebackClaimBtn, {
                        xp: db.profile.activeComebackQuest.refundableXp,
                      })
                    : fmt(hs.comebackWaitingBtn, { done: completedQuestsCount })
                }
                variant="primary"
                disabled={completedQuestsCount < 1}
                onPress={() => claimComebackQuest()}
              />
            </View>
          </InkCard>
        )}

      {/* Classic: Inline Dashboard Card Customizer Drawer */}
      {isClassic && showCustomize && (
        <InkCard theme={theme}>
          <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 8 }]}>
            {hs.customizeCardsTitle}
          </Text>
          {cardVisibilityChipsNode}
        </InkCard>
      )}

      {/* 2. FOCAL POINT: Today's Daily Quests Card */}
      {!hiddenCards.has('quests') && (
        <InkCard theme={theme}>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.inlineIconRow, { flex: 1, flexWrap: 'wrap' }]}>
              <AppIcon name="quest" size={18} color={theme.text} />
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                {hs.todayQuestsTitle}
              </Text>
              {selectedStatFilter !== 'ALL' && (
                <Pressable
                  onPress={() => setSelectedStatFilter('ALL')}
                  accessibilityRole="button"
                  style={[
                    styles.miniStatusPill,
                    { backgroundColor: theme.surfaceVariant, borderColor: theme.outline },
                  ]}
                >
                  <Text style={{ color: theme.onSurfaceVariant, fontSize: 11, fontWeight: '800' }}>
                    {fmt(hs.activeFilterBadge, { stat: selectedStatFilter })} ✕
                  </Text>
                </Pressable>
              )}
            </View>
            <View
              style={[
                styles.questCountBadge,
                { backgroundColor: theme.primary, borderColor: theme.outline },
              ]}
            >
              <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 12.5 }}>
                {completedQuestsCount} / {todayQuests.length}
              </Text>
            </View>
          </View>

          {workoutPenalty.active && (
            <View
              style={[
                styles.penaltyNotice,
                { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
              ]}
            >
              <Text style={{ color: theme.onPrimaryContainer, fontSize: 11.5, fontWeight: '800', flex: 1 }}>
                {hs.penaltyNotice}
              </Text>
            </View>
          )}

          {filteredQuests.length === 0 ? (
            <View style={{ paddingVertical: 14, alignItems: 'center' }}>
              <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '800' }}>
                {fmt(hs.emptyFilteredQuests, { stat: selectedStatFilter })}
              </Text>
            </View>
          ) : (
            filteredQuests.map((q) => (
              <QuestRowCard
                key={q.id}
                quest={q}
                isRecommended={q.status !== 'completed' && q.id === firstIncompleteQuestId}
                swapAlreadyUsed={swapAlreadyUsed}
                theme={theme}
                lang={lang}
                reduceMotion={reduceMotion}
                onCompleteManual={completeManualDailyQuest}
                onSwap={swapDailyQuest}
                onNavigateTab={onNavigateTab}
              />
            ))
          )}

          {todayQuests.length > 0 && completedQuestsCount === todayQuests.length && (
            <View
              style={[
                styles.penaltyNotice,
                { backgroundColor: theme.primaryContainer, borderColor: theme.outline, marginTop: 4 },
              ]}
            >
              <Text style={{ color: theme.onPrimaryContainer, fontSize: 12.5, fontWeight: '900' }}>
                ✦ {hs.allQuestsDoneBanner}
              </Text>
            </View>
          )}

          <View style={[styles.inlineIconRow, { marginTop: 4 }]}>
            <AppIcon name="star" size={13} color={theme.textSecondary} />
            <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700', flex: 1 }}>
              {hs.dailyQuestFooter}
            </Text>
          </View>
        </InkCard>
      )}

      {/* 3. Secondary Card: Water */}
      {!hiddenCards.has('water') && (
        <InkCard theme={theme}>
          {isClassic ? (
            <>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.inlineIconRow, { flex: 1, marginRight: 8 }]}>
                  <AppIcon name="water" size={18} color={theme.text} />
                  <Text style={[styles.cardTitle, { color: theme.text, flexShrink: 1 }]}>
                    {hs.waterCardPrompt}
                  </Text>
                </View>
                <AnimatedNumberText
                  value={todayMetrics.water_ml}
                  reduceMotion={reduceMotion}
                  style={{ color: theme.text, fontWeight: '900', fontSize: 14, flexShrink: 0 }}
                >
                  {todayMetrics.water_ml.toLocaleString()} / {db.profile.waterGoalMl.toLocaleString()} ml
                </AnimatedNumberText>
              </View>

              <AnimatedProgressBar
                percent={waterPct}
                fillColor={theme.accent}
                trackColor={isDark ? theme.surfaceVariant : theme.background}
                borderColor={theme.outline}
                height={12}
                reduceMotion={reduceMotion}
                style={{ marginBottom: 12 }}
              />

              <View style={styles.waterQuickRow}>
                {[100, 150, 250, 500].map((ml) => (
                  <PillButton
                    key={ml}
                    label={`+${ml}ml`}
                    variant={ml === 250 ? 'primary' : 'soft'}
                    size="sm"
                    style={{ flex: 1, paddingHorizontal: 4 }}
                    onPress={() => logWater(ml)}
                  />
                ))}
              </View>
            </>
          ) : (
            <>
              <View style={styles.secondarySummaryRow}>
                <Pressable
                  style={styles.secondaryToggleArea}
                  onPress={() => setWaterExpanded((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={hs.waterCardPrompt}
                >
                  <AppIcon name="water" size={17} color={theme.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.secondaryTitle, { color: theme.text }]} numberOfLines={1}>
                      {hs.waterCardPrompt}
                    </Text>
                    <AnimatedNumberText
                      value={todayMetrics.water_ml}
                      reduceMotion={reduceMotion}
                      style={{ color: theme.textSecondary, fontWeight: '800', fontSize: 12 }}
                    >
                      {todayMetrics.water_ml.toLocaleString()} / {db.profile.waterGoalMl.toLocaleString()} ml ({waterPct}%)
                    </AnimatedNumberText>
                  </View>
                </Pressable>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    accessibilityRole="button"
                    onPress={() => logWater(250)}
                    style={[
                      styles.compactWaterBtn,
                      { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                    ]}
                  >
                    <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900', fontSize: 12 }}>
                      +250ml
                    </Text>
                  </AnimatedPressable>
                  <Pressable
                    onPress={() => setWaterExpanded((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={waterExpanded ? strings.common.hideDetails : strings.common.details}
                    style={styles.chevronTouchBtn}
                  >
                    <Text style={{ color: theme.textSecondary, fontWeight: '900', fontSize: 14 }}>
                      {waterExpanded ? '▴' : '▾'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              <AnimatedProgressBar
                percent={waterPct}
                fillColor={theme.accent}
                trackColor={isDark ? theme.surfaceVariant : theme.background}
                borderColor={theme.outline}
                height={8}
                reduceMotion={reduceMotion}
                style={{ marginTop: 8 }}
              />

              {waterExpanded && (
                <View style={[styles.waterQuickRow, { marginTop: 10 }]}>
                  {[100, 150, 250, 500].map((ml) => (
                    <PillButton
                      key={ml}
                      label={`+${ml}ml`}
                      variant={ml === 250 ? 'primary' : 'soft'}
                      size="sm"
                      style={{ flex: 1, paddingHorizontal: 4 }}
                      onPress={() => logWater(ml)}
                    />
                  ))}
                </View>
              )}
            </>
          )}
        </InkCard>
      )}

      {/* 4. Secondary Card: 7-Day Streak */}
      {!hiddenCards.has('streak') && (
        <InkCard theme={theme}>
          {isClassic ? (
            <View style={styles.cardHeaderRow}>
              <View style={styles.inlineIconRow}>
                <AppIcon name="fire" size={18} color={theme.text} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {hs.streakCardTitle}
                </Text>
              </View>
              <View
                style={[
                  styles.questCountBadge,
                  { backgroundColor: theme.primary, borderColor: theme.outline },
                ]}
              >
                <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 12.5 }}>
                  {fmt(hs.streakDaysBadge, { count: streakState.currentStreak })}
                </Text>
              </View>
            </View>
          ) : (
            <Pressable
              style={styles.secondarySummaryRow}
              onPress={() => setStreakExpanded((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={hs.streakCardTitle}
            >
              <View style={[styles.inlineIconRow, { flex: 1 }]}>
                <AppIcon name="fire" size={17} color={theme.text} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.secondaryTitle, { color: theme.text }]} numberOfLines={1}>
                    {hs.streakCardTitle}
                  </Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                    {fmt(hs.weeklyGoalProgress, {
                      done: streakState.weeklyActiveDays,
                      goal: streakState.weeklyGoalDays,
                    })}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View
                  style={[
                    styles.questCountBadge,
                    { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                  ]}
                >
                  <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900', fontSize: 12 }}>
                    {fmt(hs.streakDaysBadge, { count: streakState.currentStreak })}
                  </Text>
                </View>
                <Text style={{ color: theme.textSecondary, fontWeight: '900', fontSize: 14 }}>
                  {streakExpanded ? '▴' : '▾'}
                </Text>
              </View>
            </Pressable>
          )}

          {(isClassic || streakExpanded) && (
            <View style={!isClassic ? { marginTop: 12 } : undefined}>
              <View style={styles.weekPillsRow}>
                {weekDays.map((dk, idx) => {
                  const st = streakState.updatedLogs[dk];
                  const isToday = dk === todayKey;
                  return (
                    <DateDot
                      key={dk}
                      subLabel={dayNames[idx]}
                      label={dk.slice(8)}
                      status={
                        st === 'active'
                          ? 'active'
                          : st === 'rest' || (isToday && isRestToday)
                          ? 'rest'
                          : st === 'frozen'
                          ? 'frozen'
                          : 'none'
                      }
                      isToday={isToday}
                      theme={theme}
                      lang={lang}
                      onPress={() => onNavigateTab('journey')}
                    />
                  );
                })}
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  marginTop: 10,
                  paddingTop: 8,
                  borderTopWidth: 1.5,
                  borderTopColor: theme.outlineVariant,
                }}
              >
                <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
                  {fmt(hs.weeklyGoalProgress, {
                    done: streakState.weeklyActiveDays,
                    goal: streakState.weeklyGoalDays,
                  })}
                </Text>
                <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
                  {fmt(hs.freezeTokensProgress, {
                    count: streakState.freezeTokensRemaining,
                  })}
                </Text>
              </View>
            </View>
          )}
        </InkCard>
      )}

      {/* 5. Secondary Card: 7-Day Activity Stats */}
      {!hiddenCards.has('stats') &&
        (isClassic ? (
          statsGridNode
        ) : (
          <InkCard theme={theme}>
            <Pressable
              style={styles.secondarySummaryRow}
              onPress={() => setStatsExpanded((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={hs.activityStatsTitle}
            >
              <View style={[styles.inlineIconRow, { flex: 1 }]}>
                <AppIcon name="chart" size={17} color={theme.text} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.secondaryTitle, { color: theme.text }]} numberOfLines={1}>
                    {hs.activityStatsTitle}
                  </Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
                    {dailyNutrition.kcal.toLocaleString()} kcal · {todayMetrics.workout_min} {strings.common.minutesShort}
                  </Text>
                </View>
              </View>
              <Text style={{ color: theme.textSecondary, fontWeight: '900', fontSize: 14 }}>
                {statsExpanded ? '▴' : '▾'}
              </Text>
            </Pressable>

            {statsExpanded && statsGridNode}
          </InkCard>
        ))}

      {/* 6. Secondary Card: Daily Article, Plan & Adaptive Recommendation */}
      {!hiddenCards.has('adaptive') && (
        <InkCard theme={theme} variant="soft">
          {!isClassic && (
            <Pressable
              style={styles.secondarySummaryRow}
              onPress={() => setTipsExpanded((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={hs.tipsAndPlanTitle}
            >
              <View style={[styles.inlineIconRow, { flex: 1 }]}>
                <AppIcon name="brain" size={17} color={theme.onPrimaryContainer} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.secondaryTitle, { color: theme.onPrimaryContainer }]} numberOfLines={1}>
                    {hs.tipsAndPlanTitle}
                  </Text>
                  <Text style={{ color: theme.onPrimaryContainer, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
                    {articleCopy.title}
                  </Text>
                </View>
              </View>
              <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900', fontSize: 14 }}>
                {tipsExpanded ? '▴' : '▾'}
              </Text>
            </Pressable>
          )}

          {(isClassic || tipsExpanded) && tipsCardBodyNode}
        </InkCard>
      )}

      {/* Unified "More" Sheet (Rest/Light/Vacation/Shield + Stat Filter + Card Customization) */}
      <Modal
        visible={moreSheetOpen}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={() => setMoreSheetOpen(false)}
      >
        <View style={[styles.sheetOverlay, { backgroundColor: theme.scrim }]}>
          <Pressable style={styles.sheetBackdropTap} onPress={() => setMoreSheetOpen(false)} />
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: theme.card, borderColor: theme.outline },
            ]}
          >
            <View style={styles.sheetHeaderRow}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                {hs.moreSheetTitle}
              </Text>
              <Pressable
                onPress={() => setMoreSheetOpen(false)}
                accessibilityRole="button"
                accessibilityLabel={strings.common.close}
                style={[
                  styles.sheetCloseBtn,
                  { backgroundColor: theme.surface, borderColor: theme.outline },
                ]}
              >
                <Text style={{ color: theme.onSurface, fontWeight: '900', fontSize: 14 }}>✕</Text>
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingBottom: 12 }}>
              {/* Recovery & Protection */}
              <View>
                <Text style={[styles.sectionHeaderTitle, { color: theme.text, marginBottom: 8 }]}>
                  {hs.recoverySectionTitle}
                </Text>
                <View style={styles.recoveryBar}>
                  <PillButton
                    label={isRestToday ? hs.restToggleActive : hs.restToggleIdle}
                    icon="leaf"
                    variant={isRestToday ? 'primary' : 'soft'}
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={toggleRestModeToday}
                  />
                  <PillButton
                    label={isLightToday ? hs.lightToggleActive : hs.lightToggleIdle}
                    icon="heart"
                    variant={isLightToday ? 'dark' : 'outline'}
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={toggleLightModeToday}
                  />
                </View>

                {isRestToday && (
                  <View style={{ marginTop: 8 }}>
                    <PillButton
                      label={hs.restCheckinBtn}
                      icon="check"
                      variant="primary"
                      size="sm"
                      onPress={() => logRestDayCheckin(hs.restCheckinLog)}
                    />
                  </View>
                )}

                <View
                  style={{
                    marginTop: 10,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <View
                    style={[
                      styles.shieldPill,
                      { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                    ]}
                  >
                    <AppIcon name="shield" size={14} color={theme.onPrimaryContainer} />
                    <Text style={{ color: theme.onPrimaryContainer, fontSize: 12, fontWeight: '900' }}>
                      {fmt(hs.shieldsPill, { count: db.profile.penaltyShields ?? 0 })}
                    </Text>
                  </View>

                  {db.profile.vacationUntilDayKey && db.profile.vacationUntilDayKey >= todayKey ? (
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      onPress={() => setVacationMode(null)}
                      style={[
                        styles.shieldPill,
                        { backgroundColor: theme.primary, borderColor: theme.outline },
                      ]}
                    >
                      <AppIcon name="leaf" size={14} color={theme.onPrimary} />
                      <Text style={{ color: theme.onPrimary, fontSize: 12, fontWeight: '900' }}>
                        {fmt(hs.vacationActivePill, { date: db.profile.vacationUntilDayKey })}
                      </Text>
                    </AnimatedPressable>
                  ) : (
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      onPress={() => setShowVacationPicker((v) => !v)}
                      style={[
                        styles.shieldPill,
                        { backgroundColor: theme.surface, borderColor: theme.outline },
                      ]}
                    >
                      <AppIcon name="calendar" size={14} color={theme.onSurface} />
                      <Text style={{ color: theme.onSurface, fontSize: 12, fontWeight: '800' }}>
                        {hs.vacationModeBtn}
                      </Text>
                    </AnimatedPressable>
                  )}
                </View>

                {showVacationPicker &&
                  !(db.profile.vacationUntilDayKey && db.profile.vacationUntilDayKey >= todayKey) && (
                    <View
                      style={[
                        styles.vacationDrawer,
                        { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                      ]}
                    >
                      <Text style={{ color: theme.onPrimaryContainer, fontSize: 12, fontWeight: '800' }}>
                        {hs.vacationDrawerHint}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                        {[1, 3, 7].map((days) => (
                          <PillButton
                            key={days}
                            label={fmt(hs.vacationDaysBtn, { days })}
                            variant="primary"
                            size="sm"
                            style={{ flex: 1 }}
                            onPress={() => {
                              setVacationMode(days);
                              setShowVacationPicker(false);
                            }}
                          />
                        ))}
                      </View>
                    </View>
                  )}
              </View>

              {/* Stat Filter */}
              {statFilterChipsNode}

              {/* Card Visibility Customization */}
              <View>
                <Text style={[styles.sectionHeaderTitle, { color: theme.text, marginBottom: 8 }]}>
                  {hs.customizeCardsTitle}
                </Text>
                {cardVisibilityChipsNode}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <CharacterPickerModal
        visible={characterPickerOpen}
        currentCharacterId={resolveCharacterId(db.profile.characterId)}
        rankId={currentRank.id}
        level={levelState.level}
        theme={theme}
        lang={lang}
        soundEnabled={db.profile.soundEnabled}
        reduceMotion={reduceMotion}
        onSelect={(characterId) => updateProfile({ characterId, customAccentColor: null })}
        onClose={() => setCharacterPickerOpen(false)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 12,
    paddingBottom: 105,
    gap: 12,
  },
  heroCardOuter: {
    borderRadius: radius.card,
    borderWidth: stroke,
    borderBottomWidth: stroke + 3,
    borderRightWidth: stroke + 3,
    overflow: 'hidden',
  },
  heroInkBanner: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  heroCardBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 6,
  },
  systemTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  playerNameInk: {
    fontSize: 21,
    fontWeight: '900',
    marginTop: 6,
  },
  customizeBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  threeHeroStatsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  heroMiniStatBox: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: stroke,
    alignItems: 'center',
  },
  heroMiniStatLabel: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  heroMiniStatValue: {
    fontSize: 14,
    fontWeight: '900',
    marginTop: 2,
  },
  compactHeaderCard: {
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  compactHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  compactMascotRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  compactIdentityCol: {
    flex: 1,
    minWidth: 0,
  },
  compactPlayerName: {
    fontSize: 17,
    fontWeight: '900',
  },
  compactPlayerMeta: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 1,
  },
  activeModeTagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  miniStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  moreBtn: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.chip,
    borderWidth: stroke,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    flexShrink: 0,
  },
  secondarySummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    gap: 8,
  },
  secondaryToggleArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
  },
  secondaryTitle: {
    fontSize: 14.5,
    fontWeight: '900',
  },
  compactWaterBtn: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.chip,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronTouchBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextTipChip: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1.8,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questRowCompactDone: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    marginBottom: 8,
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetBackdropTap: {
    flex: 1,
  },
  sheetCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: stroke,
    borderLeftWidth: stroke,
    borderRightWidth: stroke,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 22,
    maxHeight: '82%',
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetCloseBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionHeaderTitle: {
    fontSize: 14.5,
    fontWeight: '900',
  },
  avatarChipsRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 2,
  },
  inlineIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recoveryBar: {
    flexDirection: 'row',
    gap: 8,
  },
  shieldPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: 2,
  },
  vacationDrawer: {
    marginTop: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  waterQuickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  questCountBadge: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: radius.chip,
    borderWidth: 2,
  },
  penaltyNotice: {
    borderWidth: 2,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  questRow: {
    padding: 12,
    borderRadius: 16,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    marginBottom: 10,
  },
  questTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  questTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  questXpPill: {
    borderWidth: 1.8,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 0,
  },
  questMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  questActionRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    marginTop: 10,
  },
  questPrimaryBtn: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  questSecondaryBtn: {
    minHeight: 48,
    minWidth: 96,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  questActionBtnText: {
    fontSize: 13.5,
    fontWeight: '900',
    textAlign: 'center',
    flexShrink: 1,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  questTitle: {
    fontSize: 14.5,
    fontWeight: '900',
  },
  weekPillsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: 2,
    justifyContent: 'center',
  },
});
