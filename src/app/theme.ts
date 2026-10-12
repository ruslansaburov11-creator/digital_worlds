import { useCallback, useEffect, useState } from "react";
import { syncTelegramColors } from "./telegram";

// Same mechanism as the original Habit Flow: data-theme on <html>, every colour is a CSS variable.
// The original opened dark; the Life Dashboard opens light (white cards) and remembers the choice per device.
export type Theme = "light" | "dark";
const KEY = "ht_theme";

export function storedTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "dark" || v === "light") return v;
    // first visit inside Telegram: follow the Telegram theme, otherwise the app opens light
    return window.Telegram?.WebApp?.colorScheme === "dark" ? "dark" : "light";
  } catch { return "light"; }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem(KEY, theme); } catch { /* storage may be blocked */ }
  // the browser / installed-app bar follows the theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0D0915" : "#F5F3FA");
  syncTelegramColors(theme);
  window.dispatchEvent(new Event("ld-theme"));
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"));
  useEffect(() => {
    const on = () => setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
    window.addEventListener("ld-theme", on);
    return () => window.removeEventListener("ld-theme", on);
  }, []);
  const toggle = useCallback(() => applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"), []);
  return [theme, toggle];
}

/** chart neutrals, as in the original chartNeutralColors() */
export function chartNeutrals(theme: Theme) {
  const light = theme === "light";
  return { grid: light ? "#E3DCF2" : "#28203D", tick: light ? "#8A8098" : "#796F89", donutEmpty: light ? "#E9E2F7" : "#28203D" };
}
