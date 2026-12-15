import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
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
  getDeviceRegion,
  pickProfileImage,
  requestPinShortcut,
  requestPinWidget,
} from '../../services/nativeBridge';
import {
  PermissionDiagnostics,
  findAlarmReminderConflicts,
  scheduler,
} from '../../services/scheduler';
import xpConfigJson from '../../../assets/config/xp_config.json';
import {
  AppTheme,
  CUSTOM_ACCENT_PRESETS,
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
import { t } from '../../l10n/translations';
import {
  AchievementCategory,
  AchievementDef,
  AchievementTier,
  RankDef,
} from '../../core/engine/types';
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
import { resolveInactivitySettings } from '../../core/engine/penaltyEngine';
import {
  generatePinSalt,
  generateRecoveryCode,
  hashPin,
  isAppLockEnabled,
  verifyPin,
} from '../../core/utils/pinSecurity';
import { BankPinDots, BankPinPad } from '../components/AppLockScreen';
import { RankBadge, ScreenHeader, XpBar } from '../components/SystemSharedComponents';
import { AppIcon } from '../components/AppIcons';
import {
  AnimatedCard,
  AnimatedPressable,
  AnimatedProgressBar,
} from '../components/AnimatedComponents';

export const ProfileScreen: React.FC<{ theme: AppTheme }> = ({ theme }) => {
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
    inactivityStatus,
    todayMetrics,
    streakState,
    setVacationMode,
    addPersonalQuest,
    completePersonalQuest,
    deletePersonalQuest,
    updateProfile,
    updateOnboardingDraft,
    reopenOnboarding,
    recordAppEvent,
    exportBackupJson,
    importBackupJson,
    deleteCategoryData,
    resetAllData,
  } = useAwakened();

  const lang = db.profile.language;
  const strings = t(lang);
  const isTh = lang === 'th';
  const reduceMotion = db.profile.reduceEffects;

  const [nameInput, setNameInput] = useState(db.profile.displayName);
  const [newQuestTitle, setNewQuestTitle] = useState('');
  const [newQuestReward, setNewQuestReward] = useState<10 | 25 | 50>(25);
  const [backupJsonBox, setBackupJsonBox] = useState('');
  const [backupStatusMsg, setBackupStatusMsg] = useState<string | null>(null);
  const [resetConfirmStep, setResetConfirmStep] = useState<0 | 1>(0);

  // Trophy Room collapsed state
  const [isTrophyRoomExpanded, setIsTrophyRoomExpanded] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [copiedDonation, setCopiedDonation] = useState(false);
  const [shortcutFeedback, setShortcutFeedback] = useState<string | null>(null);
  const [widgetFeedback, setWidgetFeedback] = useState<string | null>(null);
  const [permDiag, setPermDiag] = useState<PermissionDiagnostics>({
    notificationsGranted: false,
    exactAlarmGranted: true,
    fullScreenIntentGranted: true,
    ignoringBatteryOptimizations: true,
    androidApiLevel: 0,
  });
  const [scheduleFeedback, setScheduleFeedback] = useState<string | null>(null);
  const alarmTestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notifGranted = permDiag.notificationsGranted;

  // Sub-Window Navigation for Profile
  type ProfileWindow =
    | 'personal_quests'
    | 'trophies'
    | 'all_ranks'
    | 'support'
    | 'settings'
    | 'more';
  const [activeWindow, setActiveWindow] = useState<ProfileWindow | null>(null);

  // Hardware back press handler on Android to return from sub-window to profile menu
  useEffect(() => {
    if (!activeWindow) return;
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      setActiveWindow(null);
      return true;
    });
    return () => backHandler.remove();
  }, [activeWindow]);

  type SettingsSubTab = 'privacy' | 'personal_data' | 'notifications' | 'widgets';
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('notifications');

  // Custom Alarm Time Modal (Mobile Phone Style)
  const [customAlarmModalOpen, setCustomAlarmModalOpen] = useState(false);
  const [customAlarmHours, setCustomAlarmHours] = useState('07');
  const [customAlarmMinutes, setCustomAlarmMinutes] = useState('00');
  const [alarmTimeTab, setAlarmTimeTab] = useState<'hour' | 'minute'>('hour');
  const [alarmRepeatDays, setAlarmRepeatDays] = useState<number[]>(db.profile.alarm?.days ?? [1, 2, 3, 4, 5, 6, 7]);
  const [isAlarmTesting, setIsAlarmTesting] = useState(false);

  // App Lock Modal
  const [appLockModalOpen, setAppLockModalOpen] = useState(false);
  const [appLockInputPin, setAppLockInputPin] = useState('');
  const [appLockConfirmPin, setAppLockConfirmPin] = useState('');
  const [appLockPinLenChoice, setAppLockPinLenChoice] = useState<4 | 6>(
    db.profile.appLockPinLength ?? 4
  );
  const [appLockBiometricOpt, setAppLockBiometricOpt] = useState(true);
  const [appLockStep, setAppLockStep] = useState<
    'enter_pin' | 'confirm_pin' | 'show_recovery' | 'manage'
  >('enter_pin');
  const [generatedRecoveryCode, setGeneratedRecoveryCode] = useState<string | null>(null);
  const [copiedRecoveryCode, setCopiedRecoveryCode] = useState(false);
  const [appLockError, setAppLockError] = useState<string | null>(null);
  const [appLockSuccessMsg, setAppLockSuccessMsg] = useState<string | null>(null);
  const [verifyCurrentPin, setVerifyCurrentPin] = useState('');
  const [pinVerified, setPinVerified] = useState(false);

  const adjustAlarmTime = (deltaHours: number, deltaMinutes: number) => {
    const current = db.profile.alarm?.time ?? '07:00';
    const [h, m] = current.split(':').map(Number);
    const totalMin = (((h * 60 + m + deltaHours * 60 + deltaMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
    const newH = String(Math.floor(totalMin / 60)).padStart(2, '0');
    const newM = String(totalMin % 60).padStart(2, '0');
    const newTimeStr = `${newH}:${newM}`;
    updateProfile({
      alarm: {
        ...(db.profile.alarm ?? { days: [] }),
        enabled: true,
        time: newTimeStr,
      },
    });
  };

  const toggleAlarmSoundPreview = (play: boolean) => {
    if (alarmTestTimerRef.current) {
      clearTimeout(alarmTestTimerRef.current);
      alarmTestTimerRef.current = null;
    }
    setIsAlarmTesting(play);
    scheduler.testAlarmSound(play);
    if (play) {
      alarmTestTimerRef.current = setTimeout(() => {
        alarmTestTimerRef.current = null;
        setIsAlarmTesting(false);
        scheduler.testAlarmSound(false);
      }, 15_000);
    }
  };

  const latestProfileRef = useRef(db.profile);
  latestProfileRef.current = db.profile;
  const lastPermKeyRef = useRef<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const refreshPermissions = async () => {
      const diag = await scheduler.getPermissions();
      if (!mounted) return;
      setPermDiag(diag);
      const permKey = `${diag.notificationsGranted}:${diag.exactAlarmGranted}:${diag.fullScreenIntentGranted}`;
      if (lastPermKeyRef.current !== null && lastPermKeyRef.current !== permKey) {
        void scheduler.syncAll(latestProfileRef.current, { force: true });
      }
      lastPermKeyRef.current = permKey;
    };
    void refreshPermissions();
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshPermissions();
      }
    });
    return () => {
      mounted = false;
      sub.remove();
      if (alarmTestTimerRef.current) {
        clearTimeout(alarmTestTimerRef.current);
        alarmTestTimerRef.current = null;
      }
      scheduler.testAlarmSound(false);
    };
  }, []);

  const alarmReminderConflicts = useMemo(
    () => findAlarmReminderConflicts(db.profile),
    [db.profile.alarm, db.profile.notifications]
  );

  const handleToggleReminderSlot = async (
    slot: 'morningReminderEnabled' | 'noonReminderEnabled' | 'eveningReminderEnabled'
  ) => {
    const current = db.profile.notifications ?? {
      enabled: false,
      permissionAsked: false,
      morningReminderEnabled: true,
      morningReminderTime: '08:00',
      noonReminderEnabled: true,
      noonReminderTime: '12:00',
      eveningReminderEnabled: true,
      eveningReminderTime: '20:00',
    };
    const isCurrentlyActive = Boolean(
      current.enabled &&
        (slot === 'noonReminderEnabled'
          ? current.noonReminderEnabled !== false
          : current[slot])
    );

    if (!isCurrentlyActive) {
      let granted = permDiag.notificationsGranted;
      if (!granted) {
        granted = await scheduler.requestNotificationPermission();
        const diag = await scheduler.getPermissions();
        setPermDiag(diag);
        granted = diag.notificationsGranted || granted;
      }
      if (!granted) {
        setScheduleFeedback(
          isTh
            ? 'ยังไม่ได้รับสิทธิ์แจ้งเตือน กรุณากด "เปิดตั้งค่าการแจ้งเตือน" เพื่อให้ระบบเตือนเควสได้'
            : 'Notification permission is denied. Tap "Open Notification Settings" to enable reminders.'
        );
        return;
      }
      setScheduleFeedback(null);
      updateProfile({
        notifications: {
          ...current,
          enabled: true,
          permissionAsked: true,
          [slot]: true,
        },
      });
    } else {
      setScheduleFeedback(null);
      const nextNotifs = {
        ...current,
        [slot]: false,
      };
      const anyLeft = Boolean(
        nextNotifs.morningReminderEnabled ||
          nextNotifs.noonReminderEnabled !== false ||
          nextNotifs.eveningReminderEnabled
      );
      updateProfile({
        notifications: {
          ...nextNotifs,
          enabled: anyLeft,
        },
      });
    }
  };

  const handleToggleAlarmEnabled = async () => {
    const current = db.profile.alarm ?? {
      enabled: false,
      time: '07:00',
      days: [1, 2, 3, 4, 5, 6, 7],
    };
    const nextEnabled = !current.enabled;
    if (nextEnabled) {
      let diag = await scheduler.getPermissions();
      if (!diag.notificationsGranted) {
        await scheduler.requestNotificationPermission();
        diag = await scheduler.getPermissions();
      }
      setPermDiag(diag);
      if (!diag.exactAlarmGranted) {
        setScheduleFeedback(
          isTh
            ? 'เปิดนาฬิกาปลุกแล้ว แต่ยังไม่ได้สิทธิ์ "ตั้งเวลาแม่นยำ (Exact Alarm)" — แตะปุ่มตั้งค่าด้านบนเพื่อให้ปลุกตรงเวลาแม้เครื่องพักหน้าจอ'
            : 'Alarm enabled, but Exact Alarm permission is off. Tap the settings button above so it rings on time in Doze mode.'
        );
      } else if (!diag.notificationsGranted) {
        setScheduleFeedback(
          isTh
            ? 'เปิดนาฬิกาปลุกแล้ว แต่สิทธิ์แจ้งเตือนยังปิดอยู่ — กรุณาอนุญาตการแจ้งเตือนเพื่อให้หน้าปลุกแสดงบนหน้าจอล็อกได้สมบูรณ์'
            : 'Alarm enabled, but notifications are blocked. Allow notifications so the lockscreen alarm UI displays reliably.'
        );
      } else {
        setScheduleFeedback(null);
      }
    } else {
      setScheduleFeedback(null);
    }
    updateProfile({
      alarm: {
        ...current,
        enabled: nextEnabled,
      },
    });
  };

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

  const inactivityCfg = resolveInactivitySettings(db.profile.inactivitySettings);
  const lockEnabled = isAppLockEnabled(db.profile);
  const allCategories = ACHIEVEMENT_CATEGORIES;
  const unlockedSet = new Set(db.achievementsUnlocked.map((u) => u.achievementId));
  const unlockedAtMap = new Map(
    db.achievementsUnlocked.map((u) => [u.achievementId, u.unlockedAt])
  );
  const donePersonalToday = new Set(db.personalQuestDoneByDay[todayKey] ?? []);

  const catalog = getAchievementCatalog();
  const visibleAchievements = catalog.filter((ach) =>
    isAchievementVisibleForUser(
      ach,
      db.onboarding.ageBand,
      db.onboarding.safetyFlags
    )
  );
  const categoryTitlesProgress = getCategoryTitleProgress(
    unlockedSet,
    db.onboarding.ageBand,
    db.onboarding.safetyFlags,
    [],
    catalog
  );
  const nearCompletionAchievements = getNearCompletionAchievements(
    achievementMetrics,
    unlockedSet,
    db.onboarding.ageBand,
    db.onboarding.safetyFlags,
    catalog,
    3
  );

  // Visible unlocked count
  const visibleUnlockedCount = visibleAchievements.filter((a) =>
    unlockedSet.has(a.id)
  ).length;
  const overallAchPct =
    visibleAchievements.length > 0
      ? Math.round((visibleUnlockedCount / visibleAchievements.length) * 100)
      : 0;

  // Tier breakdown counts
  const tierCounts = (['bronze', 'silver', 'gold', 'legend'] as const).map((tier) => {
    const totalInTier = visibleAchievements.filter((a) => a.tier === tier).length;
    const unlockedInTier = visibleAchievements.filter(
      (a) => a.tier === tier && unlockedSet.has(a.id)
    ).length;
    return {
      tier,
      meta: TIER_METADATA[tier],
      unlocked: unlockedInTier,
      total: totalInTier,
    };
  });

  // Filtered achievements for Trophy Room
  const filteredAchievements = visibleAchievements.filter((ach) => {
    if (selectedCategory !== 'all' && ach.category !== selectedCategory) return false;
    if (selectedTier !== 'all' && ach.tier !== selectedTier) return false;
    const isUnlocked = unlockedSet.has(ach.id);
    if (statusFilter === 'unlocked' && !isUnlocked) return false;
    if (statusFilter === 'locked' && isUnlocked) return false;
    if (searchAchievement.trim()) {
      const q = searchAchievement.trim().toLowerCase();
      if (ach.hidden && !isUnlocked) {
        return '???'.includes(q) || String(ach.category).toLowerCase().includes(q);
      }
      const title = getAchievementDisplayTitle(ach, lang, db.onboarding.bosses).toLowerCase();
      const desc = (ach.description ?? '').toLowerCase();
      return title.includes(q) || desc.includes(q) || ach.id.toLowerCase().includes(q);
    }
    return true;
  });

  // Equipped Category Title & Featured Badges
  const equippedTitleDef = ACHIEVEMENT_CATEGORIES.find(
    (ct) => ct.id === db.profile.selectedTitleId
  );
  const featuredIds = db.profile.featuredBadgeIds ?? [];
  const featuredBadges = featuredIds
    .map((id) => visibleAchievements.find((a) => a.id === id))
    .filter((a): a is AchievementDef => Boolean(a));

  const toggleFeaturedBadge = (achId: string) => {
    const current = db.profile.featuredBadgeIds ?? [];
    if (current.includes(achId)) {
      updateProfile({ featuredBadgeIds: current.filter((id) => id !== achId) });
    } else if (current.length < 3) {
      updateProfile({ featuredBadgeIds: [...current, achId] });
    } else {
      updateProfile({ featuredBadgeIds: [...current.slice(1), achId] });
    }
  };

  // Collectible Weekly Ink Cards (Section 4.4 — stored in Me as a collection book)
  const weeklyCollectibleCards: WeeklyCollectibleCardData[] = useMemo(
    () => [
      {
        id: 'wk_hydration',
        weekLabel: 'CARD #01',
        titleTh: 'ผู้พิทักษ์หยดน้ำ',
        titleEn: 'Keeper of the Ink Drop',
        captionTh: `ดื่มน้ำวันนี้ ${todayMetrics.water_ml.toLocaleString()} ml เติมความสดชื่น`,
        captionEn: `${todayMetrics.water_ml.toLocaleString()} ml logged — steady hydration`,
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
        titleTh: 'พักก็คือแผนอย่างหนึ่ง',
        titleEn: 'Rest Is Part of the Plan',
        captionTh: 'รู้จักพักในวันที่ร่างกายต้องการ',
        captionEn: 'Honoring recovery days without guilt',
        badgeText: 'REST ✦',
        mood: 'sleep',
        seed: 2,
        unlocked: true,
      },
      {
        id: 'wk_focus',
        weekLabel: 'CARD #03',
        titleTh: 'นักรบสมาธิเงียบ',
        titleEn: 'Silent Focus Weaver',
        captionTh: `สะสมเวลาโฟกัส ${todayMetrics.weekly_focus_min} นาทีในสัปดาห์นี้`,
        captionEn: `${todayMetrics.weekly_focus_min} focus minutes this week`,
        badgeText: 'INT ✦',
        mood: 'calm',
        seed: 3,
        unlocked: todayMetrics.weekly_focus_min > 0 || db.journals.length > 0,
      },
      {
        id: 'wk_consistency',
        weekLabel: 'CARD #04',
        titleTh: 'ก้าวเล็ก ๆ ที่ไม่หยุดเดิน',
        titleEn: 'Unbroken Small Steps',
        captionTh: `ต่อเนื่อง ${streakState.currentStreak} วัน · ทำตามจังหวะตัวเอง`,
        captionEn: `${streakState.currentStreak}-day rhythm at your own pace`,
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
      title: isTh ? 'ภารกิจส่วนตัว' : 'Personal Quests',
      subtitle: isTh
        ? 'เควสต์ที่กำหนดเอง และ เควสต์ประจำสัปดาห์ (Max 50 XP/วัน)'
        : 'Custom quests & weekly milestone tracker',
      icon: 'quest',
      iconColor: theme.secondary,
      badgeText: `${db.personalQuestTemplates.length} ${isTh ? 'เควสต์' : 'quests'}`,
    },
    {
      id: 'trophies',
      title: isTh ? 'ห้องถ้วยรางวัล' : 'Trophy Room',
      subtitle: isTh
        ? `${visibleUnlockedCount} / ${visibleAchievements.length} ถ้วยรางวัล (${overallAchPct}%)`
        : `${visibleUnlockedCount} / ${visibleAchievements.length} Trophies (${overallAchPct}%)`,
      icon: 'trophy',
      iconColor: theme.warning,
      badgeText: `${overallAchPct}%`,
    },
    {
      id: 'all_ranks',
      title: 'All Rank',
      subtitle: isTh
        ? `ทำเนียบแรงค์ทั้งหมด ${ranksToShow.length} ระดับ (เลื่อนการ์ดซ้าย-ขวา)`
        : `All ${ranksToShow.length} Hunter Ranks (Horizontal Carousel)`,
      icon: 'shield',
      iconColor: resolveDynamicSurface(currentRank.color, theme).accentText,
      badgeText: currentRank.id === 'M' ? 'Rank M' : `${ranksToShow.length} Ranks`,
    },
    {
      id: 'support',
      title: isTh ? 'สนับสนุนผู้พัฒนา' : 'Support Developer',
      subtitle: isTh
        ? 'ร่วมสนับสนุนนักพัฒนาชาวไทย (พร้อมเพย์ / QR Code)'
        : 'Support Thai solo developer (PromptPay / QR)',
      icon: 'heart',
      iconColor: theme.success,
      badgeText: 'Donation',
    },
    {
      id: 'settings',
      title: isTh ? 'การตั้งค่า' : 'Settings',
      subtitle: isTh
        ? 'ความเป็นส่วนตัว · กฎหัก EXP · ข้อมูลส่วนตัว · การแจ้งเตือน · วิดเจ็ต'
        : 'Privacy · EXP Penalty · Personal Data · Notifications · Widgets',
      icon: 'settings',
      iconColor: theme.secondary,
      badgeText: 'Config',
    },
    {
      id: 'more',
      title: isTh ? 'เพิ่มเติม' : 'More',
      subtitle: isTh
        ? 'ข้อจำกัดความรับผิดชอบ และ ข้อมูลแอป v0.10.8'
        : 'Health Disclaimer & Open Source (v0.10.8)',
      icon: 'brain',
      iconColor: theme.textSecondary,
      badgeText: 'v0.10.8',
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      {/* Sub-Window Header Bar with Mathematically Centered Title (Section 5) */}
      {activeWindow !== null && (
        <ScreenHeader
          title={menuItems.find((m) => m.id === activeWindow)?.title ?? ''}
          onBack={() => setActiveWindow(null)}
          backLabel={isTh ? 'ย้อนกลับ' : 'Back'}
          theme={theme}
          reduceMotion={reduceMotion}
        />
      )}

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
        {/* Top Ink Header with DripEdge & Mascot Companion */}
        <View style={{ backgroundColor: theme.headerSurface, paddingHorizontal: 15, paddingTop: 12, paddingBottom: 8 }}>
          <View style={styles.headerRowBetween}>
            <Text style={{ color: theme.headerAccent, fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }}>
              {isTh ? '✦ บัตรประจำตัวผู้ตื่นรู้ (ME)' : '✦ AWAKENED HUNTER CARD'}
            </Text>
            <Text style={{ color: theme.onHeaderSurface, fontSize: 11, fontWeight: '800' }}>
              Lv.{levelState.level} · Rank {currentRank.id}
            </Text>
          </View>
        </View>
        <DripEdge color={theme.headerSurface} bgColor={theme.card} height={18} seed={42} />

        <View style={{ paddingHorizontal: 15, paddingTop: 8 }}>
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
            accessibilityLabel="Change Profile Avatar"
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
            <RankBadge rank={currentRank} lang={lang} size="md" reduceMotion={reduceMotion} />
            <Text style={[styles.playerTitle, { color: theme.text }]}>
              {db.profile.displayName}
            </Text>
            {equippedTitleDef && (
              <View style={[styles.inlineIconRow, { marginTop: 4 }]}>
                <AppIcon name="crown" size={13} color={theme.warning} />
                <Text style={{ color: theme.warning, fontSize: 12, fontWeight: '900' }}>
                  « {isTh ? equippedTitleDef.title_th : equippedTitleDef.title_en} »
                </Text>
              </View>
            )}
          </View>
          <AwakenMascot
            rankId={currentRank.id}
            mood={db.profile.restModeToday === todayKey ? 'sleep' : 'proud'}
            size={64}
            reduceMotion={reduceMotion}
          />
        </View>

        {/* Profile Avatar Actions */}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.avatarActionBtn,
              { backgroundColor: theme.bgSecondary, borderColor: theme.border },
            ]}
            onPress={() => setAvatarModalOpen(true)}
          >
            <View style={styles.inlineIconRow}>
              <AppIcon name="edit" size={13} color={theme.secondary} />
              <Text style={{ color: theme.secondary, fontSize: 11, fontWeight: '800' }}>
                {isTh ? 'เปลี่ยนรูปโปรไฟล์' : 'Change Avatar'}
              </Text>
            </View>
          </AnimatedPressable>

          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.avatarActionBtn,
              { backgroundColor: theme.bgSecondary, borderColor: theme.border },
            ]}
            onPress={async () => {
              const success = await requestPinShortcut(
                db.profile.displayName,
                db.profile.avatarUri ?? null
              );
              setShortcutFeedback(
                success
                  ? isTh
                    ? '✓ สร้างไอคอนแอปโปรไฟล์บนหน้าจอหลักแล้ว'
                    : '✓ Pinned profile icon to home screen'
                  : isTh
                  ? 'อุปกรณ์นี้ไม่รองรับการปักหมุดไอคอนอัตโนมัติ'
                  : 'Pinning shortcut not supported on this launcher'
              );
              setTimeout(() => setShortcutFeedback(null), 3500);
            }}
          >
            <View style={styles.inlineIconRow}>
              <AppIcon name="bolt" size={13} color={theme.warning} />
              <Text style={{ color: theme.warning, fontSize: 11, fontWeight: '800' }}>
                {isTh ? 'ตั้งเป็นไอคอนแอปหน้าจอ' : 'Pin App Icon'}
              </Text>
            </View>
          </AnimatedPressable>
        </View>

        {shortcutFeedback && (
          <Text style={{ color: theme.success, fontSize: 11, fontWeight: '700', marginTop: 6 }}>
            {shortcutFeedback}
          </Text>
        )}

        {/* Featured Badges Showcase (up to 3 pinned badges) */}
        {featuredBadges.length > 0 && (
          <View style={[styles.chipRow, { marginTop: 10 }]}>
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
                  {isTh ? 'คำสัตย์ปฏิญาณของฉัน' : 'My Hunter Vow'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  recordAppEvent('event:vow_reviewed', 1);
                  setVowReviewedBanner(true);
                }}
              >
                <Text style={{ color: theme.accent, fontSize: 11, fontWeight: '900' }}>
                  {vowReviewedBanner
                    ? isTh
                      ? '✓ ทบทวนคำสัตย์แล้ว'
                      : '✓ Vow Reviewed'
                    : isTh
                    ? 'ทบทวนคำสัตย์'
                    : 'Review Vow'}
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

        <XpBar
          levelState={levelState}
          theme={theme}
          dailyRepeatableXp={dailyRepeatableXpToday}
          lang={lang}
          reduceMotion={reduceMotion}
        />

        {nextRank ? (
          <View style={[styles.inlineIconRow, { marginTop: 10 }]}>
            <AppIcon name="quest" size={14} color={theme.secondary} />
            <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
              {`${strings.profile.rankProgress}: Rank ${nextRank.id} – ${nextRank.name} (Lv. ${nextRank.min_level} / ${nextRank.min_total_xp.toLocaleString()} XP)`}
            </Text>
          </View>
        ) : (
          <View style={[styles.inlineIconRow, { marginTop: 10 }]}>
            <AppIcon name="crown" size={14} color={theme.secondary} />
            <Text style={{ color: theme.secondary, fontSize: 12, fontWeight: '800' }}>
              {`MAX RANK · ${currentRank.id} – ${currentRank.name}`}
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
                {strings.profile.monarchTrials}:
              </Text>
            </View>
            <Text style={{ color: theme.textSecondary, fontSize: 11, marginTop: 4 }}>
              • Level 221+: {levelState.level}/221 {monarchEligibility.levelMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              • Active Days 365+: {monarchEligibility.currentActiveDays}/
              {monarchEligibility.requiredActiveDays} {monarchEligibility.activeDaysMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              • Badge Categories 5+: {monarchEligibility.currentBadgeCategories}/
              {monarchEligibility.requiredBadgeCategories}{' '}
              {monarchEligibility.badgeCategoriesMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              • {isTh ? 'ถ้วยทองแดงทั้งหมด' : 'All Bronze Trophies'}: {monarchEligibility.bronzeCount}/
              {monarchEligibility.totalBronze} {monarchEligibility.bronzeMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              • {isTh ? 'ถ้วยเงินทั้งหมด' : 'All Silver Trophies'}: {monarchEligibility.silverCount}/
              {monarchEligibility.totalSilver} {monarchEligibility.silverMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              • {isTh ? 'ถ้วยทองครึ่งหนึ่งจากทั้งหมด (50%)' : 'Half of Gold Trophies (50%)'}: {monarchEligibility.goldCount}/
              {monarchEligibility.requiredGold} {monarchEligibility.goldMet ? '✓' : ''}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
              • {isTh ? 'ถ้วยเพชร 10 อัน' : '10 Diamond Trophies'}: {monarchEligibility.diamondCount}/
              {monarchEligibility.requiredDiamond} {monarchEligibility.diamondMet ? '✓' : ''}
            </Text>
          </View>
        )}
        </View>
      </AnimatedCard>

      {/* Collectible Weekly Ink Card Book (Section 4.4 — สมุดสะสมการ์ดประจำสัปดาห์ในหน้า Me) */}
      <WeeklyInkCardShowcase
        cards={weeklyCollectibleCards}
        rankId={currentRank.id}
        level={levelState.level}
        isTh={isTh}
        theme={theme}
      />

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
            {strings.profile.personalQuests} (Max 50 XP/{isTh ? 'วัน' : 'day'})
          </Text>
        </View>
        <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 4, marginBottom: 10 }}>
          {isTh
            ? 'สร้างภารกิจที่เข้ากับชีวิตของคุณเอง เช่น อ่านหนังสือ 20 นาที หรือฝึกภาษา'
            : 'Create custom quests tailored to your life.'}
        </Text>

        <View style={styles.inlineRow}>
          <TextInput
            value={newQuestTitle}
            onChangeText={setNewQuestTitle}
            placeholder={isTh ? 'ชื่อภารกิจส่วนตัว...' : 'New personal quest...'}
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
              + {isTh ? 'เพิ่มเควสต์' : 'Add Quest'}
            </Text>
          </AnimatedPressable>
        </View>

        {db.personalQuestTemplates.map((pq) => {
          const done = donePersonalToday.has(pq.id);
          return (
            <View
              key={pq.id}
              style={[
                styles.questItem,
                { backgroundColor: theme.bgSecondary, borderColor: done ? theme.success : theme.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
                  {isTh ? pq.title_th : pq.title_en}
                </Text>
                <Text style={{ color: theme.secondary, fontSize: 11, fontWeight: '700' }}>
                  +{pq.reward_xp} XP
                </Text>
              </View>
              {!done ? (
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.primaryBtn, { backgroundColor: theme.success, borderColor: theme.outline }]}
                  onPress={() => completePersonalQuest(pq.id)}
                >
                  <Text style={[styles.primaryBtnText, { color: theme.onSuccess }]}>
                    {isTh ? 'ทำสำเร็จ' : 'Complete'}
                  </Text>
                </AnimatedPressable>
              ) : (
                <View style={styles.inlineIconRow}>
                  <AppIcon name="check" size={14} color={theme.success} />
                  <Text style={{ color: theme.success, fontWeight: '800', fontSize: 12 }}>
                    {isTh ? 'สำเร็จวันนี้แล้ว' : 'Done Today'}
                  </Text>
                </View>
              )}
              <Pressable onPress={() => deletePersonalQuest(pq.id)} style={{ padding: 6 }}>
                <AppIcon name="trash" size={14} color={theme.textMuted} />
              </Pressable>
            </View>
          );
        })}

        {/* Weekly & Milestone Quests Summary */}
        <View style={[styles.inlineIconRow, { marginTop: 14, marginBottom: 8 }]}>
          <AppIcon name="calendar" size={16} color={theme.secondary} />
          <Text style={[styles.cardTitle, { color: theme.text }]}>
            Weekly & Milestone Quests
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
              {mq.status === 'completed' ? 'DONE' : 'IN PROGRESS'}
            </Text>
          </View>
        ))}
      </AnimatedCard>
      )}

      {/* 3. Trophy Room — ห้องถ้วยรางวัล (199 Achievements, Section 5 & 7) */}
      {activeWindow === 'trophies' && (
      <AnimatedCard
        index={2}
        reduceMotion={reduceMotion}
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
      >
        {/* Header & Overall Progress */}
        <View style={styles.headerRowBetween}>
          <View style={styles.inlineIconRow}>
            <AppIcon name="trophy" size={18} color={theme.warning} />
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              {isTh ? 'ห้องถ้วยรางวัล (Trophy Room)' : 'Trophy Room'}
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

        {/* Tier Breakdown Summary (Bronze / Silver / Gold / Legend) */}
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

        {/* Toggle Expand / Collapse Trophy Room */}
        {!isTrophyRoomExpanded ? (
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
              <Text style={{ color: theme.onWarningContainer, fontSize: 13, fontWeight: '900' }}>
                {isTh
                  ? '🏆 เปิดดูห้องถ้วยรางวัลทั้งหมด 199 รายการ (แตะเพื่อขยาย)'
                  : '🏆 Expand Trophy Room (199 Achievements)'}
              </Text>
              <Text style={{ color: theme.onWarningContainer, fontSize: 12 }}>▼</Text>
            </View>
          </AnimatedPressable>
        ) : (
          <>
            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.trophyToggleBtn,
                { backgroundColor: theme.bgSecondary, borderColor: theme.border, marginTop: 12 },
              ]}
              onPress={() => setIsTrophyRoomExpanded(false)}
            >
              <View style={styles.inlineIconRow}>
                <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '800' }}>
                  {isTh ? '▲ ย่อห้องถ้วยรางวัล' : '▲ Collapse Trophy Room'}
                </Text>
              </View>
            </AnimatedPressable>

            {/* Category Completion Titles Drawer Toggle (Section 5) */}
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
                {isTh
                  ? `ฉายาประจำหมวดหมู่ (${categoryTitlesProgress.filter((c) => c.isCompleted).length}/12 ฉายา)`
                  : `Category Mastery Titles (${categoryTitlesProgress.filter((c) => c.isCompleted).length}/12)`}
              </Text>
            </View>
            <Text style={{ color: theme.onWarningContainer, fontSize: 11, fontWeight: '800' }}>
              {showTitlesDrawer
                ? isTh
                  ? 'ซ่อน ▲'
                  : 'Hide ▲'
                : isTh
                ? 'เลือกฉายา ▼'
                : 'Select Title ▼'}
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
                    <Text style={{ color: isEquipped ? theme.onWarningContainer : theme.textMuted, fontSize: 10 }}>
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
                      ? isTh
                        ? 'สวมใส่แล้ว'
                        : 'Equipped'
                      : ct.isCompleted
                      ? isTh
                        ? 'แตะเพื่อสวมใส่'
                        : 'Tap to Equip'
                      : `${Math.round((ct.unlockedCount / Math.max(1, ct.eligibleTotal)) * 100)}%`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Near Completion Section ("ใกล้ได้แล้ว" >= 70%, Section 7.1) */}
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
                {isTh
                  ? 'ใกล้ปลดล็อกแล้ว (ความคืบหน้าสูงสุด)'
                  : 'Near Completion'}
              </Text>
            </View>
            {nearCompletionAchievements.map(({ achievement, current, target, percent }) => {
              const tMeta = TIER_METADATA[achievement.tier];
              return (
                <View key={achievement.id} style={styles.nearItemRow}>
                  <View style={styles.headerRowBetween}>
                    <Text style={{ color: theme.onPrimaryContainer, fontWeight: '800', fontSize: 12 }}>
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
          placeholder={
            isTh
              ? 'ค้นหาชื่อถ้วยรางวัล หรือเงื่อนไข...'
              : 'Search achievements...'
          }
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

        {/* Status Filter Row */}
        <View style={[styles.chipRow, { marginTop: 8 }]}>
          {(
            [
              { id: 'all', th: 'ทั้งหมด', en: 'All' },
              { id: 'unlocked', th: 'ปลดล็อกแล้ว', en: 'Unlocked' },
              { id: 'locked', th: 'ยังไม่ปลดล็อก', en: 'Locked' },
            ] as const
          ).map((st) => {
            const active = statusFilter === st.id;
            return (
              <Pressable
                key={st.id}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                    borderColor: active ? theme.outline : theme.border,
                  },
                ]}
                onPress={() => setStatusFilter(st.id)}
              >
                <Text
                  style={{
                    color: active ? theme.onStateSelected : theme.textSecondary,
                    fontSize: 11,
                    fontWeight: '800',
                  }}
                >
                  {isTh ? st.th : st.en}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* 12 Category Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.categoryScrollRow, { marginTop: 8, marginBottom: 12 }]}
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
                color: selectedCategory === 'all' ? theme.onWarningContainer : theme.textSecondary,
                fontSize: 11,
                fontWeight: '900',
              }}
            >
              {isTh ? `ทั้งหมด (${visibleAchievements.length})` : `All (${visibleAchievements.length})`}
            </Text>
          </Pressable>

          {allCategories.map((cat) => {
            const active = selectedCategory === cat.id;
            const catTotal = visibleAchievements.filter((a) => a.category === cat.id).length;
            const catUnlocked = visibleAchievements.filter(
              (a) => a.category === cat.id && unlockedSet.has(a.id)
            ).length;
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
                    fontSize: 11,
                    fontWeight: '800',
                  }}
                >
                  {isTh ? cat.name_th : cat.name_en} ({catUnlocked}/{catTotal})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Achievements Grid */}
        <View style={styles.badgeGrid}>
          {filteredAchievements.map((ach) => {
            const unlocked = unlockedSet.has(ach.id);
            const unlockedAt = unlockedAtMap.get(ach.id);
            const tMeta = TIER_METADATA[ach.tier];
            const tierSurf = getTierSurface(ach.tier, theme);
            const isMaskedSecret = ach.hidden && !unlocked;
            const prog = getAchievementProgress(ach, achievementMetrics);
            const isPinned = featuredIds.includes(ach.id);

            return (
              <View
                key={ach.id}
                style={[
                  styles.badgeTile,
                  {
                    backgroundColor: unlocked
                      ? tierSurf.tintBg
                      : theme.bgSecondary,
                    borderColor: unlocked ? tierSurf.border : theme.border,
                    borderWidth: unlocked ? 1.5 : 1,
                  },
                ]}
              >
                {/* Top Row: Tier Badge + Stat Tag */}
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

                {/* Title */}
                <Text
                  style={{
                    color: unlocked ? theme.text : theme.textSecondary,
                    fontWeight: '900',
                    fontSize: 13,
                    marginTop: 8,
                  }}
                >
                  {isMaskedSecret
                    ? '🔒 ???'
                    : getAchievementDisplayTitle(ach, lang, db.onboarding.bosses)}
                </Text>

                {/* Description or Secret Hint */}
                <Text
                  style={{
                    color: theme.textMuted,
                    fontSize: 11,
                    marginTop: 3,
                    lineHeight: 15,
                  }}
                >
                  {isMaskedSecret
                    ? getSecretHint(ach, lang)
                    : ach.description}
                </Text>

                {/* Progress Bar (for locked non-secret) or Unlocked Footer */}
                {!unlocked && !isMaskedSecret && (
                  <View style={{ marginTop: 8 }}>
                    <View style={[styles.headerRowBetween, { marginBottom: 3 }]}>
                      <Text style={{ color: theme.textMuted, fontSize: 10 }}>
                        {isTh ? 'ความคืบหน้า' : 'Progress'}
                      </Text>
                      <Text
                        style={{
                          color: prog.percent >= 70 ? theme.accent : theme.textSecondary,
                          fontSize: 10,
                          fontWeight: '800',
                        }}
                      >
                        {prog.current}/{prog.target} ({prog.percent}%)
                      </Text>
                    </View>
                    <AnimatedProgressBar
                      percent={prog.percent}
                      fillColor={prog.percent >= 70 ? theme.accent : tierSurf.border}
                      trackColor={theme.card}
                      borderColor={theme.border}
                      height={6}
                      reduceMotion={reduceMotion}
                    />
                  </View>
                )}

                {unlocked && (
                  <View style={[styles.headerRowBetween, { marginTop: 8 }]}>
                    <Text style={{ color: theme.success, fontSize: 10, fontWeight: '800' }}>
                      ✓{' '}
                      {unlockedAt
                        ? new Date(unlockedAt).toISOString().slice(0, 10)
                        : isTh
                        ? 'ปลดล็อกแล้ว'
                        : 'Unlocked'}
                    </Text>
                    <Pressable onPress={() => toggleFeaturedBadge(ach.id)}>
                      <Text
                        style={{
                          color: isPinned ? theme.warning : theme.accent,
                          fontSize: 10,
                          fontWeight: '900',
                        }}
                      >
                        {isPinned
                          ? isTh
                            ? '★ ติดโปรไฟล์แล้ว'
                            : '★ Pinned'
                          : isTh
                          ? '+ ติดโปรไฟล์'
                          : '+ Pin'}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })}
        </View>

            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.trophyToggleBtn,
                { backgroundColor: theme.bgSecondary, borderColor: theme.border, marginTop: 14 },
              ]}
              onPress={() => setIsTrophyRoomExpanded(false)}
            >
              <View style={styles.inlineIconRow}>
                <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '800' }}>
                  {isTh ? '▲ ย่อห้องถ้วยรางวัล' : '▲ Collapse Trophy Room'}
                </Text>
              </View>
            </AnimatedPressable>
          </>
        )}
      </AnimatedCard>
      )}

      {/* 4. All Ranks Horizontal Snap Carousel (Section 2 & 3) */}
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
                {isTh
                  ? `ทำเนียบแรงค์ (${ranksToShow.length} ระดับ)`
                  : `Hunter Ranks (${ranksToShow.length} Tiers)`}
              </Text>
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '700' }}>
              {isTh ? '← เลื่อนซ้าย-ขวา →' : '← Swipe →'}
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
                            ? isTh
                              ? '● คุณอยู่ตรงนี้'
                              : '● YOU ARE HERE'
                            : isCleared
                            ? isTh
                              ? '✓ ผ่านระดับนี้แล้ว'
                              : '✓ CLEARED'
                            : isTh
                            ? '🔒 ยังไม่ถึงระดับ'
                            : '🔒 LOCKED'}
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
                        {isTh ? '⚔️ ความหมายในระบบเกม' : '⚔️ In-Game Lore'}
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
                        {isTh ? '🌱 ความหมายในชีวิตจริง' : '🌱 Real-Life Meaning'}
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
                {isTh ? 'สนับสนุนผู้พัฒนา (Donation)' : 'Support Developer (Donation)'}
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
                {isTh ? 'ประเทศไทยเท่านั้น' : 'Thailand Only'}
              </Text>
            </View>
          </View>

          <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 6, lineHeight: 18 }}>
            {isTh
              ? 'ทุกการสนับสนุนช่วยให้โปรเจกต์ Awakened Life RPG พัฒนาต่อเนื่องและไม่มีโฆษณาคั่น ขอบคุณมากครับ!'
              : 'Your support helps keep Awakened Life RPG ad-free and continuously updated. Thank you!'}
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
                {isTh ? 'ธนาคารกสิกรไทย (KBANK)' : 'Kasikorn Bank (KBANK)'}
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
                {isTh ? 'ชื่อบัญชี:' : 'Account Name:'}
              </Text>
              <Text style={{ color: theme.text, fontSize: 13, fontWeight: '900' }}>
                นาย ฐิติวุฒน์ วงศ์ละคร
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
                  {copiedDonation
                    ? isTh
                      ? '✓ คัดลอกเลขบัญชี 1638680528 แล้ว'
                      : '✓ Copied KBANK 1638680528'
                    : isTh
                    ? 'คัดลอกเลขบัญชี (นาย ฐิติวุฒน์ วงศ์ละคร)'
                    : 'Copy Account (Thitiwut Wonglakhon)'}
                </Text>
              </View>
            </AnimatedPressable>
          </View>
        </AnimatedCard>
      )}

      {/* 5. Settings, Preferences & Privacy with 4 Sub-Tabs */}
      {activeWindow === 'settings' && (
        <AnimatedCard
          index={4}
          reduceMotion={reduceMotion}
          style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          {/* Header */}
          <View style={[styles.inlineIconRow, { marginBottom: 12 }]}>
            <AppIcon name="settings" size={18} color={theme.secondary} />
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              {strings.profile.settings}
            </Text>
          </View>

          {/* Sub-tab Navigation Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, paddingBottom: 10 }}
          >
            {[
              { id: 'privacy', label: isTh ? '🔒 ตั้งค่าความเป็นส่วนตัว' : '🔒 Privacy & Security' },
              { id: 'personal_data', label: isTh ? '👤 จัดการข้อมูลส่วนตัว' : '👤 Personal Data' },
              { id: 'notifications', label: isTh ? '🔔 การแจ้งเตือน' : '🔔 Notifications' },
              { id: 'widgets', label: isTh ? '📱 วิดเจ็ต' : '📱 Widgets' },
            ].map((subTab) => {
              const active = settingsSubTab === subTab.id;
              return (
                <AnimatedPressable
                  key={subTab.id}
                  reduceMotion={reduceMotion}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.primary : theme.bgSecondary,
                      borderColor: active ? theme.outline : theme.border,
                      paddingVertical: 6,
                      paddingHorizontal: 12,
                    },
                  ]}
                  onPress={() => setSettingsSubTab(subTab.id as SettingsSubTab)}
                >
                  <Text
                    style={{
                      color: active ? theme.onPrimary : theme.textSecondary,
                      fontSize: 12,
                      fontWeight: active ? '900' : '700',
                    }}
                  >
                    {subTab.label}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </ScrollView>

          {/* Sub-Tab 1: Privacy & Security */}
          {settingsSubTab === 'privacy' && (
            <View style={{ marginTop: 4 }}>
              <Text style={{ color: theme.textSecondary, fontSize: 12, marginBottom: 8 }}>
                {isTh ? 'ความปลอดภัยและการแสดงผลระบบ:' : 'Security & System Display:'}
              </Text>

              {/* App Lock PIN Chip */}
              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.chip,
                  {
                    backgroundColor: lockEnabled
                      ? theme.successContainer
                      : theme.bgSecondary,
                    borderColor: lockEnabled ? theme.success : theme.border,
                    marginBottom: 8,
                    paddingVertical: 10,
                  },
                ]}
                onPress={() => {
                  setAppLockInputPin('');
                  setAppLockConfirmPin('');
                  setVerifyCurrentPin('');
                  setPinVerified(false);
                  setAppLockError(null);
                  setAppLockSuccessMsg(null);
                  setGeneratedRecoveryCode(null);
                  setAppLockPinLenChoice(db.profile.appLockPinLength ?? 4);
                  setAppLockStep(lockEnabled ? 'manage' : 'enter_pin');
                  setAppLockModalOpen(true);
                }}
              >
                <View style={styles.inlineIconRow}>
                  <AppIcon
                    name="lock"
                    size={14}
                    color={lockEnabled ? theme.onSuccessContainer : theme.textSecondary}
                  />
                  <Text style={{ color: lockEnabled ? theme.onSuccessContainer : theme.text, fontWeight: '700', fontSize: 12 }}>
                    {lockEnabled
                      ? isTh
                        ? `ล็อกแอปด้วย PIN (${db.profile.appLockPinLength ?? 4} หลัก): เปิดแล้ว ✓ (แตะเพื่อจัดการ)`
                        : `App Lock PIN (${db.profile.appLockPinLength ?? 4} digits): Enabled ✓ (Tap to manage)`
                      : isTh
                      ? 'เปิดใช้งานล็อกแอปด้วยรหัส PIN (App Lock)'
                      : 'Enable App Lock (4 or 6 digit PIN)'}
                  </Text>
                </View>
              </AnimatedPressable>

              {/* Auto-Lock Timeout & Widget Privacy when App Lock is Enabled */}
              {lockEnabled && (
                <View
                  style={{
                    backgroundColor: theme.bgSecondary,
                    borderColor: theme.border,
                    borderWidth: 1,
                    borderRadius: 12,
                    padding: 12,
                    marginBottom: 10,
                    gap: 8,
                  }}
                >
                  <Text style={{ color: theme.text, fontSize: 12, fontWeight: '800' }}>
                    {isTh
                      ? '⏱ ล็อกอัตโนมัติเมื่อพับแอปไปพื้นหลัง:'
                      : '⏱ Auto-lock timeout when backgrounded:'}
                  </Text>
                  <View style={styles.chipRow}>
                    {(
                      [
                        { sec: 0, th: 'ทันที', en: 'Immediately' },
                        { sec: 30, th: '30 วินาที', en: '30 sec' },
                        { sec: 60, th: '1 นาที', en: '1 min' },
                        { sec: 300, th: '5 นาที', en: '5 min' },
                      ] as const
                    ).map((opt) => {
                      const active = (db.profile.appLockTimeoutSec ?? 0) === opt.sec;
                      return (
                        <AnimatedPressable
                          key={opt.sec}
                          reduceMotion={reduceMotion}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? theme.stateSelected : theme.card,
                              borderColor: active ? theme.outline : theme.border,
                              paddingVertical: 5,
                            },
                          ]}
                          onPress={() => updateProfile({ appLockTimeoutSec: opt.sec })}
                        >
                          <Text
                            style={{
                              color: active ? theme.onStateSelected : theme.textSecondary,
                              fontSize: 11,
                              fontWeight: active ? '900' : '700',
                            }}
                          >
                            {isTh ? opt.th : opt.en}
                          </Text>
                        </AnimatedPressable>
                      );
                    })}
                  </View>

                  <Pressable
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingTop: 6,
                      borderTopWidth: 1,
                      borderTopColor: theme.outlineVariant,
                    }}
                    onPress={() =>
                      updateProfile({
                        hideQuestsOnWidgetWhenLocked: !db.profile.hideQuestsOnWidgetWhenLocked,
                      })
                    }
                  >
                    <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700', flex: 1 }}>
                      {isTh
                        ? '🙈 ซ่อนชื่อเควสบนวิดเจ็ตหน้าจอหลักเมื่อเปิดล็อกแอป'
                        : '🙈 Hide quest titles on home-screen widget when locked'}
                    </Text>
                    <Text
                      style={{
                        color: db.profile.hideQuestsOnWidgetWhenLocked ? theme.success : theme.textMuted,
                        fontWeight: '900',
                        fontSize: 12,
                      }}
                    >
                      {db.profile.hideQuestsOnWidgetWhenLocked ? (isTh ? 'เปิด' : 'ON') : (isTh ? 'ปิด' : 'OFF')}
                    </Text>
                  </Pressable>
                </View>
              )}

              {/* Inactivity EXP Penalty & Vacation Mode Settings (Section 1) */}
              {(() => {
                const penCfg = resolveInactivitySettings(db.profile.inactivitySettings);
                const updatePenCfg = (patch: Partial<typeof penCfg>) => {
                  updateProfile({
                    inactivitySettings: {
                      ...penCfg,
                      ...patch,
                    },
                  });
                };
                return (
                  <View
                    style={{
                      backgroundColor: theme.bgSecondary,
                      borderColor: penCfg.enabled ? theme.warning : theme.border,
                      borderWidth: 1,
                      borderRadius: 12,
                      padding: 12,
                      marginBottom: 10,
                      gap: 8,
                    }}
                  >
                    <View style={styles.headerRowBetween}>
                      <View style={styles.inlineIconRow}>
                        <AppIcon name="shield" size={15} color={theme.secondary} />
                        <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '800' }}>
                          {isTh ? 'กฎหัก EXP 30% เมื่อขาดเควส 3 วันติด' : '3-Day Inactivity 30% EXP Penalty'}
                        </Text>
                      </View>
                      <View style={styles.inlineIconRow}>
                        <Text style={{ color: theme.secondary, fontSize: 11, fontWeight: '900' }}>
                          {`🛡️ ${db.profile.penaltyShields ?? 1}/3`}
                        </Text>
                        <Pressable
                          style={[
                            styles.chip,
                            {
                              backgroundColor: penCfg.enabled ? theme.warning : theme.switchTrackOff,
                              borderColor: penCfg.enabled ? theme.outline : theme.outlineVariant,
                              paddingVertical: 4,
                              paddingHorizontal: 8,
                            },
                          ]}
                          onPress={() => updatePenCfg({ enabled: !penCfg.enabled })}
                        >
                          <Text
                            style={{
                              color: penCfg.enabled ? theme.onWarning : theme.onSwitchOff,
                              fontSize: 10.5,
                              fontWeight: '900',
                            }}
                          >
                            {penCfg.enabled ? (isTh ? 'เปิด' : 'ON') : (isTh ? 'ปิด' : 'OFF')}
                          </Text>
                        </Pressable>
                      </View>
                    </View>

                    <Text style={{ color: theme.textSecondary, fontSize: 11, lineHeight: 16 }}>
                      {isTh
                        ? '• มีระยะผ่อนผัน 2 วันแรก หากขาดครบ 3 วันติดต่อกันจะใช้โล่กันโทษ 1 ชิ้น หรือหัก 30% EXP\n• วันพักประจำสัปดาห์และโหมดลาพัก/ป่วยจะไม่ถูกนับเป็นวันขาด'
                        : '• 2-day grace period. Missing 3 consecutive days consumes 1 Shield or deducts 30% EXP.\n• Rest days & Vacation/Sick mode are exempt.'}
                    </Text>

                    {penCfg.enabled && (
                      <>
                        <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>
                          {isTh ? 'ฐานการคำนวณ 30%:' : '30% Calculation Base:'}
                        </Text>
                        <View style={styles.chipRow}>
                          {(
                            [
                              {
                                id: 'level' as const,
                                th: 'เฉพาะ EXP ในเลเวลปัจจุบัน (เลเวลไม่ลด)',
                                en: 'Current Level XP (Never de-levels)',
                              },
                              {
                                id: 'total' as const,
                                th: 'โหมดโหด: หักจาก EXP สะสมทั้งหมด',
                                en: 'Hardcore: 30% of Total XP',
                              },
                            ]
                          ).map((opt) => {
                            const active = penCfg.scope === opt.id;
                            return (
                              <Pressable
                                key={opt.id}
                                style={[
                                  styles.chip,
                                  {
                                    backgroundColor: active ? theme.stateSelected : theme.card,
                                    borderColor: active ? theme.outline : theme.border,
                                    paddingVertical: 5,
                                  },
                                ]}
                                onPress={() => updatePenCfg({ scope: opt.id })}
                              >
                                <Text
                                  style={{
                                    color: active ? theme.onStateSelected : theme.textSecondary,
                                    fontSize: 11,
                                    fontWeight: active ? '900' : '600',
                                  }}
                                >
                                  {isTh ? opt.th : opt.en}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>

                        <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>
                          {isTh ? 'เกณฑ์การรักษาสถิติรายวัน:' : 'Daily Completion Rule:'}
                        </Text>
                        <View style={styles.chipRow}>
                          {(
                            [
                              {
                                id: 'any' as const,
                                th: 'ทำอย่างน้อย 1 เควส หรือโหมดวันรอด',
                                en: 'At least 1 daily quest or Bad Day Mode',
                              },
                              {
                                id: 'all' as const,
                                th: 'ต้องทำครบทุกเควสประจำวัน',
                                en: 'Must complete ALL daily quests',
                              },
                            ]
                          ).map((opt) => {
                            const active = penCfg.missRule === opt.id;
                            return (
                              <Pressable
                                key={opt.id}
                                style={[
                                  styles.chip,
                                  {
                                    backgroundColor: active ? theme.stateSelected : theme.card,
                                    borderColor: active ? theme.outline : theme.border,
                                    paddingVertical: 5,
                                  },
                                ]}
                                onPress={() => updatePenCfg({ missRule: opt.id })}
                              >
                                <Text
                                  style={{
                                    color: active ? theme.onStateSelected : theme.textSecondary,
                                    fontSize: 11,
                                    fontWeight: active ? '900' : '600',
                                  }}
                                >
                                  {isTh ? opt.th : opt.en}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>

                        <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>
                          {isTh ? 'ความถี่เมื่อหายไปนาน:' : 'Repeat Behavior:'}
                        </Text>
                        <View style={styles.chipRow}>
                          {(
                            [
                              {
                                id: 'every3days' as const,
                                th: 'หักซ้ำทุกๆ 3 วันที่ขาด (วันที่ 3, 6, 9...)',
                                en: 'Every 3 missed days (Day 3, 6, 9...)',
                              },
                              {
                                id: 'once' as const,
                                th: 'หักครั้งเดียวต่อรอบที่หายไป',
                                en: 'Once per missed streak',
                              },
                            ]
                          ).map((opt) => {
                            const active = penCfg.repeat === opt.id;
                            return (
                              <Pressable
                                key={opt.id}
                                style={[
                                  styles.chip,
                                  {
                                    backgroundColor: active ? theme.stateSelected : theme.card,
                                    borderColor: active ? theme.outline : theme.border,
                                    paddingVertical: 5,
                                  },
                                ]}
                                onPress={() => updatePenCfg({ repeat: opt.id })}
                              >
                                <Text
                                  style={{
                                    color: active ? theme.onStateSelected : theme.textSecondary,
                                    fontSize: 11,
                                    fontWeight: active ? '900' : '600',
                                  }}
                                >
                                  {isTh ? opt.th : opt.en}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </>
                    )}

                    <View style={[styles.chipRow, { marginTop: 2 }]}>
                      {Boolean(
                        db.profile.vacationUntilDayKey &&
                          db.profile.vacationUntilDayKey >= todayKey
                      ) ? (
                        <AnimatedPressable
                          reduceMotion={reduceMotion}
                          style={[
                            styles.chip,
                            { backgroundColor: theme.successContainer, borderColor: theme.success },
                          ]}
                          onPress={() => setVacationMode(null)}
                        >
                          <Text style={{ color: theme.onSuccessContainer, fontSize: 11, fontWeight: '800' }}>
                            {isTh
                              ? `🏖️ โหมดลาพักถึง ${db.profile.vacationUntilDayKey} (แตะเพื่อปิด)`
                              : `🏖️ Vacation until ${db.profile.vacationUntilDayKey} (Tap to end)`}
                          </Text>
                        </AnimatedPressable>
                      ) : (
                        ([1, 3, 7] as const).map((days) => (
                          <AnimatedPressable
                            key={days}
                            reduceMotion={reduceMotion}
                            style={[
                              styles.chip,
                              { backgroundColor: theme.card, borderColor: theme.border, paddingVertical: 5 },
                            ]}
                            onPress={() => setVacationMode(days)}
                          >
                            <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>
                              {isTh ? `🏖️ พัก/ป่วย ${days} วัน` : `🏖️ Pause ${days}d`}
                            </Text>
                          </AnimatedPressable>
                        ))
                      )}
                    </View>
                  </View>
                );
              })()}

              <View style={styles.chipRow}>
                {/* Sound Effects */}
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.chip, { backgroundColor: theme.bgSecondary, borderColor: theme.border }]}
                  onPress={() => updateProfile({ soundEnabled: !db.profile.soundEnabled })}
                >
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>
                    {db.profile.soundEnabled
                      ? isTh
                        ? 'เสียงเอฟเฟกต์: เปิด'
                        : 'Sound Effects: ON'
                      : isTh
                      ? 'เสียงเอฟเฟกต์: ปิด'
                      : 'Sound Effects: OFF'}
                  </Text>
                </AnimatedPressable>

                {/* Reduce Motion */}
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.chip, { backgroundColor: theme.bgSecondary, borderColor: theme.border }]}
                  onPress={() => updateProfile({ reduceEffects: !db.profile.reduceEffects })}
                >
                  <View style={styles.inlineIconRow}>
                    <AppIcon
                      name="bolt"
                      size={13}
                      color={db.profile.reduceEffects ? theme.textMuted : theme.success}
                    />
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>
                      {db.profile.reduceEffects
                        ? isTh
                          ? 'ลดแอนิเมชัน: เปิด'
                          : 'Reduce Motion: ON'
                        : isTh
                        ? 'แอนิเมชันเต็มรูปแบบ: เปิด'
                        : 'Full Animations: ON'}
                    </Text>
                  </View>
                </AnimatedPressable>

                {/* Mute Badges */}
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.chip, { backgroundColor: theme.bgSecondary, borderColor: theme.border }]}
                  onPress={() =>
                    updateProfile({ muteAchievementAlerts: !db.profile.muteAchievementAlerts })
                  }
                >
                  <View style={styles.inlineIconRow}>
                    <AppIcon
                      name="trophy"
                      size={13}
                      color={db.profile.muteAchievementAlerts ? theme.textMuted : theme.warning}
                    />
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>
                      {db.profile.muteAchievementAlerts
                        ? isTh
                          ? 'ปิดป๊อปอัปถ้วย: เปิด'
                          : 'Mute Badges: ON'
                        : isTh
                        ? 'ป๊อปอัปถ้วย: แสดงปกติ'
                        : 'Badge Popups: ON'}
                    </Text>
                  </View>
                </AnimatedPressable>
              </View>
            </View>
          )}

          {/* Sub-Tab 2: Personal Data */}
          {settingsSubTab === 'personal_data' && (
            <View style={{ marginTop: 4 }}>
              {/* Display Name */}
              <Text style={{ color: theme.textSecondary, fontSize: 12, marginBottom: 4 }}>
                {isTh ? 'ชื่อผู้เล่น (Display Name):' : 'Display Name:'}
              </Text>
              <View style={[styles.inlineRow, { marginBottom: 10 }]}>
                <TextInput
                  value={nameInput}
                  onChangeText={setNameInput}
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
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline }]}
                  onPress={() => updateProfile({ displayName: nameInput.trim() || 'Hunter' })}
                >
                  <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>{isTh ? 'เปลี่ยนชื่อ' : 'Save Name'}</Text>
                </AnimatedPressable>
              </View>

              {/* Language & Theme */}
              <View style={[styles.chipRow, { marginBottom: 10 }]}>
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.chip, { backgroundColor: theme.bgSecondary, borderColor: theme.outline }]}
                  onPress={() =>
                    updateProfile({ language: db.profile.language === 'th' ? 'en' : 'th' })
                  }
                >
                  <Text style={{ color: theme.secondary, fontWeight: '800', fontSize: 12 }}>
                    {isTh ? 'ภาษา: ไทย (แตะเพื่อเปลี่ยน EN)' : 'Language: EN (Tap for TH)'}
                  </Text>
                </AnimatedPressable>

                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.chip, { backgroundColor: theme.bgSecondary, borderColor: theme.outline }]}
                  onPress={() =>
                    updateProfile({ theme: db.profile.theme === 'dark' ? 'light' : 'dark' })
                  }
                >
                  <View style={styles.inlineIconRow}>
                    <AppIcon
                      name={db.profile.theme === 'dark' ? 'moon' : 'sun'}
                      size={13}
                      color={theme.secondary}
                    />
                    <Text style={{ color: theme.secondary, fontWeight: '800', fontSize: 12 }}>
                      {db.profile.theme === 'dark' ? 'Dark RPG Mode' : 'Light Mode'}
                    </Text>
                  </View>
                </AnimatedPressable>
              </View>

              {/* Custom Theme Accent Selector (Live WCAG AA Auto-Contrast) */}
              <Text style={{ color: theme.textSecondary, fontSize: 12, marginBottom: 6 }}>
                {isTh ? 'สีธีมหลัก (ปรับคอนทราสต์อัตโนมัติตาม WCAG AA):' : 'Theme Accent Color (Auto WCAG AA Contrast):'}
              </Text>
              <View style={[styles.chipRow, { marginBottom: 12 }]}>
                {CUSTOM_ACCENT_PRESETS.map((preset) => {
                  const active = (db.profile.customAccentColor ?? null) === preset.color;
                  const swatchSurf = resolveDynamicSurface(preset.swatch, theme);
                  return (
                    <AnimatedPressable
                      key={preset.id}
                      reduceMotion={reduceMotion}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                          borderColor: active ? theme.outline : theme.border,
                        },
                      ]}
                      onPress={() => updateProfile({ customAccentColor: preset.color })}
                    >
                      <View style={styles.inlineIconRow}>
                        <View
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: 6,
                            backgroundColor: swatchSurf.bg,
                            borderWidth: 1.5,
                            borderColor: theme.outline,
                          }}
                        />
                        <Text
                          style={{
                            color: active ? theme.onStateSelected : theme.textSecondary,
                            fontSize: 11.5,
                            fontWeight: active ? '900' : '700',
                          }}
                        >
                          {isTh ? preset.labelTh : preset.labelEn}
                        </Text>
                      </View>
                    </AnimatedPressable>
                  );
                })}
              </View>

              {/* System Narrator Tone Selector */}
              <Text style={{ color: theme.textSecondary, fontSize: 12, marginBottom: 6 }}>
                {isTh ? 'โทนเสียงผู้บรรยายของระบบ (System Narrator):' : 'System Narrator Tone:'}
              </Text>
              <View style={[styles.chipRow, { marginBottom: 10 }]}>
                {(
                  [
                    { id: 'gentle', th: 'อ่อนโยน (Gentle)', en: 'Gentle' },
                    { id: 'friend', th: 'เพื่อนลุย (Friend)', en: 'Friend' },
                    { id: 'coach', th: 'โค้ชจริงจัง (Coach)', en: 'Coach' },
                    { id: 'adventurer', th: 'นักผจญภัย (Adventurer)', en: 'Adventurer' },
                  ] as const
                ).map((tone) => {
                  const currentNarrator = db.onboarding?.narrator ?? 'gentle';
                  const active = currentNarrator === tone.id;
                  return (
                    <AnimatedPressable
                      key={tone.id}
                      reduceMotion={reduceMotion}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                          borderColor: active ? theme.outline : theme.border,
                        },
                      ]}
                      onPress={() => {
                        updateOnboardingDraft({ narrator: tone.id });
                        recordAppEvent('event:narrator_changed', 1);
                      }}
                    >
                      <Text
                        style={{
                          color: active ? theme.onStateSelected : theme.textSecondary,
                          fontSize: 12,
                          fontWeight: '700',
                        }}
                      >
                        {isTh ? tone.th : tone.en}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>

              {/* Available Daily Time */}
              <Text style={{ color: theme.textSecondary, fontSize: 12, marginBottom: 6 }}>
                {isTh ? 'เวลาว่างต่อวัน (มีผลต่อ Adaptive Plan):' : 'Available time/day (Adaptive Plan):'}
              </Text>
              <View style={[styles.chipRow, { marginBottom: 10 }]}>
                {[10, 15, 30, 60].map((mins) => {
                  const active = db.profile.availableMinutesPerDay === mins;
                  return (
                    <AnimatedPressable
                      key={mins}
                      reduceMotion={reduceMotion}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                          borderColor: active ? theme.outline : theme.border,
                        },
                      ]}
                      onPress={() => updateProfile({ availableMinutesPerDay: mins })}
                    >
                      <Text style={{ color: active ? theme.onStateSelected : theme.textSecondary, fontSize: 12, fontWeight: active ? '800' : '600' }}>
                        {mins} {isTh ? 'นาที/วัน' : 'min/day'}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>

              {/* Edit / Re-run Onboarding Questionnaire */}
              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: theme.primaryContainer,
                    borderColor: theme.outline,
                    borderWidth: 1.5,
                    marginBottom: 14,
                  },
                ]}
                onPress={reopenOnboarding}
              >
                <View style={styles.inlineIconRow}>
                  <AppIcon name="edit" size={14} color={theme.onPrimaryContainer} />
                  <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900', fontSize: 13 }}>
                    {isTh
                      ? 'ปรับแผนของฉัน (แก้ไขคำตอบแบบสอบถามเริ่มต้น)'
                      : 'Adjust My Plan (Edit Onboarding Questionnaire)'}
                  </Text>
                </View>
              </AnimatedPressable>

              {/* Export / Import Backup JSON */}
              <View style={[styles.inlineIconRow, { marginTop: 4, marginBottom: 8 }]}>
                <AppIcon name="shield" size={16} color={theme.secondary} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {isTh ? 'จัดการข้อมูลสำรอง (Offline-First 100%)' : 'Offline Data & Backup'}
                </Text>
              </View>

              <View style={styles.inlineRow}>
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline, flex: 1 }]}
                  onPress={() => {
                    const json = exportBackupJson();
                    setBackupJsonBox(json);
                    setBackupStatusMsg(
                      isTh
                        ? 'สร้างข้อมูลสำรอง JSON สำเร็จ (คัดลอกข้อความด้านล่างเก็บไว้ได้เลย)'
                        : 'Exported JSON backup below.'
                    );
                  }}
                >
                  <View style={styles.inlineIconRow}>
                    <AppIcon name="export" size={14} color={theme.onPrimary} />
                    <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>{strings.profile.exportData}</Text>
                  </View>
                </AnimatedPressable>

                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.primaryBtn, { backgroundColor: theme.success, borderColor: theme.outline, flex: 1 }]}
                  onPress={() => {
                    if (!backupJsonBox.trim()) return;
                    const res = importBackupJson(backupJsonBox);
                    setBackupStatusMsg(res.message);
                  }}
                >
                  <View style={styles.inlineIconRow}>
                    <AppIcon name="import" size={14} color={theme.onSuccess} />
                    <Text style={[styles.primaryBtnText, { color: theme.onSuccess }]}>{strings.profile.importData}</Text>
                  </View>
                </AnimatedPressable>
              </View>

              {backupStatusMsg && (
                <Text style={{ color: theme.success, fontSize: 12, marginTop: 6, fontWeight: '700' }}>
                  {backupStatusMsg}
                </Text>
              )}

              <TextInput
                value={backupJsonBox}
                onChangeText={setBackupJsonBox}
                multiline
                numberOfLines={3}
                placeholder={
                  isTh
                    ? 'กดปุ่ม Export เพื่อดู JSON หรือวาง JSON ที่นี่แล้วกด Import...'
                    : 'Press Export to generate JSON, or paste backup JSON here to Import...'
                }
                placeholderTextColor={theme.placeholder}
                selectionColor={theme.outlineFocus}
                cursorColor={theme.outlineFocus}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bgSecondary,
                    color: theme.text,
                    borderColor: theme.border,
                    marginTop: 8,
                    minHeight: 70,
                  },
                ]}
              />

              {/* Delete by category & 2-Step Reset All */}
              <View style={[styles.chipRow, { marginTop: 12 }]}>
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.chip, { borderColor: theme.warning, backgroundColor: theme.bgSecondary }]}
                  onPress={() => deleteCategoryData('meals')}
                >
                  <View style={styles.inlineIconRow}>
                    <AppIcon name="trash" size={12} color={theme.warning} />
                    <Text style={{ color: theme.warning, fontSize: 11, fontWeight: '700' }}>
                      {isTh ? 'ลบเฉพาะประวัติอาหาร' : 'Clear Meals Only'}
                    </Text>
                  </View>
                </AnimatedPressable>
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.chip, { borderColor: theme.warning, backgroundColor: theme.bgSecondary }]}
                  onPress={() => deleteCategoryData('journals')}
                >
                  <View style={styles.inlineIconRow}>
                    <AppIcon name="trash" size={12} color={theme.warning} />
                    <Text style={{ color: theme.warning, fontSize: 11, fontWeight: '700' }}>
                      {isTh ? 'ลบเฉพาะไดอารี่' : 'Clear Journals Only'}
                    </Text>
                  </View>
                </AnimatedPressable>
              </View>

              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: resetConfirmStep === 1 ? theme.danger : theme.bgSecondary,
                    borderColor: theme.danger,
                    borderWidth: 1,
                    marginTop: 12,
                  },
                ]}
                onPress={() => {
                  if (resetConfirmStep === 0) {
                    setResetConfirmStep(1);
                  } else {
                    resetAllData();
                    setResetConfirmStep(0);
                  }
                }}
              >
                <View style={styles.inlineIconRow}>
                  <AppIcon
                    name="trash"
                    size={14}
                    color={resetConfirmStep === 1 ? theme.onError : theme.danger}
                  />
                  <Text
                    style={{
                      color: resetConfirmStep === 1 ? theme.onError : theme.danger,
                      fontWeight: '900',
                      fontSize: 13,
                    }}
                  >
                    {resetConfirmStep === 0
                      ? strings.profile.resetAllData
                      : isTh
                      ? 'ยืนยันขั้นที่ 2: แตะอีกครั้งเพื่อลบข้อมูลทั้งหมดถาวร'
                      : 'Step 2 Confirm: Tap again to permanently wipe all data'}
                  </Text>
                </View>
              </AnimatedPressable>
            </View>
          )}

          {/* Sub-Tab 3: Notifications & Daily Mission Alarm Clock */}
          {settingsSubTab === 'notifications' && (
            <View style={{ marginTop: 4 }}>
              <View style={styles.headerRowBetween}>
                <View style={styles.inlineIconRow}>
                  <AppIcon name="clock" size={16} color={theme.secondary} />
                  <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}>
                    {isTh ? 'สิทธิ์การแจ้งเตือนบนระบบ' : 'System Notification Permission'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.notifBadge,
                    {
                      backgroundColor: notifGranted ? theme.successContainer : theme.warningContainer,
                      borderColor: notifGranted ? theme.success : theme.warning,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: notifGranted ? theme.onSuccessContainer : theme.onWarningContainer,
                      fontSize: 10,
                      fontWeight: '900',
                    }}
                  >
                    {notifGranted
                      ? isTh
                        ? '✓ อนุญาตแล้ว'
                        : '✓ Allowed'
                      : isTh
                      ? 'รอการอนุญาต'
                      : 'Permission Needed'}
                  </Text>
                </View>
              </View>

              {!notifGranted && (
                <View
                  style={{
                    backgroundColor: theme.primaryContainer,
                    borderColor: theme.outline,
                    borderWidth: 1,
                    borderRadius: 10,
                    padding: 10,
                    marginTop: 8,
                  }}
                >
                  <Text style={{ color: theme.onPrimaryContainer, fontSize: 12, lineHeight: 18 }}>
                    {isTh
                      ? 'Android 13+ ต้องอนุญาตสิทธิ์การแจ้งเตือนก่อน เพื่อให้แอปเตือนเควสรายวันและแสดงหน้าปลุกบนหน้าจอล็อกได้'
                      : 'Android 13+ requires Notification permission so Awakened can deliver reminders and lockscreen alarms.'}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[
                        styles.primaryBtn,
                        {
                          flex: 1,
                          backgroundColor: theme.primary,
                          borderColor: theme.outline,
                          alignItems: 'center',
                        },
                      ]}
                      onPress={async () => {
                        const granted = await scheduler.requestNotificationPermission();
                        const diag = await scheduler.getPermissions();
                        setPermDiag(diag);
                        if (granted || diag.notificationsGranted) {
                          setScheduleFeedback(null);
                          updateProfile({
                            notifications: {
                              ...(db.profile.notifications ?? {
                                permissionAsked: true,
                                morningReminderEnabled: true,
                                morningReminderTime: '08:00',
                                noonReminderEnabled: true,
                                noonReminderTime: '12:00',
                                eveningReminderEnabled: true,
                                eveningReminderTime: '20:00',
                              }),
                              enabled: true,
                              permissionAsked: true,
                            },
                          });
                        } else {
                          setScheduleFeedback(
                            isTh
                              ? 'ระบบปฏิเสธสิทธิ์แจ้งเตือน กรุณากด "ตั้งค่าในระบบ" เพื่อเปิดอนุญาตด้วยตนเอง'
                              : 'Permission was denied. Tap "System Settings" to allow notifications manually.'
                          );
                        }
                      }}
                    >
                      <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 12 }}>
                        {isTh ? '🔔 อนุญาตการแจ้งเตือน' : '🔔 Allow Notifications'}
                      </Text>
                    </AnimatedPressable>
                    <Pressable
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        borderRadius: 10,
                        borderWidth: 1.5,
                        borderColor: theme.outline,
                        backgroundColor: theme.surface,
                        justifyContent: 'center',
                      }}
                      onPress={() => scheduler.openNotificationSettings()}
                    >
                      <Text style={{ color: theme.onSurface, fontWeight: '800', fontSize: 11 }}>
                        {isTh ? 'ตั้งค่าในระบบ' : 'System Settings'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {/* Android 12+ Exact Alarm Permission Warning */}
              {!permDiag.exactAlarmGranted && (
                <View
                  style={{
                    backgroundColor: theme.warningContainer,
                    borderColor: theme.warning,
                    borderWidth: 1.5,
                    borderRadius: 10,
                    padding: 10,
                    marginTop: 8,
                  }}
                >
                  <Text style={{ color: theme.onWarningContainer, fontSize: 12, fontWeight: '800' }}>
                    {isTh
                      ? '⚠ สิทธิ์ตั้งเวลาปลุกแม่นยำ (Exact Alarm) ยังปิดอยู่'
                      : '⚠ Exact Alarm permission is disabled (Android 12+)'}
                  </Text>
                  <Text style={{ color: theme.onWarningContainer, fontSize: 11, lineHeight: 16, marginTop: 4 }}>
                    {isTh
                      ? 'หากไม่เปิดสิทธิ์นี้ นาฬิกาปลุกอาจดีเลย์เมื่อเข้าโหมดประหยัดพลังงาน (Doze Mode) กรุณาเปิด "Alarms & reminders" ให้ Awakened'
                      : 'Without Exact Alarm permission, the alarm may be delayed in Doze mode. Enable "Alarms & reminders" for Awakened.'}
                  </Text>
                  <Pressable
                    style={{
                      marginTop: 8,
                      alignSelf: 'flex-start',
                      backgroundColor: theme.warning,
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 8,
                    }}
                    onPress={() => scheduler.openExactAlarmSettings()}
                  >
                    <Text style={{ color: theme.onWarning, fontSize: 11, fontWeight: '900' }}>
                      {isTh ? 'เปิดสิทธิ์ตั้งเวลาแม่นยำ' : 'Allow Exact Alarms'}
                    </Text>
                  </Pressable>
                </View>
              )}

              {/* Android 14+ Full-Screen Alarm Intent Permission Warning */}
              {permDiag.androidApiLevel >= 34 && !permDiag.fullScreenIntentGranted && (
                <View
                  style={{
                    backgroundColor: theme.warningContainer,
                    borderColor: theme.warning,
                    borderWidth: 1.5,
                    borderRadius: 10,
                    padding: 10,
                    marginTop: 8,
                  }}
                >
                  <Text style={{ color: theme.onWarningContainer, fontSize: 12, fontWeight: '800' }}>
                    {isTh
                      ? '⚠ สิทธิ์แสดงหน้าปลุกเต็มจอบนหน้าจอล็อกยังปิดอยู่'
                      : '⚠ Full-Screen Alarm permission is disabled (Android 14+)'}
                  </Text>
                  <Text style={{ color: theme.onWarningContainer, fontSize: 11, lineHeight: 16, marginTop: 4 }}>
                    {isTh
                      ? 'Android 14+ ต้องเปิดสิทธิ์ Full-Screen Intent เพื่อให้หน้าปลุกเด้งขึ้นทันทีตอนหน้าจอล็อก'
                      : 'Android 14+ requires Full-Screen Intent permission to wake the screen with the alarm UI while locked.'}
                  </Text>
                  <Pressable
                    style={{
                      marginTop: 8,
                      alignSelf: 'flex-start',
                      backgroundColor: theme.warning,
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 8,
                    }}
                    onPress={() => scheduler.openFullScreenIntentSettings()}
                  >
                    <Text style={{ color: theme.onWarning, fontSize: 11, fontWeight: '900' }}>
                      {isTh ? 'อนุญาตหน้าปลุกเต็มจอ' : 'Allow Full-Screen Alarm'}
                    </Text>
                  </Pressable>
                </View>
              )}

              {/* Inline Permission / Scheduling Feedback Banner */}
              {scheduleFeedback && (
                <View
                  style={{
                    backgroundColor: theme.errorContainer,
                    borderColor: theme.error,
                    borderWidth: 1,
                    borderRadius: 10,
                    padding: 10,
                    marginTop: 8,
                  }}
                >
                  <Text style={{ color: theme.onErrorContainer, fontSize: 11.5, lineHeight: 17, fontWeight: '700' }}>
                    {scheduleFeedback}
                  </Text>
                </View>
              )}

              {/* Daily Mission Alarm Clock Section (Mobile Phone Style) */}
              <View
                style={{
                  backgroundColor: theme.bgSecondary,
                  borderColor: theme.border,
                  borderWidth: 1,
                  borderRadius: 12,
                  padding: 12,
                  marginTop: 12,
                }}
              >
                <View style={styles.headerRowBetween}>
                  <View style={[styles.inlineIconRow, { flex: 1, marginRight: 8 }]}>
                    <Text style={{ fontSize: 16 }}>⏰</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}>
                        {isTh ? 'นาฬิกาปลุกภารกิจประจำวัน' : 'Daily Mission Alarm Clock'}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 11, flexShrink: 1 }}>
                        {isTh
                          ? 'ส่งเสียงปลุกระดับ USAGE_ALARM พร้อมปุ่ม Snooze'
                          : 'Genuine USAGE_ALARM audio with snooze'}
                      </Text>
                    </View>
                  </View>
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[
                      styles.togglePill,
                      {
                        backgroundColor: db.profile.alarm?.enabled ? theme.switchTrackOn : theme.switchTrackOff,
                        borderWidth: 1.5,
                        borderColor: db.profile.alarm?.enabled ? theme.outline : theme.outlineVariant,
                      },
                    ]}
                    onPress={() => {
                      void handleToggleAlarmEnabled();
                    }}
                  >
                    <Text
                      style={{
                        color: db.profile.alarm?.enabled ? theme.onSwitchOn : theme.onSwitchOff,
                        fontSize: 11,
                        fontWeight: '900',
                      }}
                    >
                      {db.profile.alarm?.enabled ? (isTh ? 'เปิด' : 'ON') : (isTh ? 'ปิด' : 'OFF')}
                    </Text>
                  </AnimatedPressable>
                </View>

                {/* Alarm Time Selector & Mobile Style Trigger */}
                <View
                  style={{
                    marginTop: 10,
                    paddingTop: 8,
                    borderTopWidth: 1,
                    borderTopColor: theme.outlineVariant,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                      {isTh ? 'เวลาปลุกปัจจุบัน:' : 'Current Alarm Time:'}
                    </Text>
                    <Pressable
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: theme.primaryContainer,
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 8,
                        borderWidth: 1.5,
                        borderColor: theme.outline,
                      }}
                      onPress={() => {
                        const [h, m] = (db.profile.alarm?.time ?? '07:00').split(':');
                        setCustomAlarmHours(h || '07');
                        setCustomAlarmMinutes(m || '00');
                        setAlarmRepeatDays(db.profile.alarm?.days ?? [1, 2, 3, 4, 5, 6, 7]);
                        setCustomAlarmModalOpen(true);
                      }}
                    >
                      <AppIcon name="clock" size={14} color={theme.onPrimaryContainer} />
                      <Text style={{ color: theme.onPrimaryContainer, fontSize: 15, fontWeight: '900' }}>
                        {db.profile.alarm?.time ?? '07:00'}
                      </Text>
                      <AppIcon name="edit" size={12} color={theme.onPrimaryContainer} />
                    </Pressable>
                  </View>

                  {/* Stepper Buttons */}
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                    <Pressable
                      style={[
                        styles.timeChip,
                        {
                          backgroundColor: theme.card,
                          borderColor: theme.border,
                          flex: 1,
                          alignItems: 'center',
                        },
                      ]}
                      onPress={() => adjustAlarmTime(-1, 0)}
                    >
                      <Text style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>-1 ชม.</Text>
                    </Pressable>
                    <Pressable
                      style={[
                        styles.timeChip,
                        {
                          backgroundColor: theme.card,
                          borderColor: theme.border,
                          flex: 1,
                          alignItems: 'center',
                        },
                      ]}
                      onPress={() => adjustAlarmTime(0, -5)}
                    >
                      <Text style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>-5 นาที</Text>
                    </Pressable>
                    <Pressable
                      style={[
                        styles.timeChip,
                        {
                          backgroundColor: theme.card,
                          borderColor: theme.border,
                          flex: 1,
                          alignItems: 'center',
                        },
                      ]}
                      onPress={() => adjustAlarmTime(0, 5)}
                    >
                      <Text style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>+5 นาที</Text>
                    </Pressable>
                    <Pressable
                      style={[
                        styles.timeChip,
                        {
                          backgroundColor: theme.card,
                          borderColor: theme.border,
                          flex: 1,
                          alignItems: 'center',
                        },
                      ]}
                      onPress={() => adjustAlarmTime(1, 0)}
                    >
                      <Text style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>+1 ชม.</Text>
                    </Pressable>
                  </View>

                  {/* Sound Test Button */}
                  <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8 }}>
                    <Pressable
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: isAlarmTesting ? theme.warning : theme.primaryContainer,
                        borderColor: isAlarmTesting ? theme.warning : theme.outline,
                        borderWidth: 1.5,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 8,
                      }}
                      onPress={() => {
                        toggleAlarmSoundPreview(!isAlarmTesting);
                      }}
                    >
                      <Text
                        style={{
                          color: isAlarmTesting ? theme.onWarning : theme.onPrimaryContainer,
                          fontSize: 11,
                          fontWeight: '800',
                        }}
                      >
                        {isAlarmTesting ? (isTh ? '⏹ หยุดทดสอบเสียงปลุก' : '⏹ Stop Alarm Test') : (isTh ? '🔊 ทดสอบเสียงนาฬิกาปลุก' : '🔊 Test Alarm Sound')}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>

              {/* Same-Time Alarm & Reminder Conflict Info */}
              {alarmReminderConflicts.length > 0 && (
                <View
                  style={{
                    backgroundColor: theme.primaryContainer,
                    borderColor: theme.outline,
                    borderWidth: 1,
                    borderRadius: 10,
                    padding: 10,
                    marginTop: 10,
                  }}
                >
                  <Text style={{ color: theme.onPrimaryContainer, fontSize: 11.5, lineHeight: 17, fontWeight: '700' }}>
                    {isTh
                      ? `ℹ เวลาปลุก (${db.profile.alarm?.time}) ตรงกับเวลาแจ้งเตือนเควส — ระบบจะเปิดเฉพาะหน้าปลุกและระงับแจ้งเตือนธรรมดาในนาทีนั้นให้อัตโนมัติเพื่อไม่ให้ซ้อนกัน`
                      : `ℹ Alarm (${db.profile.alarm?.time}) matches a reminder slot — Awakened automatically suppresses the duplicate reminder so only the alarm rings.`}
                  </Text>
                </View>
              )}

              {/* 3 Time-of-Day Reminders: เช้า / เที่ยง / เย็น */}
              <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700', marginTop: 14, marginBottom: 6 }}>
                {isTh ? 'การแจ้งเตือนเควสประจำวัน (เช้า / เที่ยง / เย็น — แยกแชนเนล ไม่ใช้เสียงปลุก):' : 'Daily Quest Reminders (Morning / Noon / Evening — separate reminder channel):'}
              </Text>

              {/* Morning (เช้า - 08:00) */}
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: theme.bgSecondary,
                  padding: 10,
                  borderRadius: 10,
                  marginBottom: 6,
                  borderWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                    🌅 {isTh ? 'แจ้งเตือนเควสตอนเช้า (08:00)' : 'Morning Quest Reminder (08:00)'}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 10 }}>
                    {isTh ? 'เริ่มทำภารกิจรายวันเพื่อสะสมแต้ม XP' : 'Start your daily quests and earn XP'}
                  </Text>
                </View>
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[
                    styles.togglePill,
                    {
                      backgroundColor:
                        db.profile.notifications?.enabled &&
                        db.profile.notifications?.morningReminderEnabled
                          ? theme.switchTrackOn
                          : theme.switchTrackOff,
                      borderWidth: 1.5,
                      borderColor:
                        db.profile.notifications?.enabled &&
                        db.profile.notifications?.morningReminderEnabled
                          ? theme.outline
                          : theme.outlineVariant,
                    },
                  ]}
                  onPress={() => {
                    void handleToggleReminderSlot('morningReminderEnabled');
                  }}
                >
                  <Text
                    style={{
                      color:
                        db.profile.notifications?.enabled &&
                        db.profile.notifications?.morningReminderEnabled
                          ? theme.onSwitchOn
                          : theme.onSwitchOff,
                      fontSize: 11,
                      fontWeight: '900',
                    }}
                  >
                    {db.profile.notifications?.enabled && db.profile.notifications?.morningReminderEnabled
                      ? 'ON'
                      : 'OFF'}
                  </Text>
                </AnimatedPressable>
              </View>

              {/* Noon (เที่ยง - 12:00) */}
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: theme.bgSecondary,
                  padding: 10,
                  borderRadius: 10,
                  marginBottom: 6,
                  borderWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                    ☀️ {isTh ? 'แจ้งเตือนเควสตอนเที่ยง (12:00)' : 'Noon Quest Reminder (12:00)'}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 10 }}>
                    {isTh ? 'เช็กความคืบหน้าระหว่างวัน บันทึกมื้อเที่ยง & ดื่มน้ำ' : 'Midday check-in, log lunch & hydrate'}
                  </Text>
                </View>
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[
                    styles.togglePill,
                    {
                      backgroundColor:
                        db.profile.notifications?.enabled &&
                        db.profile.notifications?.noonReminderEnabled !== false
                          ? theme.switchTrackOn
                          : theme.switchTrackOff,
                      borderWidth: 1.5,
                      borderColor:
                        db.profile.notifications?.enabled &&
                        db.profile.notifications?.noonReminderEnabled !== false
                          ? theme.outline
                          : theme.outlineVariant,
                    },
                  ]}
                  onPress={() => {
                    void handleToggleReminderSlot('noonReminderEnabled');
                  }}
                >
                  <Text
                    style={{
                      color:
                        db.profile.notifications?.enabled &&
                        db.profile.notifications?.noonReminderEnabled !== false
                          ? theme.onSwitchOn
                          : theme.onSwitchOff,
                      fontSize: 11,
                      fontWeight: '900',
                    }}
                  >
                    {db.profile.notifications?.enabled && db.profile.notifications?.noonReminderEnabled !== false
                      ? 'ON'
                      : 'OFF'}
                  </Text>
                </AnimatedPressable>
              </View>

              {/* Evening (เย็น - 20:00) */}
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: theme.bgSecondary,
                  padding: 10,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                    🌙 {isTh ? 'แจ้งเตือนเควสตอนค่ำ (20:00)' : 'Evening Check-in (20:00)'}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 10 }}>
                    {isTh ? 'สรุปภารกิจก่อนหมดวันเพื่อรักษา Daily Streak' : 'Complete remaining quests to protect Streak'}
                  </Text>
                </View>
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[
                    styles.togglePill,
                    {
                      backgroundColor:
                        db.profile.notifications?.enabled &&
                        db.profile.notifications?.eveningReminderEnabled
                          ? theme.switchTrackOn
                          : theme.switchTrackOff,
                      borderWidth: 1.5,
                      borderColor:
                        db.profile.notifications?.enabled &&
                        db.profile.notifications?.eveningReminderEnabled
                          ? theme.outline
                          : theme.outlineVariant,
                    },
                  ]}
                  onPress={() => {
                    void handleToggleReminderSlot('eveningReminderEnabled');
                  }}
                >
                  <Text
                    style={{
                      color:
                        db.profile.notifications?.enabled &&
                        db.profile.notifications?.eveningReminderEnabled
                          ? theme.onSwitchOn
                          : theme.onSwitchOff,
                      fontSize: 11,
                      fontWeight: '900',
                    }}
                  >
                    {db.profile.notifications?.enabled && db.profile.notifications?.eveningReminderEnabled
                      ? 'ON'
                      : 'OFF'}
                  </Text>
                </AnimatedPressable>
              </View>

              {/* Doze Mode & Battery Optimization Guidance (Rule 8) */}
              <View
                style={{
                  backgroundColor: theme.bgSecondary,
                  borderColor: theme.border,
                  borderWidth: 1,
                  borderRadius: 10,
                  padding: 10,
                  marginTop: 12,
                }}
              >
                <View style={styles.headerRowBetween}>
                  <Text style={{ color: theme.text, fontSize: 12, fontWeight: '800', flex: 1, marginRight: 8 }}>
                    {isTh ? '🔋 โหมดประหยัดแบตเตอรี่ / Doze Mode' : '🔋 Battery Optimization / Doze Mode'}
                  </Text>
                  <View
                    style={[
                      styles.notifBadge,
                      {
                        backgroundColor: permDiag.ignoringBatteryOptimizations
                          ? theme.successContainer
                          : theme.surfaceVariant,
                        borderColor: permDiag.ignoringBatteryOptimizations
                          ? theme.success
                          : theme.outlineVariant,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: permDiag.ignoringBatteryOptimizations
                          ? theme.onSuccessContainer
                          : theme.onSurfaceVariant,
                        fontSize: 10,
                        fontWeight: '900',
                      }}
                    >
                      {permDiag.ignoringBatteryOptimizations
                        ? isTh
                          ? '✓ ไม่จำกัดแบต'
                          : '✓ Unrestricted'
                        : isTh
                        ? 'แนะนำปรับตั้งค่า'
                        : 'Optimized'}
                    </Text>
                  </View>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 11, lineHeight: 16, marginTop: 6 }}>
                  {isTh
                    ? 'นาฬิกาปลุกใช้ Exact Alarm (setAlarmClock) ที่รองรับ Doze Mode แต่ในเครื่องบางรุ่น (Xiaomi, Samsung, OPPO, Vivo, Huawei) หากปลุกไม่ตรงเวลาหรือเงียบตอนพักจอ แนะนำตั้งค่าแบตเตอรี่ของ Awakened เป็น "ไม่จำกัด (Unrestricted)"'
                    : 'Alarms use setAlarmClock() for Doze compatibility. On Xiaomi, Samsung, OPPO, Vivo, or Huawei devices, set Battery usage to "Unrestricted" if background alarms are delayed.'}
                </Text>
                <Pressable
                  style={{
                    marginTop: 8,
                    alignSelf: 'flex-start',
                    backgroundColor: theme.surface,
                    borderColor: theme.outline,
                    borderWidth: 1.5,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                  }}
                  onPress={() => scheduler.openBatteryOptimizationSettings()}
                >
                  <Text style={{ color: theme.onSurface, fontSize: 11, fontWeight: '800' }}>
                    {isTh ? '⚙ ตั้งค่าการประหยัดแบตเตอรี่' : '⚙ Battery Settings'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Sub-Tab 4: 4 Widgets + All-in-One */}
          {settingsSubTab === 'widgets' && (
            <View style={{ marginTop: 4 }}>
              <Text style={{ color: theme.textSecondary, fontSize: 12, lineHeight: 18, marginBottom: 10 }}>
                {isTh
                  ? 'คุณสามารถแยกเพิ่มวิดเจ็ต 4 แบบลงหน้าจอมือถือได้ตามต้องการ หรือกดค้างที่หน้าจอหลักของโทรศัพท์เพื่อเพิ่มวิดเจ็ต'
                  : 'Add any of the 4 dedicated widgets directly to your home screen or long-press your home screen.'}
              </Text>

              {/* 4 Separate Widgets */}
              <View style={{ gap: 8 }}>
                {/* 1. Daily Quests Widget */}
                <View
                  style={{
                    backgroundColor: theme.bgSecondary,
                    borderColor: theme.border,
                    borderWidth: 1,
                    borderRadius: 10,
                    padding: 10,
                  }}
                >
                  <View style={styles.headerRowBetween}>
                    <View style={styles.inlineIconRow}>
                      <AppIcon name="quest" size={15} color={theme.secondary} />
                      <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}>
                        {isTh ? '1. วิดเจ็ต เควสประจำวัน' : '1. Daily Quests Widget'}
                      </Text>
                    </View>
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline, paddingVertical: 4, paddingHorizontal: 10 }]}
                      onPress={async () => {
                        const res = await requestPinWidget('quests');
                        setWidgetFeedback(
                          res
                            ? isTh ? '✓ ส่งคำขอเพิ่มวิดเจ็ตเควสประจำวันแล้ว' : '✓ Daily Quests widget pinned'
                            : isTh ? 'คุณสามารถกดค้างที่หน้าจอหลักเพื่อเพิ่มวิดเจ็ต Awakened Daily Quests' : 'Long-press home screen to add Awakened Quests widget'
                        );
                        setTimeout(() => setWidgetFeedback(null), 4000);
                      }}
                    >
                      <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 11 }}>
                        {isTh ? '+ เพิ่มวิดเจ็ต' : '+ Add Widget'}
                      </Text>
                    </AnimatedPressable>
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 4 }}>
                    {isTh ? 'แสดงรายการภารกิจวันนี้ ว่ามีเควสอะไรบ้าง และสถานะสำเร็จแล้วกี่ข้อ' : 'Shows today’s quest list and completed progress'}
                  </Text>
                </View>

                {/* 2. Clock Widget */}
                <View
                  style={{
                    backgroundColor: theme.bgSecondary,
                    borderColor: theme.border,
                    borderWidth: 1,
                    borderRadius: 10,
                    padding: 10,
                  }}
                >
                  <View style={styles.headerRowBetween}>
                    <View style={styles.inlineIconRow}>
                      <AppIcon name="clock" size={15} color={theme.secondary} />
                      <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}>
                        {isTh ? '2. วิดเจ็ต นาฬิกา & การแจ้งเตือน' : '2. Clock & Alerts Widget'}
                      </Text>
                    </View>
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline, paddingVertical: 4, paddingHorizontal: 10 }]}
                      onPress={async () => {
                        const res = await requestPinWidget('clock');
                        setWidgetFeedback(
                          res
                            ? isTh ? '✓ ส่งคำขอเพิ่มวิดเจ็ตนาฬิกาแล้ว' : '✓ Clock widget pinned'
                            : isTh ? 'คุณสามารถกดค้างที่หน้าจอหลักเพื่อเพิ่มวิดเจ็ต Awakened Clock' : 'Long-press home screen to add Awakened Clock widget'
                        );
                        setTimeout(() => setWidgetFeedback(null), 4000);
                      }}
                    >
                      <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 11 }}>
                        {isTh ? '+ เพิ่มวิดเจ็ต' : '+ Add Widget'}
                      </Text>
                    </AnimatedPressable>
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 4 }}>
                    {isTh ? 'แสดงเวลาปัจจุบัน เวลาที่ตั้งปลุก และรอบเตือนภารกิจ (เช้า 08:00 | เที่ยง 12:00 | เย็น 20:00)' : 'Shows clock time, alarm time, and quest notification schedules'}
                  </Text>
                </View>

                {/* 3. Calorie Summary Widget */}
                <View
                  style={{
                    backgroundColor: theme.bgSecondary,
                    borderColor: theme.border,
                    borderWidth: 1,
                    borderRadius: 10,
                    padding: 10,
                  }}
                >
                  <View style={styles.headerRowBetween}>
                    <View style={styles.inlineIconRow}>
                      <Text style={{ fontSize: 14 }}>🔥</Text>
                      <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}>
                        {isTh ? '3. วิดเจ็ต สรุปแคลอรี่' : '3. Calorie Summary Widget'}
                      </Text>
                    </View>
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline, paddingVertical: 4, paddingHorizontal: 10 }]}
                      onPress={async () => {
                        const res = await requestPinWidget('calorie');
                        setWidgetFeedback(
                          res
                            ? isTh ? '✓ ส่งคำขอเพิ่มวิดเจ็ตสรุปแคลอรี่แล้ว' : '✓ Calorie widget pinned'
                            : isTh ? 'คุณสามารถกดค้างที่หน้าจอหลักเพื่อเพิ่มวิดเจ็ต Awakened Calories' : 'Long-press home screen to add Awakened Calorie widget'
                        );
                        setTimeout(() => setWidgetFeedback(null), 4000);
                      }}
                    >
                      <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 11 }}>
                        {isTh ? '+ เพิ่มวิดเจ็ต' : '+ Add Widget'}
                      </Text>
                    </AnimatedPressable>
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 4 }}>
                    {isTh ? 'แสดงแคลอรี่ที่บริโภค / เผาผลาญ ปริมาณน้ำดื่ม และสารอาหาร คาร์บ/โปรตีน/ไขมัน' : 'Shows consumed & burned kcal, water intake, and macros'}
                  </Text>
                </View>

                {/* 4. Trophy Room Widget */}
                <View
                  style={{
                    backgroundColor: theme.bgSecondary,
                    borderColor: theme.border,
                    borderWidth: 1,
                    borderRadius: 10,
                    padding: 10,
                  }}
                >
                  <View style={styles.headerRowBetween}>
                    <View style={styles.inlineIconRow}>
                      <AppIcon name="trophy" size={15} color={theme.warning} />
                      <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}>
                        {isTh ? '4. วิดเจ็ต ถ้วยรางวัล' : '4. Trophy Room Widget'}
                      </Text>
                    </View>
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline, paddingVertical: 4, paddingHorizontal: 10 }]}
                      onPress={async () => {
                        const res = await requestPinWidget('trophy');
                        setWidgetFeedback(
                          res
                            ? isTh ? '✓ ส่งคำขอเพิ่มวิดเจ็ตถ้วยรางวัลแล้ว' : '✓ Trophy widget pinned'
                            : isTh ? 'คุณสามารถกดค้างที่หน้าจอหลักเพื่อเพิ่มวิดเจ็ต Awakened Trophies' : 'Long-press home screen to add Awakened Trophy widget'
                        );
                        setTimeout(() => setWidgetFeedback(null), 4000);
                      }}
                    >
                      <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 11 }}>
                        {isTh ? '+ เพิ่มวิดเจ็ต' : '+ Add Widget'}
                      </Text>
                    </AnimatedPressable>
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 4 }}>
                    {isTh ? 'แสดงจำนวนถ้วยรางวัลที่ปลดล็อกแล้ว แยกตามระดับ Bronze / Silver / Gold / Legend' : 'Shows unlocked trophies breakdown by tier'}
                  </Text>
                </View>
              </View>

              {/* Extra Shortcuts */}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[
                    styles.primaryBtn,
                    {
                      flex: 1,
                      backgroundColor: theme.primaryContainer,
                      borderColor: theme.outline,
                      borderWidth: 1.5,
                      alignItems: 'center',
                    },
                  ]}
                  onPress={async () => {
                    const res = await requestPinWidget('all');
                    setWidgetFeedback(
                      res
                        ? isTh ? '✓ ส่งคำขอเพิ่มวิดเจ็ตรวมแล้ว' : '✓ All-in-one widget pinned'
                        : isTh ? 'คุณสามารถกดค้างที่หน้าจอหลักเพื่อเพิ่มวิดเจ็ต' : 'Long-press to add widget'
                    );
                    setTimeout(() => setWidgetFeedback(null), 4000);
                  }}
                >
                  <View style={styles.inlineIconRow}>
                    <AppIcon name="bolt" size={13} color={theme.onPrimaryContainer} />
                    <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900', fontSize: 11 }}>
                      {isTh ? 'วิดเจ็ตรวมทั้งหมด' : 'All-in-One Widget'}
                    </Text>
                  </View>
                </AnimatedPressable>

                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[
                    styles.primaryBtn,
                    {
                      flex: 1,
                      backgroundColor: theme.warningContainer,
                      borderColor: theme.warning,
                      borderWidth: 1.5,
                      alignItems: 'center',
                    },
                  ]}
                  onPress={async () => {
                    const res = await requestPinShortcut(
                      db.profile.displayName,
                      db.profile.avatarUri ?? null
                    );
                    setShortcutFeedback(
                      res
                        ? isTh ? '✓ สร้างไอคอนโปรไฟล์บนหน้าจอหลักแล้ว' : '✓ Profile icon pinned'
                        : isTh ? 'อุปกรณ์นี้ไม่รองรับการปักหมุดไอคอนอัตโนมัติ' : 'Not supported on launcher'
                    );
                    setTimeout(() => setShortcutFeedback(null), 4000);
                  }}
                >
                  <View style={styles.inlineIconRow}>
                    <AppIcon name="user" size={13} color={theme.onWarningContainer} />
                    <Text style={{ color: theme.onWarningContainer, fontWeight: '900', fontSize: 11 }}>
                      {isTh ? 'ปักหมุดไอคอนโปรไฟล์' : 'Pin Profile Icon'}
                    </Text>
                  </View>
                </AnimatedPressable>
              </View>

              {(widgetFeedback || shortcutFeedback) && (
                <Text style={{ color: theme.success, fontSize: 11, fontWeight: '700', marginTop: 8 }}>
                  {widgetFeedback || shortcutFeedback}
                </Text>
              )}
            </View>
          )}
        </AnimatedCard>
      )}

      {/* 6. Health Disclaimer & Open-Source Credits (Profile Footer / More) */}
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
                {isTh ? 'เพิ่มเติม (ข้อจำกัดความรับผิดชอบ)' : 'More & Health Disclaimer'}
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
                  ? isTh
                    ? '✓ อ่านแล้ว'
                    : '✓ Read'
                  : isTh
                  ? 'ยืนยันการอ่าน'
                  : 'Acknowledge'}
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
            {strings.profile.disclaimerBody}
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
              Awakened v0.10.8 · Open-Source Licenses: React Native & Expo (MIT), AsyncStorage & SQLite (MIT), React Native SVG (MIT), Vector Icons sourced from FreeIcons.io (Iconly Essential & Free Vector Sets), Thai Food Nutrition Reference (Public Domain / DOH Estimation).
            </Text>
          </View>
        </AnimatedCard>
      )}

      </ScrollView>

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
                {isTh ? 'เลือกรูปโปรไฟล์' : 'Choose Profile Picture'}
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
                  {isTh ? 'เลือกรูปจากเครื่อง / แกลเลอรี' : 'Choose from Device / Gallery'}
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
                  {isTh ? 'ลบรูปโปรไฟล์ (ใช้อวตารเริ่มต้น)' : 'Remove Custom Avatar'}
                </Text>
              </AnimatedPressable>
            )}

            <Pressable
              style={{ marginTop: 14, alignItems: 'center', padding: 8 }}
              onPress={() => setAvatarModalOpen(false)}
            >
              <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                {isTh ? 'ยกเลิก' : 'Cancel'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Custom Alarm Time Picker Modal (Mobile Phone Style) */}
      <Modal
        visible={customAlarmModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          toggleAlarmSoundPreview(false);
          setCustomAlarmModalOpen(false);
        }}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.card, borderColor: theme.border, maxHeight: '90%' },
            ]}
          >
            <View style={styles.headerRowBetween}>
              <View style={styles.inlineIconRow}>
                <Text style={{ fontSize: 18 }}>⏰</Text>
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {isTh ? 'ตั้งนาฬิกาปลุกภารกิจ' : 'Mission Alarm Clock'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  toggleAlarmSoundPreview(false);
                  setCustomAlarmModalOpen(false);
                }}
              >
                <Text style={{ color: theme.textMuted, fontSize: 18, padding: 4 }}>✕</Text>
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Big Digital Clock Display (Touch Hour or Minute like phone clock) */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginVertical: 12,
                  padding: 10,
                  backgroundColor: theme.bgSecondary,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: theme.outlineVariant,
                }}
              >
                <Pressable
                  style={{
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                    borderRadius: 12,
                    backgroundColor: alarmTimeTab === 'hour' ? theme.primaryContainer : 'transparent',
                    borderWidth: 2,
                    borderColor: alarmTimeTab === 'hour' ? theme.outline : 'transparent',
                  }}
                  onPress={() => setAlarmTimeTab('hour')}
                >
                  <Text
                    style={{
                      color: alarmTimeTab === 'hour' ? theme.onPrimaryContainer : theme.text,
                      fontSize: 42,
                      fontWeight: '900',
                    }}
                  >
                    {customAlarmHours.padStart(2, '0')}
                  </Text>
                  <Text
                    style={{
                      color: alarmTimeTab === 'hour' ? theme.onPrimaryContainer : theme.textMuted,
                      fontSize: 10,
                      fontWeight: '800',
                      textAlign: 'center',
                    }}
                  >
                    {isTh ? 'ชั่วโมง' : 'HOUR'}
                  </Text>
                </Pressable>

                <Text
                  style={{
                    color: theme.textSecondary,
                    fontSize: 36,
                    fontWeight: '900',
                    marginHorizontal: 8,
                    paddingBottom: 14,
                  }}
                >
                  :
                </Text>

                <Pressable
                  style={{
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                    borderRadius: 12,
                    backgroundColor: alarmTimeTab === 'minute' ? theme.primaryContainer : 'transparent',
                    borderWidth: 2,
                    borderColor: alarmTimeTab === 'minute' ? theme.outline : 'transparent',
                  }}
                  onPress={() => setAlarmTimeTab('minute')}
                >
                  <Text
                    style={{
                      color: alarmTimeTab === 'minute' ? theme.onPrimaryContainer : theme.text,
                      fontSize: 42,
                      fontWeight: '900',
                    }}
                  >
                    {customAlarmMinutes.padStart(2, '0')}
                  </Text>
                  <Text
                    style={{
                      color: alarmTimeTab === 'minute' ? theme.onPrimaryContainer : theme.textMuted,
                      fontSize: 10,
                      fontWeight: '800',
                      textAlign: 'center',
                    }}
                  >
                    {isTh ? 'นาที' : 'MIN'}
                  </Text>
                </Pressable>
              </View>

              {/* Hour / Minute Selection Views */}
              {alarmTimeTab === 'hour' ? (
                <View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                      {isTh ? 'เลือกชั่วโมง (00 - 23):' : 'Select Hour (00 - 23):'}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <Pressable
                        style={[styles.timeChip, { backgroundColor: theme.bgSecondary, borderColor: theme.border }]}
                        onPress={() => {
                          const h = (Number(customAlarmHours) - 1 + 24) % 24;
                          setCustomAlarmHours(String(h).padStart(2, '0'));
                        }}
                      >
                        <Text style={{ color: theme.text, fontWeight: '900' }}>-1 ชม.</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.timeChip, { backgroundColor: theme.bgSecondary, borderColor: theme.border }]}
                        onPress={() => {
                          const h = (Number(customAlarmHours) + 1) % 24;
                          setCustomAlarmHours(String(h).padStart(2, '0'));
                        }}
                      >
                        <Text style={{ color: theme.text, fontWeight: '900' }}>+1 ชม.</Text>
                      </Pressable>
                    </View>
                  </View>

                  {/* 24 Hour Grid */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map((hh) => {
                      const sel = customAlarmHours === hh;
                      return (
                        <Pressable
                          key={hh}
                          style={{
                            width: '14.5%',
                            aspectRatio: 1.2,
                            borderRadius: 8,
                            backgroundColor: sel ? theme.primary : theme.bgSecondary,
                            borderColor: sel ? theme.outline : theme.border,
                            borderWidth: 1,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          onPress={() => {
                            setCustomAlarmHours(hh);
                            setAlarmTimeTab('minute');
                          }}
                        >
                          <Text
                            style={{
                              color: sel ? theme.onPrimary : theme.text,
                              fontSize: 12,
                              fontWeight: '800',
                            }}
                          >
                            {hh}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : (
                <View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                      {isTh ? 'เลือกนาที (00 - 59):' : 'Select Minute (00 - 59):'}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <Pressable
                        style={[styles.timeChip, { backgroundColor: theme.bgSecondary, borderColor: theme.border }]}
                        onPress={() => {
                          const m = (Number(customAlarmMinutes) - 1 + 60) % 60;
                          setCustomAlarmMinutes(String(m).padStart(2, '0'));
                        }}
                      >
                        <Text style={{ color: theme.text, fontWeight: '900' }}>-1</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.timeChip, { backgroundColor: theme.bgSecondary, borderColor: theme.border }]}
                        onPress={() => {
                          const m = (Number(customAlarmMinutes) + 1) % 60;
                          setCustomAlarmMinutes(String(m).padStart(2, '0'));
                        }}
                      >
                        <Text style={{ color: theme.text, fontWeight: '900' }}>+1</Text>
                      </Pressable>
                    </View>
                  </View>

                  {/* Minute Increments Grid */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].map((mm) => {
                      const sel = customAlarmMinutes === mm;
                      return (
                        <Pressable
                          key={mm}
                          style={{
                            width: '23%',
                            aspectRatio: 1.5,
                            borderRadius: 8,
                            backgroundColor: sel ? theme.primary : theme.bgSecondary,
                            borderColor: sel ? theme.outline : theme.border,
                            borderWidth: 1,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          onPress={() => setCustomAlarmMinutes(mm)}
                        >
                          <Text
                            style={{
                              color: sel ? theme.onPrimary : theme.text,
                              fontSize: 13,
                              fontWeight: '800',
                            }}
                          >
                            :{mm}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Repeat Days (เหมือนการตั้งนาฬิกาในมือถือ) */}
              <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700', marginTop: 6, marginBottom: 6 }}>
                {isTh ? 'ทำซ้ำในวัน:' : 'Repeat on Days:'}
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                {[
                  { id: 1, th: 'จ', en: 'M' },
                  { id: 2, th: 'อ', en: 'T' },
                  { id: 3, th: 'พ', en: 'W' },
                  { id: 4, th: 'พฤ', en: 'T' },
                  { id: 5, th: 'ศ', en: 'F' },
                  { id: 6, th: 'ส', en: 'S' },
                  { id: 7, th: 'อา', en: 'S' },
                ].map((day) => {
                  const sel = alarmRepeatDays.includes(day.id);
                  return (
                    <Pressable
                      key={day.id}
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 19,
                        backgroundColor: sel ? theme.primary : theme.bgSecondary,
                        borderColor: sel ? theme.outline : theme.border,
                        borderWidth: 1,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      onPress={() => {
                        if (sel) {
                          setAlarmRepeatDays(alarmRepeatDays.filter((d) => d !== day.id));
                        } else {
                          setAlarmRepeatDays([...alarmRepeatDays, day.id]);
                        }
                      }}
                    >
                      <Text
                        style={{
                          color: sel ? theme.onPrimary : theme.text,
                          fontSize: 12,
                          fontWeight: '800',
                        }}
                      >
                        {isTh ? day.th : day.en}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* System Alarm Sound & Test */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 10,
                  backgroundColor: theme.bgSecondary,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: theme.border,
                  marginVertical: 8,
                }}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                    {isTh ? '🔊 เสียงนาฬิกาปลุกของระบบ' : '🔊 System Alarm Sound'}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 10 }}>
                    {isTh ? 'ใช้เสียงปลุกจริงระดับ USAGE_ALARM ของเครื่อง' : 'Plays genuine Android alarm sound'}
                  </Text>
                </View>
                <Pressable
                  style={{
                    backgroundColor: isAlarmTesting ? theme.warning : theme.primaryContainer,
                    borderColor: isAlarmTesting ? theme.warning : theme.outline,
                    borderWidth: 1.5,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 8,
                  }}
                  onPress={() => {
                    toggleAlarmSoundPreview(!isAlarmTesting);
                  }}
                >
                  <Text
                    style={{
                      color: isAlarmTesting ? theme.onWarning : theme.onPrimaryContainer,
                      fontSize: 11,
                      fontWeight: '800',
                    }}
                  >
                    {isAlarmTesting ? (isTh ? '⏹ หยุดเสียง' : '⏹ Stop') : (isTh ? '▶ ทดสอบเสียง' : '▶ Test Sound')}
                  </Text>
                </Pressable>
              </View>

              {/* Save Button */}
              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: theme.primary, borderColor: theme.outline, alignItems: 'center', marginTop: 10 },
                ]}
                onPress={() => {
                  toggleAlarmSoundPreview(false);
                  const finalTime = `${customAlarmHours.padStart(2, '0')}:${customAlarmMinutes.padStart(2, '0')}`;
                  updateProfile({
                    alarm: {
                      enabled: true,
                      time: finalTime,
                      days: alarmRepeatDays,
                    },
                  });
                  setCustomAlarmModalOpen(false);
                }}
              >
                <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 13 }}>
                  {isTh
                    ? `✓ บันทึกเวลาปลุก (${customAlarmHours.padStart(2, '0')}:${customAlarmMinutes.padStart(2, '0')})`
                    : `✓ Save Alarm (${customAlarmHours.padStart(2, '0')}:${customAlarmMinutes.padStart(2, '0')})`}
                </Text>
              </AnimatedPressable>

              <Pressable
                style={{ marginTop: 8, alignItems: 'center', padding: 6 }}
                onPress={() => {
                  toggleAlarmSoundPreview(false);
                  setCustomAlarmModalOpen(false);
                }}
              >
                <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                  {isTh ? 'ยกเลิก' : 'Cancel'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* App Lock Manager Modal */}
      <Modal
        visible={appLockModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAppLockModalOpen(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <View style={styles.headerRowBetween}>
              <View style={styles.inlineIconRow}>
                <AppIcon name="lock" size={18} color={theme.secondary} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {isTh ? 'ระบบล็อกแอป (App Lock)' : 'App Lock Manager'}
                </Text>
              </View>
              <Pressable onPress={() => setAppLockModalOpen(false)}>
                <Text style={{ color: theme.textMuted, fontSize: 16 }}>✕</Text>
              </Pressable>
            </View>

            {/* Mode 1: Already Set -> Manage / Turn Off / Change PIN */}
            {lockEnabled && appLockStep === 'manage' ? (
              <View style={{ marginTop: 12 }}>
                <View
                  style={{
                    backgroundColor: theme.successContainer,
                    borderColor: theme.success,
                    borderWidth: 1,
                    borderRadius: 10,
                    padding: 10,
                    marginBottom: 12,
                  }}
                >
                  <Text style={{ color: theme.onSuccessContainer, fontSize: 12, fontWeight: '800' }}>
                    {isTh
                      ? `✓ กำลังเปิดใช้งานการล็อกแอปด้วยรหัส PIN (${db.profile.appLockPinLength ?? 4} หลัก)`
                      : `✓ App Lock is currently ENABLED (${db.profile.appLockPinLength ?? 4}-digit PIN)`}
                  </Text>
                  <Text style={{ color: theme.onSuccessContainer, fontSize: 11, marginTop: 2 }}>
                    {isTh
                      ? 'ระบบเก็บรหัสแบบ Salted SHA-256 และมีรหัสกู้คืน (Recovery Code) สำหรับกรณีลืมรหัส'
                      : 'Secured with Salted SHA-256 and offline Recovery Code.'}
                  </Text>
                </View>

                {!pinVerified ? (
                  <View style={{ alignItems: 'center' }}>
                    <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '700', marginBottom: 6, textAlign: 'center' }}>
                      {isTh
                        ? `กรอกรหัส PIN ปัจจุบัน (${db.profile.appLockPinLength ?? 4} หลัก)`
                        : `Enter current ${db.profile.appLockPinLength ?? 4}-digit PIN`}
                    </Text>

                    <BankPinDots
                      pinLength={(db.profile.appLockPinLength ?? 4) as 4 | 6}
                      filledCount={verifyCurrentPin.length}
                      theme={theme}
                      isError={Boolean(appLockError)}
                      size={14}
                    />

                    {appLockError ? (
                      <Text style={{ color: theme.danger, fontSize: 11, fontWeight: '700', textAlign: 'center', marginVertical: 4 }}>
                        {appLockError}
                      </Text>
                    ) : (
                      <View style={{ height: 18 }} />
                    )}

                    <View style={{ marginVertical: 6 }}>
                      <BankPinPad
                        compact
                        theme={theme}
                        soundEnabled={db.profile.soundEnabled}
                        leftActionType="clear"
                        leftActionLabel={isTh ? 'ล้าง' : 'Clear'}
                        onLeftActionPress={() => {
                          setAppLockError(null);
                          setVerifyCurrentPin('');
                        }}
                        onDeletePress={() => {
                          setAppLockError(null);
                          setVerifyCurrentPin((p) => p.slice(0, -1));
                        }}
                        onClearLongPress={() => {
                          setAppLockError(null);
                          setVerifyCurrentPin('');
                        }}
                        onDigitPress={(digit) => {
                          const targetLen = db.profile.appLockPinLength ?? 4;
                          setAppLockError(null);
                          const next = verifyCurrentPin + digit;
                          if (next.length <= targetLen) {
                            setVerifyCurrentPin(next);
                            if (next.length === targetLen) {
                              if (verifyPin(next, db.profile)) {
                                setPinVerified(true);
                                setVerifyCurrentPin('');
                              } else {
                                setAppLockError(isTh ? 'รหัส PIN ไม่ถูกต้อง' : 'Incorrect PIN');
                                setTimeout(() => setVerifyCurrentPin(''), 450);
                              }
                            }
                          }
                        }}
                      />
                    </View>
                  </View>
                ) : (
                  <View style={{ gap: 10 }}>
                    {/* Disable App Lock Button */}
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[
                        styles.primaryBtn,
                        {
                          backgroundColor: theme.errorContainer,
                          borderColor: theme.danger,
                          borderWidth: 1.5,
                          alignItems: 'center',
                        },
                      ]}
                      onPress={() => {
                        updateProfile({
                          appLockPin: null,
                          appLockPinHash: null,
                          appLockSalt: null,
                          appLockRecoveryCode: null,
                          appLockBiometricEnabled: false,
                          appLockFailedAttempts: 0,
                          appLockLockedUntilMs: null,
                        });
                        setAppLockSuccessMsg(isTh ? '✓ ปิดใช้งานการล็อกแอปแล้ว' : '✓ App lock disabled');
                        setTimeout(() => {
                          setAppLockModalOpen(false);
                          setPinVerified(false);
                        }, 800);
                      }}
                    >
                      <Text style={{ color: theme.onErrorContainer, fontWeight: '900', fontSize: 13 }}>
                        {isTh ? '🔓 ปิดการใช้งานการล็อกแอป (Disable Lock)' : '🔓 Disable App Lock'}
                      </Text>
                    </AnimatedPressable>

                    {/* Change PIN Button */}
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[
                        styles.primaryBtn,
                        { backgroundColor: theme.primary, borderColor: theme.outline, alignItems: 'center' },
                      ]}
                      onPress={() => {
                        setAppLockStep('enter_pin');
                        setAppLockInputPin('');
                        setAppLockConfirmPin('');
                        setAppLockError(null);
                      }}
                    >
                      <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 13 }}>
                        {isTh ? '🔑 เปลี่ยนรหัส PIN ใหม่ (4 หรือ 6 หลัก)' : '🔑 Change PIN (4 or 6 digits)'}
                      </Text>
                    </AnimatedPressable>

                    {/* Generate New Recovery Code Button */}
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[
                        styles.primaryBtn,
                        {
                          backgroundColor: theme.warningContainer,
                          borderColor: theme.warning,
                          borderWidth: 1.5,
                          alignItems: 'center',
                        },
                      ]}
                      onPress={() => {
                        const newRecovery = generateRecoveryCode();
                        updateProfile({
                          appLockRecoveryCode: newRecovery,
                        });
                        setGeneratedRecoveryCode(newRecovery);
                        setCopiedRecoveryCode(false);
                        setAppLockStep('show_recovery');
                      }}
                    >
                      <Text style={{ color: theme.onWarningContainer, fontWeight: '900', fontSize: 12 }}>
                        {isTh
                          ? '🛡️ ออกรหัสกู้คืนใหม่ (Generate Recovery Code)'
                          : '🛡️ Generate New Recovery Code'}
                      </Text>
                    </AnimatedPressable>

                    {/* Toggle Biometric Unlock */}
                    <Pressable
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: 10,
                        backgroundColor: theme.bgSecondary,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: theme.border,
                      }}
                      onPress={() => {
                        updateProfile({
                          appLockBiometricEnabled: !db.profile.appLockBiometricEnabled,
                        });
                      }}
                    >
                      <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                        {isTh ? 'สแกนลายนิ้วมือ / Biometric' : 'Fingerprint / Biometric'}
                      </Text>
                      <Text
                        style={{
                          color: db.profile.appLockBiometricEnabled ? theme.success : theme.textMuted,
                          fontWeight: '800',
                          fontSize: 12,
                        }}
                      >
                        {db.profile.appLockBiometricEnabled ? (isTh ? 'เปิด' : 'ON') : (isTh ? 'ปิด' : 'OFF')}
                      </Text>
                    </Pressable>

                    {appLockSuccessMsg && (
                      <Text style={{ color: theme.success, fontSize: 12, fontWeight: '800', textAlign: 'center' }}>
                        {appLockSuccessMsg}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            ) : appLockStep === 'show_recovery' && generatedRecoveryCode ? (
              /* Mode 2: Display Recovery Code */
              <View style={{ marginTop: 14, gap: 10 }}>
                <View
                  style={{
                    backgroundColor: theme.warningContainer,
                    borderColor: theme.warning,
                    borderWidth: 1.5,
                    borderRadius: 12,
                    padding: 14,
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Text style={{ color: theme.onWarningContainer, fontSize: 12, fontWeight: '900' }}>
                    {isTh
                      ? '🛡️ รหัสกู้คืนกรณีลืม PIN (Recovery Code)'
                      : '🛡️ Emergency Recovery Code'}
                  </Text>
                  <Text
                    style={{
                      color: theme.onWarningContainer,
                      fontSize: 20,
                      fontWeight: '900',
                      letterSpacing: 1.5,
                      marginVertical: 4,
                    }}
                  >
                    {generatedRecoveryCode}
                  </Text>
                  <Text
                    style={{
                      color: theme.onWarningContainer,
                      fontSize: 11,
                      textAlign: 'center',
                      lineHeight: 16,
                    }}
                  >
                    {isTh
                      ? 'โปรดคัดลอกหรือจดรหัสนี้เก็บไว้ในที่ปลอดภัย! หากคุณลืมรหัส PIN คุณสามารถใช้รหัสนี้ปลดล็อกแอปได้โดยที่ข้อมูลและเลเวลไม่หาย'
                      : 'Save this code in a safe place! If you forget your PIN, you can use this code to unlock the app without losing your data.'}
                  </Text>
                </View>

                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[
                    styles.primaryBtn,
                    {
                      backgroundColor: copiedRecoveryCode ? theme.success : theme.bgSecondary,
                      borderColor: copiedRecoveryCode ? theme.success : theme.outline,
                      borderWidth: 1.5,
                      alignItems: 'center',
                    },
                  ]}
                  onPress={() => {
                    copyToClipboard(generatedRecoveryCode);
                    setCopiedRecoveryCode(true);
                  }}
                >
                  <Text
                    style={{
                      color: copiedRecoveryCode ? theme.onSuccess : theme.secondary,
                      fontWeight: '900',
                      fontSize: 12,
                    }}
                  >
                    {copiedRecoveryCode
                      ? isTh
                        ? '✓ คัดลอกรหัสกู้คืนแล้ว'
                        : '✓ Recovery Code Copied'
                      : isTh
                      ? '📋 คัดลอกรหัสกู้คืน (Copy Recovery Code)'
                      : '📋 Copy Recovery Code'}
                  </Text>
                </AnimatedPressable>

                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: theme.primary, borderColor: theme.outline, alignItems: 'center' },
                  ]}
                  onPress={() => {
                    setAppLockModalOpen(false);
                    setGeneratedRecoveryCode(null);
                  }}
                >
                  <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 13 }}>
                    {isTh ? '✓ จดบันทึกแล้ว เสร็จสิ้น' : '✓ I Saved It — Done'}
                  </Text>
                </AnimatedPressable>
              </View>
            ) : (
              /* Mode 3: Setup New PIN (4 or 6 digits) */
              <View style={{ marginTop: 12 }}>
                {appLockStep === 'enter_pin' && (
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'center',
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    {([4, 6] as const).map((len) => {
                      const active = appLockPinLenChoice === len;
                      return (
                        <Pressable
                          key={len}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                              borderColor: active ? theme.outline : theme.border,
                              paddingVertical: 5,
                              paddingHorizontal: 14,
                            },
                          ]}
                          onPress={() => {
                            setAppLockPinLenChoice(len);
                            setAppLockInputPin('');
                            setAppLockConfirmPin('');
                          }}
                        >
                          <Text
                            style={{
                              color: active ? theme.onStateSelected : theme.textSecondary,
                              fontSize: 11.5,
                              fontWeight: active ? '900' : '700',
                            }}
                          >
                            {isTh ? `รหัส ${len} หลัก` : `${len}-Digit PIN`}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '700', textAlign: 'center', marginBottom: 4 }}>
                  {appLockStep === 'enter_pin'
                    ? isTh
                      ? `กำหนดรหัส PIN ${appLockPinLenChoice} หลักใหม่`
                      : `Enter new ${appLockPinLenChoice}-digit PIN`
                    : isTh
                    ? `ยืนยันรหัส PIN ${appLockPinLenChoice} หลักอีกครั้ง`
                    : `Confirm new ${appLockPinLenChoice}-digit PIN`}
                </Text>

                {/* Banking-Style PIN Dots */}
                <BankPinDots
                  pinLength={appLockPinLenChoice}
                  filledCount={
                    (appLockStep === 'enter_pin' ? appLockInputPin : appLockConfirmPin).length
                  }
                  theme={theme}
                  isError={Boolean(appLockError)}
                  size={14}
                />

                {appLockError ? (
                  <Text style={{ color: theme.danger, fontSize: 11, fontWeight: '700', textAlign: 'center', marginVertical: 4 }}>
                    {appLockError}
                  </Text>
                ) : appLockSuccessMsg ? (
                  <Text style={{ color: theme.success, fontSize: 12, fontWeight: '800', textAlign: 'center', marginVertical: 4 }}>
                    {appLockSuccessMsg}
                  </Text>
                ) : (
                  <View style={{ height: 18 }} />
                )}

                {/* Banking-Style 3x4 PIN Keypad */}
                <View style={{ alignItems: 'center', marginVertical: 6 }}>
                  <BankPinPad
                    compact
                    theme={theme}
                    soundEnabled={db.profile.soundEnabled}
                    leftActionType="clear"
                    leftActionLabel={isTh ? 'ล้าง' : 'Clear'}
                    onLeftActionPress={() => {
                      setAppLockError(null);
                      if (appLockStep === 'enter_pin') {
                        setAppLockInputPin('');
                      } else {
                        setAppLockConfirmPin('');
                      }
                    }}
                    onDeletePress={() => {
                      setAppLockError(null);
                      if (appLockStep === 'enter_pin') {
                        setAppLockInputPin((p) => p.slice(0, -1));
                      } else {
                        setAppLockConfirmPin((p) => p.slice(0, -1));
                      }
                    }}
                    onClearLongPress={() => {
                      setAppLockError(null);
                      if (appLockStep === 'enter_pin') {
                        setAppLockInputPin('');
                      } else {
                        setAppLockConfirmPin('');
                      }
                    }}
                    onDigitPress={(digit) => {
                      setAppLockError(null);
                      if (appLockStep === 'enter_pin') {
                        const next = appLockInputPin + digit;
                        if (next.length <= appLockPinLenChoice) {
                          setAppLockInputPin(next);
                          if (next.length === appLockPinLenChoice) {
                            setTimeout(() => setAppLockStep('confirm_pin'), 150);
                          }
                        }
                      } else {
                        const next = appLockConfirmPin + digit;
                        if (next.length <= appLockPinLenChoice) {
                          setAppLockConfirmPin(next);
                          if (next.length === appLockPinLenChoice) {
                            if (next === appLockInputPin) {
                              const salt = generatePinSalt();
                              const pinHash = hashPin(appLockInputPin, salt);
                              const recoveryCode = generateRecoveryCode();
                              updateProfile({
                                appLockPin: null,
                                appLockPinHash: pinHash,
                                appLockSalt: salt,
                                appLockPinLength: appLockPinLenChoice,
                                appLockRecoveryCode: recoveryCode,
                                appLockBiometricEnabled: appLockBiometricOpt,
                                appLockFailedAttempts: 0,
                                appLockLockedUntilMs: null,
                              });
                              recordAppEvent('event:applock_set', 1);
                              setGeneratedRecoveryCode(recoveryCode);
                              setCopiedRecoveryCode(false);
                              setAppLockInputPin('');
                              setAppLockConfirmPin('');
                              setAppLockStep('show_recovery');
                            } else {
                              setAppLockError(isTh ? 'รหัส PIN ไม่ตรงกัน กรุณากรอกใหม่' : 'PINs do not match, try again');
                              setTimeout(() => setAppLockConfirmPin(''), 450);
                            }
                          }
                        }
                      }
                    }}
                  />
                </View>

                {/* Back / Cancel button */}
                <Pressable
                  style={{ marginTop: 8, alignItems: 'center', padding: 8 }}
                  onPress={() => {
                    if (appLockStep === 'confirm_pin') {
                      setAppLockStep('enter_pin');
                      setAppLockConfirmPin('');
                    } else {
                      setAppLockModalOpen(false);
                    }
                  }}
                >
                  <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                    {appLockStep === 'confirm_pin' ? (isTh ? '← ย้อนกลับ' : '← Back') : (isTh ? 'ยกเลิก' : 'Cancel')}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>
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
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radius.input,
    borderWidth: stroke,
    fontSize: 13,
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.chip,
    borderWidth: 2,
  },
  primaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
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
    fontSize: 12,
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
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  badgeTile: {
    width: '48%',
    flexGrow: 1,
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
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trophyToggleBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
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
