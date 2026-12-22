import { APP_VERSION } from '../app/appVersion';
import { ThaiFoodItem } from './thaiFoodService';

export const OPEN_FOOD_FACTS_SEARCH_ENDPOINT = 'https://search.openfoodfacts.org/search';
export const OPEN_FOOD_FACTS_PRODUCT_BASE_URL = 'https://world.openfoodfacts.org/product';
export const OPEN_FOOD_FACTS_LICENSE_URL = 'https://opendatacommons.org/licenses/odbl/';

export const OPEN_FOOD_FACTS_ATTRIBUTION = {
  sourceName: 'Open Food Facts (ODbL)',
  licenseName: 'Open Database License (ODbL)',
  websiteUrl: 'https://world.openfoodfacts.org',
  licenseUrl: OPEN_FOOD_FACTS_LICENSE_URL,
} as const;

export interface OnlineFoodCandidate {
  id: string;
  code: string;
  name: string;
  brand: string;
  serving: string;
  servingBasis: 'serving' | '100g';
  /** Nullable: missing values MUST remain null so UI shows "ไม่มีข้อมูล / No data" instead of 0. */
  caloriesEst: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  source: string;
  sourceUrl: string;
}

export type OnlineFoodSearchStatus = 'ok' | 'empty' | 'rate_limited' | 'offline' | 'error';

export interface OnlineFoodSearchResponse {
  status: OnlineFoodSearchStatus;
  items: OnlineFoodCandidate[];
  retryAfterSec?: number;
  errorMessage?: string;
}

interface RawSearchHit {
  code?: unknown;
  product_name?: unknown;
  product_name_th?: unknown;
  product_name_en?: unknown;
  brands?: unknown;
  serving_size?: unknown;
  serving_quantity?: unknown;
  serving_quantity_unit?: unknown;
  nutriments?: Record<string, unknown> | null;
}

// Client-side rate limit per Open Food Facts Search-a-licious guidance (<= 10 req/min).
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 10;
const REQUEST_TIMEOUT_MS = 10_000;

const requestTimestamps: number[] = [];

export function resetOnlineFoodRateLimitForTests(): void {
  requestTimestamps.length = 0;
}

function checkAndRecordRateLimit(nowMs: number): { allowed: boolean; retryAfterSec: number } {
  while (requestTimestamps.length > 0 && nowMs - requestTimestamps[0] >= RATE_LIMIT_WINDOW_MS) {
    requestTimestamps.shift();
  }
  if (requestTimestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = requestTimestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (nowMs - oldest)) / 1000));
    return { allowed: false, retryAfterSec };
  }
  requestTimestamps.push(nowMs);
  return { allowed: true, retryAfterSec: 0 };
}

function toFiniteNonNegative(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) return val;
  if (typeof val === 'string' && val.trim().length > 0) {
    const parsed = Number(val);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function pickBrand(brands: unknown): string {
  if (Array.isArray(brands)) {
    return brands
      .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
      .slice(0, 2)
      .join(', ');
  }
  if (typeof brands === 'string') return brands.trim();
  return '';
}

function pickName(hit: RawSearchHit): string {
  const candidates = [hit.product_name, hit.product_name_th, hit.product_name_en];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().length > 0) return c.trim();
  }
  return '';
}

/**
 * Pure parser for Open Food Facts Search-a-licious JSON hits.
 * Preserves missing nutrient fields as `null` (never substitutes 0).
 */
export function parseOpenFoodFactsHits(hits: unknown): OnlineFoodCandidate[] {
  if (!Array.isArray(hits)) return [];

  const results: OnlineFoodCandidate[] = [];
  const seenCodes = new Set<string>();

  for (const raw of hits) {
    if (!raw || typeof raw !== 'object') continue;
    const hit = raw as RawSearchHit;
    const code = typeof hit.code === 'string' ? hit.code.trim() : '';
    const name = pickName(hit);
    if (!code || !name || seenCodes.has(code)) continue;
    seenCodes.add(code);

    const brand = pickBrand(hit.brands);
    const n = hit.nutriments && typeof hit.nutriments === 'object' ? hit.nutriments : {};

    const servingQty = toFiniteNonNegative(hit.serving_quantity);
    const servingUnitRaw =
      typeof hit.serving_quantity_unit === 'string' && hit.serving_quantity_unit.trim()
        ? hit.serving_quantity_unit.trim()
        : 'g';
    const servingSizeStr =
      typeof hit.serving_size === 'string' && hit.serving_size.trim()
        ? hit.serving_size.trim()
        : '';

    const kcalServing = toFiniteNonNegative(n['energy-kcal_serving']);
    const pServing = toFiniteNonNegative(n['proteins_serving']);
    const cServing = toFiniteNonNegative(n['carbohydrates_serving']);
    const fServing = toFiniteNonNegative(n['fat_serving']);

    const kcal100 = toFiniteNonNegative(n['energy-kcal_100g']);
    const p100 = toFiniteNonNegative(n['proteins_100g']);
    const c100 = toFiniteNonNegative(n['carbohydrates_100g']);
    const f100 = toFiniteNonNegative(n['fat_100g']);

    const hasValidServingScale = servingQty !== null && servingQty > 0 && servingQty <= 2000;
    const useServing =
      kcalServing !== null ||
      pServing !== null ||
      cServing !== null ||
      fServing !== null ||
      hasValidServingScale;

    let caloriesEst: number | null;
    let proteinG: number | null;
    let carbsG: number | null;
    let fatG: number | null;
    let serving: string;
    let servingBasis: 'serving' | '100g';

    if (useServing && hasValidServingScale) {
      const factor = servingQty / 100;
      caloriesEst =
        kcalServing !== null
          ? Math.round(kcalServing)
          : kcal100 !== null
          ? Math.round(kcal100 * factor)
          : null;
      proteinG =
        pServing !== null
          ? round1(pServing)
          : p100 !== null
          ? round1(p100 * factor)
          : null;
      carbsG =
        cServing !== null
          ? round1(cServing)
          : c100 !== null
          ? round1(c100 * factor)
          : null;
      fatG =
        fServing !== null
          ? round1(fServing)
          : f100 !== null
          ? round1(f100 * factor)
          : null;
      serving = servingSizeStr || `1 serving (${Math.round(servingQty)} ${servingUnitRaw})`;
      servingBasis = 'serving';
    } else if (
      kcalServing !== null ||
      pServing !== null ||
      cServing !== null ||
      fServing !== null
    ) {
      caloriesEst = kcalServing !== null ? Math.round(kcalServing) : null;
      proteinG = pServing !== null ? round1(pServing) : null;
      carbsG = cServing !== null ? round1(cServing) : null;
      fatG = fServing !== null ? round1(fServing) : null;
      serving = servingSizeStr || '1 serving';
      servingBasis = 'serving';
    } else {
      caloriesEst = kcal100 !== null ? Math.round(kcal100) : null;
      proteinG = p100 !== null ? round1(p100) : null;
      carbsG = c100 !== null ? round1(c100) : null;
      fatG = f100 !== null ? round1(f100) : null;
      serving = '100 g';
      servingBasis = '100g';
    }

    results.push({
      id: `off_online_${code}`,
      code,
      name,
      brand,
      serving,
      servingBasis,
      caloriesEst,
      proteinG,
      carbsG,
      fatG,
      source: OPEN_FOOD_FACTS_ATTRIBUTION.sourceName,
      sourceUrl: `${OPEN_FOOD_FACTS_PRODUCT_BASE_URL}/${encodeURIComponent(code)}`,
    });
  }

  return results;
}

/**
 * Optional online lookup via Open Food Facts Search-a-licious API.
 * Must ONLY be invoked on explicit user action ("ค้นหาเพิ่มเติมออนไลน์").
 */
export async function searchOpenFoodFactsOnline(
  query: string,
  options?: {
    fetchImpl?: typeof fetch;
    nowMs?: number;
    pageSize?: number;
  }
): Promise<OnlineFoodSearchResponse> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { status: 'empty', items: [] };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const limit = checkAndRecordRateLimit(nowMs);
  if (!limit.allowed) {
    return {
      status: 'rate_limited',
      items: [],
      retryAfterSec: limit.retryAfterSec,
    };
  }

  const hasThaiScript = /[\u0E00-\u0E7F]/.test(trimmed);
  const pageSize = Math.min(20, Math.max(5, options?.pageSize ?? 12));
  const params = new URLSearchParams({
    q: trimmed,
    langs: hasThaiScript ? 'th' : 'en',
    page_size: String(pageSize),
  });
  const url = `${OPEN_FOOD_FACTS_SEARCH_ENDPOINT}?${params.toString()}`;

  const fetchFn = options?.fetchImpl ?? fetch;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch {
          // ignore
        }
      }, REQUEST_TIMEOUT_MS)
    : null;

  try {
    const res = await fetchFn(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': `Awakened-Android/${APP_VERSION} (https://github.com/PondThiti/Awakened-APP)`,
      },
      signal: controller?.signal,
    });

    if (res.status === 429) {
      return { status: 'rate_limited', items: [], retryAfterSec: 60 };
    }
    if (!res.ok) {
      return {
        status: 'error',
        items: [],
        errorMessage: `HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as { hits?: unknown };
    const items = parseOpenFoodFactsHits(data?.hits);
    return {
      status: items.length > 0 ? 'ok' : 'empty',
      items,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isOfflineLike =
      /network|fetch|failed|abort|timeout|offline|enotfound|econnrefused|typeerror/i.test(msg);
    return {
      status: isOfflineLike ? 'offline' : 'error',
      items: [],
      errorMessage: msg,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Converts a user-reviewed online item into an offline-cached ThaiFoodItem for `db.customFoods`.
 */
export function buildCachedThaiFoodFromOnline(params: {
  candidate: OnlineFoodCandidate;
  reviewedName: string;
  reviewedServing: string;
  caloriesEst: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  category?: string;
}): ThaiFoodItem {
  const cleanName = params.reviewedName.trim() || params.candidate.name;
  const cal = Math.max(0, Math.round(params.caloriesEst));
  const protein = Math.max(0, round1(params.proteinG));
  const carbs = Math.max(0, round1(params.carbsG));
  const fat = Math.max(0, round1(params.fatG));

  const keywords = [
    cleanName.toLowerCase(),
    params.candidate.name.toLowerCase(),
    params.candidate.brand.toLowerCase(),
    params.candidate.code,
  ].filter((k, idx, arr) => k.length > 0 && arr.indexOf(k) === idx);

  return {
    id: params.candidate.id,
    name_th: cleanName,
    name_en: cleanName,
    category: params.category || 'snack',
    serving: params.reviewedServing.trim() || params.candidate.serving,
    calories_est: cal,
    calories_min: Math.max(0, Math.round(cal * 0.9)),
    calories_max: Math.round(cal * 1.1),
    protein_g: protein,
    carbs_g: carbs,
    fat_g: fat,
    keywords,
    source: params.candidate.source,
    source_url: params.candidate.sourceUrl,
  };
}
