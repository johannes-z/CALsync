import type { CalendarEvent } from "../src/server/event.ts";
import type { RuleConfig } from "../src/server/rule.ts";

/** Narrows away a missing value, failing the test when it is missing. */
export function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("Missing value");
  return value;
}

export const event = (changes: Partial<CalendarEvent> = {}): CalendarEvent => ({
  key: "1",
  uid: "1",
  title: "Dentist",
  description: "",
  location: "",
  start: "2026-12-07T08:30:00.000Z", // Monday
  end: "2026-12-07T09:15:00.000Z",
  allDay: false,
  recurring: false,
  organizer: "",
  attendees: [],
  categories: [],
  showAs: "busy",
  visibility: "public",
  response: "none",
  ...changes,
});

export const rule = (changes: Partial<RuleConfig> = {}): RuleConfig => ({
  name: "Test",
  enabled: true,
  sources: ["source"],
  destinations: ["destination"],
  intervalMinutes: 5,
  daysAhead: 30,
  timeZone: "Europe/Vienna",
  filters: [],
  otherwise: "include",
  appearance: {
    title: "{event_name}",
    description: false,
    location: false,
    color: null,
    showAs: "busy",
    private: true,
    reminders: false,
  },
  ...changes,
});

export const testConfig = (
  google: string,
  overrides: Record<string, string> = {},
) => ({
  PUBLIC_URL: "http://localhost:3999",
  SECRET_KEY: Buffer.alloc(32, 7).toString("base64"),
  AUTH_TEST_ALLOWED_EMAILS: "me@example.com,other@example.com",
  AUTH_PROVIDERS: "test",
  AUTH_TEST_ISSUER: google,
  AUTH_TEST_CLIENT_ID: "login.example",
  AUTH_TEST_CLIENT_SECRET: "secret",
  GOOGLE_CLIENT_ID: "calendar.apps.example",
  GOOGLE_CLIENT_SECRET: "secret",
  GOOGLE_ISSUER: google,
  GOOGLE_API: google,
  ...overrides,
});
