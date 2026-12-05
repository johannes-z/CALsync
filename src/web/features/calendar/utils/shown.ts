import type { PreviewEvent, ViewEvent } from "../../../lib/api.ts";
import type { Texts } from "../../../lib/i18n.ts";
import type { Timed } from "../../../utils/dates.ts";

export interface ShownEvent extends Timed {
  id: string;
  title: string;
  calendarId: string;
  /** The calendar's color, as `#rrggbb`. */
  color: string;
  /** A line under the title, such as why a preview leaves it out. */
  note?: string;
  /** Drawn as an outline, for events a preview leaves out. */
  excluded?: boolean;
  /** Drawn with a brand outline, for events a preview copies. */
  copied?: boolean;
}

export function fromView(
  events: ViewEvent[],
  colorOf: (calendarId: string) => string,
): ShownEvent[] {
  return events.map((event) => ({
    id: event.id,
    title: event.title,
    start: event.start,
    end: event.end,
    allDay: event.allDay,
    calendarId: event.calendarId,
    color: colorOf(event.calendarId),
  }));
}

export function fromPreview(
  events: PreviewEvent[],
  colorOf: (calendarName: string) => string,
  t: Texts,
): ShownEvent[] {
  return events.map((event, index) => ({
    id: `preview-${index}`,
    title: event.included ? event.copyTitle : event.title,
    start: event.start,
    end: event.end,
    allDay: event.allDay,
    calendarId: event.calendar,
    color: colorOf(event.calendar),
    excluded: !event.included,
    copied: event.included,
    note: event.included
      ? undefined
      : event.filter === null
        ? t.calendar.notCopiedRest
        : t.calendar.notCopiedFilter(event.filter + 1),
  }));
}

const pad = (n: number) => String(n).padStart(2, "0");
export const clock = (date: Date) =>
  `${date.getHours()}:${pad(date.getMinutes())}`;
