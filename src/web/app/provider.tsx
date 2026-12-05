import { FluentProvider } from "@fluentui/react-components";
import {
  type QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { type ReactNode, useEffect, useSyncExternalStore } from "react";
import type { Language } from "../../problems.ts";
import type { Api, User } from "../lib/api.ts";
import {
  applyTheme,
  DEFAULT_SETTINGS,
  prefersDark,
  type Settings,
} from "../lib/settings.ts";
import {
  ApiContext,
  DarkContext,
  LanguageContext,
  SettingsContext,
  useApi,
  useMe,
} from "../hooks/context.ts";
import { styleHooks } from "../lib/style-hooks.ts";
import { darkTheme, lightTheme } from "../lib/theme.ts";

function subscribeToColorScheme(onChange: () => void) {
  if (typeof matchMedia !== "function") return () => {};
  const query = matchMedia("(prefers-color-scheme: dark)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function Providers({
  api,
  queries,
  language,
  children,
}: {
  api: Api;
  queries: QueryClient;
  language: Language;
  children: ReactNode;
}) {
  return (
    <ApiContext.Provider value={api}>
      <QueryClientProvider client={queries}>
        <SettingsProvider browserLanguage={language}>
          {children}
        </SettingsProvider>
      </QueryClientProvider>
    </ApiContext.Provider>
  );
}

function SettingsProvider({
  browserLanguage,
  children,
}: {
  browserLanguage: Language;
  children: ReactNode;
}) {
  const api = useApi();
  const queries = useQueryClient();
  const settings = useMe().data?.settings ?? DEFAULT_SETTINGS;
  const systemDark = useSyncExternalStore(subscribeToColorScheme, prefersDark);
  const dark =
    settings.theme === "system" ? systemDark : settings.theme === "dark";
  const language = settings.language ?? browserLanguage;
  useEffect(() => applyTheme(dark), [dark]);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  async function change(changes: Partial<Settings>) {
    const next = { ...settings, ...changes };
    queries.setQueryData<User | null>(["me"], (user) =>
      user ? { ...user, settings: next } : user,
    );
    await api.saveSettings(next);
  }

  return (
    <SettingsContext.Provider value={{ settings, change }}>
      <LanguageContext.Provider value={language}>
        <DarkContext.Provider value={dark}>
          <FluentProvider
            theme={dark ? darkTheme : lightTheme}
            applyStylesToPortals
            customStyleHooks_unstable={styleHooks}
          >
            {children}
          </FluentProvider>
        </DarkContext.Provider>
      </LanguageContext.Provider>
    </SettingsContext.Provider>
  );
}
