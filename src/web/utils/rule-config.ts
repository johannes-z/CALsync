/** Rules and feeds as the interface edits them. The server's schema has the final say. */
import { RE2JS } from "re2js";
import type {
  Condition,
  FeedConfig,
  Filter,
  RuleConfig,
} from "../../server/rule.ts";
import type { Texts } from "../lib/i18n.ts";

export type { Condition, FeedConfig, Filter, RuleConfig };
export type Field = Condition["field"];
type Kind = "text" | "choice" | "time" | "number" | "flag";

/** Every field a condition can test, in the order the menu shows them. */
export const CONDITION_FIELDS: Record<
  Field,
  { kind: Kind; group: keyof Texts["filters"]["groups"]; options?: string[] }
> = {
  title: { kind: "text", group: "text" },
  description: { kind: "text", group: "text" },
  location: { kind: "text", group: "text" },
  category: { kind: "text", group: "text" },
  organizer: { kind: "text", group: "people" },
  attendee: { kind: "text", group: "people" },
  weekday: {
    kind: "choice",
    group: "time",
    options: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  },
  startTime: { kind: "time", group: "time" },
  endTime: { kind: "time", group: "time" },
  duration: { kind: "number", group: "time" },
  showAs: {
    kind: "choice",
    group: "status",
    options: ["busy", "free", "tentative", "away"],
  },
  response: {
    kind: "choice",
    group: "status",
    options: ["accepted", "tentative", "declined", "none"],
  },
  visibility: {
    kind: "choice",
    group: "status",
    options: ["public", "private"],
  },
  allDay: { kind: "flag", group: "status" },
  recurring: { kind: "flag", group: "status" },
};

export const OPERATORS = {
  text: [
    "contains",
    "notContains",
    "equals",
    "notEquals",
    "startsWith",
    "endsWith",
    "regex",
    "notRegex",
  ],
  choice: ["in", "notIn"],
  time: ["before", "after"],
  number: ["longerThan", "shorterThan"],
  flag: [],
} as const;

export function defaultCondition(field: Field): Condition {
  switch (CONDITION_FIELDS[field].kind) {
    case "text":
      return { field, op: "contains", value: "" } as Condition;
    case "choice":
      return { field, op: "in", values: [] } as Condition;
    case "time":
      return { field, op: "before", value: "12:00" } as Condition;
    case "number":
      return { field: "duration", op: "longerThan", minutes: 60 };
    case "flag":
      return { field, value: true } as Condition;
  }
}

/** Checks a pattern with the same engine and options as the server. */
export function isValidRegex(pattern: string): boolean {
  try {
    RE2JS.compile(pattern, RE2JS.CASE_INSENSITIVE);
    return true;
  } catch {
    return false;
  }
}

const conditionComplete = (condition: Condition) => {
  if ("values" in condition) return condition.values.length > 0;
  if ("minutes" in condition)
    return Number.isInteger(condition.minutes) && condition.minutes >= 0;
  if (!("op" in condition)) return true;
  if (condition.op === "regex" || condition.op === "notRegex")
    return isValidRegex(condition.value);
  return condition.value.trim() !== "";
};

/** Whether something must still be filled in before the server would accept it. */
export function incomplete(config: RuleConfig | FeedConfig): boolean {
  return (
    // A rule needs no name. A feed does, as calendar apps show it.
    (!("destinations" in config) && !config.name.trim()) ||
    !config.appearance.title.trim() ||
    config.sources.length === 0 ||
    ("destinations" in config && config.destinations.length === 0) ||
    config.filters.some(
      (filter) =>
        filter.conditions.length === 0 ||
        !filter.conditions.every(conditionComplete),
    )
  );
}

export function newRule(timeZone: string): RuleConfig {
  return {
    name: "",
    enabled: true,
    sources: [],
    destinations: [],
    intervalMinutes: 5,
    daysAhead: 90,
    timeZone,
    // Declined and free events rarely block time. Visible, so that it can be changed.
    filters: [
      {
        action: "exclude",
        match: "any",
        conditions: [
          { field: "response", op: "in", values: ["declined"] },
          { field: "showAs", op: "in", values: ["free"] },
        ],
      },
    ],
    otherwise: "include",
    appearance: {
      title: "{event_name}",
      description: false,
      location: false,
      color: null,
      showAs: "same",
      private: true,
      reminders: false,
    },
  };
}

export function newFeed(timeZone: string): FeedConfig {
  return {
    name: "",
    sources: [],
    timeZone,
    filters: [],
    otherwise: "include",
    appearance: { title: "{event_name}", description: false, location: false },
  };
}

export function describeCondition(condition: Condition, t: Texts): string {
  const label = t.filters.fields[condition.field];
  if (!("op" in condition))
    return `${label}: ${condition.value ? t.common.yes : t.common.no}`;
  const op = t.filters.ops[condition.op];
  if ("values" in condition)
    return `${label} ${op} ${condition.values.map((value) => t.filters.values[value] ?? value).join(", ") || t.filters.nothingYet}`;
  if ("minutes" in condition)
    return `${label} ${op} ${condition.minutes} ${t.common.minutes}`;
  return `${label} ${op} ${condition.value || t.filters.nothingYet}`;
}

export function describeFilter(filter: Filter, t: Texts): string {
  if (filter.conditions.length === 0) return t.rules.noConditions;
  return filter.conditions
    .map((condition) => describeCondition(condition, t))
    .join(` ${filter.match === "all" ? t.common.and : t.common.or} `);
}

/** How many events each filter decided. */
export function filterCounts(
  decisions: { filter: number | null }[],
  filters: number,
): number[] {
  const counts = Array.from({ length: filters }, () => 0);
  for (const { filter } of decisions)
    if (filter !== null && filter < filters) counts[filter]! += 1;
  return counts;
}

export function moveFilter(filters: Filter[], index: number): Filter[] {
  if (index <= 0) return filters;
  const next = [...filters];
  next.splice(index - 1, 0, ...next.splice(index, 1));
  return next;
}

export function duplicateFilter(filters: Filter[], index: number): Filter[] {
  const next = [...filters];
  next.splice(index + 1, 0, structuredClone(filters[index]!));
  return next;
}

/** Fills in the placeholders of an event name, as the server does. */
export const fillTemplate = (
  template: string,
  title: string,
  calendar: string,
) =>
  template.replace(/\{(event_name|calendar_name)\}/g, (_, name) =>
    name === "event_name" ? title : calendar,
  );

/** A version of a draft the server can preview, or null while it lacks calendars or has unfinished filters. */
export function previewable<T extends RuleConfig | FeedConfig>(
  draft: T,
  writable: string[],
): T | null {
  if (draft.sources.length === 0) return null;
  if (
    draft.filters.some(
      (filter) =>
        filter.conditions.length === 0 ||
        !filter.conditions.every(conditionComplete),
    )
  )
    return null;
  const preview = {
    ...draft,
    name: draft.name.trim() || "Preview",
    appearance: {
      ...draft.appearance,
      title: draft.appearance.title.trim() || "{event_name}",
    },
  };
  if (!("destinations" in preview) || preview.destinations.length > 0)
    return preview;
  // Where copies go does not change which events are copied.
  const standIn = writable.find((id) => !draft.sources.includes(id));
  return standIn ? { ...preview, destinations: [standIn] } : null;
}
