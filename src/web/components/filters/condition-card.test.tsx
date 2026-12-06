/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { ConditionCard } from "./condition-card.tsx";
import { show, spy } from "../../testing/render.tsx";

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
