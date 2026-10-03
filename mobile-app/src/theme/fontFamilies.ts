// Plus Jakarta Sans is the app typeface.
//
// Each weight is registered as its own family because React Native has no
// variable-font support: a style has to name the exact face it wants rather
// than relying on fontWeight alone.
//
// This module deliberately holds no font asset imports so that any module can
// reference a family name without pulling the TTFs into the bundle graph.
export const FONT_FAMILY = {
  regular: "PlusJakartaSans_400Regular",
  medium: "PlusJakartaSans_500Medium",
  semibold: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",
  extrabold: "PlusJakartaSans_800ExtraBold",
} as const;

export type FontFamily = (typeof FONT_FAMILY)[keyof typeof FONT_FAMILY];
