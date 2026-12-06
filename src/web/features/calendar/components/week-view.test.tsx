/** @jest-environment happy-dom */
process.env.TZ = "Europe/Vienna";
import { describe, expect, test } from "bun:test";
import { fireEvent, screen, within } from "@testing-library/react";
import { MonthView } from "./month-view.tsx";
import type { ShownEvent } from "../utils/shown.ts";
import { WeekView } from "./week-view.tsx";
import { show, spy } from "../../../testing/render.tsx";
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

describe("WeekView", () => {
  test("shows timed events, all-day events, and the current time", async () => {
    await show(
      <WeekView
        anchor={now}
        now={now}
        events={[
          shown({ id: "a", title: "Sprint review" }),
          shown({
            id: "b",
            title: "Christmas market",
            start: "2026-12-05",
            end: "2026-12-06",
            allDay: true,
          }),
        ]}
        onSelect={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: /Sprint review/ })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Christmas market/ }),
    ).toBeTruthy();
    expect(screen.getByRole("img", { name: "Now" })).toBeTruthy();
  });

  test("marks past events and explains events that are not copied", async () => {
    await show(
      <WeekView
        anchor={now}
        now={now}
        events={[
          shown({
            id: "a",
            title: "Weekly planning",
            start: at("2026-11-30T09:00"),
            end: at("2026-11-30T10:00"),
          }),
          shown({
            id: "b",
            title: "Focus time",
            note: "Not copied: filter 1",
            excluded: true,
          }),
        ]}
        onSelect={() => {}}
      />,
    );
    expect(
      screen.getByRole("button", { name: /Weekly planning/ }).dataset.past,
    ).toBe("true");
    const excluded = screen.getByRole("button", { name: /Focus time/ });
    expect(excluded.dataset.excluded).toBe("true");
    expect(within(excluded).getByText("Not copied: filter 1")).toBeTruthy();
  });

  test("selecting an event reports it", async () => {
    const onSelect = spy<[string]>();
    await show(
      <WeekView
        anchor={now}
        now={now}
        events={[shown({ id: "a", title: "Dentist" })]}
        onSelect={onSelect}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Dentist/ }));
    expect(onSelect.calls).toEqual([["a"]]);
  });
});

describe("first day of the week", () => {
  test("the week and month views start on the chosen day", async () => {
    await show(
      <WeekView anchor={now} now={now} events={[]} onSelect={() => {}} />,
      "en",
      {
        weekStart: 0,
      },
    );
    expect(
      screen.getAllByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/)[0]?.textContent,
    ).toBe("Sun");
    await show(
      <MonthView anchor={now} now={now} events={[]} onSelect={() => {}} />,
      "en",
      {
        weekStart: 6,
      },
    );
    expect(screen.getAllByRole("columnheader")[0]?.textContent).toBe("Sat");
    expect(
      within(present(screen.getAllByRole("gridcell")[0])).getByText("28"),
    ).toBeTruthy();
  });
});
