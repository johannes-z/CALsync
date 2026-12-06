import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { useQueryClient } from "@tanstack/react-query";
import type { WeekStart } from "../../../utils/dates.ts";
import { useRef, useState } from "react";
import {
  useApi,
  useDescribe,
  useLanguage,
  useSettings,
  useText,
} from "../../../hooks/context.ts";
import { ProblemError } from "../../../lib/api.ts";
import type { Theme } from "../../../lib/settings.ts";
import {
  Confirm,
  ErrorBar,
  PanelHeader,
  SectionTitle,
  Segmented,
} from "../../../components/ui.tsx";
import { useUiStyles } from "../../../components/ui-styles.ts";

const useStyles = makeStyles({
  field: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalSNudge,
  },
});

function download(name: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function SettingsPanel() {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  const language = useLanguage();
  const { settings, change: apply } = useSettings();
  const describe = useDescribe();
  const api = useApi();
  const queries = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState(false);
  /** A file read, waiting for the user to agree to replace everything. */
  const [pending, setPending] = useState<{ data: unknown } | null>(null);
  const change = (changes: Parameters<typeof apply>[0]) => {
    setError("");
    apply(changes).catch((failure: unknown) => setError(describe(failure)));
  };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setImported(false);
    try {
      await action();
    } catch (failure) {
      setError(describe(failure));
    } finally {
      setBusy(false);
    }
  }

  async function pick(file: File) {
    const text = await file.text();
    try {
      setPending({ data: JSON.parse(text) });
    } catch {
      setError(
        describe(new ProblemError({ code: "importInvalid", params: {} })),
      );
    }
  }
  return (
    <div className={ui.panel}>
      <PanelHeader title={t.settings.title} />
      <ErrorBar>{error}</ErrorBar>
      <div className={styles.field}>
        <span className={ui.label}>{t.settings.weekStart}</span>
        <Segmented<WeekStart>
          label={t.settings.weekStart}
          value={settings.weekStart}
          options={([1, 0, 6] as const).map((day) => ({
            value: day,
            label: t.settings.weekdays[day],
          }))}
          onChange={(weekStart) => change({ weekStart })}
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

      <SectionTitle>{t.settings.transfer}</SectionTitle>
      <p className={ui.hint}>{t.settings.transferHint}</p>
      <div className={ui.actions}>
        <Button
          disabled={busy}
          onClick={() =>
            run(async () => {
              const data = await api.exportData();
              const day = new Date().toISOString().slice(0, 10);
              download(`calsync-${day}.json`, JSON.stringify(data, null, 2));
            })
          }
        >
          {t.settings.export}
        </Button>
        <Button disabled={busy} onClick={() => picker.current?.click()}>
          {t.settings.import}
        </Button>
        <input
          ref={picker}
          type="file"
          accept="application/json,.json"
          hidden
          data-testid="import-file"
          onChange={(event) => {
            const [file] = event.target.files ?? [];
            // So that the same file can be chosen again.
            event.target.value = "";
            setError("");
            setImported(false);
            if (file) void pick(file);
          }}
        />
      </div>
      {imported && (
        <p role="status" className={ui.hint}>
          {t.settings.imported}
        </p>
      )}
      <Confirm
        open={pending !== null}
        title={t.settings.importQuestion}
        confirm={t.settings.replace}
        danger
        onConfirm={() => {
          const data = pending?.data;
          setPending(null);
          void run(async () => {
            await api.importData(data);
            await queries.invalidateQueries();
            setImported(true);
          });
        }}
        onCancel={() => setPending(null)}
      >
        {t.settings.importExplain}
      </Confirm>
    </div>
  );
}
