import type { Page } from "@playwright/test";
import { webDarkTheme, webLightTheme } from "@fluentui/react-components";
import {
  addFeed,
  connectGoogle,
  expect,
  google,
  seedWeek,
  setFeed,
  signIn,
  rgb,
  test,
  WORK,
} from "./fixtures.ts";
import { present } from "../test/helpers.ts";

/** The calendar area, as opposed to the side panel. */
const calendar = (page: Page) => page.getByRole("main");

async function createRule(page: Page, name = "Work for the family") {
  await page.goto("/rules/new");
  await page.getByLabel("Rule name").fill(name);
  await page.getByRole("combobox", { name: "Copy from" }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Outlook feed/ }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("combobox", { name: "Copy to" }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Work copy/ }).click();
  await page.keyboard.press("Escape");
}

/** Copies are made in the background, so tests wait for them. */
const copiesOf = (calendar: string) => async () =>
  (await google.events(calendar)).length;

test("the tab shows the app's icon", async ({ page }) => {
  await signIn(page);
  const href = await page.locator('link[rel="icon"]').getAttribute("href");
  if (!href) throw new Error("The page links no icon");
  const icon = await page.request.get(href);
  expect(icon.ok()).toBe(true);
  expect(icon.headers()["content-type"]).toContain("image/svg+xml");
});

test("signs in, and refuses a person who is not on the allowlist", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await expect(
    page.getByRole("link", { name: "Calendars and accounts" }),
  ).toBeVisible();

  const stranger = await browser.newPage();
  await stranger.clock.setFixedTime(new Date("2026-12-04T13:20:00Z"));
  await fetch("http://localhost:3102/person", {
    method: "POST",
    body: JSON.stringify({
      sub: "x",
      email: "stranger@example.com",
      name: "Stranger",
    }),
  });
  await stranger.goto("/");
  await stranger.getByRole("link", { name: "Sign in with Test" }).click();
  await expect(
    stranger.getByText("This account may not use this app.", { exact: false }),
  ).toBeVisible();
  await expect(
    stranger.getByRole("link", { name: "Sign in with Test" }),
  ).toBeVisible();
  await stranger.close();
});

test("connects Google and adds a feed, then shows their events", async ({
  page,
}) => {
  await seedWeek(page);
  await page.goto("/");
  for (const title of [
    "Haircut",
    "Sprint review",
    "Christmas market",
    "Lunch with grandparents",
  ])
    await expect(
      calendar(page).getByRole("button", { name: new RegExp(title) }),
    ).toBeVisible();
  // The calendars of both accounts can be hidden.
  await page.getByRole("switch", { name: "Show Outlook feed" }).click();
  await expect(
    calendar(page).getByRole("button", { name: /Sprint review/ }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    calendar(page).getByRole("button", { name: /Haircut/ }),
  ).toBeVisible();
  await expect(
    calendar(page).getByRole("button", { name: /Sprint review/ }),
  ).toHaveCount(0);
});

test("a filter with a regex and an event name change the calendar preview", async ({
  page,
}) => {
  await seedWeek(page);
  await createRule(page);
  await calendar(page).getByRole("button", { name: "Next" }).click();
  await expect(
    calendar(page).getByText(/Preview: \d+ of \d+ events are copied/),
  ).toBeVisible();
  // The default filter leaves out free events.
  await expect(
    calendar(page).getByRole("button", {
      name: /Home office.*Not copied: filter 1/,
    }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Add filter" }).click();
  await page.getByRole("button", { name: "Add condition" }).click();
  await page.getByRole("menuitem", { name: "Title" }).click();
  await page
    .getByLabel("Title comparison")
    .selectOption({ label: "matches regex" });
  await page.getByLabel("Title value").fill("^(focus time|lunch)\\b");
  await expect(
    calendar(page).getByRole("button", {
      name: /Focus time.*Not copied: filter 2/,
    }),
  ).toBeVisible();
  await expect(
    calendar(page).getByRole("button", { name: /Lunch.*Not copied: filter 2/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();

  await page.getByLabel("Event name").fill("work: {event_name}");
  await expect(
    calendar(page).getByRole("button", { name: /work: Weekly planning/ }),
  ).toBeVisible();
  await expect(page.getByText("work: Design review")).toBeVisible();
});

test("saves a rule, syncs it, and the copies appear in the destination", async ({
  page,
}) => {
  await seedWeek(page);
  await createRule(page);
  await page.getByLabel("Event name").fill("Work");
  await page.getByRole("button", { name: "Save rule" }).click();
  await expect(
    page.getByRole("link", { name: /Work for the family/ }),
  ).toBeVisible();
  // All work events but the free one.
  await expect.poll(copiesOf("Work copy")).toBe(WORK.length - 1);
  const copies = await google.events("Work copy");
  expect(new Set(copies.map((copy) => copy.summary))).toEqual(
    new Set(["Work"]),
  );
  // Copies are not shown again in the calendar.
  await page.goto("/");
  await expect(
    calendar(page).getByRole("button", { name: /^Work/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /Work for the family.*12 copies/ }),
  ).toBeVisible();

  await page.getByRole("link", { name: /Work for the family/ }).click();
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByRole("status")).toHaveText("Synced. No changes.");
});

test("creates an iCal feed and its link serves the events", async ({
  page,
}) => {
  await seedWeek(page);
  await page.goto("/");
  await page.getByRole("link", { name: "New iCal feed" }).click();
  await page.getByLabel("Feed name").fill("Family overview");
  await page.getByRole("checkbox", { name: /Private/ }).check();
  await page.getByRole("checkbox", { name: /Family/ }).check();
  await page.getByLabel("Event name").fill("{calendar_name}: {event_name}");
  await expect(
    calendar(page).getByRole("button", { name: /Family: Choir/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save feed" }).click();

  await page.getByRole("link", { name: /Family overview/ }).click();
  const link = present(await page.getByTestId("feed-link").textContent());
  expect(link).toMatch(/^http:\/\/localhost:3100\/feeds\/.+\.ics$/);
  const ics = await (await page.request.get(link)).text();
  expect(ics).toContain("SUMMARY:Family: Choir");
  expect(ics).toContain("SUMMARY:Private: Haircut");
  expect(ics).not.toContain("Sprint review");

  // A new link locks out the old one.
  await page.getByRole("button", { name: "Create new link" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create new link" })
    .click();
  await expect(page.getByTestId("feed-link")).not.toHaveText(link);
  expect((await page.request.get(link)).status()).toBe(404);
});

test("deleting a rule deletes all its copies", async ({ page }) => {
  await seedWeek(page);
  await createRule(page);
  await page.getByRole("button", { name: "Save rule" }).click();
  await expect.poll(copiesOf("Work copy")).toBe(WORK.length - 1);
  // A copy by someone else in the same calendar stays.
  await google.add("Work copy", "mine", {
    summary: "Mine",
    start: "2026-12-10 08:00",
    end: "2026-12-10 09:00",
  });

  await page.getByRole("link", { name: /Work for the family/ }).click();
  await page.getByRole("button", { name: "Delete rule" }).click();
  await page.getByRole("button", { name: "Delete rule and copies" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "CALsync" }),
  ).toBeVisible();
  await expect.poll(copiesOf("Work copy")).toBe(1);
  await expect(
    page.getByRole("link", { name: /Work for the family/ }),
  ).toHaveCount(0);
});

test("stops a mass deletion until it is confirmed", async ({ page }) => {
  await seedWeek(page);
  await createRule(page);
  await page.getByRole("button", { name: "Save rule" }).click();
  await expect.poll(copiesOf("Work copy")).toBe(12);

  // Copies of events that have ended stay, so only the 7 later ones would go.
  await setFeed(WORK.slice(0, 5));
  await page.getByRole("link", { name: /Work for the family/ }).click();
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByText(/would delete 7 of \d+ copies/)).toBeVisible();
  expect(await copiesOf("Work copy")()).toBe(12);

  await page.goto("/history");
  const question = page.getByRole("status");
  await expect(question).toContainText(
    "Work for the family is paused for your OK.",
  );
  await question.getByRole("button", { name: "Delete 7 copies" }).click();
  await expect.poll(copiesOf("Work copy")).toBe(5);
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("works on a phone-sized screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedWeek(page);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "CALsync" }),
  ).toBeVisible();
  await expect(
    calendar(page).getByRole("button", { name: /Pick up bike/ }),
  ).toBeAttached();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  expect(overflow).toBeLessThanOrEqual(390);

  await page.getByRole("link", { name: "Calendars and accounts" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Calendars and accounts" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back" }).click();
  await calendar(page).getByRole("tab", { name: "Month" }).click();
  await expect(calendar(page).getByText("December 2026")).toBeVisible();
});

test("a second user sees none of the first user's things", async ({
  page,
  browser,
}) => {
  await seedWeek(page);
  await createRule(page);
  await page.getByRole("button", { name: "Save rule" }).click();

  const other = await browser.newPage();
  await other.clock.setFixedTime(new Date("2026-12-04T13:20:00Z"));
  await signIn(other, "other@example.com");
  await expect(
    other.getByRole("link", { name: /Work for the family/ }),
  ).toHaveCount(0);
  await other.goto("/accounts");
  await expect(other.getByRole("region")).toHaveCount(0);
  await connectGoogle(other, "other@example.com");
  await addFeed(other, "Other feed");
  await other.close();
});

test("refreshing an account shows calendars added and removed at Google", async ({
  page,
}) => {
  await seedWeek(page);
  await google.addCalendar("Holidays");
  await google.removeCalendar("Family");
  await page.goto("/accounts");
  const account = page.getByRole("region", { name: "me@example.com" });
  await expect(account.getByText("Family")).toBeVisible();
  await account.getByRole("button", { name: "Refresh me@example.com" }).click();
  await expect(account.getByText("Holidays")).toBeVisible();
  await expect(account.getByText("Family")).toHaveCount(0);
  // The calendar list beside the calendar follows.
  await page.getByRole("link", { name: "Back" }).click();
  await expect(
    page.getByRole("switch", { name: "Show Holidays" }),
  ).toBeVisible();
});

test("a rule without a name is listed by its calendars", async ({ page }) => {
  await seedWeek(page);
  await createRule(page, "");
  await page
    .getByRole("radiogroup", { name: "Color" })
    .getByRole("radio", { name: "Tomato" })
    .click();
  await page.getByRole("button", { name: "Save rule" }).click();
  const link = page.getByRole("link", { name: /^Outlook feed → Work copy/ });
  await expect(link).toBeVisible();
  await link.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Outlook feed → Work copy" }),
  ).toBeVisible();
  await expect
    .poll(async () => (await google.events("Work copy")).length)
    .toBe(WORK.length - 1);
});

test("settings apply at once and belong to the account", async ({
  page,
  browser,
}) => {
  await seedWeek(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("radio", { name: "Sunday" }).click();
  await page.getByRole("radio", { name: "Light" }).click();
  await page.getByRole("radio", { name: "Deutsch" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Einstellungen" }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText("29. Nov. bis 5. Dez. 2026"),
  ).toBeVisible();
  // The light theme, although the browser prefers dark.
  const background = (target: typeof page) => () =>
    target.evaluate(
      () => getComputedStyle(document.documentElement).backgroundColor,
    );
  const light = rgb(webLightTheme.colorNeutralBackground2);
  await expect.poll(background(page)).toBe(light);

  // Another browser, with nothing stored, signed in to the same account.
  const other = await browser.newPage();
  await other.clock.setFixedTime(new Date("2026-12-04T13:20:00Z"));
  await signIn(other);
  await other.goto("/settings");
  await expect(
    other.getByRole("heading", { level: 1, name: "Einstellungen" }),
  ).toBeVisible();
  await expect(
    other.getByRole("main").getByText("29. Nov. bis 5. Dez. 2026"),
  ).toBeVisible();
  await expect.poll(background(other)).toBe(light);
  await other.getByRole("radio", { name: "System" }).click();
  await expect
    .poll(background(other))
    .toBe(rgb(webDarkTheme.colorNeutralBackground2));
  await other.close();
});

test("Google calendars show Google's colors, a feed's calendar the one chosen", async ({
  page,
}) => {
  await seedWeek(page);
  /** The color square in front of a calendar in the side panel. */
  const swatch = (name: string) =>
    page
      .locator("li", {
        has: page.getByRole("switch", { name: `Show ${name}` }),
      })
      // The calendar's row, inside its account's group.
      .last()
      .locator("span[aria-hidden]")
      .first();
  const background = (locator: ReturnType<typeof swatch>) =>
    locator.evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.goto("/");
  // The stand-in Google gives Private, Family and Work copy their colors in turn.
  expect(await background(swatch("Private"))).toBe("rgb(159, 198, 231)");
  expect(await background(swatch("Family"))).toBe("rgb(205, 116, 230)");

  const event = page
    .getByRole("main")
    .getByRole("button", { name: /Sprint review/ });
  const before = await event.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await page.goto("/accounts");
  await page.getByRole("button", { name: "Color of Outlook feed" }).click();
  await page
    .getByRole("radiogroup", { name: "Color of Outlook feed" })
    .getByRole("radio", { name: "Tomato" })
    .click();
  await page.getByRole("link", { name: "Back" }).click();
  await expect
    .poll(() => background(swatch("Outlook feed")))
    .toBe("rgb(213, 0, 0)");
  expect(
    await event.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    ),
  ).not.toBe(before);
});
