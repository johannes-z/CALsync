import type { Calendar } from "./accounts.ts";
import type { CalendarEvent, EventCopy } from "./event.ts";
import {
  compileRegex,
  type Condition,
  type FeedConfig,
  type RuleConfig,
  type TextCondition,
} from "./rule.ts";

type Test = (event: CalendarEvent) => boolean;

export interface Decision {
  included: boolean;
  /** Index of the deciding filter, or null if none matched. */
  filter: number | null;
}

const MINUTE = 60_000;

/** Prepares a rule's filters once, so that regular expressions are not recompiled for every event. */
export function compileFilters(
  config: Pick<FeedConfig, "timeZone" | "filters" | "otherwise">,
): (event: CalendarEvent) => Decision {
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: config.timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const filters = config.filters.map(({ action, match, conditions }) => {
    const tests = conditions.map((condition) =>
      compileCondition(condition, local),
    );
    return {
      included: action === "include",
      matches: (event: CalendarEvent) =>
        match === "all"
          ? tests.every((test) => test(event))
          : tests.some((test) => test(event)),
    };
  });
  return (event) => {
    const index = filters.findIndex((filter) => filter.matches(event));
    const filter = filters[index];
    return filter
      ? { included: filter.included, filter: index }
      : { included: config.otherwise === "include", filter: null };
  };
}

function compileCondition(
  condition: Condition,
  local: Intl.DateTimeFormat,
): Test {
  switch (condition.field) {
    case "allDay":
    case "recurring":
      return (event) => event[condition.field] === condition.value;
    case "duration":
      return (event) => {
        const minutes =
          (Date.parse(event.end) - Date.parse(event.start)) / MINUTE;
        return condition.op === "shorterThan"
          ? minutes < condition.minutes
          : minutes > condition.minutes;
      };
    case "startTime":
    case "endTime":
      return (event) => {
        // An all-day event has no time of day, so neither "before" nor "after" applies.
        if (event.allDay) return false;
        const date = new Date(
          condition.field === "startTime" ? event.start : event.end,
        );
        const time =
          localPart(local, date, "hour") +
          ":" +
          localPart(local, date, "minute");
        return condition.op === "before"
          ? time < condition.value
          : time > condition.value;
      };
    case "weekday":
    case "showAs":
    case "visibility":
    case "response":
      return (event) => {
        const value =
          condition.field === "weekday"
            ? weekday(event, local)
            : event[condition.field];
        return condition.values.includes(value) === (condition.op === "in");
      };
    default:
      return compileText(condition);
  }
}

function compileText({ field, op, value }: TextCondition): Test {
  const wanted = value.toLowerCase();
  const test = ((): ((text: string) => boolean) => {
    switch (op) {
      case "equals":
      case "notEquals":
        return (text) => text.toLowerCase() === wanted;
      case "contains":
      case "notContains":
        return (text) => text.toLowerCase().includes(wanted);
      case "startsWith":
        return (text) => text.toLowerCase().startsWith(wanted);
      case "endsWith":
        return (text) => text.toLowerCase().endsWith(wanted);
      case "regex":
      case "notRegex": {
        const regex = compileRegex(value);
        return (text) => regex.matcher(text).find();
      }
    }
  })();
  // A negated condition means that none of the values match, also for attendees and categories.
  const expected = !op.startsWith("not");
  return (event) => {
    const values =
      field === "attendee"
        ? event.attendees
        : field === "category"
          ? event.categories
          : [event[field]];
    return values.some(test) === expected;
  };
}

function weekday(event: CalendarEvent, local: Intl.DateTimeFormat): string {
  // A date-only start is a calendar date and must not be shifted into the rule's time zone.
  return event.allDay
    ? new Date(event.start).toLocaleDateString("en-GB", {
        weekday: "short",
        timeZone: "UTC",
      })
    : localPart(local, new Date(event.start), "weekday");
}

function localPart(
  format: Intl.DateTimeFormat,
  date: Date,
  type: "weekday" | "hour" | "minute",
) {
  return (
    format.formatToParts(date).find((part) => part.type === type)?.value ?? ""
  );
}

export function copyTitle(
  event: CalendarEvent,
  calendar: Pick<Calendar, "name" | "email">,
  template: string,
): string {
  const names: Record<string, string> = {
    event_name: event.title,
    calendar_name: calendar.name,
    email: calendar.email,
  };
  return template.replace(
    /\{(event_name|calendar_name|email)\}/g,
    (_, name) => names[name] ?? "",
  );
}

export function toCopy(
  event: CalendarEvent,
  calendar: Pick<Calendar, "name" | "email">,
  { appearance }: RuleConfig,
): EventCopy {
  return {
    title: copyTitle(event, calendar, appearance.title),
    description: appearance.description ? event.description : "",
    location: appearance.location ? event.location : "",
    start: event.start,
    end: event.end,
    allDay: event.allDay,
    color: appearance.color,
    free:
      appearance.showAs === "same"
        ? event.showAs === "free"
        : appearance.showAs === "free",
    private: appearance.private,
    reminders: appearance.reminders,
  };
}
