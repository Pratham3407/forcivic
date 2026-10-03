/**
 * Application visual colors (fixed palette).
 *
 * Matches the semantic color tokens in global.css.
 * SVG stroke (Lucide icons) and ActivityIndicator take color hex values
 * instead of CSS classNames, so those callers read from this static palette.
 */
export const COLORS = {
  primary: "#0f5e56",
  "primary-content": "#ffffff",
  "primary-container": "#d3f0ea",
  "primary-container-content": "#06322e",

  secondary: "#12604a",
  "secondary-content": "#ffffff",
  "secondary-container": "#cfede2",
  "secondary-container-content": "#06382b",

  accent: "#b45309",
  "accent-content": "#ffffff",
  "accent-container": "#fdecc8",
  "accent-container-content": "#7a3b00",

  neutral: "#33474a",
  "neutral-content": "#ffffff",
  "neutral-container": "#e4e9e9",
  "neutral-container-content": "#243033",

  "base-100": "#f6f8f8",
  "base-200": "#ecf1f0",
  "base-300": "#d9e1e0",
  "base-content": "#132422",
  muted: "#52605e",

  info: "#0e5f86",
  "info-content": "#ffffff",
  "info-container": "#d6ecf7",
  "info-container-content": "#06354c",

  success: "#0f6b44",
  "success-content": "#ffffff",
  "success-container": "#cfeddf",
  "success-container-content": "#053b26",

  warning: "#9a5b06",
  "warning-content": "#ffffff",
  "warning-container": "#fbe8c4",
  "warning-container-content": "#6a3e03",

  error: "#b3261e",
  "error-content": "#ffffff",
  "error-container": "#fbdad7",
  "error-container-content": "#7f1710",
} as const;

export type ColorToken = keyof typeof COLORS;
export type AppColors = typeof COLORS;

export const colors = COLORS;
export default COLORS;
