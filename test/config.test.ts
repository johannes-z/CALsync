import { describe, expect, test } from "bun:test";
import { loadConfig } from "../src/server/config.ts";
import { testConfig } from "./helpers.ts";

const withIssuer = (issuer: string, emails?: string) =>
  loadConfig({
    ...testConfig("http://localhost"),
    AUTH_TEST_ISSUER: issuer,
    AUTH_TEST_ALLOWED_EMAILS: emails,
  });

test("your own login provider needs no list of people", () => {
  expect(
    withIssuer("https://auth.example.com").loginProviders[0]?.allowedEmails,
  ).toBeNull();
});

test.each([
  "https://accounts.google.com",
  "https://login.microsoftonline.com/common/v2.0",
])(
  "%s is left out without a list, as anyone has an account there",
  (issuer) => {
    const config = withIssuer(issuer);
    expect(config.loginProviders).toEqual([]);
    expect(config.skippedProviders).toEqual([
      {
        id: "test",
        reason: expect.stringContaining("AUTH_TEST_ALLOWED_EMAILS"),
      },
    ]);
    expect(
      withIssuer(issuer, "Me@example.com").loginProviders[0]?.allowedEmails,
    ).toEqual(["me@example.com"]);
  },
);

describe("incomplete sign-in providers", () => {
  const google = {
    AUTH_GOOGLE_ISSUER: "https://accounts.google.com",
    AUTH_GOOGLE_CLIENT_ID: "id",
    AUTH_GOOGLE_CLIENT_SECRET: "secret",
    AUTH_GOOGLE_ALLOWED_EMAILS: "me@example.com",
  };

  test("are left out, and the complete ones still work", () => {
    const config = loadConfig({
      ...testConfig("http://localhost"),
      ...google,
      AUTH_PROVIDERS: "authelia, google",
      AUTH_AUTHELIA_ISSUER: "https://auth.example.com",
      AUTH_AUTHELIA_CLIENT_ID: "",
    });
    expect(config.loginProviders.map(({ id }) => id)).toEqual(["google"]);
    expect(config.skippedProviders).toEqual([
      { id: "authelia", reason: "AUTH_AUTHELIA_CLIENT_ID is not set" },
    ]);
  });

  test("with an address that is not one, are left out", () => {
    const config = loadConfig({
      ...testConfig("http://localhost"),
      AUTH_TEST_ISSUER: "auth.example.com",
    });
    expect(config.loginProviders).toEqual([]);
    expect(config.skippedProviders[0]?.reason).toContain("AUTH_TEST_ISSUER");
  });

  test("do not stop the server when none is set up", () => {
    const { AUTH_PROVIDERS: _, ...rest } = testConfig("http://localhost");
    expect(loadConfig(rest).loginProviders).toEqual([]);
  });
});
