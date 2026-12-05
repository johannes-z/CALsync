import {
  Button,
  makeStyles,
  mergeClasses,
  tokens,
} from "@fluentui/react-components";
import { ChevronLeftRegular, ChevronRightRegular } from "@fluentui/react-icons";
import { useLanguage, useSettings, useText } from "../../../hooks/context.ts";
import { moveAnchor, rangeTitle, type View } from "../../../utils/dates.ts";

const useStyles = makeStyles({
  bar: {
    display: "flex",
    flexWrap: "wrap",
    gap: "12px",
    alignItems: "center",
    padding: "14px 18px",
  },
  title: {
    flex: "1 1 200px",
    fontSize: "18px",
    lineHeight: "24px",
    fontWeight: tokens.fontWeightSemibold,
  },
  summary: { color: tokens.colorNeutralForeground3 },
  // As in the plan's calendar board.
  tabs: {
    display: "flex",
    padding: "3px",
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusXLarge,
  },
  tab: {
    padding: "7px 14px",
    border: 0,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: "transparent",
    color: "var(--cs-fg)",
    font: "inherit",
    cursor: "pointer",
    ":hover": { backgroundColor: "var(--cs-hover)" },
    ":focus-visible": {
      outline: `2px solid ${tokens.colorStrokeFocus2}`,
      outlineOffset: "-2px",
    },
  },
  selected: {
    backgroundColor: tokens.colorNeutralStroke2,
    fontWeight: tokens.fontWeightSemibold,
    ":hover": { backgroundColor: tokens.colorNeutralStroke2 },
  },
  nav: { display: "flex", alignItems: "center", gap: "4px" },
});

export function CalendarToolbar({
  view,
  anchor,
  now,
  onView,
  onAnchor,
  summary,
}: {
  view: View;
  anchor: Date;
  now: Date;
  onView: (view: View) => void;
  onAnchor: (anchor: Date) => void;
  /** Shown in place of the week and month switch, while a panel previews its events. */
  summary?: string;
}) {
  const styles = useStyles();
  const t = useText();
  const language = useLanguage();
  const { weekStart } = useSettings().settings;
  return (
    <div className={styles.bar}>
      <strong className={styles.title} aria-live="polite">
        {rangeTitle(view, anchor, language, weekStart)}
      </strong>
      {summary ? (
        <span className={styles.summary}>{summary}</span>
      ) : (
        <div role="tablist" className={styles.tabs}>
          {(["week", "month"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={view === value}
              tabIndex={view === value ? 0 : -1}
              className={mergeClasses(
                styles.tab,
                view === value && styles.selected,
              )}
              onClick={() => onView(value)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
                  return;
                const next = view === "week" ? "month" : "week";
                onView(next);
                (
                  event.currentTarget.parentElement?.querySelector(
                    `[data-view="${next}"]`,
                  ) as HTMLElement | null
                )?.focus();
              }}
              data-view={value}
            >
              {value === "week" ? t.calendar.week : t.calendar.month}
            </button>
          ))}
        </div>
      )}
      <div className={styles.nav}>
        <Button onClick={() => onAnchor(now)}>{t.calendar.today}</Button>
        <Button
          appearance="subtle"
          icon={<ChevronLeftRegular />}
          aria-label={t.calendar.previous}
          onClick={() => onAnchor(moveAnchor(view, anchor, -1))}
        />
        <Button
          appearance="subtle"
          icon={<ChevronRightRegular />}
          aria-label={t.calendar.next}
          onClick={() => onAnchor(moveAnchor(view, anchor, 1))}
        />
      </div>
    </div>
  );
}
