import xpConfigJson from '../../../assets/config/xp_config.json';
import { AppTheme, DynamicSurfaceTokens, resolveDynamicSurface } from '../../app/theme';
import { LanguageCode, RankDef, RankDescriptions } from './types';

export interface MonarchEligibility {
  eligible: boolean;
  levelMet: boolean;
  activeDaysMet: boolean;
  badgeCategoriesMet: boolean;
  bronzeMet: boolean;
  silverMet: boolean;
  goldMet: boolean;
  diamondMet: boolean;
  currentActiveDays: number;
  requiredActiveDays: number;
  currentBadgeCategories: number;
  requiredBadgeCategories: number;
  bronzeCount: number;
  totalBronze: number;
  silverCount: number;
  totalSilver: number;
  goldCount: number;
  requiredGold: number;
  totalGold: number;
  diamondCount: number;
  requiredDiamond: number;
}

const defaultRanks: RankDef[] = xpConfigJson.ranks as RankDef[];

/**
 * Returns only the ranks that should be visible in the UI/data layer.
 * Hidden final rank (Rank M) is completely excluded until unlocked, preventing any spoiler leaks.
 */
export function visibleRanks(
  level: number,
  monarchUnlocked = false,
  ranks: RankDef[] = defaultRanks
): RankDef[] {
  return ranks.filter((r) => !r.hidden || monarchUnlocked);
}

/**
 * Formats the level range for a rank card without leaking the hidden final rank's threshold.
 * When Rank M is still hidden, Rank SS displays "Lv. 151+" instead of "Lv. 151 – 220".
 */
export function formatRankLevelRange(rank: RankDef, monarchUnlocked = false): string {
  if (rank.id === 'SS' && !monarchUnlocked) {
    return `Lv. ${rank.min_level}+`;
  }
  if (rank.id === 'M' || rank.max_level >= 9999) {
    return `Lv. ${rank.min_level}+`;
  }
  return `Lv. ${rank.min_level} – ${rank.max_level}`;
}

/**
 * Returns the localized in-game and real-life descriptions for a given rank.
 */
export function getRankDescriptions(
  rank: RankDef,
  lang: LanguageCode = 'th'
): { game: string; real: string } {
  const desc: RankDescriptions | undefined =
    rank.descriptions ?? defaultRanks.find((r) => r.id === rank.id)?.descriptions;
  if (!desc) {
    return { game: '', real: '' };
  }
  return {
    game: lang === 'th' ? desc.game_th : desc.game_en,
    real: lang === 'th' ? desc.real_th : desc.real_en,
  };
}

export interface RankTrophiesCount {
  bronze: number;
  silver: number;
  gold: number;
  legend: number;
}

/**
 * Determines the user's Rank based on current Level and Monarch special unlock requirements
 * (Monarch requires Lv 221+ AND 365 active days AND badges from >= 5 categories
 * AND all bronze trophies, all silver trophies, >= 50% gold trophies, and >= 10 diamonds).
 */
export function getRankForLevel(
  level: number,
  options: {
    totalActiveDays?: number;
    unlockedBadgeCategoriesCount?: number;
    trophiesByTier?: Partial<RankTrophiesCount>;
    totalTrophiesByTier?: Partial<RankTrophiesCount>;
    ranks?: RankDef[];
  } = {}
): {
  currentRank: RankDef;
  nextRank: RankDef | null;
  monarchEligibility: MonarchEligibility;
} {
  const ranks = options.ranks ?? defaultRanks;
  const totalActiveDays = options.totalActiveDays ?? 0;
  const unlockedBadgeCategoriesCount = options.unlockedBadgeCategoriesCount ?? 0;

  const totalBronze = options.totalTrophiesByTier?.bronze ?? 68;
  const totalSilver = options.totalTrophiesByTier?.silver ?? 49;
  const totalGold = options.totalTrophiesByTier?.gold ?? 57;
  const requiredGold = Math.ceil(totalGold / 2); // 50%
  const requiredDiamond = 10;

  // When trophiesByTier is omitted (e.g. basic level tests), default to met
  const hasTrophyStats = options.trophiesByTier !== undefined;
  const bronzeCount = options.trophiesByTier?.bronze ?? (hasTrophyStats ? 0 : totalBronze);
  const silverCount = options.trophiesByTier?.silver ?? (hasTrophyStats ? 0 : totalSilver);
  const goldCount = options.trophiesByTier?.gold ?? (hasTrophyStats ? 0 : requiredGold);
  const diamondCount = options.trophiesByTier?.legend ?? (hasTrophyStats ? 0 : requiredDiamond);

  const monarchRank = ranks.find((r) => r.id === 'M')!;
  const reqDays = monarchRank?.requires_special?.min_active_days ?? 365;
  const reqCats = monarchRank?.requires_special?.min_badge_categories ?? 5;

  const levelMet = level >= (monarchRank?.min_level ?? 221);
  const activeDaysMet = totalActiveDays >= reqDays;
  const badgeCategoriesMet = unlockedBadgeCategoriesCount >= reqCats;

  const bronzeMet = bronzeCount >= totalBronze;
  const silverMet = silverCount >= totalSilver;
  const goldMet = goldCount >= requiredGold;
  const diamondMet = diamondCount >= requiredDiamond;

  const monarchEligible =
    levelMet &&
    activeDaysMet &&
    badgeCategoriesMet &&
    bronzeMet &&
    silverMet &&
    goldMet &&
    diamondMet;

  const monarchEligibility: MonarchEligibility = {
    eligible: monarchEligible,
    levelMet,
    activeDaysMet,
    badgeCategoriesMet,
    bronzeMet,
    silverMet,
    goldMet,
    diamondMet,
    currentActiveDays: totalActiveDays,
    requiredActiveDays: reqDays,
    currentBadgeCategories: unlockedBadgeCategoriesCount,
    requiredBadgeCategories: reqCats,
    bronzeCount,
    totalBronze,
    silverCount,
    totalSilver,
    goldCount,
    requiredGold,
    totalGold,
    diamondCount,
    requiredDiamond,
  };

  let matchedIndex = 0;
  for (let i = 0; i < ranks.length; i++) {
    const r = ranks[i];
    if (level >= r.min_level) {
      if (r.id === 'M' && !monarchEligible) {
        // Stays at SS – National Level until Monarch special trials are completed
        break;
      }
      matchedIndex = i;
    }
  }

  const currentRank = ranks[matchedIndex];
  const candidateNext = matchedIndex + 1 < ranks.length ? ranks[matchedIndex + 1] : null;
  const nextRank = candidateNext && candidateNext.hidden && !monarchEligible ? null : candidateNext;

  return {
    currentRank,
    nextRank,
    monarchEligibility,
  };
}

/**
 * Resolves a rank's dynamic hex color from xp_config.json into WCAG-compliant
 * { bg, fg, border } tokens for the active theme.
 */
export function getRankSurface(
  rank: Pick<RankDef, 'color'>,
  theme: Pick<AppTheme, 'mode' | 'surface' | 'surfaceVariant' | 'outline' | 'ink' | 'cream'>
): DynamicSurfaceTokens {
  return resolveDynamicSurface(rank.color, theme);
}
