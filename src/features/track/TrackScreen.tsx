import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Modal,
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
import { DeleteActivityPreview, useAwakened } from '../../data/repository';
import { fmt, t } from '../../l10n/translations';
import {
  ActivityRecord,
  ActivityType,
  CustomIntensity,
  LanguageCode,
  MealSlot,
  XpEventRecord,
} from '../../core/engine/types';
import {
  addDaysToDayKey,
  formatTimeHHMM,
  getLocalDayKey,
} from '../../core/utils/dateUtils';
import {
  INMU_THAI_FCD_URL,
  THAI_FOOD_CATEGORIES,
  ThaiFoodCategory,
  ThaiFoodItem,
  getDefaultThaiFoods,
  scaleFoodPortion,
  searchThaiFoodDatabase,
} from '../../services/thaiFoodService';
import {
  OPEN_FOOD_FACTS_ATTRIBUTION,
  OnlineFoodCandidate,
  OnlineFoodSearchResponse,
  buildCachedThaiFoodFromOnline,
  searchOpenFoodFactsOnline,
} from '../../services/onlineFoodService';
import { AppIcon, AppIconName } from '../components/AppIcons';
import {
  AnimatedBarColumn,
  AnimatedCard,
  AnimatedNumberText,
  AnimatedPressable,
  AnimatedProgressBar,
  AnimatedScreenWrapper,
} from '../components/AnimatedComponents';

const SERVING_PRESETS = [0.5, 1, 1.5, 2] as const;

const OfflineFoodRow: React.FC<{
  dish: ThaiFoodItem;
  servings: number;
  theme: AppTheme;
  lang: LanguageCode;
  reduceMotion: boolean;
  onLog: (dish: ThaiFoodItem) => void;
}> = React.memo(({ dish, servings, theme, lang, reduceMotion, onLog }) => {
  const strings = t(lang);
  const tr = strings.track;
  const scaled = scaleFoodPortion(dish, servings);
  const displayName = lang === 'th' ? dish.name_th : dish.name_en;
  const secondaryName = lang === 'th' ? dish.name_en : dish.name_th;

  return (
    <View
      style={[
        styles.foodItemRow,
        { backgroundColor: theme.card, borderColor: theme.outline },
      ]}
    >
      <View style={styles.foodItemBody}>
        <Text style={{ color: theme.text, fontWeight: '900', fontSize: 14.5 }}>
          {displayName}
        </Text>
        {secondaryName && secondaryName !== displayName && (
          <Text style={{ color: theme.textMuted, fontSize: 11.5, fontWeight: '600', marginTop: 1 }}>
            {secondaryName}
          </Text>
        )}

        {dish.serving ? (
          <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700', marginTop: 3 }}>
            {fmt(tr.servingSizePrefix, { serving: dish.serving })}
            {scaled.servings !== 1 ? ` · ×${scaled.servings}` : ''}
          </Text>
        ) : null}

        <View style={styles.estimateRow}>
          <Text style={{ color: theme.meal, fontWeight: '900', fontSize: 13 }}>
            ~{scaled.caloriesEst} kcal ({scaled.caloriesMin}–{scaled.caloriesMax})
          </Text>
          <View
            style={[
              styles.estimateBadge,
              { backgroundColor: theme.warningContainer, borderColor: theme.warning },
            ]}
          >
            <Text style={{ color: theme.onWarningContainer, fontSize: 10, fontWeight: '800' }}>
              {tr.estimateBadge}
            </Text>
          </View>
        </View>

        <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700', marginTop: 3 }}>
          {tr.proteinLabel}: {scaled.proteinG}g · {tr.carbsLabel}: {scaled.carbsG}g · {tr.fatLabel}:{' '}
          {scaled.fatG}g
        </Text>

        {dish.source ? (
          <Text
            style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '600', marginTop: 3 }}
            numberOfLines={2}
          >
            {fmt(tr.sourcePrefix, { source: dish.source })}
          </Text>
        ) : null}
      </View>

      <AnimatedPressable
        reduceMotion={reduceMotion}
        accessibilityRole="button"
        style={[
          styles.primaryBtn,
          { backgroundColor: theme.primary, borderColor: theme.outline, marginTop: 10 },
        ]}
        onPress={() => onLog(dish)}
      >
        <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
          {tr.confirmMealBtn}
        </Text>
      </AnimatedPressable>
    </View>
  );
});

const TimelineActivityRow: React.FC<{
  act: ActivityRecord;
  theme: AppTheme;
  lang: LanguageCode;
  reduceMotion: boolean;
  onRequestDelete: (id: number) => void;
}> = React.memo(({ act, theme, lang, reduceMotion, onRequestDelete }) => {
  const strings = t(lang);
  return (
    <View
      style={[
        styles.timelineItem,
        { backgroundColor: theme.card, borderColor: theme.border },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontWeight: '800', fontSize: 14 }}>
          {act.title}
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 2 }}>
          {getLocalDayKey(act.occurredAt, act.tzOffsetMin)}{' '}
          {formatTimeHHMM(act.occurredAt)} · {act.value} {act.unit}
          {act.mealDetail?.isEstimate ? ` (${strings.track.estimateBadge})` : ''}
          {act.isBackfilled ? strings.track.backfilledTag : ''}
        </Text>
      </View>

      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <Text style={{ color: theme.success, fontWeight: '900', fontSize: 13 }}>
          +{act.xpAwarded} XP
        </Text>
        <AnimatedPressable
          reduceMotion={reduceMotion}
          accessibilityRole="button"
          style={[styles.deleteMiniBtn, { borderColor: theme.danger }]}
          onPress={() => onRequestDelete(act.id)}
        >
          <View style={styles.inlineIconRow}>
            <AppIcon name="trash" size={12} color={theme.danger} />
            <Text style={{ color: theme.danger, fontSize: 11.5, fontWeight: '800' }}>
              {strings.common.deleteShort}
            </Text>
          </View>
        </AnimatedPressable>
      </View>
    </View>
  );
});

const XpLedgerRow: React.FC<{
  ev: XpEventRecord;
  theme: AppTheme;
  lang: LanguageCode;
}> = React.memo(({ ev, theme, lang }) => {
  const strings = t(lang);
  const isPositive = ev.amount >= 0;
  const isPenalty = ev.sourceType === 'penalty';
  return (
    <View
      style={[
        styles.timelineItem,
        {
          backgroundColor: theme.card,
          borderColor: isPenalty ? theme.error : theme.border,
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontWeight: '800', fontSize: 13 }}>
          {ev.reasonKey} ({ev.sourceType.toUpperCase()})
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 2 }}>
          {ev.dayKey ?? getLocalDayKey(ev.occurredAt)} · {formatTimeHHMM(ev.occurredAt)}
          {isPenalty ? strings.track.lockedSystemEntry : ''}
        </Text>
      </View>
      <Text
        style={{
          color: isPositive ? theme.success : theme.danger,
          fontWeight: '900',
          fontSize: 13.5,
        }}
      >
        {isPositive ? `+${ev.amount}` : `${ev.amount}`} XP
      </Text>
    </View>
  );
});

export const TrackScreen: React.FC<{
  theme: AppTheme;
  subTabRequest?: SubTabRequest<'water' | 'food' | 'custom' | 'timeline'> | null;
}> = ({ theme, subTabRequest }) => {
  const {
    db,
    todayKey,
    todayMetrics,
    dailyNutrition,
    logWater,
    logMeal,
    addCustomFoodTemplate,
    logCustomActivity,
    previewDeleteActivity,
    deleteActivity,
    updateProfile,
  } = useAwakened();

  const [subTab, setSubTab] = useState<'water' | 'food' | 'custom' | 'timeline'>('water');
  const [pendingDeletePreview, setPendingDeletePreview] =
    useState<DeleteActivityPreview | null>(null);
  const [showLedgerView, setShowLedgerView] = useState(false);

  useEffect(() => {
    if (subTabRequest?.subTab) {
      setSubTab(subTabRequest.subTab);
    }
  }, [subTabRequest?.token, subTabRequest?.subTab]);

  const lang = db.profile.language;
  const strings = t(lang);
  const tr = strings.track;
  const reduceMotion = db.profile.reduceEffects;

  // Water state
  const [customWaterMl, setCustomWaterMl] = useState('350');
  const [goalInput, setGoalInput] = useState(String(db.profile.waterGoalMl));

  // Food state (offline-first Thai DB, manual entry, create template — NO photo scanning)
  const [foodMode, setFoodMode] = useState<'db' | 'manual' | 'create_template'>('db');
  const [mealSlot, setMealSlot] = useState<MealSlot>('lunch');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ThaiFoodCategory>('all');
  const [servings, setServings] = useState<number>(1);
  const [customServingsInput, setCustomServingsInput] = useState('1');

  // Optional online search state (ONLY triggered when user taps "Search more online")
  const [onlineSearching, setOnlineSearching] = useState(false);
  const [onlineResponse, setOnlineResponse] = useState<OnlineFoodSearchResponse | null>(null);
  const [reviewCandidate, setReviewCandidate] = useState<OnlineFoodCandidate | null>(null);
  const [reviewName, setReviewName] = useState('');
  const [reviewServing, setReviewServing] = useState('');
  const [reviewKcal, setReviewKcal] = useState('');
  const [reviewProtein, setReviewProtein] = useState('');
  const [reviewCarbs, setReviewCarbs] = useState('');
  const [reviewFat, setReviewFat] = useState('');
  const [onlineCachedToast, setOnlineCachedToast] = useState<string | null>(null);

  // Manual food state
  const [manualFoodName, setManualFoodName] = useState('');
  const [manualKcal, setManualKcal] = useState('450');
  const [manualProtein, setManualProtein] = useState('25');
  const [manualCarbs, setManualCarbs] = useState('50');
  const [manualFat, setManualFat] = useState('15');

  // Custom Activity state
  const [customTitle, setCustomTitle] = useState('');
  const [customMinutes] = useState('20');
  const [customIntensity, setCustomIntensity] = useState<CustomIntensity>('mid');
  const [isBackdatedDemo, setIsBackdatedDemo] = useState(false);

  // Timeline filter state
  const [timelineFilter, setTimelineFilter] = useState<'all' | ActivityType>('all');
  const [deleteBanner, setDeleteBanner] = useState<string | null>(null);

  // Declutter progressive-disclosure toggles
  const [macroSummaryExpanded, setMacroSummaryExpanded] = useState(false);
  const [foodFilterExpanded, setFoodFilterExpanded] = useState(false);
  const [waterDetailsExpanded, setWaterDetailsExpanded] = useState(false);
  const isClassic = theme.uiLayout === 'classic';

  const totalOfflineFoodCount = useMemo(
    () => getDefaultThaiFoods().length + db.customFoods.length,
    [db.customFoods.length]
  );

  const foodResults = useMemo(
    () => searchThaiFoodDatabase(searchQuery, db.customFoods, selectedCategory),
    [searchQuery, db.customFoods, selectedCategory]
  );

  // Single O(N) memoized 7-day water history
  const water7DayBars = useMemo(() => {
    const keys = Array.from({ length: 7 }, (_, i) => addDaysToDayKey(todayKey, -(6 - i)));
    const totals = new Map<string, number>();
    for (const k of keys) totals.set(k, 0);
    for (const a of db.activities) {
      if (a.deletedAt || a.type !== 'water') continue;
      const dk = getLocalDayKey(a.occurredAt, a.tzOffsetMin);
      const prev = totals.get(dk);
      if (prev !== undefined) totals.set(dk, prev + (a.value || 0));
    }
    return keys.map((dk) => ({ dayKey: dk, ml: totals.get(dk) ?? 0 }));
  }, [db.activities, todayKey]);

  const filteredTimelineActivities = useMemo(
    () =>
      db.activities.filter(
        (a) => !a.deletedAt && (timelineFilter === 'all' || a.type === timelineFilter)
      ),
    [db.activities, timelineFilter]
  );

  const recentXpLedger = useMemo(
    () => db.xpEvents.slice(-60).reverse(),
    [db.xpEvents]
  );

  const waterPct = Math.min(
    100,
    Math.round((todayMetrics.water_ml / Math.max(1, db.profile.waterGoalMl)) * 100)
  );

  const handleSelectServingPreset = (preset: number) => {
    setServings(preset);
    setCustomServingsInput(String(preset));
  };

  const handleCustomServingsChange = (text: string) => {
    setCustomServingsInput(text);
    const normalized = text.replace(',', '.').trim();
    const parsed = Number(normalized);
    if (Number.isFinite(parsed) && parsed > 0) {
      setServings(Math.min(20, Math.max(0.1, parsed)));
    }
  };

  const handleLogOfflineDish = useCallback(
    (dish: ThaiFoodItem) => {
      const scaled = scaleFoodPortion(dish, servings);
      const baseName = lang === 'th' ? dish.name_th : dish.name_en;
      const label = scaled.servings !== 1 ? `${baseName} (×${scaled.servings})` : baseName;
      logMeal(label, {
        mealSlot,
        caloriesEst: scaled.caloriesEst,
        caloriesMin: scaled.caloriesMin,
        caloriesMax: scaled.caloriesMax,
        proteinG: scaled.proteinG,
        carbsG: scaled.carbsG,
        fatG: scaled.fatG,
        isEstimate: true,
        source: 'database',
      });
    },
    [lang, logMeal, mealSlot, servings]
  );

  const handleSearchOnline = async () => {
    const q = searchQuery.trim();
    if (!q || onlineSearching) return;
    setOnlineSearching(true);
    setOnlineCachedToast(null);
    setReviewCandidate(null);
    const res = await searchOpenFoodFactsOnline(q);
    setOnlineResponse(res);
    setOnlineSearching(false);
  };

  const handleOpenReviewOnline = (cand: OnlineFoodCandidate) => {
    setReviewCandidate(cand);
    setReviewName(cand.name);
    setReviewServing(cand.serving);
    setReviewKcal(cand.caloriesEst !== null ? String(cand.caloriesEst) : '');
    setReviewProtein(cand.proteinG !== null ? String(cand.proteinG) : '');
    setReviewCarbs(cand.carbsG !== null ? String(cand.carbsG) : '');
    setReviewFat(cand.fatG !== null ? String(cand.fatG) : '');
    setOnlineCachedToast(null);
  };

  const handleSaveReviewedOnline = (alsoLogMeal: boolean) => {
    if (!reviewCandidate) return;
    const kcal = Math.max(0, Number(reviewKcal.replace(',', '.')) || 0);
    const protein = Math.max(0, Number(reviewProtein.replace(',', '.')) || 0);
    const carbs = Math.max(0, Number(reviewCarbs.replace(',', '.')) || 0);
    const fat = Math.max(0, Number(reviewFat.replace(',', '.')) || 0);

    const cached = buildCachedThaiFoodFromOnline({
      candidate: reviewCandidate,
      reviewedName: reviewName,
      reviewedServing: reviewServing,
      caloriesEst: kcal,
      proteinG: protein,
      carbsG: carbs,
      fatG: fat,
      category: 'snack',
    });

    addCustomFoodTemplate(cached);

    if (alsoLogMeal) {
      const scaled = scaleFoodPortion(cached, servings);
      const label = scaled.servings !== 1 ? `${cached.name_th} (×${scaled.servings})` : cached.name_th;
      logMeal(label, {
        mealSlot,
        caloriesEst: scaled.caloriesEst,
        caloriesMin: scaled.caloriesMin,
        caloriesMax: scaled.caloriesMax,
        proteinG: scaled.proteinG,
        carbsG: scaled.carbsG,
        fatG: scaled.fatG,
        isEstimate: true,
        source: 'database',
      });
    }

    setReviewCandidate(null);
    setOnlineCachedToast(tr.onlineCachedNotice);
  };

  const handleRequestDeleteActivity = useCallback(
    (activityId: number) => {
      const preview = previewDeleteActivity(activityId);
      if (preview) {
        setPendingDeletePreview(preview);
      }
    },
    [previewDeleteActivity]
  );

  const subTabs: ReadonlyArray<{
    id: 'water' | 'food' | 'custom' | 'timeline';
    icon: AppIconName;
    label: string;
  }> = useMemo(
    () => [
      { id: 'water', icon: 'water', label: tr.waterTab },
      { id: 'food', icon: 'meal', label: tr.foodTab },
      { id: 'custom', icon: 'bolt', label: tr.customTab },
      { id: 'timeline', icon: 'clock', label: tr.timelineTab },
    ],
    [tr.waterTab, tr.foodTab, tr.customTab, tr.timelineTab]
  );

  const renderFoodHeaderCard = () => (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.inlineIconRow}>
        <AppIcon name="meal" size={18} color={theme.meal} />
        <Text style={[styles.cardTitle, { color: theme.text }]}>{tr.logMealTitle}</Text>
      </View>
      <Text style={{ color: theme.success, fontSize: 12, marginTop: 4 }}>
        {tr.noCaloriePenaltyNote}
      </Text>

      {/* Daily Calorie & Macro Summary */}
      <View
        style={{
          backgroundColor: theme.bgSecondary,
          borderColor: theme.outlineVariant,
          borderWidth: 1,
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: isClassic ? 12 : 8,
          marginTop: isClassic ? 10 : 8,
        }}
      >
        {isClassic ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={styles.inlineIconRow}>
              <AppIcon name="meal" size={15} color={theme.meal} />
              <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}>
                {tr.calorieSummaryTitle}
              </Text>
            </View>
            <Text style={{ color: theme.meal, fontSize: 15, fontWeight: '900' }}>
              {dailyNutrition.kcal.toLocaleString()} kcal
            </Text>
          </View>
        ) : (
          <Pressable
            onPress={() => setMacroSummaryExpanded((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={tr.calorieSummaryTitle}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              minHeight: 48,
              gap: 8,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.meal, fontSize: 15, fontWeight: '900' }}>
                {dailyNutrition.kcal.toLocaleString()} kcal
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700', marginTop: 1 }}>
                P {dailyNutrition.proteinG}g · C {dailyNutrition.carbsG}g · F {dailyNutrition.fatG}g
              </Text>
            </View>
            <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '800' }}>
              {macroSummaryExpanded ? `${strings.common.hideDetails} ▴` : `${strings.common.details} ▾`}
            </Text>
          </Pressable>
        )}

        {(isClassic || macroSummaryExpanded) && (
          <>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
              <View
                style={{
                  flex: 1,
                  backgroundColor: theme.primaryContainer,
                  padding: 8,
                  borderRadius: 8,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: theme.onPrimaryContainer, fontSize: 10.5, fontWeight: '700' }}>
                  {tr.proteinLabel}
                </Text>
                <Text
                  style={{
                    color: theme.onPrimaryContainer,
                    fontSize: 12.5,
                    fontWeight: '900',
                    marginTop: 2,
                  }}
                >
                  {dailyNutrition.proteinG}g
                </Text>
              </View>
              <View
                style={{
                  flex: 1,
                  backgroundColor: theme.warningContainer,
                  padding: 8,
                  borderRadius: 8,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: theme.onWarningContainer, fontSize: 10.5, fontWeight: '700' }}>
                  {tr.carbsLabel}
                </Text>
                <Text
                  style={{
                    color: theme.onWarningContainer,
                    fontSize: 12.5,
                    fontWeight: '900',
                    marginTop: 2,
                  }}
                >
                  {dailyNutrition.carbsG}g
                </Text>
              </View>
              <View
                style={{
                  flex: 1,
                  backgroundColor: theme.errorContainer,
                  padding: 8,
                  borderRadius: 8,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: theme.onErrorContainer, fontSize: 10.5, fontWeight: '700' }}>
                  {tr.fatLabel}
                </Text>
                <Text
                  style={{
                    color: theme.onErrorContainer,
                    fontSize: 12.5,
                    fontWeight: '900',
                    marginTop: 2,
                  }}
                >
                  {dailyNutrition.fatG}g
                </Text>
              </View>
            </View>

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 4,
                marginTop: 8,
                paddingTop: 6,
                borderTopWidth: 1,
                borderTopColor: theme.outlineVariant,
              }}
            >
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                {fmt(tr.calorieSlotLine, {
                  breakfast: dailyNutrition.bySlot.breakfast,
                  lunch: dailyNutrition.bySlot.lunch,
                  dinner: dailyNutrition.bySlot.dinner,
                  snack: dailyNutrition.bySlot.snack,
                })}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>
                {fmt(tr.mealsCountUnit, { count: dailyNutrition.mealCount })}
              </Text>
            </View>
          </>
        )}
      </View>

      {/* Meal Slot Selector */}
      <View style={[styles.chipRow, { marginTop: 12 }]}>
        {(['breakfast', 'lunch', 'dinner', 'snack'] as MealSlot[]).map((slot) => {
          const active = mealSlot === slot;
          return (
            <AnimatedPressable
              key={slot}
              reduceMotion={reduceMotion}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                  borderColor: active ? theme.outline : theme.border,
                },
              ]}
              onPress={() => setMealSlot(slot)}
            >
              <Text
                style={{
                  color: active ? theme.onStateSelected : theme.textSecondary,
                  fontWeight: '800',
                  fontSize: 12.5,
                }}
              >
                {tr.mealSlots[slot]}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>

      {/* Food Mode Switcher (Thai DB / Manual / Create My Food) */}
      <View style={[styles.chipRow, { marginTop: 10 }]}>
        {(
          [
            { id: 'db', icon: 'search' as AppIconName, label: tr.searchThaiFood },
            { id: 'manual', icon: 'edit' as AppIconName, label: tr.manualFood },
            { id: 'create_template', icon: 'plus' as AppIconName, label: tr.createMyFoodTab },
          ] as const
        ).map((m) => {
          const active = foodMode === m.id;
          return (
            <AnimatedPressable
              key={m.id}
              reduceMotion={reduceMotion}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                  borderColor: active ? theme.outline : theme.border,
                },
              ]}
              onPress={() => setFoodMode(m.id)}
            >
              <View style={styles.inlineIconRow}>
                <AppIcon
                  name={m.icon}
                  size={14}
                  color={active ? theme.onStateSelected : theme.textSecondary}
                />
                <Text
                  style={{
                    color: active ? theme.onStateSelected : theme.textSecondary,
                    fontWeight: '800',
                    fontSize: 12.5,
                  }}
                >
                  {m.label}
                </Text>
              </View>
            </AnimatedPressable>
          );
        })}
      </View>
    </View>
  );

  const renderFoodDbListHeader = () => (
    <View style={{ gap: 12, marginBottom: 10 }}>
      {renderFoodHeaderCard()}

      {/* Search, Collapsible Category/Servings & Optional Online Lookup */}
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, gap: 10 }]}>
        <TextInput
          value={searchQuery}
          onChangeText={(txt) => {
            setSearchQuery(txt);
            if (!txt.trim()) {
              setOnlineResponse(null);
              setReviewCandidate(null);
            }
          }}
          placeholder={tr.searchFoodPlaceholder}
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

        {/* Compact Filter & Portion Disclosure Toggle (New layout only) */}
        {!isClassic && (
          <Pressable
            onPress={() => setFoodFilterExpanded((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={strings.common.filterAndPortion}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 48,
              paddingHorizontal: 12,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: theme.border,
              backgroundColor: theme.bgSecondary,
            }}
          >
            <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '800', flex: 1 }} numberOfLines={1}>
              {strings.common.filterAndPortion}: {tr.foodCategoryLabels[selectedCategory]} · {servings}×
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '900' }}>
              {foodFilterExpanded ? '▴' : '▾'}
            </Text>
          </Pressable>
        )}

        {(isClassic || foodFilterExpanded) && (
          <View style={{ gap: 10 }}>
            <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '800' }}>
              {fmt(tr.offlineDbCount, { count: totalOfflineFoodCount })}
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 11.5, lineHeight: 16 }}>
              {tr.estimateNote}
            </Text>

            {/* Category Filter Bar */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
            >
              {THAI_FOOD_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setSelectedCategory(cat)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.primary : theme.bgSecondary,
                        borderColor: active ? theme.outline : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? theme.onPrimary : theme.textSecondary,
                        fontSize: 12,
                        fontWeight: '800',
                      }}
                    >
                      {tr.foodCategoryLabels[cat]}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Servings Selector (Presets + Custom Multiplier) */}
            <View style={{ gap: 6 }}>
              <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '800' }}>
                {tr.servingsLabel}
              </Text>
              <View style={styles.chipRow}>
                {SERVING_PRESETS.map((preset) => {
                  const active = Math.abs(servings - preset) < 0.001;
                  return (
                    <AnimatedPressable
                      key={preset}
                      reduceMotion={reduceMotion}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.successContainer : theme.bgSecondary,
                          borderColor: active ? theme.success : theme.border,
                          minWidth: 58,
                        },
                      ]}
                      onPress={() => handleSelectServingPreset(preset)}
                    >
                      <Text
                        style={{
                          color: active ? theme.onSuccessContainer : theme.textSecondary,
                          fontSize: 12.5,
                          fontWeight: '900',
                        }}
                      >
                        {preset}×
                      </Text>
                    </AnimatedPressable>
                  );
                })}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexGrow: 1 }}>
                  <TextInput
                    value={customServingsInput}
                    onChangeText={handleCustomServingsChange}
                    keyboardType="decimal-pad"
                    placeholder={tr.servingsCustomPlaceholder}
                    placeholderTextColor={theme.placeholder}
                    selectionColor={theme.outlineFocus}
                    cursorColor={theme.outlineFocus}
                    style={[
                      styles.input,
                      {
                        minWidth: 74,
                        flex: 1,
                        backgroundColor: theme.bgSecondary,
                        color: theme.text,
                        borderColor: theme.border,
                        textAlign: 'center',
                      },
                    ]}
                  />
                  <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
                    {tr.servingsUnit}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Optional Online Search Trigger (NEVER called automatically) */}
        <AnimatedPressable
          reduceMotion={reduceMotion}
          disabled={!searchQuery.trim() || onlineSearching}
          accessibilityRole="button"
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: theme.bgSecondary,
              borderColor: searchQuery.trim() ? theme.outline : theme.border,
              opacity: !searchQuery.trim() || onlineSearching ? 0.55 : 1,
            },
          ]}
          onPress={() => {
            void handleSearchOnline();
          }}
        >
          <View style={styles.inlineIconRow}>
            {onlineSearching ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <AppIcon name="search" size={15} color={theme.text} />
            )}
            <Text style={{ color: theme.text, fontWeight: '800', fontSize: 13 }}>
              {onlineSearching ? tr.searchingOnlineLabel : tr.searchOnlineBtn}
            </Text>
          </View>
        </AnimatedPressable>

        {onlineCachedToast && (
          <View
            style={[
              styles.banner,
              { backgroundColor: theme.successContainer, borderColor: theme.success },
            ]}
          >
            <Text style={{ color: theme.onSuccessContainer, fontSize: 12, fontWeight: '800' }}>
              {onlineCachedToast}
            </Text>
          </View>
        )}

        {/* Online Search Results & Review Panel */}
        {onlineResponse && (
          <View
            style={[
              styles.onlineBox,
              { backgroundColor: theme.bgSecondary, borderColor: theme.outline },
            ]}
          >
            <View style={styles.inlineIconRow}>
              <AppIcon name="search" size={15} color={theme.primary} />
              <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '900', flex: 1 }}>
                {tr.onlineSearchCardTitle}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                void Linking.openURL(OPEN_FOOD_FACTS_ATTRIBUTION.licenseUrl).catch(() => {});
              }}
            >
              <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '700' }}>
                {tr.onlineAttributionText}
              </Text>
            </Pressable>

            {onlineResponse.status === 'offline' && (
              <Text style={{ color: theme.warning, fontSize: 12, fontWeight: '700' }}>
                {tr.onlineOfflineNotice}
              </Text>
            )}
            {onlineResponse.status === 'rate_limited' && (
              <Text style={{ color: theme.warning, fontSize: 12, fontWeight: '700' }}>
                {fmt(tr.onlineRateLimitNotice, { sec: onlineResponse.retryAfterSec ?? 60 })}
              </Text>
            )}
            {onlineResponse.status === 'empty' && (
              <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                {tr.onlineEmptyNotice}
              </Text>
            )}
            {onlineResponse.status === 'error' && (
              <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>
                {tr.onlineErrorNotice}
              </Text>
            )}

            {/* Review Before Saving Editor */}
            {reviewCandidate && (
              <View
                style={[
                  styles.reviewBox,
                  { backgroundColor: theme.card, borderColor: theme.primary },
                ]}
              >
                <Text style={{ color: theme.text, fontSize: 13.5, fontWeight: '900' }}>
                  {tr.onlineReviewTitle}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 11, lineHeight: 16 }}>
                  {tr.onlineReviewHint}
                </Text>
                <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>
                  {fmt(tr.sourcePrefix, { source: reviewCandidate.source })}
                </Text>

                <TextInput
                  value={reviewName}
                  onChangeText={setReviewName}
                  placeholder={tr.foodNamePlaceholder}
                  placeholderTextColor={theme.placeholder}
                  style={[
                    styles.input,
                    { backgroundColor: theme.bgSecondary, color: theme.text, borderColor: theme.border },
                  ]}
                />
                <TextInput
                  value={reviewServing}
                  onChangeText={setReviewServing}
                  placeholder="100 g"
                  placeholderTextColor={theme.placeholder}
                  style={[
                    styles.input,
                    { backgroundColor: theme.bgSecondary, color: theme.text, borderColor: theme.border },
                  ]}
                />

                <View style={styles.inlineInputRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textMuted, fontSize: 10.5 }}>kcal</Text>
                    <TextInput
                      value={reviewKcal}
                      onChangeText={setReviewKcal}
                      keyboardType="decimal-pad"
                      placeholder={tr.onlineNoDataLabel}
                      placeholderTextColor={theme.placeholder}
                      style={[
                        styles.input,
                        { backgroundColor: theme.bgSecondary, color: theme.text, borderColor: theme.border },
                      ]}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textMuted, fontSize: 10.5 }}>{tr.proteinLabel} (g)</Text>
                    <TextInput
                      value={reviewProtein}
                      onChangeText={setReviewProtein}
                      keyboardType="decimal-pad"
                      placeholder={tr.onlineNoDataLabel}
                      placeholderTextColor={theme.placeholder}
                      style={[
                        styles.input,
                        { backgroundColor: theme.bgSecondary, color: theme.text, borderColor: theme.border },
                      ]}
                    />
                  </View>
                </View>

                <View style={styles.inlineInputRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textMuted, fontSize: 10.5 }}>{tr.carbsLabel} (g)</Text>
                    <TextInput
                      value={reviewCarbs}
                      onChangeText={setReviewCarbs}
                      keyboardType="decimal-pad"
                      placeholder={tr.onlineNoDataLabel}
                      placeholderTextColor={theme.placeholder}
                      style={[
                        styles.input,
                        { backgroundColor: theme.bgSecondary, color: theme.text, borderColor: theme.border },
                      ]}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textMuted, fontSize: 10.5 }}>{tr.fatLabel} (g)</Text>
                    <TextInput
                      value={reviewFat}
                      onChangeText={setReviewFat}
                      keyboardType="decimal-pad"
                      placeholder={tr.onlineNoDataLabel}
                      placeholderTextColor={theme.placeholder}
                      style={[
                        styles.input,
                        { backgroundColor: theme.bgSecondary, color: theme.text, borderColor: theme.border },
                      ]}
                    />
                  </View>
                </View>

                <View style={{ gap: 8, marginTop: 4 }}>
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline }]}
                    onPress={() => handleSaveReviewedOnline(true)}
                  >
                    <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
                      {tr.onlineSaveAndCacheBtn}
                    </Text>
                  </AnimatedPressable>
                  <View style={styles.inlineInputRow}>
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[
                        styles.secondaryBtn,
                        { flex: 1, backgroundColor: theme.bgSecondary, borderColor: theme.outline },
                      ]}
                      onPress={() => handleSaveReviewedOnline(false)}
                    >
                      <Text style={{ color: theme.text, fontWeight: '800', fontSize: 12.5, textAlign: 'center' }}>
                        {tr.onlineCacheOnlyBtn}
                      </Text>
                    </AnimatedPressable>
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[
                        styles.secondaryBtn,
                        { backgroundColor: theme.surface, borderColor: theme.border },
                      ]}
                      onPress={() => setReviewCandidate(null)}
                    >
                      <Text style={{ color: theme.textSecondary, fontWeight: '800', fontSize: 12.5 }}>
                        {strings.common.cancel}
                      </Text>
                    </AnimatedPressable>
                  </View>
                </View>
              </View>
            )}

            {onlineResponse.status === 'ok' &&
              onlineResponse.items.map((cand) => {
                const fmtVal = (val: number | null, unit: string) =>
                  val === null ? tr.onlineNoDataLabel : `${val}${unit}`;
                return (
                  <View
                    key={cand.id}
                    style={[
                      styles.onlineHitRow,
                      { backgroundColor: theme.card, borderColor: theme.border },
                    ]}
                  >
                    <Text style={{ color: theme.text, fontWeight: '800', fontSize: 13.5 }}>
                      {cand.name}
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontSize: 11.5, marginTop: 2 }}>
                      {fmt(tr.servingSizePrefix, { serving: cand.serving })}
                    </Text>
                    <Text style={{ color: theme.meal, fontWeight: '800', fontSize: 12, marginTop: 3 }}>
                      kcal: {fmtVal(cand.caloriesEst, ' kcal')} · {tr.proteinLabel}:{' '}
                      {fmtVal(cand.proteinG, 'g')} · {tr.carbsLabel}: {fmtVal(cand.carbsG, 'g')} ·{' '}
                      {tr.fatLabel}: {fmtVal(cand.fatG, 'g')}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 10.5, marginTop: 2 }}>
                      {fmt(tr.sourcePrefix, { source: cand.source })}
                    </Text>
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[
                        styles.secondaryBtn,
                        {
                          backgroundColor: theme.primaryContainer,
                          borderColor: theme.outline,
                          marginTop: 8,
                        },
                      ]}
                      onPress={() => handleOpenReviewOnline(cand)}
                    >
                      <Text
                        style={{
                          color: theme.onPrimaryContainer,
                          fontWeight: '900',
                          fontSize: 12.5,
                          textAlign: 'center',
                        }}
                      >
                        {tr.onlineReviewBtn}
                      </Text>
                    </AnimatedPressable>
                  </View>
                );
              })}
          </View>
        )}
      </View>
    </View>
  );

  const renderFoodDbFooter = () => (
    <Pressable
      onPress={() => {
        void Linking.openURL(INMU_THAI_FCD_URL).catch(() => {});
      }}
      style={[
        styles.inmuFooterCard,
        { backgroundColor: theme.card, borderColor: theme.border },
      ]}
    >
      <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700' }}>
        {tr.inmuReferenceNote} ↗
      </Text>
    </Pressable>
  );

  const renderTimelineHeader = () => (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 10 }]}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          marginBottom: 10,
        }}
      >
        <View style={[styles.inlineIconRow, { flex: 1 }]}>
          <AppIcon name="clock" size={18} color={theme.secondary} />
          <Text style={[styles.cardTitle, { color: theme.text, flexShrink: 1 }]}>
            {showLedgerView ? tr.xpLedgerTitle : tr.timelineTitle}
          </Text>
        </View>

        <AnimatedPressable
          reduceMotion={reduceMotion}
          onPress={() => setShowLedgerView((v) => !v)}
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: showLedgerView ? theme.primaryContainer : theme.bgSecondary,
              borderColor: showLedgerView ? theme.outline : theme.border,
            },
          ]}
        >
          <Text
            style={{
              color: showLedgerView ? theme.onPrimaryContainer : theme.textSecondary,
              fontSize: 12,
              fontWeight: '800',
            }}
          >
            {showLedgerView ? tr.viewActivitiesBtn : tr.viewLedgerBtn}
          </Text>
        </AnimatedPressable>
      </View>

      {deleteBanner && (
        <View
          style={[
            styles.banner,
            { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
          ]}
        >
          <Text style={{ color: theme.onPrimaryContainer, fontSize: 12, fontWeight: '700' }}>
            {deleteBanner}
          </Text>
        </View>
      )}

      {!showLedgerView && (
        <View style={styles.chipRow}>
          {(['all', 'water', 'meal', 'workout', 'focus', 'custom', 'rest'] as const).map((f) => {
            const active = timelineFilter === f;
            return (
              <AnimatedPressable
                key={f}
                reduceMotion={reduceMotion}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                    borderColor: active ? theme.outline : theme.border,
                  },
                ]}
                onPress={() => setTimelineFilter(f)}
              >
                <Text
                  style={{
                    color: active ? theme.onStateSelected : theme.textSecondary,
                    fontSize: 12,
                    fontWeight: '800',
                  }}
                >
                  {tr.filterLabels[f]}
                </Text>
              </AnimatedPressable>
            );
          })}
        </View>
      )}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <SegmentedTabs
        tabs={subTabs}
        activeId={subTab}
        onSelect={setSubTab}
        theme={theme}
        style={{ marginHorizontal: 16, marginTop: 10 }}
      />

      <AnimatedScreenWrapper triggerKey={subTab} reduceMotion={reduceMotion}>
        {/* Virtualized FlatList for 236+ Offline Thai Food DB */}
        {subTab === 'food' && foodMode === 'db' ? (
          <FlatList
            data={foodResults}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={10}
            maxToRenderPerBatch={12}
            windowSize={7}
            removeClippedSubviews
            ListHeaderComponent={renderFoodDbListHeader()}
            ListFooterComponent={renderFoodDbFooter()}
            ListEmptyComponent={
              <View
                style={[
                  styles.card,
                  { backgroundColor: theme.card, borderColor: theme.border, alignItems: 'center' },
                ]}
              >
                <Text
                  style={{
                    color: theme.textSecondary,
                    fontSize: 13,
                    fontWeight: '700',
                    textAlign: 'center',
                  }}
                >
                  {tr.noOfflineFoodMatch}
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <OfflineFoodRow
                dish={item}
                servings={servings}
                theme={theme}
                lang={lang}
                reduceMotion={reduceMotion}
                onLog={handleLogOfflineDish}
              />
            )}
          />
        ) : subTab === 'timeline' ? (
          showLedgerView ? (
            <FlatList
              data={recentXpLedger}
              keyExtractor={(ev) => `${ev.id}_${ev.occurredAt}`}
              contentContainerStyle={styles.content}
              initialNumToRender={14}
              maxToRenderPerBatch={14}
              windowSize={7}
              removeClippedSubviews
              ListHeaderComponent={renderTimelineHeader()}
              renderItem={({ item }) => <XpLedgerRow ev={item} theme={theme} lang={lang} />}
            />
          ) : (
            <FlatList
              data={filteredTimelineActivities}
              keyExtractor={(act) => String(act.id)}
              contentContainerStyle={styles.content}
              initialNumToRender={14}
              maxToRenderPerBatch={14}
              windowSize={7}
              removeClippedSubviews
              ListHeaderComponent={renderTimelineHeader()}
              ListEmptyComponent={
                <Text style={{ color: theme.textMuted, textAlign: 'center', padding: 20 }}>
                  {tr.emptyTimeline}
                </Text>
              }
              renderItem={({ item }) => (
                <TimelineActivityRow
                  act={item}
                  theme={theme}
                  lang={lang}
                  reduceMotion={reduceMotion}
                  onRequestDelete={handleRequestDeleteActivity}
                />
              )}
            />
          )
        ) : (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {/* 1. WATER TRACKER */}
            {subTab === 'water' && (
              <>
                <AnimatedCard
                  index={0}
                  reduceMotion={reduceMotion}
                  style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
                >
                  <View style={styles.inlineIconRow}>
                    <AppIcon name="water" size={18} color={theme.water} />
                    <AnimatedNumberText
                      value={todayMetrics.water_ml}
                      reduceMotion={reduceMotion}
                      style={[styles.cardTitle, { color: theme.text, flexShrink: 1 }]}
                    >
                      {strings.home.waterToday}: {todayMetrics.water_ml.toLocaleString()} /{' '}
                      {db.profile.waterGoalMl.toLocaleString()} ml
                    </AnimatedNumberText>
                  </View>
                  <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 4 }}>
                    {tr.waterQuickAdd} · {tr.waterGoalBonus}
                  </Text>

                  <AnimatedProgressBar
                    percent={waterPct}
                    fillColor={theme.water}
                    trackColor={theme.bgSecondary}
                    borderColor={theme.border}
                    height={14}
                    reduceMotion={reduceMotion}
                    style={{ marginVertical: 12 }}
                  />

                  {isClassic ? (
                    <>
                      <View style={styles.waterGrid}>
                        {[100, 150, 250, 500].map((ml) => (
                          <AnimatedPressable
                            key={ml}
                            reduceMotion={reduceMotion}
                            style={[
                              styles.waterBigBtn,
                              { backgroundColor: theme.primaryContainer, borderColor: theme.outline, minHeight: 52 },
                            ]}
                            onPress={() => logWater(ml)}
                          >
                            <AppIcon name="water" size={20} color={theme.onPrimaryContainer} />
                            <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900', fontSize: 16 }}>
                              +{ml} ml
                            </Text>
                            <Text style={{ color: theme.onPrimaryContainer, fontSize: 11.5, fontWeight: '700' }}>
                              +2 XP
                            </Text>
                          </AnimatedPressable>
                        ))}
                      </View>

                      {/* Custom water amount */}
                      <View style={styles.inlineInputRow}>
                        <TextInput
                          value={customWaterMl}
                          onChangeText={setCustomWaterMl}
                          keyboardType="numeric"
                          placeholder="ml"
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
                          style={[
                            styles.primaryBtn,
                            { backgroundColor: theme.primary, borderColor: theme.outline, minHeight: 48 },
                          ]}
                          onPress={() => logWater(Number(customWaterMl) || 200)}
                        >
                          <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
                            {tr.logCustomWaterBtn}
                          </Text>
                        </AnimatedPressable>
                      </View>
                    </>
                  ) : (
                    <>
                      {/* Primary Action: +250 ml */}
                      <AnimatedPressable
                        reduceMotion={reduceMotion}
                        accessibilityRole="button"
                        style={[
                          styles.primaryBtn,
                          {
                            backgroundColor: theme.primary,
                            borderColor: theme.outline,
                            minHeight: 52,
                            marginBottom: 10,
                          },
                        ]}
                        onPress={() => logWater(250)}
                      >
                        <View style={styles.inlineIconRow}>
                          <AppIcon name="water" size={18} color={theme.onPrimary} />
                          <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
                            +250 ml (+2 XP)
                          </Text>
                        </View>
                      </AnimatedPressable>

                      {/* Quick secondary water presets */}
                      <View style={styles.chipRow}>
                        {[100, 150, 500].map((ml) => (
                          <AnimatedPressable
                            key={ml}
                            reduceMotion={reduceMotion}
                            style={[
                              styles.chip,
                              {
                                flex: 1,
                                minHeight: 48,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: theme.primaryContainer,
                                borderColor: theme.outline,
                              },
                            ]}
                            onPress={() => logWater(ml)}
                          >
                            <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900', fontSize: 13.5 }}>
                              +{ml} ml
                            </Text>
                          </AnimatedPressable>
                        ))}
                      </View>
                    </>
                  )}
                </AnimatedCard>

                {/* Daily Goal & 7-Day Chart (always expanded in Classic, collapsible in New) */}
                <AnimatedCard
                  index={1}
                  reduceMotion={reduceMotion}
                  style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
                >
                  {isClassic ? (
                    <View style={styles.inlineIconRow}>
                      <AppIcon name="chart" size={18} color={theme.water} />
                      <Text style={[styles.cardTitle, { color: theme.text }]}>{tr.waterHistory7d}</Text>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => setWaterDetailsExpanded((v) => !v)}
                      accessibilityRole="button"
                      accessibilityLabel={strings.common.customAmountAndChart}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        minHeight: 48,
                        gap: 8,
                      }}
                    >
                      <View style={[styles.inlineIconRow, { flex: 1 }]}>
                        <AppIcon name="chart" size={18} color={theme.water} />
                        <Text style={[styles.cardTitle, { color: theme.text, flexShrink: 1 }]}>
                          {strings.common.customAmountAndChart}
                        </Text>
                      </View>
                      <Text style={{ color: theme.textSecondary, fontWeight: '900', fontSize: 14 }}>
                        {waterDetailsExpanded ? '▴' : '▾'}
                      </Text>
                    </Pressable>
                  )}

                  {(isClassic || waterDetailsExpanded) && (
                    <View style={{ marginTop: 10 }}>
                      {/* Custom water amount (shown here in New; shown in Card 1 in Classic) */}
                      {!isClassic && (
                        <View style={styles.inlineInputRow}>
                          <TextInput
                            value={customWaterMl}
                            onChangeText={setCustomWaterMl}
                            keyboardType="numeric"
                            placeholder="ml"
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
                            style={[
                              styles.secondaryBtn,
                              { backgroundColor: theme.primaryContainer, borderColor: theme.outline, minHeight: 48 },
                            ]}
                            onPress={() => logWater(Number(customWaterMl) || 200)}
                          >
                            <Text style={{ color: theme.onPrimaryContainer, fontWeight: '900', fontSize: 13 }}>
                              {tr.logCustomWaterBtn}
                            </Text>
                          </AnimatedPressable>
                        </View>
                      )}

                      <View style={[styles.chartRow, { marginTop: 14 }]}>
                        {water7DayBars.map(({ dayKey: dk, ml }, idx) => {
                          const hPct = Math.min(
                            100,
                            Math.max(6, Math.round((ml / Math.max(1, db.profile.waterGoalMl)) * 100))
                          );
                          return (
                            <View key={dk} style={styles.chartBarCol}>
                              <Text style={{ color: theme.textMuted, fontSize: 10 }}>
                                {ml > 0 ? `${Math.round(ml / 100) / 10}L` : '0'}
                              </Text>
                              <AnimatedBarColumn
                                percent={hPct}
                                color={ml >= db.profile.waterGoalMl ? theme.success : theme.water}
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

                      <View style={[styles.inlineInputRow, { marginTop: 14, flexWrap: 'wrap' }]}>
                        <Text style={{ color: theme.textSecondary, fontSize: 12.5, fontWeight: '700' }}>
                          {tr.waterGoalLabel}
                        </Text>
                        <TextInput
                          value={goalInput}
                          onChangeText={setGoalInput}
                          keyboardType="numeric"
                          placeholder="2000"
                          placeholderTextColor={theme.placeholder}
                          selectionColor={theme.outlineFocus}
                          cursorColor={theme.outlineFocus}
                          style={[
                            styles.input,
                            {
                              width: 96,
                              backgroundColor: theme.bgSecondary,
                              color: theme.text,
                              borderColor: theme.border,
                            },
                          ]}
                        />
                        <AnimatedPressable
                          reduceMotion={reduceMotion}
                          style={[styles.secondaryBtn, { borderColor: theme.outline, minHeight: 48 }]}
                          onPress={() =>
                            updateProfile({
                              waterGoalMl: Math.max(500, Number(goalInput) || 2000),
                            })
                          }
                        >
                          <Text style={{ color: theme.secondary, fontWeight: '800', fontSize: 12.5 }}>
                            {tr.saveGoalBtn}
                          </Text>
                        </AnimatedPressable>
                      </View>
                    </View>
                  )}
                </AnimatedCard>
              </>
            )}

            {/* 2. FOOD MANUAL ENTRY & CUSTOM TEMPLATE */}
            {subTab === 'food' && (foodMode === 'manual' || foodMode === 'create_template') && (
              <>
                {renderFoodHeaderCard()}
                <AnimatedCard
                  index={1}
                  reduceMotion={reduceMotion}
                  style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
                >
                  <View style={[styles.inlineIconRow, { marginBottom: 10 }]}>
                    <AppIcon
                      name={foodMode === 'create_template' ? 'plus' : 'edit'}
                      size={16}
                      color={theme.secondary}
                    />
                    <Text style={[styles.cardTitle, { color: theme.text }]}>
                      {foodMode === 'create_template'
                        ? tr.createTemplateTitle
                        : tr.manualMealTitle}
                    </Text>
                  </View>

                  <TextInput
                    value={manualFoodName}
                    onChangeText={setManualFoodName}
                    placeholder={tr.foodNamePlaceholder}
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

                  <View style={styles.inlineInputRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.textMuted, fontSize: 11 }}>kcal</Text>
                      <TextInput
                        value={manualKcal}
                        onChangeText={setManualKcal}
                        keyboardType="numeric"
                        placeholder="400"
                        placeholderTextColor={theme.placeholder}
                        selectionColor={theme.outlineFocus}
                        cursorColor={theme.outlineFocus}
                        style={[
                          styles.input,
                          { backgroundColor: theme.bgSecondary, color: theme.text, borderColor: theme.border },
                        ]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.textMuted, fontSize: 11 }}>{tr.proteinLabel} (g)</Text>
                      <TextInput
                        value={manualProtein}
                        onChangeText={setManualProtein}
                        keyboardType="numeric"
                        placeholder="0"
                        placeholderTextColor={theme.placeholder}
                        selectionColor={theme.outlineFocus}
                        cursorColor={theme.outlineFocus}
                        style={[
                          styles.input,
                          { backgroundColor: theme.bgSecondary, color: theme.text, borderColor: theme.border },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={[styles.inlineInputRow, { marginTop: 8 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.textMuted, fontSize: 11 }}>{tr.carbsLabel} (g)</Text>
                      <TextInput
                        value={manualCarbs}
                        onChangeText={setManualCarbs}
                        keyboardType="numeric"
                        placeholder="0"
                        placeholderTextColor={theme.placeholder}
                        selectionColor={theme.outlineFocus}
                        cursorColor={theme.outlineFocus}
                        style={[
                          styles.input,
                          { backgroundColor: theme.bgSecondary, color: theme.text, borderColor: theme.border },
                        ]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.textMuted, fontSize: 11 }}>{tr.fatLabel} (g)</Text>
                      <TextInput
                        value={manualFat}
                        onChangeText={setManualFat}
                        keyboardType="numeric"
                        placeholder="0"
                        placeholderTextColor={theme.placeholder}
                        selectionColor={theme.outlineFocus}
                        cursorColor={theme.outlineFocus}
                        style={[
                          styles.input,
                          { backgroundColor: theme.bgSecondary, color: theme.text, borderColor: theme.border },
                        ]}
                      />
                    </View>
                  </View>

                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: theme.primary, borderColor: theme.outline, marginTop: 12 },
                    ]}
                    onPress={() => {
                      const name = manualFoodName.trim() || tr.defaultManualMeal;
                      const kcal = Number(manualKcal) || 400;
                      if (foodMode === 'create_template') {
                        addCustomFoodTemplate({
                          name_th: name,
                          name_en: name,
                          category: 'dish',
                          serving: '1 serving',
                          calories_est: kcal,
                          calories_min: Math.round(kcal * 0.9),
                          calories_max: Math.round(kcal * 1.1),
                          protein_g: Number(manualProtein) || 0,
                          carbs_g: Number(manualCarbs) || 0,
                          fat_g: Number(manualFat) || 0,
                          keywords: [name],
                        });
                        setFoodMode('db');
                        setSelectedCategory('all');
                        setSearchQuery(name);
                      } else {
                        logMeal(name, {
                          mealSlot,
                          caloriesEst: kcal,
                          proteinG: Number(manualProtein) || 0,
                          carbsG: Number(manualCarbs) || 0,
                          fatG: Number(manualFat) || 0,
                          isEstimate: false,
                          source: 'manual',
                        });
                        setManualFoodName('');
                      }
                    }}
                  >
                    <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
                      {foodMode === 'create_template' ? tr.saveTemplateBtn : tr.logMealTitle}
                    </Text>
                  </AnimatedPressable>
                </AnimatedCard>
              </>
            )}

            {/* 3. CUSTOM ACTIVITY TRACKER */}
            {subTab === 'custom' && (
              <AnimatedCard
                index={0}
                reduceMotion={reduceMotion}
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <View style={styles.inlineIconRow}>
                  <AppIcon name="bolt" size={18} color={theme.secondary} />
                  <Text style={[styles.cardTitle, { color: theme.text, flexShrink: 1 }]}>
                    {tr.customActivityTitle}
                  </Text>
                </View>
                <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 4, marginBottom: 12 }}>
                  {tr.customActivityHint}
                </Text>

                <View style={[styles.chipRow, { marginBottom: 10 }]}>
                  {[
                    tr.presetReading,
                    tr.presetStretch,
                    tr.presetWalk,
                    tr.presetSleep,
                  ].map((preset) => (
                    <AnimatedPressable
                      key={preset}
                      reduceMotion={reduceMotion}
                      style={[
                        styles.chip,
                        { backgroundColor: theme.bgSecondary, borderColor: theme.border },
                      ]}
                      onPress={() => setCustomTitle(preset)}
                    >
                      <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '700' }}>
                        {preset}
                      </Text>
                    </AnimatedPressable>
                  ))}
                </View>

                <TextInput
                  value={customTitle}
                  onChangeText={setCustomTitle}
                  placeholder={tr.activityNamePlaceholder}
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

                <View style={[styles.chipRow, { marginBottom: 10 }]}>
                  {(
                    [
                      { id: 'light', label: tr.intensityLight },
                      { id: 'mid', label: tr.intensityMid },
                      { id: 'hard', label: tr.intensityHard },
                    ] as const
                  ).map((lv) => {
                    const active = customIntensity === lv.id;
                    return (
                      <AnimatedPressable
                        key={lv.id}
                        reduceMotion={reduceMotion}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                            borderColor: active ? theme.outline : theme.border,
                          },
                        ]}
                        onPress={() => setCustomIntensity(lv.id)}
                      >
                        <Text
                          style={{
                            color: active ? theme.onStateSelected : theme.textSecondary,
                            fontWeight: '800',
                            fontSize: 12.5,
                          }}
                        >
                          {lv.label}
                        </Text>
                      </AnimatedPressable>
                    );
                  })}
                </View>

                <Pressable
                  style={[
                    styles.chip,
                    {
                      backgroundColor: isBackdatedDemo ? theme.warningContainer : theme.bgSecondary,
                      borderColor: isBackdatedDemo ? theme.warning : theme.border,
                      marginBottom: 12,
                      alignSelf: 'flex-start',
                    },
                  ]}
                  onPress={() => setIsBackdatedDemo(!isBackdatedDemo)}
                >
                  <Text
                    style={{
                      color: isBackdatedDemo ? theme.onWarningContainer : theme.textSecondary,
                      fontSize: 12.5,
                    }}
                  >
                    {isBackdatedDemo ? '✓ ' : ''}
                    {tr.backfillToggle}
                  </Text>
                </Pressable>

                <AnimatedPressable
                  reduceMotion={reduceMotion}
                  style={[styles.primaryBtn, { backgroundColor: theme.primary, borderColor: theme.outline }]}
                  onPress={() => {
                    const occ = isBackdatedDemo ? Date.now() - 30 * 3600 * 1000 : Date.now();
                    logCustomActivity(
                      customTitle || tr.defaultCustomActivity,
                      Number(customMinutes) || 20,
                      'min',
                      customIntensity,
                      undefined,
                      occ
                    );
                    setCustomTitle('');
                  }}
                >
                  <Text style={[styles.primaryBtnText, { color: theme.onPrimary }]}>
                    {tr.logCustomActivityBtn}
                  </Text>
                </AnimatedPressable>
              </AnimatedCard>
            )}
          </ScrollView>
        )}
      </AnimatedScreenWrapper>

      {/* Delete Confirmation Modal with Exact EXP & Level Impact (Section 6.5) */}
      <Modal
        visible={Boolean(pendingDeletePreview)}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingDeletePreview(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: theme.scrim,
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
          }}
        >
          {pendingDeletePreview && (
            <View
              style={{
                width: '100%',
                maxWidth: 380,
                backgroundColor: theme.card,
                borderColor: theme.danger,
                borderWidth: 1.5,
                borderRadius: 18,
                padding: 20,
                gap: 10,
              }}
            >
              <View style={styles.inlineIconRow}>
                <AppIcon name="trash" size={18} color={theme.danger} />
                <Text style={{ color: theme.text, fontSize: 16, fontWeight: '900' }}>
                  {tr.deleteModalTitle}
                </Text>
              </View>

              <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '700' }}>
                “{pendingDeletePreview.title}”
              </Text>

              <View
                style={{
                  padding: 12,
                  borderRadius: 12,
                  backgroundColor: theme.bgSecondary,
                  borderWidth: 1,
                  borderColor: theme.border,
                  gap: 4,
                }}
              >
                <Text style={{ color: theme.danger, fontSize: 14, fontWeight: '900' }}>
                  {fmt(tr.deleteImpactSummary, {
                    loss: pendingDeletePreview.totalXpLoss,
                    oldLv: pendingDeletePreview.oldLevel,
                    newLv: pendingDeletePreview.newLevel,
                  })}
                </Text>

                <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 2 }}>
                  {fmt(tr.deleteDirectXp, {
                    xp: pendingDeletePreview.directXp,
                  })}
                </Text>

                {pendingDeletePreview.revertedQuestXp > 0 && (
                  <Text style={{ color: theme.warning, fontSize: 11.5, fontWeight: '700' }}>
                    {fmt(tr.deleteRevertedQuestXp, {
                      xp: pendingDeletePreview.revertedQuestXp,
                      titles: pendingDeletePreview.revertedQuestTitles.join(', '),
                    })}
                  </Text>
                )}

                {pendingDeletePreview.revertedBonusXp > 0 && (
                  <Text style={{ color: theme.warning, fontSize: 11.5, fontWeight: '700' }}>
                    {fmt(tr.deleteRevertedBonusXp, {
                      xp: pendingDeletePreview.revertedBonusXp,
                    })}
                  </Text>
                )}
              </View>

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <Pressable
                  onPress={() => setPendingDeletePreview(null)}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    paddingVertical: 11,
                    paddingHorizontal: 12,
                    borderRadius: radius.chip,
                    backgroundColor: theme.bgSecondary,
                    borderWidth: stroke,
                    borderColor: theme.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: theme.textSecondary, fontWeight: '800', fontSize: 13 }}>
                    {strings.common.cancel}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    const targetId = pendingDeletePreview.activityId;
                    const oldLv = pendingDeletePreview.oldLevel;
                    const newLv = pendingDeletePreview.newLevel;
                    const res = deleteActivity(targetId);
                    setPendingDeletePreview(null);
                    setDeleteBanner(
                      fmt(tr.deleteSuccessBanner, {
                        xp: res.xpAmount,
                        oldLv,
                        newLv,
                      })
                    );
                  }}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    paddingVertical: 11,
                    paddingHorizontal: 12,
                    borderRadius: radius.chip,
                    backgroundColor: theme.danger,
                    borderWidth: stroke,
                    borderColor: theme.outline,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: theme.onError, fontWeight: '900', fontSize: 13 }}>
                    {tr.confirmDeleteBtn}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </Modal>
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
  content: {
    padding: 16,
    paddingBottom: 110,
    gap: 12,
  },
  card: {
    borderRadius: radius.card,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2.5,
    borderRightWidth: stroke + 2.5,
    padding: 15,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  waterGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  waterBigBtn: {
    width: 145,
    minHeight: 72,
    flexGrow: 1,
    paddingVertical: 14,
    borderRadius: radius.card,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  inlineInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  primaryBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 11,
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
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 120,
    marginTop: 12,
    paddingHorizontal: 6,
  },
  chartBarCol: {
    alignItems: 'center',
    flex: 1,
    gap: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  chip: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foodItemRow: {
    padding: 14,
    borderRadius: radius.card,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2,
    borderRightWidth: stroke + 2,
    marginBottom: 10,
  },
  foodItemBody: {
    gap: 2,
  },
  estimateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  estimateBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  onlineBox: {
    borderRadius: 14,
    borderWidth: stroke,
    padding: 12,
    gap: 10,
  },
  onlineHitRow: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 12,
    gap: 2,
  },
  reviewBox: {
    borderRadius: 14,
    borderWidth: stroke,
    padding: 12,
    gap: 8,
  },
  inmuFooterCard: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  banner: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    marginBottom: 8,
  },
  timelineItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    marginBottom: 8,
  },
  deleteMiniBtn: {
    minHeight: 48,
    minWidth: 68,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
