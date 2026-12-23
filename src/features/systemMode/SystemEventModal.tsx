import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { AppTheme, getSystemHudTokens, withAlpha } from '../../app/theme';
import { LanguageCode, SystemOverlayEvent } from '../../core/engine/types';
import { fmt, t } from '../../l10n/translations';
import { playSystemFeedback, triggerSelectionHaptic } from '../../services/soundService';
import { SystemWindowFrame } from './SystemWindowFrame';

/**
 * Holographic circled exclamation icon `(!)` inside the NOTIFICATION square box.
 */
const NotifCircleBangSvg: React.FC<{ glowColor: string; coreColor: string; size?: number }> = ({
  glowColor,
  coreColor,
  size = 28,
}) => (
  <Svg width={size} height={size} viewBox="0 0 32 32">
    {/* Soft electric cyan halo */}
    <Circle cx={16} cy={16} r={12} stroke={glowColor} strokeWidth={4} strokeOpacity={0.34} fill="none" />
    {/* Crisp bright circle */}
    <Circle cx={16} cy={16} r={12} stroke={coreColor} strokeWidth={2} fill="none" />
    {/* Exclamation stem */}
    <Rect x={14.6} y={8.2} width={2.8} height={10.4} rx={1.4} fill={coreColor} />
    {/* Exclamation dot */}
    <Circle cx={16} cy={22.4} r={1.65} fill={coreColor} />
  </Svg>
);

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
          <Pressable onPress={(e) => e.stopPropagation()} style={styles.innerContent}>
            {/* Holographic System NOTIFICATION Header: Square Boxed "(!)" + Wide Boxed "NOTIFICATION" */}
            <View style={styles.notifHeaderRow}>
              <View
                style={[
                  styles.bangBox,
                  {
                    backgroundColor: withAlpha(toneColor, 0.08),
                    borderColor: withAlpha(hud.borderThin, 0.88),
                  },
                ]}
              >
                <NotifCircleBangSvg glowColor={toneColor} coreColor={hud.glowCore} />
              </View>

              <View
                style={[
                  styles.titleBox,
                  {
                    backgroundColor: withAlpha(toneColor, 0.06),
                    borderColor: withAlpha(hud.borderThin, 0.88),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.notifTitle,
                    {
                      color: hud.text,
                      fontSize: theme.ui.font.md,
                      textShadowColor: withAlpha(toneColor, 0.85),
                    },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                >
                  {sm.notificationHeader}
                </Text>
              </View>
            </View>

            {/* Open Holographic Message Chamber (matches reference: centered glowing text on dark navy) */}
            <Pressable
              onPress={() => {
                if (!isTypingDone) {
                  setRevealedCount(fullText.length);
                }
              }}
              style={styles.messageChamber}
            >
              {/* Subtle event code + priority/queue indicator */}
              <View style={styles.metaStrip}>
                <Text style={[styles.codeTag, { color: withAlpha(toneColor, 0.92) }]} numberOfLines={1}>
                  [ {event.codeTag} ]
                </Text>
                {!isInitPopup && priorityLabel && (
                  <View
                    style={[
                      styles.queuePill,
                      { backgroundColor: withAlpha(toneColor, 0.14), borderColor: toneColor },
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
                      { backgroundColor: withAlpha(toneColor, 0.14), borderColor: toneColor },
                    ]}
                  >
                    <Text style={{ color: toneColor, fontSize: 10.5, fontWeight: '900' }}>
                      {fmt(sm.queueCounter, { current: 1, total: queueLength })}
                    </Text>
                  </View>
                )}
              </View>

              {event.title ? (
                <Text
                  style={[
                    styles.eventTitle,
                    {
                      color: hud.glowCore,
                      fontSize: theme.ui.font.md,
                      lineHeight: theme.ui.lineHeight.md,
                      textShadowColor: withAlpha(toneColor, 0.72),
                    },
                  ]}
                >
                  {event.title}
                </Text>
              ) : null}

              <Text
                style={[
                  styles.typewriterText,
                  {
                    color: hud.text,
                    fontSize: theme.ui.font.body,
                    lineHeight: theme.ui.lineHeight.body,
                    textShadowColor: withAlpha(toneColor, 0.55),
                  },
                ]}
              >
                {displayedText}
                {!isTypingDone ? ' ▍' : ''}
              </Text>

              {isTypingDone && event.detailLines && event.detailLines.length > 0 && (
                <View
                  style={[
                    styles.detailList,
                    {
                      backgroundColor: withAlpha(hud.panelInner, 0.45),
                      borderColor: withAlpha(hud.borderThin, 0.42),
                    },
                  ]}
                >
                  {event.detailLines.map((line, i) => (
                    <Text
                      key={i}
                      style={[
                        styles.detailLine,
                        { color: toneColor, lineHeight: theme.ui.lineHeight.sm },
                      ]}
                    >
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

            {/* System Activation Rank & Level Readout */}
            {isInitPopup && resolvedLevel !== undefined && resolvedRankId && (
              <View
                style={[
                  styles.initStatsStrip,
                  {
                    backgroundColor: withAlpha(hud.panelInner, 0.48),
                    borderColor: withAlpha(hud.borderThin, 0.55),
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
                    { backgroundColor: withAlpha(hud.borderThin, 0.4) },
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

            {/* Thin-Bordered Holographic Accept / Decline Buttons (>= 48dp touch targets) */}
            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={sm.acceptBtn}
                onPress={handleAccept}
                style={[
                  styles.actionBtn,
                  {
                    minHeight: theme.ui.controlHeight.md,
                    backgroundColor: withAlpha(toneColor, 0.2),
                    borderColor: toneColor,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.actionBtnText,
                    {
                      color: hud.text,
                      fontSize: theme.ui.font.body,
                      textShadowColor: withAlpha(toneColor, 0.7),
                    },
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
                      borderColor: withAlpha(hud.borderThin, 0.65),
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
  innerContent: {
    gap: 14,
    paddingTop: 6,
    paddingBottom: 2,
  },
  notifHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 2,
  },
  bangBox: {
    width: 48,
    height: 48,
    borderWidth: 1.2,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBox: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1.2,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  notifTitle: {
    fontWeight: '900',
    letterSpacing: 3.2,
    textTransform: 'uppercase',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  metaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  codeTag: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  queuePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 2,
    borderWidth: 1,
  },
  messageChamber: {
    paddingVertical: 14,
    paddingHorizontal: 8,
    gap: 10,
    minHeight: 112,
    justifyContent: 'center',
    alignItems: 'center',
  },
  eventTitle: {
    fontWeight: '900',
    letterSpacing: 0.6,
    textAlign: 'center',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  typewriterText: {
    fontWeight: '600',
    textAlign: 'center',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  detailList: {
    marginTop: 6,
    width: '100%',
    borderWidth: 1,
    borderRadius: 2,
    paddingVertical: 8,
    paddingHorizontal: 10,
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
  initStatsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 2,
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
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  actionBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 2,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  actionBtnText: {
    fontWeight: '900',
    letterSpacing: 2,
    textTransform: 'uppercase',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
});
