import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../src/app/appVersion';
import {
  AUTO_UPDATE_CHECK_INTERVAL_MS,
  checkForGitHubUpdate,
  classifyApkVariant,
  compareSemver,
  formatBytesMB,
  formatConciseChangelog,
  isAllowedGitHubDownloadUrl,
  isUpdateAvailable,
  parseSemver,
  parseSha256Sums,
  resolveApkSigningCompatibility,
  selectPreferredApkOption,
  selectReleaseAssets,
  shouldAutoCheckUpdate,
} from '../src/services/appUpdater';
import { validateAndNormalizeBackupJson } from '../src/core/utils/backupSecurity';
import { migrateAwakenedDatabaseState } from '../src/data/migrations';
import { UserProfile } from '../src/core/engine/types';

const rootDir = path.resolve(__dirname, '..');
const VALID_SHA = 'a'.repeat(64);
const VALID_SHA_UPPER = 'ABCDEF0123456789'.repeat(4);

function makeResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {}
): Response {
  const hdrs = new Headers(headers);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: hdrs,
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  } as unknown as Response;
}

describe('Phase 8: GitHub Releases In-App Updater & Release Signing', () => {
  it('1. parses and compares SemVer versions accurately', () => {
    expect(parseSemver('v0.11.0')).toEqual({ major: 0, minor: 11, patch: 0, prerelease: null });
    expect(parseSemver('0.11.1-beta.1')).toEqual({
      major: 0,
      minor: 11,
      patch: 1,
      prerelease: 'beta.1',
    });
    expect(parseSemver('invalid')).toBeNull();

    expect(compareSemver('0.11.0', '0.11.1')).toBe(-1);
    expect(compareSemver('0.12.0', '0.11.9')).toBe(1);
    expect(compareSemver('v0.11.0', '0.11.0')).toBe(0);
    expect(compareSemver('0.11.0', '0.11.0-rc.1')).toBe(1);

    expect(isUpdateAvailable('0.11.0', 'v0.11.1')).toBe(true);
    expect(isUpdateAvailable('0.11.0', 'v0.11.0')).toBe(false);
    expect(isUpdateAvailable('0.11.0', 'v0.10.9')).toBe(false);
  });

  it('2. throttles automatic checks to at most once every 24 hours and respects disable switch', () => {
    const now = 1_750_000_000_000;
    expect(shouldAutoCheckUpdate(false, null, now)).toBe(false);
    expect(shouldAutoCheckUpdate(false, 0, now)).toBe(false);
    expect(shouldAutoCheckUpdate(true, null, now)).toBe(true);
    expect(shouldAutoCheckUpdate(true, now - AUTO_UPDATE_CHECK_INTERVAL_MS + 1000, now)).toBe(false);
    expect(shouldAutoCheckUpdate(true, now - AUTO_UPDATE_CHECK_INTERVAL_MS, now)).toBe(true);
  });

  it('3. parses SHA256SUMS.txt across GNU, binary, PowerShell, and BSD formats', () => {
    const content = [
      '# Awakened Release Checksums',
      `${VALID_SHA}  Awakened-v0.11.1-android.apk`,
      `${VALID_SHA_UPPER} *./Awakened-v0.12.0-android.apk`,
      `SHA256 (Awakened-v0.13.0-android.apk) = ${VALID_SHA}`,
      `short1234  Awakened-bad.apk`,
    ].join('\n');

    expect(parseSha256Sums(content, 'Awakened-v0.11.1-android.apk')).toBe(VALID_SHA);
    expect(parseSha256Sums(content, 'Awakened-v0.12.0-android.apk')).toBe(
      VALID_SHA_UPPER.toLowerCase()
    );
    expect(parseSha256Sums(content, 'Awakened-v0.13.0-android.apk')).toBe(VALID_SHA);
    expect(parseSha256Sums(content, 'Awakened-bad.apk')).toBeNull();
    expect(parseSha256Sums(content, 'Missing.apk')).toBeNull();
  });

  it('4. enforces strict HTTPS GitHub host allowlist on all download URLs', () => {
    expect(
      isAllowedGitHubDownloadUrl(
        'https://github.com/PondThiti/Awakened-APP/releases/download/v0.11.1/Awakened-v0.11.1-android.apk'
      )
    ).toBe(true);
    expect(
      isAllowedGitHubDownloadUrl(
        'https://objects.githubusercontent.com/github-production-release-asset-123/file.apk'
      )
    ).toBe(true);
    expect(
      isAllowedGitHubDownloadUrl('http://github.com/PondThiti/Awakened-APP/releases/latest')
    ).toBe(false);
    expect(isAllowedGitHubDownloadUrl('https://evil.example.com/Awakened.apk')).toBe(false);
    expect(isAllowedGitHubDownloadUrl('https://github.com.evil.example/Awakened.apk')).toBe(false);
    expect(isAllowedGitHubDownloadUrl('https://github.com@evil.example/Awakened.apk')).toBe(false);
    expect(isAllowedGitHubDownloadUrl('https://github.com:8443/Awakened.apk')).toBe(false);
    expect(isAllowedGitHubDownloadUrl('https://github.com:443/PondThiti/Awakened-APP/releases')).toBe(
      true
    );

    // Must work even under React Native's built-in URL polyfill where `.protocol`/`.hostname` throw
    const origUrl = globalThis.URL;
    try {
      (globalThis as { URL?: unknown }).URL = class ThrowingRnUrl {
        get protocol(): string {
          throw new Error('URL.protocol is not implemented');
        }
        get hostname(): string {
          throw new Error('URL.hostname is not implemented');
        }
      };
      expect(
        isAllowedGitHubDownloadUrl(
          'https://release-assets.githubusercontent.com/github-production-release-asset/Awakened.apk'
        )
      ).toBe(true);
    } finally {
      (globalThis as { URL?: unknown }).URL = origUrl;
    }
  });

  it('5. checks latest release, verifies SHA256SUMS.txt, and handles offline / rate limit / missing checksum', async () => {
    // Case A: Newer release with valid SHA256SUMS.txt -> canDirectInstall = true
    const okFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/releases/latest')) {
        return makeResponse(200, {
          tag_name: 'v0.11.1',
          name: 'Awakened v0.11.1',
          body: '## Highlights\n- **Fixed** timer precision\n- Improved companion widgets',
          draft: false,
          prerelease: false,
          html_url: 'https://github.com/PondThiti/Awakened-APP/releases/tag/v0.11.1',
          assets: [
            {
              name: 'Awakened-v0.11.1-android.apk',
              size: 52 * 1024 * 1024,
              browser_download_url:
                'https://github.com/PondThiti/Awakened-APP/releases/download/v0.11.1/Awakened-v0.11.1-android.apk',
            },
            {
              name: 'SHA256SUMS.txt',
              size: 120,
              browser_download_url:
                'https://github.com/PondThiti/Awakened-APP/releases/download/v0.11.1/SHA256SUMS.txt',
            },
          ],
        });
      }
      return makeResponse(200, `${VALID_SHA}  Awakened-v0.11.1-android.apk\n`);
    };

    const resOk = await checkForGitHubUpdate('0.11.0', { fetchImpl: okFetch });
    expect(resOk.status).toBe('update_available');
    if (resOk.status === 'update_available') {
      expect(resOk.release.version).toBe('0.11.1');
      expect(resOk.release.canDirectInstall).toBe(true);
      expect(resOk.release.expectedSha256).toBe(VALID_SHA);
      expect(resOk.release.changelog).toContain('Fixed timer precision');
    }

    // Case B: Missing SHA256SUMS.txt -> blocks direct install
    const noSumFetch: typeof fetch = async () =>
      makeResponse(200, {
        tag_name: 'v0.11.2',
        body: 'Bug fixes',
        draft: false,
        prerelease: false,
        assets: [
          {
            name: 'Awakened-v0.11.2-android.apk',
            size: 50_000_000,
            browser_download_url:
              'https://github.com/PondThiti/Awakened-APP/releases/download/v0.11.2/Awakened-v0.11.2-android.apk',
          },
        ],
      });
    const resNoSum = await checkForGitHubUpdate('0.11.0', { fetchImpl: noSumFetch });
    expect(resNoSum.status).toBe('update_available');
    if (resNoSum.status === 'update_available') {
      expect(resNoSum.release.canDirectInstall).toBe(false);
      expect(resNoSum.release.checksumMissingReason).toBe('no_checksum_file');
    }

    // Case C: Offline network throw
    const offlineFetch: typeof fetch = async () => {
      throw new Error('Network request failed');
    };
    expect(await checkForGitHubUpdate('0.11.0', { fetchImpl: offlineFetch })).toEqual({
      status: 'offline',
    });

    // Case D: GitHub API rate limit (403 with X-RateLimit-Remaining: 0)
    const rateLimitFetch: typeof fetch = async () =>
      makeResponse(403, { message: 'API rate limit exceeded' }, {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': '1800000000',
      });
    expect(await checkForGitHubUpdate('0.11.0', { fetchImpl: rateLimitFetch })).toEqual({
      status: 'rate_limited',
      resetAtMs: 1_800_000_000_000,
    });

    // Case E: Already on latest
    const sameFetch: typeof fetch = async () =>
      makeResponse(200, { tag_name: 'v0.11.0', draft: false, prerelease: false, assets: [] });
    expect(await checkForGitHubUpdate('0.11.0', { fetchImpl: sameFetch })).toEqual({
      status: 'up_to_date',
      currentVersion: '0.11.0',
      latestVersion: '0.11.0',
    });

    expect(formatBytesMB(52 * 1024 * 1024)).toBe('52.0 MB');
    expect(formatConciseChangelog('Line1\nLine2\nLine3', 2)).toBe('Line1\nLine2\n…');
  });

  it('6. verifies release signing never falls back to debug.keystore, secrets are gitignored, and zero GitHub tokens exist in app code', () => {
    const buildGradle = fs.readFileSync(path.join(rootDir, 'android/app/build.gradle'), 'utf8');
    const buildTypesIdx = buildGradle.indexOf('buildTypes');
    expect(buildTypesIdx).toBeGreaterThan(-1);
    const buildTypesSection = buildGradle.slice(buildTypesIdx);
    expect(buildTypesSection).toMatch(/release\s*\{[^}]*signingConfig\s+signingConfigs\.release/);
    expect(buildTypesSection).not.toMatch(/release\s*\{[^}]*signingConfig\s+signingConfigs\.debug/);
    expect(buildGradle).toContain('hasValidReleaseSigning');

    const gitignore = fs.readFileSync(path.join(rootDir, '.gitignore'), 'utf8');
    expect(gitignore).toContain('*.jks');
    expect(gitignore).toContain('*.lineage');
    expect(gitignore).toContain('android/keystore/');
    expect(gitignore).toContain('android/keystore.properties');

    const buildScript = fs.readFileSync(path.join(rootDir, 'build-apk.ps1'), 'utf8');
    expect(buildScript).toContain('--set-installed-data true');
    expect(buildScript).toContain('--set-rollback false');
    expect(buildScript).toContain('--rotation-min-sdk-version 28');
    expect(buildScript).toContain('--min-sdk-version 28');

    const manifest = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/AndroidManifest.xml'),
      'utf8'
    );
    expect(manifest).toContain('android.permission.REQUEST_INSTALL_PACKAGES');
    expect(manifest).toContain('AwakenedUpdateFileProvider');
    expect(manifest).toContain('@xml/awakened_update_paths');

    const updaterFiles = [
      'src/services/appUpdater.ts',
      'src/features/settings/AppUpdateModal.tsx',
      'android/app/src/main/java/com/awakened/liferpg/AwakenedAppUpdater.kt',
    ];
    for (const rel of updaterFiles) {
      const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      expect(src).not.toMatch(/\b(ghp_|gho_|github_pat_)/);
      expect(src).not.toMatch(/Authorization['"]?\s*[:=]/i);
    }
  });

  it('7. keeps release version consistent across package.json, package-lock.json, app.json, build.gradle, build-apk.ps1, README, and APP_VERSION', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
      version: string;
    };
    const pkgLock = JSON.parse(fs.readFileSync(path.join(rootDir, 'package-lock.json'), 'utf8')) as {
      version: string;
      packages?: { ''?: { version?: string } };
    };
    const appJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'app.json'), 'utf8')) as {
      expo: { version: string };
    };
    const buildGradle = fs.readFileSync(path.join(rootDir, 'android/app/build.gradle'), 'utf8');
    const buildScript = fs.readFileSync(path.join(rootDir, 'build-apk.ps1'), 'utf8');
    const readme = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf8');

    const versionNameMatch = /versionName\s+"([^"]+)"/.exec(buildGradle);
    const versionCodeMatch = /versionCode\s+(\d+)/.exec(buildGradle);
    const scriptVersionMatch = /\$appVersion\s*=\s*"([^"]+)"/.exec(buildScript);

    expect(parseSemver(pkg.version)).not.toBeNull();
    expect(APP_VERSION).toBe(pkg.version);
    expect(pkgLock.version).toBe(pkg.version);
    expect(pkgLock.packages?.['']?.version).toBe(pkg.version);
    expect(appJson.expo.version).toBe(pkg.version);
    expect(versionNameMatch?.[1]).toBe(pkg.version);
    expect(Number(versionCodeMatch?.[1])).toBeGreaterThanOrEqual(13);
    expect(scriptVersionMatch?.[1]).toBe(pkg.version);
    expect(readme).toContain(`version-${pkg.version}-`);
  });

  it('8. classifies and selects primary Debug vs Release-Key APK variants with per-variant SHA-256 verification', async () => {
    const DEBUG_SHA = '1'.repeat(64);
    const RELEASE_SHA = '2'.repeat(64);
    const dualNames = ['Awakened-v0.11.1-android-debug.apk', 'Awakened-v0.11.1-release-key.apk'];

    expect(classifyApkVariant('Awakened-v0.11.1-android-debug.apk', dualNames)).toBe('debug');
    expect(classifyApkVariant('Awakened-v0.11.1-release-key.apk', dualNames)).toBe('release');
    expect(
      classifyApkVariant('Awakened-v0.11.1-android.apk', [
        'Awakened-v0.11.1-android.apk',
        'Awakened-v0.11.1-debug-compat.apk',
      ])
    ).toBe('release');
    expect(classifyApkVariant('Awakened-v0.11.1-android.apk', ['Awakened-v0.11.1-android.apk'])).toBe(
      'standard'
    );

    expect(resolveApkSigningCompatibility('debug', 'debug')).toBe('compatible');
    expect(resolveApkSigningCompatibility('release', 'debug')).toBe('mismatch');
    expect(resolveApkSigningCompatibility('release', 'release')).toBe('compatible');
    expect(resolveApkSigningCompatibility('debug', 'release')).toBe('mismatch');
    expect(resolveApkSigningCompatibility('debug', 'unknown')).toBe('unknown');

    const dualAssets = [
      {
        name: 'Awakened-v0.11.1-release-key.apk',
        size: 52_249_162,
        browser_download_url:
          'https://github.com/PondThiti/Awakened-APP/releases/download/v0.11.1/Awakened-v0.11.1-release-key.apk',
      },
      {
        name: 'Awakened-v0.11.1-android-debug.apk',
        size: 52_277_834,
        browser_download_url:
          'https://github.com/PondThiti/Awakened-APP/releases/download/v0.11.1/Awakened-v0.11.1-android-debug.apk',
      },
      {
        name: 'SHA256SUMS.txt',
        size: 196,
        browser_download_url:
          'https://github.com/PondThiti/Awakened-APP/releases/download/v0.11.1/SHA256SUMS.txt',
      },
    ];

    // Primary asset is Awakened-v0.11.1-android-debug.apk (matches awakened + android)
    const defaultPick = selectReleaseAssets(dualAssets);
    expect(defaultPick.apkAsset?.name).toBe('Awakened-v0.11.1-android-debug.apk');
    expect(defaultPick.primaryApkName).toBe('Awakened-v0.11.1-android-debug.apk');
    expect(defaultPick.apkAssets.map((a) => a.name)).toEqual([
      'Awakened-v0.11.1-android-debug.apk',
      'Awakened-v0.11.1-release-key.apk',
    ]);

    const dualFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/releases/latest')) {
        return makeResponse(200, {
          tag_name: 'v0.11.1',
          name: 'Awakened v0.11.1',
          body: 'Dual APK release',
          draft: false,
          prerelease: false,
          html_url: 'https://github.com/PondThiti/Awakened-APP/releases/tag/v0.11.1',
          assets: dualAssets,
        });
      }
      return makeResponse(
        200,
        `${DEBUG_SHA}  Awakened-v0.11.1-android-debug.apk\n${RELEASE_SHA}  Awakened-v0.11.1-release-key.apk\n`
      );
    };

    // Update available: auto + unknown picks primary Debug
    const resDefault = await checkForGitHubUpdate('0.11.0', { fetchImpl: dualFetch });
    expect(resDefault.status).toBe('update_available');
    if (resDefault.status === 'update_available') {
      expect(resDefault.release.apkName).toBe('Awakened-v0.11.1-android-debug.apk');
      expect(resDefault.release.expectedSha256).toBe(DEBUG_SHA);
      expect(resDefault.release.selectedVariant).toBe('debug');
      expect(resDefault.release.apkVariants).toHaveLength(2);
      expect(resDefault.release.apkVariants[0].expectedSha256).toBe(DEBUG_SHA);
      expect(resDefault.release.apkVariants[1].expectedSha256).toBe(RELEASE_SHA);

      // Legacy preferredVariant ('debug' | 'release') is ignored — selection ALWAYS follows installedSigning
      expect(
        selectPreferredApkOption(resDefault.release.apkVariants, 'release', 'debug')?.name
      ).toBe('Awakened-v0.11.1-android-debug.apk');
      expect(
        selectPreferredApkOption(resDefault.release.apkVariants, 'debug', 'release')?.name
      ).toBe('Awakened-v0.11.1-release-key.apk');
      expect(
        selectPreferredApkOption(resDefault.release.apkVariants, 'auto', 'release')?.name
      ).toBe('Awakened-v0.11.1-release-key.apk');
      expect(
        selectPreferredApkOption(resDefault.release.apkVariants, 'auto', 'debug')?.name
      ).toBe('Awakened-v0.11.1-android-debug.apk');
    }

    // Even if a legacy caller passes preferredVariant: 'debug', installedSigning = 'release' wins
    const resReleaseAuto = await checkForGitHubUpdate('0.11.0', {
      fetchImpl: dualFetch,
      preferredVariant: 'debug',
      installedSigning: 'release',
    });
    expect(resReleaseAuto.status).toBe('update_available');
    if (resReleaseAuto.status === 'update_available') {
      expect(resReleaseAuto.release.apkName).toBe('Awakened-v0.11.1-release-key.apk');
      expect(resReleaseAuto.release.expectedSha256).toBe(RELEASE_SHA);
      expect(resReleaseAuto.release.selectedVariant).toBe('release');
    }

    // Even if a legacy caller passes preferredVariant: 'release', installedSigning = 'debug' wins
    const resDebugAuto = await checkForGitHubUpdate('0.11.0', {
      fetchImpl: dualFetch,
      preferredVariant: 'release',
      installedSigning: 'debug',
    });
    expect(resDebugAuto.status).toBe('update_available');
    if (resDebugAuto.status === 'update_available') {
      expect(resDebugAuto.release.apkName).toBe('Awakened-v0.11.1-android-debug.apk');
      expect(resDebugAuto.release.expectedSha256).toBe(DEBUG_SHA);
      expect(resDebugAuto.release.selectedVariant).toBe('debug');
    }

    // Update channel setting row & manual APK picker are removed from UI; signing auto-detection remains
    const settingsSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/settings/SettingsScreen.tsx'),
      'utf8'
    );
    expect(settingsSrc).toContain('rowAppUpdates');
    expect(settingsSrc).not.toContain('rowUpdateVariant');
    expect(settingsSrc).not.toContain('updateBuildVariant');

    const modalSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/settings/AppUpdateModal.tsx'),
      'utf8'
    );
    expect(modalSrc).toContain('getInstalledSigningInfo');
    expect(modalSrc).not.toContain('updateBuildVariant');
    expect(modalSrc).not.toContain('apkOptions.map');
    expect(modalSrc).not.toContain('CHANNEL_OPTIONS');

    const ktSrc = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedAppUpdater.kt'),
      'utf8'
    );
    expect(ktSrc).toContain('fun getInstalledSigningInfo');

    // Legacy saved state / backups containing updateBuildVariant: 'debug' or 'release' load without error
    const baseProfile: UserProfile = {
      id: 1,
      displayName: 'Hunter',
      totalXp: 500,
      waterGoalMl: 2000,
      weeklyGoalDays: 5,
      weekStartDay: 1,
      longestStreak: 3,
      freezeTokens: 1,
      lastFreezeGrantWeek: '2026-12-21',
      availableMinutesPerDay: 30,
      restModeToday: null,
      dailyQuestSwapUsedDay: null,
      dashboardCardsOrder: ['quests', 'streak', 'water', 'stats', 'adaptive'],
      hiddenDashboardCards: [],
      language: 'th',
      theme: 'light',
      updateBuildVariant: 'auto',
      soundEnabled: true,
      reduceEffects: false,
      muteAchievementAlerts: false,
      appLockPin: null,
      createdAt: 1700000000000,
    };
    const baseState = {
      profile: baseProfile,
      activities: [],
      xpEvents: [],
      journals: [],
      moods: [],
      achievementsUnlocked: [],
      customFoods: [],
      personalQuestTemplates: [],
      trainingPlan: [],
    };
    const migratedDebug = migrateAwakenedDatabaseState(
      {
        ...baseState,
        profile: { ...baseProfile, displayName: 'LegacyHero', updateBuildVariant: 'debug' },
      },
      baseState,
      baseProfile
    );
    expect(migratedDebug.state.profile.displayName).toBe('LegacyHero');
    expect(migratedDebug.state.profile.updateBuildVariant).toBe('auto');

    const backupJson = JSON.stringify({
      version: 2,
      exportedAt: Date.now(),
      data: {
        ...baseState,
        profile: { ...baseProfile, displayName: 'BackupHero', updateBuildVariant: 'release' },
      },
    });
    const importedRelease = validateAndNormalizeBackupJson(backupJson, baseState, baseProfile);
    expect(importedRelease.ok).toBe(true);
    if (importedRelease.ok) {
      expect(importedRelease.state.profile.displayName).toBe('BackupHero');
      expect(importedRelease.state.profile.updateBuildVariant).toBe('auto');
    }
  });
});
