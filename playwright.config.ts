import { defineConfig, devices } from "@playwright/test";
import { APP_PORT } from "./e2e/ports.ts";

export default defineConfig({
  testDir: "e2e",
  // Not *.spec.ts or *.test.ts, which `bun test` would pick up.
  projects: [
    { name: "e2e", testMatch: "*.e2e.ts" },
    { name: "visual", testMatch: "*.visual.ts" },
  ],
  // All tests share one server and the stand-in Google calendars.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  timeout: 30_000,
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.002,
      animations: "disabled",
      caret: "hide",
    },
  },
  snapshotPathTemplate: "e2e/screenshots/{arg}{ext}",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${APP_PORT}`,
    viewport: { width: 1440, height: 980 },
    locale: "en-GB",
    timezoneId: "Europe/Vienna",
    colorScheme: "dark",
    trace: "retain-on-failure",
    // Playwright hides scrollbars, which then hides the layout shifts they cause.
    launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
  },
  webServer: {
    command: "bun e2e/server.ts",
    env: { NODE_ENV: "production" },
    url: `http://localhost:${APP_PORT}/health`,
    reuseExistingServer: !process.env.CI,
    stdout: "ignore",
  },
});
