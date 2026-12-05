import { FluentProvider } from "@fluentui/react-components";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import type { Language } from "../../problems.ts";
import type { Api } from "../lib/api.ts";
import {
  applyTheme,
  DEFAULT_SETTINGS,
  type Settings,
} from "../lib/settings.ts";
import {
  ApiContext,
  DarkContext,
  LanguageContext,
  SettingsContext,
} from "../hooks/context.ts";
import { styleHooks } from "../lib/style-hooks.ts";
import { darkTheme, lightTheme } from "../lib/theme.ts";

function usePrefersDark() {
  const [query] = useState(() =>
    typeof matchMedia === "function"
      ? matchMedia("(prefers-color-scheme: dark)")
      : null,
  );
  const [dark, setDark] = useState(query?.matches ?? false);
  useEffect(() => {
    if (!query) return;
    const update = () => setDark(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [query]);
  return dark;
}

export function Providers({
  api,
  language: browser,
  initialSettings = DEFAULT_SETTINGS,
  children,
}: {
  api: Api;
  /** The browser's language, used unless the settings choose one. */
  language: Language;
  /** Until the account's settings are loaded. */
  initialSettings?: Settings;
  children: ReactNode;
}) {
  const [settings, setSettings] = useState(initialSettings);
  const systemDark = usePrefersDark();
  const dark =
    settings.theme === "system" ? systemDark : settings.theme === "dark";
  const language = settings.language ?? browser;
  useEffect(() => applyTheme(dark), [dark]);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const [queries] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // Errors are shown, and most come back on a second try anyway.
          queries: {
            retry: false,
            refetchOnWindowFocus: true,
            staleTime: 10_000,
          },
        },
      }),
  );
  async function change(changes: Partial<Settings>) {
    const next = { ...settings, ...changes };
    setSettings(next);
    // The account's settings, as read with the user, follow without reloading them.
    queries.setQueryData(
      ["me"],
      (user: { settings: Settings } | null | undefined) =>
        user ? { ...user, settings: next } : user,
    );
    await api.saveSettings(next);
  }
  return (
    <SettingsContext.Provider value={{ settings, change, load: setSettings }}>
      <ApiContext.Provider value={api}>
        <LanguageContext.Provider value={language}>
          <DarkContext.Provider value={dark}>
            <QueryClientProvider client={queries}>
              <FluentProvider
                theme={dark ? darkTheme : lightTheme}
                applyStylesToPortals
                customStyleHooks_unstable={styleHooks}
              >
                {children}
              </FluentProvider>
            </QueryClientProvider>
          </DarkContext.Provider>
        </LanguageContext.Provider>
      </ApiContext.Provider>
    </SettingsContext.Provider>
  );
}
