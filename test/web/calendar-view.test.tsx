/** @jest-environment happy-dom */
process.env.TZ = "Europe/Vienna";
import { describe, expect, test } from "bun:test";
import { fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import { CalendarList } from "../../src/web/components/calendar-list.tsx";
import { CalendarToolbar } from "../../src/web/features/calendar/components/calendar-toolbar.tsx";
import { MonthView } from "../../src/web/features/calendar/components/month-view.tsx";
import type { ShownEvent } from "../../src/web/features/calendar/utils/shown.ts";
import { WeekView } from "../../src/web/features/calendar/components/week-view.tsx";
import { show, spy } from "./render.tsx";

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

describe("CalendarToolbar", () => {
  test("moves the visible range", async () => {
    const onAnchor = spy<[Date]>();
    const onView = spy<["week" | "month"]>();
    await show(
      <CalendarToolbar
        view="week"
        anchor={now}
        now={now}
        onAnchor={onAnchor}
        onView={onView}
      />,
    );
    expect(screen.getByText("30 Nov to 6 Dec 2026")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onAnchor.calls[0]?.[0]).toEqual(new Date("2026-12-11T14:20"));
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(onAnchor.calls[1]?.[0]).toEqual(new Date("2026-11-27T14:20"));
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(onAnchor.calls[2]?.[0]).toEqual(now);
    fireEvent.click(screen.getByRole("tab", { name: "Month" }));
    expect(onView.calls).toEqual([["month"]]);
  });

  test("shows a summary in place of the switch, for previews", async () => {
    await show(
      <CalendarToolbar
        view="week"
        anchor={now}
        now={now}
        onAnchor={() => {}}
        onView={() => {}}
        summary="Preview: 7 of 9 events are copied"
      />,
    );
    expect(screen.getByText("Preview: 7 of 9 events are copied")).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Month" })).toBeNull();
  });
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
      within(screen.getAllByRole("gridcell")[0]!).getByText("28"),
    ).toBeTruthy();
  });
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
    expect(within(days[0]!).getByText("30")).toBeTruthy();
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

describe("CalendarList", () => {
  test("hiding a calendar hides its events", async () => {
    function Harness() {
      const [hidden, setHidden] = useState<string[]>([]);
      const events = [
        shown({ id: "a", title: "Sprint review", calendarId: "work" }),
        shown({
          id: "b",
          title: "Climbing",
          calendarId: "private",
          start: at("2026-12-05T10:00"),
          end: at("2026-12-05T12:00"),
        }),
      ];
      return (
        <>
          <CalendarList
            calendars={[
              {
                id: "work",
                name: "Work",
                account: "Outlook feed",
                writable: false,
                color: "#9fc6e7",
              },
              {
                id: "private",
                name: "Private",
                account: "me@example.com",
                writable: true,
                color: "#7bd148",
              },
            ]}
            hidden={hidden}
            onToggle={(id) =>
              setHidden((ids) =>
                ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
              )
            }
          />
          <WeekView
            anchor={now}
            now={now}
            events={events.filter((e) => !hidden.includes(e.calendarId))}
            onSelect={() => {}}
          />
        </>
      );
    }
    await show(<Harness />);
    // Grouped by account, so that many calendars stay readable.
    const groups = screen.getAllByRole("group");
    expect(groups.map((group) => group.getAttribute("aria-label"))).toEqual([
      "Outlook feed",
      "me@example.com",
    ]);
    expect(within(groups[0]!).getByText("Read only")).toBeTruthy();
    expect(
      within(groups[1]!).queryByText("me@example.com", {
        selector: "span span",
      }),
    ).toBeNull();
    const toggle = screen.getByRole("switch", {
      name: "Show Work",
    }) as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    expect(screen.queryByRole("button", { name: /Sprint review/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Climbing/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Show Work" }));
    expect(screen.getByRole("button", { name: /Sprint review/ })).toBeTruthy();
  });
});
