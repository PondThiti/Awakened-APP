import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { TRANSLATIONS, fmt, t } from '../src/l10n/translations';

function flattenLeaves(obj: Record<string, unknown>, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      out.set(full, v);
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [ck, cv] of flattenLeaves(v as Record<string, unknown>, full)) {
        out.set(ck, cv);
      }
    }
  }
  return out;
}

function extractTsPlaceholders(str: string): string[] {
  const matches = str.match(/\{(\w+)\}/g) ?? [];
  return [...new Set(matches)].sort();
}

function parseAndroidStringsXml(xmlContent: string): Map<string, string> {
  const map = new Map<string, string>();
  const re = /<string\s+name="([^"]+)"[^>]*>([\s\S]*?)<\/string>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xmlContent)) !== null) {
    map.set(m[1], m[2]);
  }
  return map;
}

function extractPrintfPlaceholders(str: string): string[] {
  const matches = str.match(/%\d+\$[sd]/g) ?? [];
  return [...new Set(matches)].sort();
}

function collectFiles(dir: string, extRe: RegExp): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, extRe));
    } else if (extRe.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('Phase 1 Localization Integrity (TH / EN)', () => {
  const rootDir = path.resolve(__dirname, '..');

  it('1. TypeScript TRANSLATIONS.th and TRANSLATIONS.en have identical keys, non-empty strings, and matching placeholders', () => {
    const thLeaves = flattenLeaves(TRANSLATIONS.th as unknown as Record<string, unknown>);
    const enLeaves = flattenLeaves(TRANSLATIONS.en as unknown as Record<string, unknown>);

    const thKeys = [...thLeaves.keys()].sort();
    const enKeys = [...enLeaves.keys()].sort();

    expect(thKeys.length).toBeGreaterThan(250);
    expect(thKeys).toEqual(enKeys);

    const emptyViolations: string[] = [];
    const placeholderViolations: string[] = [];

    for (const key of thKeys) {
      const thVal = thLeaves.get(key) ?? '';
      const enVal = enLeaves.get(key) ?? '';
      if (thVal.trim().length === 0) emptyViolations.push(`th.${key}`);
      if (enVal.trim().length === 0) emptyViolations.push(`en.${key}`);

      const thPh = extractTsPlaceholders(thVal);
      const enPh = extractTsPlaceholders(enVal);
      if (thPh.join(',') !== enPh.join(',')) {
        placeholderViolations.push(`${key}: th=[${thPh.join(',')}] vs en=[${enPh.join(',')}]`);
      }
    }

    expect(emptyViolations).toEqual([]);
    expect(placeholderViolations).toEqual([]);
  });

  it('2. fmt() substitutes named placeholders cleanly and t() returns matching dictionaries', () => {
    expect(fmt('Hello {name}, +{xp} XP', { name: 'Inky', xp: 25 })).toBe('Hello Inky, +25 XP');
    expect(fmt('Keep {missing}', {})).toBe('Keep {missing}');
    expect(t('th').common.cancel).toBe('ยกเลิก');
    expect(t('en').common.cancel).toBe('Cancel');
  });

  it('3. Zero leftover inline isTh/lang UI text ternaries in src/', () => {
    const srcFiles = collectFiles(path.join(rootDir, 'src'), /\.tsx?$/);
    const ternaryRe = /\b(?:isTh|lang\s*===\s*'th'|language\s*===\s*'th')\s*\?(?!:)/;
    const allowedRe =
      /(?:\.(?:title_th|name_th|label_th|perk_th|game_th|real_th|titleTh|captionTh|labelTh)\b|'en'\s*:\s*'th'|'th'\s*:\s*'en'|WEEKDAY_LABELS_TH|year\s*\+\s*543)/;

    const violations: string[] = [];
    for (const file of srcFiles) {
      const rel = path.relative(rootDir, file).replace(/\\/g, '/');
      if (rel === 'src/l10n/translations.ts') continue;
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
        if (ternaryRe.test(line) && !allowedRe.test(line)) {
          violations.push(`${rel}:${idx + 1}: ${trimmed}`);
        }
      });
    }

    expect(
      violations,
      `Found leftover inline TH/EN UI ternaries:\n${violations.join('\n')}`
    ).toEqual([]);
  });

  it('4. Android values/awakened_strings.xml and values-th/awakened_strings.xml have 100% key and placeholder parity', () => {
    const enXmlPath = path.join(rootDir, 'android/app/src/main/res/values/awakened_strings.xml');
    const thXmlPath = path.join(rootDir, 'android/app/src/main/res/values-th/awakened_strings.xml');

    const enMap = parseAndroidStringsXml(fs.readFileSync(enXmlPath, 'utf8'));
    const thMap = parseAndroidStringsXml(fs.readFileSync(thXmlPath, 'utf8'));

    const enKeys = [...enMap.keys()].sort();
    const thKeys = [...thMap.keys()].sort();

    expect(enKeys.length).toBeGreaterThan(40);
    expect(thKeys).toEqual(enKeys);

    const placeholderMismatches: string[] = [];
    for (const key of enKeys) {
      expect((enMap.get(key) ?? '').trim().length, `Empty EN XML key: ${key}`).toBeGreaterThan(0);
      expect((thMap.get(key) ?? '').trim().length, `Empty TH XML key: ${key}`).toBeGreaterThan(0);

      const enPh = extractPrintfPlaceholders(enMap.get(key) ?? '');
      const thPh = extractPrintfPlaceholders(thMap.get(key) ?? '');
      if (enPh.join(',') !== thPh.join(',')) {
        placeholderMismatches.push(`${key}: en=[${enPh.join(',')}] vs th=[${thPh.join(',')}]`);
      }
    }
    expect(placeholderMismatches).toEqual([]);
  });

  it('5. Zero hardcoded Thai strings in Android Kotlin source files', () => {
    const ktFiles = collectFiles(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg'),
      /\.kt$/
    );
    expect(ktFiles.length).toBeGreaterThan(5);

    const violations: string[] = [];
    for (const file of ktFiles) {
      const rel = path.relative(rootDir, file).replace(/\\/g, '/');
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        const code = line.replace(/\/\/.*$/, '').trim();
        if (code.startsWith('*') || code.startsWith('/*')) return;
        if (/[\u0E00-\u0E7F]/.test(code)) {
          violations.push(`${rel}:${idx + 1}: ${code}`);
        }
      });
    }
    expect(
      violations,
      `Hardcoded Thai text found in Kotlin:\n${violations.join('\n')}`
    ).toEqual([]);
  });

  it('6. Thai spelling consistency across translations.ts and values-th/awakened_strings.xml', () => {
    const filesToCheck = [
      'src/l10n/translations.ts',
      'android/app/src/main/res/values-th/awakened_strings.xml',
      'assets/config/achievements.json',
      'assets/config/quests.json',
      'assets/config/xp_config.json',
    ];
    const forbiddenSpellings: Array<{ name: string; re: RegExp }> = [
      { name: 'แคลอรี่ -> แคลอรี', re: /แคลอรี่/ },
      { name: 'ไดอารี่ -> ไดอารี', re: /ไดอารี่/ },
      { name: 'เช็ค -> เช็ก', re: /เช็ค/ },
      { name: 'ล็อค -> ล็อก', re: /ล็อค/ },
      { name: 'อัพ -> อัป', re: /อัพ/ },
      { name: 'ซิทอัพ -> ซิตอัป', re: /ซิทอัพ/ },
      { name: 'สควอท -> สควอต', re: /สควอท/ },
      { name: 'โควต้า -> โควตา', re: /โควต้า/ },
      { name: 'เควส without ต์ -> เควสต์', re: /เควส(?!ต์)/ },
    ];

    const violations: string[] = [];
    for (const rel of filesToCheck) {
      const lines = fs.readFileSync(path.join(rootDir, rel), 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        for (const rule of forbiddenSpellings) {
          if (rule.re.test(line)) {
            violations.push(`${rel}:${idx + 1} [${rule.name}] -> ${line.trim()}`);
          }
        }
      });
    }
    expect(violations).toEqual([]);
  });
});
