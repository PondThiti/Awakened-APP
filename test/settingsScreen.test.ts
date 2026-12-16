import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(__dirname, '..');

describe('Phase 2: Modular Grouped Settings Screen', () => {
  it('separates Settings cleanly out of ProfileScreen.tsx', () => {
    const profileSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/profile/ProfileScreen.tsx'),
      'utf8'
    );
    const lineCount = profileSrc.split(/\r?\n/).length;

    expect(profileSrc).toContain("from '../settings/SettingsScreen'");
    expect(profileSrc).toContain('<SettingsScreen');
    expect(lineCount).toBeLessThan(3000);
  });

  it('organizes SettingsScreen into all 5 required groups and supports widget deep links', () => {
    const settingsSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/settings/SettingsScreen.tsx'),
      'utf8'
    );

    expect(settingsSrc).toContain('st.groupAppearance');
    expect(settingsSrc).toContain('st.groupNotifications');
    expect(settingsSrc).toContain('st.groupSecurity');
    expect(settingsSrc).toContain('st.groupData');
    expect(settingsSrc).toContain('st.groupAboutUpdates');

    // Deep-link focus targets from Android widgets
    expect(settingsSrc).toContain("focusRequest.section === 'widgets'");
    expect(settingsSrc).toContain("notifications: 'notifications'");
    expect(settingsSrc).toContain("privacy: 'security'");
    expect(settingsSrc).toContain("personal_data: 'data'");

    // Info (i) modal for detailed explanations instead of cluttered rows
    expect(settingsSrc).toContain('SettingsInfoModal');
    expect(settingsSrc).toContain('onInfoPress');
  });

  it('guards every destructive delete, reset, and backup overwrite behind a confirmation warning modal', () => {
    const settingsSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/settings/SettingsScreen.tsx'),
      'utf8'
    );
    const modalsSrc = fs.readFileSync(
      path.join(rootDir, 'src/features/settings/SettingsModals.tsx'),
      'utf8'
    );

    // Clear meals, clear journals, and 2-step reset all require ConfirmDangerModal
    expect(settingsSrc).toContain('ConfirmDangerModal');
    expect(settingsSrc).toContain("setDangerAction('clear_meals')");
    expect(settingsSrc).toContain("setDangerAction('clear_journals')");
    expect(settingsSrc).toContain("setDangerAction('reset_step1')");
    expect(settingsSrc).toContain("setDangerAction('reset_step2')");

    // Backup import requires overwrite confirmation before calling importBackupJson
    expect(modalsSrc).toContain('ConfirmDangerModal');
    expect(modalsSrc).toContain('confirmImportOverwriteTitle');
    expect(modalsSrc).toContain('setConfirmOverwriteOpen(true)');
  });
});
