import {
  Button,
  makeStyles,
  Spinner,
  tokens,
} from "@fluentui/react-components";
import { useState } from "react";
import type { Rule } from "../../../lib/api.ts";
import { useDescribe, useText } from "../../../hooks/context.ts";
import { ErrorBar } from "../../../components/ui.tsx";
import { useUiStyles } from "../../../components/ui-styles.ts";

const useStyles = makeStyles({
  question: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "12px 14px",
    borderRadius: tokens.borderRadius2XLarge,
    border: `1px solid ${tokens.colorPaletteRedBorder2}`,
    backgroundColor: tokens.colorPaletteRedBackground1,
  },
  progress: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    color: tokens.colorNeutralForeground2,
  },
});

/** Where the copies are, and deleting them with or without the rule. */
export function CopiedEvents({
  count,
  destinations,
  cleanup,
  onDeleteCopies,
  onDeleteRule,
}: {
  count: number;
  destinations: string;
  cleanup: Rule["cleanup"];
  onDeleteCopies: () => Promise<void>;
  onDeleteRule: () => Promise<void>;
}) {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  const describe = useDescribe();
  const [asking, setAsking] = useState<"copies" | "rule" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    const action = asking === "rule" ? onDeleteRule : onDeleteCopies;
    setAsking(null);
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(describe(failure));
    } finally {
      setBusy(false);
    }
  }

  const deleting = busy || cleanup === "copies" || cleanup === "rule";
  return (
    <div className={ui.panel}>
      <span>{t.rules.eventsIn(count, destinations)}</span>
      <ErrorBar>{error}</ErrorBar>
      {deleting ? (
        <div className={styles.progress}>
          <Spinner size="tiny" />
          <span>{t.rules.deleting}</span>
        </div>
      ) : asking ? (
        <div role="alert" className={styles.question}>
          <strong>
            {asking === "rule"
              ? t.rules.askDelete(count)
              : t.rules.askDeleteCopies(count)}
          </strong>
          <span>{t.rules.originalsUntouched}</span>
          <div className={ui.actions}>
            <Button data-tone="danger" onClick={confirm}>
              {asking === "rule" ? t.rules.confirmDelete : t.rules.deleteCopies}
            </Button>
            <Button onClick={() => setAsking(null)}>{t.common.cancel}</Button>
          </div>
        </div>
      ) : (
        <div className={ui.actions}>
          <Button onClick={() => setAsking("copies")}>
            {t.rules.deleteCopies}
          </Button>
          <Button onClick={() => setAsking("rule")}>{t.rules.delete}</Button>
        </div>
      )}
    </div>
  );
}
