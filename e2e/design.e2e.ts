/**
 * Checks the app against the UI plan's "Button states" and "Input states" boards.
 * Screenshots only show that nothing changed. These show that it looks as planned.
 * The values are the plan's, which is dark.
 */
import type { Locator, Page } from "@playwright/test";
import { expect, google, seedWeek, test } from "./fixtures.ts";

type Expected = Partial<Record<keyof CSSStyleDeclaration, string>>;

const hex = (value: string) => {
  const [r, g, b] = [1, 3, 5].map((i) =>
    Number.parseInt(value.slice(i, i + 2), 16),
  );
  return `rgb(${r}, ${g}, ${b})`;
};
const border = (color: string) => ({
  borderTopColor: hex(color),
  borderRightColor: hex(color),
  borderBottomColor: hex(color),
  borderLeftColor: hex(color),
});
const TRANSPARENT = "rgba(0, 0, 0, 0)";

/** Waits for transitions, then compares computed styles. */
async function looks(locator: Locator, expected: Expected) {
  for (const [property, value] of Object.entries(expected)) {
    await expect
      .poll(
        () =>
          locator.evaluate(
            (element, name) =>
              getComputedStyle(element)[name as never] as string,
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

test("primary buttons", async ({ page }) => {
  await page.goto("/accounts");
  const button = page.getByRole("link", { name: "Connect a Google account" });
  await looks(button, {
    backgroundColor: hex("#35d0a0"),
    color: hex("#06251b"),
    // The plan's 10px, as the nearest Fluent token.
    borderTopLeftRadius: "8px",
    minHeight: "44px",
    fontWeight: "600",
  });
  await hovered(page, button, { backgroundColor: hex("#5bdcb5") });
  await looks(page.getByRole("button", { name: "Add feed" }), {
    // Disabled while the form is empty.
    color: hex("#6f747a"),
    ...border("#2b2d30"),
  });
});

test("secondary and icon buttons", async ({ page }) => {
  await page.goto("/");
  const today = page.getByRole("button", { name: "Today" });
  await looks(today, {
    ...border("#4a4d52"),
    backgroundColor: TRANSPARENT,
    color: hex("#f2f3f4"),
    // The plan's 10px, as the nearest Fluent token.
    borderTopLeftRadius: "8px",
    minHeight: "44px",
  });
  await hovered(page, today, {
    ...border("#7b8087"),
    backgroundColor: hex("#232629"),
  });

  const previous = page.getByRole("button", { name: "Previous" });
  await looks(previous, {
    width: "44px",
    height: "44px",
    color: hex("#a9adb2"),
    backgroundColor: TRANSPARENT,
    // The plan's 10px, as the nearest Fluent token.
    borderTopLeftRadius: "8px",
  });
  await hovered(page, previous, {
    backgroundColor: hex("#232629"),
    color: hex("#f2f3f4"),
  });
});

test("danger and warning buttons", async ({ page }) => {
  await page.goto("/accounts");
  const remove = page.getByRole("button", { name: "Remove Outlook feed" });
  await looks(remove, { color: hex("#ff7b72"), width: "44px", height: "44px" });
  await hovered(page, remove, {
    backgroundColor: hex("#3a1d1b"),
    color: hex("#ff9d96"),
  });
  await remove.click();
  await looks(
    page.getByRole("dialog").getByRole("button", { name: "Remove" }),
    {
      backgroundColor: hex("#ffb4a6"),
      color: hex("#3a0f08"),
    },
  );
});

test("choice groups", async ({ page }) => {
  await openRule(page);
  const group = page.getByRole("radiogroup", { name: "Everything else" });
  await looks(group, {
    backgroundColor: hex("#222427"),
    borderTopLeftRadius: "8px",
    borderTopWidth: "0px",
    paddingTop: "0px",
  });
  await looks(group.getByRole("radio", { name: "Include" }), {
    backgroundColor: hex("#3a3e43"),
    color: hex("#35d0a0"),
    fontWeight: "600",
    minHeight: "40px",
  });
  const other = group.getByRole("radio", { name: "Exclude" });
  await looks(other, { backgroundColor: TRANSPARENT, color: hex("#d6d9dc") });
  await hovered(page, other, { backgroundColor: hex("#2d3034") });
});

test("switches", async ({ page }) => {
  await page.goto("/");
  const track = page
    .getByRole("switch", { name: "Show Outlook feed" })
    .locator("xpath=following-sibling::*[1]");
  await looks(track, {
    width: "40px",
    height: "22px",
    backgroundColor: hex("#35d0a0"),
  });

  // The knob: 16px, centred, 2px from the edge on its side.
  const knob = track.locator("> *").first();
  const placed = async () => {
    const [outer, inner] = await Promise.all([
      track.boundingBox(),
      knob.boundingBox(),
    ]);
    return {
      size: Math.round(inner!.height),
      top: inner!.y - outer!.y,
      bottom: outer!.y + outer!.height - (inner!.y + inner!.height),
      left: inner!.x - outer!.x,
      right: outer!.x + outer!.width - (inner!.x + inner!.width),
    };
  };
  const near = (value: number, expected: number) =>
    Math.abs(value - expected) <= 0.5;
  await expect
    .poll(async () => {
      const { size, top, bottom, right } = await placed();
      return size === 16 && near(top, 3) && near(bottom, 3) && near(right, 3);
    })
    .toBe(true);
  await page.getByRole("switch", { name: "Show Outlook feed" }).click();
  await expect
    .poll(async () => {
      const { top, bottom, left } = await placed();
      return near(top, 3) && near(bottom, 3) && near(left, 3);
    })
    .toBe(true);
});

test("list rows fill their card when hovered", async ({ page }) => {
  await page.goto("/");
  const row = page.getByRole("link", { name: "New rule" });
  await looks(row, { minHeight: "44px", color: hex("#f2f3f4") });
  await hovered(page, row, { backgroundColor: hex("#232629") });
  // The only row of its card: the hover reaches the card's border on every side.
  const card = row.locator("xpath=ancestor::ul[1]");
  const [inner, outer] = await Promise.all([
    row.boundingBox(),
    card.boundingBox(),
  ]);
  for (const side of ["x", "y"] as const)
    expect(Math.abs(inner![side] - outer![side])).toBeLessThanOrEqual(1);
  expect(Math.abs(inner!.width - outer!.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(inner!.height - outer!.height)).toBeLessThanOrEqual(2);
});

test("text inputs and dropdowns", async ({ page }) => {
  await openRule(page);
  const field = page.getByLabel("Rule name").locator("..");
  const input = {
    ...border("#4a4d52"),
    backgroundColor: hex("#101112"),
    borderTopLeftRadius: "8px",
    minHeight: "40px",
  };
  await looks(field, input);
  await hovered(page, field, border("#7b8087"));

  const dropdown = page
    .getByRole("combobox", { name: "Copy from" })
    .locator("..");
  await looks(dropdown, input);

  await page.getByRole("button", { name: "Add filter" }).click();
  await page.getByRole("button", { name: "Add condition" }).click();
  await page.getByRole("menuitem", { name: "Title" }).click();
  await page
    .getByLabel("Title comparison")
    .selectOption({ label: "matches regex" });
  await page.getByLabel("Title value").fill("(unclosed");
  await looks(page.getByLabel("Title value").locator(".."), border("#ff7b72"));
});

test("dropdown options", async ({ page }) => {
  await page.goto("/rules/new");
  await page.getByRole("combobox", { name: "Copy from" }).click();
  const list = page.getByRole("menu");
  await looks(list, {
    backgroundColor: hex("#1d1f22"),
    ...border("#2b2d30"),
    borderTopLeftRadius: "8px",
  });
  const option = list.getByRole("menuitemcheckbox").first();
  await looks(option, { minHeight: "36px", borderTopLeftRadius: "6px" });
  await hovered(page, option, { backgroundColor: hex("#2d3034") });
});

test("checkboxes", async ({ page }) => {
  await page.goto("/ical/new");
  const box = page
    .getByRole("checkbox", { name: /Family/ })
    .locator("xpath=following-sibling::*[1]");
  await looks(box, {
    width: "20px",
    height: "20px",
    borderTopLeftRadius: "4px",
    ...border("#7b8087"),
  });
  await page.getByRole("checkbox", { name: /Family/ }).check();
  await page.mouse.move(0, 0);
  await looks(box, { backgroundColor: hex("#35d0a0") });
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
      heads.nth(day).boundingBox(),
      columns.nth(day).boundingBox(),
    ]);
    expect(Math.abs(head!.x - column!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(head!.width - column!.width)).toBeLessThanOrEqual(1);
  }
});

test("a long calendar name stays inside its dropdown", async ({ page }) => {
  await google.addCalendar("johannes.zwirchmayr.example@gmail.com");
  await page.goto("/accounts");
  await page.getByRole("button", { name: "Refresh me@example.com" }).click();
  await page.goto("/rules/new");
  await page.getByRole("combobox", { name: /^Copy to/ }).click();
  await page
    .getByRole("menuitemcheckbox", { name: /^johannes\.zwirchmayr/ })
    .click();
  await page.keyboard.press("Escape");
  const field = page.getByRole("combobox", { name: /^Copy to/ });
  const [box, frame] = await Promise.all([
    field.boundingBox(),
    field.locator("..").boundingBox(),
  ]);
  // Within the field's border, and cut off with an ellipsis.
  expect(box!.x + box!.width).toBeLessThanOrEqual(frame!.x + frame!.width);
  const value = field.locator("span").first();
  const [shown, button] = await Promise.all([
    value.boundingBox(),
    field.boundingBox(),
  ]);
  expect(shown!.x + shown!.width).toBeLessThanOrEqual(
    button!.x + button!.width,
  );
  expect(
    await value.evaluate(
      (element) =>
        getComputedStyle(element).textOverflow === "ellipsis" &&
        element.scrollWidth > element.clientWidth,
    ),
  ).toBe(true);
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
  expect((await title.boundingBox())!.height).toBeLessThanOrEqual(30);
});
