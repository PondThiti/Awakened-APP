import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  AppTheme,
  CHARACTER_THEME_SEEDS,
  CUSTOM_ACCENT_PRESETS,
  radius,
  stroke,
} from '../../app/theme';
import { APP_VERSION } from '../../app/appVersion';
import { useAwakened } from '../../data/repository';
import { resolveInactivitySettings } from '../../core/engine/penaltyEngine';
import { isAppLockEnabled } from '../../core/utils/pinSecurity';
import { fmt, t } from '../../l10n/translations';
import {
  PermissionDiagnostics,
  findAlarmReminderConflicts,
  parseTimeHHMM,
  scheduler,
} from '../../services/scheduler';
import {
  WheelTimePickerModal,
  formatTimeDisplay,
  formatTimeSummary,
  useDevice24HourFormat,
} from '../../components/WheelTimePicker';
import { AppIcon } from '../components/AppIcons';
import { AnimatedPressable } from '../components/AnimatedComponents';
import {
  ConfirmDangerModal,
  SettingsInfoModal,
  SettingsRow,
  SettingsSection,
  SettingsToggleSwitch,
} from './SettingsRow';
import { AppLockManagerModal } from './AppLockManagerModal';
import {
  AboutInfoModal,
  AccentColorModal,
  BackupRestoreModal,
  ChoicePickerModal,
  DisplayNameModal,
  HomeWidgetsModal,
  PenaltyRulesModal,
  UiLayoutModal,
  UiSizeModal,
  VacationModeModal,
} from './SettingsModals';
import { AppUpdateModal } from './AppUpdateModal';
import {
  getAppUpdateSnapshot,
  subscribeAppUpdateSnapshot,
} from '../../services/appUpdater';
import { CharacterPickerModal } from '../characters/CharacterPickerModal';
import { getCharacterInfo, resolveCharacterId } from '../characters/characterDialogue';

export type SettingsFocusSection =
  | 'privacy'
  | 'personal_data'
  | 'notifications'
  | 'widgets';

export interface SettingsFocusRequest {
  section: SettingsFocusSection;
  token: number;
}

type GroupKey = 'appearance' | 'notifications' | 'security' | 'data' | 'about';
type TimePickerTarget =
  | { kind: 'alarm' }
  | { kind: 'reminder'; slot: 'morning' | 'noon' | 'evening' };

export const SettingsScreen: React.FC<{
  theme: AppTheme;
  focusRequest?: SettingsFocusRequest | null;
}> = ({ theme, focusRequest }) => {
  const {
    db,
    todayKey,
    levelState,
    currentRank,
    setSystemModeEnabled,
    updateProfile,
    updateOnboardingDraft,
    reopenOnboarding,
    recordAppEvent,
    deleteCategoryData,
    resetAllData,
  } = useAwakened();

  const lang = db.profile.language;
  const strings = t(lang);
  const st = strings.settings;
  const reduceMotion = db.profile.reduceEffects;
  const deviceUse24h = useDevice24HourFormat();

  const lockEnabled = isAppLockEnabled(db.profile);
  const penCfg = resolveInactivitySettings(db.profile.inactivitySettings);

  // Scroll + deep-link section focus
  const scrollViewRef = useRef<ScrollView | null>(null);
  const sectionYRef = useRef<Partial<Record<GroupKey, number>>>({});
  const [highlightedGroup, setHighlightedGroup] = useState<GroupKey | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<GroupKey, boolean>>({
    appearance: true,
    notifications: false,
    security: false,
    data: false,
    about: false,
  });
  const toggleGroup = (key: GroupKey) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Modals
  const [infoPopup, setInfoPopup] = useState<{ title: string; body: string } | null>(
    null
  );
  const [displayNameOpen, setDisplayNameOpen] = useState(false);
  const [characterModalOpen, setCharacterModalOpen] = useState(false);
  const [accentModalOpen, setAccentModalOpen] = useState(false);
  const [uiSizeModalOpen, setUiSizeModalOpen] = useState(false);
  const [uiLayoutModalOpen, setUiLayoutModalOpen] = useState(false);
  const isClassic = theme.uiLayout === 'classic';
  const [narratorModalOpen, setNarratorModalOpen] = useState(false);
  const [dailyTimeModalOpen, setDailyTimeModalOpen] = useState(false);
  const [autoLockModalOpen, setAutoLockModalOpen] = useState(false);
  const [penaltyModalOpen, setPenaltyModalOpen] = useState(false);
  const [vacationModalOpen, setVacationModalOpen] = useState(false);
  const [widgetsModalOpen, setWidgetsModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [appLockModalOpen, setAppLockModalOpen] = useState(false);
  const [aboutModalMode, setAboutModalMode] = useState<
    'about' | 'updates' | 'disclaimer' | null
  >(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [availableUpdateVer, setAvailableUpdateVer] = useState<string | null>(
    () => getAppUpdateSnapshot().availableRelease?.version ?? null
  );

  useEffect(() => {
    return subscribeAppUpdateSnapshot((snap) => {
      setAvailableUpdateVer(snap.availableRelease?.version ?? null);
    });
  }, []);

  // Destructive confirmation modals
  const [dangerAction, setDangerAction] = useState<
    'clear_meals' | 'clear_journals' | 'reset_step1' | 'reset_step2' | null
  >(null);
  const [dataFeedback, setDataFeedback] = useState<string | null>(null);

  // Notifications & Alarm state (exclusively via central scheduler)
  const [permDiag, setPermDiag] = useState<PermissionDiagnostics>({
    notificationsGranted: false,
    exactAlarmGranted: true,
    fullScreenIntentGranted: true,
    ignoringBatteryOptimizations: true,
    androidApiLevel: 0,
  });
  const [scheduleFeedback, setScheduleFeedback] = useState<string | null>(null);
  const [timePickerTarget, setTimePickerTarget] = useState<TimePickerTarget | null>(
    null
  );
  const [alarmRepeatDays, setAlarmRepeatDays] = useState<number[]>(
    db.profile.alarm?.days ?? [1, 2, 3, 4, 5, 6, 7]
  );
  const [isAlarmTesting, setIsAlarmTesting] = useState(false);
  const alarmTestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestProfileRef = useRef(db.profile);
  latestProfileRef.current = db.profile;
  const lastPermKeyRef = useRef<string | null>(null);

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

  // Handle widget deep links (e.g. profile:settings:notifications, profile:settings:widgets)
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.section === 'widgets') {
      setWidgetsModalOpen(true);
      return;
    }
    const groupMap: Record<Exclude<SettingsFocusSection, 'widgets'>, GroupKey> = {
      notifications: 'notifications',
      privacy: 'security',
      personal_data: 'data',
    };
    const targetGroup = groupMap[focusRequest.section];
    setExpandedGroups((prev) => ({ ...prev, [targetGroup]: true }));
    setHighlightedGroup(targetGroup);

    const scrollTimer = setTimeout(() => {
      const y = sectionYRef.current[targetGroup];
      if (typeof y === 'number') {
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, y - 12),
          animated: !reduceMotion,
        });
      }
    }, 120);

    const clearHighlightTimer = setTimeout(() => {
      setHighlightedGroup((prev) => (prev === targetGroup ? null : prev));
    }, 2400);

    return () => {
      clearTimeout(scrollTimer);
      clearTimeout(clearHighlightTimer);
    };
  }, [focusRequest, reduceMotion]);

  const alarmReminderConflicts = useMemo(
    () => findAlarmReminderConflicts(db.profile),
    [db.profile.alarm, db.profile.notifications]
  );

  const formatSlotTime = (
    rawTime: string | undefined,
    fallbackH: number,
    fallbackM = 0
  ) => {
    const parsed = parseTimeHHMM(rawTime, fallbackH, fallbackM);
    return formatTimeDisplay(parsed.hour, parsed.minute, deviceUse24h);
  };

  const handleSavePickedTime = async (finalTime: string) => {
    const target = timePickerTarget;
    toggleAlarmSoundPreview(false);
    setTimePickerTarget(null);
    if (!target) return;

    if (target.kind === 'alarm') {
      let diag = await scheduler.getPermissions();
      if (!diag.notificationsGranted) {
        await scheduler.requestNotificationPermission();
        diag = await scheduler.getPermissions();
      }
      setPermDiag(diag);
      if (!diag.exactAlarmGranted) {
        setScheduleFeedback(st.alarmSavedNoExactFeedback);
      } else {
        setScheduleFeedback(null);
      }
      updateProfile({
        alarm: {
          enabled: true,
          time: finalTime,
          days: alarmRepeatDays,
        },
      });
      return;
    }

    const currentNotifs = db.profile.notifications ?? {
      enabled: true,
      permissionAsked: true,
      morningReminderEnabled: true,
      morningReminderTime: '08:00',
      noonReminderEnabled: true,
      noonReminderTime: '12:00',
      eveningReminderEnabled: true,
      eveningReminderTime: '20:00',
    };
    const fieldMap = {
      morning: {
        timeKey: 'morningReminderTime',
        enabledKey: 'morningReminderEnabled',
      },
      noon: {
        timeKey: 'noonReminderTime',
        enabledKey: 'noonReminderEnabled',
      },
      evening: {
        timeKey: 'eveningReminderTime',
        enabledKey: 'eveningReminderEnabled',
      },
    } as const;
    const { timeKey, enabledKey } = fieldMap[target.slot];
    updateProfile({
      notifications: {
        ...currentNotifs,
        [timeKey]: finalTime,
        [enabledKey]: true,
        enabled: currentNotifs.enabled || permDiag.notificationsGranted,
      },
    });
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
        setScheduleFeedback(st.alarmEnabledNoExactFeedback);
      } else if (!diag.notificationsGranted) {
        setScheduleFeedback(st.alarmEnabledNoNotifFeedback);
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
        setScheduleFeedback(st.notifSlotDeniedFeedback);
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

  const activeCharacterId = resolveCharacterId(db.profile.characterId);
  const activeCharacterInfo = getCharacterInfo(lang, activeCharacterId);
  const activeCharacterSwatch =
    CHARACTER_THEME_SEEDS[activeCharacterId][db.profile.theme].primary;

  // Current display values
  const rawCustomAccent = db.profile.customAccentColor ?? null;
  const matchedPreset = rawCustomAccent
    ? CUSTOM_ACCENT_PRESETS.find(
        (p) => p.color?.toUpperCase() === rawCustomAccent.toUpperCase()
      )
    : null;
  const currentAccentLabel = !rawCustomAccent
    ? fmt(st.accentCharDefault, { name: activeCharacterInfo.shortName })
    : matchedPreset
    ? strings.theme.accents[
        matchedPreset.id as keyof typeof strings.theme.accents
      ] ?? rawCustomAccent
    : rawCustomAccent.toUpperCase();
  const currentAccentSwatch = rawCustomAccent ?? activeCharacterSwatch;

  const currentNarrator = db.onboarding?.narrator ?? 'gentle';
  const narratorLabels: Record<string, string> = {
    gentle: st.narratorGentle,
    friend: st.narratorFriend,
    coach: st.narratorCoach,
    adventurer: st.narratorAdventurer,
  };

  const autoLockSec = db.profile.appLockTimeoutSec ?? 0;
  const autoLockLabels: Record<number, string> = {
    0: st.timeoutImmediate,
    30: st.timeout30s,
    60: st.timeout1m,
    300: st.timeout5m,
  };

  const vacationActive = Boolean(
    db.profile.vacationUntilDayKey && db.profile.vacationUntilDayKey >= todayKey
  );

  const alarmEnabled = Boolean(db.profile.alarm?.enabled);
  const morningEnabled = Boolean(
    db.profile.notifications?.enabled &&
      db.profile.notifications?.morningReminderEnabled
  );
  const noonEnabled = Boolean(
    db.profile.notifications?.enabled &&
      db.profile.notifications?.noonReminderEnabled !== false
  );
  const eveningEnabled = Boolean(
    db.profile.notifications?.enabled &&
      db.profile.notifications?.eveningReminderEnabled
  );

  const alarmInfoBody = useMemo(() => {
    const parsed = parseTimeHHMM(db.profile.alarm?.time, 7, 0);
    const summary = formatTimeSummary(parsed.hour, parsed.minute, {
      repeatDays: db.profile.alarm?.days,
      lang,
      mode: 'alarm',
    });
    const parts = [st.infoDailyAlarmBody];
    if (alarmEnabled) {
      parts.push(summary);
    }
    if (alarmReminderConflicts.length > 0) {
      parts.push(
        fmt(st.conflictBanner, { time: db.profile.alarm?.time ?? '' })
      );
    }
    return parts.join('\n\n');
  }, [
    alarmEnabled,
    alarmReminderConflicts.length,
    db.profile.alarm?.days,
    db.profile.alarm?.time,
    lang,
    st.conflictBanner,
    st.infoDailyAlarmBody,
  ]);

  const showTempDataFeedback = (msg: string) => {
    setDataFeedback(msg);
    setTimeout(() => setDataFeedback(null), 3500);
  };

  const dangerModalConfig = useMemo(() => {
    if (dangerAction === 'clear_meals') {
      return {
        title: st.confirmClearMealsTitle,
        body: st.confirmClearMealsBody,
        confirmLabel: st.confirmDeleteBtn,
        onConfirm: () => {
          setDangerAction(null);
          deleteCategoryData('meals');
          showTempDataFeedback(st.clearMealsDoneFeedback);
        },
      };
    }
    if (dangerAction === 'clear_journals') {
      return {
        title: st.confirmClearJournalsTitle,
        body: st.confirmClearJournalsBody,
        confirmLabel: st.confirmDeleteBtn,
        onConfirm: () => {
          setDangerAction(null);
          deleteCategoryData('journals');
          showTempDataFeedback(st.clearJournalsDoneFeedback);
        },
      };
    }
    if (dangerAction === 'reset_step1') {
      return {
        title: st.confirmResetStep1Title,
        body: st.confirmResetStep1Body,
        confirmLabel: st.confirmContinueBtn,
        onConfirm: () => {
          setDangerAction('reset_step2');
        },
      };
    }
    if (dangerAction === 'reset_step2') {
      return {
        title: st.confirmResetStep2Title,
        body: st.confirmResetStep2Body,
        confirmLabel: st.confirmResetFinalBtn,
        onConfirm: () => {
          setDangerAction(null);
          resetAllData();
        },
      };
    }
    return null;
  }, [dangerAction, deleteCategoryData, resetAllData, st]);

  return (
    <View style={styles.root}>
      <ScrollView
        ref={scrollViewRef}
        style={styles.root}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Appearance */}
        <SettingsSection
          title={st.groupAppearance}
          icon="star"
          iconColor={theme.secondary}
          theme={theme}
          highlighted={highlightedGroup === 'appearance'}
          collapsible={!isClassic}
          expanded={isClassic || expandedGroups.appearance}
          onToggleExpand={() => toggleGroup('appearance')}
          onLayout={(e) => {
            sectionYRef.current.appearance = e.nativeEvent.layout.y;
          }}
        >
          <SettingsRow
            icon="user"
            iconColor={theme.primary}
            title={st.rowCharacter}
            valueText={activeCharacterInfo.name}
            valueSwatchColor={activeCharacterSwatch}
            onPress={() => setCharacterModalOpen(true)}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoCharacterTitle,
                body: st.infoCharacterBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            theme={theme}
          />
          <SettingsRow
            icon={db.profile.theme === 'dark' ? 'moon' : 'sun'}
            iconColor={theme.secondary}
            title={st.rowTheme}
            valueText={
              db.profile.theme === 'dark'
                ? strings.theme.darkMode
                : strings.theme.lightMode
            }
            onPress={() =>
              updateProfile({
                theme: db.profile.theme === 'dark' ? 'light' : 'dark',
              })
            }
            theme={theme}
          />
          <SettingsRow
            icon="star"
            iconColor={theme.primary}
            title={st.rowAccentColor}
            valueText={currentAccentLabel}
            valueSwatchColor={currentAccentSwatch}
            onPress={() => setAccentModalOpen(true)}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoAccentTitle,
                body: st.infoAccentBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            theme={theme}
          />
          <SettingsRow
            icon="settings"
            iconColor={theme.secondary}
            title={st.rowUiSize}
            badge={strings.common.beta}
            valueText={
              db.profile.uiSize === 'small'
                ? st.uiSizeSmall
                : db.profile.uiSize === 'large'
                ? st.uiSizeLarge
                : db.profile.uiSize === 'xlarge'
                ? st.uiSizeXLarge
                : db.profile.uiSize === 'normal'
                ? st.uiSizeNormal
                : `${st.uiSizeNormal} · ${st.uiSizeAutoSuffix}`
            }
            onPress={() => setUiSizeModalOpen(true)}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoUiSizeTitle,
                body: st.infoUiSizeBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            theme={theme}
          />
          <SettingsRow
            icon="home"
            iconColor={theme.primary}
            title={st.rowLayout}
            badge={strings.common.beta}
            valueText={isClassic ? st.layoutClassic : st.layoutNew}
            onPress={() => setUiLayoutModalOpen(true)}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoLayoutTitle,
                body: st.infoLayoutBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            theme={theme}
          />
          <SettingsRow
            icon="bolt"
            iconColor={db.profile.systemModeEnabled ? theme.primary : theme.secondary}
            title={st.rowSystemMode}
            badge={strings.common.beta}
            switchValue={Boolean(db.profile.systemModeEnabled)}
            onToggleSwitch={() => {
              setSystemModeEnabled(!db.profile.systemModeEnabled);
            }}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoSystemModeTitle,
                body: st.infoSystemModeBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            theme={theme}
          />
          <SettingsRow
            icon="swap"
            iconColor={theme.secondary}
            title={st.rowLanguage}
            valueText={st.valueLanguage}
            onPress={() =>
              updateProfile({
                language: db.profile.language === 'th' ? 'en' : 'th',
              })
            }
            theme={theme}
          />
          <SettingsRow
            icon="brain"
            iconColor={theme.secondary}
            title={st.rowNarrator}
            valueText={narratorLabels[currentNarrator] ?? st.narratorGentle}
            onPress={() => setNarratorModalOpen(true)}
            theme={theme}
          />
          <SettingsRow
            icon="bolt"
            iconColor={theme.warning}
            title={st.rowSound}
            switchValue={db.profile.soundEnabled}
            onToggleSwitch={() =>
              updateProfile({ soundEnabled: !db.profile.soundEnabled })
            }
            theme={theme}
          />
          <SettingsRow
            icon="leaf"
            iconColor={theme.success}
            title={st.rowReduceMotion}
            switchValue={db.profile.reduceEffects}
            onToggleSwitch={() =>
              updateProfile({ reduceEffects: !db.profile.reduceEffects })
            }
            theme={theme}
          />
          <SettingsRow
            icon="trophy"
            iconColor={theme.warning}
            title={st.rowMuteTrophies}
            switchValue={Boolean(db.profile.muteAchievementAlerts)}
            onToggleSwitch={() =>
              updateProfile({
                muteAchievementAlerts: !db.profile.muteAchievementAlerts,
              })
            }
            theme={theme}
          />
          <SettingsRow
            icon="home"
            iconColor={theme.secondary}
            title={st.rowWidgets}
            valueText={st.valueManage}
            onPress={() => setWidgetsModalOpen(true)}
            showDivider={false}
            theme={theme}
          />
        </SettingsSection>

        {/* 2. Notifications */}
        <SettingsSection
          title={st.groupNotifications}
          icon="clock"
          iconColor={theme.secondary}
          theme={theme}
          highlighted={highlightedGroup === 'notifications'}
          collapsible={!isClassic}
          expanded={isClassic || expandedGroups.notifications}
          onToggleExpand={() => toggleGroup('notifications')}
          onLayout={(e) => {
            sectionYRef.current.notifications = e.nativeEvent.layout.y;
          }}
        >
          {/* Compact missing-permission prompts only when required */}
          {!permDiag.notificationsGranted && (
            <View
              style={[
                styles.alertRow,
                {
                  backgroundColor: theme.primaryContainer,
                  borderBottomColor: theme.outlineVariant,
                },
              ]}
            >
              <Text
                style={{
                  color: theme.onPrimaryContainer,
                  fontSize: 11.5,
                  fontWeight: '800',
                  flex: 1,
                }}
              >
                {st.notifNeededBadge}
              </Text>
              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.alertBtn,
                  { backgroundColor: theme.primary, borderColor: theme.outline },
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
                    setScheduleFeedback(st.notifDeniedFeedback);
                  }
                }}
              >
                <Text
                  style={{
                    color: theme.onPrimary,
                    fontSize: 11,
                    fontWeight: '900',
                  }}
                >
                  {st.allowNotifBtn}
                </Text>
              </AnimatedPressable>
              <Pressable
                style={[
                  styles.alertBtn,
                  { backgroundColor: theme.surface, borderColor: theme.outline },
                ]}
                onPress={() => scheduler.openNotificationSettings()}
              >
                <Text
                  style={{
                    color: theme.onSurface,
                    fontSize: 11,
                    fontWeight: '800',
                  }}
                >
                  {st.systemSettingsBtn}
                </Text>
              </Pressable>
            </View>
          )}

          {!permDiag.exactAlarmGranted && (
            <View
              style={[
                styles.alertRow,
                {
                  backgroundColor: theme.warningContainer,
                  borderBottomColor: theme.outlineVariant,
                },
              ]}
            >
              <Text
                style={{
                  color: theme.onWarningContainer,
                  fontSize: 11.5,
                  fontWeight: '800',
                  flex: 1,
                }}
              >
                {st.exactAlarmWarnTitle}
              </Text>
              <Pressable
                style={[
                  styles.alertBtn,
                  { backgroundColor: theme.warning, borderColor: theme.outline },
                ]}
                onPress={() => scheduler.openExactAlarmSettings()}
              >
                <Text
                  style={{
                    color: theme.onWarning,
                    fontSize: 11,
                    fontWeight: '900',
                  }}
                >
                  {st.allowExactAlarmBtn}
                </Text>
              </Pressable>
            </View>
          )}

          {permDiag.androidApiLevel >= 34 && !permDiag.fullScreenIntentGranted && (
            <View
              style={[
                styles.alertRow,
                {
                  backgroundColor: theme.warningContainer,
                  borderBottomColor: theme.outlineVariant,
                },
              ]}
            >
              <Text
                style={{
                  color: theme.onWarningContainer,
                  fontSize: 11.5,
                  fontWeight: '800',
                  flex: 1,
                }}
              >
                {st.fullScreenWarnTitle}
              </Text>
              <Pressable
                style={[
                  styles.alertBtn,
                  { backgroundColor: theme.warning, borderColor: theme.outline },
                ]}
                onPress={() => scheduler.openFullScreenIntentSettings()}
              >
                <Text
                  style={{
                    color: theme.onWarning,
                    fontSize: 11,
                    fontWeight: '900',
                  }}
                >
                  {st.allowFullScreenBtn}
                </Text>
              </Pressable>
            </View>
          )}

          {scheduleFeedback && (
            <View
              style={[
                styles.alertRow,
                {
                  backgroundColor: theme.errorContainer,
                  borderBottomColor: theme.outlineVariant,
                },
              ]}
            >
              <Text
                style={{
                  color: theme.onErrorContainer,
                  fontSize: 11.5,
                  fontWeight: '700',
                  flex: 1,
                }}
              >
                {scheduleFeedback}
              </Text>
            </View>
          )}

          {/* Daily Mission Alarm */}
          <SettingsRow
            icon="clock"
            iconColor={theme.primary}
            title={st.rowDailyAlarm}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoDailyAlarmTitle,
                body: alarmInfoBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            rightContent={
              <View style={styles.timeSwitchGroup}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={st.editAlarmA11y}
                  style={[
                    styles.timeBadge,
                    {
                      backgroundColor: theme.primaryContainer,
                      borderColor: theme.outline,
                    },
                  ]}
                  onPress={() => {
                    setAlarmRepeatDays(
                      db.profile.alarm?.days?.length
                        ? db.profile.alarm.days
                        : [1, 2, 3, 4, 5, 6, 7]
                    );
                    setTimePickerTarget({ kind: 'alarm' });
                  }}
                >
                  <Text
                    style={{
                      color: theme.onPrimaryContainer,
                      fontSize: 12,
                      fontWeight: '900',
                    }}
                  >
                    {formatSlotTime(db.profile.alarm?.time, 7, 0)}
                  </Text>
                </Pressable>
                <SettingsToggleSwitch
                  value={alarmEnabled}
                  onToggle={() => {
                    void handleToggleAlarmEnabled();
                  }}
                  theme={theme}
                  accessibilityLabel={st.rowDailyAlarm}
                />
              </View>
            }
            theme={theme}
          />

          {alarmReminderConflicts.length > 0 && (
            <View
              style={[
                styles.alertRow,
                {
                  backgroundColor: theme.primaryContainer,
                  borderBottomColor: theme.outlineVariant,
                },
              ]}
            >
              <Text
                style={{
                  color: theme.onPrimaryContainer,
                  fontSize: 11,
                  fontWeight: '700',
                  flex: 1,
                }}
              >
                {fmt(st.conflictBanner, { time: db.profile.alarm?.time ?? '' })}
              </Text>
            </View>
          )}

          {/* Morning Reminder */}
          <SettingsRow
            icon="sun"
            iconColor={theme.warning}
            title={st.rowMorningReminder}
            rightContent={
              <View style={styles.timeSwitchGroup}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={st.morningReminderEditA11y}
                  style={[
                    styles.timeBadge,
                    {
                      backgroundColor: theme.bgSecondary,
                      borderColor: theme.border,
                    },
                  ]}
                  onPress={() =>
                    setTimePickerTarget({ kind: 'reminder', slot: 'morning' })
                  }
                >
                  <Text
                    style={{
                      color: theme.text,
                      fontSize: 11.5,
                      fontWeight: '800',
                    }}
                  >
                    {formatSlotTime(
                      db.profile.notifications?.morningReminderTime,
                      8,
                      0
                    )}
                  </Text>
                </Pressable>
                <SettingsToggleSwitch
                  value={morningEnabled}
                  onToggle={() => {
                    void handleToggleReminderSlot('morningReminderEnabled');
                  }}
                  theme={theme}
                  accessibilityLabel={st.rowMorningReminder}
                />
              </View>
            }
            theme={theme}
          />

          {/* Noon Reminder */}
          <SettingsRow
            icon="fire"
            iconColor={theme.warning}
            title={st.rowNoonReminder}
            rightContent={
              <View style={styles.timeSwitchGroup}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={st.noonReminderEditA11y}
                  style={[
                    styles.timeBadge,
                    {
                      backgroundColor: theme.bgSecondary,
                      borderColor: theme.border,
                    },
                  ]}
                  onPress={() =>
                    setTimePickerTarget({ kind: 'reminder', slot: 'noon' })
                  }
                >
                  <Text
                    style={{
                      color: theme.text,
                      fontSize: 11.5,
                      fontWeight: '800',
                    }}
                  >
                    {formatSlotTime(
                      db.profile.notifications?.noonReminderTime,
                      12,
                      0
                    )}
                  </Text>
                </Pressable>
                <SettingsToggleSwitch
                  value={noonEnabled}
                  onToggle={() => {
                    void handleToggleReminderSlot('noonReminderEnabled');
                  }}
                  theme={theme}
                  accessibilityLabel={st.rowNoonReminder}
                />
              </View>
            }
            theme={theme}
          />

          {/* Evening Reminder */}
          <SettingsRow
            icon="moon"
            iconColor={theme.secondary}
            title={st.rowEveningReminder}
            rightContent={
              <View style={styles.timeSwitchGroup}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={st.eveningReminderEditA11y}
                  style={[
                    styles.timeBadge,
                    {
                      backgroundColor: theme.bgSecondary,
                      borderColor: theme.border,
                    },
                  ]}
                  onPress={() =>
                    setTimePickerTarget({ kind: 'reminder', slot: 'evening' })
                  }
                >
                  <Text
                    style={{
                      color: theme.text,
                      fontSize: 11.5,
                      fontWeight: '800',
                    }}
                  >
                    {formatSlotTime(
                      db.profile.notifications?.eveningReminderTime,
                      20,
                      0
                    )}
                  </Text>
                </Pressable>
                <SettingsToggleSwitch
                  value={eveningEnabled}
                  onToggle={() => {
                    void handleToggleReminderSlot('eveningReminderEnabled');
                  }}
                  theme={theme}
                  accessibilityLabel={st.rowEveningReminder}
                />
              </View>
            }
            theme={theme}
          />

          {/* Test Alarm Sound */}
          <SettingsRow
            icon="bolt"
            iconColor={isAlarmTesting ? theme.warning : theme.secondary}
            title={st.rowTestAlarmSound}
            valueText={isAlarmTesting ? st.valuePlaying : st.valueTest}
            onPress={() => toggleAlarmSoundPreview(!isAlarmTesting)}
            theme={theme}
          />

          {/* Battery Optimization / Doze */}
          <SettingsRow
            icon="shield"
            iconColor={
              permDiag.ignoringBatteryOptimizations
                ? theme.success
                : theme.warning
            }
            title={st.rowBatteryOpt}
            valueText={
              permDiag.ignoringBatteryOptimizations
                ? st.batteryUnrestrictedBadge
                : st.batteryOptimizedBadge
            }
            onPress={() => scheduler.openBatteryOptimizationSettings()}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoBatteryTitle,
                body: st.infoBatteryBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            showDivider={false}
            theme={theme}
          />
        </SettingsSection>

        {/* 3. Security */}
        <SettingsSection
          title={st.groupSecurity}
          icon="lock"
          iconColor={theme.secondary}
          theme={theme}
          highlighted={highlightedGroup === 'security'}
          collapsible={!isClassic}
          expanded={isClassic || expandedGroups.security}
          onToggleExpand={() => toggleGroup('security')}
          onLayout={(e) => {
            sectionYRef.current.security = e.nativeEvent.layout.y;
          }}
        >
          <SettingsRow
            icon="lock"
            iconColor={lockEnabled ? theme.success : theme.secondary}
            title={st.rowAppLock}
            valueText={
              lockEnabled
                ? fmt(st.valuePinEnabled, {
                    digits: db.profile.appLockPinLength ?? 4,
                  })
                : st.valueDisabled
            }
            onPress={() => setAppLockModalOpen(true)}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoAppLockTitle,
                body: st.infoAppLockBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            theme={theme}
          />

          {lockEnabled && (
            <SettingsRow
              icon="clock"
              iconColor={theme.secondary}
              title={st.rowAutoLock}
              valueText={autoLockLabels[autoLockSec] ?? st.timeoutImmediate}
              onPress={() => setAutoLockModalOpen(true)}
              theme={theme}
            />
          )}

          {lockEnabled && (
            <SettingsRow
              icon="shield"
              iconColor={theme.secondary}
              title={st.rowHideWidgetQuests}
              switchValue={Boolean(db.profile.hideQuestsOnWidgetWhenLocked)}
              onToggleSwitch={() =>
                updateProfile({
                  hideQuestsOnWidgetWhenLocked:
                    !db.profile.hideQuestsOnWidgetWhenLocked,
                })
              }
              theme={theme}
            />
          )}

          <SettingsRow
            icon="shield"
            iconColor={penCfg.enabled ? theme.warning : theme.secondary}
            title={st.rowPenaltyRules}
            valueText={
              penCfg.enabled
                ? `${st.valueEnabled} · 🛡️ ${db.profile.penaltyShields ?? 1}/3`
                : st.valueDisabled
            }
            onPress={() => setPenaltyModalOpen(true)}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoPenaltyTitle,
                body: st.infoPenaltyBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            theme={theme}
          />

          <SettingsRow
            icon="snowflake"
            iconColor={vacationActive ? theme.success : theme.secondary}
            title={st.rowVacationMode}
            valueText={
              vacationActive
                ? fmt(st.valueVacationUntil, {
                    date: db.profile.vacationUntilDayKey ?? '',
                  })
                : st.valueDisabled
            }
            onPress={() => setVacationModalOpen(true)}
            showDivider={false}
            theme={theme}
          />
        </SettingsSection>

        {/* 4. Data */}
        <SettingsSection
          title={st.groupData}
          icon="export"
          iconColor={theme.secondary}
          theme={theme}
          highlighted={highlightedGroup === 'data'}
          collapsible={!isClassic}
          expanded={isClassic || expandedGroups.data}
          onToggleExpand={() => toggleGroup('data')}
          onLayout={(e) => {
            sectionYRef.current.data = e.nativeEvent.layout.y;
          }}
        >
          {dataFeedback && (
            <View
              style={[
                styles.alertRow,
                {
                  backgroundColor: theme.successContainer,
                  borderBottomColor: theme.outlineVariant,
                },
              ]}
            >
              <Text
                style={{
                  color: theme.onSuccessContainer,
                  fontSize: 11.5,
                  fontWeight: '800',
                  flex: 1,
                }}
              >
                {dataFeedback}
              </Text>
            </View>
          )}

          <SettingsRow
            icon="user"
            iconColor={theme.secondary}
            title={st.rowDisplayName}
            valueText={db.profile.displayName}
            onPress={() => setDisplayNameOpen(true)}
            theme={theme}
          />
          <SettingsRow
            icon="clock"
            iconColor={theme.secondary}
            title={st.rowDailyTime}
            valueText={fmt(st.valueMinutesPerDay, {
              mins: db.profile.availableMinutesPerDay,
            })}
            onPress={() => setDailyTimeModalOpen(true)}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoDailyTimeTitle,
                body: st.infoDailyTimeBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            theme={theme}
          />
          <SettingsRow
            icon="edit"
            iconColor={theme.secondary}
            title={st.rowEditPlan}
            onPress={reopenOnboarding}
            theme={theme}
          />
          <SettingsRow
            icon="export"
            iconColor={theme.primary}
            title={st.rowBackupRestore}
            valueText={st.valueManage}
            onPress={() => setBackupModalOpen(true)}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoBackupTitle,
                body: st.infoBackupBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            theme={theme}
          />
          <SettingsRow
            icon="trash"
            iconColor={theme.warning}
            title={st.rowClearMeals}
            onPress={() => setDangerAction('clear_meals')}
            theme={theme}
          />
          <SettingsRow
            icon="trash"
            iconColor={theme.warning}
            title={st.rowClearJournals}
            onPress={() => setDangerAction('clear_journals')}
            theme={theme}
          />
          <SettingsRow
            icon="trash"
            title={st.rowResetAll}
            destructive
            onPress={() => setDangerAction('reset_step1')}
            showDivider={false}
            theme={theme}
          />
        </SettingsSection>

        {/* 5. About & Updates */}
        <SettingsSection
          title={st.groupAboutUpdates}
          icon="brain"
          iconColor={theme.secondary}
          theme={theme}
          highlighted={highlightedGroup === 'about'}
          collapsible={!isClassic}
          expanded={isClassic || expandedGroups.about}
          onToggleExpand={() => toggleGroup('about')}
          onLayout={(e) => {
            sectionYRef.current.about = e.nativeEvent.layout.y;
          }}
        >
          <SettingsRow
            icon="star"
            iconColor={theme.secondary}
            title={st.rowAppVersion}
            valueText={`v${APP_VERSION}`}
            onPress={() => setAboutModalMode('about')}
            theme={theme}
          />
          <SettingsRow
            icon="import"
            iconColor={availableUpdateVer ? theme.success : theme.primary}
            title={st.rowAppUpdates}
            valueText={
              availableUpdateVer
                ? fmt(st.valueUpdateAvailable, { version: availableUpdateVer })
                : st.valueCheckUpdate
            }
            onPress={() => setUpdateModalOpen(true)}
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoUpdatesTitle,
                body: st.infoUpdatesBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            theme={theme}
          />
          <SettingsRow
            icon="clock"
            iconColor={theme.secondary}
            title={st.rowAutoCheckUpdates}
            switchValue={db.profile.autoCheckUpdates !== false}
            onToggleSwitch={() =>
              updateProfile({
                autoCheckUpdates: !(db.profile.autoCheckUpdates !== false),
              })
            }
            onInfoPress={() =>
              setInfoPopup({
                title: st.infoAutoUpdatesTitle,
                body: st.infoAutoUpdatesBody,
              })
            }
            infoA11yTemplate={st.infoBtnA11y}
            theme={theme}
          />
          <SettingsRow
            icon="brain"
            iconColor={theme.textSecondary}
            title={st.rowDisclaimer}
            valueText={st.valueRead}
            onPress={() => setAboutModalMode('disclaimer')}
            showDivider={false}
            theme={theme}
          />
        </SettingsSection>
      </ScrollView>

      {/* Info (i) Modal */}
      <SettingsInfoModal
        visible={infoPopup !== null}
        title={infoPopup?.title ?? ''}
        body={infoPopup?.body ?? ''}
        closeLabel={strings.common.close}
        theme={theme}
        reduceMotion={reduceMotion}
        onClose={() => setInfoPopup(null)}
      />

      {/* Destructive Action Confirmation Modal */}
      <ConfirmDangerModal
        visible={dangerModalConfig !== null}
        title={dangerModalConfig?.title ?? ''}
        body={dangerModalConfig?.body ?? ''}
        confirmLabel={dangerModalConfig?.confirmLabel ?? ''}
        cancelLabel={strings.common.cancel}
        theme={theme}
        reduceMotion={reduceMotion}
        onCancel={() => setDangerAction(null)}
        onConfirm={() => dangerModalConfig?.onConfirm()}
      />

      {/* Secondary Editor Modals */}
      <DisplayNameModal
        visible={displayNameOpen}
        theme={theme}
        onClose={() => setDisplayNameOpen(false)}
      />

      <CharacterPickerModal
        visible={characterModalOpen}
        currentCharacterId={activeCharacterId}
        rankId={currentRank.id}
        level={levelState.level}
        theme={theme}
        lang={lang}
        soundEnabled={db.profile.soundEnabled}
        reduceMotion={reduceMotion}
        onSelect={(characterId) =>
          updateProfile({ characterId, customAccentColor: null })
        }
        onClose={() => setCharacterModalOpen(false)}
      />

      <AccentColorModal
        visible={accentModalOpen}
        theme={theme}
        onClose={() => setAccentModalOpen(false)}
      />

      <UiSizeModal
        visible={uiSizeModalOpen}
        theme={theme}
        onClose={() => setUiSizeModalOpen(false)}
      />

      <UiLayoutModal
        visible={uiLayoutModalOpen}
        theme={theme}
        onClose={() => setUiLayoutModalOpen(false)}
      />

      <ChoicePickerModal
        visible={narratorModalOpen}
        title={st.modalNarratorTitle}
        icon="brain"
        options={[
          { value: 'gentle' as const, label: st.narratorGentle },
          { value: 'friend' as const, label: st.narratorFriend },
          { value: 'coach' as const, label: st.narratorCoach },
          { value: 'adventurer' as const, label: st.narratorAdventurer },
        ]}
        selectedValue={currentNarrator}
        theme={theme}
        reduceMotion={reduceMotion}
        onSelect={(tone) => {
          updateOnboardingDraft({ narrator: tone });
          recordAppEvent('event:narrator_changed', 1);
        }}
        onClose={() => setNarratorModalOpen(false)}
      />

      <ChoicePickerModal
        visible={dailyTimeModalOpen}
        title={st.modalDailyTimeTitle}
        icon="clock"
        options={[10, 15, 30, 60].map((mins) => ({
          value: mins,
          label: fmt(st.valueMinutesPerDay, { mins }),
        }))}
        selectedValue={db.profile.availableMinutesPerDay}
        theme={theme}
        reduceMotion={reduceMotion}
        onSelect={(mins) => updateProfile({ availableMinutesPerDay: mins })}
        onClose={() => setDailyTimeModalOpen(false)}
      />

      <ChoicePickerModal
        visible={autoLockModalOpen}
        title={st.modalAutoLockTitle}
        icon="clock"
        options={[
          { value: 0, label: st.timeoutImmediate },
          { value: 30, label: st.timeout30s },
          { value: 60, label: st.timeout1m },
          { value: 300, label: st.timeout5m },
        ]}
        selectedValue={autoLockSec}
        theme={theme}
        reduceMotion={reduceMotion}
        onSelect={(sec) => updateProfile({ appLockTimeoutSec: sec })}
        onClose={() => setAutoLockModalOpen(false)}
      />

      <PenaltyRulesModal
        visible={penaltyModalOpen}
        theme={theme}
        onClose={() => setPenaltyModalOpen(false)}
      />

      <VacationModeModal
        visible={vacationModalOpen}
        theme={theme}
        onClose={() => setVacationModalOpen(false)}
      />

      <HomeWidgetsModal
        visible={widgetsModalOpen}
        theme={theme}
        onClose={() => setWidgetsModalOpen(false)}
      />

      <BackupRestoreModal
        visible={backupModalOpen}
        theme={theme}
        onClose={() => setBackupModalOpen(false)}
      />

      <AppLockManagerModal
        visible={appLockModalOpen}
        theme={theme}
        onClose={() => setAppLockModalOpen(false)}
      />

      <AboutInfoModal
        mode={aboutModalMode}
        version={APP_VERSION}
        theme={theme}
        onClose={() => setAboutModalMode(null)}
      />

      <AppUpdateModal
        visible={updateModalOpen}
        theme={theme}
        onClose={() => setUpdateModalOpen(false)}
      />

      {/* Unified Wheel Time Picker Modal */}
      <WheelTimePickerModal
        visible={timePickerTarget !== null}
        title={
          timePickerTarget?.kind === 'alarm'
            ? st.alarmPickerTitle
            : timePickerTarget?.slot === 'morning'
            ? st.morningPickerTitle
            : timePickerTarget?.slot === 'noon'
            ? st.noonPickerTitle
            : st.eveningPickerTitle
        }
        subtitle={
          timePickerTarget?.kind === 'alarm'
            ? st.alarmPickerSubtitle
            : st.reminderPickerSubtitle
        }
        initialValue={
          timePickerTarget?.kind === 'alarm'
            ? db.profile.alarm?.time ?? null
            : timePickerTarget?.slot === 'morning'
            ? db.profile.notifications?.morningReminderTime ?? '08:00'
            : timePickerTarget?.slot === 'noon'
            ? db.profile.notifications?.noonReminderTime ?? '12:00'
            : db.profile.notifications?.eveningReminderTime ?? '20:00'
        }
        lang={lang}
        defaultMinuteStep={timePickerTarget?.kind === 'alarm' ? 1 : 5}
        allowStepToggle
        repeatDays={
          timePickerTarget?.kind === 'alarm' ? alarmRepeatDays : undefined
        }
        summaryMode={timePickerTarget?.kind === 'alarm' ? 'alarm' : 'reminder'}
        hapticsEnabled={db.profile.soundEnabled}
        saveLabel={
          timePickerTarget?.kind === 'alarm'
            ? st.saveAlarmLabel
            : st.saveReminderLabel
        }
        onCancel={() => {
          toggleAlarmSoundPreview(false);
          setTimePickerTarget(null);
        }}
        onConfirm={(pickedTime) => {
          void handleSavePickedTime(pickedTime);
        }}
        extraContent={
          timePickerTarget?.kind === 'alarm' ? (
            <View>
              <Text
                style={{
                  color: theme.textSecondary,
                  fontSize: 12,
                  fontWeight: '700',
                  marginBottom: 6,
                }}
              >
                {st.repeatDaysLabel}
              </Text>
              <View style={styles.weekdayRow}>
                {(
                  [
                    { id: 1, key: 'd1' },
                    { id: 2, key: 'd2' },
                    { id: 3, key: 'd3' },
                    { id: 4, key: 'd4' },
                    { id: 5, key: 'd5' },
                    { id: 6, key: 'd6' },
                    { id: 7, key: 'd7' },
                  ] as const
                ).map((day) => {
                  const sel = alarmRepeatDays.includes(day.id);
                  return (
                    <Pressable
                      key={day.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: sel }}
                      style={[
                        styles.weekdayCircle,
                        {
                          backgroundColor: sel
                            ? theme.primary
                            : theme.bgSecondary,
                          borderColor: sel ? theme.outline : theme.border,
                        },
                      ]}
                      onPress={() => {
                        if (sel) {
                          setAlarmRepeatDays(
                            alarmRepeatDays.filter((d) => d !== day.id)
                          );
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
                        {strings.calendar.weekdaysNarrow[day.key]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View
                style={[
                  styles.soundBox,
                  {
                    backgroundColor: theme.bgSecondary,
                    borderColor: theme.border,
                  },
                ]}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text
                    style={{
                      color: theme.text,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    {st.systemAlarmSoundTitle}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 10 }}>
                    {st.systemAlarmSoundDesc}
                  </Text>
                </View>
                <Pressable
                  style={[
                    styles.soundBtn,
                    {
                      backgroundColor: isAlarmTesting
                        ? theme.warning
                        : theme.primaryContainer,
                      borderColor: isAlarmTesting
                        ? theme.warning
                        : theme.outline,
                    },
                  ]}
                  onPress={() => toggleAlarmSoundPreview(!isAlarmTesting)}
                >
                  <Text
                    style={{
                      color: isAlarmTesting
                        ? theme.onWarning
                        : theme.onPrimaryContainer,
                      fontSize: 11,
                      fontWeight: '800',
                    }}
                  >
                    {isAlarmTesting ? st.stopSoundBtn : st.testSoundBtn}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : undefined
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 100,
    gap: 16,
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  alertBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeSwitchGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timeBadge: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  weekdayCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soundBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  soundBtn: {
    minHeight: 48,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
