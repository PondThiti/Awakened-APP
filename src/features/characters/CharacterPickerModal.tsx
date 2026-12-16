import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CharacterId, LanguageCode } from '../../core/engine/types';
import {
  AppTheme,
  CHARACTER_IDS,
  CHARACTER_THEME_SEEDS,
  getTheme,
  radius,
  stroke,
} from '../../app/theme';
import { t } from '../../l10n/translations';
import { triggerSelectionHaptic } from '../../services/soundService';
import { AppIcon } from '../components/AppIcons';
import { AnimatedPressable } from '../components/AnimatedComponents';
import { CHARACTER_MOODS, CharacterMood } from './characterShapes';
import { CharacterSvg } from './CharacterSvg';
import { getCharacterInfo, getCharacterSpeech } from './characterDialogue';

export interface CharacterPickerModalProps {
  visible: boolean;
  currentCharacterId: CharacterId;
  rankId: string;
  level: number;
  theme: AppTheme;
  lang: LanguageCode;
  soundEnabled: boolean;
  reduceMotion: boolean;
  onSelect: (characterId: CharacterId) => void;
  onClose: () => void;
}

export const CharacterPickerModal: React.FC<CharacterPickerModalProps> = ({
  visible,
  currentCharacterId,
  rankId,
  level,
  theme,
  lang,
  soundEnabled,
  reduceMotion,
  onSelect,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<CharacterId>(currentCharacterId);
  const [previewMood, setPreviewMood] = useState<CharacterMood>('idle');

  useEffect(() => {
    if (visible) {
      setSelectedId(currentCharacterId);
      setPreviewMood('idle');
    }
  }, [visible, currentCharacterId]);

  const strings = t(lang);
  const ch = strings.characters;
  const previewTheme = getTheme(theme.mode, null, selectedId);
  const selectedInfo = getCharacterInfo(lang, selectedId);
  const speechLine = getCharacterSpeech(lang, selectedId, previewMood);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.scrim }]}
        onPress={onClose}
      >
        <Pressable
          style={[
            styles.modalCard,
            { backgroundColor: previewTheme.card, borderColor: previewTheme.outline },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <AppIcon name="star" size={18} color={previewTheme.accent} />
              <Text style={[styles.title, { color: previewTheme.text }]} numberOfLines={1}>
                {ch.pickerTitle}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Text style={{ color: previewTheme.textMuted, fontSize: 16, fontWeight: '800' }}>
                ✕
              </Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingBottom: 4 }}
          >
            {/* Live Preview Stage */}
            <View
              style={[
                styles.stageCard,
                {
                  backgroundColor: previewTheme.headerSurface,
                  borderColor: previewTheme.outline,
                },
              ]}
            >
              <View style={styles.stageTop}>
                <View style={styles.stageMascotWrap}>
                  <CharacterSvg
                    characterId={selectedId}
                    mood={previewMood}
                    rankId={rankId}
                    level={level}
                    size={92}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.nameBadgeRow}>
                    <Text
                      style={{
                        color: previewTheme.onHeaderSurface,
                        fontSize: 16,
                        fontWeight: '900',
                      }}
                      numberOfLines={1}
                    >
                      {selectedInfo.name}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: previewTheme.headerAccent,
                      fontSize: 11.5,
                      fontWeight: '800',
                    }}
                  >
                    {selectedInfo.personality} · {selectedInfo.motif}
                  </Text>
                  <View
                    style={[
                      styles.quoteBubble,
                      {
                        backgroundColor: previewTheme.headerChipBg,
                        borderColor: previewTheme.headerAccent,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: previewTheme.onHeaderChip,
                        fontSize: 11.5,
                        fontWeight: '800',
                        lineHeight: 16,
                      }}
                    >
                      “{speechLine}”
                    </Text>
                  </View>
                </View>
              </View>

              {/* Mood Preview Pills */}
              <View style={styles.moodRow}>
                {CHARACTER_MOODS.map((m) => {
                  const active = m === previewMood;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => {
                        triggerSelectionHaptic(soundEnabled);
                        setPreviewMood(m);
                      }}
                      style={[
                        styles.moodPill,
                        {
                          backgroundColor: active
                            ? previewTheme.primary
                            : previewTheme.surfaceVariant,
                          borderColor: active
                            ? previewTheme.headerAccent
                            : previewTheme.outlineVariant,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? previewTheme.onPrimary : previewTheme.onSurface,
                          fontSize: 10.5,
                          fontWeight: '900',
                        }}
                      >
                        {ch.moods[m]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 6-Character Grid */}
            <View style={styles.grid}>
              {CHARACTER_IDS.map((charId) => {
                const isSelected = charId === selectedId;
                const isActive = charId === currentCharacterId;
                const info = getCharacterInfo(lang, charId);
                const seed = CHARACTER_THEME_SEEDS[charId][theme.mode];
                const charTheme = getTheme(theme.mode, null, charId);

                return (
                  <AnimatedPressable
                    key={charId}
                    reduceMotion={reduceMotion}
                    style={[
                      styles.charCard,
                      {
                        backgroundColor: isSelected
                          ? charTheme.primaryContainer
                          : previewTheme.surfaceVariant,
                        borderColor: isSelected
                          ? charTheme.outline
                          : previewTheme.outlineVariant,
                        borderWidth: isSelected ? stroke : 1.6,
                      },
                    ]}
                    onPress={() => {
                      triggerSelectionHaptic(soundEnabled);
                      setSelectedId(charId);
                    }}
                  >
                    {isActive && (
                      <View
                        style={[
                          styles.activeTag,
                          {
                            backgroundColor: charTheme.primary,
                            borderColor: charTheme.outline,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: charTheme.onPrimary,
                            fontSize: 8.5,
                            fontWeight: '900',
                          }}
                        >
                          {ch.currentBadge}
                        </Text>
                      </View>
                    )}

                    <CharacterSvg
                      characterId={charId}
                      mood={isSelected ? previewMood : 'idle'}
                      rankId={rankId}
                      level={level}
                      size={62}
                      includeParticles={false}
                    />

                    <Text
                      numberOfLines={1}
                      style={{
                        color: isSelected
                          ? charTheme.onPrimaryContainer
                          : previewTheme.onSurface,
                        fontSize: 12,
                        fontWeight: '900',
                        marginTop: 2,
                        textAlign: 'center',
                      }}
                    >
                      {info.shortName}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{
                        color: isSelected
                          ? charTheme.onPrimaryContainer
                          : previewTheme.textMuted,
                        fontSize: 9.5,
                        fontWeight: '700',
                        textAlign: 'center',
                      }}
                    >
                      {info.personality}
                    </Text>

                    {/* Theme Swatch Dots */}
                    <View style={styles.swatchRow}>
                      <View
                        style={[
                          styles.swatchDot,
                          { backgroundColor: seed.background, borderColor: charTheme.outline },
                        ]}
                      />
                      <View
                        style={[
                          styles.swatchDot,
                          { backgroundColor: seed.primary, borderColor: charTheme.outline },
                        ]}
                      />
                      <View
                        style={[
                          styles.swatchDot,
                          { backgroundColor: seed.headerSurface, borderColor: charTheme.outline },
                        ]}
                      />
                    </View>
                  </AnimatedPressable>
                );
              })}
            </View>

            <Text
              style={{
                color: previewTheme.textMuted,
                fontSize: 10.5,
                fontWeight: '700',
                textAlign: 'center',
              }}
            >
              {ch.rankEvolutionNote}
            </Text>
          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.btnRow}>
            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.btn,
                {
                  backgroundColor: previewTheme.surfaceVariant,
                  borderColor: previewTheme.outlineVariant,
                },
              ]}
              onPress={onClose}
            >
              <Text style={{ color: previewTheme.onSurface, fontWeight: '800', fontSize: 13 }}>
                {strings.common.cancel}
              </Text>
            </AnimatedPressable>

            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.btn,
                {
                  backgroundColor: previewTheme.primary,
                  borderColor: previewTheme.outline,
                },
              ]}
              onPress={() => {
                triggerSelectionHaptic(soundEnabled);
                onSelect(selectedId);
                onClose();
              }}
            >
              <Text style={{ color: previewTheme.onPrimary, fontWeight: '900', fontSize: 13 }}>
                {selectedId === currentCharacterId ? ch.selectedBtn : ch.selectBtn}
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
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    borderRadius: radius.card,
    borderWidth: stroke,
    borderBottomWidth: stroke + 2.5,
    borderRightWidth: stroke + 2.5,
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
    gap: 7,
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '900',
  },
  stageCard: {
    borderRadius: 16,
    borderWidth: stroke,
    padding: 12,
    gap: 10,
  },
  stageTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stageMascotWrap: {
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quoteBubble: {
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    marginTop: 2,
  },
  moodRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  moodPill: {
    borderRadius: 999,
    borderWidth: 1.5,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  charCard: {
    width: '31.5%',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    position: 'relative',
  },
  activeTag: {
    position: 'absolute',
    top: 5,
    right: 5,
    borderRadius: 999,
    borderWidth: 1.2,
    paddingHorizontal: 5,
    paddingVertical: 1,
    zIndex: 2,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 5,
  },
  swatchDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.2,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btn: {
    flex: 1,
    borderRadius: 14,
    borderWidth: stroke,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
