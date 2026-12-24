import type {
  CharacterId,
  CharacterMotif,
  ThemeMode,
  UiLayoutMode,
  UiSizePreset,
} from '../core/engine/types';

export const UI_LAYOUT_MODES: readonly UiLayoutMode[] = ['new', 'classic'] as const;

export function isValidUiLayoutMode(value: unknown): value is UiLayoutMode {
  return value === 'new' || value === 'classic';
}

export function resolveUiLayoutMode(value: unknown): UiLayoutMode {
  return value === 'classic' ? 'classic' : 'new';
}

export const UI_SIZE_PRESETS: readonly UiSizePreset[] = [
  'small',
  'normal',
  'large',
  'xlarge',
] as const;

export const UI_SIZE_MULTIPLIERS: Record<UiSizePreset, number> = {
  small: 0.9,
  normal: 1.0,
  large: 1.15,
  xlarge: 1.3,
};

export interface UiScaleOptions {
  uiSize?: UiSizePreset;
  uiLayout?: UiLayoutMode;
  screenWidth?: number;
  fontScale?: number;
  systemMode?: boolean;
}

export interface ThemeUiTokens {
  preset: UiSizePreset;
  scale: number;
  fontScaleFactor: number;
  font: {
    xs: number;
    sm: number;
    body: number;
    md: number;
    title: number;
    lg: number;
    xl: number;
    display: number;
  };
  lineHeight: {
    xs: number;
    sm: number;
    body: number;
    md: number;
    title: number;
    lg: number;
    xl: number;
  };
  spacing: {
    xxs: number;
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
  icon: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
  controlHeight: {
    sm: number;
    md: number;
    lg: number;
    fab: number;
    tabBar: number;
  };
  fontSize: (base: number) => number;
  space: (base: number) => number;
  iconSize: (base: number) => number;
  touchHeight: (base?: number) => number;
}

export function isValidUiSizePreset(value: unknown): value is UiSizePreset {
  return (
    value === 'small' ||
    value === 'normal' ||
    value === 'large' ||
    value === 'xlarge'
  );
}

/**
 * Resolves the UI scale multiplier.
 * - Explicit user choice maps directly to 0.9 / 1.0 / 1.15 / 1.3.
 * - Unset default adapts gently to screen width (360dp baseline -> 1.0).
 */
export function resolveAdaptiveUiScale(
  preset?: UiSizePreset,
  screenWidth?: number
): { preset: UiSizePreset; scale: number } {
  if (isValidUiSizePreset(preset)) {
    return { preset, scale: UI_SIZE_MULTIPLIERS[preset] };
  }
  const w =
    typeof screenWidth === 'number' && Number.isFinite(screenWidth) && screenWidth > 0
      ? screenWidth
      : 390;
  if (w < 340) return { preset: 'small', scale: 0.9 };
  if (w < 360) return { preset: 'normal', scale: 0.95 };
  if (w < 430) return { preset: 'normal', scale: 1.0 };
  if (w < 600) return { preset: 'normal', scale: 1.05 };
  return { preset: 'large', scale: 1.15 };
}

/**
 * Builds shared UI tokens (font, Thai-safe lineHeight, spacing, icon, >=48dp controlHeight).
 * Respects Android accessibility fontScale (e.g. 1.3) while preventing runaway clipping.
 */
export function buildUiTokens(options?: UiScaleOptions): ThemeUiTokens {
  const { preset, scale } = resolveAdaptiveUiScale(options?.uiSize, options?.screenWidth);
  const sysFontScale =
    typeof options?.fontScale === 'number' &&
    Number.isFinite(options.fontScale) &&
    options.fontScale > 0
      ? options.fontScale
      : 1;

  // Guard combined font magnification (scale * sysFontScale <= 1.55) so Thai vowels/tone marks never clip
  const fontScaleFactor =
    sysFontScale > 1.02
      ? Math.max(0.85, Math.min(scale, 1.55 / sysFontScale))
      : scale;

  const narrowWidth =
    typeof options?.screenWidth === 'number' &&
    Number.isFinite(options.screenWidth) &&
    options.screenWidth > 0 &&
    options.screenWidth <= 360;
  const spaceScale = narrowWidth ? Math.min(scale, 1.12) : scale;

  const fontSize = (base: number): number =>
    Math.max(10, Math.round(base * fontScaleFactor * 2) / 2);
  const thaiLineHeight = (fs: number): number => Math.ceil(fs * 1.44);
  const space = (base: number): number => Math.max(2, Math.round(base * spaceScale));
  const iconSize = (base: number): number => Math.max(12, Math.round(base * scale));
  const touchHeight = (base: number = 48): number =>
    Math.max(48, Math.round(Math.max(48, base) * scale));

  const fXs = fontSize(11);
  const fSm = fontSize(12);
  const fBody = fontSize(13.5);
  const fMd = fontSize(15);
  const fTitle = fontSize(16.5);
  const fLg = fontSize(19);
  const fXl = fontSize(22);
  const fDisplay = fontSize(28);

  return {
    preset,
    scale,
    fontScaleFactor,
    font: {
      xs: fXs,
      sm: fSm,
      body: fBody,
      md: fMd,
      title: fTitle,
      lg: fLg,
      xl: fXl,
      display: fDisplay,
    },
    lineHeight: {
      xs: thaiLineHeight(fXs),
      sm: thaiLineHeight(fSm),
      body: thaiLineHeight(fBody),
      md: thaiLineHeight(fMd),
      title: thaiLineHeight(fTitle),
      lg: thaiLineHeight(fLg),
      xl: thaiLineHeight(fXl),
    },
    spacing: {
      xxs: space(4),
      xs: space(6),
      sm: space(10),
      md: space(14),
      lg: space(18),
      xl: space(24),
    },
    icon: {
      xs: iconSize(13),
      sm: iconSize(16),
      md: iconSize(19),
      lg: iconSize(23),
      xl: iconSize(28),
    },
    controlHeight: {
      sm: touchHeight(48),
      md: touchHeight(48),
      lg: touchHeight(52),
      fab: Math.max(56, Math.round(56 * Math.min(scale, 1.15))),
      tabBar: Math.max(56, Math.round(58 * Math.min(scale, 1.15))),
    },
    fontSize,
    space,
    iconSize,
    touchHeight,
  };
}

export const DEFAULT_UI_TOKENS: ThemeUiTokens = buildUiTokens({ uiSize: 'normal' });

/**
 * Awakened Design System — Central Semantic Tokens & WCAG 2.1 Contrast Engine
 * Pure TypeScript (no react-native imports) so it can be tested directly in Vitest
 * and shared across Mobile (iOS/Android) and Web/PC.
 *
 * All application colors MUST be defined here and referenced via semantic tokens.
 */
export const colors = {
  ink: '#16142B',
  cream: '#FBF8F3',
  white: '#FFFFFF',
  peach: '#FFB88A',
  peachSoft: '#FFE3CC',
  line: '#D9D6DE',
} as const;

export const CHARACTER_IDS: readonly CharacterId[] = [
  'inky',
  'mochi',
  'sprout',
  'nyx',
  'volt',
  'ember',
] as const;

export interface CharacterSvgPalette {
  body: string;
  shade: string;
  highlight: string;
  outline: string;
  accent: string;
  accentSoft: string;
  accentDeep: string;
  eyeFill: string;
  pupil: string;
  eyeGleam: string;
  blush: string;
  crown: string;
  crownGem: string;
  aura: string;
  belly: string;
  bellyLine: string;
  ruff: string;
  ruffShade: string;
  moon: string;
  visor: string;
  spark: string;
  dew: string;
  horn: string;
  wingOuter: string;
  wingInner: string;
  flameCore: string;
  flowerCenter: string;
  blossomPetal: string;
  blossomCenter: string;
}

/**
 * Canonical SVG vector palettes for all 6 Awakened companion characters.
 * Shared across React Native SVG rendering and Android VectorDrawable generation.
 */
export const CHARACTER_PALETTES: Record<CharacterId, CharacterSvgPalette> = {
  inky: {
    body: '#1B1836',
    shade: '#100E24',
    highlight: '#453F75',
    outline: '#0D0B1C',
    accent: '#FFB88A',
    accentSoft: '#FFE3CC',
    accentDeep: '#9A4D1C',
    eyeFill: '#FBF8F3',
    pupil: '#16142B',
    eyeGleam: '#FFFFFF',
    blush: '#FF9B73',
    crown: '#FFB88A',
    crownGem: '#FBF8F3',
    aura: '#FFE3CC',
    belly: '#FBF8F3',
    bellyLine: '#FFB88A',
    ruff: '#FFE3CC',
    ruffShade: '#FFB88A',
    moon: '#FFE3CC',
    visor: '#100E24',
    spark: '#FFE3CC',
    dew: '#FFE3CC',
    horn: '#FFB88A',
    wingOuter: '#1B1836',
    wingInner: '#FFB88A',
    flameCore: '#FFE3CC',
    flowerCenter: '#FFD166',
    blossomPetal: '#FFE3CC',
    blossomCenter: '#FFB88A',
  },
  mochi: {
    body: '#FFF6F9',
    shade: '#F9DCE6',
    highlight: '#FFFFFF',
    outline: '#3B1C2E',
    accent: '#FF85AB',
    accentSoft: '#FFD4E2',
    accentDeep: '#9D174D',
    eyeFill: '#3B1C2E',
    pupil: '#FFFFFF',
    eyeGleam: '#FFFFFF',
    blush: '#FF9BB8',
    crown: '#FFD166',
    crownGem: '#FF85AB',
    aura: '#FFD6E5',
    belly: '#FFF6F9',
    bellyLine: '#F9DCE6',
    ruff: '#FFD6E5',
    ruffShade: '#F9DCE6',
    moon: '#FFD166',
    visor: '#3B1C2E',
    spark: '#FFD6E5',
    dew: '#FFE0EB',
    horn: '#FFD166',
    wingOuter: '#FF85AB',
    wingInner: '#FFD4E2',
    flameCore: '#FFF6F9',
    flowerCenter: '#FFD166',
    blossomPetal: '#FF85AB',
    blossomCenter: '#FFD166',
  },
  sprout: {
    body: '#4F9E6B',
    shade: '#387B50',
    highlight: '#7AC493',
    outline: '#142E1F',
    accent: '#8CE06C',
    accentSoft: '#D8F3DC',
    accentDeep: '#2D8A52',
    eyeFill: '#142E1F',
    pupil: '#FFFFFF',
    eyeGleam: '#FFFFFF',
    blush: '#F4A28C',
    crown: '#F4C95D',
    crownGem: '#8CE06C',
    aura: '#D8F3DC',
    belly: '#EAF8EE',
    bellyLine: '#7AC493',
    ruff: '#EAF8EE',
    ruffShade: '#D8F3DC',
    moon: '#F4C95D',
    visor: '#142E1F',
    spark: '#C4F7EA',
    dew: '#C4F7EA',
    horn: '#F4C95D',
    wingOuter: '#2D8A52',
    wingInner: '#8CE06C',
    flameCore: '#FEF08A',
    flowerCenter: '#F59E0B',
    blossomPetal: '#FEF08A',
    blossomCenter: '#F59E0B',
  },
  nyx: {
    body: '#252E5E',
    shade: '#161B3B',
    highlight: '#455196',
    outline: '#0C0F24',
    accent: '#8B5CF6',
    accentSoft: '#DDD6FE',
    accentDeep: '#5B21B6',
    eyeFill: '#FDE68A',
    pupil: '#161B3B',
    eyeGleam: '#FFFFFF',
    blush: '#7C6CE0',
    crown: '#FDE68A',
    crownGem: '#8B5CF6',
    aura: '#DDD6FE',
    belly: '#E2DCFF',
    bellyLine: '#C4B5FD',
    ruff: '#E2DCFF',
    ruffShade: '#C4B5FD',
    moon: '#FDE68A',
    visor: '#0C0F24',
    spark: '#DDD6FE',
    dew: '#DDD6FE',
    horn: '#FDE68A',
    wingOuter: '#252E5E',
    wingInner: '#8B5CF6',
    flameCore: '#FDE68A',
    flowerCenter: '#FDE68A',
    blossomPetal: '#DDD6FE',
    blossomCenter: '#FDE68A',
  },
  volt: {
    body: '#2A3142',
    shade: '#1B202E',
    highlight: '#4E5B78',
    outline: '#0B0E17',
    accent: '#38BDF8',
    accentSoft: '#BAE6FD',
    accentDeep: '#0284C7',
    eyeFill: '#38BDF8',
    pupil: '#0D1526',
    eyeGleam: '#FFFFFF',
    blush: '#0EA5E9',
    crown: '#38BDF8',
    crownGem: '#BAE6FD',
    aura: '#BAE6FD',
    belly: '#1B202E',
    bellyLine: '#38BDF8',
    ruff: '#BAE6FD',
    ruffShade: '#38BDF8',
    moon: '#BAE6FD',
    visor: '#0D1526',
    spark: '#BAE6FD',
    dew: '#BAE6FD',
    horn: '#38BDF8',
    wingOuter: '#0284C7',
    wingInner: '#38BDF8',
    flameCore: '#BAE6FD',
    flowerCenter: '#BAE6FD',
    blossomPetal: '#BAE6FD',
    blossomCenter: '#38BDF8',
  },
  ember: {
    body: '#CF323E',
    shade: '#9A1D28',
    highlight: '#EB606B',
    outline: '#2E0D13',
    accent: '#F59E0B',
    accentSoft: '#FDE68A',
    accentDeep: '#B91C2C',
    eyeFill: '#FEF08A',
    pupil: '#2E0D13',
    eyeGleam: '#FFFFFF',
    blush: '#FB7185',
    crown: '#F59E0B',
    crownGem: '#CF323E',
    aura: '#FDE68A',
    belly: '#FEF0B3',
    bellyLine: '#E09F3E',
    ruff: '#FEF0B3',
    ruffShade: '#FDE68A',
    moon: '#FEF08A',
    visor: '#2E0D13',
    spark: '#FEF9C3',
    dew: '#FEF9C3',
    horn: '#FCD34D',
    wingOuter: '#B91C2C',
    wingInner: '#FB923C',
    flameCore: '#FEF9C3',
    flowerCenter: '#FEF08A',
    blossomPetal: '#FDE68A',
    blossomCenter: '#F59E0B',
  },
};

export interface CharacterThemeModeSeed {
  background: string;
  surface: string;
  surfaceVariant: string;
  headerSurface: string;
  primary: string;
  headerSubtle: string;
  outlineLight: string;
  shadow: string;
  iconBg: string;
}

export interface CharacterThemeSeed {
  id: CharacterId;
  motif: CharacterMotif;
  light: CharacterThemeModeSeed;
  dark: CharacterThemeModeSeed;
}

export const CHARACTER_THEME_SEEDS: Record<CharacterId, CharacterThemeSeed> = {
  inky: {
    id: 'inky',
    motif: 'ink_drops',
    light: {
      background: '#FBF8F3',
      surface: '#FFFFFF',
      surfaceVariant: '#F3EFE6',
      headerSurface: '#16142B',
      primary: '#FFB88A',
      headerSubtle: '#FFE3CC',
      outlineLight: '#16142B',
      shadow: '#16142B',
      iconBg: '#FFE3CC',
    },
    dark: {
      background: '#16142B',
      surface: '#1D1A36',
      surfaceVariant: '#262344',
      headerSurface: '#121024',
      primary: '#FFB88A',
      headerSubtle: '#FFE3CC',
      outlineLight: '#16142B',
      shadow: '#0B0A18',
      iconBg: '#16142B',
    },
  },
  mochi: {
    id: 'mochi',
    motif: 'sakura_petals',
    light: {
      background: '#FFF6F8',
      surface: '#FFFFFF',
      surfaceVariant: '#FCE8F0',
      headerSurface: '#461932',
      primary: '#FF85AB',
      headerSubtle: '#FFD6E5',
      outlineLight: '#3B1C2E',
      shadow: '#3B1C2E',
      iconBg: '#FFE0EB',
    },
    dark: {
      background: '#1E131B',
      surface: '#2A1B26',
      surfaceVariant: '#382433',
      headerSurface: '#160D14',
      primary: '#FF9EBC',
      headerSubtle: '#FFD6E5',
      outlineLight: '#3B1C2E',
      shadow: '#0F080D',
      iconBg: '#2A1B26',
    },
  },
  sprout: {
    id: 'sprout',
    motif: 'forest_leaves',
    light: {
      background: '#F3FAF4',
      surface: '#FFFFFF',
      surfaceVariant: '#E3F3E6',
      headerSurface: '#143222',
      primary: '#4CA66B',
      headerSubtle: '#D8F3DC',
      outlineLight: '#142E1F',
      shadow: '#142E1F',
      iconBg: '#D8F3DC',
    },
    dark: {
      background: '#101C15',
      surface: '#182920',
      surfaceVariant: '#22382B',
      headerSurface: '#0B140F',
      primary: '#6FD18D',
      headerSubtle: '#C9F2D4',
      outlineLight: '#142E1F',
      shadow: '#070E0A',
      iconBg: '#182920',
    },
  },
  nyx: {
    id: 'nyx',
    motif: 'moon_stars',
    light: {
      background: '#F4F3FB',
      surface: '#FFFFFF',
      surfaceVariant: '#E7E4F8',
      headerSurface: '#181A3D',
      primary: '#6D5BD0',
      headerSubtle: '#FDE68A',
      outlineLight: '#151738',
      shadow: '#151738',
      iconBg: '#E4E0FA',
    },
    dark: {
      background: '#0E1124',
      surface: '#171C38',
      surfaceVariant: '#22284F',
      headerSurface: '#090B1A',
      primary: '#A78BFA',
      headerSubtle: '#FDE68A',
      outlineLight: '#151738',
      shadow: '#060712',
      iconBg: '#171C38',
    },
  },
  volt: {
    id: 'volt',
    motif: 'circuit_sparks',
    light: {
      background: '#F1F7FC',
      surface: '#FFFFFF',
      surfaceVariant: '#E1EEF9',
      headerSurface: '#0D1726',
      primary: '#0EA5E9',
      headerSubtle: '#BAE6FD',
      outlineLight: '#0F172A',
      shadow: '#0F172A',
      iconBg: '#D8F0FE',
    },
    dark: {
      background: '#0B0F17',
      surface: '#131A28',
      surfaceVariant: '#1C263B',
      headerSurface: '#070A10',
      primary: '#38BDF8',
      headerSubtle: '#BAE6FD',
      outlineLight: '#0F172A',
      shadow: '#05070C',
      iconBg: '#131A28',
    },
  },
  ember: {
    id: 'ember',
    motif: 'flame_embers',
    light: {
      background: '#FFF5F2',
      surface: '#FFFFFF',
      surfaceVariant: '#FCE6DF',
      headerSurface: '#3A1016',
      primary: '#D93844',
      headerSubtle: '#FDE68A',
      outlineLight: '#2E0D13',
      shadow: '#2E0D13',
      iconBg: '#FFE2DA',
    },
    dark: {
      background: '#1A0E10',
      surface: '#281519',
      surfaceVariant: '#381E23',
      headerSurface: '#12080A',
      primary: '#F97316',
      headerSubtle: '#FDE68A',
      outlineLight: '#2E0D13',
      shadow: '#0D0607',
      iconBg: '#281519',
    },
  },
};

export function isValidCharacterId(id: unknown): id is CharacterId {
  return typeof id === 'string' && (CHARACTER_IDS as readonly string[]).includes(id);
}

export function getCharacterDefaultAccent(
  characterId: CharacterId = 'inky',
  mode: ThemeMode = 'light'
): string {
  const seed = CHARACTER_THEME_SEEDS[characterId] ?? CHARACTER_THEME_SEEDS.inky;
  return seed[mode].primary;
}

/**
 * Centralized Achievement Tier accent seeds (always resolved through resolveDynamicSurface).
 */
export const TIER_COLORS = {
  bronze: '#D97706',
  silver: '#94A3B8',
  gold: '#F59E0B',
  legend: '#38BDF8',
} as const;

/**
 * Built-in User-Selectable Accent Presets (all auto-adapted for WCAG AA in Light & Dark).
 */
export const CUSTOM_ACCENT_PRESETS: ReadonlyArray<{
  id: string;
  labelTh: string;
  labelEn: string;
  color: string | null;
  swatch: string;
}> = [
  { id: 'peach', labelTh: 'พีช (ค่าเริ่มต้น)', labelEn: 'Peach (Default)', color: null, swatch: '#FFB88A' },
  { id: 'ocean', labelTh: 'ฟ้าคราม', labelEn: 'Ocean', color: '#0EA5E9', swatch: '#0EA5E9' },
  { id: 'emerald', labelTh: 'มรกต', labelEn: 'Emerald', color: '#10B981', swatch: '#10B981' },
  { id: 'violet', labelTh: 'ม่วงรอยัล', labelEn: 'Violet', color: '#8B5CF6', swatch: '#8B5CF6' },
  { id: 'crimson', labelTh: 'กุหลาบแดง', labelEn: 'Rose', color: '#F43F5E', swatch: '#F43F5E' },
  { id: 'gold', labelTh: 'อำพันทอง', labelEn: 'Gold', color: '#F59E0B', swatch: '#F59E0B' },
];

export const stroke = 2.5; // Standard comic-ink outline thickness
export const radius = { chip: 999, card: 20, input: 14 };
export const hardShadow = { offset: 3, color: colors.ink };

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export type WcagLevel = 'normal' | 'large' | 'ui';

export interface ContrastAuditEntry {
  pair: string;
  fg: string;
  bg: string;
  ratio: number;
  required: number;
  level: WcagLevel;
  pass: boolean;
}

export interface DynamicSurfaceTokens {
  /** Opaque solid fill (e.g. solid badge or emblem circle) */
  bg: string;
  /** Guaranteed >= 4.5:1 foreground on `bg` */
  fg: string;
  /** Guaranteed >= 3.0:1 border/indicator against active theme surface */
  border: string;
  /** Pre-composited soft tinted container over active theme surface */
  tintBg: string;
  /** Guaranteed >= 4.5:1 foreground on `tintBg` */
  onTintBg: string;
  /** Hue-preserving accent text/icon guaranteed >= 4.5:1 on surface, surfaceVariant, and tintBg */
  accentText: string;
}

export interface AppTheme {
  mode: ThemeMode;
  characterId: CharacterId;
  characterMotif: CharacterMotif;
  patternColor: string;
  patternAccent: string;
  customAccent?: string | null;
  isSystemTheme?: boolean;
  uiLayout: UiLayoutMode;
  ui: ThemeUiTokens;

  // Base palette references (internal compatibility; UI should prefer semantic tokens below)
  ink: string;
  cream: string;
  white: string;
  peach: string;
  peachSoft: string;
  line: string;
  stroke: number;

  // Semantic Surface & Background tokens
  background: string;
  onBackground: string;
  surface: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  inverseSurface: string;
  onInverseSurface: string;

  // Semantic Top Ink Header Banner tokens
  headerSurface: string;
  onHeaderSurface: string;
  headerAccent: string;
  headerSubtle: string;
  headerAvatarBg: string;
  headerChipBg: string;
  onHeaderChip: string;

  // Semantic Brand & Accent tokens
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  accent: string;
  onAccent: string;
  secondary: string;
  onSecondary: string;
  primaryGlow: string;

  // Semantic Status tokens (Solid + Soft Container pairs)
  success: string;
  onSuccess: string;
  successContainer: string;
  onSuccessContainer: string;
  warning: string;
  onWarning: string;
  warningContainer: string;
  onWarningContainer: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;

  // Semantic Borders, Interactive States, Controls & Overlays
  outline: string;
  outlineVariant: string;
  outlineFocus: string;
  stateHover: string;
  statePressed: string;
  stateSelected: string;
  onStateSelected: string;
  switchTrackOn: string;
  onSwitchOn: string;
  switchTrackOff: string;
  onSwitchOff: string;
  disabled: string;
  onDisabled: string;
  placeholder: string;
  link: string;
  scrim: string;
  onScrim: string;
  imageScrim: string;
  onImageScrim: string;
  shadow: string;

  // Semantic Mascot Illustration tokens
  mascotBody: string;
  mascotAccent: string;
  mascotAccentSoft: string;
  mascotAura: string;
  mascotBlush: string;
  mascotMouth: string;
  mascotHighlight: string;
  mascotBadgeBg: string;
  mascotBadgeText: string;

  // Legacy aliases (mapped to WCAG-compliant semantic tokens)
  bg: string;
  bgSecondary: string;
  card: string;
  cardElevated: string;
  border: string;
  danger: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  water: string;
  meal: string;
  workout: string;
  focus: string;
  mind: string;
}

// ---------------------------------------------------------------------------
// WCAG 2.1 Color & Contrast Engine (Pure TypeScript)
// ---------------------------------------------------------------------------

/**
 * Parses #RGB, #RRGGBB, #RRGGBBAA, rgb(...), or rgba(...) into 0-255 RGB + 0-1 alpha.
 */
export function parseColor(input: string): RgbaColor {
  if (typeof input !== 'string') {
    throw new Error(`Unsupported color format: "${String(input)}"`);
  }
  const raw = input.trim();

  if (raw.startsWith('#')) {
    const hex = raw.slice(1);
    if (/^[0-9a-fA-F]{3}$/.test(hex)) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      return { r, g, b, a: 1 };
    }
    if (/^[0-9a-fA-F]{6}$/.test(hex)) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return { r, g, b, a: 1 };
    }
    if (/^[0-9a-fA-F]{8}$/.test(hex)) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = parseInt(hex.slice(6, 8), 16) / 255;
      return { r, g, b, a };
    }
    throw new Error(`Unsupported hex color format: "${input}"`);
  }

  const rgbMatch = raw.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9]*\.?[0-9]+))?\s*\)$/i
  );
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    const a = rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1;
    if (
      Number.isFinite(r) &&
      Number.isFinite(g) &&
      Number.isFinite(b) &&
      Number.isFinite(a)
    ) {
      return {
        r: Math.min(255, Math.max(0, r)),
        g: Math.min(255, Math.max(0, g)),
        b: Math.min(255, Math.max(0, b)),
        a: Math.min(1, Math.max(0, a)),
      };
    }
  }

  throw new Error(`Unsupported color format: "${input}"`);
}

export function isValidColor(input: unknown): input is string {
  if (typeof input !== 'string') return false;
  try {
    parseColor(input);
    return true;
  } catch {
    return false;
  }
}

function toHexByte(n: number): string {
  return Math.round(Math.min(255, Math.max(0, n)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

export function rgbaToHex(c: RgbaColor): string {
  return `#${toHexByte(c.r)}${toHexByte(c.g)}${toHexByte(c.b)}`;
}

/**
 * Spectrum stops for the interactive Hue bar in the Custom Accent Color picker.
 * Kept inside theme.ts to preserve zero hardcoded colors across UI components.
 */
export const HUE_SPECTRUM_STOPS: readonly string[] = [
  '#FF3B30',
  '#FFCC00',
  '#34C759',
  '#00C7BE',
  '#007AFF',
  '#AF52DE',
  '#FF3B30',
] as const;

export function normalizeHexColor(input: string): string | null {
  if (typeof input !== 'string') return null;
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toUpperCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = Math.min(255, Math.max(0, r)) / 255;
  const gn = Math.min(255, Math.max(0, g)) / 255;
  const bn = Math.min(255, Math.max(0, b)) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : (delta / max) * 100;
  const v = max * 100;
  return {
    h: Math.round(h) % 360,
    s: Math.round(s),
    v: Math.round(v),
  };
}

export function hsvToRgb(h: number, s: number, v: number): RgbaColor {
  const hh = ((h % 360) + 360) % 360;
  const sn = Math.min(100, Math.max(0, s)) / 100;
  const vn = Math.min(100, Math.max(0, v)) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vn - c;

  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hh < 60) {
    rp = c; gp = x; bp = 0;
  } else if (hh < 120) {
    rp = x; gp = c; bp = 0;
  } else if (hh < 180) {
    rp = 0; gp = c; bp = x;
  } else if (hh < 240) {
    rp = 0; gp = x; bp = c;
  } else if (hh < 300) {
    rp = x; gp = 0; bp = c;
  } else {
    rp = c; gp = 0; bp = x;
  }

  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
    a: 1,
  };
}

export function hsvToHex(h: number, s: number, v: number): string {
  return rgbaToHex(hsvToRgb(h, s, v));
}

export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const norm = normalizeHexColor(hex);
  if (!norm) return { h: 24, s: 46, v: 100 };
  const c = parseColor(norm);
  return rgbToHsv(c.r, c.g, c.b);
}

/**
 * Maps a single 0..1 tone slider position onto saturation & brightness so users
 * can smoothly sweep from soft pastel -> vivid -> deep rich shades of any hue.
 */
export function toneSliderToSv(t: number): { s: number; v: number } {
  const clamped = Math.min(1, Math.max(0, t));
  if (clamped <= 0.5) {
    const p = clamped / 0.5;
    return { s: Math.round(25 + p * 65), v: 100 };
  }
  const p = (clamped - 0.5) / 0.5;
  return { s: Math.round(90 + p * 10), v: Math.round(100 - p * 55) };
}

export function svToToneSlider(s: number, v: number): number {
  if (v >= 95) {
    return Math.min(0.5, Math.max(0, ((s - 25) / 65) * 0.5));
  }
  return Math.min(1, Math.max(0.5, 0.5 + ((100 - v) / 55) * 0.5));
}

export function getToneGradientStops(hue: number): readonly [string, string, string] {
  return [hsvToHex(hue, 25, 100), hsvToHex(hue, 90, 100), hsvToHex(hue, 100, 45)];
}

/**
 * Safely applies an alpha channel [0, 1] to any hex/rgb/rgba color.
 */
export function withAlpha(color: string, alpha: number): string {
  const c = parseColor(color);
  const clamped = Number(Math.min(1, Math.max(0, alpha)).toFixed(3));
  return `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${clamped})`;
}

/**
 * Linearly blends two opaque colors by `weightB` in [0, 1].
 */
export function mixColors(colorA: string, colorB: string, weightB: number): string {
  const a = parseColor(colorA);
  const b = parseColor(colorB);
  const t = Math.min(1, Math.max(0, weightB));
  return rgbaToHex({
    r: a.r * (1 - t) + b.r * t,
    g: a.g * (1 - t) + b.g * t,
    b: a.b * (1 - t) + b.b * t,
    a: 1,
  });
}

/**
 * Alpha-composites a foreground color (possibly semi-transparent) over a background color.
 * If the background itself is semi-transparent, it is first flattened over `backdrop` (default #FFFFFF).
 */
export function compositeOver(
  fg: string,
  bg: string,
  backdrop: string = colors.white
): string {
  const f = parseColor(fg);
  if (f.a >= 1) {
    return rgbaToHex(f);
  }
  let b = parseColor(bg);
  if (b.a < 1) {
    const back = parseColor(backdrop);
    b = {
      r: b.r * b.a + back.r * (1 - b.a),
      g: b.g * b.a + back.g * (1 - b.a),
      b: b.b * b.a + back.b * (1 - b.a),
      a: 1,
    };
  }
  const alpha = f.a;
  const r = f.r * alpha + b.r * (1 - alpha);
  const g = f.g * alpha + b.g * (1 - alpha);
  const bl = f.b * alpha + b.b * (1 - alpha);
  return rgbaToHex({ r, g, b: bl, a: 1 });
}

function linearizeChannel(channel255: number): number {
  const sRGB = channel255 / 255;
  return sRGB <= 0.04045 ? sRGB / 12.92 : Math.pow((sRGB + 0.055) / 1.055, 2.4);
}

/**
 * Computes WCAG 2.1 relative luminance in [0, 1].
 */
export function getRelativeLuminance(color: string): number {
  const { r, g, b } = parseColor(color);
  return 0.2126 * linearizeChannel(r) + 0.7152 * linearizeChannel(g) + 0.0722 * linearizeChannel(b);
}

/**
 * Computes WCAG 2.1 contrast ratio in [1, 21].
 * Automatically composites semi-transparent fg over bg before measuring.
 */
export function getContrastRatio(
  fg: string,
  bg: string,
  backdrop: string = colors.white
): number {
  const opaqueBg = parseColor(bg).a < 1 ? compositeOver(bg, backdrop) : rgbaToHex(parseColor(bg));
  const opaqueFg = parseColor(fg).a < 1 ? compositeOver(fg, opaqueBg) : rgbaToHex(parseColor(fg));

  const l1 = getRelativeLuminance(opaqueFg);
  const l2 = getRelativeLuminance(opaqueBg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function meetsWcagAA(fg: string, bg: string, level: WcagLevel = 'normal'): boolean {
  const required = level === 'normal' ? 4.5 : 3.0;
  return getContrastRatio(fg, bg) >= required;
}

/**
 * Automatically selects the foreground color (light or dark candidate) with higher WCAG contrast
 * against the given background color (including dynamic/user-chosen/semi-transparent backgrounds).
 */
export function onColorFor(
  background: string,
  lightCandidate: string = colors.cream,
  darkCandidate: string = colors.ink,
  parentBackground: string = colors.white
): string {
  const effectiveBg =
    parseColor(background).a < 1 ? compositeOver(background, parentBackground) : rgbaToHex(parseColor(background));
  const lightRatio = getContrastRatio(lightCandidate, effectiveBg);
  const darkRatio = getContrastRatio(darkCandidate, effectiveBg);
  return lightRatio >= darkRatio ? lightCandidate : darkCandidate;
}

/**
 * Adjusts `fg` toward `lightTarget` or `darkTarget` (preserving hue as closely as possible)
 * until it satisfies `minRatio` against ALL given backgrounds simultaneously.
 */
export function ensureContrast(
  fg: string,
  bgOrBgs: string | readonly string[],
  minRatio: number = 4.5,
  lightTarget: string = colors.cream,
  darkTarget: string = colors.ink
): string {
  const bgList = (Array.isArray(bgOrBgs) ? bgOrBgs : [bgOrBgs]).map((b) =>
    parseColor(b).a < 1 ? compositeOver(b, colors.white) : rgbaToHex(parseColor(b))
  );
  const primaryBg = bgList[0] ?? colors.white;
  const baseFg = parseColor(fg).a < 1 ? compositeOver(fg, primaryBg) : rgbaToHex(parseColor(fg));

  const passesAll = (candidate: string) =>
    bgList.every((bg) => getContrastRatio(candidate, bg) >= minRatio);

  if (passesAll(baseFg)) {
    return baseFg;
  }

  // Pick direction that yields the highest minimum contrast across all target backgrounds
  const lightMin = Math.min(...bgList.map((bg) => getContrastRatio(lightTarget, bg)));
  const darkMin = Math.min(...bgList.map((bg) => getContrastRatio(darkTarget, bg)));
  const target = lightMin >= darkMin ? lightTarget : darkTarget;

  let lo = 0;
  let hi = 1;
  let best = target;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const candidate = mixColors(baseFg, target, mid);
    if (passesAll(candidate)) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

/**
 * Returns subtle readable text-shadow properties for text overlaid on images or gradients.
 */
export function getScrimTextShadow(theme: Pick<AppTheme, 'shadow'>) {
  return {
    textShadowColor: withAlpha(theme.shadow, 0.85),
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  };
}

/**
 * Resolves a dynamic color (such as rank colors from xp_config.json, achievement tier badges,
 * tags, or user-picked accents) into WCAG-safe { bg, fg, border, tintBg, onTintBg, accentText }.
 */
export function resolveDynamicSurface(
  rawColor: string,
  theme: Pick<AppTheme, 'mode' | 'surface' | 'surfaceVariant' | 'outline' | 'ink' | 'cream'>
): DynamicSurfaceTokens {
  const safeColor = isValidColor(rawColor) ? rawColor : theme.surface;
  const rawBg =
    parseColor(safeColor).a < 1 ? compositeOver(safeColor, theme.surface) : rgbaToHex(parseColor(safeColor));
  const candidateFg = onColorFor(rawBg, colors.white, theme.ink, theme.surface);
  const effectiveBg =
    getContrastRatio(candidateFg, rawBg) >= 4.5
      ? rawBg
      : ensureContrast(rawBg, candidateFg, 4.6, colors.white, theme.ink);
  const fg = onColorFor(effectiveBg, colors.white, theme.ink, theme.surface);
  const border = ensureContrast(effectiveBg, [theme.surface, theme.surfaceVariant], 3.0, theme.cream, theme.ink);
  const tintBg = compositeOver(
    withAlpha(effectiveBg, theme.mode === 'dark' ? 0.2 : 0.14),
    theme.surface
  );
  const onTintBg = onColorFor(tintBg, theme.cream, theme.ink, theme.surface);
  const accentText = ensureContrast(
    effectiveBg,
    [theme.surface, theme.surfaceVariant, tintBg],
    4.5,
    theme.cream,
    theme.ink
  );
  return {
    bg: effectiveBg,
    fg,
    border,
    tintBg,
    onTintBg,
    accentText,
  };
}

// ---------------------------------------------------------------------------
// Theme Definitions (Light & Dark)
// ---------------------------------------------------------------------------

export const DARK_THEME: AppTheme = {
  mode: 'dark',
  characterId: 'inky',
  characterMotif: 'ink_drops',
  patternColor: 'rgba(255, 184, 138, 0.08)',
  patternAccent: 'rgba(255, 227, 204, 0.06)',
  customAccent: null,
  ink: colors.ink,
  cream: colors.cream,
  white: colors.white,
  peach: colors.peach,
  peachSoft: colors.peachSoft,
  line: colors.line,
  stroke,

  background: '#16142B',
  onBackground: '#FBF8F3',
  surface: '#1D1A36',
  onSurface: '#FBF8F3',
  surfaceVariant: '#262344',
  onSurfaceVariant: '#D9D6DE',
  inverseSurface: '#FBF8F3',
  onInverseSurface: '#16142B',

  headerSurface: '#121024',
  onHeaderSurface: '#FBF8F3',
  headerAccent: '#FFB88A',
  headerSubtle: '#FFE3CC',
  headerAvatarBg: '#FBF8F3',
  headerChipBg: '#3B2D4A',
  onHeaderChip: '#FFE3CC',

  primary: '#FFB88A',
  onPrimary: '#16142B',
  primaryContainer: '#3B2D4A',
  onPrimaryContainer: '#FFE3CC',
  accent: '#FFB88A',
  onAccent: '#16142B',
  secondary: '#FFE3CC',
  onSecondary: '#16142B',
  primaryGlow: 'rgba(255, 184, 138, 0.22)',

  success: '#6EE7B7',
  onSuccess: '#16142B',
  successContainer: '#14382B',
  onSuccessContainer: '#A7F3D0',
  warning: '#FFE3CC',
  onWarning: '#16142B',
  warningContainer: '#3F2D20',
  onWarningContainer: '#FFE3CC',
  error: '#FF9E8A',
  onError: '#16142B',
  errorContainer: '#432028',
  onErrorContainer: '#FFD0C7',

  outline: '#FFB88A',
  outlineVariant: '#7E799E',
  outlineFocus: '#FFE3CC',
  stateHover: 'rgba(251, 248, 243, 0.08)',
  statePressed: '#322E56',
  stateSelected: '#3B2D4A',
  onStateSelected: '#FFE3CC',
  switchTrackOn: '#6EE7B7',
  onSwitchOn: '#16142B',
  switchTrackOff: '#38345C',
  onSwitchOff: '#D9D6DE',
  disabled: '#2D294A',
  onDisabled: '#A39EB8',
  placeholder: '#A39EB8',
  link: '#FFB88A',
  scrim: 'rgba(10, 9, 22, 0.78)',
  onScrim: '#FBF8F3',
  imageScrim: 'rgba(16, 14, 34, 0.74)',
  onImageScrim: '#FBF8F3',
  shadow: '#0B0A18',

  mascotBody: '#16142B',
  mascotAccent: '#FFB88A',
  mascotAccentSoft: '#FFE3CC',
  mascotAura: 'rgba(255, 184, 138, 0.22)',
  mascotBlush: 'rgba(255, 184, 138, 0.53)',
  mascotMouth: '#FBF8F3',
  mascotHighlight: '#FFFFFF',
  mascotBadgeBg: '#FFE3CC',
  mascotBadgeText: '#16142B',

  // Legacy aliases
  bg: '#16142B',
  bgSecondary: '#262344',
  card: '#1D1A36',
  cardElevated: '#262344',
  border: '#FFB88A',
  danger: '#FF9E8A',
  text: '#FBF8F3',
  textSecondary: '#D9D6DE',
  textMuted: '#ACA7C0',
  water: '#FFB88A',
  meal: '#FFB88A',
  workout: '#FFB88A',
  focus: '#FFB88A',
  mind: '#FFB88A',
  uiLayout: 'new',
  ui: DEFAULT_UI_TOKENS,
};

export const LIGHT_THEME: AppTheme = {
  mode: 'light',
  characterId: 'inky',
  characterMotif: 'ink_drops',
  patternColor: 'rgba(22, 20, 43, 0.055)',
  patternAccent: 'rgba(255, 184, 138, 0.14)',
  customAccent: null,
  ink: colors.ink,
  cream: colors.cream,
  white: colors.white,
  peach: colors.peach,
  peachSoft: colors.peachSoft,
  line: colors.line,
  stroke,

  background: '#FBF8F3',
  onBackground: '#16142B',
  surface: '#FFFFFF',
  onSurface: '#16142B',
  surfaceVariant: '#F3EFE6',
  onSurfaceVariant: '#3A3752',
  inverseSurface: '#16142B',
  onInverseSurface: '#FBF8F3',

  headerSurface: '#16142B',
  onHeaderSurface: '#FBF8F3',
  headerAccent: '#FFB88A',
  headerSubtle: '#FFE3CC',
  headerAvatarBg: '#FBF8F3',
  headerChipBg: '#FFE3CC',
  onHeaderChip: '#16142B',

  primary: '#FFB88A',
  onPrimary: '#16142B',
  primaryContainer: '#FFE3CC',
  onPrimaryContainer: '#16142B',
  accent: '#9A4D1C',
  onAccent: '#FFFFFF',
  secondary: '#9A4D1C',
  onSecondary: '#FFFFFF',
  primaryGlow: 'rgba(255, 184, 138, 0.35)',

  success: '#166534',
  onSuccess: '#FFFFFF',
  successContainer: '#DCFCE7',
  onSuccessContainer: '#14532D',
  warning: '#9A4D1C',
  onWarning: '#FFFFFF',
  warningContainer: '#FFEDD5',
  onWarningContainer: '#7C2D12',
  error: '#B93827',
  onError: '#FFFFFF',
  errorContainer: '#FEE2E2',
  onErrorContainer: '#7F1D1D',

  outline: '#16142B',
  outlineVariant: '#767288',
  outlineFocus: '#9A4D1C',
  stateHover: 'rgba(22, 20, 43, 0.06)',
  statePressed: '#E8DFD1',
  stateSelected: '#FFE3CC',
  onStateSelected: '#16142B',
  switchTrackOn: '#166534',
  onSwitchOn: '#FFFFFF',
  switchTrackOff: '#DDD8CE',
  onSwitchOff: '#3A3752',
  disabled: '#E6E2DA',
  onDisabled: '#59556E',
  placeholder: '#625E78',
  link: '#9A4D1C',
  scrim: 'rgba(22, 20, 43, 0.65)',
  onScrim: '#FBF8F3',
  imageScrim: 'rgba(16, 14, 34, 0.74)',
  onImageScrim: '#FBF8F3',
  shadow: '#16142B',

  mascotBody: '#16142B',
  mascotAccent: '#FFB88A',
  mascotAccentSoft: '#FFE3CC',
  mascotAura: 'rgba(255, 184, 138, 0.22)',
  mascotBlush: 'rgba(255, 184, 138, 0.53)',
  mascotMouth: '#FBF8F3',
  mascotHighlight: '#FFFFFF',
  mascotBadgeBg: '#FFE3CC',
  mascotBadgeText: '#16142B',

  // Legacy aliases
  bg: '#FBF8F3',
  bgSecondary: '#F3EFE6',
  card: '#FFFFFF',
  cardElevated: '#F3EFE6',
  border: '#16142B',
  danger: '#B93827',
  text: '#16142B',
  textSecondary: '#3A3752',
  textMuted: '#59556E',
  water: '#16142B',
  meal: '#16142B',
  workout: '#16142B',
  focus: '#16142B',
  mind: '#16142B',
  uiLayout: 'new',
  ui: DEFAULT_UI_TOKENS,
};

function buildCharacterBaseTheme(mode: ThemeMode, characterId: CharacterId): AppTheme {
  const defaultBase = mode === 'light' ? LIGHT_THEME : DARK_THEME;
  if (characterId === 'inky' || !CHARACTER_THEME_SEEDS[characterId]) {
    return defaultBase;
  }

  const charSeed = CHARACTER_THEME_SEEDS[characterId];
  const s = charSeed[mode];
  const pal = CHARACTER_PALETTES[characterId];
  const isDark = mode === 'dark';

  const darkText = s.outlineLight;
  const lightText = colors.cream;

  const bg = s.background;
  const surf = s.surface;
  const surfVar = s.surfaceVariant;
  const hdrSurf = s.headerSurface;

  const onBg = isDark ? lightText : ensureContrast(darkText, bg, 7.0, lightText, darkText);
  const onSurf = isDark ? lightText : ensureContrast(darkText, surf, 7.0, lightText, darkText);
  const onSurfVar = isDark
    ? ensureContrast(mixColors(lightText, s.primary, 0.15), [surf, surfVar], 5.5, lightText, darkText)
    : ensureContrast(mixColors(darkText, surfVar, 0.2), [surf, surfVar], 5.5, lightText, darkText);

  const onHdrSurf = onColorFor(hdrSurf, lightText, darkText, surf);

  const rawPrimary = s.primary;
  const candOnPrimary = onColorFor(rawPrimary, colors.white, darkText, surf);
  const primary =
    getContrastRatio(candOnPrimary, rawPrimary) >= 4.5
      ? rawPrimary
      : ensureContrast(rawPrimary, candOnPrimary, 4.6, colors.white, darkText);
  const onPrimary = onColorFor(primary, colors.white, darkText, surf);

  const primaryContainer = isDark
    ? compositeOver(withAlpha(primary, 0.24), surf)
    : compositeOver(withAlpha(primary, 0.2), surf);
  const onPrimaryContainer = onColorFor(primaryContainer, lightText, darkText, surf);

  const accent = ensureContrast(
    primary,
    [surf, bg, surfVar, primaryContainer],
    4.5,
    lightText,
    darkText
  );
  const onAccent = onColorFor(accent, colors.white, darkText, surf);

  const headerAccent = ensureContrast(primary, hdrSurf, 4.5, lightText, darkText);
  const headerSubtle = ensureContrast(s.headerSubtle, hdrSurf, 4.5, lightText, darkText);
  const headerChipBg = isDark ? primaryContainer : compositeOver(withAlpha(primary, 0.24), colors.white);
  const onHeaderChip = onColorFor(headerChipBg, lightText, darkText, hdrSurf);

  const outline = isDark
    ? ensureContrast(primary, [bg, surf, surfVar], 3.2, lightText, darkText)
    : ensureContrast(darkText, [bg, surf, surfVar], 4.5, lightText, darkText);
  const outlineVariant = ensureContrast(
    mixColors(outline, surf, isDark ? 0.45 : 0.45),
    [bg, surf, surfVar],
    3.1,
    lightText,
    darkText
  );
  const outlineFocus = ensureContrast(primary, [surf, surfVar], 3.2, lightText, darkText);

  const textMuted = ensureContrast(
    mixColors(onSurf, surf, 0.36),
    [bg, surf, surfVar],
    4.6,
    lightText,
    darkText
  );
  const placeholder = ensureContrast(
    mixColors(onSurf, surf, 0.42),
    [surf, surfVar],
    4.6,
    lightText,
    darkText
  );

  const disabled = isDark ? mixColors(surfVar, lightText, 0.08) : mixColors(surfVar, darkText, 0.08);
  const onDisabled = ensureContrast(
    mixColors(onSurf, disabled, 0.45),
    [disabled, surf],
    3.2,
    lightText,
    darkText
  );

  const statePressed = isDark ? mixColors(surfVar, primary, 0.16) : mixColors(surfVar, darkText, 0.08);
  const switchTrackOff = isDark ? mixColors(surfVar, lightText, 0.16) : mixColors(surfVar, darkText, 0.14);
  const onSwitchOff = ensureContrast(onSurfVar, switchTrackOff, 4.6, lightText, darkText);

  const success = ensureContrast(defaultBase.success, [surf, surfVar], 4.6, lightText, darkText);
  const onSuccess = onColorFor(success, colors.white, darkText, surf);
  const warning = ensureContrast(defaultBase.warning, [surf, surfVar], 4.6, lightText, darkText);
  const onWarning = onColorFor(warning, colors.white, darkText, surf);
  const error = ensureContrast(defaultBase.error, [surf, surfVar], 4.6, lightText, darkText);
  const onError = onColorFor(error, colors.white, darkText, surf);

  const switchTrackOn = ensureContrast(defaultBase.switchTrackOn, surfVar, 3.2, lightText, darkText);
  const onSwitchOn = onColorFor(switchTrackOn, colors.white, darkText, surf);

  const inverseSurface = isDark ? lightText : darkText;
  const onInverseSurface = isDark ? darkText : lightText;

  const categoryColor = isDark ? accent : onSurf;
  const patternColor = isDark ? withAlpha(primary, 0.09) : withAlpha(darkText, 0.055);
  const patternAccent = isDark ? withAlpha(headerSubtle, 0.08) : withAlpha(primary, 0.15);

  return {
    ...defaultBase,
    mode,
    characterId,
    characterMotif: charSeed.motif,
    patternColor,
    patternAccent,
    customAccent: null,

    background: bg,
    onBackground: onBg,
    surface: surf,
    onSurface: onSurf,
    surfaceVariant: surfVar,
    onSurfaceVariant: onSurfVar,
    inverseSurface,
    onInverseSurface,

    headerSurface: hdrSurf,
    onHeaderSurface: onHdrSurf,
    headerAccent,
    headerSubtle,
    headerAvatarBg: colors.cream,
    headerChipBg,
    onHeaderChip,

    primary,
    onPrimary,
    primaryContainer,
    onPrimaryContainer,
    accent,
    onAccent,
    secondary: accent,
    onSecondary: onAccent,
    primaryGlow: withAlpha(primary, isDark ? 0.22 : 0.28),

    success,
    onSuccess,
    warning,
    onWarning,
    error,
    onError,

    outline,
    outlineVariant,
    outlineFocus,
    stateHover: isDark ? withAlpha(lightText, 0.08) : withAlpha(darkText, 0.06),
    statePressed,
    stateSelected: primaryContainer,
    onStateSelected: onPrimaryContainer,
    switchTrackOn,
    onSwitchOn,
    switchTrackOff,
    onSwitchOff,
    disabled,
    onDisabled,
    placeholder,
    link: accent,
    shadow: s.shadow,

    mascotBody: pal.body,
    mascotAccent: headerAccent,
    mascotAccentSoft: headerSubtle,
    mascotAura: withAlpha(headerAccent, 0.22),
    mascotBlush: withAlpha(pal.blush, 0.55),
    mascotMouth: pal.eyeFill,
    mascotHighlight: pal.eyeGleam,
    mascotBadgeBg: headerChipBg,
    mascotBadgeText: onHeaderChip,

    bg,
    bgSecondary: surfVar,
    card: surf,
    cardElevated: surfVar,
    border: outline,
    danger: error,
    text: onSurf,
    textSecondary: onSurfVar,
    textMuted,
    water: categoryColor,
    meal: categoryColor,
    workout: categoryColor,
    focus: categoryColor,
    mind: categoryColor,
    uiLayout: 'new',
    ui: DEFAULT_UI_TOKENS,
  };
}

/**
 * Full-app holographic System Mode Theme:
 * Deep dark navy panels, electric cyan/blue glow accents, thin white-blue borders,
 * high-contrast ice-white typography — all tokens contrast-audited to WCAG 2.1 AA.
 */
export function getSystemModeAppTheme(
  characterId: CharacterId = 'inky',
  uiOptions?: UiScaleOptions
): AppTheme {
  const safeCharId: CharacterId = isValidCharacterId(characterId) ? characterId : 'inky';
  const ui = uiOptions ? buildUiTokens(uiOptions) : DEFAULT_UI_TOKENS;
  const charSeed = CHARACTER_THEME_SEEDS[safeCharId] ?? CHARACTER_THEME_SEEDS.inky;

  const bg = '#050C1B';
  const surf = '#0B162D';
  const surfVar = '#112142';
  const headerSurf = '#071126';
  const invSurf = '#EAF6FF';
  const onInvSurf = '#061024';

  const onBg = '#F0F8FF';
  const onSurf = '#F0F8FF';
  const onSurfVar = '#B8D4F4';
  const textMuted = ensureContrast('#94B8DF', [bg, surf, surfVar], 4.6, onBg, '#050C1B');

  const electricCyan = '#5CE1FF';
  const primary = ensureContrast(electricCyan, [bg, surf, surfVar], 4.6, onBg, '#050C1B');
  const onPrimary = onColorFor(primary, '#FFFFFF', '#04101F', surf);
  const primaryContainer = '#102C4D';
  const onPrimaryContainer = '#EAF8FF';
  const accent = ensureContrast('#67E8F9', [bg, surf, surfVar, primaryContainer], 4.6, onBg, '#050C1B');
  const onAccent = onColorFor(accent, '#FFFFFF', '#04101F', surf);
  const headerAccent = ensureContrast('#5CE1FF', headerSurf, 4.6, onBg, '#050C1B');

  const outline = ensureContrast('#93D5FF', [bg, surf, surfVar], 3.4, onBg, '#050C1B');
  const outlineVariant = ensureContrast('#4D79A8', [bg, surf, surfVar], 3.1, onBg, '#050C1B');
  const outlineFocus = '#7CE8FF';

  const success = ensureContrast('#4ADE80', [surf, surfVar], 4.6, onBg, '#050C1B');
  const onSuccess = onColorFor(success, '#FFFFFF', '#04101F', surf);
  const successContainer = '#0E2D2A';
  const onSuccessContainer = '#D1FAE5';

  const warning = ensureContrast('#FBBF24', [surf, surfVar], 4.6, onBg, '#050C1B');
  const onWarning = onColorFor(warning, '#FFFFFF', '#04101F', surf);
  const warningContainer = '#332510';
  const onWarningContainer = '#FEF3C7';

  const error = ensureContrast('#FB7185', [surf, surfVar], 4.6, onBg, '#050C1B');
  const onError = onColorFor(error, '#FFFFFF', '#04101F', surf);
  const errorContainer = '#3A1422';
  const onErrorContainer = '#FFE4E6';

  const disabled = '#1B2D4D';
  const onDisabled = ensureContrast('#8EA9CC', [disabled, surf], 3.2, onBg, '#050C1B');

  return {
    mode: 'dark',
    characterId: safeCharId,
    characterMotif: charSeed.motif,
    patternColor: 'rgba(92, 225, 255, 0.055)',
    patternAccent: 'rgba(92, 225, 255, 0.12)',
    customAccent: primary,
    isSystemTheme: true,
    uiLayout: resolveUiLayoutMode(uiOptions?.uiLayout),
    ui,

    ink: '#050C1B',
    cream: '#F0F8FF',
    white: '#FFFFFF',
    peach: primary,
    peachSoft: primaryContainer,
    line: outlineVariant,
    stroke: 1.5,

    background: bg,
    onBackground: onBg,
    surface: surf,
    onSurface: onSurf,
    surfaceVariant: surfVar,
    onSurfaceVariant: onSurfVar,
    inverseSurface: invSurf,
    onInverseSurface: onInvSurf,

    headerSurface: headerSurf,
    onHeaderSurface: onBg,
    headerAccent,
    headerSubtle: '#A8C7EA',
    headerAvatarBg: '#0E1F3F',
    headerChipBg: primaryContainer,
    onHeaderChip: onPrimaryContainer,

    primary,
    onPrimary,
    primaryContainer,
    onPrimaryContainer,
    accent,
    onAccent,
    secondary: accent,
    onSecondary: onAccent,
    primaryGlow: 'rgba(92, 225, 255, 0.24)',

    success,
    onSuccess,
    successContainer,
    onSuccessContainer,
    warning,
    onWarning,
    warningContainer,
    onWarningContainer,
    error,
    onError,
    errorContainer,
    onErrorContainer,

    outline,
    outlineVariant,
    outlineFocus,
    stateHover: 'rgba(92, 225, 255, 0.10)',
    statePressed: '#163058',
    stateSelected: primaryContainer,
    onStateSelected: onPrimaryContainer,
    switchTrackOn: primary,
    onSwitchOn: onPrimary,
    switchTrackOff: '#1E345A',
    onSwitchOff: '#F0F8FF',
    disabled,
    onDisabled,
    placeholder: textMuted,
    link: accent,
    scrim: 'rgba(3, 8, 20, 0.84)',
    onScrim: '#F0F8FF',
    imageScrim: 'rgba(5, 12, 27, 0.78)',
    onImageScrim: '#F0F8FF',
    shadow: '#020612',

    mascotBody: '#F0F8FF',
    mascotAccent: primary,
    mascotAccentSoft: primaryContainer,
    mascotAura: 'rgba(92, 225, 255, 0.24)',
    mascotBlush: '#7DD3FC',
    mascotMouth: '#050C1B',
    mascotHighlight: '#FFFFFF',
    mascotBadgeBg: primaryContainer,
    mascotBadgeText: onPrimaryContainer,

    bg,
    bgSecondary: surfVar,
    card: surf,
    cardElevated: surfVar,
    border: outline,
    danger: error,
    text: onSurf,
    textSecondary: onSurfVar,
    textMuted,
    water: accent,
    meal: accent,
    workout: accent,
    focus: accent,
    mind: accent,
  };
}

/**
 * Resolves the active AppTheme for Light, Dark, any companion character, and any
 * user-selected custom accent color. When `uiOptions.systemMode` is true, returns
 * the full holographic System Mode theme.
 */
export function getTheme(
  mode: ThemeMode,
  customPrimary?: string | null,
  characterId: CharacterId = 'inky',
  uiOptions?: UiScaleOptions
): AppTheme {
  if (uiOptions?.systemMode) {
    return getSystemModeAppTheme(characterId, uiOptions);
  }
  const safeCharId: CharacterId = isValidCharacterId(characterId) ? characterId : 'inky';
  const ui = uiOptions ? buildUiTokens(uiOptions) : DEFAULT_UI_TOKENS;
  const uiLayout = resolveUiLayoutMode(uiOptions?.uiLayout);
  const base = buildCharacterBaseTheme(mode, safeCharId);
  if (!customPrimary || !isValidColor(customPrimary)) {
    return ui === base.ui && uiLayout === base.uiLayout ? base : { ...base, ui, uiLayout };
  }

  const rawPrimary =
    parseColor(customPrimary).a < 1
      ? compositeOver(customPrimary, base.surface)
      : rgbaToHex(parseColor(customPrimary));

  const candidateOnPrimary = onColorFor(rawPrimary, base.white, base.ink, base.surface);
  const effectivePrimary =
    getContrastRatio(candidateOnPrimary, rawPrimary) >= 4.5
      ? rawPrimary
      : ensureContrast(rawPrimary, candidateOnPrimary, 4.6, base.white, base.ink);
  const onCustomPrimary = onColorFor(effectivePrimary, base.white, base.ink, base.surface);

  const customContainer =
    mode === 'dark'
      ? compositeOver(withAlpha(effectivePrimary, 0.24), base.surface)
      : compositeOver(withAlpha(effectivePrimary, 0.2), base.surface);
  const onCustomContainer = onColorFor(customContainer, base.cream, base.ink, base.surface);

  const customAccent = ensureContrast(
    effectivePrimary,
    [base.surface, base.background, base.surfaceVariant, customContainer],
    4.5,
    base.cream,
    base.ink
  );
  const onCustomAccent = onColorFor(customAccent, base.white, base.ink, base.surface);

  const customHeaderAccent = ensureContrast(
    effectivePrimary,
    base.headerSurface,
    4.5,
    base.cream,
    base.ink
  );
  const customOutlineFocus = ensureContrast(
    effectivePrimary,
    [base.surface, base.surfaceVariant],
    3.2,
    base.cream,
    base.ink
  );
  const customOutline =
    mode === 'dark'
      ? ensureContrast(effectivePrimary, [base.background, base.surface, base.surfaceVariant], 3.2, base.cream, base.ink)
      : base.outline;

  const customGlow = withAlpha(effectivePrimary, mode === 'dark' ? 0.22 : 0.28);

  return {
    ...base,
    customAccent: effectivePrimary,
    primary: effectivePrimary,
    onPrimary: onCustomPrimary,
    primaryContainer: customContainer,
    onPrimaryContainer: onCustomContainer,
    accent: customAccent,
    onAccent: onCustomAccent,
    secondary: customAccent,
    onSecondary: onCustomAccent,
    link: customAccent,
    outline: customOutline,
    border: customOutline,
    outlineFocus: customOutlineFocus,
    headerAccent: customHeaderAccent,
    headerChipBg: customContainer,
    onHeaderChip: onCustomContainer,
    stateSelected: customContainer,
    onStateSelected: onCustomContainer,
    primaryGlow: customGlow,
    mascotAccent: customHeaderAccent,
    mascotAura: withAlpha(customHeaderAccent, 0.22),
    patternAccent: mode === 'dark' ? withAlpha(effectivePrimary, 0.09) : withAlpha(effectivePrimary, 0.14),
    water: mode === 'dark' ? customAccent : base.water,
    meal: mode === 'dark' ? customAccent : base.meal,
    workout: mode === 'dark' ? customAccent : base.workout,
    focus: mode === 'dark' ? customAccent : base.focus,
    mind: mode === 'dark' ? customAccent : base.mind,
    uiLayout,
    ui,
  };
}

/**
 * Audits EVERY semantic foreground/background pair in an AppTheme against WCAG 2.1 AA.
 */
export function auditThemeContrast(theme: AppTheme): ContrastAuditEntry[] {
  const checks: Array<{ pair: string; fg: string; bg: string; level: WcagLevel }> = [
    // Core Surfaces
    { pair: 'onBackground / background', fg: theme.onBackground, bg: theme.background, level: 'normal' },
    { pair: 'onSurface / surface', fg: theme.onSurface, bg: theme.surface, level: 'normal' },
    { pair: 'onSurfaceVariant / surfaceVariant', fg: theme.onSurfaceVariant, bg: theme.surfaceVariant, level: 'normal' },
    { pair: 'onSurfaceVariant / surface', fg: theme.onSurfaceVariant, bg: theme.surface, level: 'normal' },
    { pair: 'onInverseSurface / inverseSurface', fg: theme.onInverseSurface, bg: theme.inverseSurface, level: 'normal' },
    { pair: 'inverseSurface / surface (UI separation)', fg: theme.inverseSurface, bg: theme.surface, level: 'ui' },

    // Header Banner
    { pair: 'onHeaderSurface / headerSurface', fg: theme.onHeaderSurface, bg: theme.headerSurface, level: 'normal' },
    { pair: 'headerAccent / headerSurface', fg: theme.headerAccent, bg: theme.headerSurface, level: 'normal' },
    { pair: 'headerSubtle / headerSurface', fg: theme.headerSubtle, bg: theme.headerSurface, level: 'normal' },
    { pair: 'onHeaderChip / headerChipBg', fg: theme.onHeaderChip, bg: theme.headerChipBg, level: 'normal' },

    // Muted & Placeholders
    { pair: 'textMuted / background', fg: theme.textMuted, bg: theme.background, level: 'normal' },
    { pair: 'textMuted / surface', fg: theme.textMuted, bg: theme.surface, level: 'normal' },
    { pair: 'textMuted / surfaceVariant', fg: theme.textMuted, bg: theme.surfaceVariant, level: 'normal' },
    { pair: 'placeholder / surface', fg: theme.placeholder, bg: theme.surface, level: 'normal' },
    { pair: 'placeholder / surfaceVariant', fg: theme.placeholder, bg: theme.surfaceVariant, level: 'normal' },

    // Brand, Primary, Accent, Secondary, Link
    { pair: 'onPrimary / primary', fg: theme.onPrimary, bg: theme.primary, level: 'normal' },
    { pair: 'onPrimaryContainer / primaryContainer', fg: theme.onPrimaryContainer, bg: theme.primaryContainer, level: 'normal' },
    { pair: 'onAccent / accent', fg: theme.onAccent, bg: theme.accent, level: 'normal' },
    { pair: 'accent / surface', fg: theme.accent, bg: theme.surface, level: 'normal' },
    { pair: 'accent / background', fg: theme.accent, bg: theme.background, level: 'normal' },
    { pair: 'accent / surfaceVariant', fg: theme.accent, bg: theme.surfaceVariant, level: 'normal' },
    { pair: 'accent / primaryContainer', fg: theme.accent, bg: theme.primaryContainer, level: 'normal' },
    { pair: 'onSecondary / secondary', fg: theme.onSecondary, bg: theme.secondary, level: 'normal' },
    { pair: 'secondary / surface', fg: theme.secondary, bg: theme.surface, level: 'normal' },
    { pair: 'secondary / background', fg: theme.secondary, bg: theme.background, level: 'normal' },
    { pair: 'secondary / surfaceVariant', fg: theme.secondary, bg: theme.surfaceVariant, level: 'normal' },
    { pair: 'link / surface', fg: theme.link, bg: theme.surface, level: 'normal' },
    { pair: 'link / background', fg: theme.link, bg: theme.background, level: 'normal' },
    { pair: 'link / surfaceVariant', fg: theme.link, bg: theme.surfaceVariant, level: 'normal' },

    // Status Solid & Container pairs
    { pair: 'onSuccess / success', fg: theme.onSuccess, bg: theme.success, level: 'normal' },
    { pair: 'success / surface', fg: theme.success, bg: theme.surface, level: 'normal' },
    { pair: 'success / surfaceVariant', fg: theme.success, bg: theme.surfaceVariant, level: 'normal' },
    { pair: 'onSuccessContainer / successContainer', fg: theme.onSuccessContainer, bg: theme.successContainer, level: 'normal' },
    { pair: 'onWarning / warning', fg: theme.onWarning, bg: theme.warning, level: 'normal' },
    { pair: 'warning / surface', fg: theme.warning, bg: theme.surface, level: 'normal' },
    { pair: 'warning / surfaceVariant', fg: theme.warning, bg: theme.surfaceVariant, level: 'normal' },
    { pair: 'onWarningContainer / warningContainer', fg: theme.onWarningContainer, bg: theme.warningContainer, level: 'normal' },
    { pair: 'onError / error', fg: theme.onError, bg: theme.error, level: 'normal' },
    { pair: 'error / surface', fg: theme.error, bg: theme.surface, level: 'normal' },
    { pair: 'error / surfaceVariant', fg: theme.error, bg: theme.surfaceVariant, level: 'normal' },
    { pair: 'onErrorContainer / errorContainer', fg: theme.onErrorContainer, bg: theme.errorContainer, level: 'normal' },

    // Interactive States (hover, pressed, selected, disabled, switches)
    { pair: 'onSurface / stateHover (over surface)', fg: theme.onSurface, bg: compositeOver(theme.stateHover, theme.surface), level: 'normal' },
    { pair: 'onSurface / statePressed', fg: theme.onSurface, bg: theme.statePressed, level: 'normal' },
    { pair: 'onStateSelected / stateSelected', fg: theme.onStateSelected, bg: theme.stateSelected, level: 'normal' },
    { pair: 'onDisabled / disabled', fg: theme.onDisabled, bg: theme.disabled, level: 'ui' },
    { pair: 'onDisabled / surface', fg: theme.onDisabled, bg: theme.surface, level: 'ui' },
    { pair: 'onSwitchOn / switchTrackOn', fg: theme.onSwitchOn, bg: theme.switchTrackOn, level: 'normal' },
    { pair: 'onSwitchOff / switchTrackOff', fg: theme.onSwitchOff, bg: theme.switchTrackOff, level: 'normal' },
    { pair: 'switchTrackOn / surfaceVariant (UI)', fg: theme.switchTrackOn, bg: theme.surfaceVariant, level: 'ui' },

    // Outlines & Focus Rings
    { pair: 'outline / background', fg: theme.outline, bg: theme.background, level: 'ui' },
    { pair: 'outline / surface', fg: theme.outline, bg: theme.surface, level: 'ui' },
    { pair: 'outline / surfaceVariant', fg: theme.outline, bg: theme.surfaceVariant, level: 'ui' },
    { pair: 'outlineVariant / background', fg: theme.outlineVariant, bg: theme.background, level: 'ui' },
    { pair: 'outlineVariant / surface', fg: theme.outlineVariant, bg: theme.surface, level: 'ui' },
    { pair: 'outlineVariant / surfaceVariant', fg: theme.outlineVariant, bg: theme.surfaceVariant, level: 'ui' },
    { pair: 'outlineFocus / surface', fg: theme.outlineFocus, bg: theme.surface, level: 'ui' },
    { pair: 'outlineFocus / surfaceVariant', fg: theme.outlineFocus, bg: theme.surfaceVariant, level: 'ui' },

    // Scrims, Image Overlays & Layered Glows
    { pair: 'onScrim / scrim (over surface)', fg: theme.onScrim, bg: compositeOver(theme.scrim, theme.surface), level: 'normal' },
    { pair: 'onImageScrim / imageScrim (over white photo)', fg: theme.onImageScrim, bg: compositeOver(theme.imageScrim, colors.white), level: 'normal' },
    { pair: 'onImageScrim / imageScrim (over dark photo)', fg: theme.onImageScrim, bg: compositeOver(theme.imageScrim, colors.ink), level: 'normal' },
    { pair: 'onBackground / primaryGlow (over surface)', fg: theme.onBackground, bg: compositeOver(theme.primaryGlow, theme.surface), level: 'normal' },

    // Mascot Badge & Category Aliases
    { pair: 'mascotBadgeText / mascotBadgeBg', fg: theme.mascotBadgeText, bg: theme.mascotBadgeBg, level: 'normal' },
    { pair: 'water / surfaceVariant', fg: theme.water, bg: theme.surfaceVariant, level: 'normal' },
    { pair: 'meal / surfaceVariant', fg: theme.meal, bg: theme.surfaceVariant, level: 'normal' },
    { pair: 'workout / surfaceVariant', fg: theme.workout, bg: theme.surfaceVariant, level: 'normal' },
    { pair: 'focus / surfaceVariant', fg: theme.focus, bg: theme.surfaceVariant, level: 'normal' },
    { pair: 'mind / surfaceVariant', fg: theme.mind, bg: theme.surfaceVariant, level: 'normal' },
  ];

  return checks.map((c) => {
    const ratio = getContrastRatio(c.fg, c.bg);
    const required = c.level === 'normal' ? 4.5 : 3.0;
    return {
      ...c,
      ratio,
      required,
      pass: ratio >= required,
    };
  });
}

// ---------------------------------------------------------------------------
// Unified Android App Widget Theme Tokens (Single Source of Truth)
// ---------------------------------------------------------------------------

export const WIDGET_METRICS = {
  cardRadiusDp: radius.card,
  cellRadiusDp: radius.input,
  pillRadiusDp: 12,
  progressRadiusDp: 4,
  strokeDp: Math.round(stroke),
  shadowOffsetDp: hardShadow.offset,
} as const;

export interface WidgetThemeTokens {
  mode: ThemeMode;
  characterId: CharacterId;
  accentPresetId: string;
  windowBg: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  cellBg: string;
  cellBorder: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  accent: string;
  success: string;
  warning: string;
  error: string;
  onSurface: string;
  onSurfaceVariant: string;
  onSurfaceMuted: string;
  progressTrack: string;
  progressFill: string;
  tierBronze: string;
  tierSilver: string;
  tierGold: string;
  tierLegend: string;
}

export function getCustomAccentPresetId(customAccent?: string | null): string {
  if (!customAccent) return 'peach';
  const norm = customAccent.trim().toUpperCase();
  const found = CUSTOM_ACCENT_PRESETS.find((p) => p.color?.toUpperCase() === norm);
  return found ? found.id : 'custom';
}

/**
 * Derives WCAG 2.1 AA widget tokens directly from the active AppTheme.
 * Used both at runtime (pushed to Android widgets via updateWidgetData) and at build time
 * (by scripts/sync-widget-tokens.mjs to generate Android colors.xml & drawables).
 */
export function getWidgetThemeTokens(
  theme: AppTheme,
  rawCustomAccent?: string | null
): WidgetThemeTokens {
  const bronze = resolveDynamicSurface(TIER_COLORS.bronze, theme);
  const silver = resolveDynamicSurface(TIER_COLORS.silver, theme);
  const gold = resolveDynamicSurface(TIER_COLORS.gold, theme);
  const legend = resolveDynamicSurface(TIER_COLORS.legend, theme);
  const presetSource = rawCustomAccent !== undefined ? rawCustomAccent : theme.customAccent;

  return {
    mode: theme.mode,
    characterId: theme.characterId,
    accentPresetId: getCustomAccentPresetId(presetSource),
    windowBg: theme.background,
    cardBg: theme.surface,
    cardBorder: theme.outline,
    cardShadow: theme.shadow,
    cellBg: theme.surfaceVariant,
    cellBorder: theme.outlineVariant,
    primary: theme.primary,
    onPrimary: theme.onPrimary,
    primaryContainer: theme.primaryContainer,
    onPrimaryContainer: theme.onPrimaryContainer,
    accent: theme.accent,
    success: theme.success,
    warning: theme.warning,
    error: theme.error,
    onSurface: theme.onSurface,
    onSurfaceVariant: theme.onSurfaceVariant,
    onSurfaceMuted: theme.textMuted,
    progressTrack: theme.surfaceVariant,
    progressFill: theme.accent,
    tierBronze: bronze.accentText,
    tierSilver: silver.accentText,
    tierGold: gold.accentText,
    tierLegend: legend.accentText,
  };
}

/**
 * Audits every foreground/background & UI contrast pair used across all 5 Android App Widgets.
 */
export function auditWidgetThemeContrast(
  theme: AppTheme,
  rawCustomAccent?: string | null
): ContrastAuditEntry[] {
  const w = getWidgetThemeTokens(theme, rawCustomAccent);
  const checks: Array<{ pair: string; fg: string; bg: string; level: WcagLevel }> = [
    { pair: 'widget onSurface / cardBg', fg: w.onSurface, bg: w.cardBg, level: 'normal' },
    { pair: 'widget onSurface / cellBg', fg: w.onSurface, bg: w.cellBg, level: 'normal' },
    { pair: 'widget onSurfaceVariant / cardBg', fg: w.onSurfaceVariant, bg: w.cardBg, level: 'normal' },
    { pair: 'widget onSurfaceVariant / cellBg', fg: w.onSurfaceVariant, bg: w.cellBg, level: 'normal' },
    { pair: 'widget onSurfaceMuted / cardBg', fg: w.onSurfaceMuted, bg: w.cardBg, level: 'normal' },
    { pair: 'widget onSurfaceMuted / cellBg', fg: w.onSurfaceMuted, bg: w.cellBg, level: 'normal' },
    { pair: 'widget accent / cardBg', fg: w.accent, bg: w.cardBg, level: 'normal' },
    { pair: 'widget accent / cellBg', fg: w.accent, bg: w.cellBg, level: 'normal' },
    { pair: 'widget onPrimary / primary', fg: w.onPrimary, bg: w.primary, level: 'normal' },
    { pair: 'widget onPrimaryContainer / primaryContainer', fg: w.onPrimaryContainer, bg: w.primaryContainer, level: 'normal' },
    { pair: 'widget success / cardBg', fg: w.success, bg: w.cardBg, level: 'normal' },
    { pair: 'widget success / cellBg', fg: w.success, bg: w.cellBg, level: 'normal' },
    { pair: 'widget warning / cardBg', fg: w.warning, bg: w.cardBg, level: 'normal' },
    { pair: 'widget warning / cellBg', fg: w.warning, bg: w.cellBg, level: 'normal' },
    { pair: 'widget error / cardBg', fg: w.error, bg: w.cardBg, level: 'normal' },
    { pair: 'widget error / cellBg', fg: w.error, bg: w.cellBg, level: 'normal' },
    { pair: 'widget cardBorder / cardBg (UI)', fg: w.cardBorder, bg: w.cardBg, level: 'ui' },
    { pair: 'widget cellBorder / cardBg (UI)', fg: w.cellBorder, bg: w.cardBg, level: 'ui' },
    { pair: 'widget cellBorder / cellBg (UI)', fg: w.cellBorder, bg: w.cellBg, level: 'ui' },
    { pair: 'widget progressFill / progressTrack (UI)', fg: w.progressFill, bg: w.progressTrack, level: 'ui' },
    { pair: 'widget tierBronze / cellBg', fg: w.tierBronze, bg: w.cellBg, level: 'normal' },
    { pair: 'widget tierSilver / cellBg', fg: w.tierSilver, bg: w.cellBg, level: 'normal' },
    { pair: 'widget tierGold / cellBg', fg: w.tierGold, bg: w.cellBg, level: 'normal' },
    { pair: 'widget tierLegend / cellBg', fg: w.tierLegend, bg: w.cellBg, level: 'normal' },
  ];

  return checks.map((c) => {
    const ratio = getContrastRatio(c.fg, c.bg);
    const required = c.level === 'normal' ? 4.5 : 3.0;
    return {
      ...c,
      ratio,
      required,
      pass: ratio >= required,
    };
  });
}

// ---------------------------------------------------------------------------
// Phase 7: System Mode Translucent Glowing HUD Tokens (WCAG 2.1 AA Guaranteed)
// ---------------------------------------------------------------------------

export interface SystemHudTokens {
  backdrop: string;
  panelBg: string;
  panelInner: string;
  panelFlat: string;
  glowBorder: string;
  glowCore: string;
  borderThin: string;
  glowSoft: string;
  text: string;
  textMuted: string;
  accent: string;
  success: string;
  warning: string;
  danger: string;
  hpBar: string;
  mpBar: string;
  fatigueBar: string;
  btnBg: string;
  onBtn: string;
  secondaryBtnBg: string;
  onSecondaryBtn: string;
}

export function getSystemHudTokens(theme: AppTheme): SystemHudTokens {
  const isSys = Boolean(theme.isSystemTheme);
  const panelFlat = isSys ? '#061024' : '#0B1222';
  const panelInnerFlat = isSys ? '#0D1E3B' : '#131E36';
  const hudWhite = '#F2F9FF';
  const hudMuted = '#B3CEE8';
  const darkInk = '#040B1A';

  const seedGlow = isSys ? '#5CE1FF' : theme.primary;
  const glowBorder = ensureContrast(
    seedGlow,
    [panelFlat, panelInnerFlat],
    4.6,
    hudWhite,
    darkInk
  );
  const glowCore = '#E0F7FF';
  const borderThin = ensureContrast('#9ED8FF', [panelFlat, panelInnerFlat], 3.4, hudWhite, darkInk);
  const success = ensureContrast('#4ADE80', [panelFlat, panelInnerFlat], 4.6, hudWhite, darkInk);
  const warning = ensureContrast('#FBBF24', [panelFlat, panelInnerFlat], 4.6, hudWhite, darkInk);
  const danger = ensureContrast('#FB7185', [panelFlat, panelInnerFlat], 4.6, hudWhite, darkInk);
  const hpBar = ensureContrast('#38BDF8', [panelFlat, panelInnerFlat], 4.6, hudWhite, darkInk);
  const mpBar = ensureContrast('#818CF8', [panelFlat, panelInnerFlat], 4.6, hudWhite, darkInk);
  const fatigueBar = warning;
  const onBtn = onColorFor(glowBorder, hudWhite, darkInk, panelFlat);

  return {
    backdrop: 'rgba(2, 7, 18, 0.84)',
    panelBg: isSys ? 'rgba(6, 16, 36, 0.95)' : 'rgba(11, 18, 34, 0.92)',
    panelInner: isSys ? 'rgba(13, 30, 59, 0.90)' : 'rgba(19, 30, 54, 0.88)',
    panelFlat,
    glowBorder,
    glowCore,
    borderThin,
    glowSoft: withAlpha(glowBorder, 0.22),
    text: hudWhite,
    textMuted: hudMuted,
    accent: glowBorder,
    success,
    warning,
    danger,
    hpBar,
    mpBar,
    fatigueBar,
    btnBg: glowBorder,
    onBtn,
    secondaryBtnBg: 'rgba(18, 36, 68, 0.88)',
    onSecondaryBtn: hudWhite,
  };
}

export function auditSystemHudContrast(theme: AppTheme): ContrastAuditEntry[] {
  const h = getSystemHudTokens(theme);
  const panelBgFlat = compositeOver(h.panelBg, h.panelFlat);
  const panelInnerFlat = compositeOver(h.panelInner, h.panelFlat);
  const secBtnFlat = compositeOver(h.secondaryBtnBg, h.panelFlat);

  const checks: Array<{ pair: string; fg: string; bg: string; level: WcagLevel }> = [
    { pair: 'hud text / panelBg', fg: h.text, bg: panelBgFlat, level: 'normal' },
    { pair: 'hud textMuted / panelBg', fg: h.textMuted, bg: panelBgFlat, level: 'normal' },
    { pair: 'hud text / panelInner', fg: h.text, bg: panelInnerFlat, level: 'normal' },
    { pair: 'hud accent / panelBg', fg: h.accent, bg: panelBgFlat, level: 'normal' },
    { pair: 'hud accent / panelInner', fg: h.accent, bg: panelInnerFlat, level: 'normal' },
    { pair: 'hud success / panelBg', fg: h.success, bg: panelBgFlat, level: 'normal' },
    { pair: 'hud warning / panelBg', fg: h.warning, bg: panelBgFlat, level: 'normal' },
    { pair: 'hud danger / panelBg', fg: h.danger, bg: panelBgFlat, level: 'normal' },
    { pair: 'hud onBtn / btnBg', fg: h.onBtn, bg: h.btnBg, level: 'normal' },
    { pair: 'hud onSecondaryBtn / secondaryBtnBg', fg: h.onSecondaryBtn, bg: secBtnFlat, level: 'normal' },
    { pair: 'hud glowBorder / panelBg (UI)', fg: h.glowBorder, bg: panelBgFlat, level: 'ui' },
  ];

  return checks.map((c) => {
    const ratio = getContrastRatio(c.fg, c.bg);
    const required = c.level === 'normal' ? 4.5 : 3.0;
    return { ...c, ratio, required, pass: ratio >= required };
  });
}
