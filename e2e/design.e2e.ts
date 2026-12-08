// Screenshots only show that nothing changed; these check that the app's own components use the theme's colors, in dark.
import type { Locator, Page } from "@playwright/test";
import { webDarkTheme } from "@fluentui/react-components";
import { boxOf, expect, google, rgb, seedWeek, test } from "./fixtures.ts";

type Expected = Partial<Record<keyof CSSStyleDeclaration, string>>;

const TRANSPARENT = "rgba(0, 0, 0, 0)";
type ColorToken = {
  [K in keyof typeof webDarkTheme]-?: K extends `color${string}` ? K : never;
}[keyof typeof webDarkTheme];
/** A color of the theme, as the browser computes it. */
const token = (name: ColorToken) => {
  const value = webDarkTheme[name];
  return value === "transparent" ? TRANSPARENT : rgb(value);
};
const border = (name: ColorToken) => ({
  borderTopColor: token(name),
  borderRightColor: token(name),
  borderBottomColor: token(name),
  borderLeftColor: token(name),
});

/** Waits for transitions, then compares computed styles. */
async function looks(locator: Locator, expected: Expected) {
  for (const [property, value] of Object.entries(expected)) {
    await expect
      .poll(
        () =>
          locator.evaluate(
            (element, name) =>
              String(Reflect.get(getComputedStyle(element), name)),
            property,
          ),
        { message: `${property} of ${locator}` },
      )
      .toBe(value);
  }
}

async function hovered(page: Page, locator: Locator, expected: Expected) {
  await locator.hover();
  await looks(locator, expected);
  await page.mouse.move(0, 0);
}

async function openRule(page: Page) {
  await page.goto("/rules/new");
  await page.getByLabel("Rule name").fill("Work");
  await page.getByRole("combobox", { name: "Copy from" }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Outlook feed/ }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("combobox", { name: /^Copy to/ }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Work copy/ }).click();
  await page.keyboard.press("Escape");
}

test.beforeEach(async ({ page }) => {
  await seedWeek(page);
});

test("choice groups", async ({ page }) => {
  await openRule(page);
  const group = page.getByRole("radiogroup", { name: "Everything else" });
  await looks(group, {
    backgroundColor: token("colorNeutralBackground3"),
    ...border("colorNeutralStroke2"),
    borderTopLeftRadius: "4px",
    borderTopWidth: "1px",
    paddingTop: "0px",
  });
  await looks(group.getByRole("radio", { name: "Include" }), {
    backgroundColor: token("colorNeutralBackground1"),
    color: token("colorBrandForeground1"),
    fontWeight: "600",
    minHeight: "40px",
  });
  const other = group.getByRole("radio", { name: "Exclude" });
  await looks(other, {
    backgroundColor: TRANSPARENT,
    color: token("colorNeutralForeground2"),
  });
  await hovered(page, other, {
    backgroundColor: token("colorNeutralBackground3Hover"),
  });
});

test("list rows fill their card when hovered", async ({ page }) => {
  await page.goto("/");
  const row = page.getByRole("link", { name: "New rule" });
  await looks(row, {
    minHeight: "44px",
    color: token("colorNeutralForeground1"),
  });
  await hovered(page, row, {
    backgroundColor: token("colorNeutralBackground1Hover"),
  });
  // The only row of its card: the hover reaches the card's border on every side.
  const card = row.locator("xpath=ancestor::ul[1]");
  const [inner, outer] = await Promise.all([boxOf(row), boxOf(card)]);
  for (const side of ["x", "y"] as const)
    expect(Math.abs(inner[side] - outer[side])).toBeLessThanOrEqual(1);
  expect(Math.abs(inner.width - outer.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(inner.height - outer.height)).toBeLessThanOrEqual(2);
});

test("day headers line up with their columns, also beside the scrollbar", async ({
  page,
}) => {
  await page.goto("/");
  const heads = page.locator("[data-day-head]");
  const columns = page.locator("[data-day-column]");
  await expect(columns).toHaveCount(7);
  for (let day = 0; day < 7; day++) {
    const [head, column] = await Promise.all([
      boxOf(heads.nth(day)),
      boxOf(columns.nth(day)),
    ]);
    expect(Math.abs(head.x - column.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(head.width - column.width)).toBeLessThanOrEqual(1);
  }
});

test("a long panel title stays on one line, and shows in full on hover", async ({
  page,
}) => {
  await google.addCalendar("johannes.zwirchmayr.example@gmail.com");
  await page.goto("/accounts");
  await page.getByRole("button", { name: "Refresh me@example.com" }).click();
  await page.goto("/rules/new");
  await page.getByRole("combobox", { name: "Copy from" }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Outlook feed/ }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("combobox", { name: /^Copy to/ }).click();
  await page
    .getByRole("menuitemcheckbox", { name: /^johannes\.zwirchmayr/ })
    .click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Save rule" }).click();
  await page.getByRole("link", { name: /^Outlook feed → johannes/ }).click();
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveAttribute(
    "title",
    "Outlook feed → johannes.zwirchmayr.example@gmail.com",
  );
  await looks(title, {
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
    overflowX: "hidden",
  });
  // One line high.
  expect((await boxOf(title)).height).toBeLessThanOrEqual(30);
});

test("on a wide screen the page never scrolls: panel and calendar end together and scroll on their own", async ({
  page,
}) => {
  const layout = () =>
    page.evaluate(() => {
      const aside = document.querySelector("aside");
      const main = document.querySelector("main");
      if (!aside || !main) throw new Error("The page has no panel or calendar");
      return {
        pageScrolls: document.documentElement.scrollHeight > window.innerHeight,
        panelScrolls: aside.scrollHeight > aside.clientHeight,
        panelBottom: Math.round(aside.getBoundingClientRect().bottom),
        calendarBottom: Math.round(main.getBoundingClientRect().bottom),
      };
    });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Today" })).toBeVisible();
  const home = await layout();
  expect(home.pageScrolls).toBe(false);
  expect(home.panelBottom).toBe(home.calendarBottom);

  // Longer than the screen.
  await openRule(page);
  const rule = await layout();
  expect(rule).toMatchObject({ pageScrolls: false, panelScrolls: true });
  expect(rule.panelBottom).toBe(rule.calendarBottom);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Today" })).toBeVisible();
  expect((await layout()).pageScrolls).toBe(true);
});
