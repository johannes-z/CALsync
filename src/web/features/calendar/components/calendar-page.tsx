import {
  makeStyles,
  MessageBar,
  MessageBarBody,
  tokens,
} from "@fluentui/react-components";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { ProblemError } from "../../../lib/api.ts";
import { CalendarToolbar } from "./calendar-toolbar.tsx";
import {
  CalendarContext,
  calendarOptions,
  type Preview,
} from "../../../stores/calendars.ts";
import { useNow } from "../../../hooks/use-now.ts";
import { GOOGLE_COLORS } from "../../../utils/colors.ts";
import { type View, visibleRange } from "../../../utils/dates.ts";
import { EventDetails } from "./event-details.tsx";
import { MonthView } from "./month-view.tsx";
import { fromPreview, fromView } from "../utils/shown.ts";
import { WeekView } from "./week-view.tsx";
import { WIDE } from "../../../components/ui-styles.ts";
import {
  useApi,
  useDescribe,
  useSettings,
  useText,
} from "../../../hooks/context.ts";

const useStyles = makeStyles({
  page: {
    minHeight: "100vh",
    boxSizing: "border-box",
    padding: tokens.spacingHorizontalL,
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.spacingHorizontalL,
    alignItems: "flex-start",
    backgroundColor: tokens.colorNeutralBackground2,
    color: tokens.colorNeutralForeground1,
    // One screen, which the panel and the calendar each scroll on their own.
    [WIDE]: {
      height: "100vh",
      flexWrap: "nowrap",
      alignItems: "stretch",
      overflow: "hidden",
    },
  },
  aside: {
    flex: "1 1 376px",
    minWidth: 0,
    maxWidth: "100%",
    [WIDE]: {
      overflowY: "auto",
      // Otherwise positioned controls, such as Fluent's hidden inputs, escape its scrolling.
      position: "relative",
      // Room for what reaches past the panel's edge, such as the back button and focus outlines.
      margin: `0 0 0 calc(-1 * ${tokens.spacingHorizontalM})`,
      padding: `0 ${tokens.spacingHorizontalXS} 0 ${tokens.spacingHorizontalM}`,
    },
  },
  main: {
    flex: "999 1 640px",
    minWidth: 0,
    maxWidth: "100%",
    [WIDE]: { display: "flex", flexDirection: "column" },
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    overflow: "hidden",
  },
  problems: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalS,
    padding: `0 18px ${tokens.spacingVerticalM}`,
  },
});

const HIDDEN_KEY = "hiddenCalendars";
function useHidden() {
  const [hidden, setHidden] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]");
    } catch {
      return [];
    }
  });
  const toggle = (id: string) =>
    setHidden((ids) => {
      const next = ids.includes(id)
        ? ids.filter((x) => x !== id)
        : [...ids, id];
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
      return next;
    });
  return [hidden, toggle] as const;
}

/** Keeps the calendar in place while the side panel changes. */
export function CalendarPage({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const api = useApi();
  const t = useText();
  const describe = useDescribe();
  const now = useNow();
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(now);
  const [hidden, toggle] = useHidden();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const { weekStart } = useSettings().settings;
  const { from, to } = visibleRange(view, anchor, weekStart);

  const accounts = useQuery({
    queryKey: ["accounts"],
    queryFn: () => api.accounts(),
  });
  const rules = useQuery({ queryKey: ["rules"], queryFn: () => api.rules() });
  const events = useQuery({
    queryKey: ["events", from.getTime(), to.getTime()],
    queryFn: () => api.events(from, to),
    placeholderData: keepPreviousData,
    refetchInterval: 5 * 60_000,
  });
  const calendars = calendarOptions(accounts.data ?? []);
  const colorOf = (id: string) =>
    calendars.find((calendar) => calendar.id === id)?.color ?? GOOGLE_COLORS[0];
  const colorByName = (name: string) =>
    calendars.find((calendar) => calendar.name === name)?.color ??
    GOOGLE_COLORS[0];

  const inRange = (event: { start: string; end: string; allDay: boolean }) => {
    const start = event.allDay
      ? new Date(`${event.start}T00:00`)
      : new Date(event.start);
    const end = event.allDay
      ? new Date(`${event.end}T00:00`)
      : new Date(event.end);
    return start < to && end > from;
  };
  const shown = preview
    ? fromPreview(preview.events, colorByName, t)
    : fromView(events.data?.events ?? [], colorOf).filter(
        (event) => !hidden.includes(event.calendarId),
      );
  const visiblePreview = preview?.events.filter(inRange) ?? [];
  const summary = !preview
    ? undefined
    : preview.kind === "rule"
      ? t.calendar.preview(
          visiblePreview.filter((event) => event.included).length,
          visiblePreview.length,
        )
      : t.calendar.feedSummary(
          visiblePreview.filter((event) => event.included).length,
        );
  const chosen = shown.find((event) => event.id === selected) ?? null;
  const source = events.data?.events.find((event) => event.id === selected);
  const calendarName = source
    ? (calendars.find((calendar) => calendar.id === source.calendarId)?.name ??
      "")
    : (chosen?.calendarId ?? "");

  return (
    <CalendarContext.Provider value={{ calendars, hidden, toggle, setPreview }}>
      <div className={styles.page}>
        <aside className={styles.aside} aria-label={t.common.app}>
          {children}
        </aside>
        <main className={styles.main}>
          <CalendarToolbar
            view={view}
            anchor={anchor}
            now={now}
            onView={setView}
            onAnchor={setAnchor}
            summary={summary}
          />
          {!preview && events.data?.problems.length ? (
            <div className={styles.problems}>
              {events.data.problems.map(({ calendarId, problem }) => (
                <MessageBar key={calendarId} intent="warning">
                  <MessageBarBody>
                    {t.calendar.unreadable(
                      calendars.find((calendar) => calendar.id === calendarId)
                        ?.name ?? "",
                      describe(new ProblemError(problem)),
                    )}
                  </MessageBarBody>
                </MessageBar>
              ))}
            </div>
          ) : null}
          {view === "week" ? (
            <WeekView
              anchor={anchor}
              now={now}
              events={shown}
              onSelect={setSelected}
            />
          ) : (
            <MonthView
              anchor={anchor}
              now={now}
              events={shown}
              onSelect={setSelected}
              onMore={(day) => {
                setAnchor(day);
                setView("week");
              }}
            />
          )}
          <EventDetails
            event={chosen}
            source={source}
            calendar={calendarName}
            rules={rules.data ?? []}
            calendars={calendars}
            onClose={() => setSelected(null)}
          />
        </main>
      </div>
    </CalendarContext.Provider>
  );
}
