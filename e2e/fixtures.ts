import {
  expect,
  type Locator,
  type Page,
  test as base,
} from "@playwright/test";
import { present } from "../test/helpers.ts";
import { APP_PORT, CONTROL_PORT, NOW } from "./ports.ts";

const control = `http://localhost:${CONTROL_PORT}`;
export const FEED_URL = `${control}/feed.ics`;

async function call(method: string, path: string, body?: unknown) {
  const response = await fetch(control + path, {
    method,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status}`);
  return response.json();
}

/** December in Vienna is one hour ahead of UTC. */
export const vienna = (local: string) =>
  new Date(Date.parse(`${local.replace(" ", "T")}:00+01:00`)).toISOString();

export interface Seed {
  summary: string;
  /** Local times in Vienna, such as "2026-12-01 17:00", or dates for all-day events. */
  start: string;
  end: string;
  transparency?: "transparent";
}

export const google = {
  add(
    calendar: string,
    id: string,
    { summary, start, end, transparency }: Seed,
  ) {
    const time = (value: string) =>
      value.length === 10 ? { date: value } : { dateTime: vienna(value) };
    return call("POST", `/google/${encodeURIComponent(calendar)}`, {
      id,
      summary,
      start: time(start),
      end: time(end),
      ...(transparency ? { transparency } : {}),
    });
  },
  addCalendar: (calendar: string) =>
    call("POST", `/calendars/${encodeURIComponent(calendar)}`),
  removeCalendar: (calendar: string) =>
    call("DELETE", `/calendars/${encodeURIComponent(calendar)}`),
  remove: (calendar: string, id: string) =>
    call("DELETE", `/google/${encodeURIComponent(calendar)}/${id}`),
  events: (calendar: string) =>
    call("GET", `/google/${encodeURIComponent(calendar)}`) as Promise<
      { id: string; summary: string; transparency?: string }[]
    >,
};

export function setFeed(events: (Seed & { uid: string })[]) {
  const stamp = (value: string) =>
    value.length === 10
      ? `;VALUE=DATE:${value.replaceAll("-", "")}`
      : `:${vienna(value).replace(/[-:]/g, "").replace(/\.\d+/, "")}`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//e2e//EN",
    ...events.flatMap((event) => [
      "BEGIN:VEVENT",
      `UID:${event.uid}`,
      "DTSTAMP:20261101T000000Z",
      `DTSTART${stamp(event.start)}`,
      `DTEND${stamp(event.end)}`,
      `SUMMARY:${event.summary}`,
      ...(event.transparency ? ["TRANSP:TRANSPARENT"] : []),
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return call("PUT", "/feed.ics", lines.join("\r\n"));
}

export const expireAccount = (name: string) =>
  call("POST", "/expire", { name });

export const test = base.extend<{ fresh: void }>({
  // Every test starts with nobody signed up and with empty Google calendars.
  fresh: [
    async ({ page }, use) => {
      await call("POST", "/reset", {
        calendars: ["Private", "Family", "Work copy"],
      });
      await call("POST", "/person", {
        sub: "1",
        email: "me@example.com",
        name: "Me",
      });
      await page.clock.setFixedTime(new Date(NOW));
      await use();
    },
    { auto: true },
  ],
});
export { expect };

/** A `#rrggbb` color as the browser computes it. */
export const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;

export async function signIn(page: Page, email = "me@example.com") {
  await call("POST", "/person", { sub: email, email, name: email });
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in with Test" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "CALsync" }),
  ).toBeVisible();
}

/** Its calendars are Private, Family and Work copy. */
export async function connectGoogle(page: Page, email = "me@example.com") {
  await call("POST", "/person", { sub: `google-${email}`, email, name: email });
  await page.goto("/accounts");
  await page.getByRole("link", { name: "Connect a Google account" }).click();
  await expect(page.getByRole("region", { name: email })).toBeVisible();
}

export async function addFeed(page: Page, name = "Outlook feed") {
  await page.goto("/accounts");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Feed address").fill(FEED_URL);
  await page.getByRole("button", { name: "Add feed" }).click();
  await expect(page.getByRole("region", { name })).toBeVisible();
}

/** Two weeks, so that rules have something to preview. */
export const WORK: (Seed & { uid: string })[] = [
  {
    uid: "w1",
    summary: "Weekly planning",
    start: "2026-11-30 09:00",
    end: "2026-11-30 10:00",
  },
  {
    uid: "w2",
    summary: "Design review",
    start: "2026-12-01 10:00",
    end: "2026-12-01 11:30",
  },
  {
    uid: "w3",
    summary: "One-on-one",
    start: "2026-12-02 13:00",
    end: "2026-12-02 14:00",
  },
  {
    uid: "w4",
    summary: "Customer call",
    start: "2026-12-03 09:00",
    end: "2026-12-03 10:00",
  },
  {
    uid: "w5",
    summary: "Sprint review",
    start: "2026-12-04 10:00",
    end: "2026-12-04 11:00",
  },
  {
    uid: "w6",
    summary: "Weekly planning",
    start: "2026-12-07 09:00",
    end: "2026-12-07 10:00",
  },
  {
    uid: "w7",
    summary: "Lunch",
    start: "2026-12-07 12:00",
    end: "2026-12-07 13:00",
  },
  {
    uid: "w8",
    summary: "Home office",
    start: "2026-12-08",
    end: "2026-12-09",
    transparency: "transparent",
  },
  {
    uid: "w9",
    summary: "Design review",
    start: "2026-12-08 10:00",
    end: "2026-12-08 11:30",
  },
  {
    uid: "w10",
    summary: "Focus time",
    start: "2026-12-09 09:00",
    end: "2026-12-09 11:00",
  },
  {
    uid: "w11",
    summary: "Customer call",
    start: "2026-12-10 14:00",
    end: "2026-12-10 15:00",
  },
  {
    uid: "w12",
    summary: "Sprint review",
    start: "2026-12-11 10:00",
    end: "2026-12-11 11:00",
  },
  {
    uid: "w13",
    summary: "Release drinks",
    start: "2026-12-11 15:30",
    end: "2026-12-11 17:00",
  },
];

/** The week the design shows: work from a feed, private and family events from Google. */
export async function seedWeek(page: Page) {
  await setFeed(WORK);
  await google.add("Private", "p1", {
    summary: "Haircut",
    start: "2026-12-01 17:00",
    end: "2026-12-01 18:00",
  });
  await google.add("Private", "p2", {
    summary: "Vet appointment",
    start: "2026-12-03 15:30",
    end: "2026-12-03 16:30",
  });
  await google.add("Private", "p3", {
    summary: "Pick up bike",
    start: "2026-12-04 16:00",
    end: "2026-12-04 17:00",
  });
  await google.add("Private", "p4", {
    summary: "Climbing",
    start: "2026-12-05 10:00",
    end: "2026-12-05 12:00",
  });
  await google.add("Family", "f1", {
    summary: "Choir",
    start: "2026-12-02 18:00",
    end: "2026-12-02 19:30",
  });
  await google.add("Family", "f2", {
    summary: "Christmas market",
    start: "2026-12-05",
    end: "2026-12-06",
  });
  await google.add("Family", "f3", {
    summary: "Lunch with grandparents",
    start: "2026-12-06 12:00",
    end: "2026-12-06 14:00",
  });
  await signIn(page);
  await connectGoogle(page);
  await addFeed(page);
}

export const appUrl = `http://localhost:${APP_PORT}`;

/** Where an element is drawn, failing the test when it is not. */
export const boxOf = async (locator: Locator) =>
  present(await locator.boundingBox());
