/**
 * Seeyou design tokens. Base 4pt grid, moderate radii, tabular numerals for
 * live values. Dark theme is designed explicitly (not an inversion).
 */
export const palette = {
  blue50: '#EEF3FF',
  blue100: '#DCE6FE',
  blue200: '#B9CCFD',
  blue400: '#5F86F3',
  blue500: '#285BEE',
  blue600: '#1E48CC',
  blue700: '#1838A0',
  ink900: '#0E1628',
  ink800: '#16233B',
  ink600: '#526078',
  ink400: '#8A96AD',
  ink200: '#D5DBE6',
  ink100: '#E8ECF3',
  ink50: '#F6F8FC',
  white: '#FFFFFF',
  green500: '#16A34A',
  green100: '#DCFCE7',
  amber500: '#D97706',
  amber100: '#FEF3C7',
  red500: '#DC2626',
  red100: '#FEE2E2',
  night900: '#070B14',
  night800: '#0D1320',
  night700: '#141C2D',
  night600: '#1C2740',
  night500: '#2A3754',
} as const;

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  onPrimary: string;
  success: string;
  /** Success colour for text and icons on light surfaces (AA contrast). */
  successText: string;
  successSoft: string;
  warning: string;
  /** Warning colour for text on light surfaces (AA contrast). */
  warningText: string;
  warningSoft: string;
  danger: string;
  /** Solid fill behind white text (buttons, SOS, badges); AA in both themes. */
  dangerSolid: string;
  dangerSoft: string;
  overlay: string;
  shadow: string;
  mapScrim: string;
}

export const lightColors: ThemeColors = {
  background: palette.ink50,
  surface: palette.white,
  surfaceElevated: palette.white,
  surfaceMuted: '#EFF2F8',
  border: palette.ink100,
  text: palette.ink800,
  textSecondary: palette.ink600,
  textTertiary: palette.ink400,
  primary: palette.blue500,
  primaryPressed: palette.blue600,
  primarySoft: palette.blue50,
  onPrimary: palette.white,
  success: palette.green500,
  successText: '#15803D',
  successSoft: palette.green100,
  warning: palette.amber500,
  warningText: '#B45309',
  warningSoft: palette.amber100,
  danger: palette.red500,
  dangerSolid: palette.red500,
  dangerSoft: palette.red100,
  overlay: 'rgba(14,22,40,0.45)',
  shadow: '#1B2B4B',
  mapScrim: 'rgba(246,248,252,0.0)',
};

export const darkColors: ThemeColors = {
  background: palette.night900,
  surface: palette.night800,
  surfaceElevated: palette.night700,
  surfaceMuted: palette.night700,
  border: palette.night600,
  text: '#EDF1F8',
  textSecondary: '#A3AEC4',
  textTertiary: '#6E7A93',
  primary: '#4D7BFF',
  primaryPressed: '#3A66E6',
  primarySoft: 'rgba(77,123,255,0.16)',
  onPrimary: palette.white,
  success: '#22C55E',
  successText: '#4ADE80',
  successSoft: 'rgba(34,197,94,0.16)',
  warning: '#F59E0B',
  warningText: '#FBBF24',
  warningSoft: 'rgba(245,158,11,0.16)',
  danger: '#F87171',
  dangerSolid: palette.red500,
  dangerSoft: 'rgba(248,113,113,0.16)',
  overlay: 'rgba(0,0,0,0.6)',
  shadow: '#000000',
  mapScrim: 'rgba(7,11,20,0.0)',
};

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, huge: 48 } as const;
export const radius = { sm: 10, md: 14, lg: 18, xl: 24, xxl: 32, pill: 999 } as const;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
} as const;

export const typography = {
  display: { fontFamily: fonts.extrabold, fontSize: 32, lineHeight: 38, letterSpacing: -0.8 },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 30, letterSpacing: -0.5 },
  headline: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 24, letterSpacing: -0.3 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  callout: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, letterSpacing: -0.1 },
  footnote: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  overline: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.8 },
} as const;

export type TypographyVariant = keyof typeof typography;

export const motion = {
  spring: { damping: 18, stiffness: 220, mass: 0.9 },
  springSoft: { damping: 22, stiffness: 140, mass: 1 },
  springSnappy: { damping: 15, stiffness: 320, mass: 0.7 },
  fast: 160,
  base: 240,
  slow: 420,
} as const;

/** Stable avatar colour from the server-assigned hue. */
export function hueColor(hue: number, dark = false): { bg: string; fg: string } {
  const h = ((hue % 360) + 360) % 360;
  return dark
    ? { bg: `hsl(${h}, 45%, 28%)`, fg: `hsl(${h}, 90%, 86%)` }
    : { bg: `hsl(${h}, 85%, 92%)`, fg: `hsl(${h}, 55%, 36%)` };
}

export function elevation(level: 1 | 2 | 3, shadowColor: string) {
  const map = {
    1: { shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
    2: { shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
    3: { shadowOpacity: 0.16, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  } as const;
  return { shadowColor, ...map[level] };
}
