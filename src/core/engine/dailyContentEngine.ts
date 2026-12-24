import articlesJson from '../../../assets/config/articles.json';
import dailyPlansJson from '../../../assets/config/daily_plans.json';
import type {
  DailyArticleItem,
  DailyContentState,
  DailyPlanItem,
  ShuffleBagState,
} from './types';

const ALL_ARTICLES: readonly DailyArticleItem[] = articlesJson.items as DailyArticleItem[];
const ALL_PLANS: readonly DailyPlanItem[] = dailyPlansJson.items as DailyPlanItem[];

const ARTICLE_IDS: readonly string[] = ALL_ARTICLES.map((item) => item.id);
const PLAN_IDS: readonly string[] = ALL_PLANS.map((item) => item.id);

const ARTICLE_BY_ID: ReadonlyMap<string, DailyArticleItem> = new Map(
  ALL_ARTICLES.map((item) => [item.id, item])
);
const PLAN_BY_ID: ReadonlyMap<string, DailyPlanItem> = new Map(
  ALL_PLANS.map((item) => [item.id, item])
);

export function getAllArticles(): readonly DailyArticleItem[] {
  return ALL_ARTICLES;
}

export function getAllDailyPlans(): readonly DailyPlanItem[] {
  return ALL_PLANS;
}

export function getArticleCatalogIds(): readonly string[] {
  return ARTICLE_IDS;
}

export function getDailyPlanCatalogIds(): readonly string[] {
  return PLAN_IDS;
}

export function getArticleById(id: string | null | undefined): DailyArticleItem {
  if (id) {
    const found = ARTICLE_BY_ID.get(id);
    if (found) return found;
  }
  return ALL_ARTICLES[0];
}

export function getDailyPlanById(id: string | null | undefined): DailyPlanItem {
  if (id) {
    const found = PLAN_BY_ID.get(id);
    if (found) return found;
  }
  return ALL_PLANS[0];
}

/**
 * Deterministic Mulberry32 PRNG for reproducible tests.
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampUnitRandom(rng: () => number): number {
  const v = rng();
  if (!Number.isFinite(v)) return 0;
  if (v < 0) return 0;
  if (v >= 1) return 0.999999999999;
  return v;
}

/**
 * Fisher-Yates shuffle that guarantees the first element differs from `avoidFirstId`
 * whenever there are at least 2 distinct IDs.
 */
export function shuffleIdsWithoutImmediateRepeat(
  ids: readonly string[],
  rng: () => number = Math.random,
  avoidFirstId?: string | null
): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(clampUnitRandom(rng) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  if (arr.length > 1 && avoidFirstId && arr[0] === avoidFirstId) {
    const swapIdx = 1 + Math.floor(clampUnitRandom(rng) * (arr.length - 1));
    const tmp = arr[0];
    arr[0] = arr[swapIdx];
    arr[swapIdx] = tmp;
  }
  return arr;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function arraysEqual(a: readonly string[] | undefined, b: readonly string[]): boolean {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Reconciles a persisted shuffle bag against the current catalog IDs:
 * - Strips unknown or duplicate IDs without resetting remaining items.
 * - Clears `currentId` only if it is no longer in the catalog (without clearing `remainingIds`).
 * - Splices genuinely NEW catalog IDs (absent from `knownCatalogIds`) into random slots
 *   inside `remainingIds` without resetting the ongoing round.
 */
export function reconcileShuffleBag(
  raw: Partial<ShuffleBagState> | null | undefined,
  catalogIds: readonly string[],
  rng: () => number = Math.random
): { bag: ShuffleBagState; changed: boolean } {
  const catalogSet = new Set(catalogIds);

  const rawRemaining = Array.isArray(raw?.remainingIds) ? raw.remainingIds : [];
  const rawCurrentId = typeof raw?.currentId === 'string' ? raw.currentId : null;
  const rawDayKey = typeof raw?.currentDayKey === 'string' && raw.currentDayKey.trim()
    ? raw.currentDayKey.trim()
    : null;
  const hasKnownCatalog = Array.isArray(raw?.knownCatalogIds);
  const rawKnownSet = hasKnownCatalog
    ? new Set(raw.knownCatalogIds!.filter((id): id is string => typeof id === 'string'))
    : null;

  const validCurrentId = rawCurrentId && catalogSet.has(rawCurrentId) ? rawCurrentId : null;

  const seenRemaining = new Set<string>();
  const cleanedRemaining: string[] = [];
  for (const id of rawRemaining) {
    if (typeof id !== 'string') continue;
    if (!catalogSet.has(id)) continue;
    if (id === validCurrentId) continue;
    if (seenRemaining.has(id)) continue;
    seenRemaining.add(id);
    cleanedRemaining.push(id);
  }

  // Only splice genuinely NEW catalog items when the bag already has a known catalog snapshot
  // (or an active in-progress state with knownCatalogIds), avoiding ever resetting an active round.
  const nextRemaining = [...cleanedRemaining];
  if (rawKnownSet && (nextRemaining.length > 0 || validCurrentId !== null)) {
    for (const cid of catalogIds) {
      if (!rawKnownSet.has(cid) && cid !== validCurrentId && !seenRemaining.has(cid)) {
        const insertIdx = Math.floor(clampUnitRandom(rng) * (nextRemaining.length + 1));
        nextRemaining.splice(insertIdx, 0, cid);
        seenRemaining.add(cid);
      }
    }
  }

  const nextKnown = [...catalogIds];
  const nextBag: ShuffleBagState = {
    remainingIds: nextRemaining,
    currentId: validCurrentId,
    currentDayKey: validCurrentId ? rawDayKey : rawDayKey,
    knownCatalogIds: nextKnown,
  };

  const changed =
    !raw ||
    nextBag.currentId !== rawCurrentId ||
    nextBag.currentDayKey !== (raw.currentDayKey ?? null) ||
    !arraysEqual(raw.remainingIds, nextBag.remainingIds) ||
    !arraysEqual(raw.knownCatalogIds, nextKnown);

  return { bag: nextBag, changed };
}

/**
 * Draws the next item from a shuffle bag without replacement.
 * Reshuffles all catalog IDs once exhausted, guaranteeing the first item of the new round
 * differs from the last shown item.
 */
export function drawNextFromBag(
  rawBag: Partial<ShuffleBagState> | null | undefined,
  catalogIds: readonly string[],
  todayKey: string,
  rng: () => number = Math.random
): { bag: ShuffleBagState; drawnId: string; rolledOver: boolean } {
  if (catalogIds.length === 0) {
    return {
      bag: {
        remainingIds: [],
        currentId: null,
        currentDayKey: todayKey,
        knownCatalogIds: [],
      },
      drawnId: '',
      rolledOver: false,
    };
  }

  const { bag: reconciled } = reconcileShuffleBag(rawBag, catalogIds, rng);
  let pool = reconciled.remainingIds;
  let rolledOver = false;

  if (pool.length === 0) {
    rolledOver = reconciled.currentId !== null;
    pool = shuffleIdsWithoutImmediateRepeat(catalogIds, rng, reconciled.currentId);
  }

  const [drawnId, ...rest] = pool;
  return {
    bag: {
      remainingIds: rest,
      currentId: drawnId,
      currentDayKey: todayKey,
      knownCatalogIds: [...catalogIds],
    },
    drawnId,
    rolledOver,
  };
}

/**
 * Ensures the bag has a valid item assigned for `todayKey`:
 * - Same local day + valid currentId -> keeps the exact same item (stable across app restarts).
 * - New local day OR missing/unknown currentId -> draws the next item from the shuffle bag.
 */
export function ensureBagForDay(
  rawBag: Partial<ShuffleBagState> | null | undefined,
  catalogIds: readonly string[],
  todayKey: string,
  rng: () => number = Math.random
): { bag: ShuffleBagState; changed: boolean } {
  const { bag: reconciled, changed: reconciledChanged } = reconcileShuffleBag(
    rawBag,
    catalogIds,
    rng
  );

  if (reconciled.currentDayKey === todayKey && reconciled.currentId !== null) {
    return { bag: reconciled, changed: reconciledChanged };
  }

  const drawn = drawNextFromBag(reconciled, catalogIds, todayKey, rng);
  return { bag: drawn.bag, changed: true };
}

export function createEmptyDailyContentState(): DailyContentState {
  return {
    articles: {
      remainingIds: [],
      currentId: null,
      currentDayKey: null,
    },
    plans: {
      remainingIds: [],
      currentId: null,
      currentDayKey: null,
    },
  };
}

/**
 * Normalizes untrusted/backup dailyContent JSON safely without losing remaining IDs
 * or breaking on unknown/new IDs.
 */
export function normalizeDailyContentState(
  raw: unknown,
  articleCatalogIds: readonly string[] = ARTICLE_IDS,
  planCatalogIds: readonly string[] = PLAN_IDS,
  rng: () => number = Math.random
): DailyContentState {
  const obj = isPlainObject(raw) ? raw : {};
  const rawArticles = isPlainObject(obj.articles)
    ? (obj.articles as Partial<ShuffleBagState>)
    : undefined;
  const rawPlans = isPlainObject(obj.plans)
    ? (obj.plans as Partial<ShuffleBagState>)
    : undefined;

  return {
    articles: reconcileShuffleBag(rawArticles, articleCatalogIds, rng).bag,
    plans: reconcileShuffleBag(rawPlans, planCatalogIds, rng).bag,
  };
}

export function ensureDailyContentForDay(
  raw: Partial<DailyContentState> | null | undefined,
  todayKey: string,
  rng: () => number = Math.random,
  articleCatalogIds: readonly string[] = ARTICLE_IDS,
  planCatalogIds: readonly string[] = PLAN_IDS
): { state: DailyContentState; changed: boolean } {
  const articlesRes = ensureBagForDay(raw?.articles, articleCatalogIds, todayKey, rng);
  const plansRes = ensureBagForDay(raw?.plans, planCatalogIds, todayKey, rng);

  return {
    state: {
      articles: articlesRes.bag,
      plans: plansRes.bag,
    },
    changed: articlesRes.changed || plansRes.changed,
  };
}

export function drawNextDailyArticle(
  state: Partial<DailyContentState> | null | undefined,
  todayKey: string,
  rng: () => number = Math.random,
  articleCatalogIds: readonly string[] = ARTICLE_IDS,
  planCatalogIds: readonly string[] = PLAN_IDS
): { state: DailyContentState; articleId: string; rolledOver: boolean } {
  const nextArticle = drawNextFromBag(state?.articles, articleCatalogIds, todayKey, rng);
  const ensuredPlans = ensureBagForDay(state?.plans, planCatalogIds, todayKey, rng).bag;
  return {
    state: {
      articles: nextArticle.bag,
      plans: ensuredPlans,
    },
    articleId: nextArticle.drawnId,
    rolledOver: nextArticle.rolledOver,
  };
}

export function drawNextDailyPlan(
  state: Partial<DailyContentState> | null | undefined,
  todayKey: string,
  rng: () => number = Math.random,
  planCatalogIds: readonly string[] = PLAN_IDS,
  articleCatalogIds: readonly string[] = ARTICLE_IDS
): { state: DailyContentState; planId: string; rolledOver: boolean } {
  const ensuredArticles = ensureBagForDay(state?.articles, articleCatalogIds, todayKey, rng).bag;
  const nextPlan = drawNextFromBag(state?.plans, planCatalogIds, todayKey, rng);
  return {
    state: {
      articles: ensuredArticles,
      plans: nextPlan.bag,
    },
    planId: nextPlan.drawnId,
    rolledOver: nextPlan.rolledOver,
  };
}
