import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import {
  AppTheme,
  CUSTOM_ACCENT_PRESETS,
  HUE_SPECTRUM_STOPS,
  UI_LAYOUT_MODES,
  UI_SIZE_MULTIPLIERS,
  UI_SIZE_PRESETS,
  buildUiTokens,
  resolveUiLayoutMode,
  getCharacterDefaultAccent,
  getContrastRatio,
  getTheme,
  getToneGradientStops,
  hexToHsv,
  hsvToHex,
  normalizeHexColor,
  radius,
  resolveDynamicSurface,
  stroke,
  svToToneSlider,
  toneSliderToSv,
} from '../../app/theme';
import type { UiLayoutMode, UiSizePreset } from '../../core/engine/types';
import { useAwakened } from '../../data/repository';
import { resolveInactivitySettings } from '../../core/engine/penaltyEngine';
import { fmt, t } from '../../l10n/translations';
import {
  copyToClipboard,
  requestPinShortcut,
  requestPinWidget,
} from '../../services/nativeBridge';
import { AppIcon, AppIconName } from '../components/AppIcons';
import { AnimatedPressable } from '../components/AnimatedComponents';
import { ConfirmDangerModal, SettingsToggleSwitch } from './SettingsRow';
import { getCharacterInfo, resolveCharacterId } from '../characters/characterDialogue';

const ModalShell: React.FC<{
  visible: boolean;
  title: string;
  icon: AppIconName;
  theme: AppTheme;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ visible, title, icon, theme, onClose, children }) => (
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
          { backgroundColor: theme.card, borderColor: theme.outline },
        ]}
        onPress={(e) => e.stopPropagation()}
      >
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <AppIcon name={icon} size={17} color={theme.secondary} />
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              {title}
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={{ color: theme.textMuted, fontSize: 16, fontWeight: '800' }}>
              ✕
            </Text>
          </Pressable>
        </View>
        {children}
      </Pressable>
    </Pressable>
  </Modal>
);

export const DisplayNameModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}> = ({ visible, theme, onClose }) => {
  const { db, updateProfile } = useAwakened();
  const strings = t(db.profile.language);
  const st = strings.settings;
  const reduceMotion = db.profile.reduceEffects;
  const [nameInput, setNameInput] = useState(db.profile.displayName);

  useEffect(() => {
    if (visible) setNameInput(db.profile.displayName);
  }, [visible, db.profile.displayName]);

  return (
    <ModalShell
      visible={visible}
      title={st.modalDisplayNameTitle}
      icon="user"
      theme={theme}
      onClose={onClose}
    >
      <TextInput
        value={nameInput}
        onChangeText={setNameInput}
        placeholder={st.modalDisplayNamePlaceholder}
        placeholderTextColor={theme.placeholder}
        selectionColor={theme.outlineFocus}
        cursorColor={theme.outlineFocus}
        autoFocus
        style={[
          styles.input,
          {
            backgroundColor: theme.bgSecondary,
            color: theme.text,
            borderColor: theme.border,
          },
        ]}
      />
      <View style={styles.btnRow}>
        <AnimatedPressable
          reduceMotion={reduceMotion}
          style={[
            styles.btn,
            { backgroundColor: theme.bgSecondary, borderColor: theme.border },
          ]}
          onPress={onClose}
        >
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 12.5 }}>
            {strings.common.cancel}
          </Text>
        </AnimatedPressable>
        <AnimatedPressable
          reduceMotion={reduceMotion}
          style={[
            styles.btn,
            { backgroundColor: theme.primary, borderColor: theme.outline },
          ]}
          onPress={() => {
            updateProfile({
              displayName: nameInput.trim() || strings.common.defaultName,
            });
            onClose();
          }}
        >
          <Text style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 12.5 }}>
            {strings.common.save}
          </Text>
        </AnimatedPressable>
      </View>
    </ModalShell>
  );
};

export const UiSizeModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}> = ({ visible, theme, onClose }) => {
  const { db, updateProfile } = useAwakened();
  const strings = t(db.profile.language);
  const st = strings.settings;
  const reduceMotion = db.profile.reduceEffects;
  const activePreset: UiSizePreset = db.profile.uiSize ?? theme.ui.preset;

  const labels: Record<UiSizePreset, string> = {
    small: st.uiSizeSmall,
    normal: st.uiSizeNormal,
    large: st.uiSizeLarge,
    xlarge: st.uiSizeXLarge,
  };

  const previewTokens = buildUiTokens({ uiSize: activePreset });

  return (
    <ModalShell
      visible={visible}
      title={st.uiSizeModalTitle}
      icon="settings"
      theme={theme}
      onClose={onClose}
    >
      <Text
        style={{
          color: theme.textSecondary,
          fontSize: theme.ui.font.sm,
          lineHeight: theme.ui.lineHeight.sm,
          marginBottom: 12,
        }}
      >
        {st.uiSizeModalHint}
      </Text>

      {/* Live preview card */}
      <View
        style={{
          backgroundColor: theme.primaryContainer,
          borderColor: theme.outline,
          borderWidth: 1.5,
          borderRadius: 12,
          padding: previewTokens.spacing.md,
          marginBottom: 12,
        }}
      >
        <Text
          style={{
            color: theme.onPrimaryContainer,
            fontSize: previewTokens.font.title,
            lineHeight: previewTokens.lineHeight.title,
            fontWeight: '900',
          }}
        >
          {st.uiSizePreviewTitle}
        </Text>
        <Text
          style={{
            color: theme.onPrimaryContainer,
            fontSize: previewTokens.font.body,
            lineHeight: previewTokens.lineHeight.body,
            fontWeight: '700',
            marginTop: 4,
          }}
        >
          {st.uiSizePreviewBody}
        </Text>
      </View>

      <View style={{ gap: 8 }}>
        {UI_SIZE_PRESETS.map((preset) => {
          const selected = activePreset === preset;
          const mult = UI_SIZE_MULTIPLIERS[preset];
          return (
            <AnimatedPressable
              key={preset}
              reduceMotion={reduceMotion}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                minHeight: Math.max(48, theme.ui.controlHeight.md),
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 12,
                borderWidth: selected ? 2 : 1,
                borderColor: selected ? theme.outline : theme.border,
                backgroundColor: selected ? theme.stateSelected : theme.bgSecondary,
              }}
              onPress={() => {
                updateProfile({ uiSize: preset });
              }}
            >
              <Text
                style={{
                  color: selected ? theme.onStateSelected : theme.text,
                  fontSize: theme.ui.font.body,
                  lineHeight: theme.ui.lineHeight.body,
                  fontWeight: selected ? '900' : '700',
                }}
              >
                {labels[preset]}
              </Text>
              <Text
                style={{
                  color: selected ? theme.onStateSelected : theme.textMuted,
                  fontSize: theme.ui.font.sm,
                  fontWeight: '800',
                }}
              >
                {selected ? '✓ ' : ''}
                {mult}×
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>
    </ModalShell>
  );
};

const LayoutPreviewOption: React.FC<{
  mode: UiLayoutMode;
  selected: boolean;
  theme: AppTheme;
  reduceMotion: boolean;
  label: string;
  desc: string;
  headerText: string;
  questsText: string;
  footerText: string;
  onSelect: () => void;
}> = ({
  mode,
  selected,
  theme,
  reduceMotion,
  label,
  desc,
  headerText,
  questsText,
  footerText,
  onSelect,
}) => {
  const isClassic = mode === 'classic';
  return (
    <AnimatedPressable
      reduceMotion={reduceMotion}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onSelect}
      style={{
        borderRadius: 14,
        borderWidth: selected ? 2.5 : 1.5,
        borderColor: selected ? theme.primary : theme.border,
        backgroundColor: selected ? theme.stateSelected : theme.bgSecondary,
        padding: 12,
        minHeight: Math.max(48, theme.ui.controlHeight.lg),
        gap: 8,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <Text
          style={{
            color: selected ? theme.onStateSelected : theme.text,
            fontSize: theme.ui.font.md,
            lineHeight: theme.ui.lineHeight.md,
            fontWeight: '900',
            flex: 1,
          }}
        >
          {label}
        </Text>
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            borderWidth: 2,
            borderColor: selected ? theme.primary : theme.outlineVariant,
            backgroundColor: selected ? theme.primary : theme.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {selected && <AppIcon name="check" size={12} color={theme.onPrimary} />}
        </View>
      </View>

      {/* Miniature schematic preview of the layout */}
      <View
        style={{
          borderRadius: 10,
          borderWidth: 1.5,
          borderColor: theme.outlineVariant,
          backgroundColor: theme.background,
          padding: 8,
          gap: 6,
        }}
      >
        {isClassic ? (
          <>
            {/* Classic top stat filter chips */}
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {[0, 1, 2, 3].map((i) => (
                <View
                  key={i}
                  style={{
                    flex: 1,
                    height: 10,
                    borderRadius: 999,
                    backgroundColor: i === 0 ? theme.primary : theme.surfaceVariant,
                  }}
                />
              ))}
            </View>
            {/* Classic hero banner + 3 stat pills */}
            <View
              style={{
                borderRadius: 8,
                borderWidth: 1,
                borderColor: theme.outline,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  backgroundColor: theme.headerSurface,
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                }}
              >
                <Text
                  style={{
                    color: theme.onHeaderSurface,
                    fontSize: 10,
                    fontWeight: '800',
                  }}
                  numberOfLines={1}
                >
                  {headerText}
                </Text>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  gap: 4,
                  padding: 5,
                  backgroundColor: theme.card,
                }}
              >
                <View style={{ flex: 1, height: 12, borderRadius: 4, backgroundColor: theme.surfaceVariant }} />
                <View style={{ flex: 1, height: 12, borderRadius: 4, backgroundColor: theme.primaryContainer }} />
                <View style={{ flex: 1, height: 12, borderRadius: 4, backgroundColor: theme.surfaceVariant }} />
              </View>
            </View>
            {/* Classic open cards */}
            <View
              style={{
                borderRadius: 6,
                backgroundColor: theme.card,
                borderWidth: 1,
                borderColor: theme.outlineVariant,
                paddingHorizontal: 8,
                paddingVertical: 5,
              }}
            >
              <Text style={{ color: theme.text, fontSize: 10, fontWeight: '800' }} numberOfLines={1}>
                {questsText}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              <View
                style={{
                  flex: 1,
                  borderRadius: 6,
                  backgroundColor: theme.primaryContainer,
                  paddingHorizontal: 6,
                  paddingVertical: 5,
                }}
              >
                <Text
                  style={{ color: theme.onPrimaryContainer, fontSize: 9.5, fontWeight: '800' }}
                  numberOfLines={1}
                >
                  {footerText}
                </Text>
              </View>
            </View>
          </>
        ) : (
          <>
            {/* New compact header */}
            <View
              style={{
                borderRadius: 8,
                borderWidth: 1,
                borderColor: theme.outline,
                backgroundColor: theme.card,
                paddingHorizontal: 8,
                paddingVertical: 6,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <View
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    backgroundColor: theme.headerSurface,
                  }}
                />
                <Text
                  style={{ color: theme.text, fontSize: 10, fontWeight: '800', flex: 1 }}
                  numberOfLines={1}
                >
                  {headerText}
                </Text>
              </View>
              <View
                style={{
                  width: 24,
                  height: 10,
                  borderRadius: 4,
                  backgroundColor: theme.surfaceVariant,
                }}
              />
            </View>
            {/* New focal quest card */}
            <View
              style={{
                borderRadius: 8,
                borderWidth: 1.5,
                borderColor: theme.primary,
                backgroundColor: theme.primaryContainer,
                paddingHorizontal: 8,
                paddingVertical: 8,
                gap: 5,
              }}
            >
              <Text
                style={{ color: theme.onPrimaryContainer, fontSize: 10.5, fontWeight: '900' }}
                numberOfLines={1}
              >
                {questsText}
              </Text>
              <View
                style={{
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: theme.primary,
                  width: '72%',
                }}
              />
            </View>
            {/* New collapsed secondary strips */}
            <View
              style={{
                borderRadius: 6,
                backgroundColor: theme.card,
                borderWidth: 1,
                borderColor: theme.outlineVariant,
                paddingHorizontal: 8,
                paddingVertical: 5,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text
                style={{ color: theme.textSecondary, fontSize: 9.5, fontWeight: '800', flex: 1 }}
                numberOfLines={1}
              >
                {footerText}
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 10, fontWeight: '900' }}>▾</Text>
            </View>
          </>
        )}
      </View>

      <Text
        style={{
          color: selected ? theme.onStateSelected : theme.textSecondary,
          fontSize: theme.ui.font.sm,
          lineHeight: theme.ui.lineHeight.sm,
          fontWeight: '600',
        }}
      >
        {desc}
      </Text>
    </AnimatedPressable>
  );
};

export const UiLayoutModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}> = ({ visible, theme, onClose }) => {
  const { db, updateProfile } = useAwakened();
  const strings = t(db.profile.language);
  const st = strings.settings;
  const reduceMotion = db.profile.reduceEffects;
  const activeLayout: UiLayoutMode = resolveUiLayoutMode(db.profile.uiLayout);

  return (
    <ModalShell
      visible={visible}
      title={st.layoutModalTitle}
      icon="settings"
      theme={theme}
      onClose={onClose}
    >
      <Text
        style={{
          color: theme.textSecondary,
          fontSize: theme.ui.font.sm,
          lineHeight: theme.ui.lineHeight.sm,
          marginBottom: 12,
        }}
      >
        {st.layoutModalHint}
      </Text>

      <View style={{ gap: 10 }}>
        {UI_LAYOUT_MODES.map((mode) => (
          <LayoutPreviewOption
            key={mode}
            mode={mode}
            selected={activeLayout === mode}
            theme={theme}
            reduceMotion={reduceMotion}
            label={mode === 'classic' ? st.layoutClassic : st.layoutNew}
            desc={mode === 'classic' ? st.layoutClassicDesc : st.layoutNewDesc}
            headerText={
              mode === 'classic'
                ? st.layoutPreviewHeaderClassic
                : st.layoutPreviewHeaderNew
            }
            questsText={st.layoutPreviewQuests}
            footerText={
              mode === 'classic'
                ? st.layoutPreviewExpanded
                : st.layoutPreviewCollapsed
            }
            onSelect={() => {
              updateProfile({ uiLayout: mode, uiLayoutChooserSeen: true });
            }}
          />
        ))}
      </View>
    </ModalShell>
  );
};

export const UiLayoutChooserModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onChoose: (mode: UiLayoutMode) => void;
  onDismiss: () => void;
}> = ({ visible, theme, onChoose, onDismiss }) => {
  const { db } = useAwakened();
  const strings = t(db.profile.language);
  const st = strings.settings;
  const reduceMotion = db.profile.reduceEffects;
  const [selectedMode, setSelectedMode] = useState<UiLayoutMode>('new');

  return (
    <ModalShell
      visible={visible}
      title={st.layoutChooserTitle}
      icon="star"
      theme={theme}
      onClose={onDismiss}
    >
      <Text
        style={{
          color: theme.textSecondary,
          fontSize: theme.ui.font.sm,
          lineHeight: theme.ui.lineHeight.sm,
          marginBottom: 12,
        }}
      >
        {st.layoutChooserBody}
      </Text>

      <View style={{ gap: 10 }}>
        {UI_LAYOUT_MODES.map((mode) => (
          <LayoutPreviewOption
            key={mode}
            mode={mode}
            selected={selectedMode === mode}
            theme={theme}
            reduceMotion={reduceMotion}
            label={mode === 'classic' ? st.layoutClassic : st.layoutNew}
            desc={mode === 'classic' ? st.layoutClassicDesc : st.layoutNewDesc}
            headerText={
              mode === 'classic'
                ? st.layoutPreviewHeaderClassic
                : st.layoutPreviewHeaderNew
            }
            questsText={st.layoutPreviewQuests}
            footerText={
              mode === 'classic'
                ? st.layoutPreviewExpanded
                : st.layoutPreviewCollapsed
            }
            onSelect={() => setSelectedMode(mode)}
          />
        ))}
      </View>

      <View style={{ gap: 8, marginTop: 14 }}>
        <AnimatedPressable
          reduceMotion={reduceMotion}
          accessibilityRole="button"
          style={[
            styles.btn,
            {
              backgroundColor: theme.primary,
              borderColor: theme.outline,
              minHeight: Math.max(48, theme.ui.controlHeight.md),
            },
          ]}
          onPress={() => onChoose(selectedMode)}
        >
          <Text
            style={{
              color: theme.onPrimary,
              fontWeight: '900',
              fontSize: theme.ui.font.body,
              lineHeight: theme.ui.lineHeight.body,
            }}
          >
            {selectedMode === 'classic'
              ? st.layoutChooserUseClassic
              : st.layoutChooserKeepNew}
          </Text>
        </AnimatedPressable>

        <Text
          style={{
            color: theme.textMuted,
            fontSize: theme.ui.font.xs,
            lineHeight: theme.ui.lineHeight.xs,
            textAlign: 'center',
          }}
        >
          {st.layoutChooserFootnote}
        </Text>
      </View>
    </ModalShell>
  );
};

export interface ChoiceOption<T extends string | number> {
  value: T;
  label: string;
}

export function ChoicePickerModal<T extends string | number>({
  visible,
  title,
  icon,
  options,
  selectedValue,
  theme,
  reduceMotion,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  icon: AppIconName;
  options: ChoiceOption<T>[];
  selectedValue: T;
  theme: AppTheme;
  reduceMotion: boolean;
  onSelect: (value: T) => void;
  onClose: () => void;
}) {
  return (
    <ModalShell
      visible={visible}
      title={title}
      icon={icon}
      theme={theme}
      onClose={onClose}
    >
      <View style={{ gap: 8 }}>
        {options.map((opt) => {
          const active = opt.value === selectedValue;
          return (
            <AnimatedPressable
              key={String(opt.value)}
              reduceMotion={reduceMotion}
              style={[
                styles.optionRow,
                {
                  backgroundColor: active ? theme.stateSelected : theme.bgSecondary,
                  borderColor: active ? theme.outline : theme.border,
                },
              ]}
              onPress={() => {
                onSelect(opt.value);
                onClose();
              }}
            >
              <Text
                style={{
                  color: active ? theme.onStateSelected : theme.text,
                  fontSize: 13.5,
                  fontWeight: active ? '900' : '700',
                  flex: 1,
                }}
              >
                {opt.label}
              </Text>
              {active && (
                <AppIcon name="check" size={16} color={theme.onStateSelected} />
              )}
            </AnimatedPressable>
          );
        })}
      </View>
    </ModalShell>
  );
}

const ColorSliderBar: React.FC<{
  id: string;
  stops: readonly string[];
  ratio: number; // 0..1
  thumbColor: string;
  borderColor: string;
  onChangeRatio: (nextRatio: number) => void;
}> = ({ id, stops, ratio, thumbColor, borderColor, onChangeRatio }) => {
  const widthRef = useRef(260);
  const clamped = Math.min(1, Math.max(0, ratio));

  const updateFromX = (locationX: number) => {
    const w = Math.max(1, widthRef.current);
    onChangeRatio(Math.min(1, Math.max(0, locationX / w)));
  };

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => {
        widthRef.current = e.nativeEvent.layout.width;
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => updateFromX(e.nativeEvent.locationX)}
      onResponderMove={(e) => updateFromX(e.nativeEvent.locationX)}
      style={[
        styles.sliderTrackWrap,
        { borderColor },
      ]}
    >
      <Svg width="100%" height={28}>
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="0%">
            {stops.map((c, idx) => (
              <Stop
                key={idx}
                offset={`${Math.round((idx / Math.max(1, stops.length - 1)) * 100)}%`}
                stopColor={c}
              />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height={28} rx={12} fill={`url(#${id})`} />
      </Svg>
      <View
        pointerEvents="none"
        style={[
          styles.sliderThumb,
          {
            left: `${clamped * 100}%`,
            backgroundColor: thumbColor,
            borderColor,
          },
        ]}
      />
    </View>
  );
};

export const AccentColorModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}> = ({ visible, theme, onClose }) => {
  const { db, updateProfile } = useAwakened();
  const lang = db.profile.language;
  const strings = t(lang);
  const st = strings.settings;
  const reduceMotion = db.profile.reduceEffects;
  const activeCharId = resolveCharacterId(db.profile.characterId);
  const charInfo = getCharacterInfo(lang, activeCharId);
  const charDefaultHex = getCharacterDefaultAccent(activeCharId, theme.mode);

  const initialHex = normalizeHexColor(db.profile.customAccentColor ?? '') ?? charDefaultHex;
  const initialHsv = hexToHsv(initialHex);

  const [useCharDefault, setUseCharDefault] = useState<boolean>(!db.profile.customAccentColor);
  const [hue, setHue] = useState<number>(initialHsv.h);
  const [tonePos, setTonePos] = useState<number>(svToToneSlider(initialHsv.s, initialHsv.v));
  const [hexInput, setHexInput] = useState<string>(initialHex);

  useEffect(() => {
    if (!visible) return;
    const isDef = !db.profile.customAccentColor;
    const hex = normalizeHexColor(db.profile.customAccentColor ?? '') ?? charDefaultHex;
    const hsv = hexToHsv(hex);
    setUseCharDefault(isDef);
    setHue(hsv.h);
    setTonePos(svToToneSlider(hsv.s, hsv.v));
    setHexInput(hex);
  }, [visible, db.profile.customAccentColor, charDefaultHex]);

  const parsedHex = normalizeHexColor(hexInput);
  const previewCustomHex = useCharDefault ? null : parsedHex;
  const previewTheme = getTheme(theme.mode, previewCustomHex, activeCharId);
  const contrastRatio = getContrastRatio(previewTheme.onPrimary, previewTheme.primary);
  const toneStops = getToneGradientStops(hue);

  const applyFromHsv = (nextHue: number, nextTone: number) => {
    const sv = toneSliderToSv(nextTone);
    const nextHex = hsvToHex(nextHue, sv.s, sv.v);
    setUseCharDefault(false);
    setHue(nextHue);
    setTonePos(nextTone);
    setHexInput(nextHex);
  };

  const handleHexChange = (raw: string) => {
    const cleaned = raw.replace(/[^#0-9a-fA-F]/g, '').slice(0, 7).toUpperCase();
    setHexInput(cleaned);
    const norm = normalizeHexColor(cleaned);
    if (norm) {
      const hsv = hexToHsv(norm);
      setUseCharDefault(false);
      setHue(hsv.h);
      setTonePos(svToToneSlider(hsv.s, hsv.v));
    }
  };

  const handleResetToCharacter = () => {
    const hsv = hexToHsv(charDefaultHex);
    setUseCharDefault(true);
    setHue(hsv.h);
    setTonePos(svToToneSlider(hsv.s, hsv.v));
    setHexInput(charDefaultHex);
  };

  const canSave = useCharDefault || parsedHex !== null;

  return (
    <ModalShell
      visible={visible}
      title={st.modalAccentTitle}
      icon="star"
      theme={previewTheme}
      onClose={onClose}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 12, paddingBottom: 4 }}
      >
        {/* Live Contrast-Aware Preview Card */}
        <View
          style={[
            styles.accentPreviewCard,
            {
              backgroundColor: previewTheme.surfaceVariant,
              borderColor: previewTheme.outline,
            },
          ]}
        >
          <View
            style={[
              styles.accentPreviewHeader,
              { backgroundColor: previewTheme.headerSurface },
            ]}
          >
            <Text
              style={{
                color: previewTheme.onHeaderSurface,
                fontSize: 11.5,
                fontWeight: '900',
              }}
              numberOfLines={1}
            >
              {st.accentPreviewTitle}
            </Text>
            <View
              style={[
                styles.accentPreviewBadge,
                { backgroundColor: previewTheme.primary },
              ]}
            >
              <Text
                style={{
                  color: previewTheme.onPrimary,
                  fontSize: 10,
                  fontWeight: '900',
                }}
              >
                AA {contrastRatio}:1
              </Text>
            </View>
          </View>
          <View style={styles.accentPreviewBody}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                style={[
                  styles.previewPillBtn,
                  {
                    backgroundColor: previewTheme.primary,
                    borderColor: previewTheme.outline,
                  },
                ]}
              >
                <Text
                  style={{
                    color: previewTheme.onPrimary,
                    fontSize: 11.5,
                    fontWeight: '900',
                  }}
                >
                  {st.accentPreviewBtn}
                </Text>
              </View>
              <View
                style={[
                  styles.previewPillBtn,
                  {
                    backgroundColor: previewTheme.primaryContainer,
                    borderColor: previewTheme.outlineFocus,
                  },
                ]}
              >
                <Text
                  style={{
                    color: previewTheme.onPrimaryContainer,
                    fontSize: 11.5,
                    fontWeight: '900',
                  }}
                >
                  {st.accentPreviewChip}
                </Text>
              </View>
            </View>
            <Text
              style={{
                color: previewTheme.textMuted,
                fontSize: 10.5,
                fontWeight: '700',
              }}
            >
              {st.accentPreviewScope}
            </Text>
          </View>
        </View>

        {/* Hue Bar */}
        <View style={{ gap: 5 }}>
          <Text style={{ color: previewTheme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
            {st.accentHueLabel}
          </Text>
          <ColorSliderBar
            id="accentHueGrad"
            stops={HUE_SPECTRUM_STOPS}
            ratio={hue / 360}
            thumbColor={hsvToHex(hue, 100, 100)}
            borderColor={previewTheme.outline}
            onChangeRatio={(r) => applyFromHsv(Math.round(r * 359), tonePos)}
          />
        </View>

        {/* Saturation / Shade Bar */}
        <View style={{ gap: 5 }}>
          <Text style={{ color: previewTheme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
            {st.accentToneLabel}
          </Text>
          <ColorSliderBar
            id="accentToneGrad"
            stops={toneStops}
            ratio={tonePos}
            thumbColor={previewTheme.primary}
            borderColor={previewTheme.outline}
            onChangeRatio={(r) => applyFromHsv(hue, r)}
          />
        </View>

        {/* HEX Code Input */}
        <View style={{ gap: 4 }}>
          <Text style={{ color: previewTheme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
            {st.accentHexLabel}
          </Text>
          <View style={styles.hexInputRow}>
            <View
              style={[
                styles.hexSwatchPreview,
                {
                  backgroundColor: parsedHex ?? previewTheme.primary,
                  borderColor: previewTheme.outline,
                },
              ]}
            />
            <TextInput
              value={hexInput}
              onChangeText={handleHexChange}
              placeholder={charDefaultHex}
              placeholderTextColor={previewTheme.placeholder}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={7}
              style={[
                styles.input,
                {
                  flex: 1,
                  backgroundColor: previewTheme.bgSecondary,
                  color: previewTheme.text,
                  borderColor: parsedHex ? previewTheme.outline : previewTheme.error,
                },
              ]}
            />
          </View>
          {!parsedHex && (
            <Text style={{ color: previewTheme.error, fontSize: 11, fontWeight: '700' }}>
              {fmt(st.accentHexInvalid, { example: charDefaultHex })}
            </Text>
          )}
        </View>

        {/* Quick Presets */}
        <View style={{ gap: 6 }}>
          <Text style={{ color: previewTheme.textSecondary, fontSize: 11.5, fontWeight: '800' }}>
            {st.accentPresetsLabel}
          </Text>
          <View style={styles.chipGrid}>
            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.accentChip,
                {
                  backgroundColor: useCharDefault
                    ? previewTheme.stateSelected
                    : previewTheme.bgSecondary,
                  borderColor: useCharDefault ? previewTheme.outline : previewTheme.outlineVariant,
                },
              ]}
              onPress={handleResetToCharacter}
            >
              <View
                style={[
                  styles.swatchCircle,
                  {
                    backgroundColor: charDefaultHex,
                    borderColor: previewTheme.outline,
                  },
                ]}
              />
              <Text
                style={{
                  color: useCharDefault ? previewTheme.onStateSelected : previewTheme.text,
                  fontSize: 12,
                  fontWeight: useCharDefault ? '900' : '700',
                }}
              >
                {fmt(st.accentCharDefault, { name: charInfo.shortName })}
              </Text>
            </AnimatedPressable>

            {CUSTOM_ACCENT_PRESETS.filter((p) => Boolean(p.color)).map((preset) => {
              const normPreset = preset.color!.toUpperCase();
              const active = !useCharDefault && parsedHex === normPreset;
              const swatchSurf = resolveDynamicSurface(preset.swatch, previewTheme);
              const accentLabel =
                strings.theme.accents[
                  preset.id as keyof typeof strings.theme.accents
                ] ?? preset.id;
              return (
                <AnimatedPressable
                  key={preset.id}
                  reduceMotion={reduceMotion}
                  style={[
                    styles.accentChip,
                    {
                      backgroundColor: active
                        ? previewTheme.stateSelected
                        : previewTheme.bgSecondary,
                      borderColor: active ? previewTheme.outline : previewTheme.outlineVariant,
                    },
                  ]}
                  onPress={() => {
                    const hsv = hexToHsv(normPreset);
                    setUseCharDefault(false);
                    setHue(hsv.h);
                    setTonePos(svToToneSlider(hsv.s, hsv.v));
                    setHexInput(normPreset);
                  }}
                >
                  <View
                    style={[
                      styles.swatchCircle,
                      {
                        backgroundColor: swatchSurf.bg,
                        borderColor: previewTheme.outline,
                      },
                    ]}
                  />
                  <Text
                    style={{
                      color: active ? previewTheme.onStateSelected : previewTheme.text,
                      fontSize: 12,
                      fontWeight: active ? '900' : '700',
                    }}
                  >
                    {accentLabel}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Action Buttons: Reset to Character + Apply */}
      <View style={styles.btnRow}>
        <AnimatedPressable
          reduceMotion={reduceMotion}
          style={[
            styles.btn,
            {
              backgroundColor: previewTheme.bgSecondary,
              borderColor: previewTheme.outlineVariant,
            },
          ]}
          onPress={() => {
            updateProfile({ customAccentColor: null });
            onClose();
          }}
        >
          <Text style={{ color: previewTheme.text, fontWeight: '800', fontSize: 12 }}>
            {st.accentResetBtn}
          </Text>
        </AnimatedPressable>

        <AnimatedPressable
          reduceMotion={reduceMotion}
          disabled={!canSave}
          style={[
            styles.btn,
            {
              backgroundColor: canSave ? previewTheme.primary : previewTheme.disabled,
              borderColor: canSave ? previewTheme.outline : previewTheme.outlineVariant,
            },
          ]}
          onPress={() => {
            if (!canSave) return;
            updateProfile({ customAccentColor: useCharDefault ? null : parsedHex });
            onClose();
          }}
        >
          <Text
            style={{
              color: canSave ? previewTheme.onPrimary : previewTheme.onDisabled,
              fontWeight: '900',
              fontSize: 12.5,
            }}
          >
            {st.accentApplyBtn}
          </Text>
        </AnimatedPressable>
      </View>
    </ModalShell>
  );
};

export const PenaltyRulesModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}> = ({ visible, theme, onClose }) => {
  const { db, updateProfile } = useAwakened();
  const strings = t(db.profile.language);
  const st = strings.settings;
  const penCfg = resolveInactivitySettings(db.profile.inactivitySettings);

  const updatePenCfg = (patch: Partial<typeof penCfg>) => {
    updateProfile({
      inactivitySettings: {
        ...penCfg,
        ...patch,
      },
    });
  };

  return (
    <ModalShell
      visible={visible}
      title={st.modalPenaltyTitle}
      icon="shield"
      theme={theme}
      onClose={onClose}
    >
      <ScrollView
        style={{ maxHeight: 420 }}
        contentContainerStyle={{ gap: 10 }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.toggleBox,
            { backgroundColor: theme.bgSecondary, borderColor: theme.border },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800' }}>
              {st.modalPenaltyEnabledRow}
            </Text>
            <Text style={{ color: theme.secondary, fontSize: 11.5, fontWeight: '800', marginTop: 2 }}>
              {`🛡️ ${db.profile.penaltyShields ?? 1}/3`}
            </Text>
          </View>
          <SettingsToggleSwitch
            value={penCfg.enabled}
            onToggle={() => updatePenCfg({ enabled: !penCfg.enabled })}
            theme={theme}
            accessibilityLabel={st.modalPenaltyEnabledRow}
          />
        </View>

        {penCfg.enabled && (
          <>
            <Text style={[styles.subLabel, { color: theme.textSecondary }]}>
              {st.penaltyBaseLabel}
            </Text>
            <View style={{ gap: 6 }}>
              {(
                [
                  { id: 'level' as const, label: st.penaltyScopeLevel },
                  { id: 'total' as const, label: st.penaltyScopeTotal },
                ] as const
              ).map((opt) => {
                const active = penCfg.scope === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: active
                          ? theme.stateSelected
                          : theme.bgSecondary,
                        borderColor: active ? theme.outline : theme.border,
                      },
                    ]}
                    onPress={() => updatePenCfg({ scope: opt.id })}
                  >
                    <Text
                      style={{
                        color: active ? theme.onStateSelected : theme.text,
                        fontSize: 12,
                        fontWeight: active ? '900' : '600',
                        flex: 1,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.subLabel, { color: theme.textSecondary }]}>
              {st.penaltyMissRuleLabel}
            </Text>
            <View style={{ gap: 6 }}>
              {(
                [
                  { id: 'any' as const, label: st.penaltyRuleAny },
                  { id: 'all' as const, label: st.penaltyRuleAll },
                ] as const
              ).map((opt) => {
                const active = penCfg.missRule === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: active
                          ? theme.stateSelected
                          : theme.bgSecondary,
                        borderColor: active ? theme.outline : theme.border,
                      },
                    ]}
                    onPress={() => updatePenCfg({ missRule: opt.id })}
                  >
                    <Text
                      style={{
                        color: active ? theme.onStateSelected : theme.text,
                        fontSize: 12,
                        fontWeight: active ? '900' : '600',
                        flex: 1,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.subLabel, { color: theme.textSecondary }]}>
              {st.penaltyRepeatLabel}
            </Text>
            <View style={{ gap: 6 }}>
              {(
                [
                  { id: 'every3days' as const, label: st.penaltyRepeatEvery3 },
                  { id: 'once' as const, label: st.penaltyRepeatOnce },
                ] as const
              ).map((opt) => {
                const active = penCfg.repeat === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: active
                          ? theme.stateSelected
                          : theme.bgSecondary,
                        borderColor: active ? theme.outline : theme.border,
                      },
                    ]}
                    onPress={() => updatePenCfg({ repeat: opt.id })}
                  >
                    <Text
                      style={{
                        color: active ? theme.onStateSelected : theme.text,
                        fontSize: 12,
                        fontWeight: active ? '900' : '600',
                        flex: 1,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
    </ModalShell>
  );
};

export const VacationModeModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}> = ({ visible, theme, onClose }) => {
  const { db, todayKey, setVacationMode } = useAwakened();
  const strings = t(db.profile.language);
  const st = strings.settings;
  const reduceMotion = db.profile.reduceEffects;
  const isActive = Boolean(
    db.profile.vacationUntilDayKey && db.profile.vacationUntilDayKey >= todayKey
  );

  return (
    <ModalShell
      visible={visible}
      title={st.modalVacationTitle}
      icon="snowflake"
      theme={theme}
      onClose={onClose}
    >
      <Text style={{ color: theme.textSecondary, fontSize: 12.5, lineHeight: 18 }}>
        {st.modalVacationDesc}
      </Text>

      {isActive ? (
        <View style={{ gap: 10 }}>
          <View
            style={[
              styles.statusBox,
              {
                backgroundColor: theme.successContainer,
                borderColor: theme.success,
              },
            ]}
          >
            <Text
              style={{
                color: theme.onSuccessContainer,
                fontSize: 12.5,
                fontWeight: '800',
              }}
            >
              {fmt(st.vacationChipActive, {
                date: db.profile.vacationUntilDayKey ?? '',
              })}
            </Text>
          </View>
          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.btn,
              {
                backgroundColor: theme.errorContainer,
                borderColor: theme.danger,
              },
            ]}
            onPress={() => {
              setVacationMode(null);
              onClose();
            }}
          >
            <Text
              style={{
                color: theme.onErrorContainer,
                fontSize: 12.5,
                fontWeight: '900',
              }}
            >
              {st.modalVacationEndBtn}
            </Text>
          </AnimatedPressable>
        </View>
      ) : (
        <View style={styles.btnRow}>
          {([1, 3, 7] as const).map((days) => (
            <AnimatedPressable
              key={days}
              reduceMotion={reduceMotion}
              style={[
                styles.btn,
                { backgroundColor: theme.primary, borderColor: theme.outline },
              ]}
              onPress={() => {
                setVacationMode(days);
                onClose();
              }}
            >
              <Text
                style={{
                  color: theme.onPrimary,
                  fontSize: 12,
                  fontWeight: '900',
                }}
              >
                {fmt(st.vacationChipBtn, { days })}
              </Text>
            </AnimatedPressable>
          ))}
        </View>
      )}
    </ModalShell>
  );
};

export const HomeWidgetsModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}> = ({ visible, theme, onClose }) => {
  const { db } = useAwakened();
  const strings = t(db.profile.language);
  const st = strings.settings;
  const pr = strings.profile;
  const reduceMotion = db.profile.reduceEffects;
  const [feedback, setFeedback] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const widgets: Array<{
    id: 'companion_2x2' | 'companion_4x2' | 'quests' | 'clock' | 'calorie' | 'trophy';
    icon: AppIconName;
    iconColor: string;
    title: string;
    desc: string;
    pinnedMsg: string;
    fallbackMsg: string;
  }> = [
    {
      id: 'companion_2x2',
      icon: 'star',
      iconColor: theme.primary,
      title: st.widgetCompSmallTitle,
      desc: st.widgetCompSmallDesc,
      pinnedMsg: st.widgetCompSmallPinned,
      fallbackMsg: st.widgetCompSmallFallback,
    },
    {
      id: 'companion_4x2',
      icon: 'user',
      iconColor: theme.primary,
      title: st.widgetCompWideTitle,
      desc: st.widgetCompWideDesc,
      pinnedMsg: st.widgetCompWidePinned,
      fallbackMsg: st.widgetCompWideFallback,
    },
    {
      id: 'quests',
      icon: 'quest',
      iconColor: theme.secondary,
      title: st.widgetQuestsTitle,
      desc: st.widgetQuestsDesc,
      pinnedMsg: st.widgetQuestsPinned,
      fallbackMsg: st.widgetQuestsFallback,
    },
    {
      id: 'clock',
      icon: 'clock',
      iconColor: theme.secondary,
      title: st.widgetClockTitle,
      desc: st.widgetClockDesc,
      pinnedMsg: st.widgetClockPinned,
      fallbackMsg: st.widgetClockFallback,
    },
    {
      id: 'calorie',
      icon: 'fire',
      iconColor: theme.warning,
      title: st.widgetCalorieTitle,
      desc: st.widgetCalorieDesc,
      pinnedMsg: st.widgetCaloriePinned,
      fallbackMsg: st.widgetCalorieFallback,
    },
    {
      id: 'trophy',
      icon: 'trophy',
      iconColor: theme.warning,
      title: st.widgetTrophyTitle,
      desc: st.widgetTrophyDesc,
      pinnedMsg: st.widgetTrophyPinned,
      fallbackMsg: st.widgetTrophyFallback,
    },
  ];

  return (
    <ModalShell
      visible={visible}
      title={st.modalWidgetsTitle}
      icon="home"
      theme={theme}
      onClose={onClose}
    >
      <ScrollView
        style={{ maxHeight: 440 }}
        contentContainerStyle={{ gap: 8 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ color: theme.textSecondary, fontSize: 12, lineHeight: 17 }}>
          {st.widgetsIntro}
        </Text>

        {widgets.map((w) => (
          <View
            key={w.id}
            style={[
              styles.widgetCard,
              { backgroundColor: theme.bgSecondary, borderColor: theme.border },
            ]}
          >
            <View style={styles.headerRow}>
              <View style={[styles.titleRow, { flex: 1 }]}>
                <AppIcon name={w.icon} size={15} color={w.iconColor} />
                <Text
                  style={{
                    color: theme.text,
                    fontSize: 12.5,
                    fontWeight: '800',
                    flex: 1,
                  }}
                >
                  {w.title}
                </Text>
              </View>
              <AnimatedPressable
                reduceMotion={reduceMotion}
                style={[
                  styles.smallBtn,
                  { backgroundColor: theme.primary, borderColor: theme.outline },
                ]}
                onPress={async () => {
                  const res = await requestPinWidget(w.id);
                  showFeedback(res ? w.pinnedMsg : w.fallbackMsg);
                }}
              >
                <Text
                  style={{
                    color: theme.onPrimary,
                    fontWeight: '900',
                    fontSize: 11,
                  }}
                >
                  {st.addWidgetBtn}
                </Text>
              </AnimatedPressable>
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 4 }}>
              {w.desc}
            </Text>
          </View>
        ))}

        <View style={styles.btnRow}>
          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.btn,
              {
                backgroundColor: theme.primaryContainer,
                borderColor: theme.outline,
              },
            ]}
            onPress={async () => {
              const res = await requestPinWidget('all');
              showFeedback(
                res ? st.widgetAllInOnePinned : st.widgetAllInOneFallback
              );
            }}
          >
            <View style={styles.titleRow}>
              <AppIcon name="bolt" size={13} color={theme.onPrimaryContainer} />
              <Text
                style={{
                  color: theme.onPrimaryContainer,
                  fontWeight: '900',
                  fontSize: 11,
                }}
              >
                {st.widgetAllInOneBtn}
              </Text>
            </View>
          </AnimatedPressable>

          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.btn,
              {
                backgroundColor: theme.warningContainer,
                borderColor: theme.warning,
              },
            ]}
            onPress={async () => {
              const res = await requestPinShortcut(
                db.profile.displayName,
                db.profile.avatarUri ?? null
              );
              showFeedback(res ? pr.pinShortcutSuccess : pr.pinShortcutUnsupported);
            }}
          >
            <View style={styles.titleRow}>
              <AppIcon name="user" size={13} color={theme.onWarningContainer} />
              <Text
                style={{
                  color: theme.onWarningContainer,
                  fontWeight: '900',
                  fontSize: 11,
                }}
              >
                {st.pinProfileShortcutBtn}
              </Text>
            </View>
          </AnimatedPressable>
        </View>

        {feedback && (
          <Text
            style={{
              color: theme.success,
              fontSize: 11.5,
              fontWeight: '800',
              marginTop: 2,
            }}
          >
            {feedback}
          </Text>
        )}
      </ScrollView>
    </ModalShell>
  );
};

export const BackupRestoreModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}> = ({ visible, theme, onClose }) => {
  const { db, exportBackupJson, importBackupJson } = useAwakened();
  const strings = t(db.profile.language);
  const st = strings.settings;
  const pr = strings.profile;
  const reduceMotion = db.profile.reduceEffects;

  const [jsonBox, setJsonBox] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);

  return (
    <>
      <ModalShell
        visible={visible}
        title={st.modalBackupTitle}
        icon="export"
        theme={theme}
        onClose={onClose}
      >
        <View style={styles.btnRow}>
          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.btn,
              { backgroundColor: theme.primary, borderColor: theme.outline },
            ]}
            onPress={() => {
              const json = exportBackupJson();
              setJsonBox(json);
              setCopied(false);
              setStatusIsError(false);
              setStatusMsg(st.backupExportSuccess);
            }}
          >
            <View style={styles.titleRow}>
              <AppIcon name="export" size={13} color={theme.onPrimary} />
              <Text
                style={{ color: theme.onPrimary, fontWeight: '900', fontSize: 12 }}
              >
                {pr.exportData}
              </Text>
            </View>
          </AnimatedPressable>

          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.btn,
              { backgroundColor: theme.success, borderColor: theme.outline },
            ]}
            onPress={() => {
              if (!jsonBox.trim()) {
                setStatusIsError(true);
                setStatusMsg(st.backupEmptyError);
                return;
              }
              setConfirmOverwriteOpen(true);
            }}
          >
            <View style={styles.titleRow}>
              <AppIcon name="import" size={13} color={theme.onSuccess} />
              <Text
                style={{ color: theme.onSuccess, fontWeight: '900', fontSize: 12 }}
              >
                {pr.importData}
              </Text>
            </View>
          </AnimatedPressable>
        </View>

        {Boolean(jsonBox.trim()) && (
          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.btn,
              {
                backgroundColor: copied ? theme.successContainer : theme.bgSecondary,
                borderColor: copied ? theme.success : theme.border,
                flex: 0,
              },
            ]}
            onPress={() => {
              copyToClipboard(jsonBox);
              setCopied(true);
            }}
          >
            <Text
              style={{
                color: copied ? theme.onSuccessContainer : theme.secondary,
                fontWeight: '800',
                fontSize: 12,
              }}
            >
              {copied ? st.backupCopiedBtn : st.backupCopyBtn}
            </Text>
          </AnimatedPressable>
        )}

        {statusMsg && (
          <Text
            style={{
              color: statusIsError ? theme.danger : theme.success,
              fontSize: 11.5,
              fontWeight: '700',
            }}
          >
            {statusMsg}
          </Text>
        )}

        <TextInput
          value={jsonBox}
          onChangeText={(txt) => {
            setJsonBox(txt);
            setCopied(false);
          }}
          multiline
          numberOfLines={4}
          placeholder={st.backupPlaceholder}
          placeholderTextColor={theme.placeholder}
          selectionColor={theme.outlineFocus}
          cursorColor={theme.outlineFocus}
          style={[
            styles.input,
            {
              backgroundColor: theme.bgSecondary,
              color: theme.text,
              borderColor: theme.border,
              minHeight: 88,
              textAlignVertical: 'top',
            },
          ]}
        />
      </ModalShell>

      <ConfirmDangerModal
        visible={confirmOverwriteOpen}
        title={st.confirmImportOverwriteTitle}
        body={st.confirmImportOverwriteBody}
        confirmLabel={st.confirmOverwriteBtn}
        cancelLabel={strings.common.cancel}
        theme={theme}
        reduceMotion={reduceMotion}
        onCancel={() => setConfirmOverwriteOpen(false)}
        onConfirm={() => {
          setConfirmOverwriteOpen(false);
          const res = importBackupJson(jsonBox);
          setStatusIsError(!res.ok);
          setStatusMsg(res.message);
        }}
      />
    </>
  );
};

export const AboutInfoModal: React.FC<{
  mode: 'about' | 'updates' | 'disclaimer' | null;
  version: string;
  theme: AppTheme;
  onClose: () => void;
}> = ({ mode, version, theme, onClose }) => {
  const { db, achievementMetrics, recordAppEvent } = useAwakened();
  const strings = t(db.profile.language);
  const st = strings.settings;
  const pr = strings.profile;
  const reduceMotion = db.profile.reduceEffects;
  const acknowledged = Number(achievementMetrics['event:credits_viewed'] ?? 0) >= 1;

  if (!mode) return null;

  const title =
    mode === 'about'
      ? st.modalAboutTitle
      : mode === 'updates'
      ? st.modalUpdatesTitle
      : st.rowDisclaimer;
  const icon: AppIconName =
    mode === 'about' ? 'star' : mode === 'updates' ? 'import' : 'brain';

  return (
    <ModalShell
      visible
      title={title}
      icon={icon}
      theme={theme}
      onClose={onClose}
    >
      {mode === 'updates' ? (
        <Text style={{ color: theme.textSecondary, fontSize: 12.5, lineHeight: 19 }}>
          {fmt(st.modalUpdatesBody, { version })}
        </Text>
      ) : (
        <ScrollView
          style={{ maxHeight: 340 }}
          contentContainerStyle={{ gap: 10 }}
          showsVerticalScrollIndicator={false}
        >
          <Text style={{ color: theme.textSecondary, fontSize: 12.5, lineHeight: 19 }}>
            {pr.disclaimerBody}
          </Text>
          <View
            style={{
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: theme.outlineVariant,
            }}
          >
            <Text style={{ color: theme.textMuted, fontSize: 11, lineHeight: 16 }}>
              {`Awakened v${version} · Open-Source Licenses: React Native & Expo (MIT), AsyncStorage & SQLite (MIT), React Native SVG (MIT), Vector Icons sourced from FreeIcons.io (Iconly Essential & Free Vector Sets), Thai Food Nutrition Reference (Public Domain / DOH Estimation).`}
            </Text>
          </View>
        </ScrollView>
      )}

      <View style={styles.btnRow}>
        {mode !== 'updates' && (
          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.btn,
              {
                backgroundColor: theme.primaryContainer,
                borderColor: theme.outline,
              },
            ]}
            onPress={() => recordAppEvent('event:credits_viewed', 1)}
          >
            <Text
              style={{
                color: theme.onPrimaryContainer,
                fontSize: 12,
                fontWeight: '900',
              }}
            >
              {acknowledged ? pr.acknowledgedBtn : pr.acknowledgeBtn}
            </Text>
          </AnimatedPressable>
        )}
        <AnimatedPressable
          reduceMotion={reduceMotion}
          style={[
            styles.btn,
            { backgroundColor: theme.primary, borderColor: theme.outline },
          ]}
          onPress={onClose}
        >
          <Text
            style={{ color: theme.onPrimary, fontSize: 12.5, fontWeight: '900' }}
          >
            {strings.common.close}
          </Text>
        </AnimatedPressable>
      </View>
    </ModalShell>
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
    maxWidth: 380,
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
  },
  title: {
    fontSize: 15.5,
    fontWeight: '900',
  },
  input: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.input,
    borderWidth: stroke,
    fontSize: 13,
    fontWeight: '700',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  btn: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.chip,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 8,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  accentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radius.chip,
    borderWidth: 2,
  },
  swatchCircle: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
  },
  sliderTrackWrap: {
    width: '100%',
    height: 32,
    borderRadius: 14,
    borderWidth: 2,
    justifyContent: 'center',
    overflow: 'visible',
    position: 'relative',
  },
  sliderThumb: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2.5,
    marginLeft: -12,
    top: 2,
  },
  accentPreviewCard: {
    borderRadius: 16,
    borderWidth: stroke,
    overflow: 'hidden',
  },
  accentPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  accentPreviewBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  accentPreviewBody: {
    padding: 12,
    gap: 8,
  },
  previewPillBtn: {
    borderRadius: radius.chip,
    borderWidth: 2,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  hexInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hexSwatchPreview: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: stroke,
  },
  toggleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 10,
  },
  subLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
  statusBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  widgetCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
});
