/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { ProblemError } from "../../src/web/lib/api.ts";
import { AccountsPanel } from "../../src/web/features/accounts/components/accounts-panel.tsx";
import { FeedForm } from "../../src/web/features/accounts/components/feed-form.tsx";
import { show, spy } from "./render.tsx";

const accounts = [
  {
    id: "g1",
    provider: "google" as const,
    name: "johannes@example.com",
    problem: null,
    calendars: [
      { id: "c1", name: "Private", color: "#7bd148", writable: true },
      { id: "c2", name: "Holidays", color: null, writable: false },
    ],
  },
  {
    id: "g2",
    provider: "google" as const,
    name: "blocker@example.com",
    problem: { code: "googleLogin" as const, params: {} },
    calendars: [{ id: "c3", name: "Primary", color: null, writable: true }],
  },
  {
    id: "f1",
    provider: "ics" as const,
    name: "Outlook feed",
    problem: null,
    calendars: [{ id: "c4", name: "Work", color: null, writable: false }],
  },
];

describe("AccountsPanel", () => {
  test("lists each account with its calendars and whether they can be written", async () => {
    await show(
      <AccountsPanel
        accounts={accounts}
        onRemove={async () => {}}
        onRefresh={async () => {}}
        onColor={async () => {}}
        onAddFeed={async () => {}}
      />,
    );
    const first = screen.getByRole("region", { name: "johannes@example.com" });
    expect(within(first).getByText("Connected")).toBeTruthy();
    expect(within(first).getByText("Read and write")).toBeTruthy();
    expect(within(first).getByText("Read only")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Connect a Google account" })
        .getAttribute("href"),
    ).toBe("/auth/google");
  });

  test("an expired login offers Reconnect", async () => {
    await show(
      <AccountsPanel
        accounts={accounts}
        onRemove={async () => {}}
        onRefresh={async () => {}}
        onColor={async () => {}}
        onAddFeed={async () => {}}
      />,
    );
    const expired = screen.getByRole("region", { name: "blocker@example.com" });
    expect(within(expired).getByText("Login expired")).toBeTruthy();
    expect(
      within(expired)
        .getByRole("link", { name: "Reconnect blocker@example.com" })
        .getAttribute("href"),
    ).toBe("/auth/google");
    const fine = screen.getByRole("region", { name: "johannes@example.com" });
    expect(within(fine).queryByRole("link", { name: /Reconnect/ })).toBeNull();
  });

  test("removing asks first, then shows why it failed", async () => {
    const onRemove = spy<[string], Promise<void>>(() =>
      Promise.reject(
        new ProblemError({
          code: "accountInUse",
          params: { name: "Work for the family" },
        }),
      ),
    );
    await show(
      <AccountsPanel
        accounts={accounts}
        onRemove={onRemove}
        onRefresh={async () => {}}
        onColor={async () => {}}
        onAddFeed={async () => {}}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Remove Outlook feed" }),
    );
    expect(onRemove.calls).toEqual([]);
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(onRemove.calls).toEqual([["f1"]]);
    expect(
      await screen.findByText('"Work for the family" still uses this account.'),
    ).toBeTruthy();
  });
});

describe("AccountsPanel refresh", () => {
  test("reads an account's calendars again, and shows why it failed", async () => {
    const onRefresh = spy<[string], Promise<void>>(() =>
      Promise.reject(new ProblemError({ code: "googleBusy", params: {} })),
    );
    await show(
      <AccountsPanel
        accounts={accounts}
        onRemove={async () => {}}
        onRefresh={onRefresh}
        onColor={async () => {}}
        onAddFeed={async () => {}}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Refresh Outlook feed" }),
    );
    expect(onRefresh.calls).toEqual([["f1"]]);
    expect(
      await screen.findByText(
        "Google did not respond or is limiting requests.",
      ),
    ).toBeTruthy();
  });
});

describe("AccountsPanel colors", () => {
  test("a feed's calendar gets a color picked, a Google calendar keeps Google's", async () => {
    const onColor = spy<[string, string], Promise<void>>(async () => {});
    await show(
      <AccountsPanel
        accounts={accounts}
        onRemove={async () => {}}
        onRefresh={async () => {}}
        onColor={onColor}
        onAddFeed={async () => {}}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Color of Private" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Color of Work" }));
    const picker = await screen.findByRole("radiogroup", {
      name: "Color of Work",
    });
    fireEvent.click(within(picker).getByRole("radio", { name: "Tomato" }));
    expect(onColor.calls).toEqual([["c4", "#d50000"]]);
  });
});

describe("FeedForm", () => {
  test("adds a feed with its name and address", async () => {
    const onAdd = spy<[string, string], Promise<void>>(async () => {});
    await show(<FeedForm onAdd={onAdd} />);
    const add = screen.getByRole("button", {
      name: "Add feed",
    }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Outlook feed" },
    });
    fireEvent.change(screen.getByLabelText("Feed address"), {
      target: { value: "https://outlook.example/feed.ics" },
    });
    fireEvent.click(add);
    await waitFor(() =>
      expect(onAdd.calls).toEqual([
        ["Outlook feed", "https://outlook.example/feed.ics"],
      ]),
    );
    // The form is emptied for the next feed.
    await waitFor(() =>
      expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
        "",
      ),
    );
  });

  test("shows the server's error and keeps what was typed", async () => {
    await show(
      <FeedForm
        onAdd={() =>
          Promise.reject(
            new ProblemError({ code: "feedUnreachable", params: {} }),
          )
        }
      />,
    );
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Outlook feed" },
    });
    fireEvent.change(screen.getByLabelText("Feed address"), {
      target: { value: "https://down.example/feed.ics" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add feed" }));
    expect(
      await screen.findByText("The feed server could not be reached."),
    ).toBeTruthy();
    expect(
      (screen.getByLabelText("Feed address") as HTMLInputElement).value,
    ).toBe("https://down.example/feed.ics");
  });

  test("shows errors in German for German browsers", async () => {
    await show(
      <FeedForm
        onAdd={() =>
          Promise.reject(new ProblemError({ code: "feedSize", params: {} }))
        }
      />,
      "de",
    );
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Feed" },
    });
    fireEvent.change(screen.getByLabelText("Feed-Adresse"), {
      target: { value: "https://big.example/feed.ics" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Feed hinzufügen" }));
    expect(
      await screen.findByText("Der Feed ist größer als 20 MB."),
    ).toBeTruthy();
  });
});
