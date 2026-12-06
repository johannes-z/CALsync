/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { screen } from "@testing-library/react";
import type { Rule } from "../../../lib/api.ts";
import { RuleList } from "./rule-list.tsx";
import type { RuleConfig as Config } from "../../../../server/rule.ts";
import { rule as ruleConfig } from "../../../../../test/helpers.ts";
import { show } from "../../../testing/render.tsx";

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
