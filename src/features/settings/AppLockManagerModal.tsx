import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppTheme, radius, stroke } from '../../app/theme';
import { useAwakened } from '../../data/repository';
import { fmt, t } from '../../l10n/translations';
import { copyToClipboard } from '../../services/nativeBridge';
import {
  generatePinSalt,
  generateRecoveryCode,
  hashPin,
  isAppLockEnabled,
  verifyPin,
} from '../../core/utils/pinSecurity';
import { AppIcon } from '../components/AppIcons';
import { AnimatedPressable } from '../components/AnimatedComponents';
import { BankPinDots, BankPinPad } from '../components/AppLockScreen';

export const AppLockManagerModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}> = ({ visible, theme, onClose }) => {
  const { db, updateProfile, recordAppEvent } = useAwakened();
  const strings = t(db.profile.language);
  const st = strings.settings;
  const reduceMotion = db.profile.reduceEffects;
  const lockEnabled = isAppLockEnabled(db.profile);

  const [inputPin, setInputPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinLenChoice, setPinLenChoice] = useState<4 | 6>(
    db.profile.appLockPinLength ?? 4
  );
  const [step, setStep] = useState<
    'enter_pin' | 'confirm_pin' | 'show_recovery' | 'manage'
  >('enter_pin');
  const [generatedRecoveryCode, setGeneratedRecoveryCode] = useState<string | null>(
    null
  );
  const [copiedRecoveryCode, setCopiedRecoveryCode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [verifyCurrentPin, setVerifyCurrentPin] = useState('');
  const [pinVerified, setPinVerified] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setInputPin('');
    setConfirmPin('');
    setVerifyCurrentPin('');
    setPinVerified(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    setGeneratedRecoveryCode(null);
    setCopiedRecoveryCode(false);
    setPinLenChoice(db.profile.appLockPinLength ?? 4);
    setStep(lockEnabled ? 'manage' : 'enter_pin');
  }, [visible, lockEnabled, db.profile.appLockPinLength]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: theme.scrim }]}>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.outline },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <AppIcon name="lock" size={18} color={theme.secondary} />
              <Text style={[styles.title, { color: theme.text }]}>
                {st.appLockModalTitle}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Text style={{ color: theme.textMuted, fontSize: 16 }}>✕</Text>
            </Pressable>
          </View>

          {lockEnabled && step === 'manage' ? (
            <View style={{ marginTop: 12 }}>
              <View
                style={[
                  styles.banner,
                  {
                    backgroundColor: theme.successContainer,
                    borderColor: theme.success,
                  },
                ]}
              >
                <Text
                  style={{
                    color: theme.onSuccessContainer,
                    fontSize: 12,
                    fontWeight: '800',
                  }}
                >
                  {fmt(st.appLockActiveBannerTitle, {
                    digits: db.profile.appLockPinLength ?? 4,
                  })}
                </Text>
                <Text
                  style={{
                    color: theme.onSuccessContainer,
                    fontSize: 11,
                    marginTop: 2,
                  }}
                >
                  {st.appLockActiveBannerDesc}
                </Text>
              </View>

              {!pinVerified ? (
                <View style={{ alignItems: 'center' }}>
                  <Text
                    style={{
                      color: theme.textSecondary,
                      fontSize: 13,
                      fontWeight: '700',
                      marginBottom: 6,
                      textAlign: 'center',
                    }}
                  >
                    {fmt(st.enterCurrentPinPrompt, {
                      digits: db.profile.appLockPinLength ?? 4,
                    })}
                  </Text>

                  <BankPinDots
                    pinLength={(db.profile.appLockPinLength ?? 4) as 4 | 6}
                    filledCount={verifyCurrentPin.length}
                    theme={theme}
                    isError={Boolean(errorMsg)}
                    size={14}
                  />

                  {errorMsg ? (
                    <Text
                      style={{
                        color: theme.danger,
                        fontSize: 11,
                        fontWeight: '700',
                        textAlign: 'center',
                        marginVertical: 4,
                      }}
                    >
                      {errorMsg}
                    </Text>
                  ) : (
                    <View style={{ height: 18 }} />
                  )}

                  <View style={{ marginVertical: 6 }}>
                    <BankPinPad
                      compact
                      theme={theme}
                      soundEnabled={db.profile.soundEnabled}
                      leftActionType="clear"
                      leftActionLabel={strings.common.clear}
                      onLeftActionPress={() => {
                        setErrorMsg(null);
                        setVerifyCurrentPin('');
                      }}
                      onDeletePress={() => {
                        setErrorMsg(null);
                        setVerifyCurrentPin((p) => p.slice(0, -1));
                      }}
                      onClearLongPress={() => {
                        setErrorMsg(null);
                        setVerifyCurrentPin('');
                      }}
                      onDigitPress={(digit) => {
                        const targetLen = db.profile.appLockPinLength ?? 4;
                        setErrorMsg(null);
                        const next = verifyCurrentPin + digit;
                        if (next.length <= targetLen) {
                          setVerifyCurrentPin(next);
                          if (next.length === targetLen) {
                            if (verifyPin(next, db.profile)) {
                              setPinVerified(true);
                              setVerifyCurrentPin('');
                            } else {
                              setErrorMsg(st.incorrectPinError);
                              setTimeout(() => setVerifyCurrentPin(''), 450);
                            }
                          }
                        }
                      }}
                    />
                  </View>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[
                      styles.actionBtn,
                      {
                        backgroundColor: theme.errorContainer,
                        borderColor: theme.danger,
                      },
                    ]}
                    onPress={() => {
                      updateProfile({
                        appLockPin: null,
                        appLockPinHash: null,
                        appLockSalt: null,
                        appLockRecoveryCode: null,
                        appLockBiometricEnabled: false,
                        appLockFailedAttempts: 0,
                        appLockLockedUntilMs: null,
                      });
                      setSuccessMsg(st.appLockDisabledSuccess);
                      setTimeout(() => {
                        onClose();
                        setPinVerified(false);
                      }, 800);
                    }}
                  >
                    <Text
                      style={{
                        color: theme.onErrorContainer,
                        fontWeight: '900',
                        fontSize: 13,
                      }}
                    >
                      {st.disableAppLockBtn}
                    </Text>
                  </AnimatedPressable>

                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[
                      styles.actionBtn,
                      {
                        backgroundColor: theme.primary,
                        borderColor: theme.outline,
                      },
                    ]}
                    onPress={() => {
                      setStep('enter_pin');
                      setInputPin('');
                      setConfirmPin('');
                      setErrorMsg(null);
                    }}
                  >
                    <Text
                      style={{
                        color: theme.onPrimary,
                        fontWeight: '900',
                        fontSize: 13,
                      }}
                    >
                      {st.changePinBtn}
                    </Text>
                  </AnimatedPressable>

                  <AnimatedPressable
                    reduceMotion={reduceMotion}
                    style={[
                      styles.actionBtn,
                      {
                        backgroundColor: theme.warningContainer,
                        borderColor: theme.warning,
                      },
                    ]}
                    onPress={() => {
                      const newRecovery = generateRecoveryCode();
                      updateProfile({ appLockRecoveryCode: newRecovery });
                      setGeneratedRecoveryCode(newRecovery);
                      setCopiedRecoveryCode(false);
                      setStep('show_recovery');
                    }}
                  >
                    <Text
                      style={{
                        color: theme.onWarningContainer,
                        fontWeight: '900',
                        fontSize: 12,
                      }}
                    >
                      {st.genRecoveryBtn}
                    </Text>
                  </AnimatedPressable>

                  <Pressable
                    style={[
                      styles.biometricRow,
                      {
                        backgroundColor: theme.bgSecondary,
                        borderColor: theme.border,
                      },
                    ]}
                    onPress={() =>
                      updateProfile({
                        appLockBiometricEnabled: !db.profile.appLockBiometricEnabled,
                      })
                    }
                  >
                    <Text
                      style={{
                        color: theme.text,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {st.biometricToggleLabel}
                    </Text>
                    <Text
                      style={{
                        color: db.profile.appLockBiometricEnabled
                          ? theme.success
                          : theme.textMuted,
                        fontWeight: '800',
                        fontSize: 12,
                      }}
                    >
                      {db.profile.appLockBiometricEnabled
                        ? strings.common.on
                        : strings.common.off}
                    </Text>
                  </Pressable>

                  {successMsg && (
                    <Text
                      style={{
                        color: theme.success,
                        fontSize: 12,
                        fontWeight: '800',
                        textAlign: 'center',
                      }}
                    >
                      {successMsg}
                    </Text>
                  )}
                </View>
              )}
            </View>
          ) : step === 'show_recovery' && generatedRecoveryCode ? (
            <View style={{ marginTop: 14, gap: 10 }}>
              <View
                style={[
                  styles.recoveryBox,
                  {
                    backgroundColor: theme.warningContainer,
                    borderColor: theme.warning,
                  },
                ]}
              >
                <Text
                  style={{
                    color: theme.onWarningContainer,
                    fontSize: 12,
                    fontWeight: '900',
                  }}
                >
                  {st.recoveryCodeHeader}
                </Text>
                <Text
                  style={{
                    color: theme.onWarningContainer,
                    fontSize: 20,
                    fontWeight: '900',
                    letterSpacing: 1.5,
                    marginVertical: 4,
                  }}
                >
                  {generatedRecoveryCode}
                </Text>
                <Text
                  style={{
                    color: theme.onWarningContainer,
                    fontSize: 11,
                    textAlign: 'center',
                    lineHeight: 16,
                  }}
                >
                  {st.recoveryCodeWarn}
                </Text>
              </View>

              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: copiedRecoveryCode
                      ? theme.success
                      : theme.bgSecondary,
                    borderColor: copiedRecoveryCode
                      ? theme.success
                      : theme.outline,
                  },
                ]}
                onPress={() => {
                  copyToClipboard(generatedRecoveryCode);
                  setCopiedRecoveryCode(true);
                }}
              >
                <Text
                  style={{
                    color: copiedRecoveryCode ? theme.onSuccess : theme.secondary,
                    fontWeight: '900',
                    fontSize: 12,
                  }}
                >
                  {copiedRecoveryCode ? st.copiedRecoveryBtn : st.copyRecoveryBtn}
                </Text>
              </AnimatedPressable>

              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.actionBtn,
                  { backgroundColor: theme.primary, borderColor: theme.outline },
                ]}
                onPress={() => {
                  setGeneratedRecoveryCode(null);
                  onClose();
                }}
              >
                <Text
                  style={{
                    color: theme.onPrimary,
                    fontWeight: '900',
                    fontSize: 13,
                  }}
                >
                  {st.savedRecoveryDoneBtn}
                </Text>
              </AnimatedPressable>
            </View>
          ) : (
            <View style={{ marginTop: 12 }}>
              {step === 'enter_pin' && (
                <View style={styles.lenRow}>
                  {([4, 6] as const).map((len) => {
                    const active = pinLenChoice === len;
                    return (
                      <Pressable
                        key={len}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? theme.stateSelected
                              : theme.bgSecondary,
                            borderColor: active ? theme.outline : theme.border,
                          },
                        ]}
                        onPress={() => {
                          setPinLenChoice(len);
                          setInputPin('');
                          setConfirmPin('');
                        }}
                      >
                        <Text
                          style={{
                            color: active
                              ? theme.onStateSelected
                              : theme.textSecondary,
                            fontSize: 11.5,
                            fontWeight: active ? '900' : '700',
                          }}
                        >
                          {fmt(st.pinLenChoice, { len })}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              <Text
                style={{
                  color: theme.textSecondary,
                  fontSize: 13,
                  fontWeight: '700',
                  textAlign: 'center',
                  marginBottom: 4,
                }}
              >
                {step === 'enter_pin'
                  ? fmt(st.enterNewPinPrompt, { len: pinLenChoice })
                  : fmt(st.confirmNewPinPrompt, { len: pinLenChoice })}
              </Text>

              <BankPinDots
                pinLength={pinLenChoice}
                filledCount={(step === 'enter_pin' ? inputPin : confirmPin).length}
                theme={theme}
                isError={Boolean(errorMsg)}
                size={14}
              />

              {errorMsg ? (
                <Text
                  style={{
                    color: theme.danger,
                    fontSize: 11,
                    fontWeight: '700',
                    textAlign: 'center',
                    marginVertical: 4,
                  }}
                >
                  {errorMsg}
                </Text>
              ) : successMsg ? (
                <Text
                  style={{
                    color: theme.success,
                    fontSize: 12,
                    fontWeight: '800',
                    textAlign: 'center',
                    marginVertical: 4,
                  }}
                >
                  {successMsg}
                </Text>
              ) : (
                <View style={{ height: 18 }} />
              )}

              <View style={{ alignItems: 'center', marginVertical: 6 }}>
                <BankPinPad
                  compact
                  theme={theme}
                  soundEnabled={db.profile.soundEnabled}
                  leftActionType="clear"
                  leftActionLabel={strings.common.clear}
                  onLeftActionPress={() => {
                    setErrorMsg(null);
                    if (step === 'enter_pin') {
                      setInputPin('');
                    } else {
                      setConfirmPin('');
                    }
                  }}
                  onDeletePress={() => {
                    setErrorMsg(null);
                    if (step === 'enter_pin') {
                      setInputPin((p) => p.slice(0, -1));
                    } else {
                      setConfirmPin((p) => p.slice(0, -1));
                    }
                  }}
                  onClearLongPress={() => {
                    setErrorMsg(null);
                    if (step === 'enter_pin') {
                      setInputPin('');
                    } else {
                      setConfirmPin('');
                    }
                  }}
                  onDigitPress={(digit) => {
                    setErrorMsg(null);
                    if (step === 'enter_pin') {
                      const next = inputPin + digit;
                      if (next.length <= pinLenChoice) {
                        setInputPin(next);
                        if (next.length === pinLenChoice) {
                          setTimeout(() => setStep('confirm_pin'), 150);
                        }
                      }
                    } else {
                      const next = confirmPin + digit;
                      if (next.length <= pinLenChoice) {
                        setConfirmPin(next);
                        if (next.length === pinLenChoice) {
                          if (next === inputPin) {
                            const salt = generatePinSalt();
                            const pinHash = hashPin(inputPin, salt);
                            const recoveryCode = generateRecoveryCode();
                            updateProfile({
                              appLockPin: null,
                              appLockPinHash: pinHash,
                              appLockSalt: salt,
                              appLockPinLength: pinLenChoice,
                              appLockRecoveryCode: recoveryCode,
                              appLockBiometricEnabled: true,
                              appLockFailedAttempts: 0,
                              appLockLockedUntilMs: null,
                            });
                            recordAppEvent('event:applock_set', 1);
                            setGeneratedRecoveryCode(recoveryCode);
                            setCopiedRecoveryCode(false);
                            setInputPin('');
                            setConfirmPin('');
                            setStep('show_recovery');
                          } else {
                            setErrorMsg(st.pinMismatchError);
                            setTimeout(() => setConfirmPin(''), 450);
                          }
                        }
                      }
                    }
                  }}
                />
              </View>

              <Pressable
                style={{ marginTop: 8, alignItems: 'center', padding: 8 }}
                onPress={() => {
                  if (step === 'confirm_pin') {
                    setStep('enter_pin');
                    setConfirmPin('');
                  } else {
                    onClose();
                  }
                }}
              >
                <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                  {step === 'confirm_pin'
                    ? `← ${strings.common.back}`
                    : strings.common.cancel}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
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
  card: {
    width: '100%',
    maxWidth: 380,
    padding: 18,
    borderRadius: radius.card,
    borderWidth: stroke,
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
  },
  title: {
    fontSize: 16,
    fontWeight: '900',
  },
  banner: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  actionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
  biometricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  recoveryBox: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    gap: 6,
  },
  lenRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    paddingVertical: 5,
    paddingHorizontal: 14,
    borderRadius: radius.chip,
    borderWidth: 2,
  },
});
