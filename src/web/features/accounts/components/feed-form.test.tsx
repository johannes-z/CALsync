/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ProblemError } from "../../../lib/api.ts";
import { FeedForm } from "./feed-form.tsx";
import { show, spy } from "../../../testing/render.tsx";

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
