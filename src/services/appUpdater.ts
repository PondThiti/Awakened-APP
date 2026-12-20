/**
 * Public GitHub Releases in-app updater (unauthenticated — NEVER embeds any GitHub token).
 *
 * Security invariants:
 *  - Only queries the official public repo's `/releases/latest` endpoint.
 *  - Only accepts HTTPS download URLs hosted on github.com / *.githubusercontent.com.
 *  - Requires a valid 64-hex SHA-256 entry from `SHA256SUMS.txt` matching the APK filename
 *    before direct in-app installation is permitted.
 */

export const GITHUB_REPO_OWNER = 'PondThiti';
export const GITHUB_REPO_NAME = 'Awakened-APP';
export const GITHUB_LATEST_RELEASE_URL = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_RELEASES_WEB_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`;

/** Maximum frequency for automatic background update checks: once every 24 hours. */
export const AUTO_UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
}

export interface GitHubReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
}

export interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

import type { UpdateBuildVariant } from '../core/engine/types';

export type { UpdateBuildVariant };

export type InstalledSigningType = 'debug' | 'release' | 'unknown';
export type ReleaseApkVariant = 'debug' | 'release' | 'standard';
export type SigningCompatibility = 'compatible' | 'mismatch' | 'unknown';

export interface ReleaseApkOption {
  name: string;
  url: string;
  sizeBytes: number;
  variant: ReleaseApkVariant;
  expectedSha256: string | null;
  canDirectInstall: boolean;
  isPrimary: boolean;
}

export interface ReleaseUpdateInfo {
  version: string;
  tagName: string;
  title: string;
  publishedAt: string | null;
  htmlUrl: string;
  changelog: string;
  apkName: string | null;
  apkUrl: string | null;
  apkSizeBytes: number;
  expectedSha256: string | null;
  checksumMissingReason: 'no_apk' | 'no_checksum_file' | 'checksum_entry_missing' | 'checksum_fetch_failed' | null;
  canDirectInstall: boolean;
  apkVariants: ReleaseApkOption[];
  selectedVariant: ReleaseApkVariant | null;
}

export type UpdateCheckResult =
  | { status: 'up_to_date'; currentVersion: string; latestVersion: string; release?: ReleaseUpdateInfo }
  | { status: 'update_available'; currentVersion: string; release: ReleaseUpdateInfo }
  | { status: 'offline' }
  | { status: 'rate_limited'; resetAtMs: number | null }
  | { status: 'error'; httpStatus?: number; detail?: string };

const SHA256_HEX_RE = /^[0-9a-f]{64}$/i;

export function parseSemver(raw: string | null | undefined): ParsedSemver | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
  };
}

/**
 * Compares two SemVer strings: returns -1 if a < b, 0 if equal, 1 if a > b.
 * Stable release (`0.11.0`) is considered newer than prerelease (`0.11.0-rc.1`).
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  if (pa.prerelease === pb.prerelease) return 0;
  if (pa.prerelease === null) return 1;
  if (pb.prerelease === null) return -1;
  return pa.prerelease.localeCompare(pb.prerelease) > 0 ? 1 : -1;
}

export function isUpdateAvailable(currentVersion: string, candidateVersion: string): boolean {
  const cur = parseSemver(currentVersion);
  const cand = parseSemver(candidateVersion);
  if (!cur || !cand) return false;
  return compareSemver(candidateVersion, currentVersion) > 0;
}

export function shouldAutoCheckUpdate(
  autoCheckEnabled: boolean,
  lastCheckAtMs: number | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!autoCheckEnabled) return false;
  if (typeof lastCheckAtMs !== 'number' || !Number.isFinite(lastCheckAtMs) || lastCheckAtMs <= 0) {
    return true;
  }
  return nowMs - lastCheckAtMs >= AUTO_UPDATE_CHECK_INTERVAL_MS;
}

export function isAllowedGitHubDownloadUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  // Pure-JS HTTPS parser: React Native 0.76's built-in URL polyfill throws on
  // `.protocol` and `.hostname`, so parse strictly without relying on URL getters.
  if (!trimmed || /[\s\\\u0000-\u001F\u007F]/.test(trimmed)) return false;
  const match = /^https:\/\/([^/?#]+)(?:[/?#]|$)/i.exec(trimmed);
  if (!match) return false;
  const authority = match[1];
  // Reject userinfo (`user@host`) and unexpected ports (allow only default or :443)
  if (authority.includes('@')) return false;
  const hostPortMatch = /^([a-z0-9.-]+)(?::(443))?$/i.exec(authority);
  if (!hostPortMatch) return false;
  const host = hostPortMatch[1].toLowerCase().replace(/\.$/, '');
  if (!host || host.includes('..')) return false;
  return (
    host === 'github.com' ||
    host === 'api.github.com' ||
    host === 'objects.githubusercontent.com' ||
    host === 'release-assets.githubusercontent.com' ||
    host === 'github-releases.githubusercontent.com' ||
    host.endsWith('.githubusercontent.com')
  );
}

/**
 * Parses `SHA256SUMS.txt` content (supports GNU `sha256sum`, BSD, and PowerShell formats)
 * and extracts the lowercase 64-hex SHA-256 digest for `targetFileName`.
 */
export function parseSha256Sums(content: string, targetFileName: string): string | null {
  if (!content || !targetFileName) return null;
  const targetNorm = targetFileName.trim().replace(/^\.?[\\/]+/, '').toLowerCase();
  if (!targetNorm) return null;

  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    // Format 1: "<64-hex>  filename.apk" or "<64-hex> *filename.apk" or "<64-hex> filename.apk"
    const stdMatch = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line);
    if (stdMatch) {
      const hash = stdMatch[1].toLowerCase();
      const file = stdMatch[2].trim().replace(/^["']|["']$/g, '').replace(/^\.?[\\/]+/, '');
      const base = file.split(/[\\/]/).pop()?.toLowerCase() ?? '';
      if (base === targetNorm && SHA256_HEX_RE.test(hash)) {
        return hash;
      }
      continue;
    }

    // Format 2: "SHA256 (filename.apk) = <64-hex>"
    const bsdMatch = /^SHA256\s*\(([^)]+)\)\s*=\s*([0-9a-fA-F]{64})$/i.exec(line);
    if (bsdMatch) {
      const file = bsdMatch[1].trim().replace(/^\.?[\\/]+/, '');
      const base = file.split(/[\\/]/).pop()?.toLowerCase() ?? '';
      const hash = bsdMatch[2].toLowerCase();
      if (base === targetNorm && SHA256_HEX_RE.test(hash)) {
        return hash;
      }
    }
  }

  return null;
}

const DEBUG_APK_RE = /(?:^|[-_.])(debug|compat)(?:[-_.]|\.apk$)/i;
const RELEASE_KEY_APK_RE = /(?:^|[-_.])(release[-_.]?key|release[-_.]?signed|release)(?:[-_.]|\.apk$)/i;

export function classifyApkVariant(
  fileName: string,
  allApkNames: readonly string[] = []
): ReleaseApkVariant {
  const lower = fileName.trim().toLowerCase();
  if (DEBUG_APK_RE.test(lower)) return 'debug';
  if (RELEASE_KEY_APK_RE.test(lower)) return 'release';

  const others = allApkNames
    .map((n) => n.trim().toLowerCase())
    .filter((n) => n && n !== lower);

  if (others.some((n) => RELEASE_KEY_APK_RE.test(n))) return 'debug';
  if (others.some((n) => DEBUG_APK_RE.test(n))) return 'release';
  return 'standard';
}

export function resolveApkSigningCompatibility(
  variant: ReleaseApkVariant,
  installedSigning: InstalledSigningType
): SigningCompatibility {
  if (installedSigning === 'unknown') return 'unknown';
  if (installedSigning === 'debug') {
    return variant === 'debug' ? 'compatible' : 'mismatch';
  }
  return variant === 'release' || variant === 'standard' ? 'compatible' : 'mismatch';
}

export function selectPreferredApkOption(
  options: readonly ReleaseApkOption[],
  preferredVariant: UpdateBuildVariant = 'auto',
  installedSigning: InstalledSigningType = 'unknown'
): ReleaseApkOption | null {
  if (options.length === 0) return null;

  const findByVariant = (target: 'debug' | 'release'): ReleaseApkOption | undefined => {
    if (target === 'debug') {
      return options.find((o) => o.variant === 'debug');
    }
    return options.find((o) => o.variant === 'release') ?? options.find((o) => o.variant === 'standard');
  };

  if (preferredVariant === 'debug') {
    return findByVariant('debug') ?? options.find((o) => o.isPrimary) ?? options[0];
  }
  if (preferredVariant === 'release') {
    return findByVariant('release') ?? options.find((o) => o.isPrimary) ?? options[0];
  }
  if (installedSigning === 'debug') {
    return findByVariant('debug') ?? options.find((o) => o.isPrimary) ?? options[0];
  }
  if (installedSigning === 'release') {
    return findByVariant('release') ?? options.find((o) => o.isPrimary) ?? options[0];
  }
  return options.find((o) => o.isPrimary) ?? options[0];
}

export function selectReleaseAssets(
  assets: GitHubReleaseAsset[] | undefined,
  options?: {
    preferredVariant?: UpdateBuildVariant;
    installedSigning?: InstalledSigningType;
  }
): {
  apkAsset: GitHubReleaseAsset | null;
  checksumAsset: GitHubReleaseAsset | null;
  apkAssets: GitHubReleaseAsset[];
  primaryApkName: string | null;
} {
  const list = Array.isArray(assets) ? assets : [];
  const apks = list.filter(
    (a) =>
      typeof a?.name === 'string' &&
      a.name.toLowerCase().endsWith('.apk') &&
      isAllowedGitHubDownloadUrl(a.browser_download_url)
  );
  const primaryApk =
    apks.find((a) => a.name.toLowerCase().includes('awakened') && a.name.toLowerCase().includes('android')) ??
    apks.find((a) => a.name.toLowerCase().includes('awakened')) ??
    apks[0] ??
    null;

  const orderedApks = primaryApk
    ? [primaryApk, ...apks.filter((a) => a.name !== primaryApk.name)]
    : [];

  let preferredApk: GitHubReleaseAsset | null = primaryApk;
  if (orderedApks.length > 1 && (options?.preferredVariant || options?.installedSigning)) {
    const names = orderedApks.map((a) => a.name);
    const pseudoOptions: ReleaseApkOption[] = orderedApks.map((a) => ({
      name: a.name,
      url: a.browser_download_url,
      sizeBytes: typeof a.size === 'number' && Number.isFinite(a.size) ? a.size : 0,
      variant: classifyApkVariant(a.name, names),
      expectedSha256: null,
      canDirectInstall: false,
      isPrimary: primaryApk?.name === a.name,
    }));
    const picked = selectPreferredApkOption(
      pseudoOptions,
      options.preferredVariant ?? 'auto',
      options.installedSigning ?? 'unknown'
    );
    if (picked) {
      preferredApk = orderedApks.find((a) => a.name === picked.name) ?? primaryApk;
    }
  }

  const checksumAsset =
    list.find(
      (a) =>
        typeof a?.name === 'string' &&
        a.name.toLowerCase() === 'sha256sums.txt' &&
        isAllowedGitHubDownloadUrl(a.browser_download_url)
    ) ??
    list.find(
      (a) =>
        typeof a?.name === 'string' &&
        a.name.toLowerCase().includes('sha256') &&
        a.name.toLowerCase().endsWith('.txt') &&
        isAllowedGitHubDownloadUrl(a.browser_download_url)
    ) ??
    null;

  return {
    apkAsset: preferredApk,
    checksumAsset,
    apkAssets: orderedApks,
    primaryApkName: primaryApk?.name ?? null,
  };
}

export function formatConciseChangelog(body: string | null | undefined, maxLines = 12): string {
  if (!body || typeof body !== 'string') return '';
  const cleanedLines = body
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .trim()
    )
    .filter((line) => line.length > 0 && !line.startsWith('---') && !line.startsWith('<!--'));

  if (cleanedLines.length <= maxLines) {
    return cleanedLines.join('\n');
  }
  return `${cleanedLines.slice(0, maxLines).join('\n')}\n…`;
}

export function formatBytesMB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parseRateLimitResetMs(headers: Headers | undefined): number | null {
  if (!headers) return null;
  const raw = headers.get('x-ratelimit-reset') ?? headers.get('X-RateLimit-Reset');
  if (!raw) return null;
  const sec = Number(raw);
  if (!Number.isFinite(sec) || sec <= 0) return null;
  return sec * 1000;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  headers: Record<string, string>,
  timeoutMs: number
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetchImpl(url, {
      method: 'GET',
      headers,
      signal: controller?.signal,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Checks the official public GitHub Releases API for a newer stable release,
 * and downloads `SHA256SUMS.txt` to extract the verified expected APK checksum.
 */
export async function checkForGitHubUpdate(
  currentVersion: string,
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    preferredVariant?: UpdateBuildVariant;
    installedSigning?: InstalledSigningType;
  }
): Promise<UpdateCheckResult> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 12_000;
  const preferredVariant = options?.preferredVariant ?? 'auto';
  const installedSigning = options?.installedSigning ?? 'unknown';
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': `Awakened-Android/${currentVersion}`,
  };

  let resp: Response;
  try {
    resp = await fetchWithTimeout(fetchImpl, GITHUB_LATEST_RELEASE_URL, headers, timeoutMs);
  } catch {
    return { status: 'offline' };
  }

  const remaining = resp.headers?.get?.('x-ratelimit-remaining');
  if (resp.status === 429 || (resp.status === 403 && remaining === '0')) {
    return { status: 'rate_limited', resetAtMs: parseRateLimitResetMs(resp.headers) };
  }
  if (resp.status === 403) {
    // Unauthenticated GitHub rate limit often returns 403 with rate-limit reset header
    const resetAtMs = parseRateLimitResetMs(resp.headers);
    if (resetAtMs !== null) {
      return { status: 'rate_limited', resetAtMs };
    }
    return { status: 'error', httpStatus: 403 };
  }
  if (resp.status === 404) {
    return { status: 'up_to_date', currentVersion, latestVersion: currentVersion };
  }
  if (!resp.ok) {
    return { status: 'error', httpStatus: resp.status };
  }

  let data: GitHubReleasePayload;
  try {
    data = (await resp.json()) as GitHubReleasePayload;
  } catch {
    return { status: 'error', detail: 'INVALID_JSON' };
  }

  if (data.draft || data.prerelease) {
    return { status: 'up_to_date', currentVersion, latestVersion: currentVersion };
  }

  const tagName = (data.tag_name ?? '').trim();
  const parsedLatest = parseSemver(tagName);
  if (!parsedLatest) {
    return { status: 'error', detail: 'INVALID_TAG' };
  }
  const latestVersion = `${parsedLatest.major}.${parsedLatest.minor}.${parsedLatest.patch}`;

  const updateAvailable = isUpdateAvailable(currentVersion, tagName);
  const { checksumAsset, apkAssets, primaryApkName } = selectReleaseAssets(data.assets, {
    preferredVariant,
    installedSigning,
  });

  if (!updateAvailable && apkAssets.length === 0) {
    return { status: 'up_to_date', currentVersion, latestVersion };
  }

  const htmlUrl =
    isAllowedGitHubDownloadUrl(data.html_url) && data.html_url
      ? data.html_url
      : GITHUB_RELEASES_WEB_URL;

  let sumText: string | null = null;
  let checksumFetchReason: ReleaseUpdateInfo['checksumMissingReason'] = null;

  if (apkAssets.length === 0) {
    checksumFetchReason = 'no_apk';
  } else if (!checksumAsset) {
    checksumFetchReason = 'no_checksum_file';
  } else {
    try {
      const sumResp = await fetchWithTimeout(
        fetchImpl,
        checksumAsset.browser_download_url,
        {
          Accept: 'text/plain',
          'User-Agent': `Awakened-Android/${currentVersion}`,
        },
        timeoutMs
      );
      if (sumResp.status === 429 || sumResp.status === 403) {
        if (updateAvailable) {
          return { status: 'rate_limited', resetAtMs: parseRateLimitResetMs(sumResp.headers) };
        }
        checksumFetchReason = 'checksum_fetch_failed';
      } else if (!sumResp.ok) {
        checksumFetchReason = 'checksum_fetch_failed';
      } else {
        sumText = await sumResp.text();
      }
    } catch {
      checksumFetchReason = 'checksum_fetch_failed';
    }
  }

  const allApkNames = apkAssets.map((a) => a.name);
  const apkVariants: ReleaseApkOption[] = apkAssets.map((asset) => {
    const sha = sumText ? parseSha256Sums(sumText, asset.name) : null;
    return {
      name: asset.name,
      url: asset.browser_download_url,
      sizeBytes: typeof asset.size === 'number' && Number.isFinite(asset.size) ? asset.size : 0,
      variant: classifyApkVariant(asset.name, allApkNames),
      expectedSha256: sha,
      canDirectInstall: Boolean(sha),
      isPrimary: primaryApkName === asset.name,
    };
  });

  const activeOption = selectPreferredApkOption(apkVariants, preferredVariant, installedSigning);
  const expectedSha256 = activeOption?.expectedSha256 ?? null;
  const checksumMissingReason: ReleaseUpdateInfo['checksumMissingReason'] = !activeOption
    ? 'no_apk'
    : expectedSha256
    ? null
    : checksumFetchReason ?? 'checksum_entry_missing';
  const canDirectInstall = Boolean(activeOption && expectedSha256);

  const release: ReleaseUpdateInfo = {
    version: latestVersion,
    tagName,
    title: (data.name ?? '').trim() || `v${latestVersion}`,
    publishedAt: data.published_at ?? null,
    htmlUrl,
    changelog: formatConciseChangelog(data.body),
    apkName: activeOption?.name ?? null,
    apkUrl: activeOption?.url ?? null,
    apkSizeBytes: activeOption?.sizeBytes ?? 0,
    expectedSha256,
    checksumMissingReason,
    canDirectInstall,
    apkVariants,
    selectedVariant: activeOption?.variant ?? null,
  };

  if (!updateAvailable) {
    return {
      status: 'up_to_date',
      currentVersion,
      latestVersion,
      release,
    };
  }

  return {
    status: 'update_available',
    currentVersion,
    release,
  };
}

// ---------------------------------------------------------------------------
// Lightweight shared in-memory update state (shared between AppShell & Settings)
// ---------------------------------------------------------------------------

export interface AppUpdateSnapshot {
  latestCheck: UpdateCheckResult | null;
  availableRelease: ReleaseUpdateInfo | null;
  checkedAtMs: number | null;
}

let updateSnapshot: AppUpdateSnapshot = {
  latestCheck: null,
  availableRelease: null,
  checkedAtMs: null,
};

const listeners = new Set<(snap: AppUpdateSnapshot) => void>();

export function getAppUpdateSnapshot(): AppUpdateSnapshot {
  return updateSnapshot;
}

export function setAppUpdateCheckResult(result: UpdateCheckResult, checkedAtMs: number = Date.now()): void {
  updateSnapshot = {
    latestCheck: result,
    availableRelease: result.status === 'update_available' ? result.release : null,
    checkedAtMs,
  };
  listeners.forEach((fn) => fn(updateSnapshot));
}

export function subscribeAppUpdateSnapshot(listener: (snap: AppUpdateSnapshot) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
