/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { FilterPanel } from "./filter-panel.tsx";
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

describe("FilterPanel", () => {
  test("switches what matching events do and how conditions combine", async () => {
    const onChange = spy<[Filter]>();
    await show(
      <FilterPanel
        filter={regexFilter}
        index={0}
        count={2}
        onChange={onChange}
        onDelete={() => {}}
        onDone={() => {}}
      />,
    );
    expect(screen.getByRole("heading", { name: "Filter 1" })).toBeTruthy();
    expect(screen.getByText("2 events decided by this filter")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Include" }));
    expect(onChange.calls[0]?.[0].action).toBe("include");
    fireEvent.click(screen.getByRole("radio", { name: "All conditions" }));
    expect(onChange.calls[1]?.[0].match).toBe("all");
  });

  test("deleting returns to the rule", async () => {
    const onDelete = spy();
    const onDone = spy();
    await show(
      <FilterPanel
        filter={regexFilter}
        index={1}
        count={0}
        onChange={() => {}}
        onDelete={onDelete}
        onDone={onDone}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete filter" }));
    expect(onDelete.calls).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Back to the rule" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onDone.calls).toHaveLength(2);
  });
});
