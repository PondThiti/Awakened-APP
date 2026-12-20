import { describe, expect, it } from 'vitest';
import {
  PIN_KDF_ITERATIONS,
  generatePinSalt,
  generateRecoveryCode,
  hashPin,
  sha256Hex,
  verifyPin,
  verifyRecoveryCode,
} from '../src/core/utils/pinSecurity';
import {
  sanitizeBackupProfile,
  sanitizeBackupState,
  validateAndNormalizeBackupJson,
} from '../src/core/utils/backupSecurity';
import { UserProfile } from '../src/core/engine/types';

function makeDummyProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 1,
    displayName: 'Hunter',
    totalXp: 500,
    waterGoalMl: 2000,
    weeklyGoalDays: 4,
    weekStartDay: 1,
    longestStreak: 7,
    freezeTokens: 1,
    lastFreezeGrantWeek: '2026-12-14',
    availableMinutesPerDay: 30,
    restModeToday: null,
    dailyQuestSwapUsedDay: null,
    dashboardCardsOrder: ['hero', 'quests'],
    hiddenDashboardCards: [],
    language: 'th',
    theme: 'dark',
    soundEnabled: true,
    reduceEffects: false,
    appLockPin: null,
    appLockPinLength: 4,
    appLockPinHash: null,
    appLockSalt: null,
    appLockRecoveryCode: null,
    createdAt: 1700000000000,
    ...overrides,
  };
}

describe('PIN Security (CSPRNG + PBKDF2-HMAC-SHA256)', () => {
  it('generates 128-bit hex salts and PBKDF2-HMAC-SHA256 hashes with 10,000 iterations', () => {
    const salt1 = generatePinSalt();
    const salt2 = generatePinSalt();
    expect(salt1).toMatch(/^[0-9a-f]{32}$/);
    expect(salt2).toMatch(/^[0-9a-f]{32}$/);
    expect(salt1).not.toBe(salt2);

    const hash = hashPin('2580', salt1);
    expect(hash.startsWith(`pbkdf2:${PIN_KDF_ITERATIONS}:`)).toBe(true);
    expect(PIN_KDF_ITERATIONS).toBeGreaterThanOrEqual(10_000);

    expect(
      verifyPin('2580', { appLockPin: null, appLockPinHash: hash, appLockSalt: salt1 })
    ).toBe(true);
    expect(
      verifyPin('2581', { appLockPin: null, appLockPinHash: hash, appLockSalt: salt1 })
    ).toBe(false);
  });

  it('remains backward-compatible with legacy 64-round SHA-256 hashes', () => {
    const salt = '0123456789abcdef';
    let legacy = sha256Hex(`awakened:v1:${salt}:1234`);
    for (let i = 0; i < 64; i++) {
      legacy = sha256Hex(`${legacy}:${salt}:${i}`);
    }
    expect(
      verifyPin('1234', { appLockPin: null, appLockPinHash: legacy, appLockSalt: salt })
    ).toBe(true);
    expect(
      verifyPin('9999', { appLockPin: null, appLockPinHash: legacy, appLockSalt: salt })
    ).toBe(false);
  });

  it('generates unbiased AWK-XXXX-XXXX recovery codes', () => {
    const code = generateRecoveryCode();
    expect(code).toMatch(/^AWK-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(verifyRecoveryCode(code.toLowerCase(), code)).toBe(true);
  });
});

describe('Backup Sanitization & Import Validation', () => {
  it('strips appLockPin, appLockPinHash, appLockSalt, appLockRecoveryCode, and lockout state on export', () => {
    const profile = makeDummyProfile({
      appLockPin: '1234',
      appLockPinHash: 'pbkdf2:10000:deadbeef',
      appLockSalt: 'abcdef0123456789',
      appLockRecoveryCode: 'AWK-ABCD-EFGH',
      appLockFailedAttempts: 5,
      appLockLockedUntilMs: 9999999999,
    });
    const sanitized = sanitizeBackupProfile(profile);
    expect(sanitized.appLockPin).toBeNull();
    expect(sanitized.appLockPinHash).toBeNull();
    expect(sanitized.appLockSalt).toBeNull();
    expect(sanitized.appLockRecoveryCode).toBeNull();
    expect(sanitized.appLockFailedAttempts).toBe(0);
    expect(sanitized.appLockLockedUntilMs).toBeNull();
    expect(sanitized.totalXp).toBe(500);

    const state = sanitizeBackupState({ profile, activities: [] });
    expect(state.profile.appLockRecoveryCode).toBeNull();
  });

  it('rejects negative totalXp, NaN, and malformed collection types on import', () => {
    const defaultProfile = makeDummyProfile({ totalXp: 0 });
    const defaultState = { profile: defaultProfile, activities: [] as unknown[] };

    const negXp = validateAndNormalizeBackupJson(
      JSON.stringify({ data: { profile: { totalXp: -100 } } }),
      defaultState,
      defaultProfile
    );
    expect(negXp.ok).toBe(false);

    const badActivities = validateAndNormalizeBackupJson(
      JSON.stringify({ data: { profile: { totalXp: 100 }, activities: 'not-an-array' } }),
      defaultState,
      defaultProfile
    );
    expect(badActivities.ok).toBe(false);

    const valid = validateAndNormalizeBackupJson(
      JSON.stringify({
        data: {
          profile: {
            totalXp: 750,
            theme: 'light',
            appLockPinHash: 'attacker-hash',
            appLockRecoveryCode: 'AWK-EVIL-CODE',
          },
          activities: [],
        },
      }),
      defaultState,
      defaultProfile
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.state.profile.totalXp).toBe(750);
      expect(valid.state.profile.theme).toBe('light');
      expect(valid.state.profile.appLockPinHash).toBeNull();
      expect(valid.state.profile.appLockRecoveryCode).toBeNull();
    }
  });

  it('rejects null/malformed nested objects, dashboardCardsOrder, displayName, and weekStartDay', () => {
    const defaultProfile = makeDummyProfile({
      totalXp: 0,
      notifications: {
        enabled: false,
        permissionAsked: false,
        morningReminderEnabled: false,
        morningReminderTime: '08:00',
        eveningReminderEnabled: false,
        eveningReminderTime: '20:00',
      },
    });
    const defaultState = {
      profile: defaultProfile,
      activities: [] as unknown[],
      onboarding: { completed: true },
      playerStats: { STR: 10, VIT: 10, INT: 10, WIL: 10 },
    };

    const badCases = [
      { profile: { totalXp: 10 }, onboarding: null },
      { profile: { totalXp: 10 }, playerStats: null },
      { profile: { totalXp: 10 }, playerStats: { STR: -1 } },
      { profile: { totalXp: 10, notifications: null } },
      { profile: { totalXp: 10, alarm: 'invalid' } },
      { profile: { totalXp: 10, dashboardCardsOrder: 'bad' } },
      { profile: { totalXp: 10, dashboardCardsOrder: [123] } },
      { profile: { totalXp: 10, displayName: 12345 } },
      { profile: { totalXp: 10, weekStartDay: 99 } },
    ];

    for (const data of badCases) {
      const res = validateAndNormalizeBackupJson(
        JSON.stringify({ data }),
        defaultState,
        defaultProfile
      );
      expect(res.ok).toBe(false);
    }

    const partialValid = validateAndNormalizeBackupJson(
      JSON.stringify({
        data: {
          profile: {
            totalXp: 100,
            displayName: 'Jin',
            weekStartDay: 1,
            notifications: { enabled: true },
            systemModeConfig: {
              showActivationPopup: false,
              hapticsEnabled: false,
              quietHours: { enabled: true, startTime: '23:00', endTime: '06:30', allowCritical: false },
            },
          },
          playerStats: { STR: 25 },
          systemEventHistory: [],
        },
      }),
      defaultState,
      defaultProfile
    );
    expect(partialValid.ok).toBe(true);
    if (partialValid.ok) {
      expect(partialValid.state.profile.notifications?.morningReminderTime).toBe('08:00');
      expect(partialValid.state.playerStats.VIT).toBe(10);
      expect(partialValid.state.profile.systemModeConfig?.showActivationPopup).toBe(false);
      expect(partialValid.state.profile.systemModeConfig?.hapticsEnabled).toBe(false);
      expect(partialValid.state.profile.systemModeConfig?.typewriterEnabled).toBe(true);
      expect(partialValid.state.profile.systemModeConfig?.quietHours?.startTime).toBe('23:00');
    }

    // Reject malformed systemModeConfig & systemEventHistory types
    const badSystemCfg = validateAndNormalizeBackupJson(
      JSON.stringify({ data: { profile: { totalXp: 10, systemModeConfig: 'bad' } } }),
      defaultState,
      defaultProfile
    );
    expect(badSystemCfg.ok).toBe(false);

    const badHistory = validateAndNormalizeBackupJson(
      JSON.stringify({ data: { profile: { totalXp: 10 }, systemEventHistory: 'not-array' } }),
      defaultState,
      defaultProfile
    );
    expect(badHistory.ok).toBe(false);
  });
});
