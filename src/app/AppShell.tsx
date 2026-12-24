import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  DeviceEventEmitter,
  Image,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppTheme, getSystemHudTokens, getTheme, radius, stroke } from './theme';
import { APP_VERSION } from './appVersion';
import { ThemeProvider } from './ThemeContext';
import { useAwakened } from '../data/repository';
import { isAppLockEnabled } from '../core/utils/pinSecurity';
import { getWeekdayOneBased } from '../core/utils/dateUtils';
import {
  computeDerivedSystemVitals,
  formatCountdownMMSS,
  getEmergencyRemainingSec,
  isEmergencyExpired,
  resolveEffectiveSystemDisplay,
  shouldDeferSystemOverlayForAlarm,
} from '../core/engine/systemModeEngine';
import { getStarterClassLabel } from '../core/engine/onboardingEngine';
import { getAchievementCatalog } from '../core/engine/achievementEngine';
import { consumePendingWidgetRoute, getInstalledSigningInfo } from '../services/nativeBridge';
import { scheduler } from '../services/scheduler';
import {
  checkForGitHubUpdate,
  getAppUpdateSnapshot,
  setAppUpdateCheckResult,
  shouldAutoCheckUpdate,
  subscribeAppUpdateSnapshot,
} from '../services/appUpdater';
import { fmt, t } from '../l10n/translations';
import { HomeScreen } from '../features/home/HomeScreen';
import { TrackScreen } from '../features/track/TrackScreen';
import { TrainScreen } from '../features/train/TrainScreen';
import { JourneyScreen } from '../features/journey/JourneyScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { AppUpdateModal } from '../features/settings/AppUpdateModal';
import { UiLayoutChooserModal } from '../features/settings/SettingsModals';
import { OnboardingQuestionnaireScreen } from '../features/onboarding/OnboardingQuestionnaireScreen';
import {
  CelebrationOverlay,
  QuickAddFabModal,
} from '../features/components/SystemSharedComponents';
import { AppLockScreen } from '../features/components/AppLockScreen';
import { DripEdge } from '../features/components/InkComponents';
import { CharacterBackdrop } from '../features/characters/CharacterBackdrop';
import { CharacterSvg } from '../features/characters/CharacterSvg';
import { SystemEventModal } from '../features/systemMode/SystemEventModal';
import { SystemStatusModal } from '../features/systemMode/SystemStatusModal';
import {
  AppIcon,
  AppIconName,
} from '../features/components/AppIcons';
import { EmergencyQuestState, LanguageCode } from '../core/engine/types';
import {
  AnimatedPressable,
  AnimatedScreenWrapper,
  FloatingXpToast,
} from '../features/components/AnimatedComponents';

export type NavTab = 'home' | 'track' | 'train' | 'journey' | 'profile';

export interface SubTabRequest<T extends string = string> {
  subTab: T;
  token: number;
}

export interface ProfileDeepLinkRequest {
  window: 'trophies' | 'settings';
  settingsSubTab?: 'privacy' | 'personal_data' | 'notifications' | 'widgets';
  token: number;
}

/**
 * Isolated 1-second timer components so Emergency Quest countdown ticks
 * never trigger full-tree re-renders of AppShell or the active scrolling screen.
 */
const EmergencyStatusChip: React.FC<{
  activeEmergencyQuest: EmergencyQuestState | null;
  statusChipLabel: string;
  hudTokens: ReturnType<typeof getSystemHudTokens>;
  reduceMotion: boolean;
  onPress: () => void;
}> = React.memo(({ activeEmergencyQuest, statusChipLabel, hudTokens, reduceMotion, onPress }) => {
  const [tickNow, setTickNow] = useState(Date.now);
  useEffect(() => {
    if (!activeEmergencyQuest) return;
    setTickNow(Date.now());
    const id = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeEmergencyQuest]);

  const remainingSec = getEmergencyRemainingSec(activeEmergencyQuest, tickNow);
  const running = Boolean(activeEmergencyQuest && !isEmergencyExpired(activeEmergencyQuest, tickNow));

  return (
    <AnimatedPressable
      reduceMotion={reduceMotion}
      style={[
        styles.headerChip,
        {
          backgroundColor: hudTokens.panelFlat,
          borderColor: running ? hudTokens.warning : hudTokens.glowBorder,
        },
      ]}
      onPress={onPress}
    >
      <Text
        style={{
          color: running ? hudTokens.warning : hudTokens.accent,
          fontWeight: '900',
          fontSize: 11,
          letterSpacing: 0.6,
        }}
      >
        {running ? formatCountdownMMSS(remainingSec) : statusChipLabel}
      </Text>
    </AnimatedPressable>
  );
});

const EmergencyBannerStrip: React.FC<{
  activeEmergencyQuest: EmergencyQuestState | null;
  lang: LanguageCode;
  bannerTemplate: string;
  hudTokens: ReturnType<typeof getSystemHudTokens>;
  onPress: () => void;
}> = React.memo(({ activeEmergencyQuest, lang, bannerTemplate, hudTokens, onPress }) => {
  const [tickNow, setTickNow] = useState(Date.now);
  useEffect(() => {
    if (!activeEmergencyQuest) return;
    setTickNow(Date.now());
    const id = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeEmergencyQuest]);

  if (!activeEmergencyQuest || isEmergencyExpired(activeEmergencyQuest, tickNow)) {
    return null;
  }
  const remainingSec = getEmergencyRemainingSec(activeEmergencyQuest, tickNow);

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.emergencyStrip,
        {
          backgroundColor: hudTokens.panelBg,
          borderColor: hudTokens.warning,
        },
      ]}
    >
      <AppIcon name="bolt" size={14} color={hudTokens.warning} />
      <Text
        numberOfLines={1}
        style={{ color: hudTokens.text, fontSize: 11.5, fontWeight: '900', flex: 1 }}
      >
        {lang === 'th' ? activeEmergencyQuest.titleTh : activeEmergencyQuest.titleEn}
      </Text>
      <Text style={{ color: hudTokens.warning, fontSize: 11.5, fontWeight: '900' }}>
        {fmt(bannerTemplate, {
          time: formatCountdownMMSS(remainingSec),
        })}
      </Text>
    </Pressable>
  );
});

export const AppShell: React.FC = () => {
  const {
    db,
    isLoaded,
    todayKey,
    levelState,
    currentRank,
    todayMetrics,
    todayQuests,
    dailyRepeatableXpToday,
    celebrationQueue,
    dismissCelebration,
    systemModeConfig,
    systemEventQueue,
    confirmSystemEvent,
    dismissSystemEvent,
    skipSystemEvent,
    skipAllSystemEvents,
    pruneSystemEvents,
    activeEmergencyQuest,
    startEmergencyQuest,
    completeEmergencyQuest,
    cancelEmergencyQuest,
    recordTabVisited,
    logWater,
    logRestDayCheckin,
    updateProfile,
    updateOnboardingDraft,
    completeOnboarding,
  } = useAwakened();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [trackSubTabReq, setTrackSubTabReq] = useState<
    SubTabRequest<'water' | 'food' | 'custom' | 'timeline'> | null
  >(null);
  const [trainSubTabReq, setTrainSubTabReq] = useState<
    SubTabRequest<'reps' | 'timer' | 'pomodoro' | 'plan' | 'history'> | null
  >(null);
  const [journeySubTabReq, setJourneySubTabReq] = useState<
    SubTabRequest<'journal' | 'mood' | 'calendar' | 'recap'> | null
  >(null);
  const [profileDeepLink, setProfileDeepLink] = useState<ProfileDeepLinkRequest | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [statusWindowOpen, setStatusWindowOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [availableUpdateVer, setAvailableUpdateVer] = useState<string | null>(
    () => getAppUpdateSnapshot().availableRelease?.version ?? null
  );
  const autoUpdateCheckedRef = useRef(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [alarmBlockingOverlay, setAlarmBlockingOverlay] = useState(false);
  const backgroundedAtRef = useRef<number | null>(null);

  // Alarm-conflict prevention: defer System HUD overlays whenever an Alarm screen is visible or ringing
  useEffect(() => {
    let mounted = true;
    const syncAlarmFlag = async () => {
      const visible = await scheduler.isAlarmScreenVisible();
      if (mounted) {
        setAlarmBlockingOverlay(visible);
        if (!visible) {
          pruneSystemEvents();
        }
      }
    };
    void syncAlarmFlag();
    const unsubAlarm = scheduler.subscribeAlarmState((evt) => {
      if (!mounted) return;
      const blocked = Boolean(evt.active || evt.screenVisible);
      setAlarmBlockingOverlay(blocked);
      if (!blocked) {
        pruneSystemEvents();
      }
    });
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void syncAlarmFlag();
      }
    });
    return () => {
      mounted = false;
      unsubAlarm();
      appSub.remove();
    };
  }, []);

  useEffect(() => {
    return subscribeAppUpdateSnapshot((snap) => {
      setAvailableUpdateVer(snap.availableRelease?.version ?? null);
    });
  }, []);

  const lockConfigured = isAppLockEnabled(db.profile);

  useEffect(() => {
    if (!isLoaded) return;
    if (!lockConfigured) {
      setIsUnlocked(true);
    }
  }, [isLoaded, lockConfigured]);

  useEffect(() => {
    if (!lockConfigured) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        backgroundedAtRef.current = Date.now();
        if ((db.profile.appLockTimeoutSec ?? 30) <= 0) {
          setIsUnlocked(false);
        }
      } else if (nextState === 'active') {
        const bgAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        if (bgAt !== null) {
          const timeoutMs = Math.max(0, (db.profile.appLockTimeoutSec ?? 30) * 1000);
          if (Date.now() - bgAt >= timeoutMs) {
            setIsUnlocked(false);
          }
        }
      }
    });
    return () => {
      sub.remove();
    };
  }, [lockConfigured, db.profile.appLockTimeoutSec]);

  const isAppLocked = isLoaded && lockConfigured && !isUnlocked;

  // Automatic GitHub Releases update check (max once per 24h, disableable in Settings)
  useEffect(() => {
    if (!isLoaded || isAppLocked || !db.onboarding?.completed) return;
    if (autoUpdateCheckedRef.current) return;
    const enabled = db.profile.autoCheckUpdates !== false;
    if (!shouldAutoCheckUpdate(enabled, db.profile.lastUpdateCheckAtMs)) return;

    autoUpdateCheckedRef.current = true;
    let cancelled = false;
    const timer = setTimeout(() => {
      void getInstalledSigningInfo()
        .then((signing) =>
          checkForGitHubUpdate(APP_VERSION, {
            installedSigning: signing.signingType,
          })
        )
        .then((res) => {
          if (cancelled) return;
          const nowMs = Date.now();
          setAppUpdateCheckResult(res, nowMs);
          if (
            res.status === 'up_to_date' ||
            res.status === 'update_available' ||
            res.status === 'rate_limited'
          ) {
            updateProfile({ lastUpdateCheckAtMs: nowMs });
          }
        });
    }, 2500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    isLoaded,
    isAppLocked,
    db.onboarding?.completed,
    db.profile.autoCheckUpdates,
    db.profile.lastUpdateCheckAtMs,
    updateProfile,
  ]);

  const handleSelectTab = useCallback(
    (tab: NavTab, subTab?: string) => {
      const token = Date.now();
      if (
        tab === 'track' &&
        (subTab === 'water' || subTab === 'food' || subTab === 'custom' || subTab === 'timeline')
      ) {
        setTrackSubTabReq({ subTab, token });
      } else if (
        tab === 'train' &&
        (subTab === 'reps' ||
          subTab === 'timer' ||
          subTab === 'pomodoro' ||
          subTab === 'plan' ||
          subTab === 'history')
      ) {
        setTrainSubTabReq({ subTab, token });
      } else if (
        tab === 'journey' &&
        (subTab === 'journal' ||
          subTab === 'mood' ||
          subTab === 'calendar' ||
          subTab === 'recap')
      ) {
        setJourneySubTabReq({ subTab, token });
      }
      setActiveTab(tab);
      recordTabVisited(tab);
    },
    [recordTabVisited]
  );

  // Handle deep-link navigation when user taps any Awakened home-screen widget
  useEffect(() => {
    if (!isLoaded) return;
    const applyWidgetRoute = (rawRoute: string | null | undefined) => {
      if (!rawRoute) return;
      const route = rawRoute.trim();
      if (route === 'home' || route === 'track' || route === 'train' || route === 'journey') {
        handleSelectTab(route);
      } else if (route.startsWith('track:')) {
        handleSelectTab('track', route.slice('track:'.length));
      } else if (route.startsWith('train:')) {
        handleSelectTab('train', route.slice('train:'.length));
      } else if (route.startsWith('journey:')) {
        handleSelectTab('journey', route.slice('journey:'.length));
      } else if (route === 'profile') {
        handleSelectTab('profile');
      } else if (route === 'profile:trophies') {
        handleSelectTab('profile');
        setProfileDeepLink({ window: 'trophies', token: Date.now() });
      } else if (route === 'profile:settings:notifications') {
        handleSelectTab('profile');
        setProfileDeepLink({
          window: 'settings',
          settingsSubTab: 'notifications',
          token: Date.now(),
        });
      } else if (route === 'profile:settings:widgets') {
        handleSelectTab('profile');
        setProfileDeepLink({
          window: 'settings',
          settingsSubTab: 'widgets',
          token: Date.now(),
        });
      }
    };

    const checkPendingRoute = async () => {
      const pending = await consumePendingWidgetRoute();
      if (pending) applyWidgetRoute(pending);
    };

    void checkPendingRoute();
    const evtSub = DeviceEventEmitter.addListener('AwakenedWidgetNavigate', (route?: string) => {
      // Consume atomic native slot first so AppState 'active' does not replay it
      void consumePendingWidgetRoute().then((consumed) => {
        applyWidgetRoute(consumed ?? route);
      });
    });
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkPendingRoute();
      }
    });
    return () => {
      evtSub.remove();
      appSub.remove();
    };
  }, [isLoaded]);

  const windowDims = useWindowDimensions();

  const systemModeEnabled = Boolean(db.profile.systemModeEnabled);

  const theme: AppTheme = useMemo(
    () =>
      getTheme(
        db.profile.theme,
        db.profile.customAccentColor,
        db.profile.characterId ?? 'inky',
        {
          uiSize: db.profile.uiSize,
          uiLayout: db.profile.uiLayout,
          screenWidth: windowDims.width,
          fontScale: windowDims.fontScale,
          systemMode: systemModeEnabled,
        }
      ),
    [
      db.profile.theme,
      db.profile.customAccentColor,
      db.profile.characterId,
      db.profile.uiSize,
      db.profile.uiLayout,
      windowDims.width,
      windowDims.fontScale,
      systemModeEnabled,
    ]
  );
  const isClassic = theme.uiLayout === 'classic';
  const lang = db.profile.language;
  const strings = t(lang);
  const reduceMotion = db.profile.reduceEffects;
  const hudTokens = useMemo(() => getSystemHudTokens(theme), [theme]);

  const isRestToday =
    db.profile.restModeToday === todayKey ||
    Boolean(db.profile.vacationUntilDayKey && todayKey <= db.profile.vacationUntilDayKey) ||
    db.trainingPlan.find((d) => d.weekday === getWeekdayOneBased(todayKey))?.dayType === 'rest';

  const playerJobName = useMemo(() => {
    if (!db.onboarding?.starterClass) return strings.systemMode.jobNone;
    return getStarterClassLabel(db.onboarding.starterClass, lang).name;
  }, [db.onboarding?.starterClass, lang, strings.systemMode.jobNone]);

  const derivedSystemVitals = useMemo(() => {
    const completedQuestsCount = todayQuests.filter((q) => q.status === 'completed').length;
    const hasMoodOrJournalToday =
      db.moods.some((m) => m.dayKey === todayKey) ||
      db.journals.some((j) => j.entryDate === todayKey);
    return computeDerivedSystemVitals({
      level: levelState.level,
      playerStats: db.playerStats ?? { STR: 5, VIT: 5, INT: 5, WIL: 5 },
      waterMl: todayMetrics.water_ml,
      waterGoalMl: db.profile.waterGoalMl,
      completedQuestsCount,
      totalQuestsCount: todayQuests.length,
      workoutMinToday: todayMetrics.workout_min,
      focusMinToday: todayMetrics.weekly_focus_min,
      dailyRepeatableXp: dailyRepeatableXpToday,
      isRestDay: Boolean(isRestToday),
      penaltyShields: db.profile.penaltyShields ?? 0,
      hasMoodOrJournalToday,
    });
  }, [
    levelState.level,
    db.playerStats,
    db.profile.waterGoalMl,
    db.profile.penaltyShields,
    db.moods,
    db.journals,
    todayKey,
    todayMetrics.water_ml,
    todayMetrics.workout_min,
    todayMetrics.weekly_focus_min,
    todayQuests,
    dailyRepeatableXpToday,
    isRestToday,
  ]);

  const equippedTitleDef = db.profile.selectedTitleId
    ? getAchievementCatalog().find((a) => a.id === db.profile.selectedTitleId)
    : null;
  const equippedTitleText = equippedTitleDef
    ? lang === 'th'
      ? equippedTitleDef.title_th
      : equippedTitleDef.title_en
    : lang === 'th'
    ? currentRank.title_th
    : currentRank.title_en;

  const systemOverlayDeferred = shouldDeferSystemOverlayForAlarm({
    alarmScreenVisible: alarmBlockingOverlay,
    appLocked: isAppLocked,
  });
  const effectiveSystemDisplay = resolveEffectiveSystemDisplay({
    globalSoundEnabled: db.profile.soundEnabled,
    globalReduceEffects: reduceMotion,
    prefs: systemModeConfig,
  });
  const currentRankTitleText =
    lang === 'th' ? currentRank.title_th : currentRank.title_en;

  const activeSystemEvent =
    systemModeEnabled && !systemOverlayDeferred ? (systemEventQueue[0] ?? null) : null;
  const currentCelebration =
    activeSystemEvent || systemOverlayDeferred ? null : (celebrationQueue[0] ?? null);

  // FAB rotation animation when Quick Add modal opens
  const fabRotate = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(fabRotate, {
      toValue: quickAddOpen ? 1 : 0,
      speed: 20,
      bounciness: 8,
      useNativeDriver: true,
    }).start();
  }, [quickAddOpen]);

  const fabSpin = fabRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '45deg'],
  });

  const navItems: ReadonlyArray<{
    id: NavTab;
    icon: AppIconName;
    label: string;
  }> = [
    { id: 'home', icon: 'home', label: strings.nav.home },
    { id: 'track', icon: 'water', label: strings.nav.track },
    { id: 'train', icon: 'dumbbell', label: strings.nav.train },
    { id: 'journey', icon: 'journal', label: strings.nav.journey },
    { id: 'profile', icon: 'user', label: strings.nav.profile },
  ];

  const tabSeedMap: Record<NavTab, number> = {
    home: 2,
    track: 3,
    train: 4,
    journey: 5,
    profile: 6,
  };

  if (isLoaded && !db.onboarding?.completed) {
    return (
      <ThemeProvider theme={theme}>
        <OnboardingQuestionnaireScreen
          initialDraft={db.onboarding}
          theme={theme}
          lang={lang}
          soundEnabled={db.profile.soundEnabled}
          reduceMotion={reduceMotion}
          onToggleLanguage={() =>
            updateProfile({ language: db.profile.language === 'th' ? 'en' : 'th' })
          }
          onSaveDraft={updateOnboardingDraft}
          onFinishOnboarding={(finalDraft, pledged) => {
            completeOnboarding(finalDraft, pledged);
            setActiveTab('home');
          }}
        />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider theme={theme}>
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={theme.headerSurface}
      />

      {/* Top Compact App Header Bar */}
      <View style={[styles.topBar, { backgroundColor: theme.headerSurface }]}>
        <Pressable
          style={styles.brandRow}
          onPress={() => setActiveTab('profile')}
          accessibilityRole="button"
          accessibilityLabel="Profile"
        >
          {(isClassic || activeTab !== 'home') && (
            <View
              style={[
                styles.avatarRing,
                { borderColor: theme.headerAccent, backgroundColor: theme.headerAvatarBg },
              ]}
            >
              {db.profile.avatarUri ? (
                <Image
                  source={{ uri: db.profile.avatarUri }}
                  style={{
                    width: isClassic ? 34 : 32,
                    height: isClassic ? 34 : 32,
                    borderRadius: isClassic ? 17 : 16,
                  }}
                />
              ) : (
                <CharacterSvg
                  characterId={theme.characterId}
                  mood="idle"
                  rankId={currentRank.id}
                  level={levelState.level}
                  size={isClassic ? 34 : 32}
                  includeParticles={false}
                  includeShadow={false}
                />
              )}
            </View>
          )}
          <View style={{ flexShrink: 1 }}>
            <View style={styles.brandNameRow}>
              <Text
                style={[
                  styles.brandTitle,
                  {
                    color: theme.onHeaderSurface,
                    fontSize: theme.ui.font.title,
                    lineHeight: theme.ui.lineHeight.title,
                  },
                ]}
                numberOfLines={1}
              >
                {isClassic ? (db.profile.displayName?.toUpperCase() || 'HUNTER') : 'AWAKENED'}
              </Text>
              <View style={[styles.rankDot, { backgroundColor: theme.headerAccent }]} />
            </View>
            {(isClassic || (activeTab !== 'home' && activeTab !== 'profile')) && (
              <Text
                style={[
                  styles.brandSub,
                  {
                    color: theme.headerAccent,
                    fontSize: theme.ui.font.xs,
                    lineHeight: theme.ui.lineHeight.xs,
                  },
                ]}
                numberOfLines={1}
              >
                {isClassic
                  ? `Lv.${levelState.level} · ${currentRank.id}-${currentRank.name}`
                  : `${db.profile.displayName || 'HUNTER'} · Lv.${levelState.level}`}
              </Text>
            )}
          </View>
        </Pressable>

        <View style={styles.topActions}>
          {systemModeEnabled && (
            <EmergencyStatusChip
              activeEmergencyQuest={activeEmergencyQuest}
              statusChipLabel={strings.systemMode.statusChipLabel}
              hudTokens={hudTokens}
              reduceMotion={reduceMotion}
              onPress={() => setStatusWindowOpen(true)}
            />
          )}

          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.headerChip,
              {
                backgroundColor: theme.headerChipBg,
                borderColor: theme.headerAccent,
              },
            ]}
            onPress={() =>
              updateProfile({ language: db.profile.language === 'th' ? 'en' : 'th' })
            }
          >
            <Text style={{ color: theme.onHeaderChip, fontWeight: '900', fontSize: 12 }}>
              {lang.toUpperCase()}
            </Text>
          </AnimatedPressable>

          {!systemModeEnabled && (
            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.headerChip,
                {
                  backgroundColor:
                    db.profile.theme === 'dark' ? theme.primary : theme.headerChipBg,
                  borderColor: theme.headerAccent,
                },
              ]}
              onPress={() =>
                updateProfile({ theme: db.profile.theme === 'dark' ? 'light' : 'dark' })
              }
            >
              <AppIcon
                name={db.profile.theme === 'dark' ? 'moon' : 'sun'}
                size={15}
                color={db.profile.theme === 'dark' ? theme.onPrimary : theme.onHeaderChip}
              />
            </AnimatedPressable>
          )}
        </View>
      </View>

      {/* Top Header Divider: Crisp Cyan Glow Line in System Mode, Slim DripEdge otherwise */}
      {theme.isSystemTheme ? (
        <View
          style={{
            height: 2,
            backgroundColor: theme.primary,
            shadowColor: theme.primary,
            shadowOpacity: 0.7,
            shadowRadius: 6,
            elevation: 4,
          }}
        />
      ) : (
        <DripEdge
          seed={tabSeedMap[activeTab]}
          color={theme.headerSurface}
          bgColor={theme.background}
          height={isClassic ? 22 : 10}
        />
      )}

      {/* Non-intrusive dismissible in-app update banner */}
      {availableUpdateVer &&
        availableUpdateVer !== db.profile.dismissedUpdateVersion && (
          <View
            style={[
              styles.updateStrip,
              {
                backgroundColor: theme.primaryContainer,
                borderColor: theme.outline,
              },
            ]}
          >
            <Pressable
              style={styles.updateStripMain}
              onPress={() => setUpdateModalOpen(true)}
            >
              <AppIcon name="import" size={14} color={theme.onPrimaryContainer} />
              <Text
                numberOfLines={1}
                style={{
                  color: theme.onPrimaryContainer,
                  fontSize: 11.5,
                  fontWeight: '900',
                  flex: 1,
                }}
              >
                {fmt(strings.settings.updateBannerText, { version: availableUpdateVer })}
              </Text>
            </Pressable>
            <Pressable
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={strings.settings.updateBannerDismissA11y}
              onPress={() =>
                updateProfile({ dismissedUpdateVersion: availableUpdateVer })
              }
            >
              <Text
                style={{
                  color: theme.onPrimaryContainer,
                  fontSize: 13,
                  fontWeight: '900',
                }}
              >
                ✕
              </Text>
            </Pressable>
          </View>
        )}

      {/* Active Timed Emergency Quest Strip (System Mode only) */}
      {systemModeEnabled && (
        <EmergencyBannerStrip
          activeEmergencyQuest={activeEmergencyQuest}
          lang={lang}
          bannerTemplate={strings.systemMode.emergencyBannerLabel}
          hudTokens={hudTokens}
          onPress={() => setStatusWindowOpen(true)}
        />
      )}

      {/* Main Content Area with Character Motif Backdrop, Tab Transitions & Floating +XP Toast */}
      <View style={styles.mainBody}>
        <CharacterBackdrop theme={theme} />
        <FloatingXpToast
          totalXp={levelState.totalXp}
          primaryColor={theme.primary}
          reduceMotion={reduceMotion}
        />

        <AnimatedScreenWrapper triggerKey={activeTab} reduceMotion={reduceMotion}>
          {activeTab === 'home' && (
            <HomeScreen theme={theme} onNavigateTab={handleSelectTab} />
          )}
          {activeTab === 'track' && (
            <TrackScreen theme={theme} subTabRequest={trackSubTabReq} />
          )}
          {activeTab === 'train' && (
            <TrainScreen theme={theme} subTabRequest={trainSubTabReq} />
          )}
          {activeTab === 'journey' && (
            <JourneyScreen theme={theme} subTabRequest={journeySubTabReq} />
          )}
          {activeTab === 'profile' && (
            <ProfileScreen theme={theme} deepLinkRequest={profileDeepLink} />
          )}
        </AnimatedScreenWrapper>

        {/* Floating Quick Add FAB — Peach Circle with Thick Outline (zero idle animation loop) */}
        <View style={styles.fabContainer}>
          <AnimatedPressable
            accessibilityLabel="Quick Add Activity"
            reduceMotion={reduceMotion}
            style={[
              styles.fab,
              {
                width: theme.ui.controlHeight.fab,
                height: theme.ui.controlHeight.fab,
                borderRadius: Math.round(theme.ui.controlHeight.fab / 2),
                backgroundColor: theme.primary,
                borderColor: theme.outline,
              },
            ]}
            onPress={() => setQuickAddOpen(true)}
          >
            <Animated.View style={{ transform: [{ rotate: fabSpin }] }}>
              <AppIcon name="plus" size={theme.ui.icon.lg} color={theme.onPrimary} />
            </Animated.View>
          </AnimatedPressable>
        </View>
      </View>

      {/* 5-Tab Bottom Navigation Bar — Active Item Has Peach Circle Backing (Section 3 & 5) */}
      <View
        style={[
          styles.bottomNav,
          {
            backgroundColor: theme.surface,
            borderTopColor: theme.outline,
            minHeight: theme.ui.controlHeight.tabBar,
          },
        ]}
      >
        {navItems.map((item) => {
          const selected = activeTab === item.id;
          return (
            <Pressable
              key={item.id}
              style={[styles.navItem, { minHeight: theme.ui.controlHeight.sm }]}
              onPress={() => handleSelectTab(item.id)}
            >
              <View
                style={[
                  styles.navIconWrap,
                  selected && {
                    backgroundColor: theme.primary,
                    borderWidth: stroke,
                    borderColor: theme.outline,
                    transform: [{ translateY: -3 }],
                  },
                ]}
              >
                <AppIcon
                  name={item.icon}
                  size={theme.ui.icon.md}
                  color={selected ? theme.onPrimary : theme.onSurface}
                />
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.navLabel,
                  {
                    color: selected ? theme.accent : theme.textMuted,
                    fontWeight: selected ? '900' : '700',
                    fontSize: theme.ui.font.xs,
                    lineHeight: theme.ui.lineHeight.xs,
                  },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Quick Add Modal */}
      <QuickAddFabModal
        visible={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        theme={theme}
        lang={lang}
        onQuickWater={(ml) => logWater(ml)}
        onNavigateTab={(tab, subTab) => handleSelectTab(tab, subTab)}
        onQuickRestCheckin={() => logRestDayCheckin(strings.quickAdd.restCheckinNote)}
        reduceMotion={reduceMotion}
      />

      {/* Celebration Overlay (4 Tiers) */}
      <CelebrationOverlay
        event={currentCelebration}
        onDismiss={dismissCelebration}
        theme={theme}
        lang={lang}
        reduceMotion={reduceMotion}
      />

      {/* Phase 7 + Milestone 1: System Mode Translucent Glowing Event Queue & Activation Popup */}
      <SystemEventModal
        event={activeSystemEvent}
        queueLength={systemEventQueue.length}
        theme={theme}
        lang={lang}
        soundEnabled={effectiveSystemDisplay.soundEnabled}
        hapticsEnabled={effectiveSystemDisplay.hapticsEnabled}
        reduceMotion={reduceMotion}
        animationEnabled={effectiveSystemDisplay.animationEnabled}
        typewriterEnabled={effectiveSystemDisplay.typewriterEnabled}
        allowSkip={effectiveSystemDisplay.allowSkip}
        playerLevel={levelState.level}
        rankId={currentRank.id}
        rankName={currentRank.name}
        rankTitle={currentRankTitleText}
        onConfirm={confirmSystemEvent}
        onSkip={skipSystemEvent}
        onDismiss={dismissSystemEvent}
        onSkipAll={skipAllSystemEvents}
      />

      <SystemStatusModal
        visible={statusWindowOpen}
        displayName={db.profile.displayName || strings.common.defaultName}
        characterId={theme.characterId}
        levelState={levelState}
        currentRank={currentRank}
        equippedTitle={equippedTitleText}
        jobName={playerJobName}
        playerStats={db.playerStats ?? { STR: 5, VIT: 5, INT: 5, WIL: 5 }}
        derivedVitals={derivedSystemVitals}
        isRestDay={Boolean(isRestToday)}
        penaltyShields={db.profile.penaltyShields ?? 0}
        activeEmergencyQuest={activeEmergencyQuest}
        theme={theme}
        lang={lang}
        soundEnabled={effectiveSystemDisplay.soundEnabled}
        reduceMotion={reduceMotion}
        animationEnabled={effectiveSystemDisplay.animationEnabled}
        typewriterEnabled={effectiveSystemDisplay.typewriterEnabled}
        onStartEmergency={startEmergencyQuest}
        onCompleteEmergency={completeEmergencyQuest}
        onCancelEmergency={cancelEmergencyQuest}
        onClose={() => setStatusWindowOpen(false)}
      />

      <AppUpdateModal
        visible={updateModalOpen}
        theme={theme}
        onClose={() => setUpdateModalOpen(false)}
      />

      <UiLayoutChooserModal
        visible={
          isLoaded &&
          !isAppLocked &&
          Boolean(db.onboarding?.completed) &&
          db.profile.uiLayoutChooserSeen === false
        }
        theme={theme}
        onChoose={(mode) => {
          updateProfile({ uiLayout: mode, uiLayoutChooserSeen: true });
        }}
        onDismiss={() => {
          updateProfile({ uiLayout: 'new', uiLayoutChooserSeen: true });
        }}
      />

      {/* Full-screen PIN Lock (Section 1.1 & 4.8) */}
      {isAppLocked && (
        <AppLockScreen
          profile={db.profile}
          correctPin={db.profile.appLockPin}
          biometricEnabled={db.profile.appLockBiometricEnabled ?? true}
          onUnlock={() => setIsUnlocked(true)}
          onUpdateProfile={updateProfile}
          theme={theme}
          lang={lang}
          displayName={db.profile.displayName}
          rankName={`Lv.${levelState.level} · ${currentRank.id}-${currentRank.name}`}
          avatarUri={db.profile.avatarUri}
          reduceMotion={reduceMotion}
          soundEnabled={db.profile.soundEnabled}
        />
      )}
    </SafeAreaView>
    </ThemeProvider>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 4,
    minHeight: 54,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    flexShrink: 1,
    paddingRight: 8,
  },
  avatarRing: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  brandNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rankDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  brandSub: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerChip: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.chip,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainBody: {
    flex: 1,
    position: 'relative',
  },
  emergencyStrip: {
    marginHorizontal: 14,
    marginTop: 2,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  updateStrip: {
    marginHorizontal: 14,
    marginTop: 2,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  updateStripMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  fabContainer: {
    position: 'absolute',
    right: 18,
    bottom: 18,
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2.5,
    borderRightWidth: stroke + 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomNav: {
    flexDirection: 'row',
    borderTopWidth: stroke,
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
    minHeight: 52,
    position: 'relative',
  },
  navIconWrap: {
    width: 40,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navLabel: {
    fontSize: 11,
    marginTop: 2,
  },
});
