/** @jest-environment happy-dom */
import { describe, expect, test } from "bun:test";
import { screen } from "@testing-library/react";
import { SignIn } from "../components/sign-in.tsx";
import { show } from "../../../testing/render.tsx";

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
