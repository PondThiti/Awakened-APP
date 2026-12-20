import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  DeviceEventEmitter,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppTheme, radius, stroke } from '../../app/theme';
import { APP_VERSION } from '../../app/appVersion';
import { useAwakened } from '../../data/repository';
import { fmt, t } from '../../l10n/translations';
import {
  GITHUB_RELEASES_WEB_URL,
  ReleaseApkOption,
  ReleaseApkVariant,
  ReleaseUpdateInfo,
  UpdateBuildVariant,
  UpdateCheckResult,
  checkForGitHubUpdate,
  formatBytesMB,
  getAppUpdateSnapshot,
  resolveApkSigningCompatibility,
  selectPreferredApkOption,
  setAppUpdateCheckResult,
  subscribeAppUpdateSnapshot,
} from '../../services/appUpdater';
import {
  NativeInstalledSigningInfo,
  NativeUpdateProgressEvent,
  canRequestPackageInstalls,
  cancelUpdateDownload,
  downloadAndVerifyUpdateApk,
  getInstalledSigningInfo,
  installVerifiedUpdateApk,
  openInstallUnknownAppsSettings,
} from '../../services/nativeBridge';
import { AppIcon } from '../components/AppIcons';
import { AnimatedPressable } from '../components/AnimatedComponents';

interface VerifiedDownloadState {
  version: string;
  apkName: string;
  filePath: string;
  expectedSha256: string;
}

type DownloadPhase =
  | 'idle'
  | 'downloading'
  | 'verifying'
  | 'ready'
  | 'checksum_mismatch'
  | 'offline'
  | 'rate_limited'
  | 'cancelled'
  | 'error';

const CHANNEL_OPTIONS: readonly UpdateBuildVariant[] = ['auto', 'debug', 'release'];

function formatLocalClock(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const AppUpdateModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}> = ({ visible, theme, onClose }) => {
  const { db, updateProfile } = useAwakened();
  const lang = db.profile.language;
  const strings = t(lang);
  const st = strings.settings;
  const reduceMotion = db.profile.reduceEffects;
  const preferredVariant: UpdateBuildVariant = db.profile.updateBuildVariant ?? 'auto';

  const [snapshot, setSnapshot] = useState(getAppUpdateSnapshot);
  const [checking, setChecking] = useState(false);
  const [canInstallUnknown, setCanInstallUnknown] = useState<boolean>(true);
  const [installedSigning, setInstalledSigning] = useState<NativeInstalledSigningInfo>({
    signingType: 'unknown',
    certSha256: null,
    subject: null,
    isDebuggable: false,
  });
  const [selectedApkName, setSelectedApkName] = useState<string | null>(null);
  const [downloadPhase, setDownloadPhase] = useState<DownloadPhase>('idle');
  const [downloadErrorCode, setDownloadErrorCode] = useState<string>('');
  const [progress, setProgress] = useState<NativeUpdateProgressEvent>({
    bytesDownloaded: 0,
    totalBytes: 0,
    percent: 0,
    phase: 'downloading',
  });
  const [verifiedApk, setVerifiedApk] = useState<VerifiedDownloadState | null>(null);
  const [installNotice, setInstallNotice] = useState<string | null>(null);

  useEffect(() => {
    return subscribeAppUpdateSnapshot((next) => {
      setSnapshot(next);
    });
  }, []);

  const refreshInstallPermission = useCallback(async () => {
    if (Platform.OS !== 'android') {
      setCanInstallUnknown(false);
      return;
    }
    const granted = await canRequestPackageInstalls();
    setCanInstallUnknown(granted);
  }, []);

  const refreshSigningInfo = useCallback(async (): Promise<NativeInstalledSigningInfo> => {
    if (Platform.OS !== 'android') {
      return { signingType: 'unknown', certSha256: null, subject: null, isDebuggable: false };
    }
    const info = await getInstalledSigningInfo();
    setInstalledSigning(info);
    return info;
  }, []);

  const runCheck = useCallback(async () => {
    setChecking(true);
    setInstallNotice(null);
    const signing = await refreshSigningInfo();
    const res = await checkForGitHubUpdate(APP_VERSION, {
      preferredVariant,
      installedSigning: signing.signingType,
    });
    const nowMs = Date.now();
    setAppUpdateCheckResult(res, nowMs);
    if (res.status === 'up_to_date' || res.status === 'update_available' || res.status === 'rate_limited') {
      updateProfile({ lastUpdateCheckAtMs: nowMs });
    }
    setChecking(false);
  }, [preferredVariant, refreshSigningInfo, updateProfile]);

  useEffect(() => {
    if (!visible) return;
    void refreshInstallPermission();
    void refreshSigningInfo();
    const existing = getAppUpdateSnapshot().latestCheck;
    if (!existing || (existing.status === 'up_to_date' && !existing.release)) {
      void runCheck();
    }
  }, [visible, refreshInstallPermission, refreshSigningInfo, runCheck]);

  useEffect(() => {
    if (!visible) return;
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshInstallPermission();
      }
    });
    const progSub = DeviceEventEmitter.addListener(
      'AwakenedUpdateProgress',
      (evt?: Partial<NativeUpdateProgressEvent>) => {
        if (!evt) return;
        const phase = evt.phase === 'verifying' ? 'verifying' : 'downloading';
        setDownloadPhase(phase);
        setProgress({
          bytesDownloaded: typeof evt.bytesDownloaded === 'number' ? evt.bytesDownloaded : 0,
          totalBytes: typeof evt.totalBytes === 'number' ? evt.totalBytes : 0,
          percent: typeof evt.percent === 'number' ? evt.percent : 0,
          phase,
        });
      }
    );
    return () => {
      appSub.remove();
      progSub.remove();
    };
  }, [visible, refreshInstallPermission]);

  const checkResult: UpdateCheckResult | null = snapshot.latestCheck;
  const isUpdateNewer = checkResult?.status === 'update_available';
  const activeRelease: ReleaseUpdateInfo | null =
    checkResult?.status === 'update_available'
      ? checkResult.release
      : checkResult?.status === 'up_to_date'
      ? checkResult.release ?? null
      : null;

  const apkOptions: ReleaseApkOption[] = useMemo(() => {
    if (!activeRelease) return [];
    if (Array.isArray(activeRelease.apkVariants) && activeRelease.apkVariants.length > 0) {
      return activeRelease.apkVariants;
    }
    if (activeRelease.apkName && activeRelease.apkUrl) {
      return [
        {
          name: activeRelease.apkName,
          url: activeRelease.apkUrl,
          sizeBytes: activeRelease.apkSizeBytes,
          variant: activeRelease.selectedVariant ?? 'standard',
          expectedSha256: activeRelease.expectedSha256,
          canDirectInstall: activeRelease.canDirectInstall,
          isPrimary: true,
        },
      ];
    }
    return [];
  }, [activeRelease]);

  const activeApkOption: ReleaseApkOption | null = useMemo(() => {
    if (apkOptions.length === 0) return null;
    if (selectedApkName) {
      const explicit = apkOptions.find((o) => o.name === selectedApkName);
      if (explicit) return explicit;
    }
    return selectPreferredApkOption(apkOptions, preferredVariant, installedSigning.signingType);
  }, [apkOptions, selectedApkName, preferredVariant, installedSigning.signingType]);

  const isDownloading = downloadPhase === 'downloading' || downloadPhase === 'verifying';
  const lastCheckedMs = snapshot.checkedAtMs ?? db.profile.lastUpdateCheckAtMs ?? null;
  const progressPct = Math.max(0, Math.min(100, progress.percent >= 0 ? progress.percent : 0));

  const getChannelLabel = (channel: UpdateBuildVariant): string => {
    if (channel === 'debug') return st.updateVariantDebug;
    if (channel === 'release') return st.updateVariantRelease;
    return st.updateVariantAuto;
  };

  const getVariantShortLabel = (variant: ReleaseApkVariant): string => {
    if (variant === 'debug') return st.updateVariantDebug;
    if (variant === 'release') return st.updateVariantRelease;
    return st.updatePkgStandardTitle;
  };

  const getVariantCardTitle = (variant: ReleaseApkVariant): string => {
    if (variant === 'debug') return st.updatePkgDebugTitle;
    if (variant === 'release') return st.updatePkgReleaseTitle;
    return st.updatePkgStandardTitle;
  };

  const signingLabel =
    installedSigning.signingType === 'debug'
      ? st.updateSigningDebug
      : installedSigning.signingType === 'release'
      ? st.updateSigningRelease
      : st.updateSigningUnknown;

  const handleSelectChannel = (nextChannel: UpdateBuildVariant) => {
    if (isDownloading) return;
    updateProfile({ updateBuildVariant: nextChannel });
    setSelectedApkName(null);
    setInstallNotice(null);
    setVerifiedApk(null);
    setDownloadPhase('idle');
    setDownloadErrorCode('');
  };

  const handleSelectApkOption = (option: ReleaseApkOption) => {
    if (isDownloading) return;
    setSelectedApkName(option.name);
    if (verifiedApk && verifiedApk.apkName !== option.name) {
      setVerifiedApk(null);
      setDownloadPhase('idle');
      setInstallNotice(null);
      setDownloadErrorCode('');
    }
  };

  const handleClose = () => {
    if (downloadPhase === 'downloading') {
      cancelUpdateDownload();
      setDownloadPhase('idle');
    }
    onClose();
  };

  const handleStartDownload = async (release: ReleaseUpdateInfo, option: ReleaseApkOption) => {
    if (!option.canDirectInstall || !option.url || !option.name || !option.expectedSha256) {
      return;
    }
    setInstallNotice(null);
    setVerifiedApk(null);
    setDownloadErrorCode('');
    setProgress({
      bytesDownloaded: 0,
      totalBytes: option.sizeBytes,
      percent: 0,
      phase: 'downloading',
    });
    setDownloadPhase('downloading');

    const res = await downloadAndVerifyUpdateApk(
      option.url,
      option.name,
      option.expectedSha256,
      APP_VERSION
    );

    if (res.ok && res.filePath) {
      setVerifiedApk({
        version: release.version,
        apkName: option.name,
        filePath: res.filePath,
        expectedSha256: option.expectedSha256,
      });
      setDownloadPhase('ready');
      await refreshInstallPermission();
      return;
    }

    switch (res.code) {
      case 'CANCELLED':
        setDownloadPhase('cancelled');
        break;
      case 'OFFLINE':
        setDownloadPhase('offline');
        break;
      case 'RATE_LIMITED':
        setDownloadPhase('rate_limited');
        break;
      case 'CHECKSUM_MISMATCH':
        setDownloadPhase('checksum_mismatch');
        break;
      default:
        setDownloadErrorCode(res.code);
        setDownloadPhase('error');
        break;
    }
  };

  const handleInstallVerified = async () => {
    if (!verifiedApk) return;
    setInstallNotice(null);
    const status = await installVerifiedUpdateApk(
      verifiedApk.filePath,
      verifiedApk.expectedSha256
    );
    if (status === 'PERMISSION_REQUIRED') {
      setCanInstallUnknown(false);
      return;
    }
    if (status === 'CHECKSUM_MISMATCH') {
      setVerifiedApk(null);
      setDownloadPhase('checksum_mismatch');
      return;
    }
    if (status === 'LAUNCHED') {
      setInstallNotice(st.updateInstallerOpened);
      return;
    }
    setDownloadErrorCode(status);
    setDownloadPhase('error');
  };

  const openGitHubReleases = () => {
    void Linking.openURL(activeRelease?.htmlUrl ?? GITHUB_RELEASES_WEB_URL).catch(() => {
      // ignore
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.scrim }]}
        onPress={handleClose}
      >
        <Pressable
          style={[
            styles.modalCard,
            { backgroundColor: theme.card, borderColor: theme.outline },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <AppIcon name="import" size={17} color={theme.primary} />
              <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
                {st.modalUpdatesTitle}
              </Text>
            </View>
            <Pressable onPress={handleClose} hitSlop={8}>
              <Text style={{ color: theme.textMuted, fontSize: 16, fontWeight: '800' }}>
                ✕
              </Text>
            </Pressable>
          </View>

          <ScrollView
            style={{ maxHeight: 480 }}
            contentContainerStyle={{ gap: 10 }}
            showsVerticalScrollIndicator={false}
          >
            {/* Current version, signing key & last check */}
            <View
              style={[
                styles.metaBox,
                { backgroundColor: theme.bgSecondary, borderColor: theme.border },
              ]}
            >
              <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '800' }}>
                {fmt(st.modalUpdatesBody, { version: APP_VERSION })}
              </Text>
              {Platform.OS === 'android' && (
                <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700' }}>
                  {fmt(st.updateInstalledSigningLabel, { signing: signingLabel })}
                </Text>
              )}
              {lastCheckedMs ? (
                <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '700' }}>
                  {fmt(st.updateLastCheckedLabel, { time: formatLocalClock(lastCheckedMs) })}
                </Text>
              ) : null}
            </View>

            {/* Build Channel Preference Selector (Auto / Debug / Release Key) */}
            <View
              style={[
                styles.metaBox,
                { backgroundColor: theme.bgSecondary, borderColor: theme.border, gap: 6 },
              ]}
            >
              <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
                {st.updateChannelTitle}
              </Text>
              <View style={styles.channelRow}>
                {CHANNEL_OPTIONS.map((channel) => {
                  const selected = preferredVariant === channel;
                  return (
                    <AnimatedPressable
                      key={channel}
                      reduceMotion={reduceMotion}
                      disabled={isDownloading}
                      style={[
                        styles.channelChip,
                        {
                          backgroundColor: selected ? theme.primary : theme.card,
                          borderColor: selected ? theme.outline : theme.border,
                          opacity: isDownloading ? 0.55 : 1,
                        },
                      ]}
                      onPress={() => handleSelectChannel(channel)}
                    >
                      <Text
                        style={{
                          color: selected ? theme.onPrimary : theme.text,
                          fontSize: 11,
                          fontWeight: '900',
                        }}
                        numberOfLines={1}
                      >
                        {getChannelLabel(channel)}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
            </View>

            {/* Checking spinner */}
            {checking && (
              <View
                style={[
                  styles.statusCard,
                  { backgroundColor: theme.bgSecondary, borderColor: theme.border },
                ]}
              >
                <ActivityIndicator size="small" color={theme.primary} />
                <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700', flex: 1 }}>
                  {st.updateCheckingLabel}
                </Text>
              </View>
            )}

            {/* Up to date */}
            {!checking && checkResult?.status === 'up_to_date' && (
              <View
                style={[
                  styles.statusBlock,
                  { backgroundColor: theme.successContainer, borderColor: theme.success },
                ]}
              >
                <Text style={{ color: theme.onSuccessContainer, fontSize: 13, fontWeight: '900' }}>
                  {st.updateUpToDateTitle}
                </Text>
                <Text style={{ color: theme.onSuccessContainer, fontSize: 11.5, fontWeight: '600' }}>
                  {fmt(st.updateUpToDateDesc, { version: APP_VERSION })}
                </Text>
              </View>
            )}

            {/* Offline */}
            {!checking && (checkResult?.status === 'offline' || downloadPhase === 'offline') && (
              <View
                style={[
                  styles.statusBlock,
                  { backgroundColor: theme.warningContainer, borderColor: theme.warning },
                ]}
              >
                <Text style={{ color: theme.onWarningContainer, fontSize: 13, fontWeight: '900' }}>
                  {st.updateOfflineTitle}
                </Text>
                <Text style={{ color: theme.onWarningContainer, fontSize: 11.5, fontWeight: '600' }}>
                  {st.updateOfflineDesc}
                </Text>
              </View>
            )}

            {/* Rate limited */}
            {!checking &&
              (checkResult?.status === 'rate_limited' || downloadPhase === 'rate_limited') && (
                <View
                  style={[
                    styles.statusBlock,
                    { backgroundColor: theme.warningContainer, borderColor: theme.warning },
                  ]}
                >
                  <Text style={{ color: theme.onWarningContainer, fontSize: 13, fontWeight: '900' }}>
                    {st.updateRateLimitTitle}
                  </Text>
                  <Text style={{ color: theme.onWarningContainer, fontSize: 11.5, fontWeight: '600' }}>
                    {checkResult?.status === 'rate_limited' && checkResult.resetAtMs
                      ? fmt(st.updateRateLimitDescWithTime, {
                          time: formatLocalClock(checkResult.resetAtMs),
                        })
                      : st.updateRateLimitDescGeneric}
                  </Text>
                </View>
              )}

            {/* Check error */}
            {!checking && checkResult?.status === 'error' && (
              <View
                style={[
                  styles.statusBlock,
                  { backgroundColor: theme.errorContainer, borderColor: theme.danger },
                ]}
              >
                <Text style={{ color: theme.onErrorContainer, fontSize: 12, fontWeight: '700' }}>
                  {fmt(st.updateGenericError, {
                    code: String(checkResult.httpStatus ?? checkResult.detail ?? 'ERR'),
                  })}
                </Text>
              </View>
            )}

            {/* Release / Package Picker Card (shown for newer updates AND for current release packages) */}
            {!checking && activeRelease && (isUpdateNewer || apkOptions.length > 0) && (
              <View
                style={[
                  styles.releaseCard,
                  { backgroundColor: theme.surfaceVariant, borderColor: theme.outline },
                ]}
              >
                {isUpdateNewer ? (
                  <>
                    <View style={styles.headerRow}>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: theme.primary, borderColor: theme.outline },
                        ]}
                      >
                        <Text style={{ color: theme.onPrimary, fontSize: 10.5, fontWeight: '900' }}>
                          {st.updateFoundBadge}
                        </Text>
                      </View>
                      <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '900' }}>
                        {fmt(st.updateVersionTransition, {
                          current: APP_VERSION,
                          latest: activeRelease.version,
                        })}
                      </Text>
                    </View>

                    {/* Changelog */}
                    <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
                      {st.updateChangelogTitle}
                    </Text>
                    <View
                      style={[
                        styles.changelogBox,
                        { backgroundColor: theme.bgSecondary, borderColor: theme.border },
                      ]}
                    >
                      <Text style={{ color: theme.text, fontSize: 11.5, lineHeight: 17 }}>
                        {activeRelease.changelog || st.updateChangelogEmpty}
                      </Text>
                    </View>
                  </>
                ) : (
                  <Text style={{ color: theme.text, fontSize: 12, fontWeight: '900' }}>
                    {fmt(st.updateCurrentReleasePackagesTitle, { version: activeRelease.version })}
                  </Text>
                )}

                {/* Selectable APK Variants */}
                {apkOptions.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
                      {fmt(st.updatePackagesTitle, { count: apkOptions.length })}
                    </Text>
                    {apkOptions.map((option) => {
                      const isSelected = activeApkOption?.name === option.name;
                      const compat = resolveApkSigningCompatibility(
                        option.variant,
                        installedSigning.signingType
                      );
                      return (
                        <AnimatedPressable
                          key={option.name}
                          reduceMotion={reduceMotion}
                          disabled={isDownloading}
                          style={[
                            styles.apkOptionCard,
                            {
                              backgroundColor: isSelected
                                ? theme.primaryContainer
                                : theme.bgSecondary,
                              borderColor: isSelected ? theme.primary : theme.border,
                              opacity: isDownloading && !isSelected ? 0.55 : 1,
                            },
                          ]}
                          onPress={() => handleSelectApkOption(option)}
                        >
                          <View style={styles.apkOptionHeader}>
                            <View style={styles.apkRadioRow}>
                              <View
                                style={[
                                  styles.radioOuter,
                                  {
                                    borderColor: isSelected ? theme.primary : theme.textMuted,
                                  },
                                ]}
                              >
                                {isSelected && (
                                  <View
                                    style={[
                                      styles.radioInner,
                                      { backgroundColor: theme.primary },
                                    ]}
                                  />
                                )}
                              </View>
                              <Text
                                style={{
                                  color: isSelected ? theme.onPrimaryContainer : theme.text,
                                  fontSize: 12,
                                  fontWeight: '900',
                                  flex: 1,
                                }}
                                numberOfLines={1}
                              >
                                {getVariantCardTitle(option.variant)}
                              </Text>
                            </View>
                            {option.isPrimary && (
                              <View
                                style={[
                                  styles.miniTag,
                                  { backgroundColor: theme.primary, borderColor: theme.outline },
                                ]}
                              >
                                <Text
                                  style={{
                                    color: theme.onPrimary,
                                    fontSize: 9.5,
                                    fontWeight: '900',
                                  }}
                                >
                                  {st.updatePkgPrimaryTag}
                                </Text>
                              </View>
                            )}
                          </View>

                          <Text
                            style={{
                              color: isSelected ? theme.onPrimaryContainer : theme.textSecondary,
                              fontSize: 10.5,
                              fontWeight: '700',
                            }}
                            numberOfLines={1}
                          >
                            {option.name}
                            {option.sizeBytes > 0 ? ` · ${formatBytesMB(option.sizeBytes)}` : ''}
                          </Text>

                          <View style={styles.apkMetaRow}>
                            <Text
                              style={{
                                color: option.canDirectInstall
                                  ? isSelected
                                    ? theme.onPrimaryContainer
                                    : theme.success
                                  : theme.warning,
                                fontSize: 10.5,
                                fontWeight: '800',
                              }}
                            >
                              {option.canDirectInstall ? st.updatePkgShaOk : st.updatePkgShaMissing}
                            </Text>
                          </View>

                          {Platform.OS === 'android' && compat === 'compatible' && (
                            <Text
                              style={{
                                color: isSelected ? theme.onPrimaryContainer : theme.success,
                                fontSize: 10.5,
                                fontWeight: '800',
                              }}
                            >
                              {st.updatePkgMatchDevice}
                            </Text>
                          )}
                          {Platform.OS === 'android' && compat === 'mismatch' && (
                            <Text
                              style={{
                                color: theme.warning,
                                fontSize: 10.5,
                                fontWeight: '800',
                              }}
                            >
                              {st.updatePkgMismatchDevice}
                            </Text>
                          )}
                        </AnimatedPressable>
                      );
                    })}
                  </View>
                )}

                {/* SHA-256 status for active selection */}
                {activeApkOption?.canDirectInstall ? (
                  <View
                    style={[
                      styles.statusBlock,
                      { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
                    ]}
                  >
                    <Text
                      style={{
                        color: theme.onPrimaryContainer,
                        fontSize: 11,
                        fontWeight: '800',
                      }}
                    >
                      {st.updateShaVerifiedBadge}
                    </Text>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.statusBlock,
                      { backgroundColor: theme.warningContainer, borderColor: theme.warning },
                    ]}
                  >
                    <Text
                      style={{
                        color: theme.onWarningContainer,
                        fontSize: 11.5,
                        fontWeight: '700',
                      }}
                    >
                      {st.updateShaMissingWarn}
                    </Text>
                  </View>
                )}

                {/* Progress Bar during download / verification */}
                {isDownloading && (
                  <View style={{ gap: 6 }}>
                    <View
                      style={[
                        styles.progressTrack,
                        { backgroundColor: theme.bgSecondary, borderColor: theme.outline },
                      ]}
                    >
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${progressPct}%`,
                            backgroundColor: theme.primary,
                          },
                        ]}
                      />
                    </View>
                    <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
                      {downloadPhase === 'verifying'
                        ? st.updateVerifyingLabel
                        : progress.totalBytes > 0
                        ? fmt(st.updateDownloadingLabel, {
                            percent: progressPct,
                            downloaded: formatBytesMB(progress.bytesDownloaded),
                            total: formatBytesMB(progress.totalBytes),
                          })
                        : fmt(st.updateDownloadingUnknownLabel, {
                            downloaded: formatBytesMB(progress.bytesDownloaded),
                          })}
                    </Text>
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[
                        styles.btn,
                        { backgroundColor: theme.bgSecondary, borderColor: theme.border, flex: 0 },
                      ]}
                      onPress={() => {
                        cancelUpdateDownload();
                        setDownloadPhase('cancelled');
                      }}
                    >
                      <Text style={{ color: theme.text, fontSize: 12, fontWeight: '800' }}>
                        {st.updateCancelDownloadBtn}
                      </Text>
                    </AnimatedPressable>
                  </View>
                )}

                {/* Checksum mismatch warning */}
                {downloadPhase === 'checksum_mismatch' && (
                  <View
                    style={[
                      styles.statusBlock,
                      { backgroundColor: theme.errorContainer, borderColor: theme.danger },
                    ]}
                  >
                    <Text style={{ color: theme.onErrorContainer, fontSize: 12.5, fontWeight: '900' }}>
                      {st.updateChecksumMismatchTitle}
                    </Text>
                    <Text style={{ color: theme.onErrorContainer, fontSize: 11.5, fontWeight: '600' }}>
                      {st.updateChecksumMismatchDesc}
                    </Text>
                  </View>
                )}

                {/* Cancelled / Download error feedback */}
                {downloadPhase === 'cancelled' && (
                  <Text style={{ color: theme.textMuted, fontSize: 11.5, fontWeight: '700' }}>
                    {st.updateDownloadCancelled}
                  </Text>
                )}
                {downloadPhase === 'error' && (
                  <View
                    style={[
                      styles.statusBlock,
                      { backgroundColor: theme.errorContainer, borderColor: theme.danger },
                    ]}
                  >
                    <Text style={{ color: theme.onErrorContainer, fontSize: 11.5, fontWeight: '700' }}>
                      {fmt(st.updateGenericError, { code: downloadErrorCode || 'ERR' })}
                    </Text>
                  </View>
                )}

                {/* Verified ready to install */}
                {downloadPhase === 'ready' && verifiedApk && (
                  <View style={{ gap: 8 }}>
                    <View
                      style={[
                        styles.statusBlock,
                        { backgroundColor: theme.successContainer, borderColor: theme.success },
                      ]}
                    >
                      <Text style={{ color: theme.onSuccessContainer, fontSize: 12.5, fontWeight: '900' }}>
                        {st.updateVerifiedReadyTitle}
                      </Text>
                      <Text style={{ color: theme.onSuccessContainer, fontSize: 11.5, fontWeight: '600' }}>
                        {st.updateVerifiedReadyDesc}
                      </Text>
                    </View>

                    {!canInstallUnknown ? (
                      <View
                        style={[
                          styles.statusBlock,
                          { backgroundColor: theme.warningContainer, borderColor: theme.warning },
                        ]}
                      >
                        <Text style={{ color: theme.onWarningContainer, fontSize: 12, fontWeight: '900' }}>
                          {st.updatePermissionWarnTitle}
                        </Text>
                        <Text style={{ color: theme.onWarningContainer, fontSize: 11.5, fontWeight: '600' }}>
                          {st.updatePermissionWarnDesc}
                        </Text>
                        <AnimatedPressable
                          reduceMotion={reduceMotion}
                          style={[
                            styles.btn,
                            {
                              backgroundColor: theme.warning,
                              borderColor: theme.outline,
                              flex: 0,
                              marginTop: 4,
                            },
                          ]}
                          onPress={() => {
                            void openInstallUnknownAppsSettings();
                          }}
                        >
                          <Text style={{ color: theme.onWarning, fontSize: 12, fontWeight: '900' }}>
                            {st.updateOpenInstallPermBtn}
                          </Text>
                        </AnimatedPressable>
                      </View>
                    ) : (
                      <AnimatedPressable
                        reduceMotion={reduceMotion}
                        style={[
                          styles.btn,
                          { backgroundColor: theme.success, borderColor: theme.outline, flex: 0 },
                        ]}
                        onPress={() => {
                          void handleInstallVerified();
                        }}
                      >
                        <Text style={{ color: theme.onSuccess, fontSize: 12.5, fontWeight: '900' }}>
                          {fmt(st.updateInstallNowBtn, { version: verifiedApk.version })}
                        </Text>
                      </AnimatedPressable>
                    )}

                    {installNotice && (
                      <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700' }}>
                        {installNotice}
                      </Text>
                    )}
                  </View>
                )}

                {/* Download CTA */}
                {!isDownloading &&
                  downloadPhase !== 'ready' &&
                  activeApkOption &&
                  activeApkOption.canDirectInstall &&
                  (Platform.OS === 'android' ? (
                    <AnimatedPressable
                      reduceMotion={reduceMotion}
                      style={[
                        styles.btn,
                        { backgroundColor: theme.primary, borderColor: theme.outline, flex: 0 },
                      ]}
                      onPress={() => {
                        void handleStartDownload(activeRelease, activeApkOption);
                      }}
                    >
                      <Text style={{ color: theme.onPrimary, fontSize: 12.5, fontWeight: '900' }}>
                        {activeApkOption.sizeBytes > 0
                          ? apkOptions.length > 1
                            ? fmt(st.updateDownloadSelectedBtn, {
                                variant: getVariantShortLabel(activeApkOption.variant),
                                size: formatBytesMB(activeApkOption.sizeBytes),
                              })
                            : fmt(st.updateDownloadBtn, {
                                size: formatBytesMB(activeApkOption.sizeBytes),
                              })
                          : st.updateDownloadBtnNoSize}
                      </Text>
                    </AnimatedPressable>
                  ) : (
                    <Text style={{ color: theme.textMuted, fontSize: 11.5, fontWeight: '700' }}>
                      {st.updateAndroidOnlyNote}
                    </Text>
                  ))}
              </View>
            )}
          </ScrollView>

          {/* Footer Buttons */}
          <View style={styles.btnRow}>
            <AnimatedPressable
              reduceMotion={reduceMotion}
              disabled={checking || isDownloading}
              style={[
                styles.btn,
                {
                  backgroundColor:
                    checking || isDownloading ? theme.disabled : theme.primaryContainer,
                  borderColor: theme.outline,
                },
              ]}
              onPress={() => {
                void runCheck();
              }}
            >
              <Text
                style={{
                  color:
                    checking || isDownloading ? theme.onDisabled : theme.onPrimaryContainer,
                  fontSize: 12,
                  fontWeight: '900',
                }}
              >
                {st.updateCheckNowBtn}
              </Text>
            </AnimatedPressable>

            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.btn,
                { backgroundColor: theme.bgSecondary, borderColor: theme.border },
              ]}
              onPress={openGitHubReleases}
            >
              <Text style={{ color: theme.text, fontSize: 12, fontWeight: '800' }}>
                {st.updateOpenGitHubBtn}
              </Text>
            </AnimatedPressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 390,
    borderRadius: radius.card,
    borderWidth: stroke,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '900',
    flex: 1,
  },
  metaBox: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 3,
  },
  channelRow: {
    flexDirection: 'row',
    gap: 6,
  },
  channelChip: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  apkOptionCard: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 4,
  },
  apkOptionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  apkRadioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  radioOuter: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  miniTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  apkMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  statusBlock: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 4,
  },
  releaseCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: stroke,
    gap: 8,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  changelogBox: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  progressTrack: {
    height: 12,
    borderRadius: 999,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  btn: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
