import { makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { useLanguage, useSettings, useText } from "../../../hooks/context.ts";
import {
  addDays,
  allDayOn,
  daySegments,
  startOfDay,
  visibleRange,
} from "../../../utils/dates.ts";
import { EventChip } from "./event-chip.tsx";
import { WIDE } from "../../../components/ui-styles.ts";
import type { ShownEvent } from "../utils/shown.ts";

const HOUR = 54;
const FIRST_HOUR_SHOWN = 7;

// Defined once, so React calls it only when the element mounts.
const scrollToFirstHour = (hours: HTMLDivElement | null) => {
  if (hours) hours.scrollTop = FIRST_HOUR_SHOWN * HOUR;
};

const useStyles = makeStyles({
  scroller: {
    overflowX: "auto",
    [WIDE]: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" },
  },
  inner: {
    minWidth: "640px",
    [WIDE]: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" },
  },
  row: {
    display: "grid",
    gridTemplateColumns: "52px repeat(7, minmax(0, 1fr))",
  },
  // Leaves room for the hour grid's scrollbar, so that the days line up with their columns.
  gutter: { overflowY: "hidden", scrollbarGutter: "stable" },
  head: { textAlign: "center", padding: `${tokens.spacingVerticalXS} 0` },
  weekday: { color: tokens.colorNeutralForeground3 },
  date: {
    display: "inline-block",
    minWidth: "28px",
    lineHeight: tokens.lineHeightBase500,
    borderRadius: tokens.borderRadiusCircular,
    fontWeight: tokens.fontWeightSemibold,
  },
  pastDate: { color: tokens.colorNeutralForeground4 },
  today: {
    backgroundColor: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
  },
  pastDay: { backgroundColor: tokens.colorNeutralBackground3 },
  allDay: {
    minHeight: "34px",
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  allDayCell: {
    padding: `${tokens.spacingVerticalXXS} 3px`,
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXXS,
  },
  hours: {
    height: "max(420px, calc(100vh - 230px))",
    [WIDE]: { height: "auto", flex: 1, minHeight: 0 },
    overflowY: "auto",
    scrollbarGutter: "stable",
  },
  label: {
    height: `${HOUR}px`,
    boxSizing: "border-box",
    padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalS} 0 0`,
    textAlign: "right",
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    color: tokens.colorNeutralForeground3,
  },
  day: {
    position: "relative",
    height: `${HOUR * 24}px`,
    borderLeft: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    backgroundImage: `repeating-linear-gradient(${tokens.colorTransparentBackground} 0 ${HOUR - 1}px, ${tokens.colorNeutralStroke3} ${HOUR - 1}px ${HOUR}px)`,
  },
  now: {
    position: "absolute",
    left: 0,
    right: 0,
    height: tokens.strokeWidthThick,
    backgroundColor: tokens.colorPaletteDarkOrangeBorder2,
    zIndex: 1,
    pointerEvents: "none",
  },
});

export function WeekView({
  anchor,
  now,
  events,
  onSelect,
}: {
  anchor: Date;
  now: Date;
  events: ShownEvent[];
  onSelect: (id: string) => void;
}) {
  const styles = useStyles();
  const t = useText();
  const language = useLanguage();
  const { weekStart } = useSettings().settings;
  const { from } = visibleRange("week", anchor, weekStart);
  const days = [0, 1, 2, 3, 4, 5, 6].map((offset) => addDays(from, offset));
  const today = startOfDay(now).getTime();
  const locale = language === "de" ? "de-AT" : "en-GB";

  return (
    <div className={styles.scroller}>
      <div className={styles.inner}>
        <div className={mergeClasses(styles.row, styles.gutter)}>
          <span />
          {days.map((day) => {
            const past = day.getTime() < today;
            return (
              <div
                key={day.getTime()}
                data-day-head
                className={mergeClasses(styles.head, past && styles.pastDay)}
              >
                <div className={styles.weekday}>
                  {day.toLocaleDateString(locale, { weekday: "short" })}
                </div>
                <div
                  className={mergeClasses(
                    styles.date,
                    past && styles.pastDate,
                    day.getTime() === today && styles.today,
                  )}
                >
                  {day.getDate()}
                </div>
              </div>
            );
          })}
        </div>
        <div className={mergeClasses(styles.row, styles.gutter, styles.allDay)}>
          <span className={styles.label} style={{ height: "auto" }}>
            {events.some((event) => event.allDay) ? t.calendar.allDay : ""}
          </span>
          {days.map((day) => (
            <div
              key={day.getTime()}
              className={mergeClasses(
                styles.allDayCell,
                day.getTime() < today && styles.pastDay,
              )}
            >
              {allDayOn(events, day).map((event) => (
                <EventChip
                  key={event.id}
                  event={event}
                  now={now}
                  onSelect={onSelect}
                />
              ))}
            </div>
          ))}
        </div>
        <div className={styles.hours} ref={scrollToFirstHour}>
          <div className={styles.row}>
            <div>
              {Array.from({ length: 24 }, (_, hour) => (
                <div key={hour} className={styles.label}>
                  {hour === 0 ? "" : `${hour}:00`}
                </div>
              ))}
            </div>
            {days.map((day) => (
              <div
                key={day.getTime()}
                data-day-column
                className={mergeClasses(
                  styles.day,
                  day.getTime() < today && styles.pastDay,
                )}
              >
                {daySegments(events, day).map(
                  ({ event, top, bottom, column, columns }) => (
                    <EventChip
                      key={event.id}
                      event={event}
                      now={now}
                      onSelect={onSelect}
                      block
                      style={{
                        top: (top / 60) * HOUR,
                        height: Math.max(18, ((bottom - top) / 60) * HOUR - 3),
                        left: `calc(${(column / columns) * 100}% + 3px)`,
                        width: `calc(${100 / columns}% - 6px)`,
                      }}
                    />
                  ),
                )}
                {day.getTime() === today && (
                  <div
                    role="img"
                    aria-label={t.calendar.now}
                    className={styles.now}
                    style={{
                      top:
                        ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR,
                    }}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
