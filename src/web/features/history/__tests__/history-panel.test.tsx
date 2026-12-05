/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { type Run } from "../../../lib/api.ts";
import { HistoryPanel } from "../components/history-panel.tsx";
import { show, spy } from "../../../testing/render.tsx";

describe("HistoryPanel", () => {
  const run = (changes: Partial<Run>): Run => ({
    id: 1,
    ruleId: "a",
    startedAt: Date.parse("2026-12-04T13:28:00Z"),
    finishedAt: null,
    status: "done",
    created: 0,
    updated: 0,
    deleted: 0,
    excluded: 0,
    pendingDeletes: 0,
    problem: null,
    ...changes,
  });
  const rules = [
    { id: "a", name: "Work for the family" },
    { id: "b", name: "Block work time" },
  ];
  const runs = [
    run({ id: 5, created: 1 }),
    run({ id: 4, updated: 2, deleted: 1 }),
    run({
      id: 3,
      ruleId: "b",
      status: "blocked",
      pendingDeletes: 14,
      problem: { code: "massDeletion", params: { count: 14, total: 18 } },
    }),
    run({
      id: 2,
      ruleId: "b",
      status: "failed",
      problem: { code: "googleBusy", params: {} },
    }),
    run({ id: 1, ruleId: "b" }),
  ];

  test("lists what each sync did", async () => {
    await show(
      <HistoryPanel runs={runs} rules={rules} onConfirm={async () => {}} />,
    );
    const items = screen
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(items[0]).toContain("1 created");
    expect(items[1]).toContain("2 updated, 1 deleted");
    expect(items[2]).toContain("Needs your OK");
    expect(items[3]).toContain(
      "Google did not respond or is limiting requests.",
    );
    expect(items[4]).toContain("No changes");
  });

  test("confirms exactly the number shown", async () => {
    const onConfirm = spy<[string, number], Promise<void>>(async () => {});
    await show(
      <HistoryPanel runs={runs} rules={rules} onConfirm={onConfirm} />,
    );
    const status = screen.getByRole("status");
    expect(status.textContent).toContain(
      "Block work time is paused for your OK.",
    );
    expect(status.textContent).toContain(
      "The last sync would have deleted 14 of 18 copies. Nothing was changed.",
    );
    fireEvent.click(
      within(status).getByRole("button", { name: "Delete 14 copies" }),
    );
    await waitFor(() => expect(onConfirm.calls).toEqual([["b", 14]]));
    expect(
      within(status)
        .getByRole("link", { name: "Check the rule" })
        .getAttribute("href"),
    ).toBe("/rules/b");
  });

  test("a later successful sync clears the question", async () => {
    await show(
      <HistoryPanel
        runs={[run({ id: 9, ruleId: "b" }), ...runs.slice(2)]}
        rules={rules}
        onConfirm={async () => {}}
      />,
    );
    expect(screen.queryByRole("status")).toBeNull();
  });
});
