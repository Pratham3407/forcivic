import { Platform } from 'react-native';
import { FONT_FAMILY } from './fontFamilies';

// ForLok Design System — Trust Blue Theme (Stitch #18286127528881007740)
export const COLORS = {
  // Primary — Trust Blue
  primary: '#003d9b',
  primaryContainer: '#0052cc',
  primaryFixed: '#dae2ff',
  primaryFixedDim: '#b2c5ff',
  onPrimary: '#ffffff',
  onPrimaryContainer: '#c4d2ff',
  onPrimaryFixed: '#001848',
  surfaceTint: '#0c56d0',
  inversePrimary: '#b2c5ff',

  // Secondary — Green
  secondary: '#006d41',
  secondaryContainer: '#8ef8b9',
  onSecondary: '#ffffff',
  onSecondaryContainer: '#007346',

  // Tertiary — Amber
  tertiary: '#603b00',
  tertiaryContainer: '#805000',
  tertiaryFixedDim: '#ffb95f',
  onTertiaryContainer: '#ffc988',

  // Error
  error: '#ba1a1a',
  errorContainer: '#ffdad6',
  onError: '#ffffff',
  onErrorContainer: '#93000a',

  // Surface & Backgrounds
  bg: '#f9f9ff',
  surface: '#f9f9ff',
  surfaceBright: '#f9f9ff',
  surfaceDim: '#cfdaf2',
  surfaceVariant: '#d8e3fb',
  surfaceContainerLowest: '#ffffff',
  surfaceContainerLow: '#f0f3ff',
  surfaceContainer: '#e7eeff',
  surfaceContainerHigh: '#dee8ff',
  surfaceContainerHighest: '#d8e3fb',
  inverseSurface: '#263143',
  inverseOnSurface: '#ecf1ff',

  // Text
  onSurface: '#111c2d',
  onSurfaceVariant: '#434654',
  onBackground: '#111c2d',
  textHigh: '#111c2d',
  textMid: '#434654',
  textLow: '#737685',
  textOnPrimary: '#ffffff',

  // Outline
  outline: '#737685',
  outlineVariant: '#c3c6d6',

  // Semantic (for backward compat)
  critical: '#ba1a1a',
  criticalBg: '#ffdad6',
  warning: '#805000',
  warningBg: '#ffddb8',
  info: '#003d9b',
  infoBg: '#dae2ff',
  success: '#006d41',
  successBg: '#8ef8b9',

  // Misc
  overlay: 'rgba(17, 28, 45, 0.6)',
  glass: 'rgba(255, 255, 255, 0.90)',
  cardShadow: 'rgba(0, 0, 0, 0.08)',

  // Gradient endpoints
  gradientStart: '#003d9b',
  gradientEnd: '#0c56d0',

  // Indian Flag (for tricolor bar)
  flagSaffron: '#FF9933',
  flagWhite: '#FFFFFF',
  flagGreen: '#138808',
};

// Type scale. `fontFamily` names the exact Plus Jakarta Sans face so Android
// and iOS both render the intended weight instead of a synthesized system one;
// the matching `fontWeight` is kept for web, which resolves weights per family.
export const FONTS = {
  headlineLg: { fontFamily: FONT_FAMILY.bold, fontSize: 28, lineHeight: 36, fontWeight: '700', letterSpacing: -0.5 },
  headlineLgMobile: { fontFamily: FONT_FAMILY.bold, fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -0.5 },
  headlineMd: { fontFamily: FONT_FAMILY.semibold, fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.2 },
  headlineMdMobile: { fontFamily: FONT_FAMILY.semibold, fontSize: 20, lineHeight: 26, fontWeight: '600', letterSpacing: -0.2 },
  headlineSm: { fontFamily: FONT_FAMILY.semibold, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  labelLg: { fontFamily: FONT_FAMILY.semibold, fontSize: 14, lineHeight: 20, fontWeight: '600', letterSpacing: 0.14 },
  labelMd: { fontFamily: FONT_FAMILY.medium, fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: 0.48 },
  labelSm: { fontFamily: FONT_FAMILY.medium, fontSize: 11, lineHeight: 14, fontWeight: '500', letterSpacing: 0.55 },
  bodyLg: { fontFamily: FONT_FAMILY.regular, fontSize: 16, lineHeight: 24, fontWeight: '400' },
  bodyMd: { fontFamily: FONT_FAMILY.regular, fontSize: 14, lineHeight: 20, fontWeight: '400' },
};

export const RADIUS = {
  sm: 4,
  md: 8,
  lg: 10,
  xl: 14,
  full: 999,
};

export const SHADOWS = {
  card: Platform.select({
    web: { boxShadow: '0 4px 12px rgba(0,0,0,0.06)' },
    default: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
      elevation: 3,
    },
  }),
  elevated: Platform.select({
    web: { boxShadow: '0 4px 12px rgba(0,0,0,0.08)' },
    default: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 12,
      elevation: 6,
    },
  }),
  nav: Platform.select({
    web: { boxShadow: '0px -4px 12px rgba(0,0,0,0.08)' },
    default: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.08,
      shadowRadius: 12,
      elevation: 8,
    },
  }),
};
