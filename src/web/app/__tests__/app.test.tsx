/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { type Api } from "../../lib/api.ts";
import { App } from "../app.tsx";
import { newFeed } from "../../utils/rule-config.ts";
import { rule } from "../../../../test/helpers.ts";
import { consoleProblems, stubApi } from "../../testing/render.tsx";

describe("CalendarPage", () => {
  const api = stubApi({
    accounts: async () => [
      {
        id: "g",
        provider: "google",
        name: "me@example.com",
        problem: null,
        calendars: [
          { id: "private", name: "Private", color: null, writable: true },
        ],
      },
    ],
    rules: async () => [
      {
        id: "r1",
        config: rule({
          name: "Work for the family",
          sources: ["private"],
          destinations: ["private2"],
        }),
        nextRunAt: 0,
        cleanup: null,
        copies: 3,
        lastRun: null,
      },
    ],
    feeds: async () => [
      {
        id: "f1",
        url: "http://localhost/feeds/x.ics",
        config: {
          ...newFeed("UTC"),
          name: "Family overview",
          sources: ["private"],
        },
      },
    ],
  });

  async function open(path: string, using: Api = api) {
    cleanup();
    window.history.replaceState(null, "", path);
    await act(async () => void render(<App api={using} language="en" />));
  }

  test.each([
    ["/", "Calendar Sync"],
    ["/accounts", "Calendars and accounts"],
    ["/rules/new", "New rule"],
    ["/rules/r1", "Work for the family"],
    ["/ical/new", "New iCal feed"],
    ["/ical/f1", "Family overview"],
    ["/history", "Sync history"],
    ["/settings", "Settings"],
  ])("%s opens its panel", async (path, heading) => {
    await open(path);
    expect(
      await screen.findByRole("heading", { level: 1, name: heading }),
    ).toBeTruthy();
    // The calendar stays.
    expect(screen.getByRole("main")).toBeTruthy();
  });

  test("every panel renders without warnings", async () => {
    for (const path of [
      "/",
      "/accounts",
      "/rules/r1",
      "/ical/f1",
      "/history",
    ]) {
      await open(path);
      await screen.findByRole("heading", { level: 1 });
    }
    // Filters, conditions and the condition menu.
    await open("/rules/r1");
    fireEvent.click(await screen.findByRole("button", { name: "Add filter" }));
    fireEvent.click(screen.getByRole("button", { name: "Add condition" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Weekday" }));
    // React and Griffel warn in development only, which is how unit tests run.
    expect(consoleProblems).toEqual([]);
  });

  test("people who are not signed in see the sign-in page", async () => {
    await open("/accounts", stubApi({ me: async () => null }));
    expect(
      await screen.findByRole("link", { name: "Sign in with Test" }),
    ).toBeTruthy();
  });
});
