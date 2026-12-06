/** @jest-environment happy-dom */
process.env.TZ = "Europe/Vienna";
import { describe, expect, test } from "bun:test";
import { screen, within } from "@testing-library/react";
import { MonthView } from "./month-view.tsx";
import type { ShownEvent } from "../utils/shown.ts";
import { show } from "../../../testing/render.tsx";
import { present } from "../../../../../test/helpers.ts";

const now = new Date("2026-12-04T14:20");

const at = (text: string) => new Date(text).toISOString();

const shown = (changes: Partial<ShownEvent>): ShownEvent => ({
  id: "e",
  title: "Event",
  start: at("2026-12-04T10:00"),
  end: at("2026-12-04T11:00"),
  allDay: false,
  calendarId: "work",
  color: "#9fc6e7",
  ...changes,
});

describe("MonthView", () => {
  test("starts with the week of the 1st and shows long events on every day", async () => {
    await show(
      <MonthView
        anchor={now}
        now={now}
        events={[
          shown({
            id: "h",
            title: "Christmas holidays",
            start: "2026-12-24",
            end: "2027-01-02",
            allDay: true,
          }),
        ]}
        onSelect={() => {}}
      />,
    );
    const days = screen.getAllByRole("gridcell");
    expect(days).toHaveLength(35);
    expect(within(present(days[0])).getByText("30")).toBeTruthy();
    // 24 to 31 December and 1 January.
    expect(
      screen.getAllByRole("button", { name: /Christmas holidays/ }),
    ).toHaveLength(9);
  });

  test("a full day shows how many more events it has", async () => {
    const many = [9, 10, 11, 12, 13].map((hour) =>
      shown({
        id: `m${hour}`,
        title: `Meeting ${hour}`,
        start: at(`2026-12-07T${String(hour).padStart(2, "0")}:00`),
        end: at(`2026-12-07T${String(hour).padStart(2, "0")}:30`),
      }),
    );
    await show(
      <MonthView anchor={now} now={now} events={many} onSelect={() => {}} />,
    );
    expect(screen.getByRole("button", { name: "2 more" })).toBeTruthy();
  });

  test("past events are marked", async () => {
    await show(
      <MonthView
        anchor={now}
        now={now}
        events={[
          shown({
            id: "p",
            title: "Haircut",
            start: at("2026-12-01T17:00"),
            end: at("2026-12-01T18:00"),
          }),
        ]}
        onSelect={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: /Haircut/ }).dataset.past).toBe(
      "true",
    );
  });
});
