import { Button, Field, Input, mergeClasses } from "@fluentui/react-components";
import { AddRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useDescribe, useText } from "../../../hooks/context.ts";
import { ErrorBar } from "../../../components/ui.tsx";
import { useUiStyles } from "../../../components/ui-styles.ts";

/** Adds an ICS feed as a read-only calendar. */
export function FeedForm({
  onAdd,
}: {
  onAdd: (name: string, url: string) => Promise<void>;
}) {
  const ui = useUiStyles();
  const t = useText();
  const describe = useDescribe();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onAdd(name.trim(), url.trim());
      setName("");
      setUrl("");
    } catch (failure) {
      setError(describe(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={mergeClasses(ui.card, ui.padded)} onSubmit={submit}>
      <strong>{t.accounts.addIcsFeed}</strong>
      <Field label={t.common.name}>
        <Input
          value={name}
          onChange={(_, data) => setName(data.value)}
          maxLength={100}
        />
      </Field>
      <Field label={t.accounts.feedAddress} hint={t.accounts.storedEncrypted}>
        <Input
          type="url"
          value={url}
          onChange={(_, data) => setUrl(data.value)}
          style={{ fontFamily: "ui-monospace, Consolas, monospace" }}
        />
      </Field>
      <ErrorBar>{error}</ErrorBar>
      <div className={ui.actions}>
        <Button
          type="submit"
          icon={<AddRegular />}
          disabled={busy || !name.trim() || !url.trim()}
        >
          {t.accounts.addFeed}
        </Button>
      </div>
    </form>
  );
}
