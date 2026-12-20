import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';

export interface NativePermissionDiagnostics {
  notificationsGranted: boolean;
  exactAlarmGranted: boolean;
  fullScreenIntentGranted: boolean;
  ignoringBatteryOptimizations: boolean;
  androidApiLevel: number;
}

export type NativeScheduleResult = 'exact' | 'inexact' | 'skipped';

export interface NativeAlarmStateEvent {
  active: boolean;
  screenVisible: boolean;
  alarmId: string | null;
}

/**
 * Thin, crash-safe wrapper around the Android `AwakenedNative` module
 * (see android/app/src/main/java/com/awakened/liferpg/AwakenedNativeModule.kt).
 *
 * IMPORTANT: UI screens and repositories MUST NOT import scheduling / alarm / notification
 * functions from this file directly. Always use `src/services/scheduler.ts` as the single
 * entry point for all scheduling, cancellation, dismissal, and permission checks.
 */
interface AwakenedNativeApi {
  getNotificationPermissionStatus(): Promise<'granted' | 'denied'>;
  requestNotificationPermission(): Promise<boolean>;
  getPermissionDiagnostics(): Promise<NativePermissionDiagnostics>;
  openNotificationSettings(): void;
  openExactAlarmSettings(): void;
  openFullScreenIntentSettings(): void;
  openBatteryOptimizationSettings(): void;
  scheduleItem(
    id: string,
    kind: 'alarm' | 'reminder',
    hour: number,
    minute: number,
    days: number[],
    dateKey: string | null,
    title: string,
    body: string,
    snoozeLabel: string,
    dismissLabel: string,
    skipToday: boolean
  ): Promise<NativeScheduleResult>;
  cancelItem(id: string): Promise<boolean>;
  cancelAllScheduled(): Promise<boolean>;
  getScheduledIds(): Promise<string[]>;
  dismissActiveAlarm(): Promise<boolean>;
  snoozeActiveAlarm(minutes: number): Promise<boolean>;
  isAlarmScreenVisible(): Promise<boolean>;
  testAlarmSound(play: boolean): void;
  updateWidgetData(json: string): void;
  requestPinWidget(type?: string): Promise<boolean>;
  pickProfileImage(): Promise<string | null>;
  requestPinShortcut(label: string, avatarPath: string | null): Promise<boolean>;
  copyToClipboard(text: string): void;
  getDeviceRegion(): Promise<string>;
  canAuthenticateBiometric(): Promise<boolean>;
  authenticateBiometric(title: string, subtitle: string): Promise<boolean>;
  consumePendingWidgetActions(): Promise<string>;
  consumePendingWidgetRoute(): Promise<string | null>;
  is24HourFormat(): Promise<boolean>;
  performWheelTickHaptic(): void;
  getRandomBytesHex(length: number): string;
  setAppIconForCharacter(characterId: string): Promise<boolean>;
  getActiveCharacterIcon(): Promise<string>;
  canRequestPackageInstalls(): Promise<boolean>;
  openInstallUnknownAppsSettings(): Promise<boolean>;
  downloadAndVerifyUpdateApk(
    downloadUrl: string,
    fileName: string,
    expectedSha256: string,
    appVersion: string
  ): Promise<NativeUpdateDownloadResult>;
  cancelUpdateDownload(): void;
  installVerifiedUpdateApk(filePath: string, expectedSha256: string): Promise<NativeInstallStatus>;
  clearCachedUpdateApks(): Promise<boolean>;
  getInstalledSigningInfo?(): Promise<NativeInstalledSigningInfo>;
}

export type NativeUpdateDownloadCode =
  | 'OK'
  | 'CANCELLED'
  | 'OFFLINE'
  | 'RATE_LIMITED'
  | 'INVALID_URL'
  | 'INVALID_FILENAME'
  | 'INVALID_CHECKSUM'
  | 'CHECKSUM_MISMATCH'
  | 'FILE_TOO_LARGE'
  | 'HTTP_ERROR'
  | 'IO_ERROR'
  | 'UNAVAILABLE';

export interface NativeUpdateDownloadResult {
  ok: boolean;
  code: NativeUpdateDownloadCode;
  filePath: string | null;
  sha256: string | null;
  bytesDownloaded: number;
  httpStatus: number;
}

export interface NativeUpdateProgressEvent {
  bytesDownloaded: number;
  totalBytes: number;
  percent: number;
  phase: 'downloading' | 'verifying';
}

export type NativeInstallStatus =
  | 'LAUNCHED'
  | 'PERMISSION_REQUIRED'
  | 'INVALID_CHECKSUM'
  | 'FILE_NOT_FOUND'
  | 'CHECKSUM_MISMATCH'
  | 'INSTALLER_ERROR'
  | 'UNAVAILABLE';

export type NativeInstalledSigningType = 'debug' | 'release' | 'unknown';

export interface NativeInstalledSigningInfo {
  signingType: NativeInstalledSigningType;
  certSha256: string | null;
  subject: string | null;
  isDebuggable: boolean;
}

export interface PendingWidgetAction {
  type: 'complete_quest' | 'water_250';
  questId?: number;
  templateId?: string;
  occurredAt?: number;
}

function getNative(): Partial<AwakenedNativeApi> | null {
  if (Platform.OS !== 'android') return null;
  return (NativeModules?.AwakenedNative as Partial<AwakenedNativeApi> | undefined) ?? null;
}

export function isNativeBridgeAvailable(): boolean {
  return getNative() !== null;
}

async function safe<T>(fn: (() => Promise<T> | T) | undefined, fallback: T): Promise<T> {
  try {
    if (!fn) return fallback;
    return await fn();
  } catch {
    return fallback;
  }
}

// ------------------------------------------------------------------
// @internal — Notification / Alarm Native Bridge (for scheduler.ts ONLY)
// ------------------------------------------------------------------

export async function nativeGetPermissionDiagnostics(): Promise<NativePermissionDiagnostics> {
  const n = getNative();
  const fallback: NativePermissionDiagnostics = {
    notificationsGranted: false,
    exactAlarmGranted: true,
    fullScreenIntentGranted: true,
    ignoringBatteryOptimizations: true,
    androidApiLevel: typeof Platform.Version === 'number' ? Platform.Version : 0,
  };
  if (!n?.getPermissionDiagnostics) {
    const status = await safe(n?.getNotificationPermissionStatus?.bind(n), 'denied' as const);
    return { ...fallback, notificationsGranted: status === 'granted' };
  }
  return safe(n.getPermissionDiagnostics.bind(n), fallback);
}

export async function nativeRequestNotificationPermission(): Promise<boolean> {
  const n = getNative();
  return safe(n?.requestNotificationPermission?.bind(n), false);
}

export function nativeOpenNotificationSettings(): void {
  try {
    getNative()?.openNotificationSettings?.();
  } catch {
    // ignore
  }
}

export function nativeOpenExactAlarmSettings(): void {
  try {
    getNative()?.openExactAlarmSettings?.();
  } catch {
    // ignore
  }
}

export function nativeOpenFullScreenIntentSettings(): void {
  try {
    getNative()?.openFullScreenIntentSettings?.();
  } catch {
    // ignore
  }
}

export function nativeOpenBatteryOptimizationSettings(): void {
  try {
    getNative()?.openBatteryOptimizationSettings?.();
  } catch {
    // ignore
  }
}

export async function nativeScheduleItem(
  id: string,
  kind: 'alarm' | 'reminder',
  hour: number,
  minute: number,
  days: number[],
  dateKey: string | null,
  title: string,
  body: string,
  snoozeLabel: string,
  dismissLabel: string,
  skipToday: boolean
): Promise<NativeScheduleResult> {
  const n = getNative();
  if (!n?.scheduleItem) return 'skipped';
  return safe(
    () =>
      n.scheduleItem!(
        id,
        kind,
        hour,
        minute,
        days,
        dateKey,
        title,
        body,
        snoozeLabel,
        dismissLabel,
        skipToday
      ),
    'skipped' as const
  );
}

export async function nativeCancelItem(id: string): Promise<boolean> {
  const n = getNative();
  if (!n?.cancelItem) return false;
  return safe(() => n.cancelItem!(id), false);
}

export async function nativeCancelAllScheduled(): Promise<boolean> {
  const n = getNative();
  if (!n?.cancelAllScheduled) return false;
  return safe(n.cancelAllScheduled.bind(n), false);
}

export async function nativeGetScheduledIds(): Promise<string[]> {
  const n = getNative();
  if (!n?.getScheduledIds) return [];
  const list = await safe(n.getScheduledIds.bind(n), [] as string[]);
  return Array.isArray(list) ? list : [];
}

export async function nativeDismissActiveAlarm(): Promise<boolean> {
  const n = getNative();
  if (!n?.dismissActiveAlarm) return false;
  return safe(n.dismissActiveAlarm.bind(n), false);
}

export async function nativeSnoozeActiveAlarm(minutes: number): Promise<boolean> {
  const n = getNative();
  if (!n?.snoozeActiveAlarm) return false;
  return safe(() => n.snoozeActiveAlarm!(minutes), false);
}

export async function nativeIsAlarmScreenVisible(): Promise<boolean> {
  const n = getNative();
  if (!n?.isAlarmScreenVisible) return false;
  return safe(n.isAlarmScreenVisible.bind(n), false);
}

export function nativeSubscribeAlarmState(
  listener: (event: NativeAlarmStateEvent) => void
): () => void {
  if (Platform.OS !== 'android') return () => {};
  const sub = DeviceEventEmitter.addListener(
    'AwakenedAlarmStateChanged',
    (payload?: Partial<NativeAlarmStateEvent>) => {
      if (payload && typeof payload === 'object') {
        listener({
          active: Boolean(payload.active),
          screenVisible: Boolean(payload.screenVisible),
          alarmId: typeof payload.alarmId === 'string' ? payload.alarmId : null,
        });
      }
    }
  );
  return () => {
    sub.remove();
  };
}

export function nativeTestAlarmSound(play: boolean): void {
  try {
    getNative()?.testAlarmSound?.(play);
  } catch {
    // ignore
  }
}

// ------------------------------------------------------------------
// Non-notification Native Utilities (Widgets, Avatar, Biometric, etc.)
// ------------------------------------------------------------------

let lastSerializedWidgetPayload: string | null = null;

export function updateWidgetData(payload: Record<string, unknown>): void {
  try {
    const serialized = JSON.stringify(payload);
    if (serialized === lastSerializedWidgetPayload) return;
    lastSerializedWidgetPayload = serialized;
    getNative()?.updateWidgetData?.(serialized);
  } catch {
    // ignore
  }
}

export async function consumePendingWidgetRoute(): Promise<string | null> {
  const n = getNative();
  if (!n?.consumePendingWidgetRoute) return null;
  const route = await safe(n.consumePendingWidgetRoute.bind(n), null as string | null);
  return typeof route === 'string' && route.trim().length > 0 ? route.trim() : null;
}

/** Reads Android's system "Use 24-hour format" setting, or returns null when unavailable. */
export async function getDeviceIs24HourFormat(): Promise<boolean | null> {
  const n = getNative();
  if (!n?.is24HourFormat) return null;
  return safe(n.is24HourFormat.bind(n), null as boolean | null);
}

/** Triggers a subtle native Android CLOCK_TICK haptic (no ExpoHaptics startup crash risk). */
export function performWheelTickHaptic(): boolean {
  try {
    const n = getNative();
    if (n?.performWheelTickHaptic) {
      n.performWheelTickHaptic();
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export async function requestPinWidget(
  type: 'all' | 'quests' | 'clock' | 'calorie' | 'trophy' | 'companion_2x2' | 'companion_4x2' = 'all'
): Promise<boolean> {
  const n = getNative();
  if (!n?.requestPinWidget) return false;
  return safe(() => n.requestPinWidget!(type), false);
}

/** Opens the system gallery, returns a `file://` URI of a square 512px copy, or null. */
export async function pickProfileImage(): Promise<string | null> {
  const n = getNative();
  return safe(n?.pickProfileImage?.bind(n), null as string | null);
}

export async function requestPinShortcut(
  label: string,
  avatarPath: string | null
): Promise<boolean> {
  const n = getNative();
  if (!n?.requestPinShortcut) return false;
  return safe(() => n.requestPinShortcut!(label, avatarPath), false);
}

export function copyToClipboard(text: string): void {
  try {
    getNative()?.copyToClipboard?.(text);
  } catch {
    // ignore
  }
}

/** Uppercase ISO country code of the device locale (e.g. "TH"), or "" if unknown. */
export async function getDeviceRegion(): Promise<string> {
  const n = getNative();
  return safe(n?.getDeviceRegion?.bind(n), '');
}

export async function canAuthenticateBiometric(): Promise<boolean> {
  const n = getNative();
  return safe(n?.canAuthenticateBiometric?.bind(n), false);
}

export async function authenticateBiometric(
  title: string,
  subtitle: string
): Promise<boolean> {
  const n = getNative();
  if (!n?.authenticateBiometric) return false;
  return safe(() => n.authenticateBiometric!(title, subtitle), false);
}

export async function setAppIconForCharacter(characterId: string): Promise<boolean> {
  const n = getNative();
  if (!n?.setAppIconForCharacter) return false;
  return safe(() => n.setAppIconForCharacter!(characterId), false);
}

export async function consumePendingWidgetActions(): Promise<PendingWidgetAction[]> {
  const n = getNative();
  if (!n?.consumePendingWidgetActions) return [];
  const raw = await safe(n.consumePendingWidgetActions.bind(n), '[]');
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingWidgetAction[]) : [];
  } catch {
    return [];
  }
}

// ------------------------------------------------------------------
// Native In-App Update Helpers (GitHub Releases + SHA-256 + FileProvider)
// ------------------------------------------------------------------

export async function canRequestPackageInstalls(): Promise<boolean> {
  const n = getNative();
  if (!n?.canRequestPackageInstalls) return false;
  return safe(n.canRequestPackageInstalls.bind(n), false);
}

export async function openInstallUnknownAppsSettings(): Promise<boolean> {
  const n = getNative();
  if (!n?.openInstallUnknownAppsSettings) return false;
  return safe(n.openInstallUnknownAppsSettings.bind(n), false);
}

export async function downloadAndVerifyUpdateApk(
  downloadUrl: string,
  fileName: string,
  expectedSha256: string,
  appVersion: string
): Promise<NativeUpdateDownloadResult> {
  const n = getNative();
  const unavailable: NativeUpdateDownloadResult = {
    ok: false,
    code: 'UNAVAILABLE',
    filePath: null,
    sha256: null,
    bytesDownloaded: 0,
    httpStatus: 0,
  };
  if (!n?.downloadAndVerifyUpdateApk) return unavailable;
  return safe(
    () => n.downloadAndVerifyUpdateApk!(downloadUrl, fileName, expectedSha256, appVersion),
    { ...unavailable, code: 'IO_ERROR' }
  );
}

export function cancelUpdateDownload(): void {
  try {
    getNative()?.cancelUpdateDownload?.();
  } catch {
    // ignore
  }
}

export async function installVerifiedUpdateApk(
  filePath: string,
  expectedSha256: string
): Promise<NativeInstallStatus> {
  const n = getNative();
  if (!n?.installVerifiedUpdateApk) return 'UNAVAILABLE';
  return safe(() => n.installVerifiedUpdateApk!(filePath, expectedSha256), 'INSTALLER_ERROR');
}

export async function clearCachedUpdateApks(): Promise<boolean> {
  const n = getNative();
  if (!n?.clearCachedUpdateApks) return false;
  return safe(n.clearCachedUpdateApks.bind(n), false);
}

export async function getInstalledSigningInfo(): Promise<NativeInstalledSigningInfo> {
  const fallback: NativeInstalledSigningInfo = {
    signingType: 'unknown',
    certSha256: null,
    subject: null,
    isDebuggable: false,
  };
  const n = getNative();
  if (!n?.getInstalledSigningInfo) return fallback;
  const res = await safe(n.getInstalledSigningInfo.bind(n), fallback);
  const signingType: NativeInstalledSigningType =
    res?.signingType === 'debug' || res?.signingType === 'release' ? res.signingType : 'unknown';
  return {
    signingType,
    certSha256: typeof res?.certSha256 === 'string' ? res.certSha256 : null,
    subject: typeof res?.subject === 'string' ? res.subject : null,
    isDebuggable: Boolean(res?.isDebuggable),
  };
}
