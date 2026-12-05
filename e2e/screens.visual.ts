/**
 * Screenshots of every screen in the UI plan, compared with approved images in e2e/screenshots.
 * After an intended change of the look, run `bun run test:visual --update-snapshots` and review the images.
 */
import type { Page } from "@playwright/test";
import {
  connectGoogle,
  expect,
  expireAccount,
  google,
  seedWeek,
  setFeed,
  test,
  WORK,
} from "./fixtures.ts";

/** Times of past syncs depend on how long a test took. */
const changing = (page: Page) => [page.getByTestId("relative-time")];

async function screenshot(page: Page, name: string) {
  // Fonts settle after loading, and the pointer must not leave a hover behind.
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot(`${name}.png`, { mask: changing(page) });
}

async function ruleWithFilters(page: Page) {
  await page.goto("/rules/new");
  await page.getByLabel("Rule name").fill("Work for the family");
  await page.getByRole("combobox", { name: "Copy from" }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Outlook feed/ }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("combobox", { name: "Copy to" }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Work copy/ }).click();
  await page.keyboard.press("Escape");
  await page.getByLabel("Event name").fill("work: {event_name}");
  await page.getByRole("button", { name: "Add filter" }).click();
  await page.getByRole("radio", { name: "All conditions" }).click();
  await page.getByRole("button", { name: "Add condition" }).click();
  await page.getByRole("menuitem", { name: "Weekday" }).click();
  await page.getByRole("checkbox", { name: "Fri" }).click();
  await page.getByRole("button", { name: "Add condition" }).click();
  await page.getByRole("menuitem", { name: "Start time" }).click();
  await page
    .getByLabel("Start time comparison")
    .selectOption({ label: "after" });
  await page.getByLabel("Start time value").fill("15:00");
  await page.getByRole("main").getByRole("button", { name: "Next" }).click();
  await expect(
    page.getByRole("main").getByText(/Preview: \d+ of \d+/),
  ).toBeVisible();
}

test.describe("dark", () => {
  test("sign in", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "Sign in with Test" }),
    ).toBeVisible();
    await screenshot(page, "sign-in");
  });

  test("week", async ({ page }) => {
    await seedWeek(page);
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: /Lunch with grandparents/ }),
    ).toBeVisible();
    await screenshot(page, "week");
  });

  test("event details", async ({ page }) => {
    await seedWeek(page);
    await page.goto("/");
    await page.getByRole("button", { name: /Customer call/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await screenshot(page, "event-details");
  });

  test("month", async ({ page }) => {
    await seedWeek(page);
    await page.goto("/");
    await page.getByRole("tab", { name: "Month" }).click();
    await expect(page.getByText("December 2026")).toBeVisible();
    await screenshot(page, "month");
  });

  test("calendars and accounts", async ({ page }) => {
    await seedWeek(page);
    await connectGoogle(page, "blocker@example.com");
    await expireAccount("blocker@example.com");
    await page.goto("/accounts");
    await expect(page.getByText("Login expired")).toBeVisible();
    await screenshot(page, "accounts");
  });

  test("rule with preview", async ({ page }) => {
    await seedWeek(page);
    await ruleWithFilters(page);
    await page.getByRole("button", { name: "Done" }).click();
    await screenshot(page, "rule");
  });

  test("filter editor", async ({ page }) => {
    await seedWeek(page);
    await ruleWithFilters(page);
    await screenshot(page, "filter");
  });

  test("adding a condition", async ({ page }) => {
    await seedWeek(page);
    await ruleWithFilters(page);
    await page.getByRole("button", { name: "Add condition" }).click();
    await expect(page.getByRole("menu")).toBeVisible();
    await screenshot(page, "add-condition");
  });

  test("iCal feed", async ({ page }) => {
    await seedWeek(page);
    await page.goto("/ical/new");
    await page.getByLabel("Feed name").fill("Family overview");
    await page.getByRole("checkbox", { name: /Outlook feed/ }).check();
    await page.getByRole("checkbox", { name: /Family/ }).check();
    await page.getByLabel("Event name").fill("{calendar_name}: {event_name}");
    await expect(
      page.getByRole("main").getByRole("button", { name: /Family: Choir/ }),
    ).toBeVisible();
    await screenshot(page, "feed");
  });

  test("sync history waiting for confirmation", async ({ page }) => {
    await seedWeek(page);
    await page.goto("/rules/new");
    await page.getByLabel("Rule name").fill("Block work time");
    await page.getByRole("combobox", { name: "Copy from" }).click();
    await page.getByRole("menuitemcheckbox", { name: /^Outlook feed/ }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("combobox", { name: "Copy to" }).click();
    await page.getByRole("menuitemcheckbox", { name: /^Work copy/ }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Save rule" }).click();
    await expect
      .poll(async () => (await google.events("Work copy")).length)
      .toBe(WORK.length - 1);
    await setFeed(WORK.slice(0, 5));
    await page.getByRole("link", { name: /Block work time/ }).click();
    await page.getByRole("button", { name: "Sync now" }).click();
    await page.goto("/history");
    await expect(page.getByRole("status")).toBeVisible();
    await screenshot(page, "history");
  });

  test("settings", async ({ page }) => {
    await seedWeek(page);
    await page.goto("/settings");
    await expect(
      page.getByRole("heading", { level: 1, name: "Settings" }),
    ).toBeVisible();
    await screenshot(page, "settings");
  });
});

test.describe("light", () => {
  test.use({ colorScheme: "light" });

  test("sign in", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "Sign in with Test" }),
    ).toBeVisible();
    await screenshot(page, "sign-in-light");
  });

  test("week", async ({ page }) => {
    await seedWeek(page);
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: /Lunch with grandparents/ }),
    ).toBeVisible();
    await screenshot(page, "week-light");
  });

  test("filter editor", async ({ page }) => {
    await seedWeek(page);
    await ruleWithFilters(page);
    await screenshot(page, "filter-light");
  });
});

test.describe("phone", () => {
  // Phones have scrollbars that take no room.
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("week", async ({ page }) => {
    await seedWeek(page);
    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: "Calendar Sync" }),
    ).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot("phone-week.png", {
      fullPage: true,
      mask: changing(page),
    });
  });

  test("rule", async ({ page }) => {
    await seedWeek(page);
    await ruleWithFilters(page);
    await page.getByRole("button", { name: "Done" }).click();
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot("phone-rule.png", {
      fullPage: true,
      mask: changing(page),
    });
  });
});
