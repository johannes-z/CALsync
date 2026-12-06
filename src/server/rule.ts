import type { TLiteral, TUnion } from "@sinclair/typebox";
import { t, type Static } from "elysia";
import type { Problem } from "../problems.ts";
import { compileRegex } from "../regex.ts";

/** One schema member per value, so that clients such as Eden see each literal. */
const literals = <const T extends string[]>(...values: T) =>
  t.Union(values.map((value) => t.Literal(value))) as unknown as TUnion<{
    [K in keyof T]: TLiteral<T[K]>;
  }>;

const TextCondition = t.Object({
  field: literals(
    "title",
    "description",
    "location",
    "organizer",
    "attendee",
    "category",
  ),
  op: literals(
    "equals",
    "notEquals",
    "contains",
    "notContains",
    "startsWith",
    "endsWith",
    "regex",
    "notRegex",
  ),
  value: t.String({ minLength: 1, maxLength: 500 }),
});
const ChoiceCondition = t.Object({
  field: literals("weekday", "showAs", "visibility", "response"),
  op: literals("in", "notIn"),
  values: t.Array(t.String({ maxLength: 20 }), { minItems: 1, maxItems: 7 }),
});
const TimeCondition = t.Object({
  field: literals("startTime", "endTime"),
  op: literals("before", "after"),
  value: t.String({ pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" }),
});
const DurationCondition = t.Object({
  field: t.Literal("duration"),
  op: literals("shorterThan", "longerThan"),
  minutes: t.Integer({ minimum: 0 }),
});
const FlagCondition = t.Object({
  field: literals("allDay", "recurring"),
  value: t.Boolean(),
});

export const Filter = t.Object({
  action: literals("include", "exclude"),
  match: literals("all", "any"),
  conditions: t.Array(
    t.Union([
      TextCondition,
      ChoiceCondition,
      TimeCondition,
      DurationCondition,
      FlagCondition,
    ]),
    { minItems: 1, maxItems: 20 },
  ),
});

const selection = {
  sources: t.Array(t.String(), {
    minItems: 1,
    maxItems: 20,
    uniqueItems: true,
  }),
  /** Used for weekday and time-of-day filters. */
  timeZone: t.String({ maxLength: 64 }),
  /** Checked in order. The first match decides. */
  filters: t.Array(Filter, { maxItems: 50 }),
  otherwise: literals("include", "exclude"),
};

const texts = {
  /** May contain {event_name}, {calendar_name} and {email}. */
  title: t.String({ minLength: 1, maxLength: 200 }),
  description: t.Boolean(),
  location: t.Boolean(),
};

export const FeedConfig = t.Object({
  /** Calendar apps show it as the calendar's name. */
  name: t.String({ minLength: 1, maxLength: 100 }),
  ...selection,
  appearance: t.Object(texts),
});

export const RuleConfig = t.Object({
  /** Optional. Without one, a rule is called by its calendars. */
  name: t.String({ maxLength: 100 }),
  ...selection,
  enabled: t.Boolean(),
  destinations: t.Array(t.String(), {
    minItems: 1,
    maxItems: 20,
    uniqueItems: true,
  }),
  intervalMinutes: t.Integer({ minimum: 1, maximum: 1440 }),
  daysAhead: t.Integer({ minimum: 1, maximum: 365 }),
  appearance: t.Object({
    ...texts,
    /** Google event color ID, or null for the calendar's color. */
    color: t.Nullable(t.String({ pattern: "^([1-9]|1[01])$" })),
    showAs: literals("same", "busy", "free"),
    private: t.Boolean(),
    reminders: t.Boolean(),
  }),
});

/** Copies still to be deleted: those of removed calendars, all, or all and then the rule itself. */
export const Cleanup = literals("removed", "copies", "rule");

export type RuleConfig = Static<typeof RuleConfig>;
export type Cleanup = Static<typeof Cleanup>;
export type FeedConfig = Static<typeof FeedConfig>;
export type Filter = Static<typeof Filter>;
export type Condition = Filter["conditions"][number];
export type TextCondition = Static<typeof TextCondition>;

/** Every calendar a rule or feed reads or writes. */
export const calendarsUsedBy = (config: FeedConfig | RuleConfig) => [
  ...config.sources,
  ...("destinations" in config ? config.destinations : []),
];

/** Finds problems the schema cannot express. */
export function configProblem(config: FeedConfig | RuleConfig): Problem | null {
  try {
    new Intl.DateTimeFormat("en", { timeZone: config.timeZone });
  } catch {
    return { code: "timeZone", params: { zone: config.timeZone } };
  }
  if (
    "destinations" in config &&
    config.sources.some((id) => config.destinations.includes(id))
  ) {
    return { code: "sameCalendar", params: {} };
  }
  for (const [index, filter] of config.filters.entries()) {
    for (const condition of filter.conditions) {
      if (
        !("op" in condition) ||
        (condition.op !== "regex" && condition.op !== "notRegex")
      )
        continue;
      try {
        compileRegex(condition.value);
      } catch {
        return {
          code: "badRegex",
          params: { filter: index + 1, pattern: condition.value },
        };
      }
    }
  }
  return null;
}
