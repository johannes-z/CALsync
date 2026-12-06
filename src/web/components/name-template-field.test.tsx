/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { fireEvent, screen } from "@testing-library/react";
import { NameTemplateField } from "./name-template-field.tsx";
import { show, spy } from "../testing/render.tsx";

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
        value="work: {event_name} _ {calendar_name} _ {email}"
        onChange={() => {}}
        example={{
          title: "Weekly planning",
          calendar: "Outlook",
          email: "me@example.com",
        }}
      />,
    );
    expect(screen.getByText("Weekly planning")).toBeTruthy();
    expect(
      screen.getByText("work: Weekly planning _ Outlook _ me@example.com"),
    ).toBeTruthy();
  });

  test("says when there is no event to preview", async () => {
    await show(<NameTemplateField value="{event_name}" onChange={() => {}} />);
    expect(screen.getByText("No event to preview")).toBeTruthy();
  });
});
