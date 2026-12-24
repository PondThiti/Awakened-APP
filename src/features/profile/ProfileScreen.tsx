import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Dimensions,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { triggerSelectionHaptic } from '../../services/soundService';
import {
  copyToClipboard,
  pickProfileImage,
  requestPinShortcut,
} from '../../services/nativeBridge';
import type { ProfileDeepLinkRequest } from '../../app/AppShell';
import { APP_VERSION } from '../../app/appVersion';
import xpConfigJson from '../../../assets/config/xp_config.json';
import {
  AppTheme,
  radius,
  resolveDynamicSurface,
  stroke,
} from '../../app/theme';
import {
  AwakenMascot,
  DripEdge,
  WeeklyCollectibleCardData,
  WeeklyInkCardShowcase,
} from '../components/InkComponents';
import { useAwakened } from '../../data/repository';
import { fmt, t, TRANSLATIONS } from '../../l10n/translations';
import {
  AchievementCategory,
  AchievementDef,
  AchievementTier,
  BossId,
  LanguageCode,
  PlayerStatKey,
  RankDef,
} from '../../core/engine/types';
import { isManualQuest } from '../../core/engine/questEngine';
import {
  ACHIEVEMENT_CATEGORIES,
  TIER_METADATA,
  getAchievementCatalog,
  getAchievementDisplayTitle,
  getAchievementProgress,
  getCategoryTitleProgress,
  getNearCompletionAchievements,
  getSecretHint,
  getTierSurface,
  isAchievementVisibleForUser,
} from '../../core/engine/achievementEngine';
import {
  formatRankLevelRange,
  getRankDescriptions,
  visibleRanks,
} from '../../core/engine/rankEngine';
import { getStatRankProgress } from '../../core/engine/statRankEngine';
import { RankBadge, ScreenHeader, XpBar } from '../components/SystemSharedComponents';
import { AppIcon, AppIconName } from '../components/AppIcons';
import {
  AnimatedCard,
  AnimatedPressable,
  AnimatedProgressBar,
} from '../components/AnimatedComponents';
import { SettingsFocusRequest, SettingsScreen } from '../settings/SettingsScreen';
import { CharacterPickerModal } from '../characters/CharacterPickerModal';
import { resolveCharacterId } from '../characters/characterDialogue';

const TrophyBadgeTile: React.FC<{
  ach: AchievementDef;
  unlocked: boolean;
  unlockedAt: number | undefined;
  isPinned: boolean;
  progress: { current: number; target: number; percent: number };
  bosses: BossId[];
  theme: AppTheme;
  lang: LanguageCode;
  onTogglePin: (achId: string) => void;
}> = React.memo(
  ({ ach, unlocked, unlockedAt, isPinned, progress, bosses, theme, lang, onTogglePin }) => {
    const pr = t(lang).profile;
    const tMeta = TIER_METADATA[ach.tier];
    const tierSurf = getTierSurface(ach.tier, theme);
    const isMaskedSecret = ach.hidden && !unlocked;

    return (
      <View
        style={[
          styles.badgeTile,
          {
            backgroundColor: unlocked ? tierSurf.tintBg : theme.bgSecondary,
            borderColor: unlocked ? tierSurf.border : theme.border,
            borderWidth: unlocked ? 1.5 : 1,
          },
        ]}
      >
        <View style={styles.headerRowBetween}>
          <View
            style={[
              styles.tierMiniPill,
              {
                backgroundColor: tierSurf.tintBg,
                borderColor: tierSurf.border,
              },
            ]}
          >
            <Text style={{ color: tierSurf.accentText, fontSize: 10, fontWeight: '900' }}>
              {tMeta.badgeEmoji} +{ach.xp} XP
            </Text>
          </View>
          <Text
            style={{
              color: unlocked ? theme.success : theme.textMuted,
              fontSize: 10,
              fontWeight: '800',
            }}
          >
            {ach.stat ?? 'ALL'}
          </Text>
        </View>

        <Text
          style={{
            color: unlocked ? theme.text : theme.textSecondary,
            fontWeight: '900',
            fontSize: 13,
            marginTop: 8,
          }}
        >
          {isMaskedSecret ? '🔒 ???' : getAchievementDisplayTitle(ach, lang, bosses)}
        </Text>

        <Text
          style={{
            color: theme.textMuted,
            fontSize: 11,
            marginTop: 3,
            lineHeight: 15,
          }}
        >
          {isMaskedSecret ? getSecretHint(ach, lang) : ach.description}
        </Text>

        {!unlocked && !isMaskedSecret && (
          <View style={{ marginTop: 8 }}>
            <View style={[styles.headerRowBetween, { marginBottom: 3 }]}>
              <Text style={{ color: theme.textMuted, fontSize: 10 }}>{pr.progressLabel}</Text>
              <Text
                style={{
                  color: progress.percent >= 70 ? theme.accent : theme.textSecondary,
                  fontSize: 10,
                  fontWeight: '800',
                }}
              >
                {progress.current}/{progress.target} ({progress.percent}%)
              </Text>
            </View>
            {/* Lightweight static progress bar inside virtualized 199-item grid (zero animated loops) */}
            <View
              style={{
                height: 6,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.card,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  height: '100%',
                  width: `${Math.min(100, Math.max(0, progress.percent))}%`,
                  backgroundColor: progress.percent >= 70 ? theme.accent : tierSurf.border,
                  borderRadius: 999,
                }}
              />
            </View>
          </View>
        )}

        {unlocked && (
          <View style={[styles.headerRowBetween, { marginTop: 8 }]}>
            <Text style={{ color: theme.success, fontSize: 10, fontWeight: '800' }}>
              ✓{' '}
              {unlockedAt ? new Date(unlockedAt).toISOString().slice(0, 10) : pr.unlockedLabel}
            </Text>
            <Pressable
              hitSlop={8}
              onPress={() => onTogglePin(ach.id)}
              style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 4 }}
            >
              <Text
                style={{
                  color: isPinned ? theme.warning : theme.accent,
                  fontSize: 10.5,
                  fontWeight: '900',
                }}
              >
                {isPinned ? pr.pinnedBadge : pr.pinBadge}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }
);

export const ProfileScreen: React.FC<{
  theme: AppTheme;
  deepLinkRequest?: ProfileDeepLinkRequest | null;
}> = ({ theme, deepLinkRequest }) => {
  const {
    db,
    todayKey,
    levelState,
    currentRank,
    nextRank,
    monarchEligibility,
    thisWeekQuests,
    dailyRepeatableXpToday,
    achievementMetrics,
    todayMetrics,
    streakState,
    addPersonalQuest,
    completePersonalQuest,
    deletePersonalQuest,
    updateProfile,
    recordAppEvent,
  } = useAwakened();

  const lang = db.profile.language;
  const strings = t(lang);
  const pr = strings.profile;
  const isTh = lang === 'th';
  const reduceMotion = db.profile.reduceEffects;

  const [newQuestTitle, setNewQuestTitle] = useState('');
  const [newQuestReward, setNewQuestReward] = useState<10 | 25 | 50>(25);

  // Trophy Room collapsed state
  const [isTrophyRoomExpanded, setIsTrophyRoomExpanded] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [characterPickerOpen, setCharacterPickerOpen] = useState(false);
  const [copiedDonation, setCopiedDonation] = useState(false);
  const [shortcutFeedback, setShortcutFeedback] = useState<string | null>(null);
  const [profileDetailsOpen, setProfileDetailsOpen] = useState(false);
  const isClassic = theme.uiLayout === 'classic';

  // Sub-Window Navigation for Profile
  type ProfileWindow =
    | 'personal_quests'
    | 'trophies'
    | 'all_ranks'
    | 'support'
    | 'settings'
    | 'more';
  const [activeWindow, setActiveWindow] = useState<ProfileWindow | null>(null);
  const [settingsFocusRequest, setSettingsFocusRequest] =
    useState<SettingsFocusRequest | null>(null);

  // Hardware back press handler on Android to return from sub-window to profile menu
  useEffect(() => {
    if (!activeWindow) return;
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      setActiveWindow(null);
      return true;
    });
    return () => backHandler.remove();
  }, [activeWindow]);

  // Open exact Profile sub-window when launched from an Android home-screen widget
  useEffect(() => {
    if (!deepLinkRequest) return;
    setActiveWindow(deepLinkRequest.window);
    if (deepLinkRequest.window === 'settings' && deepLinkRequest.settingsSubTab) {
      setSettingsFocusRequest({
        section: deepLinkRequest.settingsSubTab,
        token: deepLinkRequest.token,
      });
    }
  }, [deepLinkRequest]);

  // Trophy Room filters
  const [selectedCategory, setSelectedCategory] = useState<'all' | AchievementCategory>('all');
  const [selectedTier, setSelectedTier] = useState<'all' | AchievementTier>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [searchAchievement, setSearchAchievement] = useState('');
  const [showTitlesDrawer, setShowTitlesDrawer] = useState(false);
  const [vowReviewedBanner, setVowReviewedBanner] = useState(false);

  const allRanks = xpConfigJson.ranks as RankDef[];
  const monarchUnlocked = monarchEligibility.eligible || currentRank.id === 'M';
  const ranksToShow = visibleRanks(levelState.level, monarchUnlocked, allRanks);
  const currentRankCarouselIdx = Math.max(
    0,
    ranksToShow.findIndex((r) => r.id === currentRank.id)
  );
  const [carouselRankIdx, setCarouselRankIdx] = useState<number>(currentRankCarouselIdx);
  const rankScrollX = useRef(new Animated.Value(0)).current;
  const rankFlatListRef = useRef<FlatList<RankDef> | null>(null);

  const screenWidth = Dimensions.get('window').width || 360;
  const RANK_CARD_WIDTH = Math.min(320, Math.max(260, Math.round(screenWidth * 0.78)));
  const RANK_CARD_GAP = 14;
  const RANK_SNAP_INTERVAL = RANK_CARD_WIDTH + RANK_CARD_GAP;
  const RANK_SIDE_SPACER = Math.max(12, Math.floor((screenWidth - 62 - RANK_CARD_WIDTH) / 2));

  useEffect(() => {
    if (activeWindow === 'all_ranks') {
      const idx = Math.max(
        0,
        ranksToShow.findIndex((r) => r.id === currentRank.id)
      );
      setCarouselRankIdx(idx);
      setTimeout(() => {
        rankFlatListRef.current?.scrollToOffset?.({
          offset: idx * RANK_SNAP_INTERVAL,
          animated: !reduceMotion,
        });
      }, 60);
    }
  }, [activeWindow, currentRank.id, ranksToShow.length]);

  const allCategories = ACHIEVEMENT_CATEGORIES;
  const unlockedSet = useMemo(
    () => new Set(db.achievementsUnlocked.map((u) => u.achievementId)),
    [db.achievementsUnlocked]
  );
  const unlockedAtMap = useMemo(
    () => new Map(db.achievementsUnlocked.map((u) => [u.achievementId, u.unlockedAt])),
    [db.achievementsUnlocked]
  );
  const donePersonalToday = useMemo(
    () => new Set(db.personalQuestDoneByDay[todayKey] ?? []),
    [db.personalQuestDoneByDay, todayKey]
  );

  const catalog = useMemo(() => getAchievementCatalog(), []);
  const visibleAchievements = useMemo(
    () =>
      catalog.filter((ach) =>
        isAchievementVisibleForUser(ach, db.onboarding.ageBand, db.onboarding.safetyFlags)
      ),
    [catalog, db.onboarding.ageBand, db.onboarding.safetyFlags]
  );

  const inTrophyRoom = activeWindow === 'trophies';

  const categoryTitlesProgress = useMemo(
    () =>
      inTrophyRoom
        ? getCategoryTitleProgress(
            unlockedSet,
            db.onboarding.ageBand,
            db.onboarding.safetyFlags,
            [],
            catalog
          )
        : [],
    [inTrophyRoom, unlockedSet, db.onboarding.ageBand, db.onboarding.safetyFlags, catalog]
  );

  const nearCompletionAchievements = useMemo(
    () =>
      inTrophyRoom
        ? getNearCompletionAchievements(
            achievementMetrics,
            unlockedSet,
            db.onboarding.ageBand,
            db.onboarding.safetyFlags,
            catalog,
            3
          )
        : [],
    [
      inTrophyRoom,
      achievementMetrics,
      unlockedSet,
      db.onboarding.ageBand,
      db.onboarding.safetyFlags,
      catalog,
    ]
  );

  // Visible unlocked count + tier & category counts in one O(N) memoized pass
  const { visibleUnlockedCount, overallAchPct, tierCounts, categoryCountsMap } = useMemo(() => {
    let unlockedTotal = 0;
    const tierTotal: Record<AchievementTier, number> = {
      bronze: 0,
      silver: 0,
      gold: 0,
      legend: 0,
    };
    const tierUnlocked: Record<AchievementTier, number> = {
      bronze: 0,
      silver: 0,
      gold: 0,
      legend: 0,
    };
    const catMap = new Map<string, { unlocked: number; total: number }>();

    for (const a of visibleAchievements) {
      const isU = unlockedSet.has(a.id);
      if (isU) unlockedTotal++;
      tierTotal[a.tier]++;
      if (isU) tierUnlocked[a.tier]++;
      const entry = catMap.get(a.category) ?? { unlocked: 0, total: 0 };
      entry.total++;
      if (isU) entry.unlocked++;
      catMap.set(a.category, entry);
    }

    const pct =
      visibleAchievements.length > 0
        ? Math.round((unlockedTotal / visibleAchievements.length) * 100)
        : 0;
    const tiers = (['bronze', 'silver', 'gold', 'legend'] as const).map((tier) => ({
      tier,
      meta: TIER_METADATA[tier],
      unlocked: tierUnlocked[tier],
      total: tierTotal[tier],
    }));

    return {
      visibleUnlockedCount: unlockedTotal,
      overallAchPct: pct,
      tierCounts: tiers,
      categoryCountsMap: catMap,
    };
  }, [visibleAchievements, unlockedSet]);

  // Filtered achievements for Trophy Room (skipped when Trophy Room is collapsed or closed)
  const filteredAchievements = useMemo(() => {
    if (!inTrophyRoom || !isTrophyRoomExpanded) return [];
    const q = searchAchievement.trim().toLowerCase();
    return visibleAchievements.filter((ach) => {
      if (selectedCategory !== 'all' && ach.category !== selectedCategory) return false;
      if (selectedTier !== 'all' && ach.tier !== selectedTier) return false;
      const isUnlocked = unlockedSet.has(ach.id);
      if (statusFilter === 'unlocked' && !isUnlocked) return false;
      if (statusFilter === 'locked' && isUnlocked) return false;
      if (q) {
        if (ach.hidden && !isUnlocked) {
          return '???'.includes(q) || String(ach.category).toLowerCase().includes(q);
        }
        const title = getAchievementDisplayTitle(ach, lang, db.onboarding.bosses).toLowerCase();
        const desc = (ach.description ?? '').toLowerCase();
        return title.includes(q) || desc.includes(q) || ach.id.toLowerCase().includes(q);
      }
      return true;
    });
  }, [
    inTrophyRoom,
    isTrophyRoomExpanded,
    visibleAchievements,
    selectedCategory,
    selectedTier,
    statusFilter,
    searchAchievement,
    unlockedSet,
    lang,
    db.onboarding.bosses,
  ]);

  // Equipped Category Title & Featured Badges
  const equippedTitleDef = ACHIEVEMENT_CATEGORIES.find(
    (ct) => ct.id === db.profile.selectedTitleId
  );
  const featuredIds = db.profile.featuredBadgeIds ?? [];
  const featuredBadges = useMemo(
    () =>
      featuredIds
        .map((id) => visibleAchievements.find((a) => a.id === id))
        .filter((a): a is AchievementDef => Boolean(a)),
    [featuredIds, visibleAchievements]
  );

  const toggleFeaturedBadge = useCallback(
    (achId: string) => {
      const current = db.profile.featuredBadgeIds ?? [];
      if (current.includes(achId)) {
        updateProfile({ featuredBadgeIds: current.filter((id) => id !== achId) });
      } else if (current.length < 3) {
        updateProfile({ featuredBadgeIds: [...current, achId] });
      } else {
        updateProfile({ featuredBadgeIds: [...current.slice(1), achId] });
      }
    },
    [db.profile.featuredBadgeIds, updateProfile]
  );

  // Collectible Weekly Ink Cards
  const weeklyCollectibleCards: WeeklyCollectibleCardData[] = useMemo(
    () => [
      {
        id: 'wk_hydration',
        weekLabel: 'CARD #01',
        titleTh: TRANSLATIONS.th.journey.weeklyCards.c1Title,
        titleEn: TRANSLATIONS.en.journey.weeklyCards.c1Title,
        captionTh: fmt(TRANSLATIONS.th.journey.weeklyCards.c1Caption, {
          ml: todayMetrics.water_ml.toLocaleString(),
        }),
        captionEn: fmt(TRANSLATIONS.en.journey.weeklyCards.c1Caption, {
          ml: todayMetrics.water_ml.toLocaleString(),
        }),
        badgeText: 'VIT ✦',
        mood: 'happy',
        seed: 1,
        unlocked:
          todayMetrics.water_ml > 0 ||
          db.activities.some((a) => !a.deletedAt && a.type === 'water'),
      },
      {
        id: 'wk_rest',
        weekLabel: 'CARD #02',
        titleTh: TRANSLATIONS.th.journey.weeklyCards.c2Title,
        titleEn: TRANSLATIONS.en.journey.weeklyCards.c2Title,
        captionTh: TRANSLATIONS.th.journey.weeklyCards.c2Caption,
        captionEn: TRANSLATIONS.en.journey.weeklyCards.c2Caption,
        badgeText: 'REST ✦',
        mood: 'sleep',
        seed: 2,
        unlocked: true,
      },
      {
        id: 'wk_focus',
        weekLabel: 'CARD #03',
        titleTh: TRANSLATIONS.th.journey.weeklyCards.c3Title,
        titleEn: TRANSLATIONS.en.journey.weeklyCards.c3Title,
        captionTh: fmt(TRANSLATIONS.th.journey.weeklyCards.c3Caption, {
          mins: todayMetrics.weekly_focus_min,
        }),
        captionEn: fmt(TRANSLATIONS.en.journey.weeklyCards.c3Caption, {
          mins: todayMetrics.weekly_focus_min,
        }),
        badgeText: 'INT ✦',
        mood: 'calm',
        seed: 3,
        unlocked: todayMetrics.weekly_focus_min > 0 || db.journals.length > 0,
      },
      {
        id: 'wk_consistency',
        weekLabel: 'CARD #04',
        titleTh: TRANSLATIONS.th.journey.weeklyCards.c4Title,
        titleEn: TRANSLATIONS.en.journey.weeklyCards.c4Title,
        captionTh: fmt(TRANSLATIONS.th.journey.weeklyCards.c4Caption, {
          streak: streakState.currentStreak,
        }),
        captionEn: fmt(TRANSLATIONS.en.journey.weeklyCards.c4Caption, {
          streak: streakState.currentStreak,
        }),
        badgeText: 'STR/WIL',
        mood: 'proud',
        seed: 4,
        unlocked: streakState.currentStreak > 0 || db.activities.length > 0,
      },
    ],
    [
      db.activities,
      db.journals.length,
      streakState.currentStreak,
      todayMetrics.water_ml,
      todayMetrics.weekly_focus_min,
    ]
  );

  const menuItems: Array<{
    id: ProfileWindow;
    title: string;
    subtitle: string;
    icon: any;
    iconColor: string;
    badgeText?: string;
  }> = [
    {
      id: 'personal_quests',
      title: pr.menu.personalQuestsTitle,
      subtitle: pr.menu.personalQuestsSub,
      icon: 'quest',
      iconColor: theme.secondary,
      badgeText: fmt(pr.menu.personalQuestsBadge, { count: db.personalQuestTemplates.length }),
    },
    {
      id: 'trophies',
      title: pr.menu.trophiesTitle,
      subtitle: fmt(pr.menu.trophiesSub, {
        unlocked: visibleUnlockedCount,
        total: visibleAchievements.length,
        pct: overallAchPct,
      }),
      icon: 'trophy',
      iconColor: theme.warning,
      badgeText: `${overallAchPct}%`,
    },
    {
      id: 'all_ranks',
      title: pr.menu.allRanksTitle,
      subtitle: fmt(pr.menu.allRanksSub, { count: ranksToShow.length }),
      icon: 'shield',
      iconColor: resolveDynamicSurface(currentRank.color, theme).accentText,
      badgeText:
        currentRank.id === 'M'
          ? 'Rank M'
          : fmt(pr.menu.allRanksBadge, { count: ranksToShow.length }),
    },
    {
      id: 'support',
      title: pr.menu.supportTitle,
      subtitle: pr.menu.supportSub,
      icon: 'heart',
      iconColor: theme.success,
      badgeText: pr.menu.supportBadge,
    },
    {
      id: 'settings',
      title: pr.menu.settingsTitle,
      subtitle: pr.menu.settingsSub,
      icon: 'settings',
      iconColor: theme.secondary,
      badgeText: pr.menu.settingsBadge,
    },
    {
      id: 'more',
      title: pr.menu.moreTitle,
      subtitle: fmt(pr.menu.moreSub, { version: APP_VERSION }),
      icon: 'brain',
      iconColor: theme.textSecondary,
      badgeText: `v${APP_VERSION}`,
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      {/* Sub-Window Header Bar with Mathematically Centered Title (Section 5) */}
      {activeWindow !== null && (
        <ScreenHeader
          title={menuItems.find((m) => m.id === activeWindow)?.title ?? ''}
          onBack={() => setActiveWindow(null)}
          backLabel={strings.common.back}
          theme={theme}
          reduceMotion={reduceMotion}
        />
      )}

      {activeWindow === 'settings' ? (
        <SettingsScreen theme={theme} focusRequest={settingsFocusRequest} />
      ) : activeWindow === 'trophies' && isTrophyRoomExpanded ? (
        <FlatList
          data={filteredAchievements}
          keyExtractor={(ach) => ach.id}
          numColumns={2}
          columnWrapperStyle={styles.badgeGridRow}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          maxToRenderPerBatch={12}
          windowSize={5}
          removeClippedSubviews
          ListHeaderComponent={
            <View
              style={[
                styles.card,
                { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 4 },
              ]}
            >
              {/* Header & Overall Progress */}
              <View style={styles.headerRowBetween}>
                <View style={styles.inlineIconRow}>
                  <AppIcon name="trophy" size={18} color={theme.warning} />
                  <Text style={[styles.cardTitle, { color: theme.text }]}>
                    {pr.trophyRoomTitle}
                  </Text>
                </View>
                <Text style={{ color: theme.warning, fontWeight: '900', fontSize: 13 }}>
                  {visibleUnlockedCount} / {visibleAchievements.length} ({overallAchPct}%)
                </Text>
              </View>

              <View style={{ marginTop: 8, marginBottom: 12 }}>
                <AnimatedProgressBar
                  percent={overallAchPct}
                  fillColor={theme.warning}
                  trackColor={theme.bgSecondary}
                  borderColor={theme.border}
                  height={10}
                  reduceMotion={reduceMotion}
                />
              </View>

              {/* Tier Breakdown Summary */}
              <View style={styles.tierSummaryRow}>
                {tierCounts.map(({ tier, meta, unlocked, total }) => {
                  const active = selectedTier === tier;
                  const tierSurf = getTierSurface(tier, theme);
                  return (
                    <AnimatedPressable
                      key={tier}
                      reduceMotion={reduceMotion}
                      style={[
                        styles.tierSummaryPill,
                        {
                          backgroundColor: active ? tierSurf.tintBg : theme.bgSecondary,
                          borderColor: active ? tierSurf.border : theme.outlineVariant,
                        },
                      ]}
                      onPress={() => setSelectedTier(active ? 'all' : tier)}
                    >
                      <Text style={{ fontSize: 14 }}>{meta.badgeEmoji}</Text>
                      <Text style={{ color: tierSurf.accentText, fontSize: 11, fontWeight: '900' }}>
                        {unlocked}/{total}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 9, fontWeight: '700' }}>
                        +{meta.xp} XP
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>

              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.trophyToggleBtn,
                  { backgroundColor: theme.bgSecondary, borderColor: theme.border, marginTop: 12 },
                ]}
                onPress={() => setIsTrophyRoomExpanded(false)}
              >
                <View style={styles.inlineIconRow}>
                  <Text style={{ color: theme.textSecondary, fontSize: 12.5, fontWeight: '800' }}>
                    {pr.collapseTrophyRoomBtn}
                  </Text>
                </View>
              </AnimatedPressable>

              {/* Category Completion Titles Drawer Toggle */}
              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.subBox,
                  {
                    backgroundColor: theme.warningContainer,
                    borderColor: theme.warning,
                    marginTop: 12,
                  },
                ]}
                onPress={() => setShowTitlesDrawer((prev) => !prev)}
              >
                <View style={styles.headerRowBetween}>
                  <View style={styles.inlineIconRow}>
                    <AppIcon name="crown" size={15} color={theme.onWarningContainer} />
                    <Text style={{ color: theme.onWarningContainer, fontWeight: '900', fontSize: 12 }}>
                      {fmt(pr.categoryTitlesBtn, {
                        done: categoryTitlesProgress.filter((c) => c.isCompleted).length,
                      })}
                    </Text>
                  </View>
                  <Text style={{ color: theme.onWarningContainer, fontSize: 11, fontWeight: '800' }}>
                    {showTitlesDrawer ? pr.hideDrawer : pr.selectTitleDrawer}
                  </Text>
                </View>
              </AnimatedPressable>

              {showTitlesDrawer && (
                <View style={{ marginTop: 8, gap: 6 }}>
                  {categoryTitlesProgress.map((ct) => {
                    const isEquipped = db.profile.selectedTitleId === ct.category.id;
                    return (
                      <Pressable
                        key={ct.category.id}
                        style={[
                          styles.titleMasteryRow,
                          {
                            backgroundColor: isEquipped
                              ? theme.warningContainer
                              : theme.bgSecondary,
                            borderColor: isEquipped
                              ? theme.warning
                              : ct.isCompleted
                              ? theme.success
                              : theme.border,
                          },
                        ]}
                        onPress={() => {
                          if (ct.isCompleted) {
                            updateProfile({
                              selectedTitleId: isEquipped ? null : ct.category.id,
                            });
                          }
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              color: isEquipped
                                ? theme.onWarningContainer
                                : ct.isCompleted
                                ? theme.warning
                                : theme.textSecondary,
                              fontWeight: '900',
                              fontSize: 12,
                            }}
                          >
                            {ct.isCompleted ? '👑 ' : '🔒 '}
                            {isTh ? ct.category.title_th : ct.category.title_en}
                          </Text>
                          <Text
                            style={{
                              color: isEquipped ? theme.onWarningContainer : theme.textMuted,
                              fontSize: 10,
                            }}
                          >
                            {isTh ? ct.category.name_th : ct.category.name_en} · {ct.unlockedCount}/
                            {ct.eligibleTotal}
                          </Text>
                        </View>
                        <Text
                          style={{
                            color: isEquipped
                              ? theme.onWarningContainer
                              : ct.isCompleted
                              ? theme.success
                              : theme.textMuted,
                            fontSize: 11,
                            fontWeight: '800',
                          }}
                        >
                          {isEquipped
                            ? pr.equippedLabel
                            : ct.isCompleted
                            ? pr.tapToEquipLabel
                            : `${Math.round((ct.unlockedCount / Math.max(1, ct.eligibleTotal)) * 100)}%`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {/* Near Completion Section */}
              {nearCompletionAchievements.length > 0 && (
                <View
                  style={[
                    styles.subBox,
                    {
                      backgroundColor: theme.primaryContainer,
                      borderColor: theme.outline,
                      marginTop: 12,
                    },
                  ]}
                >
                  <View style={[styles.inlineIconRow, { marginBottom: 8 }]}>
                    <AppIcon name="fire" size={15} color={theme.onPrimaryContainer} />
                    <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900', fontSize: 12 }}>
                      {pr.nearCompletionTitle}
                    </Text>
                  </View>
                  {nearCompletionAchievements.map(({ achievement, current, target, percent }) => {
                    const tMeta = TIER_METADATA[achievement.tier];
                    return (
                      <View key={achievement.id} style={styles.nearItemRow}>
                        <View style={styles.headerRowBetween}>
                          <Text
                            style={{
                              color: theme.onPrimaryContainer,
                              fontWeight: '800',
                              fontSize: 12,
                              flex: 1,
                            }}
                          >
                            {tMeta.badgeEmoji}{' '}
                            {getAchievementDisplayTitle(achievement, lang, db.onboarding.bosses)}
                          </Text>
                          <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900', fontSize: 11 }}>
                            {current}/{target} ({percent}%)
                          </Text>
                        </View>
                        <Text style={{ color: theme.onPrimaryContainer, fontSize: 11, marginBottom: 4 }}>
                          {achievement.description}
                        </Text>
                        <AnimatedProgressBar
                          percent={percent}
                          fillColor={theme.accent}
                          trackColor={theme.card}
                          borderColor={theme.border}
                          height={7}
                          reduceMotion={reduceMotion}
                        />
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Search & Status Filters */}
              <TextInput
                value={searchAchievement}
                onChangeText={setSearchAchievement}
                placeholder={pr.searchAchievementsPlaceholder}
                placeholderTextColor={theme.placeholder}
                selectionColor={theme.outlineFocus}
                cursorColor={theme.outlineFocus}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bgSecondary,
                    color: theme.text,
                    borderColor: theme.border,
                    marginTop: 12,
                  },
                ]}
              />

              <View style={[styles.chipRow, { marginTop: 8 }]}>
                {(
                  [
                    { id: 'all', label: pr.statusAll },
                    { id: 'unlocked', label: pr.statusUnlocked },
                    { id: 'locked', label: pr.statusLocked },
                  ] as const
                ).map((sf) => {
                  const active = statusFilter === sf.id;
                  return (
                    <Pressable
                      key={sf.id}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                          borderColor: active ? theme.outline : theme.border,
                        },
                      ]}
                      onPress={() => setStatusFilter(sf.id)}
                    >
                      <Text
                        style={{
                          color: active ? theme.onStateSelected : theme.textSecondary,
                          fontSize: 12,
                          fontWeight: '800',
                        }}
                      >
                        {sf.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* 12 Category Filter Chips */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.categoryScrollRow, { marginTop: 8 }]}
              >
                <Pressable
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        selectedCategory === 'all' ? theme.warningContainer : theme.bgSecondary,
                      borderColor: selectedCategory === 'all' ? theme.warning : theme.border,
                    },
                  ]}
                  onPress={() => setSelectedCategory('all')}
                >
                  <Text
                    style={{
                      color:
                        selectedCategory === 'all' ? theme.onWarningContainer : theme.textSecondary,
                      fontSize: 12,
                      fontWeight: '900',
                    }}
                  >
                    {fmt(pr.allCountChip, { count: visibleAchievements.length })}
                  </Text>
                </Pressable>

                {allCategories.map((cat) => {
                  const active = selectedCategory === cat.id;
                  const counts = categoryCountsMap.get(cat.id) ?? { unlocked: 0, total: 0 };
                  return (
                    <Pressable
                      key={cat.id}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.warningContainer : theme.bgSecondary,
                          borderColor: active ? theme.warning : theme.border,
                        },
                      ]}
                      onPress={() => setSelectedCategory(active ? 'all' : cat.id)}
                    >
                      <Text
                        style={{
                          color: active ? theme.onWarningContainer : theme.textSecondary,
                          fontSize: 12,
                          fontWeight: '800',
                        }}
                      >
                        {isTh ? cat.name_th : cat.name_en} ({counts.unlocked}/{counts.total})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          }
          ListFooterComponent={
            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.trophyToggleBtn,
                { backgroundColor: theme.bgSecondary, borderColor: theme.border, marginTop: 8 },
              ]}
              onPress={() => setIsTrophyRoomExpanded(false)}
            >
              <Text style={{ color: theme.textSecondary, fontSize: 12.5, fontWeight: '800' }}>
                {pr.collapseTrophyRoomBtn}
              </Text>
            </AnimatedPressable>
          }
          renderItem={({ item: ach }) => {
            const unlocked = unlockedSet.has(ach.id);
            const prog = unlocked
              ? { current: 1, target: 1, percent: 100 }
              : getAchievementProgress(ach, achievementMetrics);
            return (
              <TrophyBadgeTile
                ach={ach}
                unlocked={unlocked}
                unlockedAt={unlockedAtMap.get(ach.id)}
                isPinned={featuredIds.includes(ach.id)}
                progress={prog}
                bosses={db.onboarding.bosses}
                theme={theme}
                lang={lang}
                onTogglePin={toggleFeaturedBadge}
              />
            );
          }}
        />
      ) : (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Main Profile Screen: Player Card, Weekly Collectible Book & Vertical Menu List */}
        {activeWindow === null && (
          <>
            <AnimatedCard
        index={0}
        reduceMotion={reduceMotion}
        style={[
          styles.card,
          {
            backgroundColor: theme.card,
            borderColor: theme.outline,
            borderWidth: stroke,
            overflow: 'hidden',
            paddingTop: 0,
            paddingHorizontal: 0,
          },
        ]}
      >
        {/* Classic: Top Ink Header with DripEdge */}
        {isClassic && (
          <>
            <View
              style={{
                backgroundColor: theme.headerSurface,
                paddingHorizontal: 15,
                paddingTop: 12,
                paddingBottom: 8,
              }}
            >
              <View style={styles.headerRowBetween}>
                <Text
                  style={{
                    color: theme.headerAccent,
                    fontSize: 11,
                    fontWeight: '900',
                    letterSpacing: 0.8,
                  }}
                >
                  {pr.hunterCardTag}
                </Text>
                <Text
                  style={{
                    color: theme.onHeaderSurface,
                    fontSize: 11,
                    fontWeight: '800',
                  }}
                >
                  Lv.{levelState.level} · Rank {currentRank.id}
                </Text>
              </View>
            </View>
            {theme.isSystemTheme ? (
              <View style={{ height: 2, backgroundColor: theme.primary }} />
            ) : (
              <DripEdge color={theme.headerSurface} bgColor={theme.card} height={18} seed={42} />
            )}
          </>
        )}

        {/* Player Identity Card */}
        <View style={{ paddingHorizontal: 15, paddingTop: isClassic ? 8 : 12 }}>
        <View style={styles.profileHeaderRow}>
          <Pressable
            style={[
              styles.avatarCircle,
              {
                backgroundColor: theme.primaryContainer,
                borderColor: theme.outline,
                borderWidth: stroke,
                position: 'relative',
              },
            ]}
            onPress={() => setAvatarModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={pr.changeAvatarA11y}
          >
            {db.profile.avatarUri ? (
              <Image
                source={{ uri: db.profile.avatarUri }}
                style={{ width: 54, height: 54, borderRadius: 27 }}
              />
            ) : (
              <AppIcon name="user" size={28} color={theme.onPrimaryContainer} />
            )}
            <View
              style={{
                position: 'absolute',
                bottom: -2,
                right: -2,
                backgroundColor: theme.primary,
                borderRadius: 10,
                width: 20,
                height: 20,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1.5,
                borderColor: theme.outline,
              }}
            >
              <AppIcon name="edit" size={11} color={theme.onPrimary} />
            </View>
          </Pressable>
          <View style={{ flex: 1 }}>
            {isClassic && (
              <RankBadge rank={currentRank} lang={lang} size="md" reduceMotion={reduceMotion} />
            )}
            <Text style={[styles.playerTitle, { color: theme.text }]} numberOfLines={1}>
              {db.profile.displayName}
            </Text>
            {!isClassic && (
              <Text style={{ color: theme.textSecondary, fontSize: 12.5, fontWeight: '800', marginTop: 2 }}>
                Lv.{levelState.level} · Rank {currentRank.id}-{currentRank.name}
              </Text>
            )}
            {equippedTitleDef && (
              <View style={[styles.inlineIconRow, { marginTop: 4 }]}>
                <AppIcon name="crown" size={13} color={theme.warning} />
                <Text style={{ color: theme.warning, fontSize: 12, fontWeight: '900' }} numberOfLines={1}>
                  « {isTh ? equippedTitleDef.title_th : equippedTitleDef.title_en} »
                </Text>
              </View>
            )}
          </View>
          <Pressable
            onPress={() => setCharacterPickerOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={strings.characters.changeCompanionBtn}
            style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            <AwakenMascot
              characterId={resolveCharacterId(db.profile.characterId)}
              rankId={currentRank.id}
              level={levelState.level}
              mood={db.profile.restModeToday === todayKey ? 'sleep' : 'proud'}
              size={isClassic ? 64 : 54}
              reduceMotion={reduceMotion}
            />
          </Pressable>
        </View>

        <View style={{ marginTop: 10 }}>
          <XpBar
            levelState={levelState}
            theme={theme}
            dailyRepeatableXp={dailyRepeatableXpToday}
            lang={lang}
            reduceMotion={reduceMotion}
            compact={!isClassic}
          />
        </View>

        {nextRank ? (
          <View style={[styles.inlineIconRow, { marginTop: 8 }]}>
            <AppIcon name="quest" size={14} color={theme.secondary} />
            <Text style={{ color: theme.textSecondary, fontSize: 12, flex: 1 }} numberOfLines={isClassic ? undefined : 1}>
              {isClassic
                ? `${pr.rankProgress}: Rank ${nextRank.id} – ${nextRank.name} (Lv. ${nextRank.min_level} / ${nextRank.min_total_xp.toLocaleString()} XP)`
                : `${pr.rankProgress}: Rank ${nextRank.id} – ${nextRank.name} (Lv.${nextRank.min_level})`}
            </Text>
          </View>
        ) : (
          <View style={[styles.inlineIconRow, { marginTop: 8 }]}>
            <AppIcon name="crown" size={14} color={theme.secondary} />
            <Text style={{ color: theme.secondary, fontSize: 12, fontWeight: '800' }}>
              {fmt(pr.maxRankLabel, { id: currentRank.id, name: currentRank.name })}
            </Text>
          </View>
        )}

        {/* Featured Badges Showcase (up to 3 pinned badges) */}
        {featuredBadges.length > 0 && (
          <View style={[styles.chipRow, { marginTop: 8 }]}>
            {featuredBadges.map((fb) => {
              const tMeta = TIER_METADATA[fb.tier];
              const tierSurf = getTierSurface(fb.tier, theme);
              return (
                <View
                  key={fb.id}
                  style={[
                    styles.featuredBadgePill,
                    {
                      backgroundColor: tierSurf.tintBg,
                      borderColor: tierSurf.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11 }}>{tMeta.badgeEmoji}</Text>
                  <Text style={{ color: tierSurf.accentText, fontSize: 11, fontWeight: '900' }}>
                    {getAchievementDisplayTitle(fb, lang, db.onboarding.bosses)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Core Attributes & Independent Stat Ranks (E..S+, hard cap 999) */}
        <View style={{ marginTop: 10 }}>
          <Text
            style={{
              color: theme.textSecondary,
              fontSize: theme.ui.font.xs,
              fontWeight: '900',
              marginBottom: 6,
            }}
          >
            {pr.coreAttributesTitle}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(
              [
                { key: 'STR' as PlayerStatKey, icon: 'dumbbell' as AppIconName },
                { key: 'VIT' as PlayerStatKey, icon: 'heart' as AppIconName },
                { key: 'INT' as PlayerStatKey, icon: 'brain' as AppIconName },
                { key: 'WIL' as PlayerStatKey, icon: 'shield' as AppIconName },
              ] as const
            ).map((item) => {
              const info = getStatRankProgress(db.playerStats?.[item.key] ?? 10);
              const pct = Math.min(100, Math.max(4, Math.round(info.progress * 100)));
              return (
                <View
                  key={item.key}
                  style={{
                    width: '48%',
                    flexGrow: 1,
                    backgroundColor: theme.bgSecondary,
                    borderColor: theme.outlineVariant,
                    borderWidth: 1,
                    borderRadius: 10,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    gap: 4,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={styles.inlineIconRow}>
                      <AppIcon name={item.icon} size={13} color={theme.accent} />
                      <Text style={{ color: theme.text, fontSize: 12, fontWeight: '900' }}>
                        {item.key}
                      </Text>
                    </View>
                    <View
                      style={{
                        backgroundColor: theme.primaryContainer,
                        borderColor: theme.outline,
                        borderWidth: 1,
                        borderRadius: 6,
                        paddingHorizontal: 6,
                        paddingVertical: 1,
                      }}
                    >
                      <Text style={{ color: theme.onPrimaryContainer, fontSize: 10.5, fontWeight: '900' }}>
                        {info.rank}
                      </Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '900' }}>
                      {info.value}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '800' }}>
                      {info.isCapped ? pr.statMaxBadge : `/ ${info.nextThreshold}`}
                    </Text>
                  </View>
                  <View
                    style={{
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: theme.surface,
                      borderWidth: 1,
                      borderColor: theme.outlineVariant,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        backgroundColor: theme.primary,
                      }}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Collapsible Details Toggle (New layout only) */}
        {!isClassic && (
          <Pressable
            onPress={() => setProfileDetailsOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={strings.common.profileDetailsToggle}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 48,
              marginTop: 10,
              paddingTop: 8,
              borderTopWidth: 1,
              borderTopColor: theme.outlineVariant,
            }}
          >
            <Text style={{ color: theme.secondary, fontSize: 12.5, fontWeight: '800', flex: 1 }}>
              {strings.common.profileDetailsToggle}
            </Text>
            <Text style={{ color: theme.textSecondary, fontWeight: '900', fontSize: 13 }}>
              {profileDetailsOpen ? '▴' : '▾'}
            </Text>
          </Pressable>
        )}

        {(isClassic || profileDetailsOpen) && (
          <View style={{ paddingBottom: 4 }}>
        {/* Profile Avatar Actions */}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.avatarActionBtn,
              { backgroundColor: theme.bgSecondary, borderColor: theme.border, minHeight: 48 },
            ]}
            onPress={() => setAvatarModalOpen(true)}
          >
            <View style={styles.inlineIconRow}>
              <AppIcon name="edit" size={13} color={theme.secondary} />
              <Text style={{ color: theme.secondary, fontSize: 11.5, fontWeight: '800' }}>
                {pr.changeAvatarBtn}
              </Text>
            </View>
          </AnimatedPressable>

          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.avatarActionBtn,
              { backgroundColor: theme.bgSecondary, borderColor: theme.border, minHeight: 48 },
            ]}
            onPress={async () => {
              const success = await requestPinShortcut(
                db.profile.displayName,
                db.profile.avatarUri ?? null
              );
              setShortcutFeedback(
                success ? pr.pinShortcutSuccess : pr.pinShortcutUnsupported
              );
              setTimeout(() => setShortcutFeedback(null), 3500);
            }}
          >
            <View style={styles.inlineIconRow}>
              <AppIcon name="bolt" size={13} color={theme.warning} />
              <Text style={{ color: theme.warning, fontSize: 11.5, fontWeight: '800' }}>
                {pr.pinAppIconBtn}
              </Text>
            </View>
          </AnimatedPressable>
        </View>

        {shortcutFeedback && (
          <Text style={{ color: theme.success, fontSize: 11, fontWeight: '700', marginTop: 6 }}>
            {shortcutFeedback}
          </Text>
        )}

        {/* Personal Vow & Vow Review Trigger (onb_vow / vow_review) */}
        {Boolean(db.onboarding?.vow) && (
          <View
            style={[
              styles.subBox,
              {
                backgroundColor: theme.primaryContainer,
                borderColor: theme.outline,
                marginTop: 10,
              },
            ]}
          >
            <View style={styles.headerRowBetween}>
              <View style={styles.inlineIconRow}>
                <AppIcon name="star" size={13} color={theme.onPrimaryContainer} />
                <Text style={{ color: theme.onPrimaryContainer, fontSize: 11, fontWeight: '800' }}>
                  {pr.myVowTitle}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  recordAppEvent('event:vow_reviewed', 1);
                  setVowReviewedBanner(true);
                }}
              >
                <Text style={{ color: theme.accent, fontSize: 11, fontWeight: '900' }}>
                  {vowReviewedBanner ? pr.vowReviewedDone : pr.vowReviewBtn}
                </Text>
              </Pressable>
            </View>
            <Text
              style={{
                color: theme.onPrimaryContainer,
                fontSize: 12,
                fontStyle: 'italic',
                marginTop: 4,
              }}
            >
              “{db.onboarding?.vow}”
            </Text>
          </View>
        )}

        {/* Monarch Special Unlock Trials — only visible once Monarch is unveiled */}
        {monarchUnlocked && (
          <View
            style={[
              styles.subBox,
              { backgroundColor: theme.bgSecondary, borderColor: theme.outline, marginTop: 12 },
            ]}
          >
            <View style={styles.inlineIconRow}>
              <AppIcon name="crown" size={14} color={theme.text} />
              <Text style={{ color: theme.text, fontWeight: '800', fontSize: 12 }}>
                {pr.monarchTrials}:
              </Text>
            </View>
            <Text style={{ color: theme.textSecondary, fontSize: 11, marginTop: 4 }}>
              {fmt(pr.monarchTrialLevel, { current: levelState.level })} {monarchEligibility.levelMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              {fmt(pr.monarchTrialDays, {
                current: monarchEligibility.currentActiveDays,
                req: monarchEligibility.requiredActiveDays,
              })}{' '}
              {monarchEligibility.activeDaysMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              {fmt(pr.monarchTrialCategories, {
                current: monarchEligibility.currentBadgeCategories,
                req: monarchEligibility.requiredBadgeCategories,
              })}{' '}
              {monarchEligibility.badgeCategoriesMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              {fmt(pr.monarchTrialBronze, {
                current: monarchEligibility.bronzeCount,
                req: monarchEligibility.totalBronze,
              })}{' '}
              {monarchEligibility.bronzeMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              {fmt(pr.monarchTrialSilver, {
                current: monarchEligibility.silverCount,
                req: monarchEligibility.totalSilver,
              })}{' '}
              {monarchEligibility.silverMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              {fmt(pr.monarchTrialGold, {
                current: monarchEligibility.goldCount,
                req: monarchEligibility.requiredGold,
              })}{' '}
              {monarchEligibility.goldMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              {fmt(pr.monarchTrialDiamond, {
                current: monarchEligibility.diamondCount,
                req: monarchEligibility.requiredDiamond,
              })}{' '}
              {monarchEligibility.diamondMet ? '✓' : ''}
            </Text>
          </View>
        )}
          </View>
        )}
        </View>
      </AnimatedCard>

      {/* Collectible Weekly Ink Card Book (always visible in Classic; expandable in New) */}
      {(isClassic || profileDetailsOpen) && (
        <WeeklyInkCardShowcase
          cards={weeklyCollectibleCards}
          rankId={currentRank.id}
          level={levelState.level}
          lang={lang}
          theme={theme}
        />
      )}

      {/* 2. Vertical Menu List ("เป็นชื่อไล่เรียงลงมา ให้เข้าหน้าต่างใหม่") */}
      <View style={styles.menuListContainer}>
        {menuItems.map((item) => {
          const itemSurf = resolveDynamicSurface(item.iconColor, theme);
          return (
          <AnimatedPressable
            key={item.id}
            reduceMotion={reduceMotion}
            style={[
              styles.menuCard,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
                shadowColor: theme.shadow,
              },
            ]}
            onPress={() => setActiveWindow(item.id)}
            accessibilityRole="button"
            accessibilityLabel={item.title}
          >
            <View style={[styles.menuIconCircle, { backgroundColor: itemSurf.tintBg, borderColor: itemSurf.border }]}>
              <AppIcon name={item.icon} size={20} color={itemSurf.accentText} />
            </View>

            <View style={{ flex: 1, justifyContent: 'center' }}>
              <View style={styles.inlineIconRow}>
                <Text style={[styles.menuTitle, { color: theme.text }]}>
                  {item.title}
                </Text>
                {item.badgeText && (
                  <View
                    style={[
                      styles.menuBadge,
                      {
                        backgroundColor: itemSurf.tintBg,
                        borderColor: itemSurf.border,
                      },
                    ]}
                  >
                    <Text style={[styles.menuBadgeText, { color: itemSurf.accentText }]}>
                      {item.badgeText}
                    </Text>
                  </View>
                )}
              </View>
              <Text
                style={[styles.menuSubtitle, { color: theme.textSecondary }]}
                numberOfLines={1}
              >
                {item.subtitle}
              </Text>
            </View>

            <View style={styles.menuChevron}>
              <Text style={{ color: theme.textMuted, fontSize: 20, fontWeight: '800' }}>›</Text>
            </View>
          </AnimatedPressable>
          );
        })}
      </View>
      </>
      )}

      {/* 2. Personal Quest Manager (Section 8.4) */}
      {activeWindow === 'personal_quests' && (
      <AnimatedCard
        index={1}
        reduceMotion={reduceMotion}
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
      >
        <View style={styles.inlineIconRow}>
          <AppIcon name="quest" size={18} color={theme.secondary} />
          <Text style={[styles.cardTitle, { color: theme.text }]}>
            {fmt(pr.personalQuestsHeader, { title: pr.personalQuests })}
          </Text>
        </View>
        <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 4, marginBottom: 10 }}>
          {pr.personalQuestsDesc}
        </Text>

        <View style={styles.inlineRow}>
          <TextInput
            value={newQuestTitle}
            onChangeText={setNewQuestTitle}
            placeholder={pr.personalQuestPlaceholder}
            placeholderTextColor={theme.placeholder}
            selectionColor={theme.outlineFocus}
            cursorColor={theme.outlineFocus}
            style={[
              styles.input,
              {
                flex: 1,
                backgroundColor: theme.bgSecondary,
                color: theme.text,
                borderColor: theme.border,
              },
            ]}
          />
        </View>

        <View style={[styles.inlineRow, { marginTop: 8, marginBottom: 12 }]}>
          {([10, 25, 50] as const).map((xp) => {
            const active = newQuestReward === xp;
            return (
              <AnimatedPressable
                key={xp}
                reduceMotion={reduceMotion}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                    borderColor: active ? theme.outline : theme.border,
                  },
                ]}
                onPress={() => setNewQuestReward(xp)}
              >
                <Text
                  style={{
                    color: active ? theme.onStateSelected : theme.textSecondary,
                    fontWeight: '800',
                    fontSize: 12,
                  }}
                >
                  +{xp} XP
                </Text>
              </AnimatedPressable>
            );
          })}
          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline, flex: 1 }]}
            onPress={() => {
              addPersonalQuest(newQuestTitle, newQuestReward);
              setNewQuestTitle('');
            }}
          >
            <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
              {pr.addQuestBtn}
            </Text>
          </AnimatedPressable>
        </View>

        {db.personalQuestTemplates.map((pq) => {
          const done = donePersonalToday.has(pq.id);
          const allowManual = !pq.condition || isManualQuest(pq);
          return (
            <View
              key={pq.id}
              style={[
                styles.questItem,
                { backgroundColor: theme.bgSecondary, borderColor: done ? theme.success : theme.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13.5 }}>
                  {isTh ? pq.title_th : pq.title_en}
                </Text>
                <Text style={{ color: theme.secondary, fontSize: 11.5, fontWeight: '700' }}>
                  +{pq.reward_xp} XP
                </Text>
              </View>
              {!done ? (
                allowManual ? (
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[styles.primaryBtn, { backgroundColor: theme.success, borderColor: theme.outline }]}
                    onPress={() => completePersonalQuest(pq.id)}
                  >
                    <Text style={[styles.primaryBtnText, { color: theme.onSuccess }]}>
                      {pr.completeQuestBtn}
                    </Text>
                  </AnimatedPressable>
                ) : null
              ) : (
                <View style={styles.inlineIconRow}>
                  <AppIcon name="check" size={14} color={theme.success} />
                  <Text style={{ color: theme.success, fontWeight: '800', fontSize: 12 }}>
                    {pr.doneTodayLabel}
                  </Text>
                </View>
              )}
              <Pressable
                onPress={() => deletePersonalQuest(pq.id)}
                accessibilityRole="button"
                accessibilityLabel={strings.common.deleteShort}
                style={{
                  minWidth: 48,
                  minHeight: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: -8,
                }}
              >
                <AppIcon name="trash" size={16} color={theme.textMuted} />
              </Pressable>
            </View>
          );
        })}

        {/* Weekly & Milestone Quests Summary */}
        <View style={[styles.inlineIconRow, { marginTop: 14, marginBottom: 8 }]}>
          <AppIcon name="calendar" size={16} color={theme.secondary} />
          <Text style={[styles.cardTitle, { color: theme.text }]}>
            {pr.weeklyMilestonesHeader}
          </Text>
        </View>
        {[...thisWeekQuests, ...db.milestoneQuests].map((mq) => (
          <View
            key={`${mq.templateId}_${mq.periodKey}`}
            style={[
              styles.questItem,
              { backgroundColor: theme.bgSecondary, borderColor: theme.border },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>
                [{mq.template.type.toUpperCase()}]{' '}
                {isTh ? mq.template.title_th : mq.template.title_en}
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                {mq.progress} / {mq.target} · +{mq.template.reward_xp} XP
              </Text>
            </View>
            <Text
              style={{
                color: mq.status === 'completed' ? theme.success : theme.accent,
                fontWeight: '800',
                fontSize: 12,
              }}
            >
              {mq.status === 'completed' ? strings.common.done : strings.common.inProgress}
            </Text>
          </View>
        ))}
      </AnimatedCard>
      )}

      {/* 3. Trophy Room (Collapsed Summary; expanded state uses virtualized FlatList above) */}
      {activeWindow === 'trophies' && !isTrophyRoomExpanded && (
      <AnimatedCard
        index={2}
        reduceMotion={reduceMotion}
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
      >
        <View style={styles.headerRowBetween}>
          <View style={styles.inlineIconRow}>
            <AppIcon name="trophy" size={18} color={theme.warning} />
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              {pr.trophyRoomTitle}
            </Text>
          </View>
          <Text style={{ color: theme.warning, fontWeight: '900', fontSize: 13 }}>
            {visibleUnlockedCount} / {visibleAchievements.length} ({overallAchPct}%)
          </Text>
        </View>

        <View style={{ marginTop: 8, marginBottom: 12 }}>
          <AnimatedProgressBar
            percent={overallAchPct}
            fillColor={theme.warning}
            trackColor={theme.bgSecondary}
            borderColor={theme.border}
            height={10}
            reduceMotion={reduceMotion}
          />
        </View>

        <View style={styles.tierSummaryRow}>
          {tierCounts.map(({ tier, meta, unlocked, total }) => {
            const active = selectedTier === tier;
            const tierSurf = getTierSurface(tier, theme);
            return (
              <AnimatedPressable
                key={tier}
                reduceMotion={reduceMotion}
                style={[
                  styles.tierSummaryPill,
                  {
                    backgroundColor: active ? tierSurf.tintBg : theme.bgSecondary,
                    borderColor: active ? tierSurf.border : theme.outlineVariant,
                  },
                ]}
                onPress={() => {
                  setSelectedTier(active ? 'all' : tier);
                  setIsTrophyRoomExpanded(true);
                }}
              >
                <Text style={{ fontSize: 14 }}>{meta.badgeEmoji}</Text>
                <Text style={{ color: tierSurf.accentText, fontSize: 11, fontWeight: '900' }}>
                  {unlocked}/{total}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 9, fontWeight: '700' }}>
                  +{meta.xp} XP
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>

        <AnimatedPressable
          reduceMotion={reduceMotion}
          style={[
            styles.trophyToggleBtn,
            { backgroundColor: theme.warningContainer, borderColor: theme.warning, marginTop: 12 },
          ]}
          onPress={() => setIsTrophyRoomExpanded(true)}
        >
          <View style={styles.inlineIconRow}>
            <AppIcon name="trophy" size={16} color={theme.onWarningContainer} />
            <Text style={{ color: theme.onWarningContainer, fontSize: 13.5, fontWeight: '900' }}>
              {fmt(pr.expandTrophyRoomBtn, { total: visibleAchievements.length })}
            </Text>
            <Text style={{ color: theme.onWarningContainer, fontSize: 12 }}>▼</Text>
          </View>
        </AnimatedPressable>
      </AnimatedCard>
      )}

      {/* 4. All Ranks Horizontal Snap Carousel */}
      {activeWindow === 'all_ranks' && (
        <AnimatedCard
          index={0}
          reduceMotion={reduceMotion}
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border, paddingHorizontal: 0 },
          ]}
        >
          <View
            style={{
              paddingHorizontal: 15,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 4,
            }}
          >
            <View style={styles.inlineIconRow}>
              <AppIcon name="shield" size={18} color={theme.secondary} />
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                {fmt(pr.allRanksHeader, { count: ranksToShow.length })}
              </Text>
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '700' }}>
              {pr.swipeHint}
            </Text>
          </View>

          <Animated.FlatList
            ref={(ref) => {
              rankFlatListRef.current = ref as unknown as FlatList<RankDef> | null;
            }}
            data={ranksToShow}
            keyExtractor={(item) => item.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={RANK_SNAP_INTERVAL}
            decelerationRate="fast"
            bounces={false}
            contentContainerStyle={{
              paddingHorizontal: RANK_SIDE_SPACER,
              paddingVertical: 10,
            }}
            getItemLayout={(_, index) => ({
              length: RANK_SNAP_INTERVAL,
              offset: RANK_SNAP_INTERVAL * index,
              index,
            })}
            onScroll={Animated.event(
              [{ nativeEvent: { contentOffset: { x: rankScrollX } } }],
              { useNativeDriver: true }
            )}
            scrollEventThrottle={16}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / RANK_SNAP_INTERVAL);
              const clamped = Math.max(0, Math.min(ranksToShow.length - 1, idx));
              if (clamped !== carouselRankIdx) {
                setCarouselRankIdx(clamped);
                triggerSelectionHaptic(db.profile.soundEnabled);
              }
            }}
            renderItem={({ item: r, index }) => {
              const inputRange = [
                (index - 1) * RANK_SNAP_INTERVAL,
                index * RANK_SNAP_INTERVAL,
                (index + 1) * RANK_SNAP_INTERVAL,
              ];
              const scale = reduceMotion
                ? 1
                : rankScrollX.interpolate({
                    inputRange,
                    outputRange: [0.91, 1, 0.91],
                    extrapolate: 'clamp',
                  });
              const opacity = reduceMotion
                ? 1
                : rankScrollX.interpolate({
                    inputRange,
                    outputRange: [0.62, 1, 0.62],
                    extrapolate: 'clamp',
                  });

              const isCurrent = r.id === currentRank.id;
              const isCleared = !isCurrent && levelState.level >= r.min_level;
              const desc = getRankDescriptions(r, lang);
              const levelRangeText = formatRankLevelRange(r, monarchUnlocked);
              const rankSurface = resolveDynamicSurface(r.color, theme);

              return (
                <Animated.View
                  style={{
                    width: RANK_CARD_WIDTH,
                    marginRight: index === ranksToShow.length - 1 ? 0 : RANK_CARD_GAP,
                    transform: [{ scale }],
                    opacity,
                  }}
                >
                  <View
                    style={{
                      borderRadius: 18,
                      borderWidth: isCurrent ? 2 : 1.2,
                      borderColor: isCurrent ? rankSurface.border : theme.border,
                      backgroundColor: isCurrent ? theme.primaryContainer : theme.bgSecondary,
                      padding: 16,
                      gap: 10,
                    }}
                  >
                    {/* Top Status Badge & Emblem */}
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <View
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 22,
                          backgroundColor: rankSurface.bg,
                          borderWidth: 2,
                          borderColor: rankSurface.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <AppIcon
                          name={r.id === 'M' || r.id === 'SS' || r.id === 'S' ? 'crown' : 'shield'}
                          size={20}
                          color={rankSurface.fg}
                        />
                      </View>

                      <View
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 999,
                          backgroundColor: isCurrent
                            ? rankSurface.bg
                            : isCleared
                            ? theme.success
                            : theme.surfaceVariant,
                          borderWidth: 1,
                          borderColor: isCurrent
                            ? rankSurface.border
                            : isCleared
                            ? theme.success
                            : theme.border,
                        }}
                      >
                        <Text
                          style={{
                            color: isCurrent
                              ? rankSurface.fg
                              : isCleared
                              ? theme.onSuccess
                              : theme.textMuted,
                            fontSize: 11,
                            fontWeight: '900',
                          }}
                        >
                          {isCurrent
                            ? pr.rankStatusCurrent
                            : isCleared
                            ? pr.rankStatusCleared
                            : pr.rankStatusLocked}
                        </Text>
                      </View>
                    </View>

                    {/* Part 1: Rank Name, Title & Level/XP Range */}
                    <View>
                      <Text
                        style={{
                          color: isCurrent ? theme.onPrimaryContainer : rankSurface.accentText,
                          fontSize: 22,
                          fontWeight: '900',
                          letterSpacing: 0.5,
                        }}
                      >
                        Rank {r.id} — {r.name}
                      </Text>
                      <Text
                        style={{
                          color: theme.text,
                          fontSize: 14,
                          fontWeight: '800',
                          marginTop: 2,
                        }}
                      >
                        “{isTh ? r.title_th : r.title_en}”
                      </Text>

                      <View
                        style={{
                          flexDirection: 'row',
                          gap: 8,
                          marginTop: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <View
                          style={{
                            paddingHorizontal: 9,
                            paddingVertical: 4,
                            borderRadius: 8,
                            backgroundColor: theme.card,
                            borderWidth: 1,
                            borderColor: theme.border,
                          }}
                        >
                          <Text style={{ color: theme.text, fontSize: 11.5, fontWeight: '800' }}>
                            {levelRangeText}
                          </Text>
                        </View>
                        <View
                          style={{
                            paddingHorizontal: 9,
                            paddingVertical: 4,
                            borderRadius: 8,
                            backgroundColor: theme.card,
                            borderWidth: 1,
                            borderColor: theme.border,
                          }}
                        >
                          <Text
                            style={{
                              color: theme.textSecondary,
                              fontSize: 11.5,
                              fontWeight: '700',
                            }}
                          >
                            {r.min_total_xp.toLocaleString()} XP+
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Part 2: In-Game Meaning */}
                    <View
                      style={{
                        padding: 10,
                        borderRadius: 12,
                        backgroundColor: theme.card,
                        borderWidth: 1,
                        borderColor: theme.border,
                        gap: 3,
                      }}
                    >
                      <Text style={{ color: theme.secondary, fontSize: 11, fontWeight: '900' }}>
                        {pr.rankInGameLore}
                      </Text>
                      <Text
                        style={{
                          color: theme.textSecondary,
                          fontSize: 12,
                          lineHeight: 17,
                        }}
                      >
                        {desc.game}
                      </Text>
                    </View>

                    {/* Part 3: Real-Life Meaning */}
                    <View
                      style={{
                        padding: 10,
                        borderRadius: 12,
                        backgroundColor: theme.card,
                        borderWidth: 1,
                        borderColor: theme.border,
                        gap: 3,
                      }}
                    >
                      <Text style={{ color: theme.success, fontSize: 11, fontWeight: '900' }}>
                        {pr.rankRealLife}
                      </Text>
                      <Text
                        style={{
                          color: theme.textSecondary,
                          fontSize: 12,
                          lineHeight: 17,
                        }}
                      >
                        {desc.real}
                      </Text>
                    </View>
                  </View>
                </Animated.View>
              );
            }}
          />

          {/* Interactive Pagination Dots */}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 8,
              marginTop: 8,
              paddingHorizontal: 15,
            }}
          >
            {ranksToShow.map((r, idx) => {
              const active = idx === carouselRankIdx;
              const dotColor = resolveDynamicSurface(r.color, theme).border;
              return (
                <Pressable
                  key={r.id}
                  onPress={() => {
                    setCarouselRankIdx(idx);
                    triggerSelectionHaptic(db.profile.soundEnabled);
                    rankFlatListRef.current?.scrollToOffset?.({
                      offset: idx * RANK_SNAP_INTERVAL,
                      animated: !reduceMotion,
                    });
                  }}
                  style={{
                    height: 8,
                    width: active ? 24 : 8,
                    borderRadius: 4,
                    backgroundColor: active ? dotColor : theme.outlineVariant,
                  }}
                />
              );
            })}
          </View>
        </AnimatedCard>
      )}

      {/* 4C. Developer Support & Donation (Thailand Only) */}
      {activeWindow === 'support' && (
        <AnimatedCard
          index={4}
          reduceMotion={reduceMotion}
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.success, borderWidth: 1.5 },
          ]}
        >
          <View style={styles.headerRowBetween}>
            <View style={styles.inlineIconRow}>
              <Text style={{ fontSize: 18 }}>💚</Text>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                {pr.supportHeader}
              </Text>
            </View>
            <View
              style={{
                backgroundColor: theme.successContainer,
                borderColor: theme.success,
                borderWidth: 1,
                borderRadius: 6,
                paddingHorizontal: 7,
                paddingVertical: 2,
              }}
            >
              <Text style={{ color: theme.onSuccessContainer, fontSize: 10, fontWeight: '900' }}>
                {pr.thailandOnlyBadge}
              </Text>
            </View>
          </View>

          <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 6, lineHeight: 18 }}>
            {pr.supportDesc}
          </Text>

          <View
            style={{
              backgroundColor: theme.bgSecondary,
              borderColor: theme.success,
              borderWidth: 1,
              borderRadius: 12,
              padding: 12,
              marginTop: 10,
            }}
          >
            <View style={styles.inlineIconRow}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: theme.success }} />
              <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}>
                {pr.bankName}
              </Text>
            </View>
            <Text
              style={{
                color: theme.success,
                fontSize: 20,
                fontWeight: '900',
                letterSpacing: 1.5,
                marginTop: 4,
              }}
            >
              1638680528
            </Text>

            <View style={[styles.inlineIconRow, { marginTop: 6 }]}>
              <AppIcon name="user" size={13} color={theme.textSecondary} />
              <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                {pr.accountNameLabel}
              </Text>
              <Text style={{ color: theme.text, fontSize: 13, fontWeight: '900' }}>
                {pr.accountHolderName}
              </Text>
            </View>

            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: theme.success,
                  borderColor: theme.outline,
                  marginTop: 10,
                  alignItems: 'center',
                },
              ]}
              onPress={() => {
                copyToClipboard('1638680528');
                setCopiedDonation(true);
                setTimeout(() => setCopiedDonation(false), 3000);
              }}
            >
              <View style={styles.inlineIconRow}>
                <AppIcon name="edit" size={14} color={theme.onSuccess} />
                <Text style={{ color: theme.onSuccess, fontWeight: '900', fontSize: 12 }}>
                  {copiedDonation ? pr.copiedAccountBtn : pr.copyAccountBtn}
                </Text>
              </View>
            </AnimatedPressable>
          </View>
        </AnimatedCard>
      )}

      {/* 6. Health Disclaimer & Open-Source Credits */}
      {activeWindow === 'more' && (
        <AnimatedCard
          index={0}
          reduceMotion={reduceMotion}
          style={[
            styles.card,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
              overflow: 'hidden',
              padding: 14,
            },
          ]}
        >
          <View style={styles.headerRowBetween}>
            <View style={[styles.inlineIconRow, { flexShrink: 1, marginRight: 8 }]}>
              <AppIcon name="brain" size={18} color={theme.secondary} />
              <Text style={[styles.cardTitle, { color: theme.text, flexShrink: 1 }]}>
                {pr.moreHeader}
              </Text>
            </View>
            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.chip,
                {
                  backgroundColor: theme.primaryContainer,
                  borderColor: theme.outline,
                  paddingVertical: 4,
                  flexShrink: 0,
                },
              ]}
              onPress={() => recordAppEvent('event:credits_viewed', 1)}
            >
              <Text style={{ color: theme.onPrimaryContainer, fontSize: 11, fontWeight: '800' }}>
                {Number(achievementMetrics['event:credits_viewed'] ?? 0) >= 1
                  ? pr.acknowledgedBtn
                  : pr.acknowledgeBtn}
              </Text>
            </AnimatedPressable>
          </View>
          <Text
            style={{
              color: theme.textSecondary,
              fontSize: 12,
              marginTop: 8,
              lineHeight: 18,
              flexShrink: 1,
              flexWrap: 'wrap',
            }}
          >
            {pr.disclaimerBody}
          </Text>
          <View
            style={{
              marginTop: 12,
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: theme.outlineVariant,
            }}
          >
            <Text
              style={{
                color: theme.textMuted,
                fontSize: 11,
                lineHeight: 16,
                flexShrink: 1,
                flexWrap: 'wrap',
              }}
            >
              {`Awakened v${APP_VERSION} · Open-Source Licenses: React Native & Expo (MIT), AsyncStorage & SQLite (MIT), React Native SVG (MIT), Vector Icons (FreeIcons.io), Nutrition Data: USDA FoodData Central (CC0), Open Food Facts (ODbL), INMU Thai FCD Reference.`}
            </Text>
          </View>
        </AnimatedCard>
      )}

      </ScrollView>
      )}

      {/* Profile Avatar Selection Modal */}
      <Modal
        visible={avatarModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAvatarModalOpen(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <View style={styles.headerRowBetween}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                {pr.avatarModalTitle}
              </Text>
              <Pressable onPress={() => setAvatarModalOpen(false)}>
                <Text style={{ color: theme.textMuted, fontSize: 16 }}>✕</Text>
              </Pressable>
            </View>

            {/* Custom Photo Option from Gallery */}
            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.primaryBtn,
                { backgroundColor: theme.primary, borderColor: theme.outline, marginTop: 14, alignItems: 'center' },
              ]}
              onPress={async () => {
                const uri = await pickProfileImage();
                if (uri) {
                  updateProfile({ avatarUri: uri });
                  setAvatarModalOpen(false);
                }
              }}
            >
              <View style={styles.inlineIconRow}>
                <AppIcon name="edit" size={15} color={theme.onPrimary} />
                <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 13 }}>
                  {pr.chooseFromGalleryBtn}
                </Text>
              </View>
            </AnimatedPressable>

            {/* Remove Avatar Button */}
            {Boolean(db.profile.avatarUri) && (
              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: theme.errorContainer,
                    borderColor: theme.danger,
                    borderWidth: 1.5,
                    marginTop: 10,
                    alignItems: 'center',
                  },
                ]}
                onPress={() => {
                  updateProfile({ avatarUri: null });
                  setAvatarModalOpen(false);
                }}
              >
                <Text style={{ color: theme.onErrorContainer, fontWeight: '800', fontSize: 12 }}>
                  {pr.removeAvatarBtn}
                </Text>
              </AnimatedPressable>
            )}

            <Pressable
              style={{ marginTop: 14, alignItems: 'center', padding: 8 }}
              onPress={() => setAvatarModalOpen(false)}
            >
              <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                {strings.common.cancel}
              </Text>
            </Pressable>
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

    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: 16,
    paddingBottom: 100,
    gap: 14,
  },
  inlineIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerRowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  profileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  card: {
    borderRadius: radius.card,
    borderWidth: stroke,
    padding: 15,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  playerTitle: {
    fontSize: 20,
    fontWeight: '900',
    marginTop: 6,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  subBox: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.input,
    borderWidth: stroke,
    fontSize: 13.5,
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: radius.chip,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  primaryBtnText: {
    fontWeight: '900',
    fontSize: 13,
    textAlign: 'center',
  },
  questItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
    gap: 8,
  },
  tierSummaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tierSummaryPill: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
  },
  titleMasteryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  nearItemRow: {
    marginBottom: 10,
  },
  categoryScrollRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  tierMiniPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeGridRow: {
    gap: 10,
    marginBottom: 10,
  },
  badgeTile: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  badgeIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 6,
  },
  avatarActionBtn: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trophyToggleBtn: {
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  togglePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  timeChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
  },
  menuListContainer: {
    gap: 10,
    marginTop: 4,
    marginBottom: 20,
  },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: radius.card,
    borderWidth: stroke,
    gap: 12,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  menuIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  menuSubtitle: {
    fontSize: 12,
    marginTop: 3,
  },
  menuBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    marginLeft: 6,
  },
  menuBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  menuChevron: {
    paddingLeft: 4,
  },
  subWindowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  subWindowTitle: {
    fontSize: 15,
    fontWeight: '900',
    marginLeft: 6,
  },
});
