/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ProblemError } from "../../../lib/api.ts";
import { SettingsPanel } from "../components/settings-panel.tsx";
import type { Settings } from "../../../lib/settings.ts";
import { show, spy, stubApi } from "../../../testing/render.tsx";

describe("SettingsPanel", () => {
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
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe("dark"),
    );
    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe("light"),
    );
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
