import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import thaiFoodsJson from '../assets/config/thai_foods.json';
import {
  INMU_THAI_FCD_URL,
  ThaiFoodItem,
  getDefaultThaiFoods,
  scaleFoodPortion,
  searchThaiFoodDatabase,
} from '../src/services/thaiFoodService';
import {
  OPEN_FOOD_FACTS_ATTRIBUTION,
  buildCachedThaiFoodFromOnline,
  parseOpenFoodFactsHits,
  resetOnlineFoodRateLimitForTests,
  searchOpenFoodFactsOnline,
  stripBrandFromFoodName,
} from '../src/services/onlineFoodService';

const rootDir = path.resolve(__dirname, '..');

const ORIGINAL_18_IDS = [
  'thai_krapao_gai_kai_dao',
  'thai_khao_man_gai',
  'thai_khao_kai_jeaw',
  'thai_pad_thai_kung',
  'thai_som_tum_thai',
  'thai_gai_yang_khao_เหนียว',
  'thai_khao_pad_moo',
  'thai_kuay_tiew_nam_sai',
  'thai_tom_yum_kung_rice',
  'thai_green_curry_chicken',
  'thai_jok_moo_kai',
  'thai_suki_nam_gai',
  'thai_clean_chicken_breast_rice',
  'thai_boiled_eggs_2',
  'thai_iced_americano',
  'thai_cha_yen',
  'thai_banana_1',
  'thai_whey_protein',
];

describe('Items 4 & 7: Scanner removal & Offline-first Thai food database', () => {
  it('1. removes foodScannerService, expo-image-picker, CAMERA permission, and native pickImage while keeping pickProfileImage', () => {
    expect(fs.existsSync(path.join(rootDir, 'src/services/foodScannerService.ts'))).toBe(false);

    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    expect(pkg.dependencies['expo-image-picker']).toBeUndefined();

    const appJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'app.json'), 'utf8'));
    expect(appJson.expo.android.permissions).not.toContain('CAMERA');

    const manifest = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/AndroidManifest.xml'),
      'utf8'
    );
    expect(manifest).not.toContain('android.permission.CAMERA');

    const nativeKt = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedNativeModule.kt'),
      'utf8'
    );
    expect(nativeKt).not.toContain('fun pickImage(');
    expect(nativeKt).toContain('fun pickProfileImage(');

    const trackSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/track/TrackScreen.tsx'),
      'utf8'
    );
    expect(trackSrc).not.toContain('foodScannerService');
    expect(trackSrc).not.toContain('analyzeFoodImageOnDevice');
    expect(trackSrc).not.toContain('pickImage');
  });

  it('2. offline Thai food database has ~200+ items, keeps all 18 legacy IDs, and includes serving, source, and source_url on every entry', () => {
    const foods = getDefaultThaiFoods();
    expect(foods.length).toBeGreaterThanOrEqual(200);
    expect(thaiFoodsJson.inmu_reference_url).toBe(INMU_THAI_FCD_URL);

    const idSet = new Set<string>();
    for (const f of foods) {
      expect(idSet.has(f.id), `Duplicate ID: ${f.id}`).toBe(false);
      idSet.add(f.id);

      expect(typeof f.name_th === 'string' && f.name_th.length > 0).toBe(true);
      expect(typeof f.name_en === 'string' && f.name_en.length > 0).toBe(true);
      expect(typeof f.serving === 'string' && f.serving.length > 0).toBe(true);
      expect(typeof f.source === 'string' && f.source.length > 0).toBe(true);
      expect(typeof f.source_url === 'string' && f.source_url.startsWith('https://')).toBe(true);

      for (const n of [
        f.calories_est,
        f.calories_min,
        f.calories_max,
        f.protein_g,
        f.carbs_g,
        f.fat_g,
      ]) {
        expect(Number.isFinite(n) && n >= 0, `Invalid number in ${f.id}`).toBe(true);
      }
      expect(f.calories_min).toBeLessThanOrEqual(f.calories_est);
      expect(f.calories_max).toBeGreaterThanOrEqual(f.calories_est);
    }

    for (const legacyId of ORIGINAL_18_IDS) {
      expect(idSet.has(legacyId), `Missing original ID: ${legacyId}`).toBe(true);
    }
  });

  it('3. supports Thai/English/keyword search, category filters, custom foods, and flexible servings scaling', () => {
    const custom: ThaiFoodItem[] = [
      {
        id: 'custom_granola_1',
        name_th: 'กราโนล่าโฮมเมด',
        name_en: 'Homemade Granola',
        category: 'breakfast',
        serving: '1 ถ้วย, 50 g',
        calories_est: 220,
        calories_min: 198,
        calories_max: 242,
        protein_g: 6,
        carbs_g: 32,
        fat_g: 8,
        keywords: ['granola', 'กราโนล่า'],
      },
    ];

    expect(searchThaiFoodDatabase('กะเพรา', custom).length).toBeGreaterThanOrEqual(3);
    expect(searchThaiFoodDatabase('banana', custom).some((f) => f.id === 'thai_banana_1')).toBe(
      true
    );
    expect(searchThaiFoodDatabase('granola', custom)[0]?.id).toBe('custom_granola_1');
    expect(searchThaiFoodDatabase('', custom, 'fruit').every((f) => f.category === 'fruit')).toBe(
      true
    );

    const banana = getDefaultThaiFoods().find((f) => f.id === 'thai_banana_1')!;
    const oneHalf = scaleFoodPortion(banana, 1.5);
    expect(oneHalf.servings).toBe(1.5);
    expect(oneHalf.caloriesEst).toBe(Math.round(banana.calories_est * 1.5));
    expect(oneHalf.carbsG).toBe(Math.round(banana.carbs_g * 1.5 * 10) / 10);
  });

  it('4. Open Food Facts parser preserves missing nutrients as null (never 0) and caches reviewed items with ODbL attribution', async () => {
    resetOnlineFoodRateLimitForTests();

    const parsed = parseOpenFoodFactsHits([
      {
        code: '8850267112228',
        product_name: 'Lactasoy Original',
        brands: ['Lactasoy'],
        serving_size: '250 ml',
        serving_quantity: 250,
        serving_quantity_unit: 'ml',
        nutriments: {
          'energy-kcal_100g': 72,
          proteins_100g: 2.8,
          // carbohydrates_100g intentionally missing!
          fat_100g: 3.2,
        },
      },
    ]);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].caloriesEst).toBe(180);
    expect(parsed[0].proteinG).toBe(7);
    expect(parsed[0].carbsG).toBeNull(); // Missing stays null, NOT 0!
    expect(parsed[0].fatG).toBe(8);
    expect(parsed[0].source).toBe(OPEN_FOOD_FACTS_ATTRIBUTION.sourceName);
    expect(parsed[0].sourceUrl).toBe('https://world.openfoodfacts.org/product/8850267112228');

    const cached = buildCachedThaiFoodFromOnline({
      candidate: parsed[0],
      reviewedName: 'แลคตาซอย ออริจินัล',
      reviewedServing: '250 ml',
      caloriesEst: 180,
      proteinG: 7,
      carbsG: 20,
      fatG: 8,
    });
    expect(cached.id).toBe('off_online_8850267112228');
    expect(cached.source).toBe(OPEN_FOOD_FACTS_ATTRIBUTION.sourceName);
    expect(cached.source_url).toBe('https://world.openfoodfacts.org/product/8850267112228');

    // Verify Thai query sends langs=th & proper User-Agent
    let capturedUrl = '';
    let capturedUA = '';
    const okRes = await searchOpenFoodFactsOnline('นมถั่วเหลือง', {
      fetchImpl: (async (url, init) => {
        capturedUrl = String(url);
        capturedUA = String((init?.headers as Record<string, string>)?.['User-Agent'] ?? '');
        return {
          ok: true,
          status: 200,
          json: async () => ({ hits: [] }),
        } as unknown as Response;
      }) as typeof fetch,
    });
    expect(okRes.status).toBe('empty');
    expect(capturedUrl).toContain('langs=th');
    expect(capturedUA).toContain('Awakened-Android/');

    // Offline failure returns clean 'offline' status without throwing
    const offlineRes = await searchOpenFoodFactsOnline('pocky', {
      fetchImpl: (async () => {
        throw new TypeError('Network request failed');
      }) as typeof fetch,
    });
    expect(offlineRes.status).toBe('offline');
    expect(offlineRes.items).toEqual([]);
  });

  it('5. Phase 5: food search shows food only (no brand/shop names in display, review, or saved entries) while keeping hidden keywords & attribution', () => {
    const foods = getDefaultThaiFoods();
    const forbiddenDisplayBrandRe =
      /7-?eleven|7-?11|เซเว่น|โออิชิ|oishi|อิชิตัน|ichitan|เบอร์ดี้|birdy|เนสกาแฟ|nescafe|แลคตาซอย|lactasoy|ไวตามิ้ลค์|vitamilk|โทฟุซัง|tofusan|ดัชมิลล์|dutch ?mill|ดัชชี่|dutchie|ไมโล|milo|เถ้าแก่น้อย|taokaenoi|ทาโร่|โก๋แก่|koh-?kae|ฟาร์มเฮ้าส์|farmhouse|เลย์|lay'?s/i;

    for (const f of foods) {
      expect(
        forbiddenDisplayBrandRe.test(f.name_th),
        `Brand still in name_th of ${f.id}: ${f.name_th}`
      ).toBe(false);
      expect(
        forbiddenDisplayBrandRe.test(f.name_en),
        `Brand still in name_en of ${f.id}: ${f.name_en}`
      ).toBe(false);
    }

    // Descriptive parentheses (size / no-sugar / bowl size) remain intact
    const greenTea500 = foods.find((f) => f.id === 'off_oishi_no_sugar')!;
    expect(greenTea500.name_th).toContain('(500 ml)');
    expect(greenTea500.name_en).toContain('(500 ml)');
    // Hidden brand keywords still match search
    expect(searchThaiFoodDatabase('โออิชิ', []).some((f) => f.id === 'off_oishi_honey_lemon')).toBe(
      true
    );
    expect(searchThaiFoodDatabase('lactasoy', []).some((f) => f.id === 'off_lactasoy_original')).toBe(
      true
    );

    // Online parser strips brands from display names while keeping descriptive parentheses & ODbL attribution
    expect(stripBrandFromFoodName('ชาเขียวน้ำผึ้งมะนาว (โออิชิ)', 'โออิชิ')).toBe(
      'ชาเขียวน้ำผึ้งมะนาว'
    );
    expect(stripBrandFromFoodName('Unsweetened Green Tea (Oishi, 500 ml)', 'Oishi')).toBe(
      'Unsweetened Green Tea (500 ml)'
    );
    expect(stripBrandFromFoodName('Lactasoy Original Soy Milk', ['Lactasoy'])).toBe(
      'Original Soy Milk'
    );

    const parsed = parseOpenFoodFactsHits([
      {
        code: '8851234567890',
        product_name: 'Oishi Green Tea Honey Lemon (380 ml)',
        brands: ['Oishi'],
        serving_size: '380 ml',
        serving_quantity: 380,
        serving_quantity_unit: 'ml',
        nutriments: { 'energy-kcal_serving': 120 },
      },
    ]);
    expect(parsed[0].name).toBe('Green Tea Honey Lemon (380 ml)');
    expect(parsed[0].hiddenKeywords).toContain('oishi');
    expect(parsed[0].source).toBe(OPEN_FOOD_FACTS_ATTRIBUTION.sourceName);

    const saved = buildCachedThaiFoodFromOnline({
      candidate: parsed[0],
      reviewedName: 'Green Tea Honey Lemon (Oishi)',
      reviewedServing: '380 ml',
      caloriesEst: 120,
      proteinG: 0,
      carbsG: 30,
      fatG: 0,
    });
    expect(saved.name_th).toBe('Green Tea Honey Lemon');
    expect(saved.name_en).toBe('Green Tea Honey Lemon');
    expect(saved.keywords).toContain('oishi');

    // Static guard: TrackScreen.tsx never displays cand.brand
    const trackSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/track/TrackScreen.tsx'),
      'utf8'
    );
    expect(trackSrc).not.toContain('cand.brand');
  });
});
