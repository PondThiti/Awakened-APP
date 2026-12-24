import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  DAILY_CONTENT_CATEGORIES,
  EXPECTED_COUNT_PER_CATEGORY,
  EXPECTED_COUNT_PER_FILE,
  MAX_ARTICLE_TITLE_LENGTH,
  validateCollection,
  validateDailyContentFiles,
} from '../scripts/validate-daily-content.mjs';

const rootDir = path.resolve(__dirname, '..');

describe('Phase 2: 200 Articles & 200 Daily Plans Content Catalog', () => {
  it('validates exactly 200 articles and 200 daily plans with balanced categories, unique IDs/titles, safety, and near-duplicate guards', () => {
    const result = validateDailyContentFiles(rootDir);

    expect(result.articles.errors).toEqual([]);
    expect(result.plans.errors).toEqual([]);
    expect(result.ok).toBe(true);

    expect(result.articles.stats.count).toBe(EXPECTED_COUNT_PER_FILE);
    expect(result.plans.stats.count).toBe(EXPECTED_COUNT_PER_FILE);

    for (const cat of DAILY_CONTENT_CATEGORIES) {
      expect(result.articles.stats.categoryCounts?.[cat]).toBe(EXPECTED_COUNT_PER_CATEGORY);
      expect(result.plans.stats.categoryCounts?.[cat]).toBe(EXPECTED_COUNT_PER_CATEGORY);
    }

    // Tight near-duplicate verification across all 19,900 pairs in both TH and EN
    expect(result.articles.stats.maxEnSim).toBeLessThan(0.45);
    expect(result.articles.stats.maxThSim).toBeLessThan(0.48);
    expect(result.plans.stats.maxEnSim).toBeLessThan(0.45);
    expect(result.plans.stats.maxThSim).toBeLessThan(0.48);
  });

  it('validator catches duplicate titles, overly long titles, unsafe medical/calorie advice, and near-duplicate bodies', () => {
    const badSample = [
      {
        id: 'art_test_01',
        category: 'movement',
        th: {
          title: 'หัวข้อทดสอบยาวเกินหกสิบตัวอักษรแน่นอนเพื่อตรวจสอบว่าตัวตรวจจับทำงานได้ถูกต้องทุกประการ',
          body: 'ลองกินวิตามินเสริมและลดน้ำหนักด้วยวิธีอดอาหารแบบเร่งด่วนเพื่อให้เห็นผลไวที่สุดในหนึ่งสัปดาห์',
        },
        en: {
          title: 'Valid Short Title',
          body: 'Studies show 80% of people lose weight fast with vitamin supplements. Push through pain.',
        },
      },
      {
        id: 'art_test_02',
        category: 'movement',
        th: {
          title: 'หัวข้อซ้ำ',
          body: 'เดินเล่นสบายๆ รอบบ้านในตอนเย็นสักสิบนาทีช่วยให้ร่างกายผ่อนคลายและหายใจได้เต็มปอดมากขึ้น',
        },
        en: {
          title: 'Valid Short Title',
          body: 'Take a calm evening walk around the block for ten minutes. Fresh outdoor air clears your head smoothly.',
        },
      },
      {
        id: 'art_test_03',
        category: 'movement',
        th: {
          title: 'หัวข้อคล้าย',
          body: 'เดินเล่นสบายๆ รอบบ้านในตอนเย็นสักสิบนาทีช่วยให้ร่างกายผ่อนคลายและหายใจได้เต็มปอดมากขึ้น',
        },
        en: {
          title: 'Another Title',
          body: 'Take a calm evening walk around the block for ten minutes. Fresh outdoor air clears your head smoothly.',
        },
      },
    ];

    const check = validateCollection(badSample, 'articles', {
      expectCount: null,
      expectPerCategory: null,
    });
    expect(check.ok).toBe(false);
    expect(check.errors.some((e: string) => e.includes(`exceeds ${MAX_ARTICLE_TITLE_LENGTH} chars`))).toBe(true);
    expect(check.errors.some((e: string) => e.includes('duplicate title'))).toBe(true);
    expect(check.errors.some((e: string) => e.includes('[safety:'))).toBe(true);
    expect(check.errors.some((e: string) => e.includes('near-duplicate'))).toBe(true);
  });
});
