import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import type { Rule, ViewEvent } from "../../../lib/api.ts";
import { useLanguage, useText } from "../../../hooks/context.ts";
import { ruleName } from "../../../utils/format.ts";
import type { CalendarOption } from "../../../components/calendar-list.tsx";
import { clock, type ShownEvent } from "../utils/shown.ts";

const useStyles = makeStyles({
  body: { display: "flex", flexDirection: "column", gap: "8px" },
  muted: { color: tokens.colorNeutralForeground3 },
  list: { margin: 0, paddingLeft: "20px" },
});

/** An event's time and calendar, and what each rule does with it. */
export function EventDetails({
  event,
  source,
  calendar,
  rules,
  calendars,
  onClose,
}: {
  event: ShownEvent | null;
  /** The event as read from its calendar. Missing for previews. */
  source?: ViewEvent;
  calendar: string;
  rules: Rule[];
  calendars: CalendarOption[];
  onClose: () => void;
}) {
  const styles = useStyles();
  const t = useText();
  const locale = useLanguage() === "de" ? "de-AT" : "en-GB";
  if (!event) return null;
  const start = new Date(event.allDay ? `${event.start}T00:00` : event.start);
  const date = start.toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const time = event.allDay
    ? t.calendar.allDay
    : t.calendar.timeRange(clock(start), clock(new Date(event.end)));
  const nameOf = (id: string) => {
    const rule = rules.find((item) => item.id === id);
    return rule ? ruleName(rule.config, calendars) : "?";
  };
  return (
    <Dialog open onOpenChange={(_, data) => !data.open && onClose()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{event.title}</DialogTitle>
          <DialogContent className={styles.body}>
            <span>
              {date}, {time}
            </span>
            <span className={styles.muted}>
              {t.calendar.calendarOf(calendar)}
            </span>
            {event.note && <span>{event.note}</span>}
            {source &&
              (source.rules.length === 0 ? (
                <span className={styles.muted}>{t.calendar.noRuleUses}</span>
              ) : (
                <ul className={styles.list}>
                  {source.rules.map((decision) => (
                    <li key={decision.ruleId}>
                      {decision.included
                        ? t.calendar.copiedBy(nameOf(decision.ruleId))
                        : decision.filter === null
                          ? t.calendar.leftOutRest(nameOf(decision.ruleId))
                          : t.calendar.leftOutBy(
                              nameOf(decision.ruleId),
                              decision.filter + 1,
                            )}
                    </li>
                  ))}
                </ul>
              ))}
          </DialogContent>
          <DialogActions>
            <Button appearance="primary" onClick={onClose}>
              {t.common.close}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
