import { expect, test } from "bun:test";
import { createApp } from "../src/server/app.ts";
import { loadConfig } from "../src/server/config.ts";
import { Vault } from "../src/server/crypto.ts";
import { openDatabase } from "../src/server/db.ts";
import { Synchronizer } from "../src/server/sync.ts";
import { testConfig } from "./helpers.ts";

test("a sign-in provider that cannot be reached sends people back with an explanation", async () => {
  const { error } = console;
  console.error = () => {};
  try {
    // Nothing listens on port 9.
    const config = loadConfig(testConfig("http://127.0.0.1:9"));
    const db = openDatabase(":memory:");
    const services = {
      config,
      db,
      vault: await Vault.create(config.secretKey),
    };
    const app = createApp(services, new Synchronizer(services));
    const response = await app.handle(
      new Request("http://localhost:3999/auth/login/test"),
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3999/?error=provider-unreachable",
    );
  } finally {
    console.error = error;
  }
});

test("a callback without the login cookie says so, and logs why", async () => {
  const logged: string[] = [];
  const { error } = console;
  console.error = (line: string) => logged.push(line);
  try {
    const config = loadConfig(testConfig("http://127.0.0.1:9"));
    const db = openDatabase(":memory:");
    const services = {
      config,
      db,
      vault: await Vault.create(config.secretKey),
    };
    const app = createApp(services, new Synchronizer(services));
    const response = await app.handle(
      new Request("http://localhost:3999/auth/callback?code=c&state=s"),
    );
    expect(response.headers.get("location")).toBe(
      "http://localhost:3999/?error=login-cookie",
    );
    expect(JSON.parse(logged[0] ?? "{}")).toMatchObject({
      event: "login-error",
      step: "cookie",
      message: "No login cookie. Is the app open at http://localhost:3999?",
    });
  } finally {
    console.error = error;
  }
});
