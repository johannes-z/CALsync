/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { type Api, ProblemError, type Run } from "../../src/web/lib/api.ts";
import { App } from "../../src/web/app/app.tsx";
import { FeedPanel } from "../../src/web/features/feeds/components/feed-panel.tsx";
import { HistoryPanel } from "../../src/web/features/history/components/history-panel.tsx";
import { SettingsPanel } from "../../src/web/features/settings/components/settings-panel.tsx";
import type { Settings } from "../../src/web/lib/settings.ts";
import { SignIn } from "../../src/web/features/auth/components/sign-in.tsx";
import { newFeed } from "../../src/web/utils/rule-config.ts";
import { rule } from "../helpers.ts";
import { consoleProblems, show, spy, stubApi } from "./render.tsx";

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
    id: "family",
    name: "Family",
    account: "me@example.com",
    writable: true,
    color: "#fad165",
  },
];

describe("FeedPanel", () => {
  const feed = {
    id: "f1",
    url: "https://calendar.example.com/feeds/k3Xv9qT.ics",
    config: {
      ...newFeed("Europe/Vienna"),
      name: "Family overview",
      sources: ["work", "family"],
    },
  };

  test("copies the link", async () => {
    const written: string[] = [];
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => void written.push(text) },
      configurable: true,
    });
    await show(
      <FeedPanel
        feed={feed}
        calendars={calendars}
        preview={null}
        onDraft={() => {}}
        onSave={async () => {}}
        onNewLink={async () => {}}
        onDelete={async () => {}}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "Family overview" }),
    ).toBeTruthy();
    expect(screen.getByText(feed.url)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    await waitFor(() => expect(written).toEqual([feed.url]));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
  });

  test("confirms before replacing the link", async () => {
    const onNewLink = spy(async () => {});
    await show(
      <FeedPanel
        feed={feed}
        calendars={calendars}
        preview={null}
        onDraft={() => {}}
        onSave={async () => {}}
        onNewLink={onNewLink}
        onDelete={async () => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Create new link" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/Everyone who has the old link loses access/),
    ).toBeTruthy();
    expect(onNewLink.calls).toHaveLength(0);
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Create new link" }),
    );
    await waitFor(() => expect(onNewLink.calls).toHaveLength(1));
  });

  test("a new feed has no link until it is saved, and saves the chosen calendars", async () => {
    const onSave = spy<[unknown], Promise<void>>(async () => {});
    await show(
      <FeedPanel
        feed={null}
        initial={newFeed("Europe/Vienna")}
        calendars={calendars}
        preview={null}
        onDraft={() => {}}
        onSave={onSave}
        onNewLink={async () => {}}
        onDelete={async () => {}}
      />,
    );
    expect(screen.getByRole("heading", { name: "New iCal feed" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copy link" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Feed name"), {
      target: { value: "Family overview" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /Work/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Family/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save feed" }));
    await waitFor(() => expect(onSave.calls).toHaveLength(1));
    expect(onSave.calls[0]?.[0]).toMatchObject({
      name: "Family overview",
      sources: ["work", "family"],
    });
  });
});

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

describe("SignIn", () => {
  test("offers each login provider", async () => {
    await show(
      <SignIn
        providers={[
          { id: "authelia", label: "Authelia" },
          { id: "google", label: "Google" },
        ]}
      />,
    );
    expect(
      screen
        .getByRole("link", { name: "Sign in with Authelia" })
        .getAttribute("href"),
    ).toBe("/auth/login/authelia");
    expect(
      screen
        .getByRole("link", { name: "Sign in with Google" })
        .getAttribute("href"),
    ).toBe("/auth/login/google");
  });

  test("says when no sign-in is set up", async () => {
    await show(<SignIn providers={[]} />);
    expect(screen.getByText(/No sign-in is set up/)).toBeTruthy();
  });

  test("explains why a sign-in failed", async () => {
    await show(
      <SignIn
        providers={[{ id: "test", label: "Test" }]}
        error="not-allowed"
      />,
    );
    expect(
      screen.getByText(
        "This account may not use this app. Ask its administrator to add your email.",
      ),
    ).toBeTruthy();
  });
});

describe("SettingsPanel", () => {
  /** Shows the panel with an API that records what is saved to the account. */
  async function open(settings: Partial<Settings> = {}) {
    const saved = spy<[Settings], Promise<void>>(async () => {});
    await show(
      <SettingsPanel />,
      "en",
      settings,
      stubApi({ saveSettings: saved }),
    );
    return saved;
  }

  test("changes the language at once, and saves it to the account", async () => {
    const saved = await open();
    expect(
      screen.getByRole("heading", { level: 1, name: "Settings" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Deutsch" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Einstellungen" }),
    ).toBeTruthy();
    expect(saved.calls.at(-1)?.[0]).toMatchObject({ language: "de" });
    expect(document.documentElement.lang).toBe("de");
  });

  test("changes the theme at once, and saves it to the account", async () => {
    const saved = await open();
    expect(
      screen
        .getByRole("radio", { name: "System" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(saved.calls.at(-1)?.[0]).toEqual({
      weekStart: 1,
      theme: "light",
      language: null,
    });
  });

  test("shows the account's settings, and saves the first day of the week", async () => {
    const saved = await open({ weekStart: 6 });
    expect(
      screen
        .getByRole("radio", { name: "Saturday" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Sunday" }));
    await waitFor(() =>
      expect(saved.calls.at(-1)?.[0]).toMatchObject({ weekStart: 0 }),
    );
  });

  test("says when saving failed", async () => {
    await show(
      <SettingsPanel />,
      "en",
      {},
      stubApi({
        saveSettings: () =>
          Promise.reject(new ProblemError({ code: "googleBusy", params: {} })),
      }),
    );
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(
      await screen.findByText(
        "Google did not respond or is limiting requests.",
      ),
    ).toBeTruthy();
  });
});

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
