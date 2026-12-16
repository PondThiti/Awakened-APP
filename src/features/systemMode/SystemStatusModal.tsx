import React, { useEffect, useState } from 'react';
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
  formatCountdownMMSS,
  getEmergencyRemainingSec,
  isEmergencyExpired,
} from '../../core/engine/systemModeEngine';
import { fmt, t } from '../../l10n/translations';
import { triggerSelectionHaptic } from '../../services/soundService';
import { AppIcon } from '../components/AppIcons';
import { CharacterSvg } from '../characters/CharacterSvg';

export interface SystemStatusModalProps {
  visible: boolean;
  displayName: string;
  characterId: CharacterId;
  levelState: LevelState;
  currentRank: RankDef;
  equippedTitle: string;
  playerStats: PlayerStats;
  isRestDay: boolean;
  penaltyShields: number;
  activeEmergencyQuest: EmergencyQuestState | null;
  theme: AppTheme;
  lang: LanguageCode;
  soundEnabled: boolean;
  onStartEmergency: () => void;
  onCompleteEmergency: () => void;
  onCancelEmergency: () => void;
  onClose: () => void;
}

export const SystemStatusModal: React.FC<SystemStatusModalProps> = ({
  visible,
  displayName,
  characterId,
  levelState,
  currentRank,
  equippedTitle,
  playerStats,
  isRestDay,
  penaltyShields,
  activeEmergencyQuest,
  theme,
  lang,
  soundEnabled,
  onStartEmergency,
  onCompleteEmergency,
  onCancelEmergency,
  onClose,
}) => {
  const hud = getSystemHudTokens(theme);
  const strings = t(lang);
  const sm = strings.systemMode;
  const isTh = lang === 'th';

  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (!visible || !activeEmergencyQuest) return;
    setNowMs(Date.now());
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [visible, activeEmergencyQuest]);

  const remainingSec = getEmergencyRemainingSec(activeEmergencyQuest, nowMs);
  const expired = isEmergencyExpired(activeEmergencyQuest, nowMs);

  const statRows: Array<{ key: PlayerStatKey; desc: string; value: number }> = [
    { key: 'STR', desc: sm.statStrDesc, value: playerStats.STR },
    { key: 'VIT', desc: sm.statVitDesc, value: playerStats.VIT },
    { key: 'INT', desc: sm.statIntDesc, value: playerStats.INT },
    { key: 'WIL', desc: sm.statWilDesc, value: playerStats.WIL },
  ];
  const maxStat = Math.max(20, ...statRows.map((s) => s.value));
  const xpPct = Math.min(100, Math.max(2, Math.round(levelState.progress * 100)));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: hud.backdrop }]}
        onPress={onClose}
      >
        <Pressable
          style={[
            styles.hudFrame,
            {
              backgroundColor: hud.panelBg,
              borderColor: hud.glowBorder,
              shadowColor: hud.glowBorder,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <View style={[styles.headerRow, { borderBottomColor: withAlpha(hud.glowBorder, 0.35) }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.headerMeta, { color: hud.textMuted }]}>
                {sm.hudHeaderTag}
              </Text>
              <Text style={[styles.headerTitle, { color: hud.accent }]}>
                [ {sm.statusTitle} ]
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={[
                styles.closePill,
                {
                  backgroundColor: hud.secondaryBtnBg,
                  borderColor: withAlpha(hud.glowBorder, 0.5),
                },
              ]}
            >
              <Text style={{ color: hud.text, fontSize: 13, fontWeight: '900' }}>✕</Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingTop: 10, paddingBottom: 4 }}
          >
            {/* Identity + Level + Title */}
            <View
              style={[
                styles.sectionBox,
                {
                  backgroundColor: hud.panelInner,
                  borderColor: withAlpha(hud.glowBorder, 0.35),
                },
              ]}
            >
              <View style={styles.identityRow}>
                <View
                  style={[
                    styles.avatarFrame,
                    {
                      backgroundColor: hud.glowSoft,
                      borderColor: hud.glowBorder,
                    },
                  ]}
                >
                  <CharacterSvg
                    characterId={characterId}
                    mood={isRestDay ? 'sleep' : 'proud'}
                    rankId={currentRank.id}
                    level={levelState.level}
                    size={54}
                    includeParticles={false}
                    includeShadow={false}
                  />
                </View>

                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.playerName, { color: hud.text }]} numberOfLines={1}>
                    {displayName}
                  </Text>
                  <Text style={{ color: hud.accent, fontSize: 12.5, fontWeight: '900' }}>
                    LV.{levelState.level} · RANK {currentRank.id} ({currentRank.name})
                  </Text>
                  <Text style={{ color: hud.textMuted, fontSize: 11, fontWeight: '800' }}>
                    {sm.titleLabel}: « {equippedTitle} »
                  </Text>
                </View>
              </View>

              {/* XP Bar */}
              <View style={{ gap: 4, marginTop: 6 }}>
                <View style={styles.xpLabelRow}>
                  <Text style={{ color: hud.textMuted, fontSize: 10.5, fontWeight: '800' }}>
                    EXP {levelState.xpInLevel} / {levelState.xpToNext}
                  </Text>
                  <Text style={{ color: hud.accent, fontSize: 10.5, fontWeight: '900' }}>
                    {xpPct}%
                  </Text>
                </View>
                <View
                  style={[
                    styles.barTrack,
                    {
                      backgroundColor: hud.panelFlat,
                      borderColor: withAlpha(hud.glowBorder, 0.4),
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${xpPct}%`,
                        backgroundColor: hud.glowBorder,
                      },
                    ]}
                  />
                </View>
              </View>

              {/* Safety Protection Row */}
              <View style={styles.protectionRow}>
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
                >
                  {isRestDay
                    ? sm.protectionRestActive
                    : fmt(sm.protectionShields, { count: penaltyShields })}
                </Text>
              </View>
            </View>

            {/* STR / VIT / INT / WIL Attributes */}
            <View
              style={[
                styles.sectionBox,
                {
                  backgroundColor: hud.panelInner,
                  borderColor: withAlpha(hud.glowBorder, 0.35),
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: hud.accent }]}>
                {sm.attributesLabel}
              </Text>
              <View style={{ gap: 9 }}>
                {statRows.map((stat) => {
                  const pct = Math.min(100, Math.max(8, Math.round((stat.value / maxStat) * 100)));
                  return (
                    <View key={stat.key} style={{ gap: 3 }}>
                      <View style={styles.statHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                          <Text style={[styles.statCode, { color: hud.accent }]}>{stat.key}</Text>
                          <Text
                            style={{ color: hud.textMuted, fontSize: 11, fontWeight: '700', flex: 1 }}
                            numberOfLines={1}
                          >
                            {stat.desc}
                          </Text>
                        </View>
                        <Text style={[styles.statVal, { color: hud.text }]}>{stat.value}</Text>
                      </View>
                      <View
                        style={[
                          styles.barTrack,
                          {
                            backgroundColor: hud.panelFlat,
                            borderColor: withAlpha(hud.glowBorder, 0.3),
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
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Timed Emergency Quest Panel */}
            <View
              style={[
                styles.sectionBox,
                {
                  backgroundColor: hud.panelInner,
                  borderColor: activeEmergencyQuest && !expired ? hud.warning : withAlpha(hud.glowBorder, 0.35),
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
                          backgroundColor: hud.secondaryBtnBg,
                          borderColor: withAlpha(hud.glowBorder, 0.4),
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
                          backgroundColor: hud.success,
                          borderColor: hud.success,
                        },
                      ]}
                    >
                      <Text style={{ color: hud.onBtn, fontSize: 12.5, fontWeight: '900' }}>
                        {fmt(sm.emergencyCompleteBtn, {
                          xp: activeEmergencyQuest.rewardXp,
                        })}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  {activeEmergencyQuest && expired && (
                    <Text style={{ color: hud.warning, fontSize: 11.5, fontWeight: '800' }}>
                      {sm.emergencyExpiredMsg}
                    </Text>
                  )}
                  <Text style={{ color: hud.textMuted, fontSize: 11.5, lineHeight: 17 }}>
                    {sm.emergencyNoPenaltyNote}
                  </Text>
                  <Pressable
                    onPress={() => {
                      triggerSelectionHaptic(soundEnabled);
                      onStartEmergency();
                    }}
                    style={[
                      styles.emgBtn,
                      {
                        backgroundColor: hud.btnBg,
                        borderColor: hud.glowBorder,
                      },
                    ]}
                  >
                    <Text style={{ color: hud.onBtn, fontSize: 13, fontWeight: '900' }}>
                      {sm.emergencyStartBtn}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          </ScrollView>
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
    padding: 16,
  },
  hudFrame: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    borderRadius: 16,
    borderWidth: 2,
    padding: 16,
    elevation: 14,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerMeta: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  headerTitle: {
    fontSize: 14.5,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginTop: 2,
  },
  closePill: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBox: {
    borderRadius: 12,
    borderWidth: 1.2,
    padding: 12,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarFrame: {
    width: 60,
    height: 60,
    borderRadius: 14,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerName: {
    fontSize: 16,
    fontWeight: '900',
  },
  xpLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  barTrack: {
    height: 7,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  protectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  statHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statCode: {
    fontSize: 12,
    fontWeight: '900',
    width: 32,
  },
  statVal: {
    fontSize: 13,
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
    gap: 8,
  },
  timerBadge: {
    borderRadius: 8,
    borderWidth: 1.2,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  emgBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  emgBtn: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1.5,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
