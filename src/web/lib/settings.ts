/** Preferences of the signed-in user, kept with the account. See the server's settings.ts. */
import type { Settings } from "../../server/settings.ts";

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

/** Sets the theme on the page, for plan.css and for the browser's own controls and scrollbars. */
export function applyTheme(dark: boolean) {
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  root.style.colorScheme = dark ? "dark" : "light";
}
