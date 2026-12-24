import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const DAILY_CONTENT_CATEGORIES = [
  'movement',
  'sleep',
  'water',
  'food_habits',
  'focus_study',
  'stress',
  'motivation',
  'rest_recovery',
];

export const EXPECTED_COUNT_PER_FILE = 200;
export const EXPECTED_COUNT_PER_CATEGORY = 25;
export const MAX_ARTICLE_TITLE_LENGTH = 60;
export const MAX_PLAN_TITLE_LENGTH = 60;

// Safety guardrails: general wellbeing only (no medical/supplement/calorie/weight-loss/fasting/push-through-pain/invented stats)
const FORBIDDEN_SAFETY_PATTERNS = [
  // Medical / diagnosis / medicine / supplements
  { label: 'medical/diagnosis', re: /\b(diagnos\w*|prescrib\w*|cure[sd]?|medication|pharmaceutic\w*|clinical trial|insomnia disorder|depression|anxiety disorder)\b/i },
  { label: 'supplement', re: /\b(supplement\w*|vitamin\w*|melatonin|magnesium|creatine|protein powder|electrolyte pill|capsule|tablet|dosage)\b/i },
  { label: 'calorie/weight-loss', re: /\b(calori\w*|kcal|weight[\s-]?loss|lose weight|burn fat|fat[\s-]?burn\w*|slim down|diet pill|keto|low[\s-]?carb)\b/i },
  { label: 'fasting', re: /\b(intermittent fasting|fasting|skip dinner|skip breakfast|starv\w*)\b/i },
  { label: 'push-through-pain', re: /\b(no pain no gain|push through pain|ignore pain|work through pain|train through pain)\b/i },
  { label: 'invented-study/stat', re: /\b(studies show|research shows|research proves|scientists found|according to a study|proven by science|\d+\s?%)\b/i },
  // Thai equivalents
  { label: 'th-medical', re: /(วินิจฉัยโรค|รักษาโรค|กินยา|รับประทานยา|ทานยา|จ่ายยา|โรคซึมเศร้า|โรควิตกกังวล|โรคนอนไม่หลับ)/ },
  { label: 'th-supplement', re: /(อาหารเสริม|วิตามิน|เมลาโทนิน|แมกนีเซียม|ครีเอทีน|เวย์โปรตีน|คอลลาเจน|ยาเม็ด)/ },
  { label: 'th-calorie/weight', re: /(แคลอรี|แคลอรี่|ลดน้ำหนัก|ลดความอ้วน|เผาผลาญไขมัน|ลดพุง|หุ่นผอม|ควบคุมน้ำหนัก)/ },
  { label: 'th-fasting', re: /(อดอาหาร|ทำ\s*IF|งดมื้อเย็น|งดมื้อเช้า|ข้ามมื้ออาหาร)/ },
  { label: 'th-push-pain', re: /(ฝืนเจ็บ|ทนเจ็บ|เจ็บแล้วค่อยหยุด|ยิ่งเจ็บยิ่งดี)/ },
  { label: 'th-invented-study/stat', re: /(งานวิจัยพบ|ผลการศึกษาพบ|นักวิทยาศาสตร์พบ|วิจัยชี้ว่า|เปอร์เซ็นต์|%)/ },
];

const EN_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'on', 'for', 'with', 'your', 'you',
  'it', 'is', 'are', 'be', 'that', 'this', 'can', 'by', 'from', 'as', 'at', 'into',
  'about', 'before', 'after', 'during', 'minute', 'minutes', 'min', 'mins', 'today',
  'help', 'helps', 'make', 'makes', 'keep', 'keeps', 'take', 'try', 'one', 'two', 'three',
]);

function normalizeText(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[.,!?;:"'()\[\]{}\-–—/\\|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function enWordShingles(text) {
  const words = normalizeText(text)
    .split(' ')
    .filter((w) => w.length >= 3 && !EN_STOPWORDS.has(w));
  const set = new Set();
  for (const w of words) set.add(w);
  for (let i = 0; i < words.length - 1; i++) {
    set.add(`${words[i]}_${words[i + 1]}`);
  }
  return set;
}

function thCharNgrams(text, n = 4) {
  const compact = normalizeText(text).replace(/\s+/g, '');
  const set = new Set();
  if (compact.length < n) {
    if (compact.length > 0) set.add(compact);
    return set;
  }
  for (let i = 0; i <= compact.length - n; i++) {
    set.add(compact.slice(i, i + n));
  }
  return set;
}

function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  const [smaller, larger] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  for (const item of smaller) {
    if (larger.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function countEnglishSentences(body) {
  const cleaned = String(body ?? '').trim();
  if (!cleaned) return 0;
  const parts = cleaned
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length;
}

function checkSafety(id, text, field, errors) {
  for (const rule of FORBIDDEN_SAFETY_PATTERNS) {
    if (rule.re.test(text)) {
      errors.push(`[safety:${rule.label}] ${id}.${field} matched forbidden pattern: ${text.slice(0, 80)}`);
    }
  }
}

export function validateCollection(items, kind, options = {}) {
  const errors = [];
  const warnings = [];
  const expectCount =
    options.expectCount === undefined ? EXPECTED_COUNT_PER_FILE : options.expectCount;
  const expectPerCategory =
    options.expectPerCategory === undefined
      ? EXPECTED_COUNT_PER_CATEGORY
      : options.expectPerCategory;
  const enDupThreshold = options.enDupThreshold ?? 0.45;
  const thDupThreshold = options.thDupThreshold ?? 0.48;

  if (!Array.isArray(items)) {
    return { ok: false, errors: [`${kind}: items must be an array`], warnings, stats: {} };
  }

  if (expectCount !== null && items.length !== expectCount) {
    errors.push(`${kind}: expected exactly ${expectCount} items, got ${items.length}`);
  }

  const categoryCounts = Object.fromEntries(DAILY_CONTENT_CATEGORIES.map((c) => [c, 0]));
  const seenIds = new Set();
  const seenThTitles = new Set();
  const seenEnTitles = new Set();

  const enFingerprints = [];
  const thFingerprints = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const tag = item?.id ?? `${kind}[${idx}]`;

    if (!item || typeof item !== 'object') {
      errors.push(`${tag}: item must be an object`);
      continue;
    }

    // ID check
    if (typeof item.id !== 'string' || item.id.trim().length < 4) {
      errors.push(`${tag}: missing or invalid id`);
    } else if (seenIds.has(item.id)) {
      errors.push(`${tag}: duplicate id "${item.id}"`);
    } else {
      seenIds.add(item.id);
    }

    // Category check
    if (!DAILY_CONTENT_CATEGORIES.includes(item.category)) {
      errors.push(`${tag}: invalid category "${item.category}"`);
    } else {
      categoryCounts[item.category]++;
    }

    // Locale objects
    for (const lang of ['th', 'en']) {
      const loc = item[lang];
      if (!loc || typeof loc !== 'object') {
        errors.push(`${tag}: missing "${lang}" object`);
        continue;
      }

      const title = typeof loc.title === 'string' ? loc.title.trim() : '';
      if (!title) {
        errors.push(`${tag}.${lang}.title: empty title`);
      } else {
        const maxLen = kind === 'articles' ? MAX_ARTICLE_TITLE_LENGTH : MAX_PLAN_TITLE_LENGTH;
        if (title.length > maxLen) {
          errors.push(`${tag}.${lang}.title: exceeds ${maxLen} chars (${title.length}): "${title}"`);
        }
        const normTitle = normalizeText(title);
        const titleSet = lang === 'th' ? seenThTitles : seenEnTitles;
        if (titleSet.has(normTitle)) {
          errors.push(`${tag}.${lang}.title: duplicate title "${title}"`);
        } else {
          titleSet.add(normTitle);
        }
        checkSafety(tag, title, `${lang}.title`, errors);
      }

      if (kind === 'articles') {
        const body = typeof loc.body === 'string' ? loc.body.trim() : '';
        if (!body) {
          errors.push(`${tag}.${lang}.body: empty body`);
        } else {
          if (lang === 'en') {
            const sentCount = countEnglishSentences(body);
            if (sentCount < 2 || sentCount > 3) {
              errors.push(`${tag}.en.body: expected 2-3 sentences, got ${sentCount}`);
            }
          } else {
            // Thai body should be substantial (at least ~55 chars, max ~360 chars)
            if (body.length < 50) {
              errors.push(`${tag}.th.body: too short (${body.length} chars)`);
            }
          }
          checkSafety(tag, body, `${lang}.body`, errors);
        }
      } else {
        if (!Array.isArray(loc.steps) || loc.steps.length !== 3) {
          errors.push(`${tag}.${lang}.steps: expected exactly 3 steps`);
        } else {
          loc.steps.forEach((step, sIdx) => {
            const trimmed = typeof step === 'string' ? step.trim() : '';
            if (!trimmed) {
              errors.push(`${tag}.${lang}.steps[${sIdx}]: empty step`);
            } else {
              checkSafety(tag, trimmed, `${lang}.steps[${sIdx}]`, errors);
            }
          });
        }
      }
    }

    const enContent =
      kind === 'articles'
        ? String(item.en?.body ?? '')
        : Array.isArray(item.en?.steps)
        ? item.en.steps.join(' ')
        : '';
    const thContent =
      kind === 'articles'
        ? String(item.th?.body ?? '')
        : Array.isArray(item.th?.steps)
        ? item.th.steps.join(' ')
        : '';

    enFingerprints.push({ id: tag, set: enWordShingles(enContent) });
    thFingerprints.push({ id: tag, set: thCharNgrams(thContent, 4) });
  }

  // Category balance check
  if (expectPerCategory !== null) {
    for (const cat of DAILY_CONTENT_CATEGORIES) {
      if (categoryCounts[cat] !== expectPerCategory) {
        errors.push(`${kind}: category "${cat}" has ${categoryCounts[cat]} items, expected ${expectPerCategory}`);
      }
    }
  }

  // Pairwise near-duplicate check on bodies / steps
  let maxEnSim = 0;
  let maxThSim = 0;
  for (let i = 0; i < enFingerprints.length; i++) {
    for (let j = i + 1; j < enFingerprints.length; j++) {
      const enSim = jaccardSimilarity(enFingerprints[i].set, enFingerprints[j].set);
      if (enSim > maxEnSim) maxEnSim = enSim;
      if (enSim >= enDupThreshold) {
        errors.push(
          `${kind}: near-duplicate EN content (${enSim.toFixed(2)}) between ${enFingerprints[i].id} and ${enFingerprints[j].id}`
        );
      }

      const thSim = jaccardSimilarity(thFingerprints[i].set, thFingerprints[j].set);
      if (thSim > maxThSim) maxThSim = thSim;
      if (thSim >= thDupThreshold) {
        errors.push(
          `${kind}: near-duplicate TH content (${thSim.toFixed(2)}) between ${thFingerprints[i].id} and ${thFingerprints[j].id}`
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      count: items.length,
      categoryCounts,
      maxEnSim: Number(maxEnSim.toFixed(3)),
      maxThSim: Number(maxThSim.toFixed(3)),
    },
  };
}

export function validateDailyContentFiles(rootDir = ROOT_DIR) {
  const articlesPath = path.join(rootDir, 'assets/config/articles.json');
  const plansPath = path.join(rootDir, 'assets/config/daily_plans.json');

  const articlesJson = JSON.parse(fs.readFileSync(articlesPath, 'utf8'));
  const plansJson = JSON.parse(fs.readFileSync(plansPath, 'utf8'));

  const articlesResult = validateCollection(articlesJson.items, 'articles');
  const plansResult = validateCollection(plansJson.items, 'daily_plans');

  return {
    ok: articlesResult.ok && plansResult.ok,
    articles: articlesResult,
    plans: plansResult,
  };
}

// CLI entry point
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const result = validateDailyContentFiles();
  console.log('Articles stats:', JSON.stringify(result.articles.stats));
  console.log('Daily plans stats:', JSON.stringify(result.plans.stats));
  if (!result.ok) {
    for (const err of [...result.articles.errors, ...result.plans.errors]) {
      console.error('ERROR:', err);
    }
    process.exit(1);
  }
  console.log('OK: 200 articles and 200 daily plans passed all validation checks.');
}
