import thaiFoodsJson from '../../assets/config/thai_foods.json';

export type ThaiFoodCategory =
  | 'all'
  | 'dish'
  | 'noodle'
  | 'salad'
  | 'breakfast'
  | 'healthy'
  | 'drink'
  | 'fruit'
  | 'snack';

export interface ThaiFoodItem {
  id: string;
  name_th: string;
  name_en: string;
  category: string;
  serving?: string;
  calories_est: number;
  calories_min: number;
  calories_max: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  keywords: string[];
  source?: string;
  source_url?: string;
}

export const INMU_THAI_FCD_URL = 'https://inmu.mahidol.ac.th/thaifcd/';

export const THAI_FOOD_CATEGORIES: ThaiFoodCategory[] = [
  'all',
  'dish',
  'noodle',
  'salad',
  'breakfast',
  'healthy',
  'drink',
  'fruit',
  'snack',
];

const defaultFoods: ThaiFoodItem[] = (thaiFoodsJson.foods ?? []) as ThaiFoodItem[];

export function getDefaultThaiFoods(): ThaiFoodItem[] {
  return defaultFoods;
}

export function getThaiFoodDatabaseMeta(): {
  sourceNote: string;
  inmuReferenceUrl: string;
  defaultCount: number;
} {
  return {
    sourceNote: typeof thaiFoodsJson.source_note === 'string' ? thaiFoodsJson.source_note : '',
    inmuReferenceUrl:
      typeof thaiFoodsJson.inmu_reference_url === 'string'
        ? thaiFoodsJson.inmu_reference_url
        : INMU_THAI_FCD_URL,
    defaultCount: defaultFoods.length,
  };
}

/**
 * Offline-first search across user custom/cached foods and the bundled Thai food database.
 * Matches Thai name, English name, category, and keywords (tokenized multi-word support).
 */
export function searchThaiFoodDatabase(
  query: string,
  customFoods: ThaiFoodItem[] = [],
  category: ThaiFoodCategory = 'all'
): ThaiFoodItem[] {
  const seenIds = new Set<string>();
  const merged: ThaiFoodItem[] = [];

  for (const item of customFoods) {
    if (!item?.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    merged.push(item);
  }
  for (const item of defaultFoods) {
    if (!item?.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    merged.push(item);
  }

  const byCategory =
    category === 'all' ? merged : merged.filter((item) => item.category === category);

  const raw = query.trim().toLowerCase();
  if (!raw) return byCategory;

  const tokens = raw.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return byCategory;

  const scored: Array<{ item: ThaiFoodItem; score: number }> = [];
  for (const item of byCategory) {
    const th = (item.name_th ?? '').toLowerCase();
    const en = (item.name_en ?? '').toLowerCase();
    const kw = Array.isArray(item.keywords) ? item.keywords.map((k) => k.toLowerCase()) : [];
    const haystack = `${th} ${en} ${kw.join(' ')}`;

    if (!tokens.every((tok) => haystack.includes(tok))) continue;

    let score = 0;
    if (th === raw || en === raw) score += 100;
    else if (th.startsWith(raw) || en.startsWith(raw)) score += 60;
    else if (th.includes(raw) || en.includes(raw)) score += 35;
    if (kw.some((k) => k === raw)) score += 40;
    else if (kw.some((k) => k.startsWith(raw))) score += 20;
    // Slight preference for user's own custom/cached items
    if (customFoods.some((c) => c.id === item.id)) score += 5;

    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((entry) => entry.item);
}

/**
 * Scales nutritional estimates by number of servings (e.g. 0.5, 1, 1.5, 2, or custom positive value).
 */
export function scaleFoodPortion(
  food: ThaiFoodItem,
  servings: number
): {
  servings: number;
  caloriesEst: number;
  caloriesMin: number;
  caloriesMax: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
} {
  const safeServings =
    Number.isFinite(servings) && servings > 0 ? Math.min(20, Math.max(0.1, servings)) : 1;
  return {
    servings: Math.round(safeServings * 100) / 100,
    caloriesEst: Math.round(food.calories_est * safeServings),
    caloriesMin: Math.round(food.calories_min * safeServings),
    caloriesMax: Math.round(food.calories_max * safeServings),
    proteinG: Math.round(food.protein_g * safeServings * 10) / 10,
    carbsG: Math.round(food.carbs_g * safeServings * 10) / 10,
    fatG: Math.round(food.fat_g * safeServings * 10) / 10,
  };
}
