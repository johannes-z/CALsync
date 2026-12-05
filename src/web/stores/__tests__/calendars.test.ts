import { describe, expect, test } from "bun:test";
import { calendarOptions } from "../calendars.ts";
import { GOOGLE_COLORS } from "../../utils/colors.ts";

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
    const palette: readonly string[] = GOOGLE_COLORS;
    expect(palette).toContain(options[1]?.color ?? "");
  });
});
