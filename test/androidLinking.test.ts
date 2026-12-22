import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(__dirname, '..');

function walkTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Android Native Autolinking & Startup Crash Guard', () => {
  it('1. autolinks react-native-svg (SvgPackage) and AsyncStorage in android/autolink-config.js', () => {
    const raw = execFileSync(process.execPath, [path.join(rootDir, 'android/autolink-config.js')], {
      cwd: rootDir,
      encoding: 'utf8',
    });
    const parsed = JSON.parse(raw) as {
      dependencies?: Record<
        string,
        {
          platforms?: {
            android?: {
              packageImportPath?: string;
              packageInstance?: string;
            };
          };
        }
      >;
    };

    expect(parsed.dependencies).toBeDefined();
    expect(parsed.dependencies?.['react-native-svg']).toBeDefined();
    expect(parsed.dependencies?.['react-native-svg']?.platforms?.android?.packageImportPath).toContain(
      'com.horcrux.svg.SvgPackage'
    );
    expect(parsed.dependencies?.['react-native-svg']?.platforms?.android?.packageInstance).toContain(
      'SvgPackage'
    );
    expect(parsed.dependencies?.['@react-native-async-storage/async-storage']).toBeDefined();
  }, 15_000);

  it('2. every third-party native package imported in app code is autolinked on Android', () => {
    const raw = execFileSync(process.execPath, [path.join(rootDir, 'android/autolink-config.js')], {
      cwd: rootDir,
      encoding: 'utf8',
    });
    const parsed = JSON.parse(raw) as { dependencies?: Record<string, unknown> };
    const linkedPackages = new Set(Object.keys(parsed.dependencies ?? {}));
    const corePackages = new Set(['react', 'react-native']);

    const files = [
      path.join(rootDir, 'index.ts'),
      path.join(rootDir, 'App.tsx'),
      ...walkTsFiles(path.join(rootDir, 'src')),
    ];

    const missingNative: string[] = [];
    const importRe = /from\s+['"]([^.'"][^'"]*)['"]/g;

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      let match: RegExpExecArray | null;
      while ((match = importRe.exec(content)) !== null) {
        const spec = match[1];
        const pkgName = spec.startsWith('@')
          ? spec.split('/').slice(0, 2).join('/')
          : spec.split('/')[0];
        if (!corePackages.has(pkgName) && !linkedPackages.has(pkgName)) {
          missingNative.push(`${path.relative(rootDir, file)} -> ${pkgName}`);
        }
      }
    }

    expect(missingNative).toEqual([]);
  }, 15_000);

  it('3. all Android VectorDrawable and adaptive icon XML resources are well-formed without NaN/undefined/empty paths', () => {
    const resDirs = [
      'android/app/src/main/res/drawable',
      'android/app/src/main/res/mipmap-anydpi',
      'android/app/src/main/res/mipmap-anydpi-v26',
    ];
    let checked = 0;
    const badFiles: string[] = [];

    for (const relDir of resDirs) {
      const absDir = path.join(rootDir, relDir);
      for (const file of fs.readdirSync(absDir)) {
        if (!file.endsWith('.xml')) continue;
        checked++;
        const content = fs.readFileSync(path.join(absDir, file), 'utf8');
        if (
          content.includes('NaN') ||
          content.includes('undefined') ||
          content.includes('pathData=""')
        ) {
          badFiles.push(`${relDir}/${file}`);
        }
      }
    }

    expect(checked).toBeGreaterThan(60);
    expect(badFiles).toEqual([]);
  });
});
