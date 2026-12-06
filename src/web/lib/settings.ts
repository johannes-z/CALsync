import type { Settings } from "../../server/settings.ts";
import { darkTheme, lightTheme } from "./theme.ts";

export type { Settings };
export type Theme = Settings["theme"];

export const DEFAULT_SETTINGS: Settings = {
  weekStart: 1,
  theme: "system",
  language: null,
};

export const prefersDark = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-color-scheme: dark)").matches;

/** Sets the theme on the page outside the app, and for the browser's own controls and scrollbars. */
export function applyTheme(dark: boolean) {
  const { style } = document.documentElement;
  style.colorScheme = dark ? "dark" : "light";
  style.backgroundColor = (
    dark ? darkTheme : lightTheme
  ).colorNeutralBackground2;
}
