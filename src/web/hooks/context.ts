import { useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { describe, type Language } from "../../problems.ts";
import { type Api, ProblemError } from "../lib/api.ts";
import { localeOf, texts } from "../lib/i18n.ts";
import { DEFAULT_SETTINGS, type Settings } from "../lib/settings.ts";

export const ApiContext = createContext<Api | null>(null);

export const LanguageContext = createContext<Language>("en");

export const DarkContext = createContext(false);

export interface SettingsState {
  settings: Settings;
  /** Applies at once, and saves to the account. Rejects if saving failed. */
  change: (changes: Partial<Settings>) => Promise<void>;
}

export const SettingsContext = createContext<SettingsState>({
  settings: DEFAULT_SETTINGS,
  change: async () => {},
});

export function useApi(): Api {
  const api = useContext(ApiContext);
  if (!api) throw new Error("useApi needs Providers");
  return api;
}

/** The signed-in user, or null when signed out. */
export function useMe() {
  const api = useApi();
  return useQuery({ queryKey: ["me"], queryFn: () => api.me() });
}

export const useLanguage = () => useContext(LanguageContext);

export const useLocale = () => localeOf(useContext(LanguageContext));

export const useText = () => texts[useContext(LanguageContext)];

export const useDark = () => useContext(DarkContext);

export const useSettings = () => useContext(SettingsContext);

export function useDescribe() {
  const language = useLanguage();
  return (error: unknown) =>
    describe(
      error instanceof ProblemError
        ? error.problem
        : { code: "unexpected", params: {} },
      language,
    );
}
