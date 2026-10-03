import { useFonts } from "expo-font";
// Imported from the per-weight submodules rather than the package barrel: the
// barrel eagerly requires every weight including the italics, which would ship
// ~10 unused TTFs. These five are the only faces the app uses.
import { PlusJakartaSans_400Regular } from "@expo-google-fonts/plus-jakarta-sans/400Regular";
import { PlusJakartaSans_500Medium } from "@expo-google-fonts/plus-jakarta-sans/500Medium";
import { PlusJakartaSans_600SemiBold } from "@expo-google-fonts/plus-jakarta-sans/600SemiBold";
import { PlusJakartaSans_700Bold } from "@expo-google-fonts/plus-jakarta-sans/700Bold";
import { PlusJakartaSans_800ExtraBold } from "@expo-google-fonts/plus-jakarta-sans/800ExtraBold";
import { FONT_FAMILY } from "./fontFamilies";

export { FONT_FAMILY };
export type { FontFamily } from "./fontFamilies";

export const FONT_ASSETS = {
  [FONT_FAMILY.regular]: PlusJakartaSans_400Regular,
  [FONT_FAMILY.medium]: PlusJakartaSans_500Medium,
  [FONT_FAMILY.semibold]: PlusJakartaSans_600SemiBold,
  [FONT_FAMILY.bold]: PlusJakartaSans_700Bold,
  [FONT_FAMILY.extrabold]: PlusJakartaSans_800ExtraBold,
};

/**
 * Resolves true once the typeface is usable. A load failure also resolves
 * true so a bad font asset degrades to the system face instead of blocking
 * the app on the splash forever.
 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts(FONT_ASSETS);
  return loaded || error != null;
}
