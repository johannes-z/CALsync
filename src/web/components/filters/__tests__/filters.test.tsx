/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen, within } from "@testing-library/react";
import { AddConditionMenu } from "../add-condition-menu.tsx";
import { ConditionCard } from "../condition-card.tsx";
import { FilterList } from "../filter-list.tsx";
import { FilterPanel } from "../filter-panel.tsx";
import type { Filter } from "../../../../server/rule.ts";
import { show, spy } from "../../../testing/render.tsx";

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

describe("ConditionCard", () => {
  const options = (label: string) =>
    [...(screen.getByLabelText(label) as HTMLSelectElement).options].map(
      (o) => o.textContent,
    );

  test("operators fit the field", async () => {
    await show(
      <>
        <ConditionCard
          condition={{ field: "title", op: "contains", value: "x" }}
          onChange={() => {}}
          onRemove={() => {}}
        />
        <ConditionCard
          condition={{ field: "weekday", op: "in", values: ["Mon"] }}
          onChange={() => {}}
          onRemove={() => {}}
        />
        <ConditionCard
          condition={{ field: "endTime", op: "before", value: "09:00" }}
          onChange={() => {}}
          onRemove={() => {}}
        />
        <ConditionCard
          condition={{ field: "duration", op: "longerThan", minutes: 60 }}
          onChange={() => {}}
          onRemove={() => {}}
        />
      </>,
    );
    expect(options("Title comparison")).toEqual([
      "contains",
      "does not contain",
      "is",
      "is not",
      "starts with",
      "ends with",
      "matches regex",
      "does not match regex",
    ]);
    expect(options("Weekday comparison")).toEqual(["is any of", "is none of"]);
    expect(options("End time comparison")).toEqual(["before", "after"]);
    expect(options("Duration comparison")).toEqual([
      "longer than",
      "shorter than",
    ]);
    expect(
      (screen.getByLabelText("Duration value") as HTMLInputElement).value,
    ).toBe("60");
    expect(screen.getByRole("checkbox", { name: "Mon" })).toBeTruthy();
  });

  test("edits values", async () => {
    const onChange = spy<[unknown]>();
    await show(
      <>
        <ConditionCard
          condition={{ field: "title", op: "contains", value: "x" }}
          onChange={onChange}
          onRemove={() => {}}
        />
        <ConditionCard
          condition={{ field: "weekday", op: "in", values: ["Mon"] }}
          onChange={onChange}
          onRemove={() => {}}
        />
        <ConditionCard
          condition={{ field: "allDay", value: true }}
          onChange={onChange}
          onRemove={() => {}}
        />
      </>,
    );
    fireEvent.change(screen.getByLabelText("Title comparison"), {
      target: { value: "startsWith" },
    });
    expect(onChange.calls[0]?.[0]).toEqual({
      field: "title",
      op: "startsWith",
      value: "x",
    });
    fireEvent.change(screen.getByLabelText("Title value"), {
      target: { value: "Lunch" },
    });
    expect(onChange.calls[1]?.[0]).toEqual({
      field: "title",
      op: "contains",
      value: "Lunch",
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Fri" }));
    expect(onChange.calls[2]?.[0]).toEqual({
      field: "weekday",
      op: "in",
      values: ["Mon", "Fri"],
    });
    fireEvent.click(screen.getByRole("radio", { name: "No" }));
    expect(onChange.calls[3]?.[0]).toEqual({ field: "allDay", value: false });
  });

  test("a bad regex is reported", async () => {
    await show(
      <ConditionCard
        condition={{ field: "title", op: "regex", value: "(focus" }}
        onChange={() => {}}
        onRemove={() => {}}
      />,
    );
    expect(screen.getByText("This is not a valid regex yet")).toBeTruthy();
    expect(
      screen.getByLabelText("Title value").getAttribute("aria-invalid"),
    ).toBe("true");
  });

  test("can be removed", async () => {
    const onRemove = spy();
    await show(
      <ConditionCard
        condition={{ field: "location", op: "contains", value: "x" }}
        onChange={() => {}}
        onRemove={onRemove}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove Location" }));
    expect(onRemove.calls).toHaveLength(1);
  });
});

describe("AddConditionMenu", () => {
  test("groups the fields by topic and adds a condition with sensible defaults", async () => {
    const onAdd = spy<[unknown]>();
    await show(<AddConditionMenu onAdd={onAdd} />);
    fireEvent.click(screen.getByRole("button", { name: "Add condition" }));
    const menu = await screen.findByRole("menu");
    for (const group of ["Text", "People", "Time", "Status"])
      expect(within(menu).getByText(group)).toBeTruthy();
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Start time" }));
    expect(onAdd.calls).toEqual([
      [{ field: "startTime", op: "before", value: "12:00" }],
    ]);
  });
});
