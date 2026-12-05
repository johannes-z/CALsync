import { makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { useLanguage, useSettings, useText } from "../../../hooks/context.ts";
import { eventsOn, monthWeeks, startOfDay } from "../../../utils/dates.ts";
import { EventChip } from "./event-chip.tsx";
import type { ShownEvent } from "../utils/shown.ts";

const SHOWN_PER_DAY = 3;

const useStyles = makeStyles({
  scroller: { overflowX: "auto" },
  grid: { minWidth: "640px" },
  row: {
    display: "grid",
    gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
  },
  weekday: {
    padding: "6px 8px",
    color: tokens.colorNeutralForeground3,
    textAlign: "start",
    fontWeight: tokens.fontWeightRegular,
  },
  cell: {
    minHeight: "118px",
    padding: "4px",
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    minWidth: 0,
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
    borderLeft: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  pastDay: { backgroundColor: tokens.colorNeutralBackground3 },
  otherMonth: { color: tokens.colorNeutralForeground4 },
  date: {
    alignSelf: "flex-start",
    minWidth: "26px",
    lineHeight: "26px",
    borderRadius: tokens.borderRadiusCircular,
    textAlign: "center",
    fontWeight: tokens.fontWeightSemibold,
  },
  today: {
    backgroundColor: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
  },
  more: {
    alignSelf: "flex-start",
    minHeight: "24px",
    padding: "0 4px",
    border: 0,
    borderRadius: tokens.borderRadiusMedium,
    background: "none",
    color: tokens.colorBrandForeground1,
    font: "inherit",
    fontSize: "13px",
    cursor: "pointer",
    ":hover": {
      textDecorationLine: "underline",
      color: tokens.colorBrandForeground2,
    },
    ":focus-visible": {
      outline: `2px solid ${tokens.colorStrokeFocus2}`,
      outlineOffset: "2px",
    },
  },
});

export function MonthView({
  anchor,
  now,
  events,
  onSelect,
  onMore,
}: {
  anchor: Date;
  now: Date;
  events: ShownEvent[];
  onSelect: (id: string) => void;
  /** Shows the week of a day with more events than fit. */
  onMore?: (day: Date) => void;
}) {
  const styles = useStyles();
  const t = useText();
  const locale = useLanguage() === "de" ? "de-AT" : "en-GB";
  const weeks = monthWeeks(anchor, useSettings().settings.weekStart);
  const today = startOfDay(now).getTime();
  return (
    <div className={styles.scroller}>
      <div role="grid" className={styles.grid} aria-readonly>
        <div role="row" className={styles.row}>
          {weeks[0]!.map((day) => (
            <div
              role="columnheader"
              key={day.getDay()}
              className={styles.weekday}
            >
              {day.toLocaleDateString(locale, { weekday: "short" })}
            </div>
          ))}
        </div>
        {weeks.map((week) => (
          <div role="row" key={week[0]!.getTime()} className={styles.row}>
            {week.map((day) => {
              const all = eventsOn(events, day);
              const hidden = all.length - SHOWN_PER_DAY;
              const shown = all.slice(0, SHOWN_PER_DAY);
              return (
                <div
                  role="gridcell"
                  key={day.getTime()}
                  className={mergeClasses(
                    styles.cell,
                    day.getTime() < today && styles.pastDay,
                    day.getMonth() !== anchor.getMonth() && styles.otherMonth,
                  )}
                >
                  <span
                    className={mergeClasses(
                      styles.date,
                      day.getTime() === today && styles.today,
                    )}
                  >
                    {day.getDate()}
                  </span>
                  {shown.map((event) => (
                    <EventChip
                      key={event.id}
                      event={event}
                      now={now}
                      onSelect={onSelect}
                      showTime
                    />
                  ))}
                  {hidden > 0 && (
                    <button
                      type="button"
                      className={styles.more}
                      onClick={() => onMore?.(day)}
                    >
                      {t.calendar.more(hidden)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
