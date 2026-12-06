/** @jest-environment happy-dom */
process.env.TZ = "Europe/Vienna";
import { describe, expect, test } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { CalendarToolbar } from "./calendar-toolbar.tsx";
import { show, spy } from "../../../testing/render.tsx";

const now = new Date("2026-12-04T14:20");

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
