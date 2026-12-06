/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Value } from "@sinclair/typebox/value";
import { RuleConfig } from "../../../../server/rule.ts";
import { ProblemError } from "../../../lib/api.ts";
import { newRule } from "../../../utils/rule-config.ts";
import { RulePanel } from "./rule-panel.tsx";
import type { Filter, RuleConfig as Config } from "../../../../server/rule.ts";
import { show, spy } from "../../../testing/render.tsx";
import { present } from "../../../../../test/helpers.ts";

const calendars = [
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
  {
    id: "copy",
    name: "Work copy",
    account: "me@example.com",
    writable: true,
    color: "#fad165",
  },
];

const regexFilter: Filter = {
  action: "exclude",
  match: "any",
  conditions: [
    { field: "title", op: "regex", value: "^(focus time|lunch)\\b" },
    { field: "showAs", op: "in", values: ["free"] },
  ],
};

describe("RulePanel", () => {
  test("form values become a valid rule", async () => {
    const onSave = spy<[Config], Promise<void>>(async () => {});
    await show(
      <RulePanel
        initial={newRule("Europe/Vienna")}
        calendars={calendars}
        preview={null}
        onDraft={() => {}}
        onSave={onSave}
      />,
    );
    expect(screen.getByRole("heading", { name: "New rule" })).toBeTruthy();
    const save = screen.getByRole("button", {
      name: "Save rule",
    }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    const from = screen.getByRole("combobox", { name: "Copy from" });
    fireEvent.click(from);
    fireEvent.click(
      await screen.findByRole("menuitemcheckbox", {
        name: /^Work Outlook feed/,
      }),
    );
    fireEvent.keyDown(from, { key: "Escape" });
    fireEvent.click(screen.getByRole("combobox", { name: /^Copy to/ }));
    const destinations = await screen.findAllByRole("menuitemcheckbox");
    // A feed cannot be written to, and the source is not offered as destination.
    expect(destinations.map((o) => o.textContent?.split(" ")[0])).toEqual([
      "Private",
      "Work",
    ]);
    fireEvent.click(
      screen.getByRole("menuitemcheckbox", { name: /^Work copy/ }),
    );
    fireEvent.click(screen.getByRole("radio", { name: "Busy" }));
    fireEvent.click(screen.getByRole("switch", { name: "Copy location" }));
    // Google's event colors, and the calendar's own.
    const colors = screen.getByRole("radiogroup", { name: "Color" });
    expect(within(colors).getAllByRole("radio")).toHaveLength(12);
    expect(
      within(colors)
        .getByRole("radio", { name: "Calendar default" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    fireEvent.click(within(colors).getByRole("radio", { name: "Tomato" }));

    // A name is optional.
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() => expect(onSave.calls).toHaveLength(1));
    const [config] = present(onSave.calls[0]);
    expect(Value.Check(RuleConfig, config)).toBe(true);
    expect(config).toMatchObject({
      name: "",
      sources: ["work"],
      destinations: ["copy"],
      timeZone: "Europe/Vienna",
      appearance: { showAs: "busy", location: true, color: "11" },
    });
  });

  test("edits a filter in place of the rule, and returns to it", async () => {
    const drafts = spy<[Config]>();
    await show(
      <RulePanel
        initial={{
          ...newRule("Europe/Vienna"),
          name: "Work",
          sources: ["work"],
          destinations: ["copy"],
          filters: [regexFilter],
        }}
        calendars={calendars}
        preview={[
          {
            title: "Lunch",
            start: "2026-12-07T11:00:00Z",
            end: "2026-12-07T12:00:00Z",
            allDay: false,
            calendar: "Work",
            email: "me@example.com",
            copyTitle: "Lunch",
            included: false,
            filter: 0,
          },
          {
            title: "Weekly planning",
            start: "2026-12-07T08:00:00Z",
            end: "2026-12-07T09:00:00Z",
            allDay: false,
            calendar: "Work",
            email: "me@example.com",
            copyTitle: "Weekly planning",
            included: true,
            filter: null,
          },
        ]}
        onDraft={drafts}
        onSave={async () => {}}
      />,
    );
    expect(screen.getByText("1 event")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
    expect(screen.getByRole("heading", { name: "Filter 2" })).toBeTruthy();
    // An empty filter goes away when left.
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("heading", { name: "Work" })).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    // Every change is passed on for the preview.
    expect(drafts.calls.length).toBeGreaterThan(0);
  });

  test("shows what the server says when saving fails", async () => {
    await show(
      <RulePanel
        initial={{
          ...newRule("Europe/Vienna"),
          name: "Work",
          sources: ["work"],
          destinations: ["copy"],
        }}
        calendars={calendars}
        preview={null}
        onDraft={() => {}}
        onSave={() =>
          Promise.reject(
            new ProblemError({ code: "calendarReadOnly", params: {} }),
          )
        }
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Save rule" }));
    expect(
      await screen.findByText("A destination calendar is read-only."),
    ).toBeTruthy();
  });
});
