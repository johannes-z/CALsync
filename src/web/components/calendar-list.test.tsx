/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import { CalendarList } from "./calendar-list.tsx";
import { show } from "../testing/render.tsx";
import { present } from "../../../test/helpers.ts";

describe("CalendarList", () => {
  test("groups calendars by account and switches each one", async () => {
    function Harness() {
      const [hidden, setHidden] = useState<string[]>([]);
      return (
        <CalendarList
          calendars={[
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
          ]}
          hidden={hidden}
          onToggle={(id) =>
            setHidden((ids) =>
              ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
            )
          }
        />
      );
    }
    await show(<Harness />);
    // Grouped by account, so that many calendars stay readable.
    const groups = screen.getAllByRole("group");
    expect(groups.map((group) => group.getAttribute("aria-label"))).toEqual([
      "Outlook feed",
      "me@example.com",
    ]);
    expect(within(present(groups[0])).getByText("Read only")).toBeTruthy();
    expect(
      within(present(groups[1])).queryByText("me@example.com", {
        selector: "span span",
      }),
    ).toBeNull();
    const toggle = screen.getByRole("switch", {
      name: "Show Work",
    }) as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    expect(toggle.checked).toBe(false);
    expect(
      (screen.getByRole("switch", { name: "Show Private" }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    fireEvent.click(toggle);
    expect(toggle.checked).toBe(true);
  });
});
