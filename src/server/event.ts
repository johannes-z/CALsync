import { describe, type Problem, type ProblemCode } from "../problems.ts";

/** Recurring series are expanded by the providers. */
export interface CalendarEvent {
  /** Stable within its calendar, also when the occurrence is moved. */
  key: string;
  /** The iCalendar UID, which copies made by other tools or exports may keep. Generated where a feed has none. */
  uid: string;
  title: string;
  description: string;
  location: string;
  /** All-day: `YYYY-MM-DD` with an exclusive end. Otherwise a UTC ISO timestamp. */
  start: string;
  end: string;
  allDay: boolean;
  recurring: boolean;
  organizer: string;
  attendees: string[];
  categories: string[];
  showAs: "free" | "tentative" | "busy" | "away";
  visibility: "public" | "private";
  response: "accepted" | "tentative" | "declined" | "none";
}

/** Deliberately has no attendees: writing them sends invitations. */
export interface EventCopy {
  title: string;
  description: string;
  location: string;
  start: string;
  end: string;
  allDay: boolean;
  color: string | null;
  free: boolean;
  private: boolean;
  reminders: boolean;
}

export interface RemoteCalendar {
  externalId: string;
  name: string;
  color: string | null;
  writable: boolean;
}

export interface Connection {
  calendars(): Promise<RemoteCalendar[]>;
  /** Complete list of occurrences overlapping the range. Must throw rather than return a partial list. */
  events(calendarId: string, from: Date, to: Date): Promise<CalendarEvent[]>;
  writer?: Writer;
}

export interface Writer {
  /** Returns the UID the provider gave the event, or null if the ID was already used. */
  create(
    calendarId: string,
    eventId: string,
    ruleId: string,
    copy: EventCopy,
  ): Promise<string | null>;
  /** Returns the event's UID, or null, without touching anything, if the event is gone or is not this rule's copy. */
  update(
    calendarId: string,
    eventId: string,
    ruleId: string,
    copy: EventCopy,
  ): Promise<string | null>;
  /** Does nothing if the event is gone or is not this rule's copy. */
  remove(calendarId: string, eventId: string, ruleId: string): Promise<void>;
}

/** An error whose message is safe to show to the user and to log. */
export class SyncError extends Error {
  readonly problem: Problem;

  constructor(
    /** reauth: the user must reconnect. rejected: only this one event failed. failed: try again later. */
    readonly kind: "reauth" | "rejected" | "failed",
    code: ProblemCode,
    params: Problem["params"] = {},
  ) {
    super(describe({ code, params }, "en"));
    this.problem = { code, params };
  }
}

/** Only the type, as messages of unexpected errors can contain calendar content or tokens. */
export const errorType = (error: unknown) =>
  error instanceof Error ? error.name : typeof error;
