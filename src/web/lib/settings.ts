import type { Settings } from "../../server/settings.ts";
import { webDarkTheme, webLightTheme } from "@fluentui/react-components";

export { DEFAULT_SETTINGS } from "../../default-settings.ts";
export type { Settings };
export type Theme = Settings["theme"];

export const prefersDark = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-color-scheme: dark)").matches;

/** Sets the theme on the page outside the app, and for the browser's own controls and scrollbars. */
export function applyTheme(dark: boolean) {
  const { style } = document.documentElement;
  style.colorScheme = dark ? "dark" : "light";
  style.backgroundColor = (
    dark ? webDarkTheme : webLightTheme
  ).colorNeutralBackground2;
}
