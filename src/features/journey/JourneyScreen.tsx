import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppTheme, radius, stroke } from '../../app/theme';
import type { SubTabRequest } from '../../app/AppShell';
import {
  SegmentedTabs,
  WeeklyCollectibleCardData,
  WeeklyInkCardShowcase,
} from '../components/InkComponents';
import { useAwakened } from '../../data/repository';
import { fmt, t, TRANSLATIONS } from '../../l10n/translations';
import { addDaysToDayKey, getLocalDayKey } from '../../core/utils/dateUtils';
import {
  buildMonthGrid,
  formatCalendarYear,
  getMonthName,
  getWeekdayHeaders,
  parseDayKey,
  shiftMonth,
} from '../../core/utils/calendarUtils';
import { AppIcon, AppIconName } from '../components/AppIcons';
import {
  AnimatedCard,
  AnimatedPressable,
  AnimatedProgressBar,
  AnimatedScreenWrapper,
} from '../components/AnimatedComponents';

type MoodLevelKey = keyof typeof TRANSLATIONS.th.journey.moodLevels;
type MoodTagId = keyof typeof TRANSLATIONS.th.journey.moodTags;
type QuickMoodNoteKey = keyof typeof TRANSLATIONS.th.journey.quickMoodNotes;

const MOOD_LEVELS: ReadonlyArray<{
  level: number;
  key: MoodLevelKey;
  symbol: string;
  icon: AppIconName;
}> = [
  { level: 1, key: 'l1', symbol: '🌧️', icon: 'moon' },
  { level: 2, key: 'l2', symbol: '🌥️', icon: 'water' },
  { level: 3, key: 'l3', symbol: '⛅', icon: 'clock' },
  { level: 4, key: 'l4', symbol: '🌊', icon: 'shield' },
  { level: 5, key: 'l5', symbol: '🌿', icon: 'check' },
  { level: 6, key: 'l6', symbol: '⚡', icon: 'bolt' },
  { level: 7, key: 'l7', symbol: '✨', icon: 'star' },
];

const MOOD_TAGS: ReadonlyArray<{
  id: MoodTagId;
  icon: AppIconName;
}> = [
  { id: 'rest', icon: 'moon' },
  { id: 'work', icon: 'quest' },
  { id: 'study', icon: 'brain' },
  { id: 'sleep', icon: 'clock' },
  { id: 'workout', icon: 'dumbbell' },
  { id: 'family', icon: 'heart' },
  { id: 'meal', icon: 'meal' },
  { id: 'focus', icon: 'star' },
];

const QUICK_MOOD_NOTE_KEYS: ReadonlyArray<QuickMoodNoteKey> = [
  'n1',
  'n2',
  'n3',
  'n4',
  'n5',
];

export const JourneyScreen: React.FC<{
  theme: AppTheme;
  subTabRequest?: SubTabRequest<'journal' | 'mood' | 'calendar' | 'recap'> | null;
}> = ({ theme, subTabRequest }) => {
  const {
    db,
    todayKey,
    levelState,
    currentRank,
    todayMetrics,
    streakState,
    saveJournalEntry,
    deleteJournalEntry,
    logMoodEntry,
    deleteMoodEntry,
    recordAppEvent,
  } = useAwakened();

  const [subTab, setSubTab] = useState<'journal' | 'mood' | 'calendar' | 'recap'>('journal');
  useEffect(() => {
    if (subTabRequest?.subTab) {
      setSubTab(subTabRequest.subTab);
    }
  }, [subTabRequest?.token, subTabRequest?.subTab]);
  const lang = db.profile.language;
  const strings = t(lang);
  const jr = strings.journey;
  const isTh = lang === 'th';
  const reduceMotion = db.profile.reduceEffects;

  // Journal state
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [journalTitle, setJournalTitle] = useState('');
  const [journalBody, setJournalBody] = useState('');
  const [journalCat, setJournalCat] = useState('reflection');
  const [searchText, setSearchText] = useState('');

  // Mood state
  const [selectedMood, setSelectedMood] = useState(4);
  const [selectedTags, setSelectedTags] = useState<string[]>(['rest']);
  const [moodNote, setMoodNote] = useState('');
  const [moodGridOpen, setMoodGridOpen] = useState(false);
  const [moodContextOpen, setMoodContextOpen] = useState(false);
  const [moodInsightsOpen, setMoodInsightsOpen] = useState(false);
  const [journalHistoryOpen, setJournalHistoryOpen] = useState(false);
  const isClassic = theme.uiLayout === 'classic';

  // Calendar state based on user's device local time
  const todayKeyParsed = parseDayKey(todayKey);
  const [calendarYear, setCalendarYear] = useState(todayKeyParsed.year);
  const [calendarMonthIndex, setCalendarMonthIndex] = useState(todayKeyParsed.monthIndex);
  const [selectedDayKey, setSelectedDayKey] = useState(todayKey);
  const [showCalendarPicker, setShowCalendarPicker] = useState(false);

  const charCount = journalBody.trim().length;
  const filteredJournals = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return db.journals;
    return db.journals.filter(
      (j) =>
        j.title.toLowerCase().includes(q) ||
        j.body.toLowerCase().includes(q) ||
        j.entryDate.includes(q)
    );
  }, [db.journals, searchText]);

  // Pre-indexed day sets/maps so the 42-cell month calendar renders in O(42) instead of O(42 × N)
  const { activityDaySet, activitiesByDayMap, hasAnyWaterActivity } = useMemo(() => {
    const daySet = new Set<string>();
    const byDay = new Map<string, typeof db.activities>();
    let anyWater = false;
    for (const a of db.activities) {
      if (a.deletedAt) continue;
      if (a.type === 'water') anyWater = true;
      const dk = getLocalDayKey(a.occurredAt, a.tzOffsetMin);
      daySet.add(dk);
      const list = byDay.get(dk);
      if (list) list.push(a);
      else byDay.set(dk, [a]);
    }
    return { activityDaySet: daySet, activitiesByDayMap: byDay, hasAnyWaterActivity: anyWater };
  }, [db.activities]);

  const { journalDaySet, journalsByDayMap } = useMemo(() => {
    const daySet = new Set<string>();
    const byDay = new Map<string, typeof db.journals>();
    for (const j of db.journals) {
      daySet.add(j.entryDate);
      const list = byDay.get(j.entryDate);
      if (list) list.push(j);
      else byDay.set(j.entryDate, [j]);
    }
    return { journalDaySet: daySet, journalsByDayMap: byDay };
  }, [db.journals]);

  const { moodDaySet, moodsByDayMap, todayMoodLogs, distinctMoodLevelsCount, moodDistribution, topMood } =
    useMemo(() => {
      const daySet = new Set<string>();
      const byDay = new Map<string, typeof db.moods>();
      const levelCounts = new Map<number, number>();
      for (const m of db.moods) {
        daySet.add(m.dayKey);
        const list = byDay.get(m.dayKey);
        if (list) list.push(m);
        else byDay.set(m.dayKey, [m]);
        levelCounts.set(m.moodLevel, (levelCounts.get(m.moodLevel) ?? 0) + 1);
      }
      const dist = MOOD_LEVELS.map((m) => ({
        ...m,
        count: levelCounts.get(m.level) ?? 0,
      }));
      const top = [...dist].sort((a, b) => b.count - a.count)[0];
      return {
        moodDaySet: daySet,
        moodsByDayMap: byDay,
        todayMoodLogs: byDay.get(todayKey) ?? [],
        distinctMoodLevelsCount: levelCounts.size,
        moodDistribution: dist,
        topMood: top,
      };
    }, [db.moods, todayKey]);

  const last14Days = useMemo(
    () => Array.from({ length: 14 }, (_, i) => addDaysToDayKey(todayKey, -(13 - i))),
    [todayKey]
  );
  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToDayKey(todayKey, -(6 - i))),
    [todayKey]
  );

  // Mood derived state
  const activeMoodMeta =
    MOOD_LEVELS.find((m) => m.level === selectedMood) ?? MOOD_LEVELS[3];
  const recentMoodLogs = useMemo(() => db.moods.slice(0, 8), [db.moods]);

  const subTabs: ReadonlyArray<{
    id: 'journal' | 'mood' | 'calendar' | 'recap';
    icon: AppIconName;
    label: string;
  }> = [
    { id: 'journal', icon: 'journal', label: strings.journey.journalTab },
    { id: 'mood', icon: 'heart', label: strings.journey.moodTab },
    { id: 'calendar', icon: 'calendar', label: strings.journey.calendarTab },
    { id: 'recap', icon: 'activity', label: strings.journey.recapTab },
  ];

  const weeklyCards: WeeklyCollectibleCardData[] = [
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
      unlocked: todayMetrics.water_ml > 0 || hasAnyWaterActivity,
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
  ];

  const activeMoodCopy = jr.moodLevels[activeMoodMeta.key];

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <SegmentedTabs
        tabs={subTabs}
        activeId={subTab}
        onSelect={(id) => {
          setSubTab(id);
          if (id === 'recap') {
            recordAppEvent('recap_viewed_total', 1);
          }
        }}
        theme={theme}
        style={{ marginHorizontal: 16, marginTop: 10 }}
      />

      <AnimatedScreenWrapper triggerKey={subTab} reduceMotion={reduceMotion}>
        <ScrollView contentContainerStyle={styles.content}>
          {/* 1. DAILY JOURNAL */}
          {subTab === 'journal' && (
            <>
              <AnimatedCard
                index={0}
                reduceMotion={reduceMotion}
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <View style={styles.inlineIconRow}>
                  <AppIcon name="journal" size={18} color={theme.mind} />
                  <Text style={[styles.cardTitle, { color: theme.text }]}>
                    {editingId ? jr.editJournalTitle : jr.writeJournalTitle}
                  </Text>
                </View>
                <Text
                  style={{
                    color: charCount >= 20 ? theme.success : theme.textSecondary,
                    fontSize: 12,
                    marginTop: 4,
                    marginBottom: 10,
                  }}
                >
                  {jr.journalHint} ({charCount}/20 {strings.common.charsUnit})
                </Text>

                <View style={[styles.chipRow, { marginBottom: 10 }]}>
                  {(
                    [
                      { id: 'reflection', icon: 'brain' as AppIconName, label: jr.catReflection },
                      { id: 'gratitude', icon: 'heart' as AppIconName, label: jr.catGratitude },
                      { id: 'wins', icon: 'trophy' as AppIconName, label: jr.catWins },
                    ]
                  ).map((c) => {
                    const active = journalCat === c.id;
                    return (
                      <AnimatedPressable
                        key={c.id}
                        reduceMotion={reduceMotion}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                            borderColor: active ? theme.outline : theme.border,
                          },
                        ]}
                        onPress={() => setJournalCat(c.id)}
                      >
                        <View style={styles.inlineIconRow}>
                          <AppIcon
                            name={c.icon}
                            size={13}
                            color={active ? theme.onStateSelected : theme.textSecondary}
                          />
                          <Text
                            style={{
                              color: active ? theme.onStateSelected : theme.textSecondary,
                              fontWeight: '800',
                              fontSize: 12,
                            }}
                          >
                            {c.label}
                          </Text>
                        </View>
                      </AnimatedPressable>
                    );
                  })}
                </View>

                <TextInput
                  value={journalTitle}
                  onChangeText={setJournalTitle}
                  placeholder={jr.journalTitlePlaceholder}
                  placeholderTextColor={theme.placeholder}
                  selectionColor={theme.outlineFocus}
                  cursorColor={theme.outlineFocus}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.bgSecondary,
                      color: theme.text,
                      borderColor: theme.border,
                      marginBottom: 8,
                    },
                  ]}
                />

                <TextInput
                  value={journalBody}
                  onChangeText={setJournalBody}
                  multiline
                  numberOfLines={4}
                  placeholder={jr.journalBodyPlaceholder}
                  placeholderTextColor={theme.placeholder}
                  selectionColor={theme.outlineFocus}
                  cursorColor={theme.outlineFocus}
                  style={[
                    styles.textArea,
                    {
                      backgroundColor: theme.bgSecondary,
                      color: theme.text,
                      borderColor: theme.border,
                    },
                  ]}
                />

                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: theme.primary, borderColor: theme.outline, marginTop: 12 },
                  ]}
                  onPress={() => {
                    if (!journalBody.trim()) return;
                    saveJournalEntry({
                      id: editingId,
                      title: journalTitle,
                      body: journalBody,
                      category: journalCat,
                    });
                    setEditingId(undefined);
                    setJournalTitle('');
                    setJournalBody('');
                  }}
                >
                  <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
                    {editingId ? jr.saveChangesBtn : jr.saveJournalBtn}
                  </Text>
                </AnimatedPressable>
              </AnimatedCard>

              {/* Search & Past Entries (details on demand) */}
              <AnimatedCard
                index={1}
                reduceMotion={reduceMotion}
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                {!isClassic && (
                  <Pressable
                    onPress={() => setJournalHistoryOpen((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={strings.common.pastEntriesToggle}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      minHeight: 48,
                      gap: 8,
                    }}
                  >
                    <View style={[styles.inlineIconRow, { flex: 1 }]}>
                      <AppIcon name="journal" size={16} color={theme.mind} />
                      <Text style={[styles.cardTitle, { color: theme.text }]}>
                        {strings.common.pastEntriesToggle} ({db.journals.length})
                      </Text>
                    </View>
                    <Text style={{ color: theme.textSecondary, fontWeight: '900', fontSize: 14 }}>
                      {journalHistoryOpen ? '▴' : '▾'}
                    </Text>
                  </Pressable>
                )}

                {(isClassic || journalHistoryOpen) && (
                  <View style={!isClassic ? { marginTop: 10 } : undefined}>
                    <TextInput
                      value={searchText}
                      onChangeText={setSearchText}
                      placeholder={jr.searchJournalPlaceholder}
                      placeholderTextColor={theme.placeholder}
                      selectionColor={theme.outlineFocus}
                      cursorColor={theme.outlineFocus}
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.bgSecondary,
                          color: theme.text,
                          borderColor: theme.border,
                          marginBottom: 10,
                        },
                      ]}
                    />

                    {filteredJournals.map((j) => (
                  <View
                    key={j.id}
                    style={[
                      styles.journalCard,
                      { backgroundColor: theme.bgSecondary, borderColor: theme.border },
                    ]}
                  >
                    <View style={styles.headerRow}>
                      <Text style={{ color: theme.text, fontWeight: '800', fontSize: 14 }}>
                        {j.title}
                      </Text>
                      <Text style={{ color: theme.mind, fontSize: 11, fontWeight: '700' }}>
                        {j.entryDate} · +{j.xpAwarded} XP
                      </Text>
                    </View>
                    <Text style={{ color: theme.textSecondary, fontSize: 13, marginTop: 6, lineHeight: 19 }}>
                      {j.body}
                    </Text>
                    <View style={[styles.chipRow, { marginTop: 8 }]}>
                      <Pressable
                        style={styles.inlineIconRow}
                        onPress={() => {
                          setEditingId(j.id);
                          setJournalTitle(j.title);
                          setJournalBody(j.body);
                          setJournalCat(j.category);
                        }}
                      >
                        <AppIcon name="edit" size={13} color={theme.secondary} />
                        <Text style={{ color: theme.secondary, fontSize: 12, fontWeight: '700' }}>
                          {strings.common.edit}
                        </Text>
                      </Pressable>
                      <Pressable
                        style={[styles.inlineIconRow, { marginLeft: 8 }]}
                        onPress={() => deleteJournalEntry(j.id)}
                      >
                        <AppIcon name="trash" size={13} color={theme.danger} />
                        <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>
                          {j.xpAwarded > 0
                            ? fmt(jr.deleteWithXp, { xp: j.xpAwarded })
                            : strings.common.delete}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
                  </View>
                )}
              </AnimatedCard>
            </>
          )}

          {/* 2. MOOD TRACKER (REDESIGNED) */}
          {subTab === 'mood' && (
            <>
              {/* 2A. Mood Aura Check-in Card */}
              <AnimatedCard
                index={0}
                reduceMotion={reduceMotion}
                style={[
                  styles.card,
                  {
                    backgroundColor: theme.card,
                    borderColor: theme.outline,
                    borderWidth: 1.5,
                  },
                ]}
              >
                {/* Header & Status Pills */}
                <View style={styles.headerRow}>
                  <View style={styles.inlineIconRow}>
                    <AppIcon name="heart" size={18} color={theme.secondary} />
                    <Text style={[styles.cardTitle, { color: theme.text }]}>
                      {jr.moodPulseTitle}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.moodQuotaBadge,
                      {
                        backgroundColor: theme.primaryContainer,
                        borderColor: theme.secondary,
                      },
                    ]}
                  >
                    <Text style={{ color: theme.onPrimaryContainer, fontSize: 11, fontWeight: '900' }}>
                      {todayMoodLogs.length < 2
                        ? fmt(jr.moodQuotaRemaining, { count: todayMoodLogs.length })
                        : fmt(jr.moodQuotaReached, { count: todayMoodLogs.length })}
                    </Text>
                  </View>
                </View>

                {/* Distinct Mood Shades Progress (Tied to mood_variety achievement) */}
                <View style={[styles.inlineIconRow, { marginTop: 6, marginBottom: 12 }]}>
                  <AppIcon name="star" size={13} color={theme.mind} />
                  <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                    {fmt(jr.moodVarietyProgress, { count: distinctMoodLevelsCount })}
                  </Text>
                </View>

                {/* Active Mood Hero Showcase */}
                <View
                  style={[
                    styles.moodHeroBanner,
                    {
                      backgroundColor: theme.primaryContainer,
                      borderColor: theme.secondary,
                    },
                  ]}
                >
                  <View style={styles.moodHeroTopRow}>
                    <View
                      style={[
                        styles.moodHeroOrb,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.outline,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 24 }}>{activeMoodMeta.symbol}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.inlineIconRow}>
                        <View
                          style={[
                            styles.moodLvPill,
                            { backgroundColor: theme.primary },
                          ]}
                        >
                          <Text style={{ color: theme.onPrimary, fontSize: 10, fontWeight: '900' }}>
                            LV.{activeMoodMeta.level}
                          </Text>
                        </View>
                        <Text
                          style={{
                            color: theme.onPrimaryContainer,
                            fontSize: 18,
                            fontWeight: '900',
                          }}
                        >
                          {activeMoodCopy.label}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: theme.onPrimaryContainer,
                          fontSize: 12,
                          fontWeight: '700',
                          marginTop: 2,
                        }}
                      >
                        {activeMoodCopy.vibe}
                      </Text>
                    </View>
                  </View>

                  {/* 7-Segment Energy Resonance Bar */}
                  <View style={styles.moodResonanceRow}>
                    {MOOD_LEVELS.map((seg) => {
                      const lit = seg.level <= activeMoodMeta.level;
                      return (
                        <View
                          key={seg.level}
                          style={[
                            styles.moodResonanceSeg,
                            {
                              backgroundColor: lit
                                ? theme.accent
                                : theme.surface,
                              borderWidth: 1,
                              borderColor: lit ? theme.outline : theme.outlineVariant,
                            },
                          ]}
                        />
                      );
                    })}
                  </View>

                  <Text
                    style={{
                      color: theme.onPrimaryContainer,
                      fontSize: 12,
                      lineHeight: 18,
                      marginTop: 8,
                    }}
                  >
                    {activeMoodCopy.reflection}
                  </Text>
                </View>

                {/* Continuous 7-Step Spectrum Strip */}
                <Text
                  style={{
                    color: theme.textSecondary,
                    fontSize: 12,
                    fontWeight: '700',
                    marginTop: 14,
                    marginBottom: 8,
                  }}
                >
                  {jr.selectMoodLevelHint}
                </Text>

                <View
                  style={[
                    styles.spectrumStrip,
                    { backgroundColor: theme.bgSecondary, borderColor: theme.border },
                  ]}
                >
                  {MOOD_LEVELS.map((m) => {
                    const active = selectedMood === m.level;
                    return (
                      <Pressable
                        key={m.level}
                        style={[
                          styles.spectrumStep,
                          active && {
                            backgroundColor: theme.primaryContainer,
                            borderColor: theme.secondary,
                          },
                        ]}
                        onPress={() => setSelectedMood(m.level)}
                      >
                        <View
                          style={[
                            styles.spectrumDot,
                            {
                              backgroundColor: active ? theme.primary : theme.surfaceVariant,
                              transform: [{ scale: active ? 1.18 : 1 }],
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? theme.onPrimary : theme.onSurfaceVariant,
                              fontWeight: '900',
                              fontSize: 11,
                            }}
                          >
                            {m.level}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Primary CTA directly below active mood & spectrum strip (New layout) */}
                {!isClassic && (
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: theme.primary, borderColor: theme.outline, marginTop: 12, minHeight: 48 },
                    ]}
                    onPress={() => {
                      logMoodEntry(selectedMood, moodNote, selectedTags);
                      setMoodNote('');
                    }}
                  >
                    <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
                      {fmt(jr.logMoodBtn, {
                        label: activeMoodCopy.label,
                        suffix:
                          todayMoodLogs.length < 2
                            ? jr.logMoodSuffixXp
                            : jr.logMoodSuffixSave,
                      })}
                    </Text>
                  </AnimatedPressable>
                )}

                {/* Collapsible Details: All 7 Mood Cards (New layout) */}
                {!isClassic && (
                  <Pressable
                    onPress={() => setMoodGridOpen((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={strings.common.moodAllLevelsToggle}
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
                    <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '800', flex: 1 }}>
                      {strings.common.moodAllLevelsToggle}
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontWeight: '900', fontSize: 13 }}>
                      {moodGridOpen ? '▴' : '▾'}
                    </Text>
                  </Pressable>
                )}

                {(isClassic || moodGridOpen) && (
                  <>
                {/* Symmetrical 3x2 Grid for Levels 1-6 + Featured Apex Card for Level 7 */}
                <View style={styles.moodGrid}>
                  {MOOD_LEVELS.slice(0, 6).map((m) => {
                    const active = selectedMood === m.level;
                    const copy = jr.moodLevels[m.key];
                    return (
                      <AnimatedPressable
                        key={m.level}
                        reduceMotion={reduceMotion}
                        style={[
                          styles.moodCardTile,
                          {
                            backgroundColor: active ? theme.primaryContainer : theme.bgSecondary,
                            borderColor: active ? theme.secondary : theme.border,
                            borderWidth: active ? 1.5 : 1,
                          },
                        ]}
                        onPress={() => setSelectedMood(m.level)}
                      >
                        <View style={styles.moodCardHeader}>
                          <Text style={{ fontSize: 16 }}>{m.symbol}</Text>
                          <View
                            style={[
                              styles.moodBadgeCircle,
                              {
                                backgroundColor: active ? theme.primary : theme.surface,
                                borderColor: active ? theme.outline : theme.outlineVariant,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                color: active ? theme.onPrimary : theme.secondary,
                                fontWeight: '900',
                                fontSize: 11,
                              }}
                            >
                              {m.level}
                            </Text>
                          </View>
                        </View>
                        <Text
                          numberOfLines={1}
                          ellipsizeMode="tail"
                          style={{
                            color: active ? theme.onPrimaryContainer : theme.text,
                            fontSize: 12,
                            fontWeight: '900',
                            marginTop: 4,
                          }}
                        >
                          {copy.label}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: active ? theme.onPrimaryContainer : theme.textMuted,
                            fontSize: 10,
                            marginTop: 2,
                          }}
                        >
                          {fmt(jr.moodLevelBadge, { level: m.level })}
                        </Text>
                      </AnimatedPressable>
                    );
                  })}
                </View>

                {/* Featured Full-Width Apex Card for Level 7 (Inspired) */}
                {(() => {
                  const m7 = MOOD_LEVELS[6];
                  const m7Copy = jr.moodLevels[m7.key];
                  const active = selectedMood === m7.level;
                  return (
                    <AnimatedPressable
                      style={[
                          styles.moodApexCard,
                          {
                            backgroundColor: active ? theme.primaryContainer : theme.bgSecondary,
                            borderColor: active ? theme.secondary : theme.border,
                            borderWidth: active ? 1.5 : 1,
                          },
                        ]}
                        onPress={() => setSelectedMood(m7.level)}
                      >
                        <View style={styles.inlineIconRow}>
                          <Text style={{ fontSize: 20 }}>{m7.symbol}</Text>
                          <View>
                            <Text
                              style={{
                                color: active ? theme.onPrimaryContainer : theme.text,
                                fontSize: 14,
                                fontWeight: '900',
                              }}
                            >
                              Lv.7 {m7Copy.label}
                            </Text>
                            <Text style={{ color: active ? theme.onPrimaryContainer : theme.textSecondary, fontSize: 11 }}>
                              {m7Copy.vibe}
                            </Text>
                          </View>
                        </View>
                        <View
                          style={[
                            styles.moodBadgeCircle,
                            {
                              backgroundColor: active ? theme.primary : theme.surface,
                              borderColor: active ? theme.outline : theme.outlineVariant,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? theme.onPrimary : theme.secondary,
                              fontWeight: '900',
                              fontSize: 12,
                            }}
                          >
                            7
                          </Text>
                        </View>
                      </AnimatedPressable>
                  );
                })()}
                  </>
                )}

                {/* Collapsible Details: Context Tags & Note (New layout) */}
                {!isClassic && (
                  <Pressable
                    onPress={() => setMoodContextOpen((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={strings.common.moodContextToggle}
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
                    <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '800', flex: 1 }}>
                      {strings.common.moodContextToggle}
                      {selectedTags.length > 0 ? ` (${selectedTags.length})` : ''}
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontWeight: '900', fontSize: 13 }}>
                      {moodContextOpen ? '▴' : '▾'}
                    </Text>
                  </Pressable>
                )}

                {(isClassic || moodContextOpen) && (
                  <>
                {/* Context Tags with Icons */}
                <Text
                  style={{
                    color: theme.textSecondary,
                    fontSize: 12,
                    fontWeight: '700',
                    marginTop: 14,
                    marginBottom: 8,
                  }}
                >
                  {jr.moodInfluencePrompt}
                </Text>
                <View style={styles.chipRow}>
                  {MOOD_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag.id);
                    return (
                      <AnimatedPressable
                        key={tag.id}
                        reduceMotion={reduceMotion}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? theme.primaryContainer
                              : theme.bgSecondary,
                            borderColor: active ? theme.secondary : theme.border,
                          },
                        ]}
                        onPress={() => {
                          setSelectedTags((prev) =>
                            prev.includes(tag.id)
                              ? prev.filter((item) => item !== tag.id)
                              : [...prev, tag.id]
                          );
                        }}
                      >
                        <View style={styles.inlineIconRow}>
                          <AppIcon
                            name={tag.icon}
                            size={12}
                            color={active ? theme.onPrimaryContainer : theme.textSecondary}
                          />
                          <Text
                            style={{
                              color: active ? theme.onPrimaryContainer : theme.textSecondary,
                              fontSize: 12,
                              fontWeight: '800',
                            }}
                          >
                            {jr.moodTags[tag.id]}
                          </Text>
                        </View>
                      </AnimatedPressable>
                    );
                  })}
                </View>

                {/* Quick Note Prompts */}
                <Text
                  style={{
                    color: theme.textSecondary,
                    fontSize: 12,
                    fontWeight: '700',
                    marginTop: 14,
                    marginBottom: 6,
                  }}
                >
                  {jr.quickMoodNotesPrompt}
                </Text>
                <View style={styles.chipRow}>
                  {QUICK_MOOD_NOTE_KEYS.map((noteKey) => {
                    const text = jr.quickMoodNotes[noteKey];
                    return (
                      <Pressable
                        key={noteKey}
                        style={[
                          styles.quickPromptChip,
                          {
                            backgroundColor: theme.bgSecondary,
                            borderColor: theme.border,
                          },
                        ]}
                        onPress={() =>
                          setMoodNote((prev) =>
                            prev.trim() ? `${prev.trim()} · ${text}` : text
                          )
                        }
                      >
                        <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
                          + {text}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  value={moodNote}
                  onChangeText={setMoodNote}
                  placeholder={jr.moodNotePlaceholder}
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
                  </>
                )}

                {/* Classic layout places Primary CTA at bottom of full Mood Card */}
                {isClassic && (
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: theme.primary, borderColor: theme.outline, marginTop: 14, minHeight: 48 },
                    ]}
                    onPress={() => {
                      logMoodEntry(selectedMood, moodNote, selectedTags);
                      setMoodNote('');
                    }}
                  >
                    <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
                      {fmt(jr.logMoodBtn, {
                        label: activeMoodCopy.label,
                        suffix:
                          todayMoodLogs.length < 2
                            ? jr.logMoodSuffixXp
                            : jr.logMoodSuffixSave,
                      })}
                    </Text>
                  </AnimatedPressable>
                )}
              </AnimatedCard>

              {/* Collapsible Mood Insights & History Toggle (New layout only) */}
              {!isClassic && (
                <AnimatedCard
                  index={1}
                  reduceMotion={reduceMotion}
                  style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
                >
                  <Pressable
                    onPress={() => setMoodInsightsOpen((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={strings.common.moodInsightsToggle}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      minHeight: 48,
                      gap: 8,
                    }}
                  >
                    <View style={[styles.inlineIconRow, { flex: 1 }]}>
                      <AppIcon name="activity" size={18} color={theme.mind} />
                      <Text style={[styles.cardTitle, { color: theme.text, flexShrink: 1 }]}>
                        {strings.common.moodInsightsToggle} ({db.moods.length})
                      </Text>
                    </View>
                    <Text style={{ color: theme.textSecondary, fontWeight: '900', fontSize: 14 }}>
                      {moodInsightsOpen ? '▴' : '▾'}
                    </Text>
                  </Pressable>
                </AnimatedCard>
              )}

              {(isClassic || moodInsightsOpen) && (
                <>
              {/* 2B. 7-Day Mood Rhythm Wave Card */}
              <AnimatedCard
                index={1}
                reduceMotion={reduceMotion}
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <View style={styles.headerRow}>
                  <View style={styles.inlineIconRow}>
                    <AppIcon name="activity" size={18} color={theme.mind} />
                    <Text style={[styles.cardTitle, { color: theme.text }]}>
                      {jr.moodRhythm7dTitle}
                    </Text>
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                    {fmt(jr.moodTotalLogs, { count: db.moods.length })}
                  </Text>
                </View>

                <View style={styles.moodWaveChart}>
                  {last7Days.map((dk) => {
                    const dayMoods = db.moods.filter((m) => m.dayKey === dk);
                    const latestMood = dayMoods[0];
                    const lvl = latestMood?.moodLevel ?? 0;
                    const meta = MOOD_LEVELS.find((m) => m.level === lvl);
                    const barHeightPct = lvl > 0 ? Math.max(18, Math.round((lvl / 7) * 100)) : 10;
                    const isToday = dk === todayKey;

                    return (
                      <View key={dk} style={styles.moodWaveCol}>
                        <Text
                          style={{
                            color: meta ? theme.secondary : theme.textMuted,
                            fontSize: 11,
                            fontWeight: '800',
                            marginBottom: 4,
                          }}
                        >
                          {meta ? `${meta.symbol}${lvl}` : '—'}
                        </Text>
                        <View
                          style={[
                            styles.moodWaveTrack,
                            {
                              backgroundColor: theme.bgSecondary,
                              borderColor: isToday ? theme.outlineFocus : theme.border,
                            },
                          ]}
                        >
                          <View
                            style={{
                              width: '100%',
                              height: `${barHeightPct}%`,
                              backgroundColor: meta ? theme.accent : theme.outlineVariant,
                              borderRadius: 6,
                            }}
                          />
                        </View>
                        <Text
                          style={{
                            color: isToday ? theme.secondary : theme.textSecondary,
                            fontSize: 10,
                            fontWeight: isToday ? '900' : '600',
                            marginTop: 5,
                          }}
                        >
                          {isToday ? strings.common.today : dk.slice(5)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </AnimatedCard>

              {/* 2C. Recent Mood History Feed */}
              <AnimatedCard
                index={2}
                reduceMotion={reduceMotion}
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <View style={[styles.inlineIconRow, { marginBottom: 10 }]}>
                  <AppIcon name="clock" size={18} color={theme.secondary} />
                  <Text style={[styles.cardTitle, { color: theme.text }]}>
                    {jr.recentMoodLogsTitle}
                  </Text>
                </View>

                {recentMoodLogs.length === 0 ? (
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {jr.emptyMoodLogs}
                  </Text>
                ) : (
                  recentMoodLogs.map((entry) => {
                    const meta =
                      MOOD_LEVELS.find((m) => m.level === entry.moodLevel) ?? MOOD_LEVELS[3];
                    const timeStr = new Date(entry.occurredAt).toTimeString().slice(0, 5);
                    return (
                      <View
                        key={entry.id}
                        style={[
                          styles.moodHistoryCard,
                          {
                            backgroundColor: theme.bgSecondary,
                            borderColor: theme.outlineVariant,
                          },
                        ]}
                      >
                        <View style={styles.headerRow}>
                          <View style={styles.inlineIconRow}>
                            <View
                              style={[
                                styles.moodBadgeCircle,
                                {
                                  backgroundColor: theme.primaryContainer,
                                  borderColor: theme.secondary,
                                },
                              ]}
                            >
                              <Text style={{ fontSize: 13 }}>{meta.symbol}</Text>
                            </View>
                            <View>
                              <Text
                                style={{
                                  color: theme.secondary,
                                  fontWeight: '900',
                                  fontSize: 13,
                                }}
                              >
                                Lv.{meta.level} {jr.moodLevels[meta.key].label}
                              </Text>
                              <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                                {entry.dayKey} {timeStr ? `· ${timeStr}` : ''}
                              </Text>
                            </View>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            {entry.xpAwarded > 0 && (
                              <Text
                                style={{
                                  color: theme.success,
                                  fontSize: 11,
                                  fontWeight: '800',
                                }}
                              >
                                +{entry.xpAwarded} XP
                              </Text>
                            )}
                            <Pressable
                              onPress={() => deleteMoodEntry(entry.id)}
                              style={{
                                paddingHorizontal: 6,
                                paddingVertical: 3,
                                borderRadius: 6,
                                borderWidth: 1,
                                borderColor: theme.danger,
                              }}
                            >
                              <Text style={{ color: theme.danger, fontSize: 10, fontWeight: '800' }}>
                                {entry.xpAwarded > 0
                                  ? fmt(jr.deleteWithXp, { xp: entry.xpAwarded })
                                  : strings.common.deleteShort}
                              </Text>
                            </Pressable>
                          </View>
                        </View>

                        {entry.tags.length > 0 && (
                          <View style={[styles.chipRow, { marginTop: 8 }]}>
                            {entry.tags.map((tId) => {
                              const tagObj = MOOD_TAGS.find((mt) => mt.id === tId);
                              return (
                                <View
                                  key={tId}
                                  style={[
                                    styles.historyTagPill,
                                    {
                                      backgroundColor: theme.primaryContainer,
                                      borderColor: theme.secondary,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={{
                                      color: theme.onPrimaryContainer,
                                      fontSize: 10,
                                      fontWeight: '800',
                                    }}
                                  >
                                    #{tagObj ? jr.moodTags[tagObj.id] : tId}
                                  </Text>
                                </View>
                              );
                            })}
                          </View>
                        )}

                        {Boolean(entry.note) && (
                          <Text
                            style={{
                              color: theme.textSecondary,
                              fontSize: 12,
                              marginTop: 6,
                              lineHeight: 17,
                            }}
                          >
                            “{entry.note}”
                          </Text>
                        )}
                      </View>
                    );
                  })
                )}
              </AnimatedCard>
                </>
              )}
            </>
          )}

          {/* 3. CALENDAR VIEW (Standard Month & Year Picker based on device time) */}
          {subTab === 'calendar' && (() => {
            const monthWeeks = buildMonthGrid(calendarYear, calendarMonthIndex, db.profile.weekStartDay);
            const weekdayHeaders = getWeekdayHeaders(db.profile.weekStartDay, isTh);
            const selectedActivities = activitiesByDayMap.get(selectedDayKey) ?? [];
            const selectedJournals = journalsByDayMap.get(selectedDayKey) ?? [];
            const selectedMoods = moodsByDayMap.get(selectedDayKey) ?? [];
            const selectedStreak = streakState.updatedLogs[selectedDayKey];
            const isSelectedToday = selectedDayKey === todayKey;

            return (
              <AnimatedCard
                index={0}
                reduceMotion={reduceMotion}
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                {/* Month & Year Navigation Header */}
                <View style={styles.calendarNavHeader}>
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[styles.monthNavBtn, { backgroundColor: theme.bgSecondary, borderColor: theme.border }]}
                    onPress={() => {
                      const next = shiftMonth(calendarYear, calendarMonthIndex, -1);
                      setCalendarYear(next.year);
                      setCalendarMonthIndex(next.monthIndex);
                    }}
                  >
                    <Text style={{ color: theme.text, fontSize: 16, fontWeight: '900' }}>‹</Text>
                  </AnimatedPressable>

                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[styles.monthTitleBtn, { backgroundColor: theme.bgSecondary, borderColor: theme.border }]}
                    onPress={() => setShowCalendarPicker(!showCalendarPicker)}
                  >
                    <View style={styles.inlineIconRow}>
                      <AppIcon name="calendar" size={15} color={theme.secondary} />
                      <Text style={{ color: theme.text, fontSize: 15, fontWeight: '900' }}>
                        {getMonthName(calendarMonthIndex, isTh)} {formatCalendarYear(calendarYear, isTh)}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 11 }}>▼</Text>
                    </View>
                  </AnimatedPressable>

                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[styles.monthNavBtn, { backgroundColor: theme.bgSecondary, borderColor: theme.border }]}
                    onPress={() => {
                      const next = shiftMonth(calendarYear, calendarMonthIndex, 1);
                      setCalendarYear(next.year);
                      setCalendarMonthIndex(next.monthIndex);
                    }}
                  >
                    <Text style={{ color: theme.text, fontSize: 16, fontWeight: '900' }}>›</Text>
                  </AnimatedPressable>

                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[
                      styles.todayJumpBtn,
                      {
                        backgroundColor: theme.primaryGlow,
                        borderColor: theme.outline,
                      },
                    ]}
                    onPress={() => {
                      setCalendarYear(todayKeyParsed.year);
                      setCalendarMonthIndex(todayKeyParsed.monthIndex);
                      setSelectedDayKey(todayKey);
                    }}
                  >
                    <Text style={{ color: theme.secondary, fontSize: 11, fontWeight: '800' }}>
                      {strings.common.today}
                    </Text>
                  </AnimatedPressable>
                </View>

                {/* Quick Month & Year Picker Drawer */}
                {showCalendarPicker && (
                  <View style={[styles.calendarPickerBox, { backgroundColor: theme.bgSecondary, borderColor: theme.border }]}>
                    <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '800', marginBottom: 6 }}>
                      {jr.selectYearLabel}
                    </Text>
                    <View style={styles.chipRow}>
                      {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((y) => {
                        const active = calendarYear === y;
                        return (
                          <Pressable
                            key={y}
                            style={[
                              styles.calendarYearChip,
                              {
                                backgroundColor: active ? theme.primary : theme.card,
                                borderColor: active ? theme.outline : theme.border,
                              },
                            ]}
                            onPress={() => setCalendarYear(y)}
                          >
                            <Text style={{ color: active ? theme.onPrimary : theme.text, fontSize: 11, fontWeight: '800' }}>
                              {formatCalendarYear(y, isTh)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '800', marginTop: 10, marginBottom: 6 }}>
                      {jr.selectMonthLabel}
                    </Text>
                    <View style={styles.calendarMonthGrid}>
                      {Array.from({ length: 12 }, (_, i) => {
                        const active = calendarMonthIndex === i;
                        return (
                          <Pressable
                            key={i}
                            style={[
                              styles.calendarMonthChip,
                              {
                                backgroundColor: active ? theme.primary : theme.card,
                                borderColor: active ? theme.outline : theme.border,
                              },
                            ]}
                            onPress={() => {
                              setCalendarMonthIndex(i);
                              setShowCalendarPicker(false);
                            }}
                          >
                            <Text style={{ color: active ? theme.onPrimary : theme.text, fontSize: 11, fontWeight: '800' }}>
                              {getMonthName(i, isTh, true)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                )}

                {/* 7-Column Weekday Headers */}
                <View style={styles.weekdayHeaderRow}>
                  {weekdayHeaders.map((header, idx) => (
                    <View key={idx} style={styles.weekdayHeaderCell}>
                      <Text style={{ color: idx >= 5 ? theme.workout : theme.textMuted, fontSize: 11, fontWeight: '800' }}>
                        {header}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Month Weeks Grid — Peach Circle for Active Day, Bordered White Circle with Special Mark for Rest Day */}
                <View style={styles.monthCalendarGrid}>
                  {monthWeeks.map((week, wIdx) => (
                    <View key={wIdx} style={styles.monthCalendarRow}>
                      {week.map((dk, cIdx) => {
                        if (!dk) {
                          return <View key={`empty-${cIdx}`} style={styles.monthCalendarEmptyCell} />;
                        }
                        const parsed = parseDayKey(dk);
                        const isSelected = selectedDayKey === dk;
                        const isToday = todayKey === dk;
                        const st = streakState.updatedLogs[dk];
                        const hasJournal = journalDaySet.has(dk);
                        const hasMood = moodDaySet.has(dk);
                        const hasActivity = activityDaySet.has(dk);
                        const isActiveDay = st === 'active' || hasActivity || hasJournal || hasMood;
                        const isRestDay = st === 'rest' || (isToday && db.profile.restModeToday === todayKey);

                        const circleBg = isActiveDay
                          ? theme.primary
                          : isRestDay
                          ? theme.primaryContainer
                          : isSelected
                          ? theme.primaryGlow
                          : theme.bgSecondary;
                        const cellTextColor = isActiveDay
                          ? theme.onPrimary
                          : isRestDay
                          ? theme.onPrimaryContainer
                          : theme.text;

                        return (
                          <Pressable
                            key={dk}
                            style={[
                              styles.monthCalendarCell,
                              {
                                backgroundColor: circleBg,
                                borderColor:
                                  isSelected || isToday || isActiveDay || isRestDay
                                    ? theme.outline
                                    : theme.border,
                                borderWidth:
                                  isSelected || isToday || isActiveDay || isRestDay
                                    ? stroke
                                    : 1.5,
                                borderStyle: isRestDay && !isActiveDay ? 'dashed' : 'solid',
                              },
                            ]}
                            onPress={() => setSelectedDayKey(dk)}
                          >
                            <Text
                              style={{
                                color: cellTextColor,
                                fontSize: 12,
                                fontWeight:
                                  isSelected || isToday || isActiveDay || isRestDay
                                    ? '900'
                                    : '700',
                              }}
                            >
                              {parsed.day}
                            </Text>
                            {isRestDay && !isActiveDay ? (
                              <Text
                                style={{
                                  color: theme.onPrimaryContainer,
                                  fontSize: 7.5,
                                  fontWeight: '900',
                                  marginTop: -2,
                                }}
                              >
                                {strings.ink.restMark}
                              </Text>
                            ) : isActiveDay ? (
                              <Text
                                style={{
                                  color: theme.onPrimary,
                                  fontSize: 7.5,
                                  fontWeight: '900',
                                  marginTop: -2,
                                }}
                              >
                                ●
                              </Text>
                            ) : null}
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>

                {/* Circle Indicators Legend */}
                <View style={styles.calendarLegendRow}>
                  <View style={styles.legendItem}>
                    <View
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 7,
                        backgroundColor: theme.primary,
                        borderWidth: 2,
                        borderColor: theme.outline,
                      }}
                    />
                    <Text style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>
                      {jr.legendActiveDay}
                    </Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 7,
                        backgroundColor: theme.primaryContainer,
                        borderWidth: 2,
                        borderColor: theme.outline,
                      }}
                    />
                    <Text style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>
                      {jr.legendRestDay}
                    </Text>
                  </View>
                </View>

                {/* Selected Day Details Card */}
                <View
                  style={[
                    styles.selectedDayDetailBox,
                    {
                      backgroundColor: theme.bgSecondary,
                      borderColor: isSelectedToday ? theme.outline : theme.border,
                      borderWidth: 1.5,
                      marginTop: 12,
                    },
                  ]}
                >
                  <View style={styles.headerRow}>
                    <View style={styles.inlineIconRow}>
                      <AppIcon name="calendar" size={15} color={theme.secondary} />
                      <Text style={{ color: theme.text, fontSize: 14, fontWeight: '900' }}>
                        {selectedDayKey} {isSelectedToday ? jr.todayTag : ''}
                      </Text>
                    </View>
                    {selectedStreak && (
                      <View
                        style={[
                          styles.streakTagBadge,
                          {
                            backgroundColor:
                              selectedStreak === 'active' ? theme.successContainer : theme.primaryContainer,
                            borderColor: selectedStreak === 'active' ? theme.success : theme.outline,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: selectedStreak === 'active' ? theme.onSuccessContainer : theme.onPrimaryContainer,
                            fontSize: 10,
                            fontWeight: '900',
                          }}
                        >
                          {selectedStreak === 'active'
                            ? jr.streakStatusActive
                            : jr.streakStatusRest}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <View style={{ flex: 1, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.outlineVariant, padding: 8, borderRadius: 8 }}>
                      <Text style={{ color: theme.textMuted, fontSize: 10 }}>{jr.dayDetailActivities}</Text>
                      <Text style={{ color: theme.onSurface, fontSize: 13, fontWeight: '800', marginTop: 2 }}>
                        {fmt(jr.dayDetailActivitiesUnit, { count: selectedActivities.length })}
                      </Text>
                    </View>
                    <View style={{ flex: 1, backgroundColor: theme.primaryContainer, borderWidth: 1, borderColor: theme.outlineVariant, padding: 8, borderRadius: 8 }}>
                      <Text style={{ color: theme.onPrimaryContainer, fontSize: 10, fontWeight: '700' }}>{jr.dayDetailJournals}</Text>
                      <Text style={{ color: theme.onPrimaryContainer, fontSize: 13, fontWeight: '900', marginTop: 2 }}>
                        {fmt(jr.dayDetailJournalsUnit, { count: selectedJournals.length })}
                      </Text>
                    </View>
                    <View style={{ flex: 1, backgroundColor: theme.warningContainer, borderWidth: 1, borderColor: theme.outlineVariant, padding: 8, borderRadius: 8 }}>
                      <Text style={{ color: theme.onWarningContainer, fontSize: 10, fontWeight: '700' }}>{jr.dayDetailMoods}</Text>
                      <Text style={{ color: theme.onWarningContainer, fontSize: 13, fontWeight: '900', marginTop: 2 }}>
                        {fmt(jr.dayDetailMoodsUnit, { count: selectedMoods.length })}
                      </Text>
                    </View>
                  </View>

                  {/* Journal Excerpts for Selected Day */}
                  {selectedJournals.length > 0 && (
                    <View style={{ marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: theme.outlineVariant }}>
                      {selectedJournals.map((j) => (
                        <Text key={j.id} numberOfLines={1} style={{ color: theme.mind, fontSize: 11, marginTop: 2 }}>
                          📖 {j.title || j.body.slice(0, 30)}
                        </Text>
                      ))}
                    </View>
                  )}

                  {/* Mood Logs for Selected Day */}
                  {selectedMoods.length > 0 && (
                    <View style={{ marginTop: 4 }}>
                      {selectedMoods.map((m) => {
                        const meta = MOOD_LEVELS.find((ml) => ml.level === m.moodLevel) ?? MOOD_LEVELS[3];
                        return (
                          <Text key={m.id} numberOfLines={1} style={{ color: theme.secondary, fontSize: 11, marginTop: 2 }}>
                            {meta.symbol} Lv.{m.moodLevel} {jr.moodLevels[meta.key].label} {m.note ? `— "${m.note}"` : ''}
                          </Text>
                        );
                      })}
                    </View>
                  )}
                </View>
              </AnimatedCard>
            );
          })()}

          {/* 4. JOURNEY RECAP (Non-Diagnostic Rule Section 6.7) */}
          {subTab === 'recap' && (
            <AnimatedCard
              index={0}
              reduceMotion={reduceMotion}
              style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <View style={styles.inlineIconRow}>
                <AppIcon name="activity" size={18} color={theme.secondary} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {jr.recapTitle}
                </Text>
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 4, marginBottom: 12 }}>
                {jr.recapDisclaimer}
              </Text>

              <View
                style={[
                  styles.journalCard,
                  { backgroundColor: theme.bgSecondary, borderColor: theme.border },
                ]}
              >
                <Text style={{ color: theme.text, fontWeight: '800', fontSize: 14 }}>
                  {fmt(jr.recapWeeklyLine, {
                    days: streakState.weeklyActiveDays,
                    mins: todayMetrics.weekly_focus_min,
                  })}
                </Text>
                <Text style={{ color: theme.textSecondary, fontSize: 13, marginTop: 6 }}>
                  {topMood && topMood.count > 0
                    ? fmt(jr.recapTopMoodLine, {
                        mood: jr.moodLevels[topMood.key].label,
                        count: topMood.count,
                      })
                    : jr.recapNoMoodLine}
                </Text>
              </View>

              {/* Animated Mood Distribution Bars */}
              <Text style={{ color: theme.text, fontWeight: '800', marginTop: 12, marginBottom: 8 }}>
                {jr.moodDistTitle}
              </Text>
              {moodDistribution.map((m) => (
                <View key={m.level} style={styles.distRow}>
                  <Text style={{ width: 90, color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                    Lv.{m.level} {jr.moodLevels[m.key].label}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <AnimatedProgressBar
                      percent={Math.min(100, m.count * 20)}
                      fillColor={theme.accent}
                      trackColor={theme.bgSecondary}
                      borderColor={theme.border}
                      height={10}
                      reduceMotion={reduceMotion}
                    />
                  </View>
                  <Text style={{ width: 35, textAlign: 'right', color: theme.text, fontSize: 12 }}>
                    {m.count}
                  </Text>
                </View>
              ))}

              {/* Weekly Collectible Ink Cards */}
              <View style={{ marginTop: 16, paddingTop: 14, borderTopWidth: 2, borderTopColor: theme.outlineVariant }}>
                <WeeklyInkCardShowcase
                  cards={weeklyCards}
                  rankId={currentRank.id}
                  level={levelState.level}
                  lang={lang}
                  theme={theme}
                />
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
    gap: 6,
  },
  subTabBar: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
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
    fontSize: 16,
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
  textArea: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.input,
    borderWidth: stroke,
    fontSize: 14,
    fontWeight: '700',
    minHeight: 96,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 16,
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
  journalCard: {
    padding: 12,
    borderRadius: 16,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    marginBottom: 8,
  },
  moodQuotaBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  moodHeroBanner: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  moodHeroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  moodHeroOrb: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moodLvPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  moodResonanceRow: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 10,
  },
  moodResonanceSeg: {
    flex: 1,
    height: 6,
    borderRadius: 3,
  },
  spectrumStrip: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 5,
    gap: 4,
  },
  spectrumStep: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spectrumDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
    marginTop: 10,
  },
  moodCardTile: {
    width: '31.5%',
    minHeight: 76,
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
  },
  moodCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  moodApexCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 8,
  },
  moodBadgeCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickPromptChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  moodWaveChart: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 12,
    paddingTop: 6,
    gap: 6,
  },
  moodWaveCol: {
    flex: 1,
    alignItems: 'center',
  },
  moodWaveTrack: {
    width: '100%',
    height: 84,
    borderRadius: 8,
    borderWidth: 1,
    padding: 3,
    justifyContent: 'flex-end',
  },
  moodHistoryCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  historyTagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  calCell: {
    width: 72,
    flexGrow: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  dotRow: {
    flexDirection: 'row',
    gap: 4,
    height: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  distRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  calendarNavHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 6,
  },
  monthNavBtn: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitleBtn: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayJumpBtn: {
    paddingHorizontal: 12,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarPickerBox: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  calendarYearChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarMonthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  calendarMonthChip: {
    width: '23%',
    minHeight: 44,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayHeaderRow: {
    flexDirection: 'row',
    marginBottom: 6,
    paddingBottom: 4,
    borderBottomWidth: 1,
  },
  weekdayHeaderCell: {
    flex: 1,
    alignItems: 'center',
  },
  monthCalendarGrid: {
    gap: 4,
  },
  monthCalendarRow: {
    flexDirection: 'row',
    gap: 4,
  },
  monthCalendarEmptyCell: {
    flex: 1,
    height: 44,
  },
  monthCalendarCell: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  calendarDotRow: {
    flexDirection: 'row',
    gap: 2,
    marginTop: 2,
    height: 5,
    alignItems: 'center',
  },
  calDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  calendarLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  selectedDayDetailBox: {
    padding: 12,
    borderRadius: 12,
  },
  streakTagBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
});
