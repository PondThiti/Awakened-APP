import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../src/app/theme';

const rootDir = path.resolve(__dirname, '..');

describe('Phase 6: 6 Adaptive & Monochrome Character App Icons (activity-alias)', () => {
  it('1. Generates adaptive (bg + fg + Android 13+ monochrome) and API 24 fallback icons for all 6 characters', () => {
    for (const charId of CHARACTER_IDS) {
      const adaptivePath = path.join(
        rootDir,
        `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_${charId}.xml`
      );
      const legacyPath = path.join(
        rootDir,
        `android/app/src/main/res/mipmap-anydpi/ic_launcher_${charId}.xml`
      );
      const bgPath = path.join(
        rootDir,
        `android/app/src/main/res/drawable/ic_launcher_${charId}_bg.xml`
      );
      const fgPath = path.join(
        rootDir,
        `android/app/src/main/res/drawable/ic_launcher_${charId}_fg.xml`
      );
      const monoPath = path.join(
        rootDir,
        `android/app/src/main/res/drawable/ic_launcher_${charId}_mono.xml`
      );

      expect(fs.existsSync(adaptivePath), `Missing adaptive icon ${adaptivePath}`).toBe(true);
      expect(fs.existsSync(legacyPath), `Missing API 24 fallback ${legacyPath}`).toBe(true);
      expect(fs.existsSync(bgPath), `Missing bg ${bgPath}`).toBe(true);
      expect(fs.existsSync(fgPath), `Missing fg ${fgPath}`).toBe(true);
      expect(fs.existsSync(monoPath), `Missing mono ${monoPath}`).toBe(true);

      const adaptiveXml = fs.readFileSync(adaptivePath, 'utf8');
      expect(adaptiveXml).toContain('<adaptive-icon');
      expect(adaptiveXml).toContain(`@drawable/ic_launcher_${charId}_bg`);
      expect(adaptiveXml).toContain(`@drawable/ic_launcher_${charId}_fg`);
      expect(adaptiveXml).toContain(`<monochrome android:drawable="@drawable/ic_launcher_${charId}_mono"`);
    }
  });

  it('2. Declares 6 activity-alias entries in AndroidManifest.xml with exactly 1 default enabled and MainActivity always active', () => {
    const manifest = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/AndroidManifest.xml'),
      'utf8'
    );

    const aliasNames = [
      '.LauncherInky',
      '.LauncherMochi',
      '.LauncherSprout',
      '.LauncherNyx',
      '.LauncherVolt',
      '.LauncherEmber',
    ];
    for (const alias of aliasNames) {
      expect(manifest, `Missing alias ${alias}`).toContain(`android:name="${alias}"`);
    }

    const enabledTrueCount = (manifest.match(/<activity-alias[\s\S]*?android:enabled="true"/g) ?? []).length;
    const enabledFalseCount = (manifest.match(/<activity-alias[\s\S]*?android:enabled="false"/g) ?? []).length;
    expect(enabledTrueCount).toBe(1);
    expect(enabledFalseCount).toBe(5);

    // Exactly 6 LAUNCHER categories total (one per alias, zero directly on MainActivity -> no duplicate icon)
    const launcherCount = (manifest.match(/android\.intent\.category\.LAUNCHER/g) ?? []).length;
    expect(launcherCount).toBe(6);

    // MainActivity stays exported with deep-link intent-filter so widgets & alarms never break
    expect(manifest).toContain('android:name=".MainActivity"');
    expect(manifest).toContain('android:scheme="com.awakened.liferpg"');
  });

  it('3. Switches icons safely (enable target first, DONT_KILL_APP, idempotent) and follows characterId only', () => {
    const switcherKt = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/awakened/liferpg/AwakenedIconSwitcher.kt'),
      'utf8'
    );
    expect(switcherKt).toContain('COMPONENT_ENABLED_STATE_ENABLED');
    expect(switcherKt).toContain('COMPONENT_ENABLED_STATE_DISABLED');
    expect(switcherKt).toContain('PackageManager.DONT_KILL_APP');
    expect(switcherKt.indexOf('COMPONENT_ENABLED_STATE_ENABLED')).toBeLessThan(
      switcherKt.indexOf('COMPONENT_ENABLED_STATE_DISABLED')
    );

    const repoSrc = fs.readFileSync(path.join(rootDir, 'src/data/repository.tsx'), 'utf8');
    expect(repoSrc).toContain('if (patch.characterId && patch.characterId !== prevCharId)');
    expect(repoSrc).toContain('setAppIconForCharacter(patch.characterId)');
  });
});
