import React, { useMemo, useState } from 'react';
import {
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
import {
  getPathLabel,
  getStarterClassLabel,
} from '../../core/engine/onboardingEngine';
import { getCharacterSpeech, resolveCharacterId } from '../characters/characterDialogue';
import { CharacterPickerModal } from '../characters/CharacterPickerModal';

const HUMAN_TIP_IDS = ['rest', 'small'] as const;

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

        {/* Tidy full-width action row (>= 48dp touch targets, aligned spacing) */}
        {!done && (
          <View style={styles.questActionRow}>
            {manual ? (
              <AnimatedPressable
                reduceMotion={reduceMotion}
                accessibilityRole="button"
                style={[
                  styles.questPrimaryBtn,
                  {
                    backgroundColor: theme.primary,
                    borderColor: theme.outline,
                  },
                ]}
                onPress={() => onCompleteManual(q.id)}
              >
                <AppIcon name="check" size={15} color={theme.onPrimary} />
                <Text
                  style={[styles.questActionBtnText, { color: theme.onPrimary }]}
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
                    backgroundColor: theme.primary,
                    borderColor: theme.outline,
                  },
                ]}
                onPress={handleGoLog}
              >
                <AppIcon name="plus" size={15} color={theme.onPrimary} />
                <Text
                  style={[styles.questActionBtnText, { color: theme.onPrimary }]}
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
                    backgroundColor: theme.surface,
                    borderColor: theme.outline,
                  },
                ]}
                onPress={() => onSwap(q.id)}
              >
                <AppIcon name="swap" size={14} color={theme.onSurface} />
                <Text
                  style={[styles.questActionBtnText, { color: theme.onSurface }]}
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

  const [showCustomize, setShowCustomize] = useState(false);
  const [characterPickerOpen, setCharacterPickerOpen] = useState(false);
  const [showVacationPicker, setShowVacationPicker] = useState(false);
  const [selectedStatFilter, setSelectedStatFilter] = useState<'ALL' | PlayerStatKey>('ALL');
  const [activeTipIdx, setActiveTipIdx] = useState(0);

  const lang = db.profile.language;
  const strings = t(lang);
  const hs = strings.home;
  const reduceMotion = db.profile.reduceEffects;
  const isDark = theme.mode === 'dark';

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

  const activeTipKey = HUMAN_TIP_IDS[activeTipIdx % HUMAN_TIP_IDS.length];
  const currentTip =
    activeTipKey === 'rest'
      ? { tag: hs.tips.restTag, title: hs.tips.restTitle, body: hs.tips.restBody }
      : { tag: hs.tips.smallTag, title: hs.tips.smallTitle, body: hs.tips.smallBody };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.bg }]}
      contentContainerStyle={styles.content}
    >
      {/* 0. Circular Avatar Chips Row (Mockup "Мои питомцы" → STR / VIT / INT / WIL Filter) */}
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
            value={db.playerStats?.STR ?? 12}
            icon="dumbbell"
            selected={selectedStatFilter === 'STR'}
            onPress={() =>
              setSelectedStatFilter(selectedStatFilter === 'STR' ? 'ALL' : 'STR')
            }
            theme={theme}
          />
          <AvatarChip
            label="VIT"
            value={db.playerStats?.VIT ?? 12}
            icon="water"
            selected={selectedStatFilter === 'VIT'}
            onPress={() =>
              setSelectedStatFilter(selectedStatFilter === 'VIT' ? 'ALL' : 'VIT')
            }
            theme={theme}
          />
          <AvatarChip
            label="INT"
            value={db.playerStats?.INT ?? 12}
            icon="clock"
            selected={selectedStatFilter === 'INT'}
            onPress={() =>
              setSelectedStatFilter(selectedStatFilter === 'INT' ? 'ALL' : 'INT')
            }
            theme={theme}
          />
          <AvatarChip
            label="WIL"
            value={db.playerStats?.WIL ?? 12}
            icon="journal"
            selected={selectedStatFilter === 'WIL'}
            onPress={() =>
              setSelectedStatFilter(selectedStatFilter === 'WIL' ? 'ALL' : 'WIL')
            }
            theme={theme}
          />
        </ScrollView>
      </View>

      {/* 1. Character & Mascot Hero Card (Mockup "Огурец" — Mascot on Ink + 3 Thick Stat Cards) */}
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
                style={[styles.playerNameInk, { color: theme.onHeaderSurface }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {db.profile.displayName}
              </Text>
              {db.onboarding && (
                <Text style={{ color: theme.headerAccent, fontSize: 11.5, fontWeight: '800', marginTop: 2 }}>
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

          {/* Awaken Mascot — Sleeps on Rest Day, Proud when all quests done, tap to switch companion */}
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
              mood={
                isRestToday
                  ? 'sleep'
                  : completedQuestsCount > 0 && completedQuestsCount === todayQuests.length
                  ? 'proud'
                  : isLightToday
                  ? 'calm'
                  : 'idle'
              }
              size={82}
              caption={
                isRestToday
                  ? getCharacterSpeech(lang, db.profile.characterId, 'sleep')
                  : isLightToday
                  ? getCharacterSpeech(lang, db.profile.characterId, 'calm')
                  : completedQuestsCount === todayQuests.length && todayQuests.length > 0
                  ? getCharacterSpeech(lang, db.profile.characterId, 'proud')
                  : getCharacterSpeech(lang, db.profile.characterId, 'idle')
              }
              reduceMotion={reduceMotion}
            />
          </Pressable>
        </View>

        <DripEdge
          seed={11}
          color={theme.headerSurface}
          bgColor={theme.card}
          height={20}
        />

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

          {/* Rest Day ("วันนี้พัก") & Light Day ("วันนี้ขอเบา ๆ") Action Row (Section 4.3 & 4.6) */}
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
                  { backgroundColor: theme.primary, borderColor: theme.outline },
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
                  { backgroundColor: theme.surface, borderColor: theme.outline },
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

      {/* Dashboard Card Customizer Drawer */}
      {showCustomize && (
        <InkCard theme={theme}>
          <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 8 }]}>
            {hs.customizeCardsTitle}
          </Text>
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
        </InkCard>
      )}

      {/* 2. Daily Quests Card (Mockup "Планы" — PeachSoft Recommended Row + 1-3 Ink Drops) */}
      {!hiddenCards.has('quests') && (
        <InkCard theme={theme}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.inlineIconRow}>
              <AppIcon name="quest" size={18} color={theme.text} />
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                {hs.todayQuestsTitle}
                {selectedStatFilter !== 'ALL' ? ` (${selectedStatFilter})` : ''}
              </Text>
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

          <View style={[styles.inlineIconRow, { marginTop: 4 }]}>
            <AppIcon name="star" size={13} color={theme.textSecondary} />
            <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700' }}>
              {hs.dailyQuestFooter}
            </Text>
          </View>
        </InkCard>
      )}

      {/* 3. One-Tap Water Card */}
      {!hiddenCards.has('water') && (
        <InkCard theme={theme}>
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
        </InkCard>
      )}

      {/* 4. 7-Day Calendar & Streak with DateDot (Section 3 & 4.3) */}
      {!hiddenCards.has('streak') && (
        <InkCard theme={theme}>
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
        </InkCard>
      )}

      {/* 5. Paired StatMiniCards with 7-Day Sparklines (Mockup "Статистика здоровья") */}
      {!hiddenCards.has('stats') && (
        <View style={styles.statsGrid}>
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
      )}

      {/* 6. Tips / Guide Article Card + Adaptive Plan (Mockup "Статьи") */}
      {!hiddenCards.has('adaptive') && (
        <InkCard theme={theme} variant="soft">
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
                {currentTip.tag}
              </Text>
            </View>
            <Pressable
              onPress={() => setActiveTipIdx((i) => i + 1)}
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.outline,
                borderWidth: 1.8,
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 3,
              }}
            >
              <Text style={{ color: theme.onSurface, fontSize: 11, fontWeight: '900' }}>
                {hs.nextTipBtn}
              </Text>
            </Pressable>
          </View>

          <Text style={{ color: theme.onPrimaryContainer, fontSize: 15.5, fontWeight: '900', marginTop: 2 }}>
            {currentTip.title}
          </Text>
          <Text
            style={{
              color: theme.onPrimaryContainer,
              fontSize: 12.5,
              fontWeight: '700',
              marginTop: 5,
              lineHeight: 18,
            }}
          >
            {currentTip.body}
          </Text>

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
        </InkCard>
      )}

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
    padding: 16,
    paddingBottom: 105,
    gap: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionHeaderTitle: {
    fontSize: 15,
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
  recoveryBar: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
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
    padding: 14,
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
    marginTop: 8,
  },
  questActionRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    marginTop: 12,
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
