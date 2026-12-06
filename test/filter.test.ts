import { describe, expect, test } from "bun:test";
import { compileFilters, toCopy } from "../src/server/filter.ts";
import { type Condition, configProblem } from "../src/server/rule.ts";
import { event, rule } from "./helpers.ts";

const matches = (condition: Condition, changes = {}) =>
  compileFilters(
    rule({
      filters: [{ action: "exclude", match: "all", conditions: [condition] }],
    }),
  )(event(changes)).included === false;

describe("conditions", () => {
  test.each<[Condition, object, boolean]>([
    [{ field: "title", op: "equals", value: "DENTIST" }, {}, true],
    [{ field: "title", op: "notContains", value: "dent" }, {}, false],
    [{ field: "title", op: "startsWith", value: "den" }, {}, true],
    [{ field: "title", op: "endsWith", value: "den" }, {}, false],
    [{ field: "title", op: "regex", value: "^(dentist|doctor)\\b" }, {}, true],
    [{ field: "title", op: "notRegex", value: "^doctor" }, {}, true],
    [
      { field: "attendee", op: "contains", value: "@work.com" },
      { attendees: ["a@home.com", "b@work.com"] },
      true,
    ],
    [
      { field: "attendee", op: "notContains", value: "@work.com" },
      { attendees: ["a@home.com", "b@work.com"] },
      false,
    ],
    [{ field: "attendee", op: "notContains", value: "@work.com" }, {}, true],
    [{ field: "weekday", op: "in", values: ["Mon"] }, {}, true],
    [{ field: "weekday", op: "notIn", values: ["Mon"] }, {}, false],
    [{ field: "startTime", op: "before", value: "09:31" }, {}, true], // 09:30 in Vienna
    [{ field: "startTime", op: "before", value: "09:30" }, {}, false],
    [{ field: "duration", op: "longerThan", minutes: 44 }, {}, true],
    [{ field: "duration", op: "longerThan", minutes: 45 }, {}, false],
    [{ field: "allDay", value: false }, {}, true],
    [{ field: "showAs", op: "in", values: ["free"] }, {}, false],
  ])("%j", (condition, changes, expected) =>
    expect(matches(condition, changes)).toBe(expected),
  );

  test("the weekday is that of the rule's time zone", () => {
    const lateSunday = {
      start: "2026-12-06T23:30:00.000Z",
      end: "2026-12-07T00:30:00.000Z",
    };
    expect(
      matches({ field: "weekday", op: "in", values: ["Mon"] }, lateSunday),
    ).toBe(true);
  });

  test("all-day events keep their date and have no time of day", () => {
    const allDay = { allDay: true, start: "2026-12-07", end: "2026-12-08" };
    expect(
      matches({ field: "weekday", op: "in", values: ["Mon"] }, allDay),
    ).toBe(true);
    expect(
      matches({ field: "startTime", op: "before", value: "12:00" }, allDay),
    ).toBe(false);
  });

  test("a hostile pattern cannot stall the server", () => {
    const start = performance.now();
    matches(
      { field: "title", op: "regex", value: "(a+)+$" },
      { title: `${"a".repeat(5000)}!` },
    );
    expect(performance.now() - start).toBeLessThan(500);
  });
});

test("the first matching filter decides", () => {
  const decide = compileFilters(
    rule({
      filters: [
        {
          action: "exclude",
          match: "any",
          conditions: [
            { field: "title", op: "regex", value: "^birthday" },
            { field: "showAs", op: "in", values: ["free"] },
          ],
        },
        {
          action: "include",
          match: "all",
          conditions: [
            { field: "weekday", op: "in", values: ["Mon"] },
            { field: "startTime", op: "before", value: "17:00" },
          ],
        },
      ],
      otherwise: "exclude",
    }),
  );
  expect(decide(event())).toEqual({ included: true, filter: 1 });
  expect(decide(event({ title: "Birthday Anna" }))).toEqual({
    included: false,
    filter: 0,
  });
  expect(decide(event({ start: "2026-12-07T18:00:00.000Z" }))).toEqual({
    included: false,
    filter: null,
  });
});

test("a copy carries only what the rule allows", () => {
  const source = event({
    title: "Dentist",
    description: "secret",
    location: "secret",
    attendees: ["a@b.c"],
  });
  const { appearance } = rule();
  const copy = toCopy(
    source,
    { name: "Private", email: "" },
    rule({ appearance: { ...appearance, title: "Busy ({calendar_name})" } }),
  );
  expect(copy.title).toBe("Busy (Private)");
  expect(JSON.stringify(copy)).not.toMatch(/secret|a@b\.c|Dentist/);
});

test("invalid rules are explained", () => {
  expect(configProblem(rule())).toBeNull();
  expect(configProblem(rule({ timeZone: "Mars/Base" }))?.code).toBe("timeZone");
  expect(configProblem(rule({ destinations: ["source"] }))?.code).toBe(
    "sameCalendar",
  );
  const filters = [
    {
      action: "exclude" as const,
      match: "all" as const,
      conditions: [
        { field: "title" as const, op: "regex" as const, value: "(" },
      ],
    },
  ];
  expect(configProblem(rule({ filters }))).toEqual({
    code: "badRegex",
    params: { filter: 1, pattern: "(" },
  });
});

test("names can combine text and placeholders", () => {
  const { appearance } = rule();
  const named = (title: string) =>
    toCopy(
      event(),
      { name: "Private", email: "me@example.com" },
      rule({ appearance: { ...appearance, title } }),
    ).title;
  expect(named("work: {event_name} _ {calendar_name}")).toBe(
    "work: Dentist _ Private",
  );
  expect(named("{event_name} ({email})")).toBe("Dentist (me@example.com)");
  expect(named("{unknown} {event_name}")).toBe("{unknown} Dentist");
});
