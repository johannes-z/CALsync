import {
  Button,
  makeStyles,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  tokens,
} from "@fluentui/react-components";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ProblemError, type Run } from "../../../lib/api.ts";
import type { Texts } from "../../../lib/i18n.ts";
import { useDescribe, useText } from "../../../hooks/context.ts";
import { syncSummary } from "../../../utils/format.ts";
import { ErrorBar, PanelHeader } from "../../../components/ui.tsx";
import { useUiStyles } from "../../../components/ui-styles.ts";

const useStyles = makeStyles({
  item: {
    display: "flex",
    gap: "12px",
    alignItems: "baseline",
    padding: "8px 14px",
  },
  warning: { color: tokens.colorPaletteMarigoldForeground1 },
  failed: { color: tokens.colorPaletteRedForeground1 },
  time: {
    color: tokens.colorNeutralForeground3,
    fontVariantNumeric: "tabular-nums",
  },
});

const pad = (n: number) => String(n).padStart(2, "0");
const timeOf = (at: number) => {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

function runText(run: Run, t: Texts, describe: (error: unknown) => string) {
  if (run.status === "running") return t.rules.status.running;
  if (run.status === "blocked") return t.rules.status.blocked;
  if (run.status === "failed")
    return run.problem
      ? describe(new ProblemError(run.problem))
      : t.rules.status.failed;
  const summary = syncSummary(run, t);
  return run.problem
    ? `${summary}. ${describe(new ProblemError(run.problem))}`
    : summary;
}

/** Past syncs, and confirming a sync that would delete many copies. */
export function HistoryPanel({
  runs,
  rules,
  onConfirm,
}: {
  /** Newest first. */
  runs: Run[];
  rules: { id: string; name: string }[];
  onConfirm: (ruleId: string, deletes: number) => Promise<void>;
}) {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  const describe = useDescribe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nameOf = (id: string) =>
    rules.find((rule) => rule.id === id)?.name ?? t.history.deletedRule;
  const latest = new Map<string, Run>();
  for (const run of runs)
    if (!latest.has(run.ruleId)) latest.set(run.ruleId, run);
  const waiting = [...latest.values()].filter(
    (run) => run.status === "blocked",
  );

  async function confirm(run: Run) {
    setBusy(true);
    setError("");
    try {
      await onConfirm(run.ruleId, run.pendingDeletes);
    } catch (failure) {
      setError(describe(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={ui.panel}>
      <PanelHeader title={t.home.syncHistory} />
      <ErrorBar>{error}</ErrorBar>
      {waiting.map((run) => (
        <div role="status" key={run.ruleId}>
          <MessageBar intent="warning" layout="multiline">
            <MessageBarBody>
              <strong>{t.history.pausedForOk(nameOf(run.ruleId))}</strong>{" "}
              {t.history.wouldDelete(
                Number(run.problem?.params.count ?? run.pendingDeletes),
                Number(run.problem?.params.total ?? 0),
              )}
            </MessageBarBody>
            <MessageBarActions>
              <Button
                appearance="primary"
                disabled={busy}
                onClick={() => confirm(run)}
              >
                {t.history.deleteNCopies(run.pendingDeletes)}
              </Button>
              <Link to="/rules/$ruleId" params={{ ruleId: run.ruleId }}>
                {t.history.checkRule}
              </Link>
            </MessageBarActions>
          </MessageBar>
        </div>
      ))}
      {runs.length === 0 ? (
        <p className={ui.hint}>{t.history.none}</p>
      ) : (
        <ul className={ui.card}>
          {runs.map((run) => (
            <li key={run.id} className={styles.item}>
              <span className={ui.grow}>
                <span className={ui.block}>{nameOf(run.ruleId)}</span>
                <span
                  className={`${ui.secondary} ${run.status === "blocked" ? styles.warning : run.status === "failed" ? styles.failed : ""}`}
                >
                  {runText(run, t, describe)}
                </span>
              </span>
              <span className={styles.time} data-testid="relative-time">
                {timeOf(run.startedAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
