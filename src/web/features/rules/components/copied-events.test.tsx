/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { ProblemError } from "../../../lib/api.ts";
import { CopiedEvents } from "./copied-events.tsx";
import { show, spy } from "../../../testing/render.tsx";

describe("CopiedEvents", () => {
  test("asks first, then shows progress", async () => {
    let finish = () => {};
    const onDeleteCopies = spy(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    await show(
      <CopiedEvents
        count={42}
        destinations="Work copy"
        cleanup={null}
        onDeleteCopies={onDeleteCopies}
        onDeleteRule={async () => {}}
      />,
    );
    expect(screen.getByText("42 events in Work copy")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete copies" }));
    const question = screen.getByRole("alert");
    expect(
      within(question).getByText(
        "Delete the 42 copied events and pause this rule?",
      ),
    ).toBeTruthy();
    expect(onDeleteCopies.calls).toHaveLength(0);
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Delete copies" }));
    fireEvent.click(
      within(screen.getByRole("alert")).getByRole("button", {
        name: "Delete copies",
      }),
    );
    expect(onDeleteCopies.calls).toHaveLength(1);
    expect(await screen.findByText(/Deleting copied events/)).toBeTruthy();
    // Once the server has accepted, the rule's cleanup state shows the progress instead.
    await act(async () => finish());
    expect(screen.getByRole("button", { name: "Delete copies" })).toBeTruthy();
  });

  test("shows a running cleanup", async () => {
    await show(
      <CopiedEvents
        count={12}
        destinations="Work copy"
        cleanup="copies"
        onDeleteCopies={async () => {}}
        onDeleteRule={async () => {}}
      />,
    );
    expect(screen.getByText(/Deleting copied events/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete copies" })).toBeNull();
  });

  test("deleting the rule asks with its own question and shows errors", async () => {
    const onDeleteRule = spy(() =>
      Promise.reject(new ProblemError({ code: "googleBusy", params: {} })),
    );
    await show(
      <CopiedEvents
        count={42}
        destinations="Work copy"
        cleanup={null}
        onDeleteCopies={async () => {}}
        onDeleteRule={onDeleteRule}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete rule" }));
    expect(
      screen.getByText("Delete this rule and its 42 copied events?"),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Delete rule and copies" }),
    );
    expect(onDeleteRule.calls).toHaveLength(1);
    expect(
      await screen.findByText(
        "Google did not respond or is limiting requests.",
      ),
    ).toBeTruthy();
  });
});
