import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../src/app/appVersion';
import {
  AUTO_UPDATE_CHECK_INTERVAL_MS,
  checkForGitHubUpdate,
  compareSemver,
  formatBytesMB,
  formatConciseChangelog,
  isAllowedGitHubDownloadUrl,
  isUpdateAvailable,
  parseSemver,
  parseSha256Sums,
  shouldAutoCheckUpdate,
} from '../src/services/appUpdater';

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
});
