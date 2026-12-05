import { describe, expect, test } from "bun:test";
import { contrast, eventColors, GOOGLE_COLORS } from "../colors.ts";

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
