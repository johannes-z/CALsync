process.env.TZ = "Europe/Vienna";
import { describe, expect, test } from "bun:test";
import {
  allDayOn,
  daySegments,
  isPast,
  monthWeeks,
  moveAnchor,
  rangeTitle,
  visibleRange,
} from "./dates.ts";
import { present } from "../../../test/helpers.ts";

const local = (text: string) => new Date(text); // Without an offset: local time.
const timed = (id: string, start: string, end: string) => ({
  id,
  start: local(start).toISOString(),
  end: local(end).toISOString(),
  allDay: false,
});

describe("visible range", () => {
  test("a week starts on Monday at midnight", () => {
    const { from, to } = visibleRange("week", local("2026-12-04T14:20"));
    expect(from).toEqual(local("2026-11-30T00:00"));
    expect(to).toEqual(local("2026-12-07T00:00"));
  });

  test("a month covers whole weeks, starting with the week of the 1st", () => {
    const { from, to } = visibleRange("month", local("2026-12-04T14:20"));
    expect(from).toEqual(local("2026-11-30T00:00"));
    expect(to).toEqual(local("2027-01-04T00:00"));
    const weeks = monthWeeks(local("2026-12-04T14:20"));
    expect(weeks).toHaveLength(5);
    expect(weeks[0]?.[0]).toEqual(local("2026-11-30T00:00"));
  });

  test("a month that starts on Monday has no days of the month before", () => {
    expect(monthWeeks(local("2027-02-10T12:00"))[0]?.[0]).toEqual(
      local("2027-02-01T00:00"),
    );
  });

  test("previous and next move by a week or a month", () => {
    const anchor = local("2026-12-04T14:20");
    expect(moveAnchor("week", anchor, 1)).toEqual(local("2026-12-11T14:20"));
    expect(moveAnchor("month", anchor, -1)).toEqual(local("2026-11-04T14:20"));
    // The 31st does not exist in every month.
    expect(moveAnchor("month", local("2027-01-31T12:00"), 1)).toEqual(
      local("2027-02-28T12:00"),
    );
  });

  test("days across daylight saving stay at midnight", () => {
    const { from, to } = visibleRange("week", local("2026-03-29T12:00"));
    expect(from).toEqual(local("2026-03-23T00:00"));
    expect(to).toEqual(local("2026-03-30T00:00"));
    expect(to.getTime() - from.getTime()).toBe((7 * 24 - 1) * 3_600_000);
  });

  test("titles name the range in the browser's language", () => {
    const anchor = local("2026-12-04T14:20");
    expect(rangeTitle("week", anchor, "en")).toBe("30 Nov to 6 Dec 2026");
    expect(rangeTitle("week", local("2026-12-30T12:00"), "en")).toBe(
      "28 Dec 2026 to 3 Jan 2027",
    );
    expect(rangeTitle("month", anchor, "en")).toBe("December 2026");
    expect(rangeTitle("month", anchor, "de")).toBe("Dezember 2026");
  });
});

describe("other first days of the week", () => {
  const anchor = local("2026-12-04T14:20"); // Friday

  test("a week can start on Sunday or Saturday", () => {
    expect(visibleRange("week", anchor, 0).from).toEqual(
      local("2026-11-29T00:00"),
    );
    expect(visibleRange("week", anchor, 6).from).toEqual(
      local("2026-11-28T00:00"),
    );
    // Sunday itself starts a week that begins on Sunday.
    expect(visibleRange("week", local("2026-12-06T09:00"), 0).from).toEqual(
      local("2026-12-06T00:00"),
    );
  });

  test("months start with the week of the 1st, from that day", () => {
    const weeks = monthWeeks(anchor, 0);
    expect(weeks[0]?.[0]).toEqual(local("2026-11-29T00:00"));
    expect(weeks.at(-1)?.[6]).toEqual(local("2027-01-02T00:00"));
  });

  test("titles follow the first day", () => {
    expect(rangeTitle("week", anchor, "en", 0)).toBe("29 Nov to 5 Dec 2026");
  });
});

describe("events in a day", () => {
  const day = local("2026-12-01T00:00");

  test("events are placed by minutes since midnight", () => {
    const [segment] = daySegments(
      [timed("a", "2026-12-01T10:00", "2026-12-01T11:30")],
      day,
    );
    expect(segment).toMatchObject({
      top: 600,
      bottom: 690,
      column: 0,
      columns: 1,
    });
  });

  test("overlapping events share the width, others use all of it", () => {
    const segments = daySegments(
      [
        timed("a", "2026-12-01T10:00", "2026-12-01T11:30"),
        timed("b", "2026-12-01T10:30", "2026-12-01T12:00"),
        timed("c", "2026-12-01T11:30", "2026-12-01T12:30"),
        timed("d", "2026-12-01T17:00", "2026-12-01T18:00"),
      ],
      day,
    );
    const by = (id: string) => segments.find((s) => s.event.id === id);
    expect(by("a")).toMatchObject({ column: 0, columns: 2 });
    expect(by("b")).toMatchObject({ column: 1, columns: 2 });
    // c starts when a ends, so it takes a's column.
    expect(by("c")).toMatchObject({ column: 0, columns: 2 });
    expect(by("d")).toMatchObject({ column: 0, columns: 1 });
  });

  test("an event over midnight appears on both days", () => {
    const night = timed("n", "2026-12-01T22:00", "2026-12-02T01:00");
    expect(daySegments([night], day)[0]).toMatchObject({
      top: 1320,
      bottom: 1440,
    });
    expect(daySegments([night], local("2026-12-02T00:00"))[0]).toMatchObject({
      top: 0,
      bottom: 60,
    });
    expect(daySegments([night], local("2026-12-03T00:00"))).toEqual([]);
  });

  test("an event that ends at midnight is not shown on the next day", () => {
    const late = timed("l", "2026-12-01T23:00", "2026-12-02T00:00");
    expect(daySegments([late], local("2026-12-02T00:00"))).toEqual([]);
  });

  test("on the day clocks go forward, events keep their clock times", () => {
    const segments = daySegments(
      [timed("s", "2026-03-29T01:00", "2026-03-29T04:00")],
      local("2026-03-29T00:00"),
    );
    expect(segments[0]).toMatchObject({ top: 60, bottom: 240 });
  });

  test("on the day clocks go back, an event in the repeated hour still has a height", () => {
    // 02:30 summer time to 02:15 winter time: 45 minutes, but its clock end is earlier.
    const start = new Date("2026-10-25T00:30:00Z");
    const end = new Date("2026-10-25T01:15:00Z");
    const [segment] = daySegments(
      [
        {
          id: "r",
          start: start.toISOString(),
          end: end.toISOString(),
          allDay: false,
        },
      ],
      local("2026-10-25T00:00"),
    );
    const { top, bottom } = present(segment);
    expect(top).toBe(150);
    expect(bottom).toBeGreaterThan(top);
  });

  test("all-day events cover each day until their exclusive end", () => {
    const trip = {
      id: "t",
      start: "2026-12-11",
      end: "2026-12-14",
      allDay: true,
    };
    expect(allDayOn([trip], local("2026-12-11T00:00"))).toHaveLength(1);
    expect(allDayOn([trip], local("2026-12-13T00:00"))).toHaveLength(1);
    expect(allDayOn([trip], local("2026-12-14T00:00"))).toHaveLength(0);
    expect(daySegments([trip], local("2026-12-12T00:00"))).toEqual([]);
  });

  test("an event is past once it has ended", () => {
    const now = local("2026-12-04T14:20");
    expect(
      isPast(timed("a", "2026-12-04T13:00", "2026-12-04T14:00"), now),
    ).toBe(true);
    expect(
      isPast(timed("b", "2026-12-04T14:00", "2026-12-04T15:00"), now),
    ).toBe(false);
    expect(
      isPast(
        { id: "c", start: "2026-12-03", end: "2026-12-04", allDay: true },
        now,
      ),
    ).toBe(true);
    expect(
      isPast(
        { id: "d", start: "2026-12-04", end: "2026-12-05", allDay: true },
        now,
      ),
    ).toBe(false);
  });
});
