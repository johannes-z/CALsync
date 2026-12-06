/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { FilterList } from "./filter-list.tsx";
import type { Filter } from "../../../server/rule.ts";
import { show, spy } from "../../testing/render.tsx";

const regexFilter: Filter = {
  action: "exclude",
  match: "any",
  conditions: [
    { field: "title", op: "regex", value: "^(focus time|lunch)\\b" },
    { field: "showAs", op: "in", values: ["free"] },
  ],
};

const fridayFilter: Filter = {
  action: "exclude",
  match: "all",
  conditions: [
    { field: "weekday", op: "in", values: ["Fri"] },
    { field: "startTime", op: "after", value: "15:00" },
  ],
};

describe("FilterList", () => {
  test("keeps the order, counts by first match, and lands a copy below its original", async () => {
    const onChange = spy<[Filter[]]>();
    const onEdit = spy<[number]>();
    await show(
      <FilterList
        filters={[regexFilter, fridayFilter]}
        counts={[2, 1]}
        onEdit={onEdit}
        onChange={onChange}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items[0]?.textContent).toContain(
      "Title matches regex ^(focus time|lunch)\\b or Shown as is any of Free",
    );
    expect(items[0]?.textContent).toContain("2 events");
    expect(items[1]?.textContent).toContain(
      "Weekday is any of Fri and Start time after 15:00",
    );
    expect(items[1]?.textContent).toContain("1 event");
    expect(
      screen.queryByRole("button", { name: "Move filter 1 up" }),
    ).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Duplicate filter 1" }));
    expect(onChange.calls[0]?.[0]).toEqual([
      regexFilter,
      regexFilter,
      fridayFilter,
    ]);
    expect(onEdit.calls).toEqual([[1]]);

    fireEvent.click(screen.getByRole("button", { name: "Move filter 2 up" }));
    expect(onChange.calls[1]?.[0]).toEqual([fridayFilter, regexFilter]);

    fireEvent.click(screen.getByRole("button", { name: /^1 Exclude/ }));
    expect(onEdit.calls[1]).toEqual([0]);
  });
});
