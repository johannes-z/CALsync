import {
  Button,
  ColorSwatch,
  Dropdown,
  Field,
  Input,
  makeStyles,
  MessageBar,
  MessageBarBody,
  Option,
  SwatchPicker,
  Switch,
  tokens,
} from "@fluentui/react-components";
import { ArrowSyncRegular, CalendarRegular } from "@fluentui/react-icons";
import { useEffect, useState } from "react";
import {
  type PreviewEvent,
  ProblemError,
  type Rule,
  type SyncResult,
} from "../../../lib/api.ts";
import type { CalendarOption } from "../../../components/calendar-list.tsx";
import { useDescribe, useText } from "../../../hooks/context.ts";
import {
  ErrorBar,
  PanelHeader,
  Segmented,
  SectionTitle,
} from "../../../components/ui.tsx";
import { useUiStyles } from "../../../components/ui-styles.ts";
import { CopiedEvents } from "./copied-events.tsx";
import {
  EditFilter,
  FiltersSection,
} from "../../../components/filters/filters.tsx";
import { incomplete, type RuleConfig } from "../../../utils/rule-config.ts";
import { NameTemplateField } from "../../../components/name-template-field.tsx";
import { GOOGLE_COLORS } from "../../../utils/colors.ts";
import { calendarNames, ruleName } from "../../../utils/format.ts";
import { syncSummary } from "../../../utils/format.ts";

const useStyles = makeStyles({
  pair: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "12px",
    alignItems: "start",
  },
  dropdown: { minWidth: 0, width: "100%" },
  option: { display: "flex", flexDirection: "column" },
  account: { fontSize: "12px", color: tokens.colorNeutralForeground3 },
  switch: { justifyContent: "space-between" },
  details: { display: "flex", flexDirection: "column", gap: "4px" },
  swatches: { flexWrap: "wrap" },
});

function CalendarPicker({
  label,
  calendars,
  value,
  onChange,
}: {
  label: string;
  calendars: CalendarOption[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const styles = useStyles();
  const t = useText();
  return (
    <Field label={label}>
      <Dropdown
        className={styles.dropdown}
        multiselect
        placeholder={t.rules.chooseCalendars}
        selectedOptions={value}
        value={calendarNames(value, calendars)}
        onOptionSelect={(_, data) => onChange(data.selectedOptions)}
      >
        {calendars.map((calendar) => (
          <Option key={calendar.id} value={calendar.id} text={calendar.name}>
            <span className={styles.option}>
              {calendar.name}{" "}
              <span className={styles.account}>{calendar.account}</span>
            </span>
          </Option>
        ))}
      </Dropdown>
    </Field>
  );
}

/** Fluent's swatch picker treats an empty value as no choice. */
const DEFAULT_COLOR = "default";

export interface ExistingRule {
  copies: number;
  cleanup: Rule["cleanup"];
  onSync: () => Promise<Pick<SyncResult, "status"> & Partial<SyncResult>>;
  onDeleteCopies: () => Promise<void>;
  onDeleteRule: () => Promise<void>;
}

/** Edits a rule. Every change is passed on, so the calendar can preview it. */
export function RulePanel({
  initial,
  calendars,
  preview,
  onDraft,
  onSave,
  existing,
}: {
  initial: RuleConfig;
  calendars: CalendarOption[];
  preview: PreviewEvent[] | null;
  onDraft: (config: RuleConfig) => void;
  onSave: (config: RuleConfig) => Promise<void>;
  existing?: ExistingRule;
}) {
  const ui = useUiStyles();
  const styles = useStyles();
  const t = useText();
  const describe = useDescribe();
  const [draft, setDraft] = useState(initial);
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState<{ text: string; ok: boolean } | null>(
    null,
  );

  useEffect(() => onDraft(draft), [draft, onDraft]);
  const change = (changes: Partial<RuleConfig>) =>
    setDraft((current) => ({ ...current, ...changes }));
  const appearance = (changes: Partial<RuleConfig["appearance"]>) =>
    setDraft((current) => ({
      ...current,
      appearance: { ...current.appearance, ...changes },
    }));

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

  async function save() {
    setSaving(true);
    setError("");
    try {
      await onSave(draft);
    } catch (failure) {
      setError(describe(failure));
    } finally {
      setSaving(false);
    }
  }

  async function sync() {
    if (!existing) return;
    setSyncing(true);
    setSynced(null);
    try {
      const result = await existing.onSync();
      setSynced(
        result.status === "done"
          ? { text: t.rules.synced(syncSummary(result, t)), ok: true }
          : {
              text: result.problem
                ? describe(new ProblemError(result.problem))
                : t.rules.status.failed,
              ok: false,
            },
      );
    } catch (failure) {
      setSynced({ text: describe(failure), ok: false });
    } finally {
      setSyncing(false);
    }
  }

  const example = preview?.find((event) => event.included);
  const sources = calendars.filter(
    (calendar) => !draft.destinations.includes(calendar.id),
  );
  const destinations = calendars.filter(
    (calendar) => calendar.writable && !draft.sources.includes(calendar.id),
  );
  const number = (value: string, min: number, max: number) =>
    Math.min(max, Math.max(min, Math.round(Number(value)) || min));

  return (
    <div className={ui.panel}>
      <PanelHeader
        title={
          existing
            ? ruleName(initial, calendars)
            : initial.name || t.home.newRule
        }
      />
      <Field label={t.rules.name} hint={t.rules.nameHint}>
        <Input
          value={draft.name}
          maxLength={100}
          onChange={(_, data) => change({ name: data.value })}
        />
      </Field>
      <div className={styles.pair}>
        <CalendarPicker
          label={t.rules.copyFrom}
          calendars={sources}
          value={draft.sources}
          onChange={(ids) => change({ sources: ids })}
        />
        <CalendarPicker
          label={t.rules.copyTo}
          calendars={destinations}
          value={draft.destinations}
          onChange={(ids) => change({ destinations: ids })}
        />
        <Field label={t.rules.syncEvery} hint={t.common.minutes}>
          <Input
            type="number"
            min={1}
            max={1440}
            value={String(draft.intervalMinutes)}
            onChange={(_, data) =>
              change({ intervalMinutes: number(data.value, 1, 1440) })
            }
          />
        </Field>
        <Field label={t.rules.daysAhead}>
          <Input
            type="number"
            min={1}
            max={365}
            value={String(draft.daysAhead)}
            onChange={(_, data) =>
              change({ daysAhead: number(data.value, 1, 365) })
            }
          />
        </Field>
      </div>
      <Switch
        label={t.rules.active}
        checked={draft.enabled}
        onChange={(_, data) => change({ enabled: data.checked })}
      />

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
        example={
          example && { title: example.title, calendar: example.calendar }
        }
      />

      <SectionTitle>{t.rules.details}</SectionTitle>
      <div className={styles.details}>
        <span className={ui.label}>{t.rules.showCopiesAs}</span>
        <Segmented
          label={t.rules.showCopiesAs}
          value={draft.appearance.showAs}
          options={[
            { value: "same", label: t.rules.likeOriginal },
            { value: "busy", label: t.filters.values.busy! },
            { value: "free", label: t.filters.values.free! },
          ]}
          onChange={(showAs) => appearance({ showAs })}
        />
        <span className={ui.hint}>
          {draft.appearance.showAs === "same"
            ? t.rules.showAsHintSame
            : t.rules.showAsHintAll(t.filters.values[draft.appearance.showAs]!)}
        </span>
      </div>
      <div className={styles.details}>
        <span className={ui.label}>{t.rules.color}</span>
        <SwatchPicker
          aria-label={t.rules.color}
          layout="row"
          shape="circular"
          className={styles.swatches}
          selectedValue={draft.appearance.color ?? DEFAULT_COLOR}
          onSelectionChange={(_, data) =>
            appearance({
              color:
                data.selectedValue === DEFAULT_COLOR
                  ? null
                  : data.selectedValue,
            })
          }
        >
          <ColorSwatch
            value={DEFAULT_COLOR}
            color="transparent"
            icon={<CalendarRegular />}
            aria-label={t.rules.calendarDefault}
            title={t.rules.calendarDefault}
          />
          {GOOGLE_COLORS.map((color, index) => (
            <ColorSwatch
              key={color}
              value={String(index + 1)}
              color={color}
              aria-label={t.rules.googleColors[index]}
              title={t.rules.googleColors[index]}
            />
          ))}
        </SwatchPicker>
      </div>
      {(
        [
          ["description", t.rules.copyDescription],
          ["location", t.rules.copyLocation],
          ["private", t.rules.markPrivate],
          ["reminders", t.rules.reminders],
        ] as const
      ).map(([key, label]) => (
        <Switch
          key={key}
          label={label}
          labelPosition="before"
          className={styles.switch}
          checked={draft.appearance[key]}
          onChange={(_, data) => appearance({ [key]: data.checked })}
        />
      ))}

      <ErrorBar>{error}</ErrorBar>
      <div className={ui.actions}>
        <Button
          appearance="primary"
          disabled={saving || incomplete(draft)}
          onClick={save}
        >
          {t.rules.save}
        </Button>
        {existing && (
          <Button icon={<ArrowSyncRegular />} disabled={syncing} onClick={sync}>
            {t.rules.syncNow}
          </Button>
        )}
      </div>
      <div role="status">
        {synced && (
          <MessageBar intent={synced.ok ? "success" : "warning"}>
            <MessageBarBody>{synced.text}</MessageBarBody>
          </MessageBar>
        )}
      </div>

      {existing && (
        <>
          <SectionTitle>{t.rules.copiedEvents}</SectionTitle>
          <CopiedEvents
            count={existing.copies}
            destinations={calendarNames(initial.destinations, calendars)}
            cleanup={existing.cleanup}
            onDeleteCopies={existing.onDeleteCopies}
            onDeleteRule={existing.onDeleteRule}
          />
        </>
      )}
    </div>
  );
}
