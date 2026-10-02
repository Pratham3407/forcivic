/**
 * Concrete hex values for the semantic tokens declared in ../global.css.
 *
 * The CSS variables are the source of truth for `className` styling. They are
 * not reachable from JS, though, and a handful of APIs need a real colour
 * value rather than a style: SVG stroke (every Lucide icon) and
 * ActivityIndicator. This module mirrors the palette for those callers, and
 * `__tests__/themePalette.test.js` fails if the two ever drift.
 *
 * Generated from global.css -- edit that file, then re-run:
 *   node scripts/generate-theme-palette.js
 */
export type TokenName =
  | "primary"
  | "primary-content"
  | "primary-container"
  | "primary-container-content"
  | "secondary"
  | "secondary-content"
  | "secondary-container"
  | "secondary-container-content"
  | "accent"
  | "accent-content"
  | "accent-container"
  | "accent-container-content"
  | "neutral"
  | "neutral-content"
  | "neutral-container"
  | "neutral-container-content"
  | "base-100"
  | "base-200"
  | "base-300"
  | "base-content"
  | "muted"
  | "info"
  | "info-content"
  | "info-container"
  | "info-container-content"
  | "success"
  | "success-content"
  | "success-container"
  | "success-container-content"
  | "warning"
  | "warning-content"
  | "warning-container"
  | "warning-container-content"
  | "error"
  | "error-content"
  | "error-container"
  | "error-container-content";

export type TokenValue = { light: string; dark: string };

export const SEMANTIC_TOKENS: Record<TokenName, TokenValue> = {
  "primary": { light: "#0f5e56", dark: "#5fd3c2" },
  "primary-content": { light: "#ffffff", dark: "#04302b" },
  "primary-container": { light: "#d3f0ea", dark: "#124a43" },
  "primary-container-content": { light: "#06322e", dark: "#9defe0" },
  "secondary": { light: "#12604a", dark: "#8fd9be" },
  "secondary-content": { light: "#ffffff", dark: "#052e21" },
  "secondary-container": { light: "#cfede2", dark: "#0e3b2e" },
  "secondary-container-content": { light: "#06382b", dark: "#b7ebd3" },
  "accent": { light: "#b45309", dark: "#f5b95c" },
  "accent-content": { light: "#ffffff", dark: "#3b1f00" },
  "accent-container": { light: "#fdecc8", dark: "#4a300a" },
  "accent-container-content": { light: "#7a3b00", dark: "#fde3b4" },
  "neutral": { light: "#33474a", dark: "#9db0ae" },
  "neutral-content": { light: "#ffffff", dark: "#0d1615" },
  "neutral-container": { light: "#e4e9e9", dark: "#22302f" },
  "neutral-container-content": { light: "#243033", dark: "#d5e0df" },
  "base-100": { light: "#f6f8f8", dark: "#0d1615" },
  "base-200": { light: "#ecf1f0", dark: "#141f1e" },
  "base-300": { light: "#d9e1e0", dark: "#1e2c2b" },
  "base-content": { light: "#132422", dark: "#e8f0ef" },
  "muted": { light: "#52605e", dark: "#a3b4b2" },
  "info": { light: "#0e5f86", dark: "#7cc7ee" },
  "info-content": { light: "#ffffff", dark: "#04304a" },
  "info-container": { light: "#d6ecf7", dark: "#12455e" },
  "info-container-content": { light: "#06354c", dark: "#cde9f8" },
  "success": { light: "#0f6b44", dark: "#6edca2" },
  "success-content": { light: "#ffffff", dark: "#032e1c" },
  "success-container": { light: "#cfeddf", dark: "#124b31" },
  "success-container-content": { light: "#053b26", dark: "#c8f2da" },
  "warning": { light: "#9a5b06", dark: "#f2c063" },
  "warning-content": { light: "#ffffff", dark: "#3a2602" },
  "warning-container": { light: "#fbe8c4", dark: "#523708" },
  "warning-container-content": { light: "#6a3e03", dark: "#f8e2b4" },
  "error": { light: "#b3261e", dark: "#ffb4ab" },
  "error-content": { light: "#ffffff", dark: "#5f0f0a" },
  "error-container": { light: "#fbdad7", dark: "#5c1a14" },
  "error-container-content": { light: "#7f1710", dark: "#ffdad5" },
};

export type ThemeColors = Record<TokenName, string>;

/** Flatten the token table for one colour scheme. */
export function resolveTokens(scheme: "light" | "dark"): ThemeColors {
  const out = {} as ThemeColors;
  for (const key of Object.keys(SEMANTIC_TOKENS) as TokenName[]) {
    out[key] = SEMANTIC_TOKENS[key][scheme];
  }
  return out;
}
