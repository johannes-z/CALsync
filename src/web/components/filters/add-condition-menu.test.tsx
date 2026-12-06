/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen, within } from "@testing-library/react";
import { AddConditionMenu } from "./add-condition-menu.tsx";
import { show, spy } from "../../testing/render.tsx";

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
