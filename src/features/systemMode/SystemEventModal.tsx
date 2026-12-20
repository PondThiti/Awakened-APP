import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppTheme, getSystemHudTokens, withAlpha } from '../../app/theme';
import { LanguageCode, SystemOverlayEvent } from '../../core/engine/types';
import { fmt, t } from '../../l10n/translations';
import { playSystemFeedback, triggerSelectionHaptic } from '../../services/soundService';
import { AppIcon, AppIconName } from '../components/AppIcons';

export interface SystemEventModalProps {
  event: SystemOverlayEvent | null;
  queueLength: number;
  theme: AppTheme;
  lang: LanguageCode;
  soundEnabled: boolean;
  hapticsEnabled?: boolean;
  reduceMotion: boolean;
  animationEnabled?: boolean;
  typewriterEnabled?: boolean;
  allowSkip?: boolean;
  playerLevel?: number;
  rankId?: string;
  rankName?: string;
  rankTitle?: string;
  onConfirm?: () => void;
  onSkip?: () => void;
  onDismiss: () => void;
  onSkipAll: () => void;
}

const EVENT_ICON_MAP: Record<SystemOverlayEvent['kind'], AppIconName> = {
  system_init: 'bolt',
  quest_new: 'quest',
  quest_complete: 'check',
  level_up: 'bolt',
  rank_up: 'crown',
  quest_deadline: 'clock',
  penalty: 'shield',
};

export const SystemEventModal: React.FC<SystemEventModalProps> = ({
  event,
  queueLength,
  theme,
  lang,
  soundEnabled,
  hapticsEnabled,
  reduceMotion,
  animationEnabled = true,
  typewriterEnabled = true,
  allowSkip = true,
  playerLevel,
  rankId,
  rankName,
  rankTitle,
  onConfirm,
  onSkip,
  onDismiss,
  onSkipAll,
}) => {
  const hud = getSystemHudTokens(theme);
  const sm = t(lang).systemMode;

  const effectiveHaptics = hapticsEnabled !== undefined ? hapticsEnabled : soundEnabled;
  const effectiveAnimation = !reduceMotion && animationEnabled;
  const effectiveTypewriter = effectiveAnimation && typewriterEnabled;

  const [revealedCount, setRevealedCount] = useState(0);
  const scaleAnim = useRef(new Animated.Value(0.92)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const lastSoundIdRef = useRef<string | null>(null);

  const fullText = event?.message ?? '';
  const isTypingDone = revealedCount >= fullText.length;

  useEffect(() => {
    if (!event) {
      setRevealedCount(0);
      return;
    }

    // Play mapped sound + haptics independently once per unique event ID
    if (lastSoundIdRef.current !== event.id) {
      lastSoundIdRef.current = event.id;
      playSystemFeedback(event.soundType, {
        soundEnabled,
        hapticsEnabled: effectiveHaptics,
      });
    }

    if (!effectiveAnimation) {
      scaleAnim.setValue(1);
      opacityAnim.setValue(1);
      setRevealedCount(event.message.length);
      return;
    }

    scaleAnim.setValue(0.92);
    opacityAnim.setValue(0);
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        speed: 22,
        bounciness: 6,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();

    if (!effectiveTypewriter) {
      setRevealedCount(event.message.length);
      return;
    }

    setRevealedCount(0);
    let idx = 0;
    const total = event.message.length;
    const step = total > 90 ? 2 : 1;
    const timer = setInterval(() => {
      idx = Math.min(total, idx + step);
      setRevealedCount(idx);
      if (idx >= total) {
        clearInterval(timer);
      }
    }, 22);

    return () => clearInterval(timer);
  }, [event, effectiveAnimation, effectiveTypewriter, soundEnabled, effectiveHaptics]);

  if (!event) return null;

  const isInitPopup = event.kind === 'system_init';
  const toneColor =
    event.accentTone === 'success'
      ? hud.success
      : event.accentTone === 'warning'
      ? hud.warning
      : event.accentTone === 'danger'
      ? hud.danger
      : hud.glowBorder;

  const displayedText = fullText.slice(0, revealedCount);
  const resolvedLevel = event.meta?.playerLevel ?? playerLevel;
  const resolvedRankId = event.meta?.rankId ?? rankId;
  const resolvedRankName = event.meta?.rankName ?? rankName;
  const resolvedRankTitle = event.meta?.rankTitle ?? rankTitle;

  const priorityLabel =
    event.priority === 'critical'
      ? sm.priorityCritical
      : event.priority === 'high'
      ? sm.priorityHigh
      : null;

  const handleConfirm = () => {
    triggerSelectionHaptic(effectiveHaptics);
    if (onConfirm) {
      onConfirm();
    } else {
      onDismiss();
    }
  };

  const handleSkip = () => {
    triggerSelectionHaptic(effectiveHaptics);
    if (onSkip) {
      onSkip();
    } else {
      onDismiss();
    }
  };

  return (
    <Modal
      visible={Boolean(event)}
      transparent
      animationType="none"
      onRequestClose={onDismiss}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: hud.backdrop }]}
        onPress={() => {
          if (!isTypingDone) {
            setRevealedCount(fullText.length);
          } else if (allowSkip) {
            onDismiss();
          }
        }}
      >
        <Animated.View
          style={[
            styles.hudFrame,
            {
              backgroundColor: hud.panelBg,
              borderColor: toneColor,
              shadowColor: toneColor,
              opacity: opacityAnim,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <Pressable onPress={(e) => e.stopPropagation()} style={{ gap: 12 }}>
            {/* Glowing Corner Brackets */}
            <View pointerEvents="none" style={[styles.cornerTL, { borderColor: toneColor }]} />
            <View pointerEvents="none" style={[styles.cornerTR, { borderColor: toneColor }]} />
            <View pointerEvents="none" style={[styles.cornerBL, { borderColor: toneColor }]} />
            <View pointerEvents="none" style={[styles.cornerBR, { borderColor: toneColor }]} />

            {/* Top HUD Header Strip */}
            <View style={[styles.topStrip, { borderBottomColor: withAlpha(toneColor, 0.35) }]}>
              <View style={styles.tagRow}>
                <View
                  style={[
                    styles.iconHex,
                    { backgroundColor: withAlpha(toneColor, 0.18), borderColor: toneColor },
                  ]}
                >
                  <AppIcon name={EVENT_ICON_MAP[event.kind]} size={15} color={toneColor} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sysHeader, { color: hud.textMuted }]} numberOfLines={1}>
                    {sm.hudHeaderTag}
                  </Text>
                  <Text style={[styles.codeTag, { color: toneColor }]} numberOfLines={1}>
                    [ {event.codeTag} ]
                  </Text>
                </View>
              </View>

              <View style={styles.badgeGroup}>
                {!isInitPopup && priorityLabel && (
                  <View
                    style={[
                      styles.queuePill,
                      { backgroundColor: withAlpha(toneColor, 0.18), borderColor: toneColor },
                    ]}
                  >
                    <Text style={{ color: toneColor, fontSize: 10, fontWeight: '900' }}>
                      {priorityLabel}
                    </Text>
                  </View>
                )}

                {queueLength > 1 && (
                  <View
                    style={[
                      styles.queuePill,
                      { backgroundColor: withAlpha(toneColor, 0.18), borderColor: toneColor },
                    ]}
                  >
                    <Text style={{ color: toneColor, fontSize: 10.5, fontWeight: '900' }}>
                      {fmt(sm.queueCounter, { current: 1, total: queueLength })}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* System Activation Rank & Level Readout (4.1) */}
            {isInitPopup && resolvedLevel !== undefined && resolvedRankId && (
              <View
                style={[
                  styles.initStatsStrip,
                  {
                    backgroundColor: hud.panelInner,
                    borderColor: withAlpha(toneColor, 0.45),
                  },
                ]}
              >
                <View style={styles.initStatCell}>
                  <Text style={[styles.initStatLabel, { color: hud.textMuted }]}>
                    {sm.initLevelLabel}
                  </Text>
                  <Text style={[styles.initStatValue, { color: toneColor }]}>
                    LV.{resolvedLevel}
                  </Text>
                </View>
                <View
                  style={[
                    styles.initStatDivider,
                    { backgroundColor: withAlpha(toneColor, 0.35) },
                  ]}
                />
                <View style={[styles.initStatCell, { flex: 1.5 }]}>
                  <Text style={[styles.initStatLabel, { color: hud.textMuted }]}>
                    {sm.initRankLabel}
                  </Text>
                  <Text
                    style={[styles.initStatValue, { color: hud.text }]}
                    numberOfLines={1}
                  >
                    RANK {resolvedRankId}
                    {resolvedRankName ? ` · ${resolvedRankName}` : ''}
                  </Text>
                  {resolvedRankTitle ? (
                    <Text
                      style={[styles.initRankSub, { color: toneColor }]}
                      numberOfLines={1}
                    >
                      {resolvedRankTitle}
                    </Text>
                  ) : null}
                </View>
              </View>
            )}

            {/* Title + Typewriter Message Body */}
            <Pressable
              onPress={() => {
                if (!isTypingDone) {
                  setRevealedCount(fullText.length);
                }
              }}
              style={[
                styles.messageBox,
                {
                  backgroundColor: hud.panelInner,
                  borderColor: withAlpha(toneColor, 0.35),
                },
              ]}
            >
              <Text style={[styles.eventTitle, { color: hud.text }]}>{event.title}</Text>
              <Text style={[styles.typewriterText, { color: hud.text }]}>
                {displayedText}
                {!isTypingDone ? ' ▍' : ''}
              </Text>

              {isTypingDone && event.detailLines && event.detailLines.length > 0 && (
                <View style={styles.detailList}>
                  {event.detailLines.map((line, i) => (
                    <Text key={i} style={[styles.detailLine, { color: toneColor }]}>
                      ▸ {line}
                    </Text>
                  ))}
                </View>
              )}

              {!isTypingDone && (
                <Text style={[styles.tapHint, { color: hud.textMuted }]}>
                  {sm.tapToRevealHint}
                </Text>
              )}
            </Pressable>

            {/* Action Controls: Explicit Confirm + Skip for System Activation, Queue Controls for Standard Events */}
            {isInitPopup ? (
              <View style={styles.actionRow}>
                {allowSkip && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={sm.skipBtn}
                    onPress={handleSkip}
                    style={[
                      styles.actionBtn,
                      {
                        backgroundColor: hud.secondaryBtnBg,
                        borderColor: withAlpha(toneColor, 0.5),
                      },
                    ]}
                  >
                    <Text style={{ color: hud.onSecondaryBtn, fontSize: 12.5, fontWeight: '800' }}>
                      {sm.skipBtn}
                    </Text>
                  </Pressable>
                )}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={sm.confirmBtn}
                  onPress={handleConfirm}
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: toneColor,
                      borderColor: toneColor,
                    },
                  ]}
                >
                  <Text style={{ color: hud.onBtn, fontSize: 13, fontWeight: '900' }}>
                    {sm.confirmBtn}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.actionRow}>
                {allowSkip && queueLength > 1 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={fmt(sm.skipAllBtn, { count: queueLength })}
                    onPress={() => {
                      triggerSelectionHaptic(effectiveHaptics);
                      onSkipAll();
                    }}
                    style={[
                      styles.actionBtn,
                      {
                        backgroundColor: hud.secondaryBtnBg,
                        borderColor: withAlpha(toneColor, 0.5),
                      },
                    ]}
                  >
                    <Text style={{ color: hud.onSecondaryBtn, fontSize: 12, fontWeight: '800' }}>
                      {fmt(sm.skipAllBtn, { count: queueLength })}
                    </Text>
                  </Pressable>
                )}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={queueLength > 1 ? sm.skipBtn : sm.ackBtn}
                  onPress={handleConfirm}
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: toneColor,
                      borderColor: toneColor,
                    },
                  ]}
                >
                  <Text style={{ color: hud.onBtn, fontSize: 13, fontWeight: '900' }}>
                    {queueLength > 1 ? sm.skipBtn : sm.ackBtn}
                  </Text>
                </Pressable>
              </View>
            )}
          </Pressable>
        </Animated.View>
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
  hudFrame: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    borderWidth: 2,
    padding: 16,
    elevation: 14,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    position: 'relative',
  },
  cornerTL: {
    position: 'absolute',
    top: -10,
    left: -10,
    width: 14,
    height: 14,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 4,
  },
  cornerTR: {
    position: 'absolute',
    top: -10,
    right: -10,
    width: 14,
    height: 14,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 4,
  },
  cornerBL: {
    position: 'absolute',
    bottom: -10,
    left: -10,
    width: 14,
    height: 14,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 4,
  },
  cornerBR: {
    position: 'absolute',
    bottom: -10,
    right: -10,
    width: 14,
    height: 14,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 4,
  },
  topStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  badgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconHex: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sysHeader: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  codeTag: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginTop: 1,
  },
  queuePill: {
    borderRadius: 999,
    borderWidth: 1.2,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  initStatsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1.2,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 12,
  },
  initStatCell: {
    flex: 1,
    gap: 2,
  },
  initStatDivider: {
    width: 1,
    height: 36,
  },
  initStatLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  initStatValue: {
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  initRankSub: {
    fontSize: 11,
    fontWeight: '800',
  },
  messageBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
    gap: 8,
  },
  eventTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  typewriterText: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 20,
    minHeight: 42,
  },
  detailList: {
    gap: 4,
    marginTop: 4,
  },
  detailLine: {
    fontSize: 12,
    fontWeight: '800',
  },
  tapHint: {
    fontSize: 10.5,
    fontWeight: '700',
    textAlign: 'right',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1.5,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
