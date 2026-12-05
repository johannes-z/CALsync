/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Value } from "@sinclair/typebox/value";
import { RuleConfig } from "../../../../server/rule.ts";
import type { Rule } from "../../../lib/api.ts";
import { ProblemError } from "../../../lib/api.ts";
import { CopiedEvents } from "../components/copied-events.tsx";
import { newRule } from "../../../utils/rule-config.ts";
import { RuleList } from "../components/rule-list.tsx";
import { RulePanel } from "../components/rule-panel.tsx";
import type { Filter, RuleConfig as Config } from "../../../../server/rule.ts";
import { rule as ruleConfig } from "../../../../../test/helpers.ts";
import { show, spy } from "../../../testing/render.tsx";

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

describe("RuleList", () => {
  const listed = (
    changes: Partial<Rule>,
    config: Partial<Config> = {},
  ): Rule => ({
    id: "r",
    config: ruleConfig({
      name: "Work for the family",
      sources: ["work"],
      destinations: ["copy"],
      ...config,
    }),
    nextRunAt: 0,
    cleanup: null,
    copies: 42,
    lastRun: null,
    ...changes,
  });
  const run = (status: "running" | "done" | "failed" | "blocked") => ({
    id: 1,
    ruleId: "r",
    startedAt: 0,
    finishedAt: 0,
    status,
    created: 0,
    updated: 0,
    deleted: 0,
    excluded: 0,
    pendingDeletes: 0,
    problem: null,
  });

  test("shows direction and each status", async () => {
    const rules = [
      listed({ id: "1", lastRun: run("done") }),
      listed({ id: "2", copies: 1 }),
      listed({ id: "3" }, { enabled: false }),
      listed({ id: "4", lastRun: run("blocked") }),
      listed({ id: "5", lastRun: run("failed") }),
      listed({ id: "6", lastRun: run("running") }),
      listed({ id: "7", cleanup: "copies" }),
      listed({ id: "8", cleanup: "rule" }),
    ];
    await show(<RuleList rules={rules} calendars={calendars} />);
    const links = screen.getAllByRole("link");
    const text = links.map((link) => link.textContent);
    expect(text[0]).toContain("Work → Work copy");
    expect(text.slice(0, 8).map((t) => t?.replace(/^.*Work copy/, ""))).toEqual(
      [
        "42 copies",
        "1 copy",
        "Paused",
        "Needs your OK",
        "Failed",
        "Syncing",
        "Deleting copies",
        "Deleting",
      ],
    );
    expect(links[0]?.getAttribute("href")).toBe("/rules/1");
    expect(links.at(-1)?.textContent).toContain("New rule");
  });
});

describe("RuleList without names", () => {
  test("a rule without a name is called by its direction", async () => {
    await show(
      <RuleList
        rules={[
          {
            id: "u",
            config: ruleConfig({
              name: "",
              sources: ["work"],
              destinations: ["copy"],
            }),
            nextRunAt: 0,
            cleanup: null,
            copies: 3,
            lastRun: null,
          },
        ]}
        calendars={calendars}
      />,
    );
    expect(
      screen.getByRole("link", { name: /^Work → Work copy/ }).textContent,
    ).toBe("Work → Work copy3 copies");
  });
});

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
    const config = onSave.calls[0]![0];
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
