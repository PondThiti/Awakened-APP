import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppTheme, radius, stroke } from '../../app/theme';
import { LanguageCode, UserProfile } from '../../core/engine/types';
import { fmt, t } from '../../l10n/translations';
import {
  getLockoutDurationMs,
  verifyPin,
  verifyRecoveryCode,
} from '../../core/utils/pinSecurity';
import { AppIcon } from './AppIcons';
import { AwakenMascot, DripEdge, MascotMood, PillButton } from './InkComponents';
import {
  authenticateBiometric,
  canAuthenticateBiometric,
} from '../../services/nativeBridge';
import { playSystemFeedback, triggerSelectionHaptic } from '../../services/soundService';

export interface BankPinDotsProps {
  pinLength: 4 | 6;
  filledCount: number;
  theme: AppTheme;
  isError?: boolean;
  shakeAnim?: Animated.Value;
  size?: number;
}

/**
 * Ink-Drop PIN Indicator Dots (Section 4.8: แถวจุด PIN เป็นหยดหมึกแทนวงกลมธรรมดา ขอบหนา 2.5px).
 * Uses soft Peach/Ink feedback on error instead of harsh neon red.
 */
export const BankPinDots: React.FC<BankPinDotsProps> = ({
  pinLength,
  filledCount,
  theme,
  isError = false,
  shakeAnim,
  size = 18,
}) => {
  const dots = Array.from({ length: pinLength }, (_, i) => i);
  const Container: any = shakeAnim ? Animated.View : View;
  const isDark = theme.mode === 'dark';

  return (
    <Container
      style={[
        styles.pinDotsRow,
        shakeAnim ? { transform: [{ translateX: shakeAnim }] } : null,
      ]}
    >
      {dots.map((index) => {
        const filled = filledCount > index;
        const fillCol = isError
          ? theme.primaryContainer
          : filled
          ? theme.primary
          : theme.surface;
        const borderCol = theme.outline;

        return (
          <View
            key={index}
            style={[
              styles.pinDotOuter,
              {
                width: size + 10,
                height: size + 10,
                borderRadius: (size + 10) / 2,
                backgroundColor: filled ? theme.primaryGlow : 'transparent',
              },
            ]}
          >
            {/* Organic Teardrop / Ink Drop Shape */}
            <View
              style={{
                width: size,
                height: size,
                backgroundColor: fillCol,
                borderWidth: stroke,
                borderColor: borderCol,
                borderTopLeftRadius: 3,
                borderTopRightRadius: size * 0.55,
                borderBottomLeftRadius: size * 0.55,
                borderBottomRightRadius: size * 0.55,
                transform: [{ rotate: '45deg' }, { scale: filled ? 1.06 : 0.96 }],
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {filled && !isError && (
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: theme.onPrimary,
                  }}
                />
              )}
            </View>
          </View>
        );
      })}
    </Container>
  );
};

export interface BankPinPadProps {
  onDigitPress: (digit: string) => void;
  onDeletePress: () => void;
  onClearLongPress?: () => void;
  leftActionType?: 'biometric' | 'clear' | 'none';
  leftActionLabel?: string;
  onLeftActionPress?: () => void;
  disabled?: boolean;
  compact?: boolean;
  theme: AppTheme;
  soundEnabled?: boolean;
}

const KEYPAD_ROWS: readonly (readonly string[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

/**
 * 3x4 Numeric PIN Keypad with Thick Ink Outlines & Peach Press Highlights.
 * Strictly 3 columns per row:
 *   1  2  3
 *   4  5  6
 *   7  8  9
 *  [L] 0 [⌫]
 * Note: Duplicate bottom-left "Forgot PIN" button removed per v0.10.6 spec (Section 1.1).
 */
export const BankPinPad: React.FC<BankPinPadProps> = ({
  onDigitPress,
  onDeletePress,
  onClearLongPress,
  leftActionType = 'none',
  leftActionLabel,
  onLeftActionPress,
  disabled = false,
  compact = false,
  theme,
  soundEnabled = true,
}) => {
  const btnSize = compact ? 62 : 72;
  const numFontSize = compact ? 24 : 28;
  const rowGap = compact ? 11 : 14;
  const colGap = compact ? 20 : 24;
  const isDark = theme.mode === 'dark';

  const renderDigitButton = (digit: string) => (
    <Pressable
      key={digit}
      disabled={disabled}
      onPress={() => {
        triggerSelectionHaptic(soundEnabled);
        onDigitPress(digit);
      }}
      style={({ pressed }) => [
        styles.bankKeyCircle,
        {
          width: btnSize,
          height: btnSize,
          borderRadius: btnSize / 2,
          backgroundColor: disabled
            ? theme.disabled
            : pressed
            ? theme.primary
            : theme.surface,
          borderColor: disabled ? theme.outlineVariant : theme.outline,
          borderWidth: stroke,
          borderBottomWidth: pressed || disabled ? stroke : stroke + 2,
          borderRightWidth: pressed || disabled ? stroke : stroke + 2,
          transform: [{ translateY: pressed && !disabled ? 1.5 : 0 }],
        },
      ]}
    >
      {({ pressed }) => (
        <Text
          style={[
            styles.bankKeyDigitText,
            {
              fontSize: numFontSize,
              color: disabled
                ? theme.onDisabled
                : pressed
                ? theme.onPrimary
                : theme.onSurface,
            },
          ]}
        >
          {digit}
        </Text>
      )}
    </Pressable>
  );

  return (
    <View
      style={[
        styles.bankKeypadWrap,
        { gap: rowGap },
      ]}
    >
      {KEYPAD_ROWS.map((row, rIdx) => (
        <View key={rIdx} style={[styles.bankKeypadRow, { gap: colGap }]}>
          {row.map((digit) => renderDigitButton(digit))}
        </View>
      ))}

      {/* Bottom Row: Left Utility (Biometric / Clear / Empty) | 0 | Backspace */}
      <View style={[styles.bankKeypadRow, { gap: colGap }]}>
        {leftActionType !== 'none' && onLeftActionPress ? (
          <Pressable
            disabled={disabled}
            onPress={() => {
              triggerSelectionHaptic(soundEnabled);
              onLeftActionPress();
            }}
            style={({ pressed }) => [
              styles.bankKeyUtility,
              {
                width: btnSize,
                height: btnSize,
                borderRadius: btnSize / 2,
                backgroundColor: disabled
                  ? theme.disabled
                  : pressed
                  ? theme.primary
                  : isDark
                  ? theme.surface
                  : theme.primaryContainer,
                borderWidth: stroke,
                borderColor: disabled ? theme.outlineVariant : theme.outline,
              },
            ]}
          >
            {({ pressed }) => {
              const fg = disabled
                ? theme.onDisabled
                : pressed
                ? theme.onPrimary
                : isDark
                ? theme.onSurface
                : theme.onPrimaryContainer;
              return leftActionType === 'biometric' ? (
                <View style={{ alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                  <AppIcon
                    name="scan"
                    size={compact ? 20 : 24}
                    color={fg}
                  />
                  {leftActionLabel ? (
                    <Text
                      style={{
                        color: fg,
                        fontSize: 9.5,
                        fontWeight: '900',
                      }}
                      numberOfLines={1}
                    >
                      {leftActionLabel}
                    </Text>
                  ) : null}
                </View>
              ) : (
                <Text
                  style={{
                    color: fg,
                    fontSize: compact ? 12 : 13,
                    fontWeight: '900',
                    textAlign: 'center',
                  }}
                >
                  {leftActionLabel || 'Clear'}
                </Text>
              );
            }}
          </Pressable>
        ) : (
          <View style={{ width: btnSize, height: btnSize }} />
        )}

        {/* Center 0 Digit */}
        {renderDigitButton('0')}

        {/* Right Backspace Slot */}
        <Pressable
          disabled={disabled}
          onPress={() => {
            triggerSelectionHaptic(soundEnabled);
            onDeletePress();
          }}
          onLongPress={() => {
            if (onClearLongPress) {
              triggerSelectionHaptic(soundEnabled);
              onClearLongPress();
            }
          }}
          style={({ pressed }) => [
            styles.bankKeyUtility,
            {
              width: btnSize,
              height: btnSize,
              borderRadius: btnSize / 2,
              backgroundColor: disabled
                ? theme.disabled
                : pressed
                ? theme.primary
                : isDark
                ? theme.surfaceVariant
                : theme.primaryContainer,
              borderWidth: stroke,
              borderColor: disabled ? theme.outlineVariant : theme.outline,
            },
          ]}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.backspaceIconBox,
                {
                  borderColor: disabled
                    ? theme.outlineVariant
                    : pressed
                    ? theme.onPrimary
                    : theme.outline,
                  backgroundColor: disabled
                    ? theme.disabled
                    : pressed
                    ? theme.primary
                    : theme.surface,
                },
              ]}
            >
              <Text
                style={{
                  color: disabled
                    ? theme.onDisabled
                    : pressed
                    ? theme.onPrimary
                    : theme.onSurface,
                  fontSize: compact ? 12 : 13,
                  fontWeight: '900',
                  lineHeight: compact ? 14 : 15,
                }}
              >
                ⌫
              </Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
};

interface AppLockScreenProps {
  profile?: UserProfile;
  correctPin?: string | null;
  biometricEnabled?: boolean;
  onUnlock: () => void;
  onUpdateProfile?: (patch: Partial<UserProfile>) => void;
  theme: AppTheme;
  lang: LanguageCode;
  displayName: string;
  rankName: string;
  avatarUri?: string | null;
  reduceMotion?: boolean;
  soundEnabled?: boolean;
}

export const AppLockScreen: React.FC<AppLockScreenProps> = ({
  profile,
  correctPin,
  biometricEnabled = true,
  onUnlock,
  onUpdateProfile,
  theme,
  lang,
  displayName,
  rankName,
  avatarUri,
  reduceMotion = false,
  soundEnabled = true,
}) => {
  const strings = t(lang);
  const lockStr = strings.lock;
  const pinLength: 4 | 6 =
    profile?.appLockPinLength === 6 || correctPin?.length === 6 ? 6 : 4;

  const [enteredPin, setEnteredPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasBiometric, setHasBiometric] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mascotMood, setMascotMood] = useState<MascotMood>('sleep');

  // Forgot PIN / Non-Destructive Recovery Modal state
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  const lockedUntilMs = profile?.appLockLockedUntilMs ?? null;
  const remainingLockSec =
    lockedUntilMs && lockedUntilMs > nowMs
      ? Math.ceil((lockedUntilMs - nowMs) / 1000)
      : 0;
  const isLockedOut = remainingLockSec > 0;

  useEffect(() => {
    if (!lockedUntilMs || lockedUntilMs <= Date.now()) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => clearInterval(timer);
  }, [lockedUntilMs]);

  // Gentle head-shake animation for incorrect PIN (Section 4.8)
  const shakeAnim = useRef(new Animated.Value(0)).current;

  const triggerGentleShake = () => {
    setMascotMood('dizzy');
    playSystemFeedback('xp', soundEnabled);
    if (reduceMotion) return;
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 7, duration: 65, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -7, duration: 65, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 5, duration: 65, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -5, duration: 65, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 65, useNativeDriver: true }),
    ]).start();
  };

  const handleBiometricAuth = async (resetPinOnSuccess: boolean = false) => {
    if (isLockedOut && !resetPinOnSuccess) return;
    try {
      const ok = await authenticateBiometric(
        lockStr.biometricTitle,
        lockStr.biometricSubtitle
      );
      if (ok) {
        if (resetPinOnSuccess) {
          onUpdateProfile?.({
            appLockPin: null,
            appLockPinHash: null,
            appLockSalt: null,
            appLockFailedAttempts: 0,
            appLockLockedUntilMs: null,
          });
          setForgotModalOpen(false);
        } else {
          onUpdateProfile?.({
            appLockFailedAttempts: 0,
            appLockLockedUntilMs: null,
          });
        }
        setMascotMood('happy');
        playSystemFeedback('rankUp', soundEnabled);
        setTimeout(() => onUnlock(), 150);
      } else if (resetPinOnSuccess) {
        setRecoveryError(lockStr.biometricFailed);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    let isMounted = true;
    canAuthenticateBiometric().then((supported) => {
      if (isMounted) {
        setHasBiometric(supported);
        if (supported && biometricEnabled && !isLockedOut) {
          handleBiometricAuth(false);
        }
      }
    });
    return () => {
      isMounted = false;
    };
  }, [biometricEnabled]);

  const handleKeyPress = (digit: string) => {
    if (isLockedOut) return;
    if (enteredPin.length >= pinLength) return;
    setErrorMsg(null);
    const next = enteredPin + digit;
    setEnteredPin(next);
    setMascotMood('idle');

    playSystemFeedback('quest', soundEnabled);

    if (next.length === pinLength) {
      const isValid = profile
        ? verifyPin(next, profile)
        : Boolean(correctPin && next === correctPin);

      if (isValid) {
        setMascotMood('happy');
        onUpdateProfile?.({
          appLockFailedAttempts: 0,
          appLockLockedUntilMs: null,
        });
        playSystemFeedback('rankUp', soundEnabled);
        setTimeout(() => onUnlock(), 180);
      } else {
        triggerGentleShake();
        const nextFails = (profile?.appLockFailedAttempts ?? 0) + 1;
        const cooldownMs = getLockoutDurationMs(nextFails);
        const until = cooldownMs > 0 ? Date.now() + cooldownMs : null;
        setNowMs(Date.now());
        onUpdateProfile?.({
          appLockFailedAttempts: nextFails,
          appLockLockedUntilMs: until,
        });
        if (cooldownMs > 0) {
          const sec = Math.ceil(cooldownMs / 1000);
          setErrorMsg(fmt(lockStr.lockoutMsg, { sec }));
        } else {
          const left = Math.max(0, 5 - nextFails);
          setErrorMsg(fmt(lockStr.wrongPinMsg, { left }));
        }
        setTimeout(() => {
          setEnteredPin('');
          setMascotMood('sleep');
        }, 550);
      }
    }
  };

  const handleDelete = () => {
    if (isLockedOut) return;
    if (enteredPin.length > 0) {
      playSystemFeedback('quest', soundEnabled);
      const next = enteredPin.slice(0, -1);
      setEnteredPin(next);
      if (next.length === 0) setMascotMood('sleep');
      setErrorMsg(null);
    }
  };

  const handleVerifyRecovery = () => {
    if (!profile?.appLockRecoveryCode) {
      setRecoveryError(lockStr.noRecoveryCode);
      return;
    }
    if (verifyRecoveryCode(recoveryInput, profile.appLockRecoveryCode)) {
      onUpdateProfile?.({
        appLockPin: null,
        appLockPinHash: null,
        appLockSalt: null,
        appLockFailedAttempts: 0,
        appLockLockedUntilMs: null,
      });
      setForgotModalOpen(false);
      setMascotMood('happy');
      playSystemFeedback('rankUp', soundEnabled);
      onUnlock();
    } else {
      setRecoveryError(lockStr.badRecoveryCode);
    }
  };

  const openForgotModal = () => {
    setRecoveryInput('');
    setRecoveryError(null);
    setForgotModalOpen(true);
  };

  const isDark = theme.mode === 'dark';
  const surfaceBg = theme.background;

  return (
    <Modal visible animationType="fade" transparent={false}>
      <SafeAreaView style={[styles.container, { backgroundColor: surfaceBg }]}>
        <StatusBar barStyle="light-content" backgroundColor={theme.headerSurface} />

        {/* Top Ink Header with Mascot & Organic DripEdge (Mockup Login "И снова привет!") */}
        <View>
          <View style={[styles.inkTopBanner, { backgroundColor: theme.headerSurface }]}>
            <View style={styles.mascotsAndAvatarRow}>
              <Animated.View style={{ transform: [{ translateX: shakeAnim }] }}>
                <AwakenMascot
                  rankId={rankName.includes('M') ? 'M' : rankName.includes('SS') ? 'SS' : 'C'}
                  level={10}
                  mood={mascotMood}
                  size={74}
                  reduceMotion={reduceMotion}
                />
              </Animated.View>

              {avatarUri ? (
                <Image
                  source={{ uri: avatarUri }}
                  style={[styles.avatarImage, { borderColor: theme.headerAccent }]}
                />
              ) : null}
            </View>

            <Text style={[styles.welcomeTitle, { color: theme.onHeaderSurface }]}>
              {lockStr.welcomeBack}
            </Text>
            <Text style={[styles.hunterMeta, { color: theme.headerAccent }]} numberOfLines={1}>
              {displayName || 'HUNTER'} · {rankName}
            </Text>
          </View>

          <DripEdge
            seed={1}
            color={theme.headerSurface}
            bgColor={surfaceBg}
            height={28}
          />
        </View>

        {/* Center PIN Input Card Area */}
        <View style={styles.headerArea}>
          <Text style={[styles.instruction, { color: theme.text }]}>
            {isLockedOut
              ? fmt(lockStr.instructionLocked, { sec: remainingLockSec })
              : mascotMood === 'happy'
              ? lockStr.instructionAwake
              : lockStr.instructionPrompt}
          </Text>

          {/* Ink-Drop PIN Dots */}
          <BankPinDots
            pinLength={pinLength}
            filledCount={enteredPin.length}
            theme={theme}
            isError={Boolean(errorMsg) || isLockedOut}
            shakeAnim={shakeAnim}
            size={17}
          />

          {errorMsg ? (
            <View
              style={[
                styles.softErrorBadge,
                { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
              ]}
            >
              <Text style={[styles.errorText, { color: theme.onPrimaryContainer }]}>{errorMsg}</Text>
            </View>
          ) : (
            <View style={{ height: 28 }} />
          )}
        </View>

        {/* 3x4 PIN Keypad + Single Bottom Forgot PIN Button */}
        <View style={styles.keypadContainer}>
          <BankPinPad
            onDigitPress={handleKeyPress}
            onDeletePress={handleDelete}
            onClearLongPress={() => {
              setEnteredPin('');
              setErrorMsg(null);
              setMascotMood('sleep');
            }}
            leftActionType={
              hasBiometric && biometricEnabled ? 'biometric' : 'none'
            }
            leftActionLabel={
              hasBiometric && biometricEnabled ? lockStr.scanLabel : undefined
            }
            onLeftActionPress={
              hasBiometric && biometricEnabled
                ? () => handleBiometricAuth(false)
                : undefined
            }
            disabled={isLockedOut}
            theme={theme}
            soundEnabled={soundEnabled}
          />

          {/* Single Bottom Forgot PIN Button (Section 1.1: เก็บเฉพาะอันล่าง) */}
          <Pressable
            style={[
              styles.forgotBtn,
              { backgroundColor: theme.primaryContainer, borderColor: theme.outline },
            ]}
            onPress={openForgotModal}
          >
            <Text
              style={{
                color: theme.onPrimaryContainer,
                fontSize: 13.5,
                fontWeight: '900',
                textDecorationLine: 'underline',
              }}
            >
              {lockStr.forgotPin}
            </Text>
          </Pressable>
        </View>

        {/* Non-Destructive Forgot PIN Modal (Section 1.1: เอาปุ่มลบข้อมูลทั้งหมดออก) */}
        <Modal
          visible={forgotModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setForgotModalOpen(false)}
        >
          <View style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}>
            <View
              style={[
                styles.recoveryCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.outline,
                },
              ]}
            >
              <Text
                style={{
                  color: theme.onSurface,
                  fontSize: 18,
                  fontWeight: '900',
                  marginBottom: 6,
                }}
              >
                {lockStr.forgotTitle}
              </Text>

              <Text
                style={{
                  color: theme.textSecondary,
                  fontSize: 12.5,
                  lineHeight: 18,
                  marginBottom: 10,
                }}
              >
                {lockStr.forgotDesc}
              </Text>

              {/* Option 1: Unlock & Reset via Android Biometric / Screen Lock (Recommended in Section 1.1) */}
              {hasBiometric && (
                <View style={{ marginBottom: 12 }}>
                  <PillButton
                    label={lockStr.unlockBiometricBtn}
                    icon="scan"
                    variant="primary"
                    onPress={() => handleBiometricAuth(true)}
                  />
                </View>
              )}

              {/* Option 2: Recovery Code */}
              <Text
                style={{
                  color: theme.textSecondary,
                  fontSize: 12,
                  fontWeight: '800',
                  marginBottom: 6,
                }}
              >
                {lockStr.recoveryCodeLabel}
              </Text>

              <TextInput
                value={recoveryInput}
                onChangeText={(txt) => {
                  setRecoveryInput(txt.toUpperCase());
                  setRecoveryError(null);
                }}
                placeholder="AWK-XXXX-XXXX"
                placeholderTextColor={theme.placeholder}
                selectionColor={theme.outlineFocus}
                cursorColor={theme.outlineFocus}
                autoCapitalize="characters"
                style={[
                  styles.recoveryInput,
                  {
                    color: theme.onSurface,
                    backgroundColor: theme.surfaceVariant,
                    borderColor: theme.outline,
                  },
                ]}
              />

              {recoveryError && (
                <View
                  style={[
                    styles.softErrorBadge,
                    {
                      marginTop: 8,
                      backgroundColor: theme.primaryContainer,
                      borderColor: theme.outline,
                    },
                  ]}
                >
                  <Text style={[styles.errorText, { color: theme.onPrimaryContainer }]}>
                    {recoveryError}
                  </Text>
                </View>
              )}

              <View style={{ marginTop: 12 }}>
                <PillButton
                  label={lockStr.resetPinBtn}
                  variant="dark"
                  onPress={handleVerifyRecovery}
                />
              </View>

              <Pressable
                style={{ marginTop: 14, alignSelf: 'center', padding: 6 }}
                onPress={() => setForgotModalOpen(false)}
              >
                <Text
                  style={{
                    color: theme.textMuted,
                    fontSize: 13,
                    fontWeight: '800',
                  }}
                >
                  {strings.common.closeWindow}
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
  },
  inkTopBanner: {
    paddingTop: 16,
    paddingBottom: 8,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  mascotsAndAvatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  avatarImage: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: stroke,
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: '900',
    marginTop: 4,
    letterSpacing: 0.4,
  },
  hunterMeta: {
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 2,
  },
  headerArea: {
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  instruction: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 10,
    textAlign: 'center',
  },
  pinDotsRow: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 6,
  },
  pinDotOuter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  softErrorBadge: {
    marginTop: 6,
    borderWidth: 1.8,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  errorText: {
    fontSize: 11.5,
    fontWeight: '900',
    textAlign: 'center',
  },
  keypadContainer: {
    alignItems: 'center',
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  bankKeypadWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankKeypadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankKeyCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankKeyDigitText: {
    fontWeight: '900',
    includeFontPadding: false,
  },
  bankKeyUtility: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  backspaceIconBox: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: 2,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgotBtn: {
    marginTop: 14,
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: radius.chip,
    borderWidth: 2,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  recoveryCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radius.card,
    borderWidth: stroke,
    borderBottomWidth: stroke + 3,
    borderRightWidth: stroke + 3,
    padding: 20,
  },
  recoveryInput: {
    borderWidth: stroke,
    borderRadius: radius.input,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1.2,
    textAlign: 'center',
  },
});
