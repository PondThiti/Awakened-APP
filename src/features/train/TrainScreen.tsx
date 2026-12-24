import React, { useEffect, useMemo, useState } from 'react';
import {
  NativeModules,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppTheme, radius, stroke } from '../../app/theme';
import type { SubTabRequest } from '../../app/AppShell';
import { SegmentedTabs } from '../components/InkComponents';
import { useAwakened } from '../../data/repository';
import { fmt, t } from '../../l10n/translations';
import {
  TrainingDayType,
  WorkoutSetItem,
  WorkoutType,
} from '../../core/engine/types';
import {
  addDaysToDayKey,
  formatDurationMMSS,
  getLocalDayKey,
  getWeekdayOneBased,
} from '../../core/utils/dateUtils';
import { playSystemFeedback } from '../../services/soundService';
import { AppIcon, AppIconName } from '../components/AppIcons';
import {
  AnimatedBarColumn,
  AnimatedCard,
  AnimatedNumberText,
  AnimatedPressable,
  AnimatedPulseView,
  AnimatedScreenWrapper,
} from '../components/AnimatedComponents';

type ExerciseKey = keyof ReturnType<typeof t>['train']['exercises'];

interface ExerciseItem {
  id: string;
  key: ExerciseKey;
}

const EXERCISES: ExerciseItem[] = [
  { id: 'Push-up', key: 'pushup' },
  { id: 'Sit-up', key: 'situp' },
  { id: 'Squat', key: 'squat' },
  { id: 'Plank (sec)', key: 'plank' },
  { id: 'Lunges', key: 'lunges' },
  { id: 'Pull-up', key: 'pullup' },
  { id: 'Burpee', key: 'burpee' },
  { id: 'Jumping Jacks', key: 'jumpingJacks' },
];

function getExerciseDisplayName(
  exerciseId: string,
  exercises: ReturnType<typeof t>['train']['exercises']
): string {
  const match = EXERCISES.find((e) => e.id.toLowerCase() === exerciseId.toLowerCase());
  if (match) {
    return exercises[match.key];
  }
  return exerciseId;
}

export const TrainScreen: React.FC<{
  theme: AppTheme;
  subTabRequest?: SubTabRequest<'reps' | 'timer' | 'pomodoro' | 'plan' | 'history'> | null;
}> = ({ theme, subTabRequest }) => {
  // Keep screen awake during workouts & timers (Section 6.5)
  useEffect(() => {
    try {
      NativeModules?.AwakenedNative?.setKeepScreenOn?.(true);
    } catch {
      // Ignore if unavailable
    }
    return () => {
      try {
        NativeModules?.AwakenedNative?.setKeepScreenOn?.(false);
      } catch {
        // Ignore if unavailable
      }
    };
  }, []);

  const {
    db,
    todayKey,
    logWorkout,
    logPomodoro,
    logRestDayCheckin,
    updateTrainingPlanDay,
    applyTrainingPreset,
    setPomodoroTimerState,
    setWorkoutTimerState,
  } = useAwakened();

  const [subTab, setSubTab] = useState<'reps' | 'timer' | 'pomodoro' | 'plan' | 'history'>('reps');
  useEffect(() => {
    if (subTabRequest?.subTab) {
      setSubTab(subTabRequest.subTab);
    }
  }, [subTabRequest?.token, subTabRequest?.subTab]);
  const lang = db.profile.language;
  const strings = t(lang);
  const tr = strings.train;
  const reduceMotion = db.profile.reduceEffects;

  // 1. Rep Counter state
  const [selectedExercise, setSelectedExercise] = useState('Push-up');
  const [customExercise, setCustomExercise] = useState('');
  const [currentReps, setCurrentReps] = useState(12);
  const [loggedSets, setLoggedSets] = useState<WorkoutSetItem[]>([]);
  const [restCountdownSec, setRestCountdownSec] = useState(0);
  const [feelingRating, setFeelingRating] = useState(4);
  const [exercisePickerOpen, setExercisePickerOpen] = useState(false);
  const [workoutTypePickerOpen, setWorkoutTypePickerOpen] = useState(false);
  const [pomoOptionsOpen, setPomoOptionsOpen] = useState(false);
  const isClassic = theme.uiLayout === 'classic';

  // Rest countdown effect
  useEffect(() => {
    if (restCountdownSec <= 0) return;
    const id = setInterval(() => {
      setRestCountdownSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [restCountdownSec]);

  // 2. Timestamp-based Workout Timer (Section 6.5)
  const [workoutType, setWorkoutType] = useState<WorkoutType>('walk');
  const [distanceKmInput, setDistanceKmInput] = useState('');
  const [, setTick] = useState(0);

  const wTimer = db.activeWorkoutTimer;
  const pTimer = db.activePomodoroTimer;
  const anyTimerRunning = Boolean(wTimer?.isRunning || pTimer?.isRunning);

  // Only run the 1-second UI tick while a workout or Pomodoro timer is actively running
  useEffect(() => {
    if (!anyTimerRunning) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [anyTimerRunning]);

  const workoutElapsedSec = wTimer
    ? wTimer.accumulatedSec +
      (wTimer.isRunning && wTimer.startedAtMs
        ? Math.floor((Date.now() - wTimer.startedAtMs) / 1000)
        : 0)
    : 0;

  // 3. Timestamp-based Pomodoro Timer (Section 6.6)
  const [pomoTaskName, setPomoTaskName] = useState('');
  const [pomoFocusMin, setPomoFocusMin] = useState(25);
  const pomoElapsedSec = pTimer
    ? pTimer.accumulatedSec +
      (pTimer.isRunning && pTimer.startedAtMs
        ? Math.floor((Date.now() - pTimer.startedAtMs) / 1000)
        : 0)
    : 0;
  const pomoRemainingSec = pTimer
    ? Math.max(0, pTimer.targetSec - pomoElapsedSec)
    : pomoFocusMin * 60;

  // Single O(N) memoized 7-day workout & focus trend series
  const history7Days = useMemo(() => {
    const keys = Array.from({ length: 7 }, (_, i) => addDaysToDayKey(todayKey, -(6 - i)));
    const wMap = new Map<string, number>();
    const fMap = new Map<string, number>();
    for (const k of keys) {
      wMap.set(k, 0);
      fMap.set(k, 0);
    }
    for (const a of db.activities) {
      if (a.deletedAt) continue;
      if (a.type !== 'workout' && a.type !== 'focus') continue;
      const dk = getLocalDayKey(a.occurredAt, a.tzOffsetMin);
      if (a.type === 'workout' && wMap.has(dk)) {
        wMap.set(dk, (wMap.get(dk) ?? 0) + (a.value || 0));
      } else if (a.type === 'focus' && fMap.has(dk)) {
        fMap.set(dk, (fMap.get(dk) ?? 0) + (a.value || 0));
      }
    }
    return keys.map((dk) => ({
      dayKey: dk,
      wMin: wMap.get(dk) ?? 0,
      fMin: fMap.get(dk) ?? 0,
    }));
  }, [db.activities, todayKey]);

  const subTabs: ReadonlyArray<{
    id: 'reps' | 'timer' | 'pomodoro' | 'plan' | 'history';
    icon: AppIconName;
    label: string;
  }> = [
    { id: 'reps', icon: 'dumbbell', label: strings.train.repCounterTab },
    { id: 'timer', icon: 'clock', label: strings.train.timerTab },
    { id: 'pomodoro', icon: 'quest', label: strings.train.pomodoroTab },
    { id: 'plan', icon: 'calendar', label: strings.train.planTab },
    { id: 'history', icon: 'chart', label: strings.train.historyTab },
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <SegmentedTabs
        tabs={subTabs}
        activeId={subTab}
        onSelect={setSubTab}
        theme={theme}
        style={{ marginHorizontal: 14, marginTop: 10 }}
      />

      <AnimatedScreenWrapper triggerKey={subTab} reduceMotion={reduceMotion}>
        <ScrollView contentContainerStyle={styles.content}>
          {/* 1. REP COUNTER */}
          {subTab === 'reps' && (
            <AnimatedCard
              index={0}
              reduceMotion={reduceMotion}
              style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <View style={styles.headerRow}>
                <View style={styles.inlineIconRow}>
                  <AppIcon name="dumbbell" size={18} color={theme.workout} />
                  <Text style={[styles.cardTitle, { color: theme.text }]}>
                    {tr.repCounterTitle}
                  </Text>
                </View>
                <View style={styles.inlineIconRow}>
                  <AppIcon name="shield" size={12} color={theme.success} />
                  <Text style={{ color: theme.success, fontSize: 10, fontWeight: '700' }}>
                    {tr.wakelockBadge}
                  </Text>
                </View>
              </View>

              {!isClassic && (
                <Pressable
                  onPress={() => setExercisePickerOpen((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={strings.common.change}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minHeight: 48,
                    paddingHorizontal: 12,
                    marginTop: 10,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: theme.border,
                    backgroundColor: theme.bgSecondary,
                  }}
                >
                  <Text style={{ color: theme.text, fontWeight: '800', fontSize: 13.5, flex: 1 }} numberOfLines={1}>
                    {getExerciseDisplayName(selectedExercise, tr.exercises)}
                  </Text>
                  <Text style={{ color: theme.secondary, fontWeight: '800', fontSize: 12.5 }}>
                    {exercisePickerOpen ? `${strings.common.hideDetails} ▴` : `${strings.common.change} ▾`}
                  </Text>
                </Pressable>
              )}

              {(isClassic || exercisePickerOpen) && (
                <View style={{ marginTop: 10 }}>
                  <View style={styles.chipRow}>
                    {EXERCISES.map((ex) => {
                      const active = selectedExercise === ex.id;
                      return (
                        <AnimatedPressable
                          key={ex.id}
                          reduceMotion={reduceMotion}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                              borderColor: active ? theme.outline : theme.border,
                            },
                          ]}
                          onPress={() => {
                            setSelectedExercise(ex.id);
                            setExercisePickerOpen(false);
                          }}
                        >
                          <Text
                            style={{
                              color: active ? theme.onStateSelected : theme.textSecondary,
                              fontWeight: '800',
                              fontSize: 12,
                            }}
                          >
                            {tr.exercises[ex.key]}
                          </Text>
                        </AnimatedPressable>
                      );
                    })}
                  </View>

                  <TextInput
                    value={customExercise}
                    onChangeText={(txt) => {
                      setCustomExercise(txt);
                      if (txt.trim()) setSelectedExercise(txt.trim());
                    }}
                    placeholder={tr.customExercisePlaceholder}
                    placeholderTextColor={theme.placeholder}
                    selectionColor={theme.outlineFocus}
                    cursorColor={theme.outlineFocus}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.bgSecondary,
                        color: theme.text,
                        borderColor: theme.border,
                        marginTop: 10,
                      },
                    ]}
                  />
                </View>
              )}

              {/* Big Animated Rep Counter Display */}
              <View
                style={[
                  styles.repBox,
                  { backgroundColor: theme.bgSecondary, borderColor: theme.border },
                ]}
              >
                <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '700' }}>
                  {getExerciseDisplayName(selectedExercise, tr.exercises)} ·{' '}
                  {fmt(tr.setNumber, { num: loggedSets.length + 1 })}
                </Text>
                <AnimatedNumberText
                  value={currentReps}
                  reduceMotion={reduceMotion}
                  style={[styles.repNumber, { color: theme.workout }]}
                />
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>{tr.repsUnit}</Text>

                <View style={styles.repBtnRow}>
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[styles.repControlBtn, { borderColor: theme.border, backgroundColor: theme.card }]}
                    onPress={() => setCurrentReps((r) => Math.max(1, r - 1))}
                  >
                    <Text style={[styles.repControlText, { color: theme.text }]}>−1</Text>
                  </AnimatedPressable>
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[styles.repControlBtn, { borderColor: theme.outline, backgroundColor: theme.stateSelected }]}
                    onPress={() => setCurrentReps((r) => r + 1)}
                  >
                    <Text style={[styles.repControlText, { color: theme.onStateSelected }]}>+1</Text>
                  </AnimatedPressable>
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[styles.repControlBtn, { borderColor: theme.outline, backgroundColor: theme.primaryContainer }]}
                    onPress={() => setCurrentReps((r) => r + 5)}
                  >
                    <Text style={[styles.repControlText, { color: theme.onPrimaryContainer }]}>+5</Text>
                  </AnimatedPressable>
                </View>

                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline, width: '100%', minHeight: 48, marginTop: 12 }]}
                  onPress={() => {
                    setLoggedSets((prev) => [
                      ...prev,
                      {
                        exerciseName: selectedExercise,
                        setIndex: prev.length + 1,
                        reps: currentReps,
                        restSec: 60,
                      },
                    ]);
                    setRestCountdownSec(60);
                    playSystemFeedback('xp', db.profile.soundEnabled);
                  }}
                >
                  <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
                    {fmt(tr.finishSetWithRest, { num: loggedSets.length + 1 })}
                  </Text>
                </AnimatedPressable>

                {restCountdownSec > 0 && (
                  <View style={[styles.restBanner, { borderTopColor: theme.outlineVariant }]}>
                    <View style={styles.inlineIconRow}>
                      <AppIcon name="clock" size={14} color={theme.warning} />
                      <Text style={{ color: theme.warning, fontWeight: '800', fontSize: 14 }}>
                        {tr.restTimerLabel}{' '}
                        {formatDurationMMSS(restCountdownSec)}
                      </Text>
                    </View>
                    <Pressable onPress={() => setRestCountdownSec(0)}>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        {tr.skipRestBtn}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>

              {/* Logged Sets & Complete Workout */}
              {loggedSets.length > 0 && (
                <View style={{ marginTop: 14 }}>
                  <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 6 }}>
                    {fmt(tr.completedSetsHeader, { count: loggedSets.length })}
                  </Text>
                  {loggedSets.map((s, idx) => (
                    <Text key={idx} style={{ color: theme.textSecondary, fontSize: 13, marginBottom: 2 }}>
                      {fmt(tr.completedSetRow, {
                        num: s.setIndex,
                        name: getExerciseDisplayName(s.exerciseName, tr.exercises),
                        reps: s.reps,
                      })}
                    </Text>
                  ))}

                  {/* Feeling 1-5 */}
                  <View style={[styles.chipRow, { marginTop: 10 }]}>
                    <Text style={{ color: theme.textSecondary, fontSize: 12, alignSelf: 'center' }}>
                      {tr.feelingLabel}
                    </Text>
                    {[1, 2, 3, 4, 5].map((f) => (
                      <AnimatedPressable
                        key={f}
                        reduceMotion={reduceMotion}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: feelingRating === f ? theme.successContainer : theme.bgSecondary,
                            borderColor: feelingRating === f ? theme.success : theme.border,
                          },
                        ]}
                        onPress={() => setFeelingRating(f)}
                      >
                        <View style={styles.inlineIconRow}>
                          <Text style={{ color: feelingRating === f ? theme.onSuccessContainer : theme.text, fontWeight: '800' }}>
                            {f}
                          </Text>
                          <AppIcon
                            name="star"
                            size={12}
                            color={feelingRating === f ? theme.onSuccessContainer : theme.warning}
                          />
                        </View>
                      </AnimatedPressable>
                    ))}
                  </View>

                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: theme.success, borderColor: theme.outline, marginTop: 12, alignItems: 'center' },
                    ]}
                    onPress={() => {
                      const estDurationSec = Math.max(300, loggedSets.length * 180);
                      logWorkout(
                        fmt(tr.strengthSessionTitle, {
                          exercise: getExerciseDisplayName(selectedExercise, tr.exercises),
                          sets: loggedSets.length,
                        }),
                        {
                          workoutType: 'strength',
                          durationSec: estDurationSec,
                          feeling: feelingRating,
                          planCompleted: loggedSets.length >= 3,
                          sets: loggedSets,
                        },
                        fmt(tr.strengthSessionNote, { sets: loggedSets.length })
                      );
                      setLoggedSets([]);
                      setRestCountdownSec(0);
                    }}
                  >
                    <View style={styles.inlineIconRow}>
                      <AppIcon name="trophy" size={16} color={theme.onSuccess} />
                      <Text style={[styles.primaryBtnText, { color: theme.onSuccess }]}>
                        {tr.completeWorkout} {tr.completeWorkoutBonus}
                      </Text>
                    </View>
                  </AnimatedPressable>
                </View>
              )}
            </AnimatedCard>
          )}

          {/* 2. WORKOUT TIMER */}
          {subTab === 'timer' && (
            <AnimatedCard
              index={0}
              reduceMotion={reduceMotion}
              style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <View style={styles.inlineIconRow}>
                <AppIcon name="clock" size={18} color={theme.secondary} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {tr.workoutTimerTitle}
                </Text>
              </View>
              <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 4 }}>
                {tr.workoutTimerDesc}
              </Text>

              {!isClassic && (
                <Pressable
                  onPress={() => setWorkoutTypePickerOpen((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={strings.common.change}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minHeight: 48,
                    paddingHorizontal: 12,
                    marginTop: 10,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: theme.border,
                    backgroundColor: theme.bgSecondary,
                  }}
                >
                  <Text style={{ color: theme.text, fontWeight: '800', fontSize: 13.5, flex: 1 }} numberOfLines={1}>
                    {tr.workoutTypes[workoutType]}
                    {distanceKmInput.trim() ? ` · ${distanceKmInput} km` : ''}
                  </Text>
                  <Text style={{ color: theme.secondary, fontWeight: '800', fontSize: 12.5 }}>
                    {workoutTypePickerOpen ? `${strings.common.hideDetails} ▴` : `${strings.common.change} ▾`}
                  </Text>
                </Pressable>
              )}

              {(isClassic || workoutTypePickerOpen) && (
                <View style={{ marginTop: 10 }}>
                  <View style={styles.chipRow}>
                    {(['walk', 'run', 'bike', 'stretch', 'cardio', 'strength'] as WorkoutType[]).map(
                      (wt) => {
                        const active = workoutType === wt;
                        return (
                          <AnimatedPressable
                            key={wt}
                            reduceMotion={reduceMotion}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                                borderColor: active ? theme.outline : theme.border,
                              },
                            ]}
                            onPress={() => setWorkoutType(wt)}
                          >
                            <Text
                              style={{
                                color: active ? theme.onStateSelected : theme.textSecondary,
                                fontWeight: '800',
                                fontSize: 12,
                              }}
                            >
                              {tr.workoutTypes[wt]}
                            </Text>
                          </AnimatedPressable>
                        );
                      }
                    )}
                  </View>

                  {(workoutType === 'walk' || workoutType === 'run' || workoutType === 'bike') && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
                      <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                        {tr.distanceOptionalLabel}
                      </Text>
                      <TextInput
                        value={distanceKmInput}
                        onChangeText={setDistanceKmInput}
                        keyboardType="numeric"
                        placeholder="2.5"
                        placeholderTextColor={theme.placeholder}
                        selectionColor={theme.outlineFocus}
                        cursorColor={theme.outlineFocus}
                        style={[
                          styles.input,
                          {
                            width: 90,
                            backgroundColor: theme.bgSecondary,
                            color: theme.text,
                            borderColor: theme.border,
                          },
                        ]}
                      />
                    </View>
                  )}
                </View>
              )}

              <View
                style={[
                  styles.repBox,
                  { backgroundColor: theme.bgSecondary, borderColor: theme.border, marginTop: 14 },
                ]}
              >
                <AnimatedPulseView
                  active={Boolean(wTimer?.isRunning)}
                  reduceMotion={reduceMotion}
                  minScale={1}
                  maxScale={1.06}
                  duration={1000}
                >
                  <Text style={[styles.repNumber, { color: theme.secondary }]}>
                    {formatDurationMMSS(workoutElapsedSec)}
                  </Text>
                </AnimatedPulseView>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {tr.workoutXpHint}
                </Text>

                <View style={[styles.repBtnRow, { marginTop: 14 }]}>
                  {!wTimer?.isRunning ? (
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline, flex: 1 }]}
                      onPress={() =>
                        setWorkoutTimerState({
                          isRunning: true,
                          isPaused: false,
                          startedAtMs: Date.now(),
                          accumulatedSec: wTimer?.accumulatedSec ?? 0,
                          targetSec: 0,
                          label: workoutType,
                          mode: 'workout',
                          workoutType,
                        })
                      }
                    >
                      <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
                        {wTimer ? tr.resumeBtn : tr.startWorkoutBtn}
                      </Text>
                    </AnimatedPressable>
                  ) : (
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[styles.primaryBtn, { backgroundColor: theme.warning, borderColor: theme.outline, flex: 1 }]}
                      onPress={() =>
                        setWorkoutTimerState({
                          ...wTimer,
                          isRunning: false,
                          isPaused: true,
                          accumulatedSec: workoutElapsedSec,
                          startedAtMs: null,
                        })
                      }
                    >
                      <Text style={[styles.primaryBtnText, { color: theme.onWarning }]}>
                        {tr.pauseBtn}
                      </Text>
                    </AnimatedPressable>
                  )}

                  {workoutElapsedSec > 0 && (
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[styles.primaryBtn, { backgroundColor: theme.success, borderColor: theme.outline, flex: 1 }]}
                      onPress={() => {
                        const distKm = parseFloat(distanceKmInput);
                        logWorkout(
                          fmt(tr.workoutSessionLogTitle, { type: tr.workoutTypes[workoutType] }),
                          {
                            workoutType,
                            durationSec: Math.max(60, workoutElapsedSec),
                            distanceM: !Number.isNaN(distKm) && distKm > 0 ? Math.round(distKm * 1000) : undefined,
                            feeling: 4,
                            planCompleted: true,
                          }
                        );
                        setWorkoutTimerState(null);
                        setDistanceKmInput('');
                      }}
                    >
                      <Text style={[styles.primaryBtnText, { color: theme.onSuccess }]}>
                        {tr.finishAndClaimBtn}
                      </Text>
                    </AnimatedPressable>
                  )}
                </View>
              </View>
            </AnimatedCard>
          )}

          {/* 3. POMODORO FOCUS TIMER */}
          {subTab === 'pomodoro' && (
            <AnimatedCard
              index={0}
              reduceMotion={reduceMotion}
              style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <View style={styles.inlineIconRow}>
                <AppIcon name="quest" size={18} color={theme.focus} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {tr.pomodoroTitle}
                </Text>
              </View>
              <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 4 }}>
                {tr.pomodoroNote}
              </Text>

              {!isClassic && (
                <Pressable
                  onPress={() => setPomoOptionsOpen((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={strings.common.sessionOptionsToggle}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minHeight: 48,
                    paddingHorizontal: 12,
                    marginTop: 10,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: theme.border,
                    backgroundColor: theme.bgSecondary,
                  }}
                >
                  <Text style={{ color: theme.text, fontWeight: '800', fontSize: 13, flex: 1 }} numberOfLines={1}>
                    {pomoFocusMin} {strings.common.minutesShort} · {pomoTaskName.trim() || tr.pomoDefaultSession}
                  </Text>
                  <Text style={{ color: theme.secondary, fontWeight: '800', fontSize: 12.5 }}>
                    {pomoOptionsOpen ? `${strings.common.hideDetails} ▴` : `${strings.common.options} ▾`}
                  </Text>
                </Pressable>
              )}

              {(isClassic || pomoOptionsOpen) && (
                <View style={{ marginTop: 10 }}>
                  <TextInput
                    value={pomoTaskName}
                    onChangeText={setPomoTaskName}
                    placeholder={tr.pomodoroTaskPlaceholder}
                    placeholderTextColor={theme.placeholder}
                    selectionColor={theme.outlineFocus}
                    cursorColor={theme.outlineFocus}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.bgSecondary,
                        color: theme.text,
                        borderColor: theme.border,
                      },
                    ]}
                  />

                  {/* Duration Presets */}
                  <View style={[styles.chipRow, { marginTop: 10 }]}>
                    {[
                      { min: 25, label: tr.pomoPreset25 },
                      { min: 15, label: tr.pomoPreset15 },
                      { min: 45, label: tr.pomoPreset45 },
                    ].map((p) => {
                      const active = pomoFocusMin === p.min && !pTimer;
                      return (
                        <AnimatedPressable
                          key={p.min}
                          reduceMotion={reduceMotion}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                              borderColor: active ? theme.outline : theme.border,
                            },
                          ]}
                          onPress={() => {
                            setPomoFocusMin(p.min);
                            setPomodoroTimerState(null);
                          }}
                        >
                          <Text
                            style={{
                              color: active ? theme.onStateSelected : theme.textSecondary,
                              fontWeight: '800',
                              fontSize: 12,
                            }}
                          >
                            {p.label}
                          </Text>
                        </AnimatedPressable>
                      );
                    })}
                  </View>
                </View>
              )}

              <View
                style={[
                  styles.repBox,
                  { backgroundColor: theme.bgSecondary, borderColor: theme.border, marginTop: 14 },
                ]}
              >
                <Text style={{ color: theme.focus, fontWeight: '800', fontSize: 13 }}>
                  {pomoTaskName.trim() || tr.pomoDefaultSession}
                </Text>
                <AnimatedPulseView
                  active={Boolean(pTimer?.isRunning)}
                  reduceMotion={reduceMotion}
                  minScale={1}
                  maxScale={1.06}
                  duration={1000}
                >
                  <Text style={[styles.repNumber, { color: theme.focus }]}>
                    {formatDurationMMSS(pomoRemainingSec)}
                  </Text>
                </AnimatedPulseView>

                <View style={[styles.repBtnRow, { marginTop: 12 }]}>
                  {!pTimer?.isRunning ? (
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline, flex: 1 }]}
                      onPress={() =>
                        setPomodoroTimerState({
                          isRunning: true,
                          isPaused: false,
                          startedAtMs: Date.now(),
                          accumulatedSec: pTimer?.accumulatedSec ?? 0,
                          targetSec: pTimer?.targetSec ?? pomoFocusMin * 60,
                          label: pomoTaskName || tr.pomodoroTab,
                          mode: 'focus',
                        })
                      }
                    >
                      <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
                        {pTimer ? tr.pomoResumeBtn : tr.pomoStartBtn}
                      </Text>
                    </AnimatedPressable>
                  ) : (
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[styles.primaryBtn, { backgroundColor: theme.warning, borderColor: theme.outline, flex: 1 }]}
                      onPress={() =>
                        setPomodoroTimerState({
                          ...pTimer,
                          isRunning: false,
                          isPaused: true,
                          accumulatedSec: pomoElapsedSec,
                          startedAtMs: null,
                        })
                      }
                    >
                      <Text style={[styles.primaryBtnText, { color: theme.onWarning }]}>
                        {tr.pomoPauseBtn}
                      </Text>
                    </AnimatedPressable>
                  )}

                  {pTimer && (
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[styles.secondaryBtn, { borderColor: theme.danger }]}
                      onPress={() => setPomodoroTimerState(null)}
                    >
                      <Text style={{ color: theme.danger, fontWeight: '800', fontSize: 12 }}>
                        {tr.pomoCancelBtn}
                      </Text>
                    </AnimatedPressable>
                  )}
                </View>

                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: theme.success, borderColor: theme.outline, width: 260, marginTop: 12 },
                  ]}
                  onPress={() => {
                    playSystemFeedback('timerDone', db.profile.soundEnabled);
                    logPomodoro({
                      taskName: pomoTaskName.trim() || tr.pomoDoneTaskDefault,
                      focusSec: pomoFocusMin * 60,
                      plannedSec: pomoFocusMin * 60,
                      completed: true,
                    });
                    setPomodoroTimerState(null);
                    setPomoTaskName('');
                  }}
                >
                  <Text style={[styles.primaryBtnText, { color: theme.onSuccess }]}>
                    {tr.pomoCompleteBtn}
                  </Text>
                </AnimatedPressable>
              </View>
            </AnimatedCard>
          )}

          {/* 4. WEEKLY TRAINING PLAN */}
          {subTab === 'plan' && (
            <AnimatedCard
              index={0}
              reduceMotion={reduceMotion}
              style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <View style={styles.inlineIconRow}>
                <AppIcon name="calendar" size={18} color={theme.secondary} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {tr.weeklyPlanTitle}
                </Text>
              </View>
              <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 4, marginBottom: 10 }}>
                {tr.weeklyPlanDesc}
              </Text>

              <View style={[styles.chipRow, { marginBottom: 12 }]}>
                {(
                  [
                    { id: 'light', icon: 'leaf' as AppIconName, label: tr.presetLight },
                    { id: 'balanced', icon: 'shield' as AppIconName, label: tr.presetBalanced },
                    { id: 'flexible', icon: 'bolt' as AppIconName, label: tr.presetFlexible },
                  ] as const
                ).map((pr) => (
                  <AnimatedPressable
                    key={pr.id}
                    reduceMotion={reduceMotion}
                    style={[
                      styles.chip,
                      { backgroundColor: theme.bgSecondary, borderColor: theme.outline },
                    ]}
                    onPress={() => applyTrainingPreset(pr.id)}
                  >
                    <View style={styles.inlineIconRow}>
                      <AppIcon name={pr.icon} size={13} color={theme.secondary} />
                      <Text style={{ color: theme.secondary, fontWeight: '800', fontSize: 12 }}>
                        {pr.label}
                      </Text>
                    </View>
                  </AnimatedPressable>
                ))}
              </View>

              {db.trainingPlan.map((day) => {
                const dayNames = [
                  strings.calendar.weekdaysFull.d1,
                  strings.calendar.weekdaysFull.d2,
                  strings.calendar.weekdaysFull.d3,
                  strings.calendar.weekdaysFull.d4,
                  strings.calendar.weekdaysFull.d5,
                  strings.calendar.weekdaysFull.d6,
                  strings.calendar.weekdaysFull.d7,
                ];
                const types: TrainingDayType[] = [
                  'upper',
                  'lower',
                  'full',
                  'cardio',
                  'stretch',
                  'rest',
                ];
                const isTodayWeekday = getWeekdayOneBased(todayKey) === day.weekday;

                return (
                  <View
                    key={day.weekday}
                    style={[
                      styles.planRow,
                      {
                        backgroundColor: isTodayWeekday
                          ? theme.primaryContainer
                          : theme.bgSecondary,
                        borderColor: isTodayWeekday ? theme.outline : theme.border,
                      },
                    ]}
                  >
                    <View style={{ width: 90 }}>
                      <Text
                        style={{
                          color: isTodayWeekday ? theme.onPrimaryContainer : theme.text,
                          fontWeight: '800',
                          fontSize: 13,
                        }}
                      >
                        {dayNames[day.weekday - 1]}
                      </Text>
                      {isTodayWeekday && (
                        <Text style={{ color: theme.onPrimaryContainer, fontSize: 10, fontWeight: '800' }}>
                          {strings.common.today}
                        </Text>
                      )}
                    </View>

                    <View style={[styles.chipRow, { flex: 1 }]}>
                      {types.map((tp) => {
                        const active = day.dayType === tp;
                        return (
                          <Pressable
                            key={tp}
                            style={[
                              styles.miniPlanChip,
                              {
                                backgroundColor: active
                                  ? tp === 'rest'
                                    ? theme.success
                                    : theme.primary
                                  : theme.card,
                                borderColor: theme.border,
                              },
                            ]}
                            onPress={() => updateTrainingPlanDay(day.weekday, tp)}
                          >
                            <Text
                              style={{
                                color: active
                                  ? tp === 'rest'
                                    ? theme.onSuccess
                                    : theme.onPrimary
                                  : theme.textSecondary,
                                fontSize: 10,
                                fontWeight: '800',
                              }}
                            >
                              {tr.planDayTypes[tp]}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}

              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: theme.success, borderColor: theme.outline, marginTop: 12, alignItems: 'center' },
                ]}
                onPress={() => logRestDayCheckin(tr.checkinPlannedRestNote)}
              >
                <View style={styles.inlineIconRow}>
                  <AppIcon name="leaf" size={14} color={theme.onSuccess} />
                  <Text style={[styles.primaryBtnText, { color: theme.onSuccess }]}>
                    {tr.checkinPlannedRestBtn}
                  </Text>
                </View>
              </AnimatedPressable>
            </AnimatedCard>
          )}

          {/* 5. TRAINING & FOCUS HISTORY */}
          {subTab === 'history' && (
            <AnimatedCard
              index={0}
              reduceMotion={reduceMotion}
              style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <View style={styles.inlineIconRow}>
                <AppIcon name="chart" size={18} color={theme.workout} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {tr.historyTitle}
                </Text>
              </View>

              <View style={styles.chartRow}>
                {history7Days.map(({ dayKey: dk, wMin, fMin }, idx) => {
                  const total = wMin + fMin;
                  const hPct = Math.min(100, Math.max(8, Math.round((total / 60) * 100)));

                  return (
                    <View key={dk} style={styles.chartBarCol}>
                      <Text style={{ color: theme.textMuted, fontSize: 10 }}>{total}m</Text>
                      <AnimatedBarColumn
                        percent={hPct}
                        color={wMin >= fMin ? theme.workout : theme.focus}
                        trackColor={theme.bgSecondary}
                        delay={idx * 45}
                        reduceMotion={reduceMotion}
                      />
                      <Text style={{ color: theme.textSecondary, fontSize: 10 }}>
                        {dk.slice(8)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </AnimatedCard>
          )}
        </ScrollView>
      </AnimatedScreenWrapper>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  inlineIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  subTabBar: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
    borderBottomWidth: 1,
  },
  subTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
  },
  content: {
    padding: 16,
    paddingBottom: 100,
    gap: 14,
  },
  card: {
    borderRadius: radius.card,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2.5,
    borderRightWidth: stroke + 2.5,
    padding: 15,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '900',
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
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.input,
    borderWidth: stroke,
    fontSize: 14,
    fontWeight: '700',
  },
  repBox: {
    marginTop: 12,
    padding: 16,
    borderRadius: radius.card,
    borderWidth: stroke,
    alignItems: 'center',
  },
  repNumber: {
    fontSize: 48,
    fontWeight: '900',
    marginVertical: 4,
  },
  repBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
    width: '100%',
    justifyContent: 'center',
  },
  repControlBtn: {
    minWidth: 82,
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radius.chip,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repControlText: {
    fontSize: 18,
    fontWeight: '900',
  },
  primaryBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.chip,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontWeight: '900',
    fontSize: 13.5,
    textAlign: 'center',
  },
  secondaryBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.chip,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1.5,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    marginBottom: 8,
    gap: 8,
  },
  miniPlanChip: {
    minHeight: 40,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.chip,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 130,
    marginTop: 14,
  },
  chartBarCol: {
    alignItems: 'center',
    flex: 1,
    gap: 4,
  },
});
