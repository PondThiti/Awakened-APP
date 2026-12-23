import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
            {/* Holographic System Wide Letter-Spaced Boxed STATUS Header */}
            <View style={styles.headerRow}>
              <View
                style={[
                  styles.statusTitleBox,
                  {
                    backgroundColor: withAlpha(hud.glowBorder, 0.08),
                    borderColor: withAlpha(hud.borderThin, 0.85),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusHeaderTitle,
                    { color: hud.text, fontSize: theme.ui.font.lg },
                  ]}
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
                    borderColor: withAlpha(hud.borderThin, 0.72),
                  },
                ]}
              >
                <Text style={{ color: hud.text, fontSize: 15, fontWeight: '900' }}>✕</Text>
              </Pressable>
            </View>

            <Text style={[styles.typedSubline, { color: hud.accent }]} numberOfLines={1}>
              {statusTagLine.slice(0, typedTagCount)}
              {typedTagCount < statusTagLine.length ? ' ▍' : ''}
            </Text>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 10, paddingTop: 8, paddingBottom: 4 }}
            >
              {/* Box 1: Large Level Number + Job + Title + Rank + XP */}
              <View
                style={[
                  styles.sectionBox,
                  {
                    backgroundColor: hud.panelInner,
                    borderColor: withAlpha(hud.borderThin, 0.45),
                  },
                ]}
              >
                <View style={styles.levelIdentityRow}>
                  {/* Large Level Number Column */}
                  <View
                    style={[
                      styles.levelBox,
                      {
                        borderColor: withAlpha(hud.borderThin, 0.55),
                        backgroundColor: hud.panelFlat,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.bigLevelNumber,
                        { color: hud.text, fontSize: theme.ui.fontSize(38) },
                      ]}
                    >
                      {levelState.level}
                    </Text>
                    <Text style={[styles.levelCaption, { color: hud.accent }]}>
                      {sm.levelLabel}
                    </Text>
                  </View>

                  {/* Player Display Name, JOB, TITLE */}
                  <View style={styles.identityMetaCol}>
                    <View style={styles.kvRow}>
                      <Text style={[styles.kvLabel, { color: hud.textMuted }]}>
                        {sm.jobLabel}
                      </Text>
                      <Text
                        style={[styles.kvValue, { color: hud.text }]}
                        numberOfLines={1}
                      >
                        {resolvedJob}
                      </Text>
                    </View>
                    <View style={styles.kvRow}>
                      <Text style={[styles.kvLabel, { color: hud.textMuted }]}>
                        {sm.titleLabel}
                      </Text>
                      <Text
                        style={[styles.kvValue, { color: hud.accent }]}
                        numberOfLines={1}
                      >
                        {equippedTitle}
                      </Text>
                    </View>
                    <View style={styles.kvRow}>
                      <Text style={[styles.kvLabel, { color: hud.textMuted }]}>
                        RANK
                      </Text>
                      <Text
                        style={[styles.kvValue, { color: hud.text }]}
                        numberOfLines={1}
                      >
                        {currentRank.id} · {currentRank.name}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* EXP Bar */}
                <View style={{ gap: 4, marginTop: 8 }}>
                  <View style={styles.barHeaderRow}>
                    <Text style={{ color: hud.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>
                      EXP {levelState.xpInLevel.toLocaleString()} / {levelState.xpToNext.toLocaleString()}
                    </Text>
                    <Text style={{ color: hud.accent, fontSize: 11, fontWeight: '900' }}>
                      {xpPct}%
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.barTrack,
                      {
                        backgroundColor: hud.panelFlat,
                        borderColor: withAlpha(hud.borderThin, 0.45),
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.barFill,
                        { width: `${xpPct}%`, backgroundColor: hud.glowBorder },
                      ]}
                    />
                  </View>
                </View>
              </View>

              {/* Box 2: Derived HP / MP / FATIGUE Vitals (Marked Beta with Formula Attribution) */}
              {derivedVitals && (
                <View
                  style={[
                    styles.sectionBox,
                    {
                      backgroundColor: hud.panelInner,
                      borderColor: withAlpha(hud.borderThin, 0.45),
                    },
                  ]}
                >
                  <View style={styles.vitalsHeaderRow}>
                    <Text style={[styles.sectionTitle, { color: hud.accent }]}>
                      {sm.vitalsTitle}
                    </Text>
                    <View
                      style={[
                        styles.betaPill,
                        {
                          backgroundColor: withAlpha(hud.warning, 0.16),
                          borderColor: hud.warning,
                        },
                      ]}
                    >
                      <Text style={{ color: hud.warning, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 }}>
                        {strings.common.beta}
                      </Text>
                    </View>
                  </View>

                  {/* HP Bar */}
                  <View style={{ gap: 3 }}>
                    <View style={styles.barHeaderRow}>
                      <View style={styles.inlineRow}>
                        <AppIcon name="heart" size={13} color={hud.hpBar} />
                        <Text style={[styles.vitalLabel, { color: hud.text }]}>{sm.hpLabel}</Text>
                      </View>
                      <Text style={{ color: hud.text, fontSize: 12, fontWeight: '900' }}>
                        {derivedVitals.hp} / {derivedVitals.maxHp}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.barTrack,
                        {
                          backgroundColor: hud.panelFlat,
                          borderColor: withAlpha(hud.borderThin, 0.4),
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.barFill,
                          { width: `${derivedVitals.hpPct}%`, backgroundColor: hud.hpBar },
                        ]}
                      />
                    </View>
                  </View>

                  {/* MP Bar */}
                  <View style={{ gap: 3 }}>
                    <View style={styles.barHeaderRow}>
                      <View style={styles.inlineRow}>
                        <AppIcon name="bolt" size={13} color={hud.mpBar} />
                        <Text style={[styles.vitalLabel, { color: hud.text }]}>{sm.mpLabel}</Text>
                      </View>
                      <Text style={{ color: hud.text, fontSize: 12, fontWeight: '900' }}>
                        {derivedVitals.mp} / {derivedVitals.maxMp}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.barTrack,
                        {
                          backgroundColor: hud.panelFlat,
                          borderColor: withAlpha(hud.borderThin, 0.4),
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.barFill,
                          { width: `${derivedVitals.mpPct}%`, backgroundColor: hud.mpBar },
                        ]}
                      />
                    </View>
                  </View>

                  {/* Fatigue Meter + Protection Status */}
                  <View style={styles.fatigueRow}>
                    <View style={styles.inlineRow}>
                      <AppIcon name="fire" size={13} color={hud.fatigueBar} />
                      <Text style={[styles.vitalLabel, { color: hud.textMuted }]}>
                        {sm.fatigueLabel}:
                      </Text>
                      <Text style={{ color: hud.fatigueBar, fontSize: 12.5, fontWeight: '900' }}>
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

                  <Text style={{ color: hud.textMuted, fontSize: 10.5, lineHeight: 15 }}>
                    {sm.vitalsFormulaNote}
                  </Text>
                </View>
              )}

              {/* Box 3: Stats Grid with Icons (STR / VIT / INT / WIL) */}
              <View
                style={[
                  styles.sectionBox,
                  {
                    backgroundColor: hud.panelInner,
                    borderColor: withAlpha(hud.borderThin, 0.45),
                  },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: hud.accent }]}>
                  {sm.attributesLabel}
                </Text>
                <View style={styles.statsTwoColGrid}>
                  {statRows.map((stat) => {
                    const info = getStatRankProgress(stat.value);
                    const pct = Math.min(100, Math.max(4, Math.round(info.progress * 100)));
                    return (
                      <View
                        key={stat.key}
                        style={[
                          styles.statCellBox,
                          {
                            backgroundColor: hud.panelFlat,
                            borderColor: withAlpha(hud.borderThin, 0.35),
                          },
                        ]}
                      >
                        <View style={styles.statCellTop}>
                          <View style={styles.inlineRow}>
                            <AppIcon name={STAT_ICON_MAP[stat.key]} size={15} color={hud.accent} />
                            <Text style={[styles.statCode, { color: hud.accent }]}>
                              {stat.key}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.statRankPill,
                              {
                                backgroundColor: withAlpha(hud.glowBorder, 0.16),
                                borderColor: hud.glowBorder,
                              },
                            ]}
                          >
                            <Text style={{ color: hud.text, fontSize: 10.5, fontWeight: '900' }}>
                              {info.rank}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.barHeaderRow}>
                          <Text style={[styles.statVal, { color: hud.text }]}>{info.value}</Text>
                          <Text style={{ color: hud.textMuted, fontSize: 10.5, fontWeight: '800' }}>
                            {info.isCapped
                              ? strings.profile.statMaxBadge
                              : `/ ${info.nextThreshold}`}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.barTrack,
                            {
                              height: 6,
                              backgroundColor: hud.panelInner,
                              borderColor: withAlpha(hud.borderThin, 0.35),
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.barFill,
                              { width: `${pct}%`, backgroundColor: hud.glowBorder },
                            ]}
                          />
                        </View>
                        <Text
                          style={{ color: hud.textMuted, fontSize: 10, fontWeight: '600' }}
                          numberOfLines={1}
                        >
                          {stat.desc}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Box 4: Timed Emergency Quest Panel */}
              <View
                style={[
                  styles.sectionBox,
                  {
                    backgroundColor: hud.panelInner,
                    borderColor:
                      activeEmergencyQuest && !expired
                        ? hud.warning
                        : withAlpha(hud.borderThin, 0.45),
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
                            backgroundColor: withAlpha(hud.warning, 0.18),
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

                    <Text style={{ color: hud.textMuted, fontSize: 12, lineHeight: 18 }}>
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
                            backgroundColor: hud.success,
                            borderColor: hud.success,
                          },
                        ]}
                      >
                        <Text style={{ color: hud.onBtn, fontSize: 12.5, fontWeight: '900' }}>
                          {fmt(sm.emergencyCompleteBtn, { xp: activeEmergencyQuest.rewardXp })}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    <Text style={{ color: hud.textMuted, fontSize: 12, lineHeight: 17 }}>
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
                          backgroundColor: hud.btnBg,
                          borderColor: hud.glowCore,
                        },
                      ]}
                    >
                      <Text style={{ color: hud.onBtn, fontSize: 12.5, fontWeight: '900' }}>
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
    gap: 10,
  },
  statusTitleBox: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1.5,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  statusHeaderTitle: {
    fontWeight: '900',
    letterSpacing: 5,
    textTransform: 'uppercase',
  },
  closeBox: {
    borderWidth: 1.5,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typedSubline: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 2,
  },
  sectionBox: {
    borderWidth: 1,
    borderRadius: 3,
    padding: 11,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  levelIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  levelBox: {
    minWidth: 82,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1.2,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigLevelNumber: {
    fontWeight: '900',
    letterSpacing: 1,
  },
  levelCaption: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 2,
    marginTop: 2,
  },
  identityMetaCol: {
    flex: 1,
    gap: 6,
  },
  kvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  kvLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  kvValue: {
    fontSize: 12.5,
    fontWeight: '900',
    flexShrink: 1,
    textAlign: 'right',
  },
  vitalsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  betaPill: {
    borderWidth: 1,
    borderRadius: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  vitalLabel: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  barHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  barTrack: {
    height: 8,
    borderRadius: 2,
    borderWidth: 1,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 1,
  },
  fatigueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  statsTwoColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statCellBox: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
  },
  statCellTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  statCode: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  statRankPill: {
    borderWidth: 1,
    borderRadius: 3,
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
    borderRadius: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  emgBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  emgBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
});
