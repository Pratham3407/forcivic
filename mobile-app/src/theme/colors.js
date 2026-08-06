import { Platform } from 'react-native';

// ForLok Civic Design System — Premium Theme
export const COLORS = {
  // Primary Forest Palette
  primary: '#012D1D',
  primaryDark: '#001A10',
  primaryContainer: '#1B4332',
  primaryLight: '#2D6A4F',

  // Lime / Action Accent
  lime: '#70E000',
  limeLight: '#8BFE32',
  limeDim: '#52A300',

  // Surface & Backgrounds
  bg: '#F0F4F3',
  surface: '#FFFFFF',
  surfaceAlt: '#F7FAF9',
  surfaceDim: '#E8EDEB',

  // Text
  textHigh: '#0A1612',
  textMid: '#3D504A',
  textLow: '#7A8F88',
  textOnPrimary: '#FFFFFF',
  textOnLime: '#012D1D',

  // Slate
  slate: '#334155',
  slateLight: '#64748B',
  slateBorder: '#CBD5E1',

  // Status Semantic Colors
  critical: '#DC2626',
  criticalBg: '#FEF2F2',
  criticalBorder: '#FECACA',
  warning: '#D97706',
  warningBg: '#FFFBEB',
  warningBorder: '#FDE68A',
  info: '#0284C7',
  infoBg: '#F0F9FF',
  infoBorder: '#BAE6FD',
  success: '#16A34A',
  successBg: '#F0FDF4',
  successBorder: '#BBF7D0',

  // Misc
  overlay: 'rgba(1, 45, 29, 0.7)',
  glass: 'rgba(255, 255, 255, 0.85)',
  cardShadow: 'rgba(0, 0, 0, 0.06)',
};

export const FONTS = {
  headlineBold: { fontWeight: '800', letterSpacing: -0.5 },
  titleBold: { fontWeight: '700' },
  bodyMedium: { fontWeight: '500' },
  bodyRegular: { fontWeight: '400' },
  captionBold: { fontWeight: '700', letterSpacing: 0.5 },
  mono: { fontFamily: 'monospace', fontWeight: '600' },
};

export const RADIUS = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  full: 999,
};

export const SHADOWS = {
  card: Platform.select({
    web: { boxShadow: '0 2px 8px rgba(0,0,0,0.06)' },
    default: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      elevation: 3,
    },
  }),
  elevated: Platform.select({
    web: { boxShadow: '0 4px 12px rgba(0,0,0,0.1)' },
    default: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 12,
      elevation: 6,
    },
  }),
};
