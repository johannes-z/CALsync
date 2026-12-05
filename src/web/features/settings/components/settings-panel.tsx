import { makeStyles } from "@fluentui/react-components";
import type { WeekStart } from "../../../utils/dates.ts";
import { useState } from "react";
import {
  useDescribe,
  useLanguage,
  useSettings,
  useText,
} from "../../../hooks/context.ts";
import type { Theme } from "../../../lib/settings.ts";
import { ErrorBar, PanelHeader, Segmented } from "../../../components/ui.tsx";
import { useUiStyles } from "../../../components/ui-styles.ts";

const useStyles = makeStyles({
  field: { display: "flex", flexDirection: "column", gap: "6px" },
});

/** Preferences of the signed-in user, saved with the account. Each applies at once. */
export function SettingsPanel() {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  const language = useLanguage();
  const { settings, change: apply } = useSettings();
  const describe = useDescribe();
  const [error, setError] = useState("");
  const change = (changes: Parameters<typeof apply>[0]) => {
    setError("");
    apply(changes).catch((failure: unknown) => setError(describe(failure)));
  };
  return (
    <div className={ui.panel}>
      <PanelHeader title={t.settings.title} />
      <ErrorBar>{error}</ErrorBar>
      <div className={styles.field}>
        <span className={ui.label}>{t.settings.weekStart}</span>
        <Segmented
          label={t.settings.weekStart}
          value={String(settings.weekStart)}
          options={[1, 0, 6].map((day) => ({
            value: String(day),
            label: t.settings.weekdays[day]!,
          }))}
          onChange={(day) => change({ weekStart: Number(day) as WeekStart })}
        />
      </div>
      <div className={styles.field}>
        <span className={ui.label}>{t.settings.theme}</span>
        <Segmented<Theme>
          label={t.settings.theme}
          value={settings.theme}
          options={(["system", "light", "dark"] as const).map((theme) => ({
            value: theme,
            label: t.settings.themes[theme],
          }))}
          onChange={(theme) => change({ theme })}
        />
      </div>
      <div className={styles.field}>
        <span className={ui.label}>{t.settings.language}</span>
        {/* Each language in its own words, so that it can be found from the other. */}
        <Segmented
          label={t.settings.language}
          value={language}
          options={[
            { value: "en", label: "English" },
            { value: "de", label: "Deutsch" },
          ]}
          onChange={(value) => change({ language: value })}
        />
      </div>
    </div>
  );
}
