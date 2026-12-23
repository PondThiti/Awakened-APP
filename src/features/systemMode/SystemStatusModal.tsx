import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { AppTheme, getSystemHudTokens, withAlpha } from '../../app/theme';
import {
  CharacterId,
  EmergencyQuestState,
  LanguageCode,
  LevelState,
  PlayerStatKey,
  PlayerStats,
  RankDef,
} from '../../core/engine/types';
import {
  DerivedSystemVitals,
  formatCountdownMMSS,
  getEmergencyRemainingSec,
  isEmergencyExpired,
} from '../../core/engine/systemModeEngine';
import { getStatRankProgress } from '../../core/engine/statRankEngine';
import { fmt, t } from '../../l10n/translations';
import { triggerSelectionHaptic } from '../../services/soundService';
import { AppIcon, AppIconName } from '../components/AppIcons';
import { SystemWindowFrame } from './SystemWindowFrame';

/** Bold white `+` cross icon above HP (matches docs/ref/status.png). */
const HpCrossSvg: React.FC<{ color: string; size?: number }> = ({ color, size = 18 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Rect x={9} y={3} width={6} height={18} rx={1} fill={color} />
    <Rect x={3} y={9} width={18} height={6} rx={1} fill={color} />
  </Svg>
);

/** Crisp white mana potion flask icon above MP (matches docs/ref/status.png). */
const MpFlaskSvg: React.FC<{ color: string; size?: number }> = ({ color, size = 18 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Rect x={9.2} y={2.5} width={5.6} height={2.4} rx={0.8} fill={color} />
    <Path
      d="M10 5.5 H14 V8.4 L18.2 13.5 C19.1 14.6 19.3 16.1 18.8 17.5 C18.1 19.4 16.4 20.8 14.3 20.8 H9.7 C7.6 20.8 5.9 19.4 5.2 17.5 C4.7 16.1 4.9 14.6 5.8 13.5 L10 8.4 Z"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinejoin="round"
    />
    <Path
      d="M7.3 15.2 H16.7 C17.1 16.3 16.9 17.4 16.1 18.2 C15.4 18.9 14.5 19.2 13.6 19.2 H10.4 C9.5 19.2 8.6 18.9 7.9 18.2 C7.1 17.4 6.9 16.3 7.3 15.2 Z"
      fill={color}
      fillOpacity={0.88}
    />
  </Svg>
);

/** Segmented circular dial icon above FATIGUE (matches docs/ref/status.png). */
const FatigueWheelSvg: React.FC<{ color: string; size?: number }> = ({ color, size = 22 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle
      cx={12}
      cy={12}
      r={8.5}
      fill="none"
      stroke={color}
      strokeWidth={3.2}
      strokeDasharray="3.3 2.04"
      strokeLinecap="butt"
    />
    <Circle cx={12} cy={12} r={4.3} fill="none" stroke={color} strokeWidth={1.2} strokeOpacity={0.7} />
  </Svg>
);

/**
 * Hollow holographic pill-capsule bar: thin crisp white-blue rounded outline
 * with a bright inner rounded fill bar inside.
 */
const SystemCapsuleBar: React.FC<{
  pct: number;
  borderColor: string;
  fillColor: string;
  trackBg: string;
  height?: number;
}> = ({ pct, borderColor, fillColor, trackBg, height = 10 }) => {
  const clamped = Math.min(100, Math.max(pct > 0 ? 4 : 0, Math.round(pct)));
  return (
    <View
      style={[
        styles.capsuleTrack,
        {
          height,
          borderColor,
          backgroundColor: trackBg,
        },
      ]}
    >
      {clamped > 0 && (
        <View
          style={[
            styles.capsuleFill,
            {
              width: `${clamped}%`,
              backgroundColor: fillColor,
            },
          ]}
        />
      )}
    </View>
  );
};

export interface SystemStatusModalProps {
  visible: boolean;
  displayName: string;
  characterId: CharacterId;
  levelState: LevelState;
  currentRank: RankDef;
  equippedTitle: string;
  jobName?: string;
  playerStats: PlayerStats;
  derivedVitals?: DerivedSystemVitals;
  isRestDay: boolean;
  penaltyShields: number;
  activeEmergencyQuest: EmergencyQuestState | null;
  theme: AppTheme;
  lang: LanguageCode;
  soundEnabled: boolean;
  reduceMotion?: boolean;
  animationEnabled?: boolean;
  typewriterEnabled?: boolean;
  onStartEmergency: () => void;
  onCompleteEmergency: () => void;
  onCancelEmergency: () => void;
  onClose: () => void;
}

const STAT_ICON_MAP: Record<PlayerStatKey, AppIconName> = {
  STR: 'dumbbell',
  VIT: 'heart',
  INT: 'brain',
  WIL: 'shield',
};

export const SystemStatusModal: React.FC<SystemStatusModalProps> = ({
  visible,
  displayName,
  levelState,
  currentRank,
  equippedTitle,
  jobName,
  playerStats,
  derivedVitals,
  isRestDay,
  penaltyShields,
  activeEmergencyQuest,
  theme,
  lang,
  soundEnabled,
  reduceMotion = false,
  animationEnabled = true,
  typewriterEnabled = true,
  onStartEmergency,
  onCompleteEmergency,
  onCancelEmergency,
  onClose,
}) => {
  const hud = getSystemHudTokens(theme);
  const strings = t(lang);
  const sm = strings.systemMode;
  const isTh = lang === 'th';

  const effectiveAnimation = !reduceMotion && animationEnabled;
  const effectiveTypewriter = effectiveAnimation && typewriterEnabled;

  const [openSeq, setOpenSeq] = useState(0);
  const [panelOpened, setPanelOpened] = useState(false);
  const [closing, setClosing] = useState(false);
  const [typedTagCount, setTypedTagCount] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());
  const wasVisibleRef = useRef(false);

  const statusTagLine = `${displayName.toUpperCase()} // RANK ${currentRank.id}`;

  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      setOpenSeq((s) => s + 1);
      setClosing(false);
      if (!effectiveAnimation) {
        setPanelOpened(true);
        setTypedTagCount(statusTagLine.length);
      } else {
        setPanelOpened(false);
        setTypedTagCount(effectiveTypewriter ? 0 : statusTagLine.length);
      }
    }
    wasVisibleRef.current = visible;
  }, [visible, effectiveAnimation, effectiveTypewriter, statusTagLine.length]);

  // Typewriter reveal for status readout header once per open
  useEffect(() => {
    if (!visible || !panelOpened) return;
    if (!effectiveTypewriter) {
      setTypedTagCount(statusTagLine.length);
      return;
    }
    let idx = 0;
    const total = statusTagLine.length;
    setTypedTagCount(0);
    const id = setInterval(() => {
      idx = Math.min(total, idx + 2);
      setTypedTagCount(idx);
      if (idx >= total) clearInterval(id);
    }, 18);
    return () => clearInterval(id);
  }, [visible, panelOpened, openSeq, effectiveTypewriter, statusTagLine]);

  // Only tick every 1s when an active emergency quest countdown is running AND modal is visible
  useEffect(() => {
    if (!visible || !activeEmergencyQuest) return;
    setNowMs(Date.now());
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [visible, activeEmergencyQuest]);

  const requestClose = useCallback(() => {
    if (closing) return;
    triggerSelectionHaptic(soundEnabled);
    if (!effectiveAnimation) {
      onClose();
      return;
    }
    setClosing(true);
  }, [closing, soundEnabled, effectiveAnimation, onClose]);

  const handleCloseDone = useCallback(() => {
    setClosing(false);
    onClose();
  }, [onClose]);

  const remainingSec = getEmergencyRemainingSec(activeEmergencyQuest, nowMs);
  const expired = isEmergencyExpired(activeEmergencyQuest, nowMs);

  const statRows = useMemo<Array<{ key: PlayerStatKey; desc: string; value: number }>>(
    () => [
      { key: 'STR', desc: sm.statStrDesc, value: playerStats.STR },
      { key: 'VIT', desc: sm.statVitDesc, value: playerStats.VIT },
      { key: 'INT', desc: sm.statIntDesc, value: playerStats.INT },
      { key: 'WIL', desc: sm.statWilDesc, value: playerStats.WIL },
    ],
    [playerStats, sm]
  );

  const xpPct = Math.min(100, Math.max(2, Math.round(levelState.progress * 100)));
  const resolvedJob = jobName?.trim() || sm.jobNone;

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={requestClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: hud.backdrop }]}
        onPress={requestClose}
      >
        <SystemWindowFrame
          hud={hud}
          openKey={`status_${openSeq}`}
          closing={closing}
          reduceMotion={reduceMotion}
          animationEnabled={animationEnabled}
          onOpenAnimationComplete={() => setPanelOpened(true)}
          onCloseAnimationComplete={handleCloseDone}
          maxWidth={430}
          maxHeight="88%"
        >
          <Pressable onPress={(e) => e.stopPropagation()} style={{ flexShrink: 1 }}>
            {/* Centered Thin-Bordered STATUS Header Box + Right Close Button (matches docs/ref/status.png) */}
            <View style={styles.headerRow}>
              <View style={{ width: theme.ui.controlHeight.sm }} />

              <View
                style={[
                  styles.statusTitleBox,
                  {
                    backgroundColor: withAlpha(hud.glowBorder, 0.06),
                    borderColor: withAlpha(hud.borderThin, 0.88),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusHeaderTitle,
                    {
                      color: hud.text,
                      fontSize: theme.ui.font.lg,
                      textShadowColor: withAlpha(hud.glowBorder, 0.78),
                    },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                >
                  {sm.statusHeader}
                </Text>
              </View>

              <Pressable
                onPress={requestClose}
                accessibilityRole="button"
                accessibilityLabel={strings.common.close}
                style={[
                  styles.closeBox,
                  {
                    minWidth: theme.ui.controlHeight.sm,
                    minHeight: theme.ui.controlHeight.sm,
                    backgroundColor: hud.secondaryBtnBg,
                    borderColor: withAlpha(hud.borderThin, 0.65),
                  },
                ]}
              >
                <Text style={{ color: hud.text, fontSize: 15, fontWeight: '900' }}>✕</Text>
              </Pressable>
            </View>

            {/* Player Display Name + Rank Typewriter Readout (uses player's own name) */}
            <Text style={[styles.typedSubline, { color: hud.accent }]} numberOfLines={1}>
              {statusTagLine.slice(0, typedTagCount)}
              {typedTagCount < statusTagLine.length ? ' ▍' : ''}
            </Text>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 12, paddingTop: 6, paddingBottom: 4 }}
            >
              {/* Hero Section: Huge Level Number + LEVEL label beside JOB & TITLE (open layout, matches status.png) */}
              <View style={styles.heroOpenSection}>
                <View style={styles.levelIdentityRow}>
                  <View style={styles.levelColumn}>
                    <Text
                      style={[
                        styles.bigLevelNumber,
                        {
                          color: hud.text,
                          fontSize: theme.ui.fontSize(46),
                          lineHeight: theme.ui.fontSize(52),
                          textShadowColor: withAlpha(hud.glowBorder, 0.65),
                        },
                      ]}
                    >
                      {levelState.level}
                    </Text>
                    <Text style={[styles.levelCaption, { color: withAlpha(hud.text, 0.88) }]}>
                      {sm.levelLabel}
                    </Text>
                  </View>

                  <View style={styles.identityMetaCol}>
                    <View style={styles.kvInlineRow}>
                      <Text style={[styles.kvLabel, { color: hud.textMuted }]}>
                        {sm.jobLabel}:
                      </Text>
                      <Text
                        style={[
                          styles.kvValue,
                          {
                            color: hud.text,
                            fontSize: theme.ui.font.body,
                            lineHeight: theme.ui.lineHeight.body,
                          },
                        ]}
                        numberOfLines={2}
                      >
                        {resolvedJob}
                      </Text>
                    </View>
                    <View style={styles.kvInlineRow}>
                      <Text style={[styles.kvLabel, { color: hud.textMuted }]}>
                        {sm.titleLabel}:
                      </Text>
                      <Text
                        style={[
                          styles.kvValue,
                          {
                            color: hud.text,
                            fontSize: theme.ui.font.body,
                            lineHeight: theme.ui.lineHeight.body,
                          },
                        ]}
                        numberOfLines={2}
                      >
                        {equippedTitle}
                      </Text>
                    </View>
                    <View style={styles.kvInlineRow}>
                      <Text style={[styles.kvLabel, { color: hud.textMuted }]}>
                        RANK:
                      </Text>
                      <Text
                        style={[
                          styles.kvValue,
                          {
                            color: hud.accent,
                            fontSize: theme.ui.font.sm,
                            lineHeight: theme.ui.lineHeight.sm,
                          },
                        ]}
                        numberOfLines={2}
                      >
                        {currentRank.id} · {currentRank.name}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Subtle Capsule EXP Bar */}
                <View style={{ gap: 4, marginTop: 8 }}>
                  <View style={styles.barHeaderRow}>
                    <Text style={{ color: hud.textMuted, fontSize: 10.5, fontWeight: '800', letterSpacing: 1 }}>
                      EXP {levelState.xpInLevel.toLocaleString()} / {levelState.xpToNext.toLocaleString()}
                    </Text>
                    <Text style={{ color: hud.accent, fontSize: 10.5, fontWeight: '900' }}>
                      {xpPct}%
                    </Text>
                  </View>
                  <SystemCapsuleBar
                    pct={xpPct}
                    borderColor={withAlpha(hud.borderThin, 0.72)}
                    fillColor={hud.glowCore}
                    trackBg={withAlpha(hud.panelFlat, 0.65)}
                    height={8}
                  />
                </View>
              </View>

              {/* Box 1: Thin-Bordered Vitals Section — HP (+ cross + capsule bar), MP (flask + capsule bar), FATIGUE (wheel) */}
              {derivedVitals && (
                <View
                  style={[
                    styles.sectionBox,
                    {
                      backgroundColor: withAlpha(hud.panelInner, 0.36),
                      borderColor: withAlpha(hud.borderThin, 0.78),
                    },
                  ]}
                >
                  <View style={styles.vitalsHeaderRow}>
                    <Text style={[styles.sectionTitle, { color: hud.textMuted }]}>
                      {sm.vitalsTitle}
                    </Text>
                    <View
                      style={[
                        styles.betaPill,
                        {
                          backgroundColor: withAlpha(hud.warning, 0.14),
                          borderColor: hud.warning,
                        },
                      ]}
                    >
                      <Text style={{ color: hud.warning, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 }}>
                        {strings.common.beta}
                      </Text>
                    </View>
                  </View>

                  {/* HP & MP side-by-side capsule blocks (wraps cleanly at XL / fontScale 1.3) */}
                  <View style={styles.vitalsCapsulesRow}>
                    {/* HP */}
                    <View style={styles.vitalCapsuleItem}>
                      <View style={styles.vitalIconCol}>
                        <HpCrossSvg color={hud.text} size={17} />
                        <Text style={[styles.vitalIconCaption, { color: hud.text }]}>
                          {sm.hpLabel}
                        </Text>
                      </View>
                      <View style={styles.vitalBarCol}>
                        <SystemCapsuleBar
                          pct={derivedVitals.hpPct}
                          borderColor={withAlpha(hud.borderThin, 0.88)}
                          fillColor={hud.glowCore}
                          trackBg={withAlpha(hud.panelFlat, 0.65)}
                          height={10}
                        />
                        <Text style={styles.vitalFractionText}>
                          <Text style={{ color: hud.text, fontWeight: '900' }}>
                            {derivedVitals.hp}
                          </Text>
                          <Text style={{ color: hud.textMuted, fontWeight: '700', fontSize: 10 }}>
                            /{derivedVitals.maxHp}
                          </Text>
                        </Text>
                      </View>
                    </View>

                    {/* MP */}
                    <View style={styles.vitalCapsuleItem}>
                      <View style={styles.vitalIconCol}>
                        <MpFlaskSvg color={hud.text} size={17} />
                        <Text style={[styles.vitalIconCaption, { color: hud.text }]}>
                          {sm.mpLabel}
                        </Text>
                      </View>
                      <View style={styles.vitalBarCol}>
                        <SystemCapsuleBar
                          pct={derivedVitals.mpPct}
                          borderColor={withAlpha(hud.borderThin, 0.88)}
                          fillColor={hud.glowCore}
                          trackBg={withAlpha(hud.panelFlat, 0.65)}
                          height={10}
                        />
                        <Text style={styles.vitalFractionText}>
                          <Text style={{ color: hud.text, fontWeight: '900' }}>
                            {derivedVitals.mp}
                          </Text>
                          <Text style={{ color: hud.textMuted, fontWeight: '700', fontSize: 10 }}>
                            /{derivedVitals.maxMp}
                          </Text>
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Fatigue Dial + Protection Status */}
                  <View
                    style={[
                      styles.fatigueRow,
                      { borderTopColor: withAlpha(hud.borderThin, 0.28) },
                    ]}
                  >
                    <View style={styles.inlineRow}>
                      <FatigueWheelSvg color={hud.text} size={20} />
                      <Text style={[styles.vitalLabel, { color: hud.textMuted }]}>
                        {sm.fatigueLabel}:
                      </Text>
                      <Text
                        style={{
                          color: derivedVitals.fatigue >= 60 ? hud.fatigueBar : hud.text,
                          fontSize: 14,
                          fontWeight: '900',
                        }}
                      >
                        {derivedVitals.fatigue}
                      </Text>
                    </View>

                    <View style={styles.inlineRow}>
                      <AppIcon
                        name={isRestDay ? 'leaf' : 'shield'}
                        size={13}
                        color={isRestDay ? hud.success : hud.textMuted}
                      />
                      <Text
                        style={{
                          color: isRestDay ? hud.success : hud.textMuted,
                          fontSize: 11,
                          fontWeight: '800',
                        }}
                        numberOfLines={1}
                      >
                        {isRestDay
                          ? sm.protectionRestActive
                          : fmt(sm.protectionShields, { count: penaltyShields })}
                      </Text>
                    </View>
                  </View>

                  <Text
                    style={{
                      color: hud.textMuted,
                      fontSize: 10.5,
                      lineHeight: 16,
                    }}
                  >
                    {sm.vitalsFormulaNote}
                  </Text>
                </View>
              )}

              {/* Box 2: Thin-Bordered Stats Grid with Crisp White Icons (STR / VIT / INT / WIL, matches status.png) */}
              <View
                style={[
                  styles.sectionBox,
                  {
                    backgroundColor: withAlpha(hud.panelInner, 0.36),
                    borderColor: withAlpha(hud.borderThin, 0.78),
                  },
                ]}
              >
                <View style={styles.statsTwoColGrid}>
                  {statRows.map((stat) => {
                    const info = getStatRankProgress(stat.value);
                    const pct = Math.min(100, Math.max(4, Math.round(info.progress * 100)));
                    return (
                      <View
                        key={stat.key}
                        style={[
                          styles.statCellOpen,
                          { borderColor: withAlpha(hud.borderThin, 0.22) },
                        ]}
                      >
                        <View style={styles.statCellTop}>
                          <View style={styles.inlineRow}>
                            <AppIcon name={STAT_ICON_MAP[stat.key]} size={16} color={hud.text} />
                            <Text style={[styles.statCode, { color: withAlpha(hud.text, 0.9) }]}>
                              {stat.key}:
                            </Text>
                            <Text style={[styles.statVal, { color: hud.text }]}>{info.value}</Text>
                          </View>
                          <View
                            style={[
                              styles.statRankPill,
                              {
                                backgroundColor: withAlpha(hud.glowBorder, 0.14),
                                borderColor: withAlpha(hud.borderThin, 0.72),
                              },
                            ]}
                          >
                            <Text style={{ color: hud.text, fontSize: 10, fontWeight: '900' }}>
                              {info.rank}
                            </Text>
                          </View>
                        </View>

                        <SystemCapsuleBar
                          pct={pct}
                          borderColor={withAlpha(hud.borderThin, 0.65)}
                          fillColor={hud.glowCore}
                          trackBg={withAlpha(hud.panelFlat, 0.6)}
                          height={7}
                        />

                        <View style={styles.barHeaderRow}>
                          <Text
                            style={{ color: hud.textMuted, fontSize: 10, fontWeight: '600', flex: 1 }}
                            numberOfLines={1}
                          >
                            {stat.desc}
                          </Text>
                          <Text style={{ color: hud.textMuted, fontSize: 10, fontWeight: '800' }}>
                            {info.isCapped
                              ? strings.profile.statMaxBadge
                              : `${info.value}/${info.nextThreshold}`}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Box 3: Thin-Bordered Timed Emergency Quest Panel */}
              <View
                style={[
                  styles.sectionBox,
                  {
                    backgroundColor: withAlpha(hud.panelInner, 0.36),
                    borderColor:
                      activeEmergencyQuest && !expired
                        ? hud.warning
                        : withAlpha(hud.borderThin, 0.72),
                  },
                ]}
              >
                <View style={styles.emgHeaderRow}>
                  <AppIcon
                    name="bolt"
                    size={15}
                    color={activeEmergencyQuest && !expired ? hud.warning : hud.accent}
                  />
                  <Text
                    style={[
                      styles.sectionTitle,
                      {
                        color: activeEmergencyQuest && !expired ? hud.warning : hud.accent,
                        flex: 1,
                      },
                    ]}
                  >
                    {sm.emergencySectionTitle}
                  </Text>
                </View>

                {activeEmergencyQuest && !expired ? (
                  <View style={{ gap: 8 }}>
                    <View style={styles.timerRow}>
                      <Text
                        style={{ color: hud.text, fontSize: 13.5, fontWeight: '900', flex: 1 }}
                      >
                        {isTh ? activeEmergencyQuest.titleTh : activeEmergencyQuest.titleEn}
                      </Text>
                      <View
                        style={[
                          styles.timerBadge,
                          {
                            backgroundColor: withAlpha(hud.warning, 0.16),
                            borderColor: hud.warning,
                          },
                        ]}
                      >
                        <Text style={{ color: hud.warning, fontSize: 12, fontWeight: '900' }}>
                          {fmt(sm.emergencyRemaining, {
                            time: formatCountdownMMSS(remainingSec),
                          })}
                        </Text>
                      </View>
                    </View>

                    <Text style={{ color: hud.textMuted, fontSize: 12, lineHeight: 19 }}>
                      {isTh ? activeEmergencyQuest.captionTh : activeEmergencyQuest.captionEn}
                    </Text>

                    <View style={styles.emgBtnRow}>
                      <Pressable
                        onPress={() => {
                          triggerSelectionHaptic(soundEnabled);
                          onCancelEmergency();
                        }}
                        style={[
                          styles.emgBtn,
                          {
                            minHeight: theme.ui.controlHeight.sm,
                            backgroundColor: hud.secondaryBtnBg,
                            borderColor: withAlpha(hud.borderThin, 0.55),
                          },
                        ]}
                      >
                        <Text style={{ color: hud.onSecondaryBtn, fontSize: 12, fontWeight: '800' }}>
                          {sm.emergencyCancelBtn}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          triggerSelectionHaptic(soundEnabled);
                          onCompleteEmergency();
                        }}
                        style={[
                          styles.emgBtn,
                          {
                            minHeight: theme.ui.controlHeight.sm,
                            backgroundColor: withAlpha(hud.success, 0.22),
                            borderColor: hud.success,
                          },
                        ]}
                      >
                        <Text style={{ color: hud.text, fontSize: 12.5, fontWeight: '900' }}>
                          {fmt(sm.emergencyCompleteBtn, { xp: activeEmergencyQuest.rewardXp })}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    <Text style={{ color: hud.textMuted, fontSize: 12, lineHeight: 19 }}>
                      {activeEmergencyQuest && expired
                        ? sm.emergencyExpiredMsg
                        : sm.emergencyNoPenaltyNote}
                    </Text>
                    <Pressable
                      onPress={() => {
                        triggerSelectionHaptic(soundEnabled);
                        onStartEmergency();
                      }}
                      style={[
                        styles.emgBtn,
                        {
                          minHeight: theme.ui.controlHeight.sm,
                          backgroundColor: withAlpha(hud.glowBorder, 0.18),
                          borderColor: hud.glowBorder,
                        },
                      ]}
                    >
                      <Text style={{ color: hud.text, fontSize: 12.5, fontWeight: '900' }}>
                        {sm.emergencyStartBtn}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>
            </ScrollView>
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
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusTitleBox: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1.2,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  statusHeaderTitle: {
    fontWeight: '900',
    letterSpacing: 4.5,
    textTransform: 'uppercase',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  closeBox: {
    borderWidth: 1.2,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typedSubline: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.6,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 2,
  },
  heroOpenSection: {
    paddingHorizontal: 6,
    paddingTop: 2,
    paddingBottom: 4,
  },
  levelIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  levelColumn: {
    minWidth: 74,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigLevelNumber: {
    fontWeight: '900',
    letterSpacing: 1,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 12,
  },
  levelCaption: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginTop: 1,
  },
  identityMetaCol: {
    flex: 1,
    gap: 5,
  },
  kvInlineRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  kvLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  kvValue: {
    fontWeight: '800',
    flexShrink: 1,
  },
  sectionBox: {
    borderWidth: 1,
    borderRadius: 2,
    padding: 12,
    gap: 9,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  vitalsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  betaPill: {
    borderWidth: 1,
    borderRadius: 2,
    paddingHorizontal: 7,
    paddingVertical: 1.5,
  },
  vitalsCapsulesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  vitalCapsuleItem: {
    flex: 1,
    minWidth: 124,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  vitalIconCol: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  vitalIconCaption: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  vitalBarCol: {
    flex: 1,
    gap: 3,
  },
  vitalFractionText: {
    fontSize: 11.5,
    textAlign: 'right',
    letterSpacing: 0.3,
  },
  capsuleTrack: {
    borderRadius: 999,
    borderWidth: 1.2,
    padding: 1.8,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  capsuleFill: {
    height: '100%',
    borderRadius: 999,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  vitalLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  barHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fatigueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  statsTwoColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCellOpen: {
    width: '47%',
    minWidth: 124,
    flexGrow: 1,
    borderBottomWidth: 1,
    paddingVertical: 5,
    gap: 5,
  },
  statCellTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  statCode: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  statRankPill: {
    borderWidth: 1,
    borderRadius: 2,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  statVal: {
    fontSize: 16,
    fontWeight: '900',
  },
  emgHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  timerBadge: {
    borderWidth: 1,
    borderRadius: 2,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  emgBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  emgBtn: {
    flex: 1,
    borderWidth: 1.2,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
});
