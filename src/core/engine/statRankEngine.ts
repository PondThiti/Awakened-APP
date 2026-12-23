import xpConfigJson from '../../../assets/config/xp_config.json';
import { PlayerStats } from './types';

export type StatRankId = 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'S+';

export interface StatRankTier {
  id: StatRankId;
  min: number;
  max: number;
  next_threshold: number;
}

export interface StatRankProgress {
  value: number;
  rank: StatRankId;
  min: number;
  max: number;
  nextRank: StatRankId | null;
  nextThreshold: number;
  isCapped: boolean;
  progress: number; // 0..1 within current rank tier (1 when capped at 999)
}

export const STAT_MIN = 0;
export const STAT_MAX: number =
  typeof xpConfigJson.stat_cap === 'number' && Number.isFinite(xpConfigJson.stat_cap)
    ? xpConfigJson.stat_cap
    : 999;

export const STAT_RANK_TABLE: readonly StatRankTier[] = (
  xpConfigJson.stat_ranks as StatRankTier[]
).map((tier) => ({ ...tier }));

/**
 * Clamps a single stat value to [0, STAT_MAX] (hard cap 999).
 * Never lowers an existing finite value that is already within [0, 999].
 */
export function clampStatValue(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return STAT_MIN;
  }
  const floored = Math.floor(value);
  if (floored < STAT_MIN) return STAT_MIN;
  if (floored > STAT_MAX) return STAT_MAX;
  return floored;
}

/**
 * Applies a positive or negative delta to an existing stat and clamps to [0, 999].
 * For positive increments, guarantees the result is never lower than clampStatValue(current).
 */
export function incrementStatValue(current: number, delta: number): number {
  const safeCurrent = clampStatValue(current);
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  const next = clampStatValue(safeCurrent + safeDelta);
  if (safeDelta >= 0) {
    return Math.max(safeCurrent, next);
  }
  return next;
}

/**
 * Clamps all four core attributes (STR / VIT / INT / WIL) to [0, 999].
 * Preserves every existing value <= 999 untouched.
 */
export function clampPlayerStats(
  stats: Partial<PlayerStats> | undefined | null,
  fallback: PlayerStats = { STR: 10, VIT: 10, INT: 10, WIL: 10 }
): PlayerStats {
  return {
    STR: clampStatValue(typeof stats?.STR === 'number' ? stats.STR : fallback.STR),
    VIT: clampStatValue(typeof stats?.VIT === 'number' ? stats.VIT : fallback.VIT),
    INT: clampStatValue(typeof stats?.INT === 'number' ? stats.INT : fallback.INT),
    WIL: clampStatValue(typeof stats?.WIL === 'number' ? stats.WIL : fallback.WIL),
  };
}

/**
 * Resolves the stat's independent rank (E..S+), next threshold, and tier progress bar (0..1).
 * Completely separate from player rank (E..SS and hidden M).
 */
export function getStatRankProgress(rawValue: number): StatRankProgress {
  const value = clampStatValue(rawValue);
  const idx = STAT_RANK_TABLE.findIndex((tier) => value >= tier.min && value <= tier.max);
  const safeIdx = idx >= 0 ? idx : STAT_RANK_TABLE.length - 1;
  const current = STAT_RANK_TABLE[safeIdx];
  const nextTier = safeIdx + 1 < STAT_RANK_TABLE.length ? STAT_RANK_TABLE[safeIdx + 1] : null;
  const isCapped = value >= STAT_MAX;
  const nextThreshold = nextTier ? current.next_threshold : STAT_MAX;

  let progress: number;
  if (isCapped) {
    progress = 1;
  } else {
    const span = Math.max(1, nextThreshold - current.min);
    progress = Math.min(1, Math.max(0, (value - current.min) / span));
  }

  return {
    value,
    rank: current.id,
    min: current.min,
    max: current.max,
    nextRank: nextTier ? nextTier.id : null,
    nextThreshold,
    isCapped,
    progress,
  };
}
