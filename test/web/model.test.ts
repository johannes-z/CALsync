import { describe, expect, test } from "bun:test";
import { Value } from "@sinclair/typebox/value";
import { FeedConfig, RuleConfig } from "../../src/server/rule.ts";
import { compileFilters } from "../../src/server/filter.ts";
import { event } from "../helpers.ts";
import { texts } from "../../src/web/lib/i18n.ts";
import {
  CONDITION_FIELDS,
  defaultCondition,
  describeFilter,
  duplicateFilter,
  filterCounts,
  incomplete,
  isValidRegex,
  moveFilter,
  newFeed,
  newRule,
} from "../../src/web/utils/rule-config.ts";

const t = texts.en;

describe("new rules and feeds", () => {
  test("a new rule leaves out declined and free events, and copies look like their originals", () => {
    const config = newRule("Europe/Vienna");
    expect(config.appearance.showAs).toBe("same");
    expect(config.filters).toHaveLength(1);
    const decide = compileFilters(config);
    expect(decide(event({ response: "declined" })).included).toBe(false);
    expect(decide(event({ showAs: "free" })).included).toBe(false);
    expect(decide(event()).included).toBe(true);
  });

  test("once calendars are chosen, a new rule is valid for the server", () => {
    const config = {
      ...newRule("Europe/Vienna"),
      name: "Work",
      sources: ["a"],
      destinations: ["b"],
    };
    expect(incomplete(config)).toBe(false);
    expect(Value.Check(RuleConfig, config)).toBe(true);
  });

  test("a new feed is valid for the server once a calendar is chosen", () => {
    const config = {
      ...newFeed("Europe/Vienna"),
      name: "Family",
      sources: ["a"],
    };
    expect(incomplete(config)).toBe(false);
    expect(Value.Check(FeedConfig, config)).toBe(true);
  });

  test("a rule needs calendars, but no name", () => {
    expect(incomplete(newRule("Europe/Vienna"))).toBe(true);
    const unnamed = {
      ...newRule("Europe/Vienna"),
      sources: ["a"],
      destinations: ["b"],
    };
    expect(incomplete(unnamed)).toBe(false);
    expect(Value.Check(RuleConfig, unnamed)).toBe(true);
  });

  test("a feed still needs a name, as calendar apps show it", () => {
    expect(incomplete({ ...newFeed("Europe/Vienna"), sources: ["a"] })).toBe(
      true,
    );
  });
});

describe("conditions", () => {
  test("each field gets a default condition the server accepts once filled in", () => {
    for (const field of Object.keys(
      CONDITION_FIELDS,
    ) as (keyof typeof CONDITION_FIELDS)[]) {
      const condition = defaultCondition(field);
      expect(condition.field).toBe(field);
      const filter = {
        action: "exclude" as const,
        match: "any" as const,
        conditions: [condition],
      };
      const config = {
        ...newRule("UTC"),
        name: "R",
        sources: ["a"],
        destinations: ["b"],
        filters: [filter],
      };
      // Text and choice conditions need a value before they are complete.
      const needsValue =
        CONDITION_FIELDS[field].kind === "text" ||
        CONDITION_FIELDS[field].kind === "choice";
      expect(incomplete(config)).toBe(needsValue);
      if (!needsValue) expect(Value.Check(RuleConfig, config)).toBe(true);
    }
  });

  test("time conditions start at noon, durations at an hour, flags at yes", () => {
    expect(defaultCondition("startTime")).toEqual({
      field: "startTime",
      op: "before",
      value: "12:00",
    });
    expect(defaultCondition("duration")).toEqual({
      field: "duration",
      op: "longerThan",
      minutes: 60,
    });
    expect(defaultCondition("allDay")).toEqual({
      field: "allDay",
      value: true,
    });
    expect(defaultCondition("weekday")).toEqual({
      field: "weekday",
      op: "in",
      values: [],
    });
  });

  test("regular expressions are checked with the server's syntax", () => {
    expect(isValidRegex("^(focus time|lunch)\\b")).toBe(true);
    expect(isValidRegex("(unclosed")).toBe(false);
    // Lookahead works in JavaScript but not on the server.
    expect(isValidRegex("a(?=b)")).toBe(false);
  });
});

describe("filters", () => {
  const exclude = (title: string) => ({
    action: "exclude" as const,
    match: "any" as const,
    conditions: [
      { field: "title" as const, op: "contains" as const, value: title },
    ],
  });

  test("filters read as sentences", () => {
    expect(
      describeFilter(
        {
          action: "exclude",
          match: "any",
          conditions: [
            { field: "title", op: "regex", value: "^lunch" },
            { field: "showAs", op: "in", values: ["free"] },
          ],
        },
        t,
      ),
    ).toBe("Title matches regex ^lunch or Shown as is any of Free");
    expect(
      describeFilter(
        {
          action: "exclude",
          match: "all",
          conditions: [
            { field: "weekday", op: "in", values: ["Fri"] },
            { field: "startTime", op: "after", value: "15:00" },
            { field: "allDay", value: false },
          ],
        },
        t,
      ),
    ).toBe("Weekday is any of Fri and Start time after 15:00 and All-day: No");
    expect(
      describeFilter({ action: "exclude", match: "any", conditions: [] }, t),
    ).toBe("No conditions yet");
  });

  test("moving a filter up keeps the order of the others", () => {
    const filters = [exclude("a"), exclude("b"), exclude("c")];
    expect(moveFilter(filters, 2).map((f) => f.conditions[0])).toEqual([
      filters[0]!.conditions[0]!,
      filters[2]!.conditions[0]!,
      filters[1]!.conditions[0]!,
    ]);
    expect(moveFilter(filters, 0)).toEqual(filters);
  });

  test("a duplicate lands right below its original and is a separate copy", () => {
    const filters = [exclude("a"), exclude("b")];
    const copied = duplicateFilter(filters, 0);
    expect(copied).toHaveLength(3);
    expect(copied[1]).toEqual(filters[0]!);
    expect(copied[1]).not.toBe(filters[0]!);
    expect(copied[2]).toBe(filters[1]!);
  });

  test("each event counts for the filter that decided it", () => {
    const decisions = [
      { filter: 0 },
      { filter: 1 },
      { filter: 0 },
      { filter: null },
    ];
    expect(filterCounts(decisions, 3)).toEqual([2, 1, 0]);
  });
});
