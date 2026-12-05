import { describe, expect, test } from "bun:test";
import { calendarOptions } from "../../src/web/stores/calendars.ts";
import {
  contrast,
  eventColors,
  GOOGLE_COLORS,
} from "../../src/web/utils/colors.ts";

/** Google's calendar colors, also the light and pale ones people often pick. */
const COLORS = [
  ...GOOGLE_COLORS,
  "#9fc6e7",
  "#cd74e6",
  "#fad165",
  "#7bd148",
  "#ffffff",
  "#000000",
];

describe("event colors", () => {
  test.each([true, false])(
    "text keeps 4.5:1 contrast in dark mode %p, also on past events",
    (dark) => {
      for (const color of COLORS)
        for (const past of [false, true]) {
          const { background, color: text } = eventColors(color, dark, past);
          expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
        }
    },
  );

  test("different calendars look different, and past events are fainter", () => {
    const work = eventColors("#9fc6e7", true, false);
    const family = eventColors("#cd74e6", true, false);
    expect(work.background).not.toBe(family.background);
    expect(eventColors("#9fc6e7", true, true).background).not.toBe(
      work.background,
    );
  });
});

describe("calendar colors", () => {
  test("a calendar's own color is used, and one without gets one of Google's", () => {
    const options = calendarOptions([
      {
        id: "g",
        provider: "google",
        name: "me@example.com",
        problem: null,
        calendars: [
          { id: "familie", name: "Familie", color: "#cd74e6", writable: true },
        ],
      },
      {
        id: "f",
        provider: "ics",
        name: "corner4",
        problem: null,
        calendars: [
          { id: "corner4", name: "corner4", color: null, writable: false },
        ],
      },
    ]);
    expect(options[0]?.color).toBe("#cd74e6");
    expect(GOOGLE_COLORS).toContain(options[1]!.color);
  });
});
