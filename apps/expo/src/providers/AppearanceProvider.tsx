import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { StatusBar } from "expo-status-bar";

import type { AppTheme } from "~/components/app/theme";
import { themes } from "~/components/app/theme";
import { authStorage } from "~/platform/auth-storage";

type Mode = keyof typeof themes;
const preferenceKey = "campdeliver.appearance";
const AppearanceContext = createContext<{
  mode: Mode;
  toggle: () => void;
} | null>(null);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    async function restore() {
      let next: Mode = "light";
      try {
        if ((await authStorage.getItem(preferenceKey)) === "dark")
          next = "dark";
      } catch {
        // Storage may be unavailable in private browsing.
      }
      if (active) setMode(next);
    }
    void restore();
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (Platform.OS !== "web" || !mode) return;
    document.documentElement.style.colorScheme = mode;
    document.documentElement.style.backgroundColor = themes[mode].colors.bg;
  }, [mode]);

  if (!mode) return null;
  const toggle = () => {
    const next = mode === "dark" ? "light" : "dark";
    setMode(next);
    // Keep rapid toggles ordered even when the native storage is slow.
    writes.current = writes.current
      .then(() => authStorage.setItem(preferenceKey, next))
      .catch(() => undefined);
  };
  return (
    <AppearanceContext.Provider value={{ mode, toggle }}>
      <StatusBar
        style={mode === "dark" ? "light" : "dark"}
        backgroundColor={themes[mode].colors.bg}
      />
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance() {
  const value = useContext(AppearanceContext);
  if (!value) throw new Error("AppearanceProvider is missing");
  return value;
}

export function useAppTheme() {
  return themes[useAppearance().mode];
}

// Compile each stylesheet just once. Switching modes keeps navigation, cart,
// scroll position and active animations mounted.
export function createThemedStyles<T>(build: (theme: AppTheme) => T) {
  const sheets = { light: build(themes.light), dark: build(themes.dark) };
  return function useStyles() {
    const { mode } = useAppearance();
    return { ...themes[mode], styles: sheets[mode] };
  };
}
