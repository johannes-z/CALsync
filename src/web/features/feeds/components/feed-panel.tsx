import {
  Button,
  Checkbox,
  Field,
  Input,
  makeStyles,
  Switch,
  tokens,
} from "@fluentui/react-components";
import { CopyRegular } from "@fluentui/react-icons";
import { useState } from "react";
import type { Feed, PreviewEvent } from "../../../lib/api.ts";
import {
  byAccount,
  type CalendarOption,
} from "../../../components/calendar-list.tsx";
import { useDescribe, useText } from "../../../hooks/context.ts";
import {
  EditFilter,
  FiltersSection,
} from "../../../components/filters/filters.tsx";
import { type FeedConfig, incomplete } from "../../../utils/rule-config.ts";
import { NameTemplateField } from "../../../components/name-template-field.tsx";
import {
  Confirm,
  ErrorBar,
  PanelHeader,
  SectionTitle,
} from "../../../components/ui.tsx";
import { useUiStyles } from "../../../components/ui-styles.ts";

const useStyles = makeStyles({
  link: {
    padding: `${tokens.spacingVerticalMNudge} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: "13px",
    overflowWrap: "anywhere",
  },
  group: { display: "flex", flexDirection: "column" },
  account: {
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground3,
    overflowWrap: "anywhere",
  },
  switch: { justifyContent: "space-between" },
});

export function FeedPanel({
  feed,
  initial,
  calendars,
  preview,
  onDraft,
  onSave,
  onNewLink,
  onDelete,
}: {
  feed: Feed | null;
  initial: FeedConfig;
  calendars: CalendarOption[];
  preview: PreviewEvent[] | null;
  onDraft: (config: FeedConfig) => void;
  onSave: (config: FeedConfig) => Promise<void>;
  onNewLink: (feedId: string) => Promise<void>;
  onDelete: (feedId: string) => Promise<void>;
}) {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  const describe = useDescribe();
  const [draft, setDraft] = useState(initial);
  const [editing, setEditing] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState<"link" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const update = (next: FeedConfig) => {
    setDraft(next);
    onDraft(next);
  };
  const change = (changes: Partial<FeedConfig>) =>
    update({ ...draft, ...changes });
  const appearance = (changes: Partial<FeedConfig["appearance"]>) =>
    update({ ...draft, appearance: { ...draft.appearance, ...changes } });

  if (editing !== null)
    return (
      <EditFilter
        value={draft}
        index={editing}
        preview={preview}
        onChange={change}
        onClose={() => setEditing(null)}
      />
    );

  async function run(action: () => Promise<void>) {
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

  async function copy(url: string) {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const example = preview?.find((event) => event.included);
  return (
    <div className={ui.panel}>
      <PanelHeader title={feed?.config.name || t.home.newFeed} />
      <Field label={t.feeds.name}>
        <Input
          value={draft.name}
          maxLength={100}
          onChange={(_, data) => change({ name: data.value })}
        />
      </Field>

      <SectionTitle>{t.feeds.link}</SectionTitle>
      {feed ? (
        <>
          <div className={styles.link} data-testid="feed-link">
            {feed.url}
          </div>
          <div className={ui.actions}>
            <Button icon={<CopyRegular />} onClick={() => copy(feed.url)}>
              {copied ? t.feeds.copied : t.feeds.copyLink}
            </Button>
            <Button onClick={() => setAsking("link")}>{t.feeds.newLink}</Button>
          </div>
          <p className={ui.hint}>{t.feeds.linkHint}</p>
        </>
      ) : (
        <p className={ui.hint}>{t.feeds.linkAfterSave}</p>
      )}

      <SectionTitle>{t.common.calendars}</SectionTitle>
      {byAccount(calendars).map((group) => (
        <div
          key={group.account}
          role="group"
          aria-label={group.account}
          className={styles.group}
        >
          <span aria-hidden className={styles.account}>
            {group.account}
          </span>
          {group.calendars.map((calendar) => (
            <Checkbox
              key={calendar.id}
              label={calendar.name}
              checked={draft.sources.includes(calendar.id)}
              onChange={(_, data) =>
                change({
                  sources: data.checked
                    ? [...draft.sources, calendar.id]
                    : draft.sources.filter((id) => id !== calendar.id),
                })
              }
            />
          ))}
        </div>
      ))}

      <FiltersSection
        value={draft}
        preview={preview}
        onChange={change}
        onEdit={setEditing}
      />

      <SectionTitle>{t.rules.eventName}</SectionTitle>
      <NameTemplateField
        value={draft.appearance.title}
        onChange={(title) => appearance({ title })}
        example={example}
      />

      <SectionTitle>{t.rules.details}</SectionTitle>
      <Switch
        label={t.feeds.includeDescription}
        labelPosition="before"
        className={styles.switch}
        checked={draft.appearance.description}
        onChange={(_, data) => appearance({ description: data.checked })}
      />
      <Switch
        label={t.feeds.includeLocation}
        labelPosition="before"
        className={styles.switch}
        checked={draft.appearance.location}
        onChange={(_, data) => appearance({ location: data.checked })}
      />

      <ErrorBar>{error}</ErrorBar>
      <div className={ui.actions}>
        <Button
          appearance="primary"
          disabled={busy || incomplete(draft)}
          onClick={() => run(() => onSave(draft))}
        >
          {t.feeds.save}
        </Button>
        {feed && (
          <Button disabled={busy} onClick={() => setAsking("delete")}>
            {t.feeds.delete}
          </Button>
        )}
      </div>

      {feed && (
        <>
          <Confirm
            open={asking === "link"}
            title={t.feeds.newLinkQuestion}
            confirm={t.feeds.newLink}
            onConfirm={() => {
              setAsking(null);
              void run(() => onNewLink(feed.id));
            }}
            onCancel={() => setAsking(null)}
          >
            {t.feeds.newLinkExplain}
          </Confirm>
          <Confirm
            open={asking === "delete"}
            title={t.feeds.deleteQuestion}
            confirm={t.feeds.delete}
            danger
            onConfirm={() => {
              setAsking(null);
              void run(() => onDelete(feed.id));
            }}
            onCancel={() => setAsking(null)}
          >
            {t.feeds.deleteExplain}
          </Confirm>
        </>
      )}
    </div>
  );
}
