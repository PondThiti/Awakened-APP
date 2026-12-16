import { LanguageCode } from './types';
import { fmt, t } from '../../l10n/translations';

export interface AdaptivePlanInput {
  availableMinutesPerDay: number;
  isRestModeToday: boolean;
  consecutiveWeeksMissedGoal: number;
  consecutiveWeeksExceededGoal: number;
  currentWeeklyGoalDays: number;
  language: LanguageCode;
}

export interface AdaptivePlanRecommendation {
  id: string;
  type: 'short_routine' | 'recovery_mode' | 'lower_goal' | 'raise_goal' | 'steady';
  title: string;
  description: string;
  actionLabel?: string;
  suggestedWeeklyGoalDays?: number;
}

/**
 * Section 6.8: Rule-based Adaptive Personal Plan
 * Principle: System only SUGGESTS; user always decides; tone is supportive and never guilt-inducing.
 */
export function evaluateAdaptivePlan(input: AdaptivePlanInput): AdaptivePlanRecommendation[] {
  const recs: AdaptivePlanRecommendation[] = [];
  const ap = t(input.language).engine.adaptivePlan;

  if (input.isRestModeToday) {
    recs.push({
      id: 'rec_recovery_active',
      type: 'recovery_mode',
      title: ap.recoveryTitle,
      description: ap.recoveryDesc,
    });
  }

  if (input.availableMinutesPerDay < 20) {
    recs.push({
      id: 'rec_short_time',
      type: 'short_routine',
      title: ap.shortTitle,
      description: fmt(ap.shortDesc, { mins: input.availableMinutesPerDay }),
    });
  }

  if (input.consecutiveWeeksMissedGoal >= 2 && input.currentWeeklyGoalDays > 2) {
    const newGoal = Math.max(2, input.currentWeeklyGoalDays - 1);
    recs.push({
      id: 'rec_lower_goal',
      type: 'lower_goal',
      title: ap.lowerGoalTitle,
      description: fmt(ap.lowerGoalDesc, { days: newGoal }),
      actionLabel: fmt(ap.lowerGoalAction, { days: newGoal }),
      suggestedWeeklyGoalDays: newGoal,
    });
  } else if (input.consecutiveWeeksExceededGoal >= 3 && input.currentWeeklyGoalDays < 6) {
    const newGoal = Math.min(7, input.currentWeeklyGoalDays + 1);
    recs.push({
      id: 'rec_raise_goal',
      type: 'raise_goal',
      title: ap.raiseGoalTitle,
      description: fmt(ap.raiseGoalDesc, { days: newGoal }),
      actionLabel: fmt(ap.raiseGoalAction, { days: newGoal }),
      suggestedWeeklyGoalDays: newGoal,
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'rec_steady',
      type: 'steady',
      title: ap.steadyTitle,
      description: ap.steadyDesc,
    });
  }

  return recs;
}
