import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useColorScheme } from "nativewind";
import { loadThemeMode, saveThemeMode } from "../utils/authStorage";
import { resolveTokens, type ThemeColors } from "./palette";

const LIGHT_TOKENS = resolveTokens("light");
const DARK_TOKENS = resolveTokens("dark");

export type ThemeMode = "system" | "light" | "dark";
export type ResolvedScheme = "light" | "dark";

export type ThemeContextValue = {
  /** What the user picked. "system" defers to the OS appearance setting. */
  mode: ThemeMode;
  /** What that resolves to right now. */
  scheme: ResolvedScheme;
  /** False until the persisted preference has been read, so callers can hold a splash. */
  ready: boolean;
  setMode: (mode: ThemeMode) => void;
  toggleScheme: () => void;
};

const FALLBACK: ThemeContextValue = {
  mode: "system",
  scheme: "light",
  ready: false,
  setMode: () => {},
  toggleScheme: () => {},
};

const ThemeContext = createContext<ThemeContextValue>(FALLBACK);

/**
 * Owns the appearance preference and pushes it into NativeWind + the native
 * Appearance API. Kept as a standalone hook so the root component can gate its
 * first paint on `ready` without having to render the provider first.
 */
export function useThemeController(): ThemeContextValue {
  const { colorScheme, setColorScheme } = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    loadThemeMode().then((stored) => {
      if (!active) return;
      if (stored === "light" || stored === "dark") setModeState(stored);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setColorScheme(mode);
  }, [mode, setColorScheme]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    void saveThemeMode(next);
  }, []);

  // NativeWind types `colorScheme` as possibly undefined; the observable always
  // resolves to a concrete scheme, so collapse the absent case to "light".
  const scheme: ResolvedScheme = colorScheme === "dark" ? "dark" : "light";

  return useMemo(
    () => ({
      mode,
      scheme,
      ready,
      setMode,
      toggleScheme: () => setMode(scheme === "dark" ? "light" : "dark"),
    }),
    [mode, scheme, ready, setMode],
  );
}

export function ThemeProvider({
  value,
  children,
}: {
  value: ThemeContextValue;
  children: React.ReactNode;
}) {
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeMode(): ThemeContextValue {
  return useContext(ThemeContext);
}

/**
 * Concrete token colours for the active scheme.
 *
 * `className="text-primary"` is the right way to colour text and surfaces, but
 * SVG stroke and ActivityIndicator take a colour value instead of a style, so
 * those callers read the mirrored palette from here. See ./palette.ts.
 */
export function useThemeColors(): ThemeColors {
  const { scheme } = useThemeMode();
  return scheme === "dark" ? DARK_TOKENS : LIGHT_TOKENS;
}
