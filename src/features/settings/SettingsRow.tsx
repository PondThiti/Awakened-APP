import React from 'react';
import {
  LayoutChangeEvent,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppTheme, radius, resolveDynamicSurface, stroke } from '../../app/theme';
import { AppIcon, AppIconName } from '../components/AppIcons';
import { AnimatedPressable } from '../components/AnimatedComponents';
import { fmt } from '../../l10n/translations';

export const SettingsSection: React.FC<{
  title: string;
  icon: AppIconName;
  iconColor?: string;
  theme: AppTheme;
  highlighted?: boolean;
  collapsible?: boolean;
  expanded?: boolean;
  summaryText?: string;
  onToggleExpand?: () => void;
  onLayout?: (e: LayoutChangeEvent) => void;
  children: React.ReactNode;
}> = ({
  title,
  icon,
  iconColor,
  theme,
  highlighted,
  collapsible = false,
  expanded = true,
  summaryText,
  onToggleExpand,
  onLayout,
  children,
}) => {
  const accent = iconColor ?? theme.secondary;
  if (collapsible) {
    return (
      <View style={styles.sectionWrap} onLayout={onLayout}>
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: theme.card,
              borderColor: highlighted ? theme.primary : theme.border,
              borderWidth: highlighted ? stroke + 0.5 : stroke,
              shadowColor: theme.shadow,
            },
          ]}
        >
          <Pressable
            onPress={onToggleExpand}
            accessibilityRole="button"
            accessibilityLabel={title}
            accessibilityState={{ expanded }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: theme.ui.controlHeight.lg,
              paddingHorizontal: theme.ui.spacing.md,
              paddingVertical: theme.ui.spacing.sm,
              gap: theme.ui.spacing.sm,
              borderBottomWidth: expanded ? 1 : 0,
              borderBottomColor: theme.outlineVariant,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <AppIcon name={icon} size={theme.ui.icon.sm} color={accent} />
              <Text
                style={[
                  styles.sectionTitle,
                  {
                    color: theme.text,
                    fontSize: theme.ui.font.body,
                    lineHeight: theme.ui.lineHeight.body,
                    flexShrink: 1,
                  },
                ]}
                numberOfLines={1}
              >
                {title}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {Boolean(summaryText) && (
                <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
                  {summaryText}
                </Text>
              )}
              <Text style={{ color: theme.textSecondary, fontWeight: '900', fontSize: 14 }}>
                {expanded ? '▴' : '▾'}
              </Text>
            </View>
          </Pressable>
          {expanded && children}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.sectionWrap} onLayout={onLayout}>
      <View style={styles.sectionHeader}>
        <AppIcon name={icon} size={14} color={accent} />
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
          {title}
        </Text>
      </View>
      <View
        style={[
          styles.sectionCard,
          {
            backgroundColor: theme.card,
            borderColor: highlighted ? theme.primary : theme.border,
            borderWidth: highlighted ? stroke + 0.5 : stroke,
            shadowColor: theme.shadow,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
};

export const SettingsToggleSwitch: React.FC<{
  value: boolean;
  onToggle: () => void;
  theme: AppTheme;
  accessibilityLabel: string;
}> = ({ value, onToggle, theme, accessibilityLabel }) => {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      hitSlop={6}
      style={[
        styles.switchTrack,
        {
          backgroundColor: value ? theme.switchTrackOn : theme.switchTrackOff,
          borderColor: value ? theme.outline : theme.outlineVariant,
        },
      ]}
    >
      <View
        style={[
          styles.switchThumb,
          {
            backgroundColor: value ? theme.onSwitchOn : theme.onSwitchOff,
            alignSelf: value ? 'flex-end' : 'flex-start',
          },
        ]}
      />
    </Pressable>
  );
};

export interface SettingsRowProps {
  icon: AppIconName;
  iconColor?: string;
  title: string;
  badge?: string;
  valueText?: string;
  valueSwatchColor?: string;
  switchValue?: boolean;
  onToggleSwitch?: () => void;
  onPress?: () => void;
  onInfoPress?: () => void;
  infoA11yTemplate?: string;
  rightContent?: React.ReactNode;
  destructive?: boolean;
  showDivider?: boolean;
  theme: AppTheme;
}

export const SettingsRow: React.FC<SettingsRowProps> = ({
  icon,
  iconColor,
  title,
  badge,
  valueText,
  valueSwatchColor,
  switchValue,
  onToggleSwitch,
  onPress,
  onInfoPress,
  infoA11yTemplate,
  rightContent,
  destructive = false,
  showDivider = true,
  theme,
}) => {
  const baseColor = destructive ? theme.danger : iconColor ?? theme.secondary;
  const iconSurf = resolveDynamicSurface(baseColor, theme);
  const swatchSurf = valueSwatchColor
    ? resolveDynamicSurface(valueSwatchColor, theme)
    : null;
  const hasSwitch = typeof switchValue === 'boolean' && Boolean(onToggleSwitch);

  const handleRowPress = () => {
    if (onPress) {
      onPress();
    } else if (hasSwitch && onToggleSwitch) {
      onToggleSwitch();
    }
  };

  return (
    <View
      style={[
        styles.rowWrap,
        showDivider && {
          borderBottomWidth: 1,
          borderBottomColor: theme.outlineVariant,
        },
      ]}
    >
      <Pressable
        style={({ pressed }) => [
          styles.rowMain,
          {
            minHeight: theme.ui.controlHeight.md,
            paddingHorizontal: theme.ui.spacing.md,
            paddingVertical: theme.ui.spacing.sm,
          },
          pressed && (onPress || hasSwitch)
            ? { backgroundColor: theme.bgSecondary }
            : null,
        ]}
        onPress={onPress || hasSwitch ? handleRowPress : undefined}
        disabled={!onPress && !hasSwitch}
        accessibilityRole={hasSwitch ? 'switch' : onPress ? 'button' : 'none'}
        accessibilityLabel={badge ? `${title} (${badge})` : title}
        accessibilityState={hasSwitch ? { checked: switchValue } : undefined}
      >
        <View
          style={[
            styles.iconBox,
            {
              backgroundColor: iconSurf.tintBg,
              borderColor: iconSurf.border,
            },
          ]}
        >
          <AppIcon name={icon} size={theme.ui.icon.sm} color={iconSurf.accentText} />
        </View>

        <View style={styles.titleSlot}>
          <Text
            style={[
              styles.rowTitle,
              {
                color: destructive ? theme.danger : theme.text,
                fontSize: theme.ui.font.body,
                lineHeight: theme.ui.lineHeight.body,
              },
            ]}
            numberOfLines={2}
          >
            {title}
          </Text>
          {Boolean(badge) && (
            <View
              style={[
                styles.rowBadge,
                {
                  backgroundColor: theme.warningContainer,
                  borderColor: theme.warning,
                },
              ]}
            >
              <Text
                style={[styles.rowBadgeText, { color: theme.onWarningContainer }]}
                numberOfLines={1}
              >
                {badge}
              </Text>
            </View>
          )}
          {onInfoPress && (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                onInfoPress();
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={
                infoA11yTemplate
                  ? fmt(infoA11yTemplate, { title })
                  : title
              }
              style={[
                styles.infoBtn,
                {
                  backgroundColor: theme.bgSecondary,
                  borderColor: theme.outlineVariant,
                },
              ]}
            >
              <Text style={[styles.infoBtnText, { color: theme.textSecondary }]}>
                i
              </Text>
            </Pressable>
          )}
        </View>

        <View style={styles.rightSlot}>
          {rightContent ? (
            rightContent
          ) : hasSwitch && onToggleSwitch ? (
            <SettingsToggleSwitch
              value={switchValue!}
              onToggle={onToggleSwitch}
              theme={theme}
              accessibilityLabel={title}
            />
          ) : (
            <View style={styles.valueWrap}>
              {swatchSurf && (
                <View
                  style={[
                    styles.swatchDot,
                    {
                      backgroundColor: swatchSurf.bg,
                      borderColor: theme.outline,
                    },
                  ]}
                />
              )}
              {Boolean(valueText) && (
                <Text
                  style={[styles.valueText, { color: theme.textSecondary }]}
                  numberOfLines={1}
                >
                  {valueText}
                </Text>
              )}
              {Boolean(onPress) && (
                <Text style={[styles.chevron, { color: theme.textMuted }]}>
                  ›
                </Text>
              )}
            </View>
          )}
        </View>
      </Pressable>
    </View>
  );
};

export const SettingsInfoModal: React.FC<{
  visible: boolean;
  title: string;
  body: string;
  closeLabel: string;
  theme: AppTheme;
  reduceMotion: boolean;
  onClose: () => void;
}> = ({ visible, title, body, closeLabel, theme, reduceMotion, onClose }) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}
        onPress={onClose}
      >
        <Pressable
          style={[
            styles.modalCard,
            { backgroundColor: theme.card, borderColor: theme.outline },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleRow}>
              <View
                style={[
                  styles.infoCircleLarge,
                  {
                    backgroundColor: theme.primaryContainer,
                    borderColor: theme.outline,
                  },
                ]}
              >
                <Text
                  style={{
                    color: theme.onPrimaryContainer,
                    fontSize: 13,
                    fontWeight: '900',
                  }}
                >
                  i
                </Text>
              </View>
              <Text
                style={[styles.modalTitle, { color: theme.text }]}
                numberOfLines={2}
              >
                {title}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Text style={{ color: theme.textMuted, fontSize: 16, fontWeight: '800' }}>
                ✕
              </Text>
            </Pressable>
          </View>

          <Text style={[styles.modalBody, { color: theme.textSecondary }]}>
            {body}
          </Text>

          <AnimatedPressable
            reduceMotion={reduceMotion}
            style={[
              styles.modalPrimaryBtn,
              { backgroundColor: theme.primary, borderColor: theme.outline },
            ]}
            onPress={onClose}
          >
            <Text style={{ color: theme.onPrimary, fontSize: 13, fontWeight: '900' }}>
              {closeLabel}
            </Text>
          </AnimatedPressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

export const ConfirmDangerModal: React.FC<{
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  theme: AppTheme;
  reduceMotion: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel,
  theme,
  reduceMotion,
  onCancel,
  onConfirm,
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}>
        <View
          style={[
            styles.modalCard,
            { backgroundColor: theme.card, borderColor: theme.danger },
          ]}
        >
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleRow}>
              <View
                style={[
                  styles.infoCircleLarge,
                  {
                    backgroundColor: theme.errorContainer,
                    borderColor: theme.danger,
                  },
                ]}
              >
                <Text
                  style={{
                    color: theme.onErrorContainer,
                    fontSize: 13,
                    fontWeight: '900',
                  }}
                >
                  !
                </Text>
              </View>
              <Text
                style={[styles.modalTitle, { color: theme.danger }]}
                numberOfLines={2}
              >
                {title}
              </Text>
            </View>
          </View>

          <Text style={[styles.modalBody, { color: theme.textSecondary }]}>
            {body}
          </Text>

          <View style={styles.confirmBtnRow}>
            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.confirmBtn,
                {
                  backgroundColor: theme.bgSecondary,
                  borderColor: theme.border,
                },
              ]}
              onPress={onCancel}
            >
              <Text style={{ color: theme.text, fontSize: 12.5, fontWeight: '800' }}>
                {cancelLabel}
              </Text>
            </AnimatedPressable>
            <AnimatedPressable
              reduceMotion={reduceMotion}
              style={[
                styles.confirmBtn,
                {
                  backgroundColor: theme.danger,
                  borderColor: theme.outline,
                },
              ]}
              onPress={onConfirm}
            >
              <Text style={{ color: theme.onError, fontSize: 12.5, fontWeight: '900' }}>
                {confirmLabel}
              </Text>
            </AnimatedPressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  sectionWrap: {
    gap: 6,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  sectionCard: {
    borderRadius: radius.card,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  rowWrap: {
    width: '100%',
  },
  rowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 10,
    minHeight: 50,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleSlot: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  rowBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  rowBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
    lineHeight: 13,
  },
  infoBtn: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  infoBtnText: {
    fontSize: 11,
    fontWeight: '900',
    lineHeight: 13,
  },
  rightSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    maxWidth: '48%',
  },
  valueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swatchDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
  },
  valueText: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  chevron: {
    fontSize: 19,
    fontWeight: '800',
    lineHeight: 20,
    marginLeft: 2,
  },
  switchTrack: {
    width: 44,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 2,
    justifyContent: 'center',
  },
  switchThumb: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  modalBackdrop: {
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  infoCircleLarge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '900',
    flex: 1,
  },
  modalBody: {
    fontSize: 12.5,
    lineHeight: 19,
  },
  modalPrimaryBtn: {
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radius.chip,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  confirmBtn: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.chip,
    borderWidth: stroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
