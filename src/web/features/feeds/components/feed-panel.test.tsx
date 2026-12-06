/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { FeedPanel } from "./feed-panel.tsx";
import { newFeed } from "../../../utils/rule-config.ts";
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
        initial={feed.config}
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
        initial={feed.config}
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

  test("groups the calendars by account", async () => {
    await show(
      <FeedPanel
        feed={null}
        initial={newFeed("Europe/Vienna")}
        calendars={calendars}
        preview={null}
        onDraft={() => {}}
        onSave={async () => {}}
        onNewLink={async () => {}}
        onDelete={async () => {}}
      />,
    );
    const google = screen.getByRole("group", { name: "me@example.com" });
    expect(within(google).getAllByRole("checkbox")).toHaveLength(2);
    expect(
      within(google).getByRole("checkbox", { name: "Family" }),
    ).toBeTruthy();
    const feed = screen.getByRole("group", { name: "Outlook feed" });
    expect(within(feed).getByRole("checkbox", { name: "Work" })).toBeTruthy();
  });
});
