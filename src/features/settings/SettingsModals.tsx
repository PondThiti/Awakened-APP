import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AppTheme,
  CUSTOM_ACCENT_PRESETS,
  radius,
  resolveDynamicSurface,
  stroke,
} from '../../app/theme';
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

export const AccentColorModal: React.FC<{
  visible: boolean;
  theme: AppTheme;
  onClose: () => void;
}> = ({ visible, theme, onClose }) => {
  const { db, updateProfile } = useAwakened();
  const strings = t(db.profile.language);
  const st = strings.settings;
  const reduceMotion = db.profile.reduceEffects;

  return (
    <ModalShell
      visible={visible}
      title={st.modalAccentTitle}
      icon="star"
      theme={theme}
      onClose={onClose}
    >
      <View style={styles.chipGrid}>
        {CUSTOM_ACCENT_PRESETS.map((preset) => {
          const active = (db.profile.customAccentColor ?? null) === preset.color;
          const swatchSurf = resolveDynamicSurface(preset.swatch, theme);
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
                    ? theme.stateSelected
                    : theme.bgSecondary,
                  borderColor: active ? theme.outline : theme.border,
                },
              ]}
              onPress={() => {
                updateProfile({ customAccentColor: preset.color });
                onClose();
              }}
            >
              <View
                style={[
                  styles.swatchCircle,
                  {
                    backgroundColor: swatchSurf.bg,
                    borderColor: theme.outline,
                  },
                ]}
              />
              <Text
                style={{
                  color: active ? theme.onStateSelected : theme.text,
                  fontSize: 12.5,
                  fontWeight: active ? '900' : '700',
                }}
              >
                {accentLabel}
              </Text>
            </AnimatedPressable>
          );
        })}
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
    id: 'quests' | 'clock' | 'calorie' | 'trophy';
    icon: AppIconName;
    iconColor: string;
    title: string;
    desc: string;
    pinnedMsg: string;
    fallbackMsg: string;
  }> = [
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
