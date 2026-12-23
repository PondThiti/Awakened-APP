import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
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
import { SystemWindowFrame } from './SystemWindowFrame';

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

  const [panelOpened, setPanelOpened] = useState(false);
  const [revealedCount, setRevealedCount] = useState(0);
  const [closing, setClosing] = useState(false);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const lastSoundIdRef = useRef<string | null>(null);

  const fullText = event?.message ?? '';
  const isTypingDone = revealedCount >= fullText.length;

  // Reset state whenever a new event opens
  useEffect(() => {
    setClosing(false);
    pendingActionRef.current = null;

    if (!event) {
      setPanelOpened(false);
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
      setPanelOpened(true);
      setRevealedCount(event.message.length);
    } else {
      setPanelOpened(false);
      setRevealedCount(effectiveTypewriter ? 0 : event.message.length);
    }
  }, [event, effectiveAnimation, effectiveTypewriter, soundEnabled, effectiveHaptics]);

  // Typewriter runs once after panel expand animation finishes
  useEffect(() => {
    if (!event || !panelOpened) return;
    if (!effectiveTypewriter) {
      setRevealedCount(event.message.length);
      return;
    }

    let idx = 0;
    const total = event.message.length;
    setRevealedCount(0);
    const step = total > 90 ? 2 : 1;
    const timer = setInterval(() => {
      idx = Math.min(total, idx + step);
      setRevealedCount(idx);
      if (idx >= total) {
        clearInterval(timer);
      }
    }, 20);

    return () => clearInterval(timer);
  }, [event?.id, panelOpened, effectiveTypewriter, event?.message]);

  const triggerCloseWithAction = useCallback(
    (action: () => void) => {
      if (closing) return;
      triggerSelectionHaptic(effectiveHaptics);
      if (!effectiveAnimation) {
        action();
        return;
      }
      pendingActionRef.current = action;
      setClosing(true);
    },
    [closing, effectiveAnimation, effectiveHaptics]
  );

  const handleCloseAnimationComplete = useCallback(() => {
    const fn = pendingActionRef.current;
    pendingActionRef.current = null;
    setClosing(false);
    fn?.();
  }, []);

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

  const handleAccept = () => {
    triggerCloseWithAction(() => {
      if (onConfirm) onConfirm();
      else onDismiss();
    });
  };

  const handleDecline = () => {
    triggerCloseWithAction(() => {
      if (onSkip) onSkip();
      else onDismiss();
    });
  };

  const handleSkipAll = () => {
    triggerCloseWithAction(() => {
      onSkipAll();
    });
  };

  return (
    <Modal
      visible={Boolean(event)}
      transparent
      animationType="none"
      onRequestClose={() => triggerCloseWithAction(onDismiss)}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: hud.backdrop }]}
        onPress={() => {
          if (!isTypingDone) {
            setRevealedCount(fullText.length);
          } else if (allowSkip) {
            triggerCloseWithAction(onDismiss);
          }
        }}
      >
        <SystemWindowFrame
          hud={hud}
          toneColor={toneColor}
          openKey={event.id}
          closing={closing}
          reduceMotion={reduceMotion}
          animationEnabled={animationEnabled}
          onOpenAnimationComplete={() => setPanelOpened(true)}
          onCloseAnimationComplete={handleCloseAnimationComplete}
        >
          <Pressable onPress={(e) => e.stopPropagation()} style={{ gap: 12 }}>
            {/* Holographic System NOTIFICATION Header: Boxed "!" Icon + Boxed Uppercase Title */}
            <View style={styles.notifHeaderRow}>
              <View
                style={[
                  styles.bangBox,
                  {
                    backgroundColor: withAlpha(toneColor, 0.14),
                    borderColor: withAlpha(hud.borderThin, 0.9),
                  },
                ]}
              >
                <Text style={[styles.bangText, { color: toneColor }]}>!</Text>
              </View>

              <View
                style={[
                  styles.titleBox,
                  {
                    backgroundColor: withAlpha(toneColor, 0.08),
                    borderColor: withAlpha(hud.borderThin, 0.85),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.notifTitle,
                    {
                      color: hud.text,
                      fontSize: theme.ui.font.md,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {sm.notificationHeader}
                </Text>
              </View>
            </View>

            {/* Sub-strip: Code Tag + Priority + Queue Counter */}
            <View style={styles.metaStrip}>
              <Text style={[styles.codeTag, { color: toneColor }]} numberOfLines={1}>
                [ {event.codeTag} ]
              </Text>
              <View style={styles.badgeGroup}>
                {!isInitPopup && priorityLabel && (
                  <View
                    style={[
                      styles.queuePill,
                      { backgroundColor: withAlpha(toneColor, 0.16), borderColor: toneColor },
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
                      { backgroundColor: withAlpha(toneColor, 0.16), borderColor: toneColor },
                    ]}
                  >
                    <Text style={{ color: toneColor, fontSize: 10.5, fontWeight: '900' }}>
                      {fmt(sm.queueCounter, { current: 1, total: queueLength })}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* System Activation Rank & Level Readout */}
            {isInitPopup && resolvedLevel !== undefined && resolvedRankId && (
              <View
                style={[
                  styles.initStatsStrip,
                  {
                    backgroundColor: hud.panelInner,
                    borderColor: withAlpha(hud.borderThin, 0.45),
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
                    { backgroundColor: withAlpha(hud.borderThin, 0.35) },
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

            {/* Boxed Message Section with Typewriter Reveal */}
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
                  borderColor: withAlpha(hud.borderThin, 0.45),
                },
              ]}
            >
              <Text
                style={[
                  styles.eventTitle,
                  {
                    color: hud.text,
                    fontSize: theme.ui.font.md,
                    lineHeight: theme.ui.lineHeight.md,
                  },
                ]}
              >
                {event.title}
              </Text>
              <Text
                style={[
                  styles.typewriterText,
                  {
                    color: hud.text,
                    fontSize: theme.ui.font.body,
                    lineHeight: theme.ui.lineHeight.body,
                  },
                ]}
              >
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

            {/* Boxed Accept / Decline Buttons (>= 48dp touch targets) */}
            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={sm.acceptBtn}
                onPress={handleAccept}
                style={[
                  styles.actionBtn,
                  {
                    minHeight: theme.ui.controlHeight.md,
                    backgroundColor: toneColor,
                    borderColor: hud.glowCore,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.actionBtnText,
                    { color: hud.onBtn, fontSize: theme.ui.font.body },
                  ]}
                >
                  {sm.acceptBtn}
                </Text>
              </Pressable>

              {allowSkip && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    !isInitPopup && queueLength > 1
                      ? fmt(sm.skipAllBtn, { count: queueLength })
                      : sm.declineBtn
                  }
                  onPress={!isInitPopup && queueLength > 1 ? handleSkipAll : handleDecline}
                  style={[
                    styles.actionBtn,
                    {
                      minHeight: theme.ui.controlHeight.md,
                      backgroundColor: hud.secondaryBtnBg,
                      borderColor: withAlpha(hud.borderThin, 0.72),
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.actionBtnText,
                      { color: hud.onSecondaryBtn, fontSize: theme.ui.font.body },
                    ]}
                    numberOfLines={1}
                  >
                    {!isInitPopup && queueLength > 1
                      ? fmt(sm.skipAllBtn, { count: queueLength })
                      : sm.declineBtn}
                  </Text>
                </Pressable>
              )}
            </View>
          </Pressable>
        </SystemWindowFrame>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  notifHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bangBox: {
    width: 44,
    height: 44,
    borderWidth: 1.5,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bangText: {
    fontSize: 24,
    fontWeight: '900',
  },
  titleBox: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1.5,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  notifTitle: {
    fontWeight: '900',
    letterSpacing: 4,
    textTransform: 'uppercase',
  },
  metaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  codeTag: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.6,
    flexShrink: 1,
  },
  badgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  queuePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 3,
    borderWidth: 1,
  },
  initStatsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 3,
    paddingVertical: 9,
    paddingHorizontal: 10,
    gap: 10,
  },
  initStatCell: {
    flex: 1,
    gap: 2,
  },
  initStatDivider: {
    width: 1,
    alignSelf: 'stretch',
  },
  initStatLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  initStatValue: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  initRankSub: {
    fontSize: 11,
    fontWeight: '800',
  },
  messageBox: {
    borderWidth: 1,
    borderRadius: 3,
    padding: 14,
    gap: 8,
    minHeight: 104,
  },
  eventTitle: {
    fontWeight: '900',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  typewriterText: {
    fontWeight: '600',
    textAlign: 'center',
  },
  detailList: {
    marginTop: 4,
    gap: 4,
  },
  detailLine: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  tapHint: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  actionBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 3,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  actionBtnText: {
    fontWeight: '900',
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
});
