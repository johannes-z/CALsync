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
import { RuleConfig } from "../../src/server/rule.ts";
import type { Rule } from "../../src/web/lib/api.ts";
import { ProblemError } from "../../src/web/lib/api.ts";
import { AddConditionMenu } from "../../src/web/components/filters/add-condition-menu.tsx";
import { ConditionCard } from "../../src/web/components/filters/condition-card.tsx";
import { CopiedEvents } from "../../src/web/features/rules/components/copied-events.tsx";
import { FilterList } from "../../src/web/components/filters/filter-list.tsx";
import { FilterPanel } from "../../src/web/components/filters/filter-panel.tsx";
import { newRule } from "../../src/web/utils/rule-config.ts";
import { NameTemplateField } from "../../src/web/components/name-template-field.tsx";
import { RuleList } from "../../src/web/features/rules/components/rule-list.tsx";
import { RulePanel } from "../../src/web/features/rules/components/rule-panel.tsx";
import type { Filter, RuleConfig as Config } from "../../src/server/rule.ts";
import { rule as ruleConfig } from "../helpers.ts";
import { show, spy } from "./render.tsx";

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
const fridayFilter: Filter = {
  action: "exclude",
  match: "all",
  conditions: [
    { field: "weekday", op: "in", values: ["Fri"] },
    { field: "startTime", op: "after", value: "15:00" },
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

describe("NameTemplateField", () => {
  test("inserts a placeholder at the cursor", async () => {
    const onChange = spy<[string]>();
    await show(
      <NameTemplateField value="work: {event_name}" onChange={onChange} />,
    );
    const input = screen.getByLabelText("Event name") as HTMLInputElement;
    input.focus();
    input.setSelectionRange(5, 5);
    fireEvent.select(input);
    fireEvent.click(screen.getByRole("button", { name: "{calendar_name}" }));
    expect(onChange.calls).toEqual([["work:{calendar_name} {event_name}"]]);
  });

  test("fills in the placeholders for an example event", async () => {
    await show(
      <NameTemplateField
        value="work: {event_name} _ {calendar_name}"
        onChange={() => {}}
        example={{ title: "Weekly planning", calendar: "Outlook" }}
      />,
    );
    expect(screen.getByText("Weekly planning")).toBeTruthy();
    expect(screen.getByText("work: Weekly planning _ Outlook")).toBeTruthy();
  });

  test("says when there is no event to preview", async () => {
    await show(<NameTemplateField value="{event_name}" onChange={() => {}} />);
    expect(screen.getByText("No event to preview")).toBeTruthy();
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
