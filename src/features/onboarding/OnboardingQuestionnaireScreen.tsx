import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from 'react-native';
import { AppTheme, radius, resolveDynamicSurface, stroke } from '../../app/theme';
import { AwakenMascot, DripEdge } from '../components/InkComponents';
import {
  WheelTimePickerModal,
  formatTimeDisplay,
  useDevice24HourFormat,
} from '../../components/WheelTimePicker';
import { parseTimeHHMM } from '../../services/scheduler';
import {
  ActivityPreference,
  AgeBand,
  AwakeningPath,
  BestTimeOption,
  BossId,
  DailyFeeling,
  DisciplinePickId,
  EquipmentOption,
  FutureFeel,
  FutureSelfId,
  GenderOption,
  LanguageCode,
  NarratorTone,
  OnboardingProfile,
  SafetyFlag,
} from '../../core/engine/types';
import {
  calculateInitialStats,
  calculateStartingTier,
  determineStarterClass,
  finalizeOnboardingProfile,
  getNarratorMessages,
  getPathLabel,
  getStarterClassLabel,
  isMinorAgeBand,
  shouldHideColdShower,
  shouldHideReduceSugar,
  shouldSkipPushupTest,
} from '../../core/engine/onboardingEngine';
import { generateDailyQuestsForDay } from '../../core/engine/questEngine';
import { playSystemFeedback } from '../../services/soundService';
import { fmt, t } from '../../l10n/translations';
import { AppIcon, AppIconName, AwakenedBrandIcon } from '../components/AppIcons';
import {
  AnimatedCard,
  AnimatedPressable,
  AnimatedProgressBar,
  AnimatedPulseView,
} from '../components/AnimatedComponents';

type StepId =
  | 'welcome'
  | 'Q1'
  | 'Q2'
  | 'Q3'
  | 'Q4'
  | 'Q5'
  | 'Q6'
  | 'Q7'
  | 'interstitial'
  | 'Q8'
  | 'Q9'
  | 'Q10'
  | 'Q11'
  | 'Q12'
  | 'Q13'
  | 'Q14'
  | 'Q15'
  | 'Q16'
  | 'Q17'
  | 'Q18'
  | 'Q19'
  | 'Q20'
  | 'Q21'
  | 'status_window';

const ALL_ORDERED_STEPS: StepId[] = [
  'welcome',
  'Q1',
  'Q2',
  'Q3',
  'Q4',
  'Q5',
  'Q6',
  'Q7',
  'interstitial',
  'Q8',
  'Q9',
  'Q10',
  'Q11',
  'Q12',
  'Q13',
  'Q14',
  'Q15',
  'Q16',
  'Q17',
  'Q18',
  'Q19',
  'Q20',
  'Q21',
  'status_window',
];

function getPhaseForStep(step: StepId): 0 | 1 | 2 | 3 | 4 | 5 {
  if (step === 'welcome') return 0;
  if (step === 'Q1' || step === 'Q2' || step === 'Q3' || step === 'Q4') return 1;
  if (
    step === 'Q5' ||
    step === 'Q6' ||
    step === 'Q7' ||
    step === 'interstitial' ||
    step === 'Q8' ||
    step === 'Q9'
  ) {
    return 2;
  }
  if (
    step === 'Q10' ||
    step === 'Q11' ||
    step === 'Q12' ||
    step === 'Q13' ||
    step === 'Q14' ||
    step === 'Q15' ||
    step === 'Q16' ||
    step === 'Q17' ||
    step === 'Q18'
  ) {
    return 3;
  }
  if (step === 'Q19' || step === 'Q20' || step === 'Q21') return 4;
  return 5;
}

export const OnboardingQuestionnaireScreen: React.FC<{
  initialDraft: OnboardingProfile;
  theme: AppTheme;
  lang: LanguageCode;
  soundEnabled: boolean;
  reduceMotion: boolean;
  onToggleLanguage: () => void;
  onSaveDraft: (patch: Partial<OnboardingProfile>) => void;
  onFinishOnboarding: (finalDraft: OnboardingProfile, pledged: boolean) => void;
}> = ({
  initialDraft,
  theme,
  lang,
  soundEnabled,
  reduceMotion,
  onToggleLanguage,
  onSaveDraft,
  onFinishOnboarding,
}) => {
  const isTh = lang === 'th';
  const strings = t(lang);
  const ob = strings.onboarding;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const deviceUse24h = useDevice24HourFormat();
  const [sleepTimePickerField, setSleepTimePickerField] = useState<'bedtime' | 'wakeTime' | null>(null);
  const [draft, setDraft] = useState<OnboardingProfile>(initialDraft);

  // Build dynamic active steps (auto-skips Q11 if Age < 18 or injury flag is set per Section 3 & 8.1)
  const activeSteps = useMemo(() => {
    const skipQ11 = shouldSkipPushupTest(draft.ageBand, draft.safetyFlags ?? []);
    return ALL_ORDERED_STEPS.filter((s) => (s === 'Q11' && skipQ11 ? false : true));
  }, [draft.ageBand, draft.safetyFlags]);

  const [stepIdx, setStepIdx] = useState<number>(() => {
    const savedIdx = initialDraft.currentStepIndex ?? 0;
    return Math.min(Math.max(0, savedIdx), ALL_ORDERED_STEPS.length - 2);
  });

  const currentStep: StepId =
    activeSteps[Math.min(stepIdx, activeSteps.length - 1)] ?? 'welcome';
  const currentPhase = getPhaseForStep(currentStep);

  const updateField = <K extends keyof OnboardingProfile>(
    key: K,
    val: OnboardingProfile[K]
  ) => {
    setDraft((prev) => {
      const next = { ...prev, [key]: val, updatedAt: Date.now() };
      onSaveDraft({ [key]: val });
      return next;
    });
  };

  const goNext = () => {
    const nextIdx = Math.min(activeSteps.length - 1, stepIdx + 1);
    setStepIdx(nextIdx);
    onSaveDraft({ currentStepIndex: nextIdx });
  };

  const goBack = () => {
    const prevIdx = Math.max(0, stepIdx - 1);
    setStepIdx(prevIdx);
    onSaveDraft({ currentStepIndex: prevIdx });
  };

  // Interstitial text fade-in animation (Section 4.3)
  const interFade1 = useRef(new Animated.Value(0)).current;
  const interFade2 = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (currentStep !== 'interstitial') return;
    if (reduceMotion) {
      interFade1.setValue(1);
      interFade2.setValue(1);
      return;
    }
    interFade1.setValue(0);
    interFade2.setValue(0);
    Animated.sequence([
      Animated.timing(interFade1, {
        toValue: 1,
        duration: 650,
        useNativeDriver: true,
      }),
      Animated.delay(450),
      Animated.timing(interFade2, {
        toValue: 1,
        duration: 650,
        useNativeDriver: true,
      }),
    ]).start();
  }, [currentStep, reduceMotion]);

  // 3-Second Hold Pledge Button state (Section 4.5 / Q21)
  const [isHoldingPledge, setIsHoldingPledge] = useState(false);
  const [holdPercent, setHoldPercent] = useState(0);
  const holdAnim = useRef(new Animated.Value(0)).current;
  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopHold = () => {
    setIsHoldingPledge(false);
    if (holdTimerRef.current) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdAnim.stopAnimation();
    holdAnim.setValue(0);
    setHoldPercent(0);
  };

  const triggerPledgeSuccess = () => {
    stopHold();
    try {
      Vibration.vibrate([0, 60, 40, 120]);
    } catch {
      // Ignore if vibration unsupported
    }
    playSystemFeedback('levelUp', soundEnabled);
    const statusIdx = activeSteps.indexOf('status_window');
    if (statusIdx >= 0) {
      setStepIdx(statusIdx);
    }
  };

  const startHoldPledge = () => {
    if (reduceMotion) {
      triggerPledgeSuccess();
      return;
    }
    setIsHoldingPledge(true);
    try {
      Vibration.vibrate(25);
    } catch {
      // Ignore
    }
    const startMs = Date.now();
    const durationMs = 3000;
    Animated.timing(holdAnim, {
      toValue: 100,
      duration: durationMs,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();

    holdTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - startMs;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setHoldPercent(pct);
      if (pct === 35 || pct === 70) {
        try {
          Vibration.vibrate(35);
        } catch {
          // Ignore
        }
      }
      if (elapsed >= durationMs) {
        triggerPledgeSuccess();
      }
    }, 60);
  };

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) clearInterval(holdTimerRef.current);
    };
  }, []);

  // Calculated preview for Status Window (Section 5.1)
  const previewFinalized = useMemo(
    () => finalizeOnboardingProfile(draft, true),
    [draft]
  );
  const previewStats = useMemo(
    () => calculateInitialStats(previewFinalized),
    [previewFinalized]
  );
  const previewQuests = useMemo(
    () =>
      generateDailyQuestsForDay({
        dayKey: 'onboarding_day_1',
        isRestDay: false,
        availableMinutesPerDay: previewFinalized.minutesPerDay,
        waterGoalMl: previewFinalized.waterGoalMl,
        onboarding: previewFinalized,
      }),
    [previewFinalized]
  );

  const isDark = theme.mode === 'dark';
  const bgByPhase = theme.background;

  // Phase 1..4 ring segments
  const renderAwakeningRingHeader = () => {
    const canSkip = currentStep !== 'Q2' && currentStep !== 'Q21';
    const phaseTitles = ['', ob.phase1, ob.phase2, ob.phase3, ob.phase4];

    return (
      <View>
        <View
          style={[
            styles.topHeader,
            { backgroundColor: theme.headerSurface, borderBottomColor: theme.outlineVariant },
          ]}
        >
          <View style={styles.headerRow}>
            <Pressable onPress={goBack} style={styles.backBtn}>
              <Text style={{ color: theme.onHeaderSurface, fontWeight: '800', fontSize: 13 }}>
                ← {strings.common.back}
              </Text>
            </Pressable>

            {/* Awakening XP Ring Indicator (Section 4.2 — No "x/21" numbers) */}
            <View style={styles.ringCenterWrap}>
              <View style={styles.ringSegmentsRow}>
                {[1, 2, 3, 4].map((p) => {
                  const active = currentPhase >= p;
                  const current = currentPhase === p;
                  return (
                    <View
                      key={p}
                      style={[
                        styles.ringSegmentPill,
                        {
                          backgroundColor: active ? theme.headerAccent : theme.outlineVariant,
                          width: current ? 28 : 18,
                        },
                      ]}
                    />
                  );
                })}
              </View>
              <Text style={[styles.phaseLabel, { color: theme.onHeaderSurface }]}>
                {phaseTitles[currentPhase]}
              </Text>
            </View>

            <View style={styles.rightHeaderBtns}>
              <Pressable
                onPress={onToggleLanguage}
                style={[
                  styles.langMiniChip,
                  {
                    backgroundColor: theme.headerChipBg,
                    borderColor: theme.headerAccent,
                  },
                ]}
              >
                <Text style={{ color: theme.onHeaderChip, fontWeight: '800', fontSize: 11 }}>
                  {lang.toUpperCase()}
                </Text>
              </Pressable>
              {canSkip && (
                <Pressable onPress={goNext} style={styles.skipBtn}>
                  <Text style={{ color: theme.headerSubtle, fontWeight: '700', fontSize: 13 }}>
                    {strings.common.skip}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
        <DripEdge color={theme.headerSurface} bgColor={theme.background} height={16} seed={currentPhase + 3} />
      </View>
    );
  };

  // 4.1 Welcome Screen (Large Mascot Illustration + Bold Quote + Dots + Peach CTA)
  if (currentStep === 'welcome') {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={theme.background}
        />
        <DripEdge color={theme.headerSurface} bgColor={theme.background} height={22} seed={11} />
        <View style={styles.welcomeTopBar}>
          <Pressable
            onPress={onToggleLanguage}
            style={[
              styles.langMiniChip,
              {
                backgroundColor: theme.primaryContainer,
                borderColor: theme.outline,
              },
            ]}
          >
            <Text style={{ color: theme.onPrimaryContainer, fontWeight: '800', fontSize: 12 }}>
              {strings.common.langBadge}
            </Text>
          </Pressable>
        </View>

        <View style={styles.welcomeContainer}>
          <AnimatedPulseView
            active
            reduceMotion={reduceMotion}
            minScale={0.96}
            maxScale={1.06}
            duration={2200}
          >
            <View
              style={[
                styles.welcomeGlowCircle,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.outline,
                  shadowColor: theme.shadow,
                },
              ]}
            >
              <AwakenMascot rankId="E" mood="happy" size={116} reduceMotion={reduceMotion} />
            </View>
          </AnimatedPulseView>

          <Text style={[styles.welcomeSystemBadge, { color: theme.secondary }]}>
            ✦ AWAKENED ✦
          </Text>

          <Text style={[styles.welcomeQuoteMain, { color: theme.onBackground }]}>
            {ob.welcomeQuote}
          </Text>

          <Text style={[styles.welcomeSubDesc, { color: theme.onSurfaceVariant }]}>
            {ob.welcomeSubDesc}
          </Text>

          {/* Mandatory Medical Disclaimer at Start (Section 8.2) */}
          <View
            style={[
              styles.disclaimerBox,
              { backgroundColor: theme.surface, borderColor: theme.outline },
            ]}
          >
            <AppIcon name="shield" size={16} color={theme.secondary} />
            <Text style={[styles.disclaimerText, { color: theme.onSurface }]}>
              {ob.medicalDisclaimer}
            </Text>
          </View>

          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.welcomePrimaryBtn,
              { backgroundColor: theme.primary, borderColor: theme.outline },
            ]}
            onPress={() => {
              playSystemFeedback('xp', soundEnabled);
              goNext();
            }}
          >
            <Text style={[styles.welcomePrimaryBtnText, { color: theme.onPrimary }]}>
              {ob.beginBtn}
            </Text>
          </AnimatedPressable>

          <Pressable
            style={styles.welcomeSkipAllBtn}
            onPress={() => onFinishOnboarding(draft, false)}
          >
            <Text style={[styles.welcomeSkipAllText, { color: theme.textMuted }]}>
              {ob.skipAllBtn}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // 4.3 Interstitial Screen (After Q7)
  if (currentStep === 'interstitial') {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={theme.background}
        />
        <View style={styles.interstitialContainer}>
          <View style={styles.interstitialIconWrap}>
            <AwakenedBrandIcon size={64} />
          </View>

          <Animated.View style={{ opacity: interFade1, marginBottom: 22 }}>
            <Text style={[styles.interstitialQuote1, { color: theme.onBackground }]}>
              {ob.interstitialQuote1}
            </Text>
          </Animated.View>

          <Animated.View style={{ opacity: interFade2, marginBottom: 36 }}>
            <Text style={[styles.interstitialQuote2, { color: theme.success }]}>
              {ob.interstitialQuote2}
            </Text>
          </Animated.View>

          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.welcomePrimaryBtn,
              { backgroundColor: theme.primary, borderColor: theme.outline },
            ]}
            onPress={goNext}
          >
            <Text style={[styles.welcomePrimaryBtnText, { color: theme.onPrimary }]}>
              {ob.continueBracketBtn}
            </Text>
          </AnimatedPressable>
        </View>
      </SafeAreaView>
    );
  }

  // 5.1 Status Window / Awakening Profile Result Screen
  if (currentStep === 'status_window') {
    const classInfo = getStarterClassLabel(previewFinalized.starterClass, lang);
    const narratorInfo = getNarratorMessages(previewFinalized.narrator, lang);
    const statRows: Array<{
      key: 'STR' | 'VIT' | 'INT' | 'WIL';
      label: string;
      val: number;
      color: string;
    }> = [
      {
        key: 'STR',
        label: ob.statStr,
        val: previewStats.STR,
        color: theme.warning,
      },
      {
        key: 'VIT',
        label: ob.statVit,
        val: previewStats.VIT,
        color: theme.success,
      },
      {
        key: 'INT',
        label: ob.statInt,
        val: previewStats.INT,
        color: theme.secondary,
      },
      {
        key: 'WIL',
        label: ob.statWil,
        val: previewStats.WIL,
        color: theme.error,
      },
    ];

    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={theme.background}
        />
        <ScrollView contentContainerStyle={styles.statusScroll}>
          <AnimatedCard
            index={0}
            reduceMotion={reduceMotion}
            style={[
              styles.statusWindowCard,
              { backgroundColor: theme.surface, borderColor: theme.outline },
            ]}
          >
            <View style={styles.statusHeaderCenter}>
              <AwakenedBrandIcon size={56} />
              <Text style={[styles.statusTitleBanner, { color: theme.secondary }]}>
                ✦ {strings.home.systemStatus} ✦
              </Text>
              <View
                style={[
                  styles.xpBonusBadge,
                  { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                ]}
              >
                <Text style={[styles.xpBonusBadgeText, { color: theme.onPrimaryContainer }]}>
                  {ob.firstAwakeningBonus}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.statusIdentityBox,
                { backgroundColor: theme.surfaceVariant, borderColor: theme.outlineVariant },
              ]}
            >
              <Text style={[styles.statusPlayerName, { color: theme.onSurface }]}>
                {previewFinalized.nickname}{' '}
                <Text style={{ color: theme.success, fontSize: 15 }}>
                  · Rank E · Lv.1
                </Text>
              </Text>
              <Text style={[styles.statusMetaLine, { color: theme.onSurfaceVariant }]}>
                {ob.pathLabel} {getPathLabel(previewFinalized.path, lang)}
              </Text>
              <Text style={[styles.statusMetaLine, { color: theme.onSurfaceVariant }]}>
                {ob.starterClassLabel} {classInfo.name}
              </Text>
              <Text style={[styles.statusMetaLine, { color: theme.onSurfaceVariant }]}>
                {ob.startingTierLabel}{' '}
                {fmt(ob.tierFormat, {
                  tier: previewFinalized.startTier,
                  mins: previewFinalized.minutesPerDay,
                })}
              </Text>
              {previewFinalized.quickWinsUntil && (
                <Text style={[styles.statusMetaLine, { color: theme.success, marginTop: 4 }]}>
                  {ob.quickWinsBanner}
                </Text>
              )}
            </View>

            {/* 4 Base Stats Bars (STR / VIT / INT / WIL) */}
            <View style={styles.statsSection}>
              {statRows.map((st) => (
                <View key={st.key} style={styles.statBarRow}>
                  <View style={styles.statLabelRow}>
                    <Text style={[styles.statKeyText, { color: st.color }]}>{st.key}</Text>
                    <Text style={[styles.statDescText, { color: theme.onSurfaceVariant }]}>
                      {st.label}
                    </Text>
                    <Text style={[styles.statValText, { color: st.color }]}>{st.val}</Text>
                  </View>
                  <AnimatedProgressBar
                    percent={Math.min(100, st.val * 2)}
                    fillColor={st.color}
                    trackColor={theme.surfaceVariant}
                    borderColor={theme.outlineVariant}
                    height={9}
                    reduceMotion={reduceMotion}
                  />
                </View>
              ))}
            </View>

            {/* Vow */}
            <View
              style={[
                styles.vowBox,
                { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
              ]}
            >
              <Text style={[styles.vowLabel, { color: theme.onPrimaryContainer }]}>
                {ob.vow66Label}
              </Text>
              <Text style={[styles.vowQuote, { color: theme.onPrimaryContainer }]}>
                “{previewFinalized.vow}”
              </Text>
              <Text style={[styles.narratorQuote, { color: theme.onPrimaryContainer }]}>
                — {narratorInfo.name}: “{narratorInfo.dailyGreeting}”
              </Text>
            </View>

            {/* First Day Quests Preview */}
            <Text style={[styles.questPreviewHeader, { color: theme.onSurface }]}>
              {fmt(ob.day1QuestsHeader, { count: previewQuests.length })}
            </Text>
            {previewQuests.map((q) => (
              <View
                key={q.templateId}
                style={[
                  styles.questPreviewItem,
                  { backgroundColor: theme.surfaceVariant, borderColor: theme.outlineVariant },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.questPreviewTitle, { color: theme.onSurface }]}>
                    • {isTh ? q.template.title_th : q.template.title_en}
                  </Text>
                  <Text style={[styles.questPreviewMeta, { color: theme.secondary }]}>
                    {q.template.slot?.toUpperCase() || 'DAILY'} · +{q.template.reward_xp} XP
                  </Text>
                </View>
              </View>
            ))}

            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.welcomePrimaryBtn,
                {
                  marginTop: 18,
                  width: '100%',
                  backgroundColor: theme.primary,
                  borderColor: theme.outline,
                },
              ]}
              onPress={() => onFinishOnboarding(previewFinalized, true)}
            >
              <Text style={[styles.welcomePrimaryBtnText, { color: theme.onPrimary }]}>
                {ob.startFirstQuestBtn}
              </Text>
            </AnimatedPressable>
          </AnimatedCard>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Under-13 Guard Screen (Rule 8.1)
  if (draft.ageBand === 'under_13' && currentStep !== 'Q2') {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={theme.background}
        />
        <View style={styles.welcomeContainer}>
          <AppIcon name="shield" size={48} color={theme.warning} />
          <Text style={[styles.welcomeQuoteMain, { color: theme.onBackground, marginTop: 16 }]}>
            {ob.under13Title}
          </Text>
          <Text style={[styles.welcomeSubDesc, { color: theme.onSurfaceVariant }]}>
            {ob.under13Desc}
          </Text>
          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.welcomePrimaryBtn,
              { backgroundColor: theme.primary, borderColor: theme.outline },
            ]}
            onPress={() => {
              updateField('ageBand', '18-24');
              setStepIdx(activeSteps.indexOf('Q2'));
            }}
          >
            <Text style={[styles.welcomePrimaryBtnText, { color: theme.onPrimary }]}>
              {ob.under13BackBtn}
            </Text>
          </AnimatedPressable>
        </View>
      </SafeAreaView>
    );
  }

  // Helper for single-choice card
  const renderOptionCard = (opts: {
    selected: boolean;
    title: string;
    subtitle?: string;
    icon?: AppIconName;
    accentColor?: string;
    onPress: () => void;
  }) => {
    const resolvedAccent = opts.accentColor
      ? resolveDynamicSurface(opts.accentColor, theme)
      : { bg: theme.primary, fg: theme.onPrimary, border: theme.outline };
    return (
      <AnimatedPressable
        key={opts.title}
        reduceMotion={reduceMotion}
        style={[
          styles.optionCard,
          {
            backgroundColor: opts.selected ? theme.primaryContainer : theme.surface,
            borderColor: opts.selected ? resolvedAccent.border : theme.outlineVariant,
          },
        ]}
        onPress={opts.onPress}
      >
        {opts.icon && (
          <View
            style={[
              styles.optionIconBadge,
              { backgroundColor: opts.selected ? resolvedAccent.bg : theme.surfaceVariant },
            ]}
          >
            <AppIcon
              name={opts.icon}
              size={20}
              color={opts.selected ? resolvedAccent.fg : theme.onSurfaceVariant}
            />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text
            style={[
              styles.optionTitle,
              { color: opts.selected ? theme.onPrimaryContainer : theme.onSurface },
            ]}
          >
            {opts.title}
          </Text>
          {opts.subtitle && (
            <Text
              style={[
                styles.optionSubtitle,
                { color: opts.selected ? theme.onPrimaryContainer : theme.onSurfaceVariant },
              ]}
            >
              {opts.subtitle}
            </Text>
          )}
        </View>
        <View
          style={[
            styles.radioCircle,
            {
              borderColor: opts.selected ? theme.outline : theme.outlineVariant,
              backgroundColor: opts.selected ? theme.primary : 'transparent',
            },
          ]}
        >
          {opts.selected && <AppIcon name="check" size={11} color={theme.onPrimary} />}
        </View>
      </AnimatedPressable>
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: bgByPhase }]}>
      <StatusBar barStyle="light-content" backgroundColor={theme.headerSurface} />
      {renderAwakeningRingHeader()}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.questionScroll}
        keyboardShouldPersistTaps="handled"
      >
        {/* Q1: Nickname */}
        {currentStep === 'Q1' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q1Title}</Text>
            <Text style={styles.qHint}>{ob.q1Hint}</Text>
            <TextInput
              value={draft.nickname}
              onChangeText={(txt) => updateField('nickname', txt)}
              placeholder={strings.common.defaultPlayer}
              placeholderTextColor={theme.placeholder}
              selectionColor={theme.outlineFocus}
              cursorColor={theme.outlineFocus}
              style={styles.textInputBox}
              maxLength={28}
            />
            <View style={styles.presetChipsRow}>
              {['Player', 'Hunter', 'Traveler', 'Awakened'].map((preset) => (
                <Pressable
                  key={preset}
                  style={[
                    styles.presetChip,
                    draft.nickname === preset && styles.presetChipActive,
                  ]}
                  onPress={() => updateField('nickname', preset)}
                >
                  <Text
                    style={{
                      color: draft.nickname === preset ? theme.onPrimaryContainer : theme.onSurfaceVariant,
                      fontWeight: '700',
                      fontSize: 13,
                    }}
                  >
                    {preset}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* Q2: Age Band (Mandatory) */}
        {currentStep === 'Q2' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q2Title}</Text>
            <Text style={styles.qHint}>{ob.q2Hint}</Text>
            {(
              [
                { id: 'under_13', label: ob.ageUnder13 },
                { id: '13-15', label: '13–15' },
                { id: '16-17', label: '16–17' },
                { id: '18-24', label: '18–24' },
                { id: '25-34', label: '25–34' },
                { id: '35-44', label: '35–44' },
                { id: '45-54', label: '45–54' },
                { id: '55-64', label: '55–64' },
                { id: '65+', label: ob.age65Plus },
              ] as Array<{ id: AgeBand; label: string }>
            ).map((opt) =>
              renderOptionCard({
                selected: draft.ageBand === opt.id,
                title: opt.label,
                onPress: () => updateField('ageBand', opt.id),
              })
            )}
            {(draft.ageBand === '13-15' || draft.ageBand === '16-17') && (
              <View style={styles.safetyNoticeCard}>
                <AppIcon name="shield" size={16} color={theme.secondary} />
                <Text style={styles.safetyNoticeText}>{ob.teenSafetyNotice}</Text>
              </View>
            )}
          </View>
        )}

        {/* Q3: Gender */}
        {currentStep === 'Q3' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q3Title}</Text>
            <Text style={styles.qHint}>{ob.q3Hint}</Text>
            {(
              [
                { id: 'male', label: ob.genderMale },
                { id: 'female', label: ob.genderFemale },
                { id: 'undisclosed', label: ob.genderUndisclosed },
              ] as Array<{ id: GenderOption; label: string }>
            ).map((opt) =>
              renderOptionCard({
                selected: draft.gender === opt.id,
                title: opt.label,
                onPress: () => updateField('gender', opt.id),
              })
            )}
          </View>
        )}

        {/* Q4: Main Path (Class) */}
        {currentStep === 'Q4' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q4Title}</Text>
            <Text style={styles.qHint}>{ob.q4Hint}</Text>
            {(
              [
                {
                  id: 'strength' as AwakeningPath,
                  icon: 'dumbbell' as AppIconName,
                  accent: theme.warning,
                  title: ob.pathStrengthTitle,
                  sub: ob.pathStrengthSub,
                },
                {
                  id: 'discipline' as AwakeningPath,
                  icon: 'brain' as AppIconName,
                  accent: theme.secondary,
                  title: ob.pathDisciplineTitle,
                  sub: ob.pathDisciplineSub,
                },
                {
                  id: 'full' as AwakeningPath,
                  icon: 'bolt' as AppIconName,
                  accent: theme.primary,
                  title: ob.pathFullTitle,
                  sub: ob.pathFullSub,
                },
              ]
            ).map((opt) =>
              renderOptionCard({
                selected: draft.path === opt.id,
                title: opt.title,
                subtitle: opt.sub,
                icon: opt.icon,
                accentColor: opt.accent,
                onPress: () => updateField('path', opt.id),
              })
            )}
          </View>
        )}

        {/* Q5: Daily Feeling */}
        {currentStep === 'Q5' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q5Title}</Text>
            {(
              [
                {
                  id: 'uneasy' as DailyFeeling,
                  icon: 'fire' as AppIconName,
                  title: ob.feelingUneasy,
                  sub: ob.feelingUneasySub,
                },
                {
                  id: 'neutral' as DailyFeeling,
                  icon: 'activity' as AppIconName,
                  title: ob.feelingNeutral,
                  sub: ob.feelingNeutralSub,
                },
                {
                  id: 'satisfied' as DailyFeeling,
                  icon: 'bolt' as AppIconName,
                  title: ob.feelingSatisfied,
                  sub: ob.feelingSatisfiedSub,
                },
              ]
            ).map((opt) =>
              renderOptionCard({
                selected: draft.feeling === opt.id,
                title: opt.title,
                subtitle: opt.sub,
                icon: opt.icon,
                onPress: () => updateField('feeling', opt.id),
              })
            )}
          </View>
        )}

        {/* Q6: Big Bosses (Max 2) */}
        {currentStep === 'Q6' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q6Title}</Text>
            <Text style={styles.qHint}>
              {fmt(ob.q6Hint, { count: draft.bosses.length })}
            </Text>
            {(
              [
                {
                  id: 'fading_fire' as BossId,
                  icon: 'fire' as AppIconName,
                  title: ob.bossFadingTitle,
                  sub: ob.bossFadingSub,
                },
                {
                  id: 'self_defeat' as BossId,
                  icon: 'lock' as AppIconName,
                  title: ob.bossSelfDefeatTitle,
                  sub: ob.bossSelfDefeatSub,
                },
                {
                  id: 'no_direction' as BossId,
                  icon: 'quest' as AppIconName,
                  title: ob.bossNoDirectionTitle,
                  sub: ob.bossNoDirectionSub,
                },
                {
                  id: 'drained' as BossId,
                  icon: 'moon' as AppIconName,
                  title: ob.bossDrainedTitle,
                  sub: ob.bossDrainedSub,
                },
                {
                  id: 'no_time' as BossId,
                  icon: 'clock' as AppIconName,
                  title: ob.bossNoTimeTitle,
                  sub: ob.bossNoTimeSub,
                },
              ]
            ).map((opt) => {
              const selected = draft.bosses.includes(opt.id);
              return renderOptionCard({
                selected,
                title: opt.title,
                subtitle: opt.sub,
                icon: opt.icon,
                accentColor: theme.warning,
                onPress: () => {
                  if (selected) {
                    updateField(
                      'bosses',
                      draft.bosses.filter((b) => b !== opt.id)
                    );
                  } else if (draft.bosses.length < 2) {
                    updateField('bosses', [...draft.bosses, opt.id]);
                  }
                },
              });
            })}
          </View>
        )}

        {/* Q7: 6 Months Future Feel */}
        {currentStep === 'Q7' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q7Title}</Text>
            {(
              [
                {
                  id: 'regret' as FutureFeel,
                  title: ob.futureRegret,
                  sub: ob.futureRegretSub,
                },
                {
                  id: 'loop' as FutureFeel,
                  title: ob.futureLoop,
                  sub: ob.futureLoopSub,
                },
                {
                  id: 'start_now' as FutureFeel,
                  title: ob.futureStartNow,
                  sub: ob.futureStartNowSub,
                },
              ]
            ).map((opt) =>
              renderOptionCard({
                selected: draft.futureFeel === opt.id,
                title: opt.title,
                subtitle: opt.sub,
                accentColor: theme.primary,
                onPress: () => updateField('futureFeel', opt.id),
              })
            )}
          </View>
        )}

        {/* Q8: 66-Day Vow */}
        {currentStep === 'Q8' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q8Title}</Text>
            <Text style={styles.qHint}>{ob.q8Hint}</Text>
            <TextInput
              value={draft.vow}
              onChangeText={(txt) => updateField('vow', txt)}
              placeholder={ob.q8Placeholder}
              placeholderTextColor={theme.placeholder}
              selectionColor={theme.outlineFocus}
              cursorColor={theme.outlineFocus}
              style={styles.textInputBox}
              maxLength={80}
            />
            <View style={styles.presetList}>
              {[
                ob.vowSamples.v1,
                ob.vowSamples.v2,
                ob.vowSamples.v3,
                ob.vowSamples.v4,
              ].map((sample) => (
                <Pressable
                  key={sample}
                  style={[
                    styles.vowSampleBtn,
                    draft.vow === sample && styles.presetChipActive,
                  ]}
                  onPress={() => updateField('vow', sample)}
                >
                  <Text
                    style={{
                      color: draft.vow === sample ? theme.onPrimaryContainer : theme.onSurface,
                      fontWeight: '700',
                      fontSize: 13,
                    }}
                  >
                    “{sample}”
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* Q9: 3-Month Future Self */}
        {currentStep === 'Q9' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q9Title}</Text>
            {(
              [
                {
                  id: 'strong_energetic' as FutureSelfId,
                  icon: 'bolt' as AppIconName,
                  title: ob.futureSelfStrong,
                },
                {
                  id: 'calm_controlled' as FutureSelfId,
                  icon: 'leaf' as AppIconName,
                  title: ob.futureSelfCalm,
                },
                {
                  id: 'confident' as FutureSelfId,
                  icon: 'crown' as AppIconName,
                  title: ob.futureSelfConfident,
                },
                {
                  id: 'role_model' as FutureSelfId,
                  icon: 'heart' as AppIconName,
                  title: ob.futureSelfRoleModel,
                },
              ]
            ).map((opt) =>
              renderOptionCard({
                selected: draft.futureSelf === opt.id,
                title: opt.title,
                icon: opt.icon,
                onPress: () => updateField('futureSelf', opt.id),
              })
            )}
          </View>
        )}

        {/* Q10: Exercise Frequency */}
        {currentStep === 'Q10' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q10Title}</Text>
            {(
              [
                { val: 0 as const, title: ob.freq0 },
                { val: 1 as const, title: ob.freq1 },
                { val: 2 as const, title: ob.freq2 },
                { val: 3 as const, title: ob.freq3 },
              ]
            ).map((opt) =>
              renderOptionCard({
                selected: draft.freqBand === opt.val,
                title: opt.title,
                onPress: () => updateField('freqBand', opt.val),
              })
            )}
          </View>
        )}

        {/* Q11: Push-up Memory Assessment */}
        {currentStep === 'Q11' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q11Title}</Text>
            <Text style={styles.qHint}>{ob.q11Hint}</Text>
            {(
              [
                { val: 0 as const, title: ob.pushup0 },
                { val: 1 as const, title: ob.pushup1 },
                { val: 2 as const, title: ob.pushup2 },
                { val: 3 as const, title: ob.pushup3 },
                { val: null, title: ob.pushupSkip },
              ]
            ).map((opt) =>
              renderOptionCard({
                selected: draft.pushupBand === opt.val,
                title: opt.title,
                onPress: () => updateField('pushupBand', opt.val),
              })
            )}
          </View>
        )}

        {/* Q12: Equipment & Location */}
        {currentStep === 'Q12' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q12Title}</Text>
            {(
              [
                {
                  id: 'bodyweight' as EquipmentOption,
                  icon: 'home' as AppIconName,
                  title: ob.equipBodyweight,
                  sub: ob.equipBodyweightSub,
                },
                {
                  id: 'home_gym' as EquipmentOption,
                  icon: 'dumbbell' as AppIconName,
                  title: ob.equipHomeGym,
                  sub: ob.equipHomeGymSub,
                },
                {
                  id: 'full_gym' as EquipmentOption,
                  icon: 'trophy' as AppIconName,
                  title: ob.equipFullGym,
                  sub: ob.equipFullGymSub,
                },
                {
                  id: 'outdoor' as EquipmentOption,
                  icon: 'leaf' as AppIconName,
                  title: ob.equipOutdoor,
                  sub: ob.equipOutdoorSub,
                },
              ]
            ).map((opt) =>
              renderOptionCard({
                selected: draft.equipment === opt.id,
                title: opt.title,
                subtitle: opt.sub,
                icon: opt.icon,
                onPress: () => updateField('equipment', opt.id),
              })
            )}
          </View>
        )}

        {/* Q13: Available Minutes Per Day */}
        {currentStep === 'Q13' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q13Title}</Text>
            <Text style={styles.qHint}>{ob.q13Hint}</Text>
            {(
              [
                {
                  mins: 10 as const,
                  title: ob.mins10Title,
                  sub: ob.mins10Sub,
                },
                {
                  mins: 15 as const,
                  title: ob.mins15Title,
                  sub: ob.mins15Sub,
                },
                {
                  mins: 30 as const,
                  title: ob.mins30Title,
                  sub: ob.mins30Sub,
                },
                {
                  mins: 60 as const,
                  title: ob.mins60Title,
                  sub: ob.mins60Sub,
                },
              ]
            ).map((opt) =>
              renderOptionCard({
                selected: draft.minutesPerDay === opt.mins,
                title: opt.title,
                subtitle: opt.sub,
                icon: 'clock',
                accentColor: theme.primary,
                onPress: () => updateField('minutesPerDay', opt.mins),
              })
            )}
          </View>
        )}

        {/* Q14: Best Time of Day */}
        {currentStep === 'Q14' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q14Title}</Text>
            {(
              [
                { id: 'morning' as BestTimeOption, label: ob.timeMorning },
                { id: 'noon' as BestTimeOption, label: ob.timeNoon },
                { id: 'evening' as BestTimeOption, label: ob.timeEvening },
                { id: 'night' as BestTimeOption, label: ob.timeNight },
                { id: 'varies' as BestTimeOption, label: ob.timeVaries },
              ]
            ).map((opt) =>
              renderOptionCard({
                selected: draft.bestTime === opt.id,
                title: opt.label,
                onPress: () => updateField('bestTime', opt.id),
              })
            )}
          </View>
        )}

        {/* Q15: Physical Safety Flags (With Consent Notice 8.5) */}
        {currentStep === 'Q15' && (
          <View style={styles.stepBlock}>
            <View style={styles.privacyBanner}>
              <AppIcon name="lock" size={16} color={theme.secondary} />
              <Text style={styles.privacyBannerText}>{ob.q15PrivacyBanner}</Text>
            </View>
            <Text style={styles.qTitle}>{ob.q15Title}</Text>
            {(
              [
                { id: 'none' as SafetyFlag, label: ob.safetyNone },
                { id: 'past_injury' as SafetyFlag, label: ob.safetyPastInjury },
                { id: 'injured_now' as SafetyFlag, label: ob.safetyInjuredNow },
                { id: 'medical_limit' as SafetyFlag, label: ob.safetyMedicalLimit },
                { id: 'pregnancy' as SafetyFlag, label: ob.safetyPregnancy },
                { id: 'unsure' as SafetyFlag, label: ob.safetyUnsure },
                { id: 'undisclosed' as SafetyFlag, label: ob.safetyUndisclosed },
              ]
            ).map((opt) => {
              const selected = draft.safetyFlags.includes(opt.id);
              return renderOptionCard({
                selected,
                title: opt.label,
                onPress: () => {
                  if (opt.id === 'none') {
                    updateField('safetyFlags', ['none']);
                    return;
                  }
                  const withoutNone = draft.safetyFlags.filter((f) => f !== 'none');
                  if (selected) {
                    const next = withoutNone.filter((f) => f !== opt.id);
                    updateField('safetyFlags', next.length > 0 ? next : ['none']);
                  } else {
                    updateField('safetyFlags', [...withoutNone, opt.id]);
                  }
                },
              });
            })}
          </View>
        )}

        {/* Q16: Energy Level 1..5 */}
        {currentStep === 'Q16' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q16Title}</Text>
            <Text style={styles.qHint}>{ob.q16Hint}</Text>
            <View style={styles.energyScaleRow}>
              {([1, 2, 3, 4, 5] as const).map((lvl) => {
                const active = draft.energy === lvl;
                return (
                  <AnimatedPressable
                    key={lvl}
                    reduceMotion={reduceMotion}
                    style={[
                      styles.energyBtn,
                      {
                        backgroundColor: active ? theme.primary : theme.surface,
                        borderColor: active ? theme.outline : theme.outlineVariant,
                      },
                    ]}
                    onPress={() => updateField('energy', lvl)}
                  >
                    <Text
                      style={{
                        color: active ? theme.onPrimary : theme.onSurface,
                        fontWeight: '900',
                        fontSize: 20,
                      }}
                    >
                      {lvl}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>
            <View style={styles.energyLabelsRow}>
              <Text style={{ color: theme.onSurfaceVariant, fontSize: 12 }}>
                {ob.energyLow}
              </Text>
              <Text style={{ color: theme.secondary, fontSize: 12, fontWeight: '700' }}>
                {ob.energyHigh}
              </Text>
            </View>
          </View>
        )}

        {/* Q17: Bedtime & Wake Time (Shared WheelTimePickerModal + Quick Presets) */}
        {currentStep === 'Q17' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q17Title}</Text>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
                gap: 8,
              }}
            >
              <Text style={styles.qHint}>{ob.bedtimeLabel}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={ob.bedtimePickerA11y}
                onPress={() => setSleepTimePickerField('bedtime')}
                style={[
                  styles.presetChip,
                  styles.presetChipActive,
                  { flexDirection: 'row', alignItems: 'center', gap: 6 },
                ]}
              >
                <AppIcon name="clock" size={14} color={theme.onPrimaryContainer} />
                <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900' }}>
                  {(() => {
                    const p = parseTimeHHMM(draft.bedtime, 23, 0);
                    return formatTimeDisplay(p.hour, p.minute, deviceUse24h);
                  })()}
                </Text>
                <AppIcon name="edit" size={12} color={theme.onPrimaryContainer} />
              </Pressable>
            </View>
            <View style={styles.presetChipsRow}>
              {['21:30', '22:00', '22:30', '23:00', '23:30', '00:00', '01:00'].map((tm) => {
                const p = parseTimeHHMM(tm, 23, 0);
                return (
                  <Pressable
                    key={tm}
                    style={[
                      styles.presetChip,
                      draft.bedtime === tm && styles.presetChipActive,
                    ]}
                    onPress={() => updateField('bedtime', tm)}
                  >
                    <Text
                      style={{
                        color: draft.bedtime === tm ? theme.onPrimaryContainer : theme.onSurface,
                        fontWeight: '800',
                      }}
                    >
                      {formatTimeDisplay(p.hour, p.minute, deviceUse24h)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 18,
                marginBottom: 8,
                gap: 8,
              }}
            >
              <Text style={styles.qHint}>{ob.wakeTimeLabel}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={ob.wakeTimePickerA11y}
                onPress={() => setSleepTimePickerField('wakeTime')}
                style={[
                  styles.presetChip,
                  styles.presetChipActive,
                  { flexDirection: 'row', alignItems: 'center', gap: 6 },
                ]}
              >
                <AppIcon name="clock" size={14} color={theme.onPrimaryContainer} />
                <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900' }}>
                  {(() => {
                    const p = parseTimeHHMM(draft.wakeTime, 7, 0);
                    return formatTimeDisplay(p.hour, p.minute, deviceUse24h);
                  })()}
                </Text>
                <AppIcon name="edit" size={12} color={theme.onPrimaryContainer} />
              </Pressable>
            </View>
            <View style={styles.presetChipsRow}>
              {['05:30', '06:00', '06:30', '07:00', '07:30', '08:00', '09:00'].map((tm) => {
                const p = parseTimeHHMM(tm, 7, 0);
                return (
                  <Pressable
                    key={tm}
                    style={[
                      styles.presetChip,
                      draft.wakeTime === tm && styles.presetChipActive,
                    ]}
                    onPress={() => updateField('wakeTime', tm)}
                  >
                    <Text
                      style={{
                        color: draft.wakeTime === tm ? theme.onPrimaryContainer : theme.onSurface,
                        fontWeight: '800',
                      }}
                    >
                      {formatTimeDisplay(p.hour, p.minute, deviceUse24h)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {/* Q18: Preferred Activities */}
        {currentStep === 'Q18' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q18Title}</Text>
            <View style={styles.presetChipsRow}>
              {(
                [
                  { id: 'walk' as ActivityPreference, label: ob.actWalk },
                  { id: 'run' as ActivityPreference, label: ob.actRun },
                  { id: 'bodyweight' as ActivityPreference, label: ob.actBodyweight },
                  { id: 'weights' as ActivityPreference, label: ob.actWeights },
                  { id: 'yoga_stretch' as ActivityPreference, label: ob.actYoga },
                  { id: 'bike' as ActivityPreference, label: ob.actBike },
                  { id: 'swim' as ActivityPreference, label: ob.actSwim },
                  { id: 'dance' as ActivityPreference, label: ob.actDance },
                  { id: 'sport_martial' as ActivityPreference, label: ob.actSport },
                  { id: 'unsure' as ActivityPreference, label: ob.actUnsure },
                ]
              ).map((act) => {
                const active = draft.activities.includes(act.id);
                return (
                  <Pressable
                    key={act.id}
                    style={[styles.activityChip, active && styles.presetChipActive]}
                    onPress={() => {
                      if (active) {
                        updateField(
                          'activities',
                          draft.activities.filter((a) => a !== act.id)
                        );
                      } else {
                        updateField('activities', [...draft.activities, act.id]);
                      }
                    }}
                  >
                    <Text
                      style={{
                        color: active ? theme.onPrimaryContainer : theme.onSurface,
                        fontWeight: '700',
                        fontSize: 13,
                      }}
                    >
                      {active ? '✓ ' : ''}
                      {act.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {/* Q19: Daily Discipline Quests (Max 3) */}
        {currentStep === 'Q19' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q19Title}</Text>
            <Text style={styles.qHint}>
              {fmt(ob.q19Hint, { count: draft.disciplinePicks.length })}
            </Text>
            {(
              [
                { id: 'no_snooze' as DisciplinePickId, title: ob.discNoSnooze },
                {
                  id: 'water_goal' as DisciplinePickId,
                  title: fmt(ob.discWaterGoal, { ml: draft.waterGoalMl }),
                },
                { id: 'no_social_30m' as DisciplinePickId, title: ob.discNoSocial },
                { id: 'read_learn_15m' as DisciplinePickId, title: ob.discReadLearn },
                {
                  id: 'cold_shower' as DisciplinePickId,
                  title: ob.discColdShower,
                  warning: ob.discColdShowerWarn,
                },
                { id: 'reduce_sugar_fried' as DisciplinePickId, title: ob.discReduceSugar },
                { id: 'meditate_3m' as DisciplinePickId, title: ob.discMeditate },
                { id: 'journal_short' as DisciplinePickId, title: ob.discJournal },
                { id: 'sleep_on_time' as DisciplinePickId, title: ob.discSleepOnTime },
              ]
            )
              .filter((item) => {
                if (item.id === 'cold_shower' && shouldHideColdShower(draft.safetyFlags)) {
                  return false;
                }
                if (item.id === 'reduce_sugar_fried' && shouldHideReduceSugar(draft.ageBand)) {
                  return false;
                }
                return true;
              })
              .map((item) => {
                const selected = draft.disciplinePicks.includes(item.id);
                return (
                  <View key={item.id}>
                    {renderOptionCard({
                      selected,
                      title: item.title,
                      subtitle: item.warning,
                      accentColor: theme.primary,
                      onPress: () => {
                        if (selected) {
                          updateField(
                            'disciplinePicks',
                            draft.disciplinePicks.filter((p) => p !== item.id)
                          );
                        } else if (draft.disciplinePicks.length < 3) {
                          updateField('disciplinePicks', [
                            ...draft.disciplinePicks,
                            item.id,
                          ]);
                        }
                      },
                    })}
                    {item.id === 'water_goal' && selected && (
                      <View style={[styles.presetChipsRow, { marginBottom: 10, marginLeft: 8 }]}>
                        {[1500, 2000, 2500, 3000].map((ml) => (
                          <Pressable
                            key={ml}
                            style={[
                              styles.presetChip,
                              draft.waterGoalMl === ml && styles.presetChipActive,
                            ]}
                            onPress={() => updateField('waterGoalMl', ml)}
                          >
                            <Text
                              style={{
                                color: draft.waterGoalMl === ml ? theme.onPrimaryContainer : theme.onSurfaceVariant,
                                fontWeight: '800',
                                fontSize: 12,
                              }}
                            >
                              {(ml / 1000).toFixed(1)} L ({ml} ml)
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
          </View>
        )}

        {/* Q20: Narrator Tone */}
        {currentStep === 'Q20' && (
          <View style={styles.stepBlock}>
            <Text style={styles.qTitle}>{ob.q20Title}</Text>
            {(
              [
                {
                  id: 'gentle' as NarratorTone,
                  title: ob.narratorGentleTitle,
                  sub: ob.narratorGentleSample,
                },
                {
                  id: 'friend' as NarratorTone,
                  title: ob.narratorFriendTitle,
                  sub: ob.narratorFriendSample,
                },
                {
                  id: 'coach' as NarratorTone,
                  title: ob.narratorCoachTitle,
                  sub: ob.narratorCoachSample,
                },
                {
                  id: 'adventurer' as NarratorTone,
                  title: ob.narratorAdventurerTitle,
                  sub: ob.narratorAdventurerSample,
                },
              ]
            ).map((opt) =>
              renderOptionCard({
                selected: draft.narrator === opt.id,
                title: opt.title,
                subtitle: opt.sub,
                onPress: () => updateField('narrator', opt.id),
              })
            )}
          </View>
        )}

        {/* Q21: Awakening Commitment (3-Second Hold Button + Single-Tap Accessibility) */}
        {currentStep === 'Q21' && (
          <View style={styles.stepBlock}>
            <View style={{ alignItems: 'center', marginBottom: 14 }}>
              <AwakenedBrandIcon size={72} />
            </View>
            <Text style={[styles.qTitle, { textAlign: 'center' }]}>{ob.q21Title}</Text>
            <Text style={[styles.qHint, { textAlign: 'center' }]}>{ob.q21Hint}</Text>

            <View style={styles.pledgeVowCard}>
              <Text style={styles.pledgeVowText}>
                {fmt(ob.q21PledgeBody, {
                  name: draft.nickname || strings.common.defaultPlayer,
                })}
              </Text>
              <Text style={styles.pledgeGoalSub}>
                {fmt(ob.q21VowLine, {
                  vow: draft.vow || ob.q21DefaultVow,
                })}
              </Text>
            </View>

            {/* 3-Second Hold Button */}
            <Pressable
              onPressIn={startHoldPledge}
              onPressOut={stopHold}
              style={[
                styles.holdPledgeBtn,
                isHoldingPledge && { borderColor: theme.outlineFocus, transform: [{ scale: 0.98 }] },
              ]}
            >
              <View
                style={[
                  styles.holdFillBar,
                  { width: `${holdPercent}%` },
                ]}
              />
              <Text style={styles.holdPledgeBtnText}>
                {isHoldingPledge
                  ? fmt(ob.q21Holding, { pct: holdPercent })
                  : ob.q21HoldBtn}
              </Text>
            </Pressable>

            {/* Accessibility Single-Tap Alternative (Section 4.5 & 10.4) */}
            <Pressable
              style={styles.singleTapAccessBtn}
              onPress={triggerPledgeSuccess}
            >
              <Text style={styles.singleTapAccessText}>{ob.q21SingleTap}</Text>
            </Pressable>

            {/* Non-Confirmshaming Secondary Button (Section 0.3 & 4.5) */}
            <Pressable
              style={styles.notReadyBtn}
              onPress={() => onFinishOnboarding(draft, false)}
            >
              <Text style={styles.notReadyBtnText}>{ob.q21NotReady}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      {/* Bottom Next Bar for Q1..Q20 */}
      {currentStep !== 'Q21' && (
        <View style={styles.bottomBar}>
          <View style={styles.bottomBarRow}>
            <View style={styles.pageDotsRow}>
              {[1, 2, 3, 4].map((p) => {
                const active = currentPhase === p;
                const passed = currentPhase > p;
                return (
                  <View
                    key={p}
                    style={{
                      width: active ? 22 : 9,
                      height: 9,
                      borderRadius: 5,
                      backgroundColor: active || passed ? theme.primary : theme.surfaceVariant,
                      borderWidth: 1.5,
                      borderColor: active || passed ? theme.outline : theme.outlineVariant,
                    }}
                  />
                );
              })}
              <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, fontWeight: '800', marginLeft: 6 }}>
                {ob.bottomContinueHint}
              </Text>
            </View>

            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.nextCirclePeachBtn,
                draft.ageBand === 'under_13' && currentStep === 'Q2' && { backgroundColor: theme.warning },
              ]}
              onPress={goNext}
              accessibilityRole="button"
              accessibilityLabel={strings.common.next}
            >
              <Text
                style={[
                  styles.nextCirclePeachBtnText,
                  draft.ageBand === 'under_13' && currentStep === 'Q2' && { color: theme.onWarning },
                ]}
              >
                →
              </Text>
            </AnimatedPressable>
          </View>
        </View>
      )}

      <WheelTimePickerModal
        visible={sleepTimePickerField !== null}
        title={
          sleepTimePickerField === 'bedtime'
            ? ob.pickBedtimeTitle
            : ob.pickWakeTimeTitle
        }
        initialValue={
          sleepTimePickerField === 'bedtime'
            ? draft.bedtime || '23:00'
            : draft.wakeTime || '07:00'
        }
        lang={lang}
        defaultMinuteStep={5}
        allowStepToggle
        summaryMode="sleep"
        hapticsEnabled={soundEnabled}
        onCancel={() => setSleepTimePickerField(null)}
        onConfirm={(picked) => {
          if (sleepTimePickerField) {
            updateField(sleepTimePickerField, picked);
          }
          setSleepTimePickerField(null);
        }}
      />
    </SafeAreaView>
  );
};

const createStyles = (theme: AppTheme) => StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  welcomeTopBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  welcomeContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 26,
  },
  welcomeGlowCircle: {
    width: 146,
    height: 146,
    borderRadius: 73,
    backgroundColor: theme.surface,
    borderWidth: stroke,
    borderColor: theme.outline,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    shadowColor: theme.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 0,
    elevation: 4,
  },
  welcomeSystemBadge: {
    color: theme.secondary,
    fontWeight: '900',
    fontSize: 12,
    letterSpacing: 2,
    marginBottom: 14,
  },
  welcomeQuoteMain: {
    color: theme.onBackground,
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 32,
    marginBottom: 14,
  },
  welcomeSubDesc: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 20,
  },
  disclaimerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surface,
    borderColor: theme.outline,
    borderWidth: 2,
    borderRadius: radius.input,
    padding: 12,
    marginBottom: 24,
  },
  disclaimerText: {
    flex: 1,
    color: theme.onSurface,
    fontSize: 11.5,
    lineHeight: 17,
  },
  welcomePrimaryBtn: {
    backgroundColor: theme.primary,
    paddingVertical: 15,
    paddingHorizontal: 36,
    borderRadius: radius.chip,
    borderWidth: stroke,
    borderColor: theme.outline,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    maxWidth: 360,
  },
  welcomePrimaryBtnText: {
    color: theme.onPrimary,
    fontWeight: '900',
    fontSize: 16,
    letterSpacing: 0.5,
  },
  welcomeSkipAllBtn: {
    marginTop: 18,
    paddingVertical: 8,
  },
  welcomeSkipAllText: {
    color: theme.textMuted,
    fontSize: 12.5,
    fontWeight: '700',
  },
  topHeader: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.outlineVariant,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    paddingVertical: 6,
    paddingRight: 8,
  },
  ringCenterWrap: {
    alignItems: 'center',
  },
  ringSegmentsRow: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 4,
  },
  ringSegmentPill: {
    height: 5,
    borderRadius: 3,
  },
  phaseLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: '700',
  },
  rightHeaderBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  langMiniChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.outline,
    backgroundColor: theme.primaryContainer,
  },
  skipBtn: {
    paddingVertical: 6,
    paddingLeft: 4,
  },
  questionScroll: {
    padding: 20,
    paddingBottom: 40,
  },
  stepBlock: {
    gap: 10,
  },
  qTitle: {
    color: theme.onBackground,
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 28,
    marginBottom: 2,
  },
  qHint: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 8,
  },
  textInputBox: {
    backgroundColor: theme.surface,
    borderColor: theme.outlineFocus,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: '700',
  },
  presetChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.outlineVariant,
  },
  presetChipActive: {
    borderColor: theme.outline,
    backgroundColor: theme.primaryContainer,
  },
  activityChip: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.outlineVariant,
  },
  presetList: {
    gap: 8,
    marginTop: 8,
  },
  vowSampleBtn: {
    padding: 13,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.outlineVariant,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 15,
    borderWidth: 1.5,
    gap: 12,
  },
  optionIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 21,
  },
  optionSubtitle: {
    color: theme.onSurfaceVariant,
    fontSize: 12.5,
    marginTop: 3,
    lineHeight: 18,
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  safetyNoticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: theme.surfaceVariant,
    borderWidth: 1,
    borderColor: theme.secondary,
    marginTop: 6,
  },
  safetyNoticeText: {
    flex: 1,
    color: theme.onSurface,
    fontSize: 12,
    lineHeight: 18,
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 12,
    backgroundColor: theme.surfaceVariant,
    borderWidth: 1,
    borderColor: theme.outlineVariant,
    marginBottom: 6,
  },
  privacyBannerText: {
    flex: 1,
    color: theme.onSurface,
    fontSize: 12,
    lineHeight: 17,
  },
  energyScaleRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  energyBtn: {
    flex: 1,
    paddingVertical: 18,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  energyLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  interstitialContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  interstitialIconWrap: {
    marginBottom: 28,
  },
  interstitialQuote1: {
    color: theme.onBackground,
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 30,
  },
  interstitialQuote2: {
    color: theme.secondary,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 25,
  },
  pledgeVowCard: {
    backgroundColor: theme.surface,
    borderColor: theme.outline,
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 18,
    marginVertical: 10,
    alignItems: 'center',
  },
  pledgeVowText: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 25,
  },
  pledgeGoalSub: {
    color: theme.secondary,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 10,
  },
  holdPledgeBtn: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: theme.primary,
    borderColor: theme.outline,
    borderWidth: 2,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  holdFillBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: theme.primaryGlow,
  },
  holdPledgeBtnText: {
    color: theme.onPrimary,
    fontWeight: '900',
    fontSize: 14,
    textAlign: 'center',
  },
  singleTapAccessBtn: {
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  singleTapAccessText: {
    color: theme.link,
    fontSize: 12.5,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  notReadyBtn: {
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  notReadyBtnText: {
    color: theme.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  bottomBar: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: theme.outlineVariant,
    backgroundColor: theme.surface,
  },
  bottomBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pageDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  nextCirclePeachBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.primary,
    borderWidth: stroke,
    borderColor: theme.outline,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.shadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.5,
    shadowRadius: 0,
    elevation: 4,
  },
  nextCirclePeachBtnText: {
    color: theme.onPrimary,
    fontWeight: '900',
    fontSize: 24,
  },
  nextPrimaryBtn: {
    backgroundColor: theme.primary,
    paddingVertical: 15,
    borderRadius: radius.chip,
    borderWidth: stroke,
    borderColor: theme.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextPrimaryBtnText: {
    color: theme.onPrimary,
    fontWeight: '900',
    fontSize: 16,
  },
  statusScroll: {
    padding: 18,
    paddingBottom: 40,
  },
  statusWindowCard: {
    backgroundColor: theme.surface,
    borderColor: theme.outline,
    borderWidth: 2,
    borderRadius: 20,
    padding: 20,
  },
  statusHeaderCenter: {
    alignItems: 'center',
    marginBottom: 14,
  },
  statusTitleBanner: {
    color: theme.secondary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 2,
    marginTop: 8,
  },
  xpBonusBadge: {
    marginTop: 6,
    backgroundColor: theme.primaryContainer,
    borderColor: theme.outline,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  xpBonusBadgeText: {
    color: theme.onPrimaryContainer,
    fontWeight: '800',
    fontSize: 12,
  },
  statusIdentityBox: {
    backgroundColor: theme.surfaceVariant,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.outlineVariant,
    marginBottom: 14,
    gap: 4,
  },
  statusPlayerName: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 4,
  },
  statusMetaLine: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: '600',
  },
  statsSection: {
    gap: 10,
    marginBottom: 16,
  },
  statBarRow: {
    gap: 4,
  },
  statLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statKeyText: {
    fontWeight: '900',
    fontSize: 13,
    width: 38,
  },
  statDescText: {
    flex: 1,
    color: theme.onSurfaceVariant,
    fontSize: 12,
  },
  statValText: {
    fontWeight: '900',
    fontSize: 13,
  },
  vowBox: {
    backgroundColor: theme.primaryContainer,
    borderColor: theme.outline,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  vowLabel: {
    color: theme.onPrimaryContainer,
    fontSize: 11.5,
    fontWeight: '700',
  },
  vowQuote: {
    color: theme.onPrimaryContainer,
    fontSize: 15,
    fontWeight: '900',
    marginTop: 4,
  },
  narratorQuote: {
    color: theme.onPrimaryContainer,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  questPreviewHeader: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 8,
  },
  questPreviewItem: {
    backgroundColor: theme.surfaceVariant,
    borderRadius: 10,
    padding: 11,
    borderWidth: 1,
    borderColor: theme.outlineVariant,
    marginBottom: 6,
  },
  questPreviewTitle: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: '700',
  },
  questPreviewMeta: {
    color: theme.secondary,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
});
